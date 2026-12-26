import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { RemoteMcpClient } from '../lib/remote.js';
import {
  baseEnv,
  connectClient,
  makeRemoteTools,
  startMockRemote,
  TEST_TOKEN,
} from './helpers/harness.js';

for (const mode of ['sse', 'json']) {
  test(`configured server proxies initialize, tools/list and tools/call (${mode} transport)`, async () => {
    const mock = await startMockRemote({ mode });
    try {
      const ctx = await connectClient(baseEnv({ DRAFTENDER_URL: mock.origin, DRAFTENDER_ACCESS: 'acc-1' }));
      try {
        assert.equal(ctx.config.mode, 'proxy');
        assert.equal(ctx.client.getServerVersion()?.name, 'draftender-remote-test');
        assert.equal(ctx.client.getServerVersion()?.title, '测试接入地址');
        assert.match(ctx.client.getInstructions() ?? '', /默认提示词/);

        const initReq = mock.state.requests.find((request) => request.method === 'initialize');
        assert.ok(initReq, 'initialize forwarded');
        assert.equal(initReq.path, '/api/workspaces/ws-1/tender/mcp/acc-1');
        assert.equal(initReq.headers.authorization, `Bearer ${TEST_TOKEN}`);
        assert.match(initReq.headers.accept, /application\/json/);
        assert.match(initReq.headers.accept, /text\/event-stream/);
        assert.equal(initReq.headers['content-type'], 'application/json');

        const initializedNotice = mock.state.requests.find(
          (request) => request.method === 'notifications/initialized',
        );
        assert.ok(initializedNotice, 'notifications/initialized forwarded');
        assert.equal(initializedNotice.headers['mcp-session-id'], 'mock-session-1');
        assert.equal(mock.state.initialized, true);

        const list = await ctx.client.listTools();
        assert.deepEqual(list.tools.map((tool) => tool.name), ['tender_tasks', 'kb_topics']);
        assert.equal(list.tools[0].description, '「测试接入地址」任务：列表 / 概览');
        const listReq = mock.state.requests.find((request) => request.method === 'tools/list');
        assert.ok(listReq);
        assert.equal(listReq.headers['mcp-session-id'], 'mock-session-1');
        assert.equal(listReq.headers['mcp-protocol-version'], initReq.body.params.protocolVersion);

        const callArgs = { action: 'get', input: { task_id: 'task-9' } };
        const call = await ctx.client.callTool({ name: 'tender_tasks', arguments: callArgs });
        assert.ok(!call.isError);
        const payload = JSON.parse(call.content[0].text);
        assert.equal(payload.ok, true);
        assert.equal(payload.tool, 'tender_tasks');
        assert.deepEqual(payload.arguments, callArgs);
        assert.equal(payload.sessionId, 'mock-session-1');
        assert.equal(mock.state.callCount, 1);

        const second = await ctx.client.callTool({
          name: 'kb_topics',
          arguments: { action: 'list', input: { space_id: 'space-1' } },
        });
        assert.equal(JSON.parse(second.content[0].text).callCount, 2);

        const toolError = await ctx.client.callTool({ name: 'tool_error_tool', arguments: {} });
        assert.equal(toolError.isError, true);
        assert.match(toolError.content[0].text, /业务层错误/);

        await assert.rejects(
          ctx.client.callTool({ name: 'rpc_error_tool', arguments: {} }),
          (error) => {
            assert.equal(error.code, -32042);
            assert.match(error.message, /remote rpc failure/);
            assert.ok(!/MCP error -32042: MCP error/.test(error.message));
            assert.deepEqual(error.data, { reason: 'test' });
            return true;
          },
        );
      } finally {
        await ctx.close();
      }
    } finally {
      await mock.close();
    }
  });
}

test('DRAFTENDER_MCP_URL direct URL is used verbatim for proxy requests', async () => {
  const mock = await startMockRemote({ mode: 'json' });
  try {
    const ctx = await connectClient({
      DRAFTENDER_MCP_URL: `${mock.origin}/api/workspaces/ws-direct/kb/mcp/acc-1`,
      DRAFTENDER_TOKEN: TEST_TOKEN,
    });
    try {
      assert.equal(ctx.config.mode, 'proxy');
      assert.equal(ctx.config.urlSource, 'DRAFTENDER_MCP_URL');
      const { tools } = await ctx.client.listTools();
      assert.equal(tools.length, 2);
      const initReq = mock.state.requests.find((request) => request.method === 'initialize');
      assert.equal(initReq.path, '/api/workspaces/ws-direct/kb/mcp/acc-1');
    } finally {
      await ctx.close();
    }
  } finally {
    await mock.close();
  }
});

