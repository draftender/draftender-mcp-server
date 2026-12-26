import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMockRemote, TEST_TOKEN } from './helpers/harness.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const indexPath = path.resolve(__dirname, '..', 'index.js');

function runStdioSession(env, messages, { stopAfterIds = [], timeoutMs = 8000 } = {}) {
  const child = spawn(process.execPath, [indexPath], {
    env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stdoutBuffer = '';
  let stderr = '';
  const responses = new Map();
  let resolveDone;
  const done = new Promise((resolve) => { resolveDone = resolve; });
  const wanted = new Set(stopAfterIds);
  let settled = false;

  const finish = () => {
    if (settled) return;
    if ([...wanted].every((id) => responses.has(id))) {
      settled = true;
      resolveDone();
    }
  };

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    stdoutBuffer += chunk;
    let newline;
    while ((newline = stdoutBuffer.indexOf('\n')) !== -1) {
      const line = stdoutBuffer.slice(0, newline).trim();
      stdoutBuffer = stdoutBuffer.slice(newline + 1);
      if (!line) continue;
      const message = JSON.parse(line);
      if (message.id !== undefined && message.id !== null) responses.set(message.id, message);
      finish();
    }
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => { stderr += chunk; });

  for (const message of messages) {
    child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  const timeout = new Promise((_, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`stdio session timed out; stderr=${stderr}; stdout=${stdoutBuffer}`));
    }, timeoutMs);
    timer.unref?.();
  });

  return Promise.race([done, timeout]).then(async () => {
    child.stdin.end();
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      if (child.exitCode !== null) resolve();
      else {
        child.once('exit', resolve);
        setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 1000).unref?.();
      }
    });
    return { responses, stderr };
  }).catch(async (error) => {
    child.kill('SIGKILL');
    throw error;
  });
}

const INIT = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'stdio-test', version: '0' } },
};
const INITIALIZED = { jsonrpc: '2.0', method: 'notifications/initialized' };
const LIST = { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} };

test('stdio smoke: unconfigured node index.js serves catalog tools/list and errors on tools/call', async () => {
  const call = {
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'tender_tasks', arguments: { action: 'list' } },
  };
  const { responses, stderr } = await runStdioSession({}, [INIT, INITIALIZED, LIST, call], {
    stopAfterIds: [1, 2, 3],
  });
  assert.match(stderr, /Draftender MCP Server v\d+\.\d+\.\d+ started \(catalog mode\)/);
  const init = responses.get(1);
  assert.equal(init.result.serverInfo.name, 'draftender-mcp-server');
  assert.match(init.result.instructions, /catalog mode/);
  const list = responses.get(2);
  assert.equal(list.result.tools.length, 29);
  assert.ok(!list.result.tools.some((tool) => tool.name === 'system_debug_sql'));
  const callResult = responses.get(3);
  assert.equal(callResult.result.isError, true);
  assert.match(callResult.result.content[0].text, /Draftender MCP 尚未配置/);
});

test('stdio smoke: configured node index.js proxies to the remote MCP endpoint', async () => {
  const mock = await startMockRemote({ mode: 'sse' });
  try {
    const call = {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'tender_tasks', arguments: { action: 'list', input: { q: '云' } } },
    };
    const { responses, stderr } = await runStdioSession(
      {
        DRAFTENDER_MCP_URL: `${mock.origin}/api/workspaces/ws-stdio/tender/mcp/acc-1`,
        DRAFTENDER_TOKEN: TEST_TOKEN,
      },
      [INIT, INITIALIZED, LIST, call],
      { stopAfterIds: [1, 2, 3] },
    );
    assert.match(stderr, /started \(proxy mode\)/);
    assert.equal(responses.get(1).result.serverInfo.name, 'draftender-remote-test');
    assert.equal(responses.get(2).result.tools.length, 2);
    const payload = JSON.parse(responses.get(3).result.content[0].text);
    assert.equal(payload.ok, true);
    assert.deepEqual(payload.arguments, { action: 'list', input: { q: '云' } });
    assert.equal(mock.state.requests[0].path, '/api/workspaces/ws-stdio/tender/mcp/acc-1');
  } finally {
    await mock.close();
  }
});
