import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TIMEOUT_MS,
  MAX_TIMEOUT_MS,
  PRODUCTS,
  resolveConfig,
} from '../lib/config.js';

test('unconfigured env resolves to catalog mode with missing URL and token', () => {
  const config = resolveConfig({});
  assert.equal(config.mode, 'catalog');
  assert.equal(config.configured, false);
  assert.equal(config.mcpUrl, null);
  assert.equal(config.token, null);
  assert.equal(config.timeoutMs, DEFAULT_TIMEOUT_MS);
  assert.equal(config.problems.length, 0);
  assert.equal(config.missing.length, 2);
  assert.ok(config.missing.some((item) => item.includes('DRAFTENDER_MCP_URL')));
  assert.equal(config.missing[1], 'DRAFTENDER_TOKEN');
});

test('composed URL from DRAFTENDER_URL + workspace + product + access', () => {
  const config = resolveConfig({
    DRAFTENDER_URL: 'https://draftender.example.com/',
    DRAFTENDER_WORKSPACE: 'ws-123',
    DRAFTENDER_PRODUCT: 'kb',
    DRAFTENDER_ACCESS: 'acc-456',
    DRAFTENDER_TOKEN: 'token-abc',
  });
  assert.equal(config.mode, 'proxy');
  assert.equal(config.configured, true);
  assert.equal(config.urlSource, 'composed');
  assert.equal(config.mcpUrl, 'https://draftender.example.com/api/workspaces/ws-123/kb/mcp/acc-456');
  assert.equal(config.token, 'token-abc');
  assert.equal(config.timeoutMs, DEFAULT_TIMEOUT_MS);
  assert.deepEqual(config.missing, []);
  assert.deepEqual(config.problems, []);
});

test('all supported products compose a valid endpoint', () => {
  for (const product of PRODUCTS) {
    const config = resolveConfig({
      DRAFTENDER_URL: 'http://127.0.0.1:4601',
      DRAFTENDER_WORKSPACE: 'w',
      DRAFTENDER_PRODUCT: product,
      DRAFTENDER_ACCESS: 'a',
      DRAFTENDER_TOKEN: 't',
    });
    assert.equal(config.mode, 'proxy');
    assert.equal(config.mcpUrl, `http://127.0.0.1:4601/api/workspaces/w/${product}/mcp/a`);
  }
});

test('DRAFTENDER_MCP_URL takes precedence over composed parts', () => {
  const config = resolveConfig({
    DRAFTENDER_MCP_URL: 'https://draftender.example.com/api/workspaces/ws/tender/mcp/acc/',
    DRAFTENDER_URL: 'https://ignored.example.com',
    DRAFTENDER_WORKSPACE: 'ignored',
    DRAFTENDER_PRODUCT: 'dam',
    DRAFTENDER_ACCESS: 'ignored',
    DRAFTENDER_TOKEN: 'token',
  });
  assert.equal(config.mode, 'proxy');
  assert.equal(config.urlSource, 'DRAFTENDER_MCP_URL');
  assert.equal(config.mcpUrl, 'https://draftender.example.com/api/workspaces/ws/tender/mcp/acc');
});

test('explicit timeout is parsed and validated', () => {
  const ok = resolveConfig({
    DRAFTENDER_MCP_URL: 'https://d.example.com/mcp',
    DRAFTENDER_TOKEN: 'token',
    DRAFTENDER_TIMEOUT_MS: '60000',
  });
  assert.equal(ok.mode, 'proxy');
  assert.equal(ok.timeoutMs, 60000);

  const bad = resolveConfig({
    DRAFTENDER_MCP_URL: 'https://d.example.com/mcp',
    DRAFTENDER_TOKEN: 'token',
    DRAFTENDER_TIMEOUT_MS: 'abc',
  });
  assert.equal(bad.mode, 'catalog');
  assert.equal(bad.timeoutMs, DEFAULT_TIMEOUT_MS);
  assert.ok(bad.problems.some((item) => item.includes('DRAFTENDER_TIMEOUT_MS')));

  const tooBig = resolveConfig({
    DRAFTENDER_MCP_URL: 'https://d.example.com/mcp',
    DRAFTENDER_TOKEN: 'token',
    DRAFTENDER_TIMEOUT_MS: String(MAX_TIMEOUT_MS + 1),
  });
  assert.equal(tooBig.mode, 'catalog');
  assert.ok(tooBig.problems.some((item) => item.includes('DRAFTENDER_TIMEOUT_MS')));
});

test('missing token keeps catalog mode and reports DRAFTENDER_TOKEN', () => {
  const config = resolveConfig({
    DRAFTENDER_URL: 'https://d.example.com',
    DRAFTENDER_WORKSPACE: 'ws',
    DRAFTENDER_PRODUCT: 'tender',
    DRAFTENDER_ACCESS: 'acc',
  });
  assert.equal(config.mode, 'catalog');
  assert.ok(config.missing.includes('DRAFTENDER_TOKEN'));
  assert.equal(config.mcpUrl, 'https://d.example.com/api/workspaces/ws/tender/mcp/acc');
});

test('partial composed env reports the missing parts', () => {
  const config = resolveConfig({
    DRAFTENDER_URL: 'https://d.example.com',
    DRAFTENDER_WORKSPACE: 'ws',
    DRAFTENDER_TOKEN: 'token',
  });
  assert.equal(config.mode, 'catalog');
  assert.ok(config.missing.includes('DRAFTENDER_PRODUCT'));
  assert.ok(config.missing.includes('DRAFTENDER_ACCESS'));
});

test('invalid product and invalid URLs are rejected into catalog mode', () => {
  const badProduct = resolveConfig({
    DRAFTENDER_URL: 'https://d.example.com',
    DRAFTENDER_WORKSPACE: 'ws',
    DRAFTENDER_PRODUCT: 'system-debug',
    DRAFTENDER_ACCESS: 'acc',
    DRAFTENDER_TOKEN: 'token',
  });
  assert.equal(badProduct.mode, 'catalog');
  assert.ok(badProduct.problems.some((item) => item.includes('DRAFTENDER_PRODUCT')));

  const badUrl = resolveConfig({
    DRAFTENDER_MCP_URL: 'not-a-url',
    DRAFTENDER_TOKEN: 'token',
  });
  assert.equal(badUrl.mode, 'catalog');
  assert.ok(badUrl.problems.some((item) => item.includes('DRAFTENDER_MCP_URL')));

  const ftp = resolveConfig({
    DRAFTENDER_MCP_URL: 'ftp://d.example.com/mcp',
    DRAFTENDER_TOKEN: 'token',
  });
  assert.equal(ftp.mode, 'catalog');
  assert.ok(ftp.problems.some((item) => item.includes('DRAFTENDER_MCP_URL')));
});

test('config never echoes the token value into diagnostic arrays', () => {
  const secret = 'super-secret-token-value';
  const config = resolveConfig({
    DRAFTENDER_MCP_URL: 'not-a-url',
    DRAFTENDER_TOKEN: secret,
    DRAFTENDER_TIMEOUT_MS: 'bad',
  });
  assert.equal(config.mode, 'catalog');
  assert.ok(!JSON.stringify({ missing: config.missing, problems: config.problems }).includes(secret));
});