test('remote 401 on initialize surfaces a clear token error and never leaks the token', async () => {
  const mock = await startMockRemote({ mode: 'json' });
  const secret = 'wrong-token-should-not-leak';
  try {
    await assert.rejects(
      connectClient(
        baseEnv({ DRAFTENDER_URL: mock.origin, DRAFTENDER_ACCESS: 'acc-401', DRAFTENDER_TOKEN: secret }),
      ),
      (error) => {
        assert.match(error.message, /HTTP 401/);
        assert.match(error.message, /DRAFTENDER_TOKEN/);
        assert.match(error.message, /令牌无效|Unauthorized|rejected/);
        assert.ok(!error.message.includes(secret));
        assert.ok(!error.message.includes(TEST_TOKEN));
        return true;
      },
    );
  } finally {
    await mock.close();
  }
});

test('remote 403 on tools/list gives actionable Chinese + English guidance', async () => {
  const mock = await startMockRemote({ mode: 'json' });
  try {
    const ctx = await connectClient(baseEnv({ DRAFTENDER_URL: mock.origin, DRAFTENDER_ACCESS: 'acc-403' }));
    try {
      await assert.rejects(ctx.client.listTools(), (error) => {
        assert.match(error.message, /HTTP 403/);
        assert.match(error.message, /接入地址已停用/);
        assert.match(error.message, /地址已停用/);
        assert.match(error.message, /Forbidden/);
        assert.ok(!error.message.includes(TEST_TOKEN));
        return true;
      });
    } finally {
      await ctx.close();
    }
  } finally {
    await mock.close();
  }
});

test('remote 404 on tools/call points to the access URL checks', async () => {
  const mock = await startMockRemote({ mode: 'json' });
  try {
    const ctx = await connectClient(baseEnv({ DRAFTENDER_URL: mock.origin, DRAFTENDER_ACCESS: 'acc-404' }));
    try {
      await assert.rejects(
        ctx.client.callTool({ name: 'tender_tasks', arguments: { action: 'list' } }),
        (error) => {
          assert.match(error.message, /404/);
          assert.match(error.message, /接入地址不存在/);
          assert.match(error.message, /DRAFTENDER_MCP_URL/);
          assert.match(error.message, /Not found/);
          return true;
        },
      );
    } finally {
      await ctx.close();
    }
  } finally {
    await mock.close();
  }
});

test('remote 500 keeps server details in the error message', async () => {
  const mock = await startMockRemote({ mode: 'json' });
  try {
    const ctx = await connectClient(baseEnv({ DRAFTENDER_URL: mock.origin, DRAFTENDER_ACCESS: 'acc-500' }));
    try {
      await assert.rejects(ctx.client.listTools(), (error) => {
        assert.match(error.message, /HTTP 500/);
        assert.match(error.message, /服务暂时不可用/);
        assert.match(error.message, /returned HTTP 500/);
        return true;
      });
    } finally {
      await ctx.close();
    }
  } finally {
    await mock.close();
  }
});

test('remote JSON-RPC errors keep their code, message and data (e.g. insufficient_scope)', async () => {
  const mock = await startMockRemote({ mode: 'json' });
  try {
    const ctx = await connectClient(baseEnv({ DRAFTENDER_URL: mock.origin, DRAFTENDER_ACCESS: 'acc-rpc403' }));
    try {
      await assert.rejects(
        ctx.client.callTool({ name: 'tender_section_write', arguments: { action: 'save' } }),
        (error) => {
          assert.equal(error.code, -32001);
          assert.match(error.message, /insufficient_scope/);
          assert.ok(!/MCP error -32001: MCP error/.test(error.message));
          assert.deepEqual(error.data, {
            error_code: 'insufficient_scope',
            required_scope: 'tender:draft',
            message: '没有对应的写权限',
          });
          return true;
        },
      );
    } finally {
      await ctx.close();
    }
  } finally {
    await mock.close();
  }
});

