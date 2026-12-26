import { getPackageInfo } from './version.js';

const DEFAULT_PROTOCOL_VERSION = '2025-03-26';

export class RemoteMcpError extends Error {
  constructor(message, { rpcCode = null, rpcData = undefined, status = null, kind = 'remote' } = {}) {
    super(message);
    this.name = 'RemoteMcpError';
    this.rpcCode = rpcCode;
    this.rpcData = rpcData;
    this.status = status;
    this.kind = kind;
  }
}

function redact(text, token) {
  if (typeof text !== 'string') return '';
  let output = text;
  if (token) output = output.split(token).join('[REDACTED]');
  return output.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]');
}

function truncate(text, max = 300) {
  if (typeof text !== 'string') return '';
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function extractServerMessage(text) {
  if (typeof text !== 'string' || !text.trim()) return '';
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object') {
      const candidate = parsed.message ?? parsed.error?.message ?? parsed.error;
      if (typeof candidate === 'string' && candidate.trim()) return truncate(candidate.trim());
    }
  } catch {
    // Plain-text error body.
  }
  return truncate(text.trim());
}

function httpErrorMessage(status, statusText, serverMessage) {
  const detail = serverMessage ? `（响应：${serverMessage}）` : '';
  switch (status) {
    case 401:
      return `Draftender 拒绝访问（HTTP 401）：令牌无效、过期或已吊销。请检查 DRAFTENDER_TOKEN 是否为你本人在「个人中心 → API 令牌」签发的有效令牌。${detail} / Draftender rejected the request (HTTP 401): token is missing, invalid, expired or revoked. Check DRAFTENDER_TOKEN.`;
    case 403:
      return `Draftender 拒绝访问（HTTP 403）：接入地址已停用，或当前令牌没有该操作权限。请到 Draftender「AI 接入」检查地址开关与权限。${detail} / Forbidden (HTTP 403): the access URL is disabled or lacks permission.`;
    case 404:
      return `Draftender 返回 404：接入地址不存在、不属于该工作区，或未使用地址创建者本人的令牌。请核对 DRAFTENDER_MCP_URL（或 DRAFTENDER_URL + DRAFTENDER_WORKSPACE + DRAFTENDER_PRODUCT + DRAFTENDER_ACCESS）。${detail} / Not found (HTTP 404): check the access URL and token owner.`;
    case 429:
      return `Draftender 返回 429：调用过于频繁或超出配额，请稍后重试。${detail} / Too many requests (HTTP 429): retry later.`;
    default:
      return `Draftender 返回 HTTP ${status}${statusText ? ` ${statusText}` : ''}。${detail} / Draftender returned HTTP ${status}.`;
  }
}

/** Parse JSON-RPC messages out of an SSE event stream body. */
export function parseSseMessages(text) {
  const messages = [];
  if (typeof text !== 'string' || !text) return messages;
  const normalized = text.replace(/\r\n/g, '\n');
  for (const block of normalized.split('\n\n')) {
    const dataLines = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
    }
    if (dataLines.length === 0) continue;
    const payload = dataLines.join('\n').trim();
    if (!payload || payload === '[DONE]') continue;
    try {
      const parsed = JSON.parse(payload);
      if (Array.isArray(parsed)) messages.push(...parsed);
      else messages.push(parsed);
    } catch {
      // Ignore non-JSON SSE events (keep-alive comments, etc.).
    }
  }
  return messages;
}

export function defaultInitializeParams() {
  const info = getPackageInfo();
  return {
    protocolVersion: DEFAULT_PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: info.name, version: info.version },
  };
}

/**
 * Minimal Streamable HTTP JSON-RPC client for a Draftender remote MCP endpoint.
 * One instance holds one remote session (Mcp-Session-Id) and never logs the token.
 */
export class RemoteMcpClient {
  constructor({ url, token, timeoutMs = 120000, fetchImpl = globalThis.fetch } = {}) {
    this.url = url;
    this.token = token;
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
    this.sessionId = null;
    this.protocolVersion = null;
    this.initResult = null;
    this._initPromise = null;
    this._nextRequestId = 0;
  }

