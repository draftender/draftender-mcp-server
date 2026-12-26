import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCatalogToolNames } from '../lib/catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const REQUIRED_FILES = [
  'README.md',
  'README.en.md',
  'TOOLS.md',
  'LICENSE',
  'CHANGELOG.md',
  'mcp-config-example.json',
  'PUBLISH.md',
  'MANUAL-TEST.md',
  'index.js',
  'catalog.json',
  'package.json',
  'lib/catalog.js',
  'lib/config.js',
  'lib/remote.js',
  'lib/server.js',
];

const PUBLIC_SCAN_FILES = [
  'README.md',
  'README.en.md',
  'TOOLS.md',
  'CHANGELOG.md',
  'LICENSE',
  'mcp-config-example.json',
  'PUBLISH.md',
  'MANUAL-TEST.md',
  'package.json',
  'catalog.json',
  'index.js',
  'lib/catalog.js',
  'lib/config.js',
  'lib/remote.js',
  'lib/server.js',
  'lib/version.js',
];

test('all required deliverables exist', () => {
  for (const file of REQUIRED_FILES) {
    assert.ok(existsSync(path.join(repoRoot, file)), `missing ${file}`);
  }
});

test('public files contain no system debug tool, local paths or test secrets', () => {
  const forbidden = [/system_debug/i, /\/Users\//, /secret-test-token/];
  for (const file of PUBLIC_SCAN_FILES) {
    const text = readFileSync(path.join(repoRoot, file), 'utf8');
    for (const pattern of forbidden) {
      assert.ok(!pattern.test(text), `${file} matched forbidden pattern ${pattern}`);
    }
  }
});

test('README (zh) covers positioning, quick start, clients, catalog mode and security', () => {
  const text = readFileSync(path.join(repoRoot, 'README.md'), 'utf8');
  for (const needle of [
    'Draftender',
    'https://draftender.com/',
    'npx',
    '-y',
    'draftender-mcp-server',
    'DRAFTENDER_MCP_URL',
    'DRAFTENDER_URL',
    'DRAFTENDER_WORKSPACE',
    'DRAFTENDER_PRODUCT',
    'DRAFTENDER_ACCESS',
    'DRAFTENDER_TOKEN',
    'DRAFTENDER_TIMEOUT_MS',
    'Cursor',
    'Claude Code',
    'OpenCode',
    '能力目录',
    'isError',
    '不替人拍板',
    '个人 API 令牌',
    '安全提示',
    'MIT',
    'Streamable HTTP',
  ]) {
    assert.ok(text.includes(needle), `README.md missing ${needle}`);
  }
  assert.ok(!/免费使用|free forever|free to use/i.test(text));
});

test('README.en covers positioning, quick start, clients, catalog mode and security', () => {
  const text = readFileSync(path.join(repoRoot, 'README.en.md'), 'utf8');
  for (const needle of [
    'Draftender',
    'https://draftender.com/',
    'npx',
    'draftender-mcp-server',
    'DRAFTENDER_MCP_URL',
    'DRAFTENDER_TOKEN',
    'Cursor',
    'Claude Code',
    'OpenCode',
    'catalog mode',
    'Security',
    'MIT',
  ]) {
    assert.ok(text.includes(needle), `README.en.md missing ${needle}`);
  }
  assert.ok(!/free to use|free forever/i.test(text));
});

test('TOOLS.md lists every catalog tool and the exclusions', () => {
  const text = readFileSync(path.join(repoRoot, 'TOOLS.md'), 'utf8');
  for (const tool of getCatalogToolNames()) {
    assert.ok(text.includes(`\`${tool}\``), `TOOLS.md missing ${tool}`);
  }
  for (const needle of ['系统调试', '管理员', '内部工具', '排除范围', '标书', '资料库', '知识库', '\u4e0d\u66ff\u4eba\u62cd\u677f']) {
    assert.ok(text.includes(needle), `TOOLS.md missing ${needle}`);
  }
  assert.match(text, /29/);
});

test('LICENSE, CHANGELOG, mcp-config-example and PUBLISH are complete', () => {
  const license = readFileSync(path.join(repoRoot, 'LICENSE'), 'utf8');
  assert.match(license, /MIT License/);
  assert.match(license, /Copyright \(c\) 2026 Draftender/);

  const changelog = readFileSync(path.join(repoRoot, 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /## \[0\.1\.0\] - 2026-12-26/);
  assert.match(changelog, /Proxy mode/);
  assert.match(changelog, /Catalog mode/);

  const example = JSON.parse(readFileSync(path.join(repoRoot, 'mcp-config-example.json'), 'utf8'));
  const server = example.mcpServers?.draftender;
  assert.equal(server.type, 'command');
  assert.equal(server.command, 'npx');
  assert.deepEqual(server.args, ['-y', 'draftender-mcp-server']);
  assert.ok(server.env.DRAFTENDER_MCP_URL.includes('/api/workspaces/'));
  assert.ok(server.env.DRAFTENDER_TOKEN.includes('personal-api-token'));

  const publish = readFileSync(path.join(repoRoot, 'PUBLISH.md'), 'utf8');
  for (const needle of [
    'gh repo create',
    'draftender/draftender-mcp-server',
    'git push',
    'npm publish --access public',
    '--add-topic',
    'npm pack --dry-run',
    'draftender-mcp-server@0.1.0',
    '已发布',
  ]) {
    assert.ok(publish.includes(needle), `PUBLISH.md missing ${needle}`);
  }
});

test('README visual assets exist, are valid SVG and contain no leaked internals', () => {
  const assetDir = path.join(repoRoot, 'docs/assets');
  assert.ok(existsSync(assetDir), 'docs/assets missing');
  const required = [
    'hero.svg', 'hero-en.svg', 'how-it-works.svg', 'how-it-works-en.svg',
    'card-tender.svg', 'card-dam.svg', 'card-kb.svg',
    'card-tender-en.svg', 'card-dam-en.svg', 'card-kb-en.svg',
  ];
  const forbidden = [/system_debug/i, /\/Users\//, /secret-test-token/];
  for (const file of required) {
    const text = readFileSync(path.join(assetDir, file), 'utf8');
    assert.match(text, /^<svg[\s\S]*<\/svg>\s*$/, `${file} is not a complete SVG`);
    for (const pattern of forbidden) assert.ok(!pattern.test(text), `${file} leaked ${pattern}`);
  }

  for (const readme of ['README.md', 'README.en.md']) {
    const text = readFileSync(path.join(repoRoot, readme), 'utf8');
    for (const match of text.matchAll(/docs\/assets\/[a-z0-9-]+\.svg/g)) {
      assert.ok(existsSync(path.join(repoRoot, match[0])), `${readme} references missing ${match[0]}`);
    }
  }
});

test('package.json metadata is publish-ready and files whitelist is tight', () => {
  const pkg = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'draftender-mcp-server');
  assert.equal(pkg.version, '0.1.0');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.bin['draftender-mcp-server'], 'index.js');
  assert.equal(pkg.engines.node, '>=18.0.0');
  assert.ok(pkg.dependencies['@modelcontextprotocol/sdk']);
  assert.ok(pkg.dependencies.zod);
  assert.ok(Array.isArray(pkg.files));
  assert.ok(pkg.files.includes('docs/assets/'), 'README visual assets must ship in the npm package');
  assert.ok(!pkg.files.some((entry) => entry.includes('test') || entry.includes('PUBLISH') || entry.includes('MANUAL')));
  assert.equal(pkg.repository.url, 'git+https://github.com/draftender/draftender-mcp-server.git');
});