test('timeout uses DRAFTENDER_TIMEOUT_MS and reports a bilingual timeout error', async () => {
  const mock = await startMockRemote({ mode: 'json', timeoutDelayMs: 400 });
  try {
    const ctx = await connectClient(
      baseEnv({
        DRAFTENDER_URL: mock.origin,
        DRAFTENDER_ACCESS: 'acc-timeout',
        DRAFTENDER_TIMEOUT_MS: '100',
      }),
    );
    try {
      await assert.rejects(ctx.client.listTools(), (error) => {
        assert.match(error.message, /超时/);
        assert.match(error.message, /100ms/);
        assert.match(error.message, /DRAFTENDER_TIMEOUT_MS/);
        assert.match(error.message, /timed out/);
        assert.ok(!error.message.includes(TEST_TOKEN));
        return true;
      });
    } finally {
      await ctx.close();
    }
  } finally {
    await mock.close();
  }
});

test('unreachable deployment reports network guidance and never leaks the token', async () => {
  const temp = http.createServer();
  await new Promise((resolve) => temp.listen(0, '127.0.0.1', resolve));
  const port = temp.address().port;
  await new Promise((resolve) => temp.close(resolve));
  try {
    await assert.rejects(
      connectClient({
        DRAFTENDER_MCP_URL: `http://127.0.0.1:${port}/api/workspaces/ws/tender/mcp/acc`,
        DRAFTENDER_TOKEN: TEST_TOKEN,
      }),
      (error) => {
        assert.match(error.message, /无法连接 Draftender/);
        assert.match(error.message, /DRAFTENDER_MCP_URL/);
        assert.match(error.message, /Cannot reach Draftender/);
        assert.ok(!error.message.includes(TEST_TOKEN));
        return true;
      },
    );
  } finally {
    // nothing to clean up beyond the closed temporary server
  }
});

test('timeout also covers a stalled response body', async () => {
  const mock = await startMockRemote({ mode: 'json', timeoutDelayMs: 400 });
  try {
    const ctx = await connectClient(
      baseEnv({
        DRAFTENDER_URL: mock.origin,
        DRAFTENDER_ACCESS: 'acc-slow-body',
        DRAFTENDER_TIMEOUT_MS: '100',
      }),
    );
    try {
      await assert.rejects(ctx.client.listTools(), (error) => {
        assert.match(error.message, /超时/);
        assert.match(error.message, /100ms/);
        assert.match(error.message, /DRAFTENDER_TIMEOUT_MS/);
        assert.match(error.message, /timed out/);
        return true;
      });
    } finally {
      await ctx.close();
    }
  } finally {
    await mock.close();
  }
});

test('failed initialized notification leaves the client clean for a retry', async () => {
  const mock = await startMockRemote({ mode: 'json' });
  try {
    const remote = new RemoteMcpClient({
      url: `${mock.origin}/api/workspaces/ws/tender/mcp/acc-init-notify-fail`,
      token: TEST_TOKEN,
      timeoutMs: 2000,
    });
    await assert.rejects(remote.initialize(), (error) => {
      assert.match(error.message, /HTTP 500/);
      return true;
    });
    assert.equal(remote.initResult, null);
    const result = await remote.initialize();
    assert.equal(result.serverInfo.name, 'draftender-remote-test');
    assert.equal(mock.state.initialized, true);
    assert.equal(mock.state.failedInitNotifications, 1);
    const initRequests = mock.state.requests.filter((request) => request.method === 'initialize');
    assert.equal(initRequests.length, 2);
    assert.equal(initRequests[1].headers['mcp-session-id'], null);
  } finally {
    await mock.close();
  }
});

test('custom remote tools are passed through unchanged', async () => {
  const customTools = [
    ...makeRemoteTools(),
    {
      name: 'dam_upload',
      description: '「测试接入地址」上传与导入',
      inputSchema: {
        type: 'object',
        properties: { action: { type: 'string', enum: ['protocol', 'issue_token'] } },
        required: ['action'],
      },
    },
  ];
  const mock = await startMockRemote({ mode: 'sse', tools: customTools });
  try {
    const ctx = await connectClient(baseEnv({ DRAFTENDER_URL: mock.origin, DRAFTENDER_ACCESS: 'acc-1' }));
    try {
      const { tools } = await ctx.client.listTools();
      assert.deepEqual(tools, customTools);
    } finally {
      await ctx.close();
    }
  } finally {
    await mock.close();
  }
});