  _nextId() {
    this._nextRequestId += 1;
    return this._nextRequestId;
  }

  get origin() {
    try {
      return new URL(this.url).origin;
    } catch {
      return 'Draftender';
    }
  }

  async initialize(params) {
    if (this.initResult) return this.initResult;
    if (!this._initPromise) {
      const initParams = params && typeof params === 'object' ? params : defaultInitializeParams();
      this._initPromise = this._doInitialize(initParams).catch((error) => {
        this._initPromise = null;
        throw error;
      });
    }
    return await this._initPromise;
  }

  async _doInitialize(params) {
    const id = this._nextId();
    const message = await this._sendRequest(
      { jsonrpc: '2.0', id, method: 'initialize', params },
      { isInitialize: true },
    );
    const result = message.result;
    if (!result || typeof result !== 'object') {
      throw new RemoteMcpError('Draftender 远端的 initialize 响应缺少 result / remote initialize response has no result', {
        kind: 'protocol',
      });
    }
    const previousProtocolVersion = this.protocolVersion;
    if (typeof result.protocolVersion === 'string' && result.protocolVersion) {
      this.protocolVersion = result.protocolVersion;
    }
    try {
      await this._sendNotification({ jsonrpc: '2.0', method: 'notifications/initialized' });
    } catch (error) {
      // Leave the client uninitialized so a retry performs a clean initialize;
      // a fresh initialize must not inherit a half-opened session.
      this.sessionId = null;
      this.protocolVersion = previousProtocolVersion;
      throw error;
    }
    this.initResult = result;
    return result;
  }

  async _rpc(method, params) {
    if (!this.initResult) await this.initialize();
    const id = this._nextId();
    const message = await this._sendRequest({ jsonrpc: '2.0', id, method, params });
    return message.result;
  }

  async listTools(params = {}) {
    return await this._rpc('tools/list', params ?? {});
  }

  async callTool(params) {
    return await this._rpc('tools/call', params ?? {});
  }

  async _sendNotification(body) {
    await this._post(body, { isNotification: true });
  }

  async _sendRequest(body, options = {}) {
    const parsed = await this._post(body, options);
    const messages = Array.isArray(parsed) ? parsed : [parsed];
    let message = messages.find(
      (candidate) => candidate && typeof candidate === 'object' && candidate.id === body.id && ('result' in candidate || 'error' in candidate),
    );
    if (!message) {
      const candidates = messages.filter(
        (candidate) => candidate && typeof candidate === 'object' && ('result' in candidate || 'error' in candidate),
      );
      if (candidates.length === 1 && (candidates[0].id === undefined || candidates[0].id === null || candidates[0].id === body.id)) {
        message = candidates[0];
      }
    }
    if (!message) {
      throw new RemoteMcpError('Draftender 响应中没有匹配的 JSON-RPC 结果 / no matching JSON-RPC response from Draftender', {
        kind: 'protocol',
      });
    }
    if (message.error) {
      const error = message.error;
      const code = Number.isInteger(error?.code) ? error.code : -32603;
      const text = typeof error?.message === 'string' && error.message.trim()
        ? redact(error.message, this.token)
        : 'Draftender 远端返回 JSON-RPC 错误 / remote JSON-RPC error';
      throw new RemoteMcpError(text, { rpcCode: code, rpcData: error?.data, kind: 'rpc' });
    }
    return message;
  }

  _timeoutError(method) {
    return new RemoteMcpError(
      `Draftender 请求超时（超过 ${this.timeoutMs} 毫秒，方法：${method}）。可调大 DRAFTENDER_TIMEOUT_MS 后重试；长任务请用返回的 job 标识轮询。 / Draftender request timed out after ${this.timeoutMs}ms (${method}). Increase DRAFTENDER_TIMEOUT_MS or poll long-running jobs.`,
      { kind: 'timeout' },
    );
  }

