import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  InitializeRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { resolveConfig } from './config.js';
import { buildCatalogInstructions, buildNotConfiguredMessage, getCatalogTools } from './catalog.js';
import { RemoteMcpClient, RemoteMcpError } from './remote.js';
import { getPackageInfo } from './version.js';

// The SDK serializes thrown errors from { code, message, data } as-is, and its
// client wraps message with "MCP error <code>: ". Throwing plain Error objects
// here keeps remote JSON-RPC errors from getting that prefix twice.
function toWireError(error) {
  if (error instanceof RemoteMcpError) {
    const wrapped = new Error(error.message);
    wrapped.code = error.rpcCode !== null ? error.rpcCode : ErrorCode.InternalError;
    if (error.rpcData !== undefined) wrapped.data = error.rpcData;
    return wrapped;
  }
  if (error && typeof error === 'object' && typeof error.code === 'number' && typeof error.message === 'string') {
    return error;
  }
  const wrapped = new Error(error instanceof Error ? error.message : String(error));
  wrapped.code = ErrorCode.InternalError;
  return wrapped;
}

/**
 * Build the stdio MCP server.
 * - proxy mode (remote URL + token): initialize / tools/list / tools/call are
 *   forwarded to the configured Draftender deployment, preserving its
 *   permission-filtered tool list and results.
 * - catalog mode (anything missing/invalid): tools/list serves the bundled
 *   capability catalog; tools/call returns a clear bilingual error.
 */
export function createDraftenderServer({ env = process.env, fetchImpl = globalThis.fetch, version } = {}) {
  const info = getPackageInfo();
  const serverVersion = version ?? info.version;
  const config = resolveConfig(env);

  if (config.mode === 'catalog') {
    const server = new Server(
      {
        name: 'draftender-mcp-server',
        version: serverVersion,
        title: 'Draftender MCP Server (catalog mode)',
      },
      {
        capabilities: { tools: {} },
        instructions: buildCatalogInstructions(),
      },
    );

    server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: getCatalogTools() }));

    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const toolName = typeof request.params?.name === 'string' && request.params.name.trim()
        ? request.params.name.trim()
        : '(unknown)';
      return {
        content: [{ type: 'text', text: buildNotConfiguredMessage(toolName, config) }],
        isError: true,
      };
    });

    return { server, config, remote: null };
  }

  const server = new Server(
    {
      name: 'draftender-mcp-server',
      version: serverVersion,
      title: 'Draftender MCP Server',
    },
    { capabilities: { tools: {} } },
  );

  const remote = new RemoteMcpClient({
    url: config.mcpUrl,
    token: config.token,
    timeoutMs: config.timeoutMs,
    fetchImpl,
  });

  server.setRequestHandler(InitializeRequestSchema, async (request) => {
    try {
      const result = await remote.initialize(request.params);
      if (
        !result ||
        typeof result !== 'object' ||
        typeof result.protocolVersion !== 'string' ||
        !result.capabilities ||
        !result.serverInfo
      ) {
        throw new RemoteMcpError('Draftender 远端的 initialize 响应格式不完整 / remote initialize result is incomplete', {
          kind: 'protocol',
        });
      }
      return result;
    } catch (error) {
      throw toWireError(error);
    }
  });

  server.setRequestHandler(ListToolsRequestSchema, async (request) => {
    try {
      return await remote.listTools(request.params ?? {});
    } catch (error) {
      throw toWireError(error);
    }
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      return await remote.callTool(request.params);
    } catch (error) {
      throw toWireError(error);
    }
  });

  return { server, config, remote };
}
