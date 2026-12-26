import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createDraftenderServer } from '../../lib/server.js';

export const TEST_TOKEN = 'secret-test-token-12345';

export function baseEnv(overrides = {}) {
  return {
    DRAFTENDER_URL: 'http://draftender.test',
    DRAFTENDER_WORKSPACE: 'ws-1',
    DRAFTENDER_PRODUCT: 'tender',
    DRAFTENDER_ACCESS: 'acc-1',
    DRAFTENDER_TOKEN: TEST_TOKEN,
    ...overrides,
  };
}

export function makeRemoteTools() {
  return [
    {
      name: 'tender_tasks',
      description: '「测试接入地址」任务：列表 / 概览',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'get'] },
          input: { type: 'object' },
        },
        required: ['action'],
      },
    },
    {
      name: 'kb_topics',
      description: '「测试接入地址」知识点：列 / 搜 / 读',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'get'] },
          input: { type: 'object' },
        },
        required: ['action'],
      },
    },
  ];
}

/**
 * Local mock of a Draftender Streamable HTTP MCP endpoint.
 * Behavior is selected partly by the access id in the URL path:
 *   acc-403 / acc-404 / acc-500 / acc-timeout / acc-rpc403
 */
export async function startMockRemote({
  mode = 'sse',
  expectedToken = TEST_TOKEN,
  sessionId = 'mock-session-1',
  tools = makeRemoteTools(),
  timeoutDelayMs = 300,
} = {}) {
  const state = {
    requests: [],
    initialized: false,
    failedInitNotifications: 0,
    callCount: 0,
    mode,
  };
  const timers = new Set();

  const server = http.createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      const access = pathname.split('/').pop();
      let body = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'bad_request', message: 'invalid json' }));
        return;
      }
      state.requests.push({
        method: body?.method,
        id: body?.id,
        path: pathname,
        headers: {
          authorization: req.headers.authorization ?? null,
          accept: req.headers.accept ?? null,
          'mcp-session-id': req.headers['mcp-session-id'] ?? null,
          'mcp-protocol-version': req.headers['mcp-protocol-version'] ?? null,
          'content-type': req.headers['content-type'] ?? null,
        },
        body,
      });

      const sendJson = (status, payload, extraHeaders = {}) => {
        if (res.writableEnded || res.destroyed) return;
        res.writeHead(status, { 'content-type': 'application/json', ...extraHeaders });
        res.end(JSON.stringify(payload));
      };

      if (access === 'acc-401') {
        sendJson(401, { error: 'unauthorized', message: '令牌无效或已吊销，请重新签发' });
        return;
      }
      if (req.headers.authorization !== `Bearer ${expectedToken}`) {
        sendJson(401, { error: 'unauthorized', message: '令牌无效或已吊销，请重新签发' });
        return;
      }

      if (body?.method === 'initialize') {
        state.initialized = false;
        const result = {
          protocolVersion: body.params?.protocolVersion ?? '2025-03-26',
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'draftender-remote-test', version: '9.9.9', title: '测试接入地址' },
          instructions: '「测试接入地址」\n默认提示词：只在授权范围内工作，写操作只产生草稿。',
        };
        const message = { jsonrpc: '2.0', id: body.id, result };
        if (mode === 'sse') {
          res.writeHead(200, {
            'content-type': 'text/event-stream',
            'cache-control': 'no-cache',
            'mcp-session-id': sessionId,
          });
          res.end(`event: message\ndata: ${JSON.stringify(message)}\n\n`);
        } else {
          sendJson(200, message, { 'mcp-session-id': sessionId });
        }
        return;
      }

      if (body?.method === 'notifications/initialized') {
        if (req.headers['mcp-session-id'] !== sessionId) {
          sendJson(400, { error: 'bad_request', message: 'missing session id' });
          return;
        }
        if (access === 'acc-init-notify-fail' && state.failedInitNotifications === 0) {
          state.failedInitNotifications += 1;
          sendJson(500, { error: 'internal', message: 'temporary failure' });
          return;
        }
        state.initialized = true;
        res.writeHead(202);
        res.end();
        return;
      }

      if (req.headers['mcp-session-id'] !== sessionId) {
        sendJson(400, { error: 'bad_request', message: 'missing or invalid Mcp-Session-Id' });
        return;
      }

      if (access === 'acc-403') {
        sendJson(403, { error: 'forbidden', message: '地址已停用' });
        return;
      }
      if (access === 'acc-404') {
        sendJson(404, { error: 'not_found', message: '接入地址不存在' });
        return;
      }
      if (access === 'acc-500') {
        sendJson(500, { error: 'internal', message: '服务暂时不可用' });
        return;
      }
      if (access === 'acc-rpc403') {
        sendJson(403, {
          jsonrpc: '2.0',
          id: body?.id ?? null,
          error: {
            code: -32001,
            message: 'insufficient_scope',
            data: { error_code: 'insufficient_scope', required_scope: 'tender:draft', message: '没有对应的写权限' },
          },
        });
        return;
      }
      if (access === 'acc-timeout') {
        const timer = setTimeout(() => {
          timers.delete(timer);
          sendJson(200, { jsonrpc: '2.0', id: body?.id ?? null, result: {} });
        }, timeoutDelayMs);
        timers.add(timer);
        return;
      }
      if (access === 'acc-slow-body') {
        if (res.writableEnded || res.destroyed) return;
        res.writeHead(200, { 'content-type': 'application/json' });
        res.write(`{"jsonrpc":"2.0","id":${JSON.stringify(body?.id ?? null)},`);
        const timer = setTimeout(() => {
          timers.delete(timer);
          if (!res.writableEnded && !res.destroyed) {
            res.end('"result":{"tools":[]}}');
          }
        }, timeoutDelayMs);
        timers.add(timer);
        return;
      }

      if (body?.method === 'tools/list') {
        const message = { jsonrpc: '2.0', id: body.id, result: { tools } };
        if (mode === 'sse') {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.end(`event: message\ndata: ${JSON.stringify(message)}\n\n`);
        } else {
          sendJson(200, message);
        }
        return;
      }

      if (body?.method === 'tools/call') {
        state.callCount += 1;
        const params = body.params ?? {};
        if (params.name === 'rpc_error_tool') {
          sendJson(200, {
            jsonrpc: '2.0',
            id: body.id,
            error: { code: -32042, message: 'remote rpc failure', data: { reason: 'test' } },
          });
          return;
        }
        if (params.name === 'tool_error_tool') {
          const message = {
            jsonrpc: '2.0',
            id: body.id,
            result: {
              content: [{ type: 'text', text: '业务层错误：参数不合法' }],
              isError: true,
            },
          };
          sendJson(200, message);
          return;
        }
        const result = {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                ok: true,
                tool: params.name,
                arguments: params.arguments,
                callCount: state.callCount,
                sessionId,
              }),
            },
          ],
        };
        const message = { jsonrpc: '2.0', id: body.id, result };
        if (mode === 'sse') {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.end(`event: message\ndata: ${JSON.stringify(message)}\n\n`);
        } else {
          sendJson(200, message);
        }
        return;
      }

      sendJson(200, {
        jsonrpc: '2.0',
        id: body?.id ?? null,
        error: { code: -32601, message: `unknown method: ${body?.method}` },
      });
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const origin = `http://127.0.0.1:${address.port}`;

  return {
    origin,
    state,
    async close() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      await new Promise((resolve) => server.close(resolve));
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    },
  };
}

export async function connectClient(env, fetchImpl) {
  const instance = createDraftenderServer({ env, fetchImpl });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'draftender-test-client', version: '1.0.0' });
  await instance.server.connect(serverTransport);
  try {
    await client.connect(clientTransport);
  } catch (error) {
    await instance.server.close().catch(() => {});
    throw error;
  }
  return {
    ...instance,
    client,
    async close() {
      await client.close().catch(() => {});
      await instance.server.close().catch(() => {});
    },
  };
}
