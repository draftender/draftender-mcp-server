import test from 'node:test';
import assert from 'node:assert/strict';
import { connectClient, baseEnv, TEST_TOKEN } from './helpers/harness.js';
import { getCatalogToolNames } from '../lib/catalog.js';

test('unconfigured server starts in catalog mode and lists the full capability catalog', async () => {
  const ctx = await connectClient({});
  try {
    assert.equal(ctx.config.mode, 'catalog');
    assert.equal(ctx.client.getServerVersion()?.name, 'draftender-mcp-server');
    const instructions = ctx.client.getInstructions() ?? '';
    assert.match(instructions, /能力目录模式|atalog mode/);
    assert.match(instructions, /https:\/\/draftender\.com\//);
    assert.match(instructions, /DRAFTENDER_MCP_URL/);
    assert.match(instructions, /DRAFTENDER_TOKEN/);

    const { tools } = await ctx.client.listTools();
    assert.equal(tools.length, 29);
    assert.deepEqual(tools.map((tool) => tool.name).sort(), [...getCatalogToolNames()].sort());
    assert.ok(tools.some((tool) => tool.name === 'tender_tasks'));
    assert.ok(tools.some((tool) => tool.name === 'kb_topics'));
    assert.ok(tools.some((tool) => tool.name === 'dam_upload'));
    assert.ok(!tools.some((tool) => tool.name === 'system_debug_sql'));
    for (const tool of tools) {
      assert.ok(tool.description.includes('需要自有 Draftender 部署'), `${tool.name} marked as requiring deployment`);
    }
  } finally {
    await ctx.close();
  }
});

test('tools/call in catalog mode returns clear bilingual error and never pretends success', async () => {
  const ctx = await connectClient({});
  try {
    const result = await ctx.client.callTool({ name: 'tender_tasks', arguments: { action: 'list' } });
    assert.equal(result.isError, true);
    const text = result.content.map((item) => item.text ?? '').join('\n');
    assert.match(text, /无法执行工具「tender_tasks」/);
    assert.match(text, /能力目录模式/);
    assert.match(text, /catalog mode/);
    assert.match(text, /https:\/\/draftender\.com\//);
    assert.match(text, /DRAFTENDER_MCP_URL/);
    assert.match(text, /DRAFTENDER_TOKEN/);
    assert.match(text, /English:/);
    assert.ok(!/ok":true/.test(text));
  } finally {
    await ctx.close();
  }
});

test('partial configuration (URL without token) stays in catalog mode and names the missing variable', async () => {
  const ctx = await connectClient({
    DRAFTENDER_MCP_URL: 'https://draftender.example.com/api/workspaces/ws/tender/mcp/acc',
  });
  try {
    assert.equal(ctx.config.mode, 'catalog');
    const { tools } = await ctx.client.listTools();
    assert.equal(tools.length, 29);
    const result = await ctx.client.callTool({ name: 'kb_topics', arguments: { action: 'list' } });
    assert.equal(result.isError, true);
    const text = result.content.map((item) => item.text ?? '').join('\n');
    assert.match(text, /DRAFTENDER_TOKEN/);
    assert.match(text, /缺少配置|missing/);
  } finally {
    await ctx.close();
  }
});

test('invalid timeout keeps catalog mode with a clear problem note and never leaks token', async () => {
  const ctx = await connectClient({
    ...baseEnv(),
    DRAFTENDER_TIMEOUT_MS: 'not-a-number',
  });
  try {
    assert.equal(ctx.config.mode, 'catalog');
    const result = await ctx.client.callTool({ name: 'dam_files', arguments: { action: 'list' } });
    assert.equal(result.isError, true);
    const text = result.content.map((item) => item.text ?? '').join('\n');
    assert.match(text, /DRAFTENDER_TIMEOUT_MS/);
    assert.ok(!text.includes(TEST_TOKEN));
  } finally {
    await ctx.close();
  }
});