  _transportError(error, controller, method) {
    if (controller.signal.aborted || error?.name === 'AbortError' || error?.name === 'TimeoutError') {
      return this._timeoutError(method);
    }
    const reason = redact(error?.cause?.message ?? error?.message ?? String(error), this.token);
    return new RemoteMcpError(
      `无法连接 Draftender（${this.origin}）：${reason}。请检查 DRAFTENDER_MCP_URL（或 DRAFTENDER_URL + DRAFTENDER_WORKSPACE + DRAFTENDER_PRODUCT + DRAFTENDER_ACCESS）与网络。 / Cannot reach Draftender (${this.origin}): ${reason}. Check the configured URL and network.`,
      { kind: 'network' },
    );
  }

  async _post(body, { isNotification = false, isInitialize = false } = {}) {
    const headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${this.token}`,
    };
    if (this.sessionId) headers['mcp-session-id'] = this.sessionId;
    if (this.protocolVersion) headers['mcp-protocol-version'] = this.protocolVersion;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      let response;
      try {
        response = await this.fetchImpl(this.url, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch (error) {
        throw this._transportError(error, controller, body.method);
      }
      return await this._handleResponse(response, {
        isNotification,
        isInitialize,
        controller,
        method: body.method,
      });
    } catch (error) {
      if (error instanceof RemoteMcpError) throw error;
      throw this._transportError(error, controller, body.method);
    } finally {
      clearTimeout(timer);
    }
  }

  async _handleResponse(response, { isNotification, isInitialize, controller, method }) {
    const rethrowIfAborted = (error) => {
      if (controller.signal.aborted || error?.name === 'AbortError' || error?.name === 'TimeoutError') {
        throw error;
      }
    };

    if (!response.ok) {
      let text = '';
      try {
        text = await response.text();
      } catch (error) {
        rethrowIfAborted(error);
        // Ignore unreadable error body.
      }
      let parsedBody = null;
      try {
        parsedBody = JSON.parse(text);
      } catch {
        // Plain-text or empty error body.
      }
      const rpcError = parsedBody && typeof parsedBody === 'object' ? parsedBody.error : null;
      if (rpcError && typeof rpcError === 'object' && typeof rpcError.code === 'number') {
        const message = typeof rpcError.message === 'string' && rpcError.message.trim()
          ? redact(rpcError.message, this.token)
          : 'Draftender 远端返回 JSON-RPC 错误 / remote JSON-RPC error';
        throw new RemoteMcpError(message, {
          rpcCode: rpcError.code,
          rpcData: rpcError.data,
          status: response.status,
          kind: 'rpc',
        });
      }
      const serverMessage = redact(extractServerMessage(text), this.token);
      throw new RemoteMcpError(httpErrorMessage(response.status, response.statusText, serverMessage), {
        status: response.status,
        kind: 'http',
      });
    }

    const sessionHeader = response.headers.get('mcp-session-id');
    if (sessionHeader && (isInitialize || !this.sessionId)) {
      this.sessionId = sessionHeader.trim();
    }

    if (isNotification) {
      try {
        await response.arrayBuffer();
      } catch (error) {
        rethrowIfAborted(error);
        // Notifications usually return 202 with an empty body.
      }
      return null;
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    if (contentType.includes('text/event-stream')) {
      const text = await response.text();
      const messages = parseSseMessages(text);
      if (messages.length === 0) {
        throw new RemoteMcpError('Draftender 的 SSE 响应里没有可解析的 JSON-RPC 消息 / no JSON-RPC message in SSE response', {
          kind: 'protocol',
        });
      }
      return messages;
    }

    const text = await response.text();
    if (!text.trim()) {
      throw new RemoteMcpError('Draftender 返回空响应 / empty response from Draftender', { kind: 'protocol' });
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new RemoteMcpError(
        `Draftender 返回了无法解析的响应：${truncate(redact(text, this.token))} / Draftender returned a non-JSON response`,
        { kind: 'protocol' },
      );
    }
  }
}
