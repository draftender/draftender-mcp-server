import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEPLOYMENT_NOTE,
  buildCatalogToolDescription,
  getCatalog,
  getCatalogToolNames,
  getCatalogTools,
} from '../lib/catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const expectedNamesPath = path.join(__dirname, 'fixtures', 'source-tool-names.json');

const EXPECTED_ACTIONS = {
  tender_tasks: ['list', 'get'],
  tender_documents: ['list', 'outline'],
  tender_interpret: ['list', 'get'],
  tender_outline: ['tree'],
  tender_sections: ['list', 'get'],
  tender_review: ['get'],
  tender_jobs: ['get'],
  tender_analysis: ['start'],
  tender_interpret_write: ['create'],
  tender_outline_write: ['create'],
  tender_section_write: ['save'],
  tender_review_write: ['start'],
  tender_delivery_write: ['generate'],
  dam_files: ['list', 'get', 'history', 'download_info', 'rename', 'move', 'trash'],
  dam_folders: ['create', 'rename', 'move', 'delete'],
  dam_read: ['content', 'recognition', 'pages', 'page_raw', 'assembled', 'figures'],
  dam_sheets: ['describe', 'read', 'query', 'search'],
  dam_recognize: ['job', 'jobs', 'stats', 'start', 'stop', 'pause', 'resume', 'retag', 'reindex'],
  dam_proofread: ['save_page', 'rerun', 'reassemble', 'image_visual', 'replace_image'],
  dam_recycle: ['list', 'restore'],
  dam_operations: ['list'],
  dam_upload: ['protocol', 'issue_token', 'check_duplicate', 'link_existing'],
  kb_spaces: ['list', 'get', 'stats', 'recent'],
  kb_folders: ['list', 'search', 'create', 'rename', 'move', 'delete'],
  kb_topics: [
    'list', 'search', 'get', 'revisions', 'revision_get', 'create', 'write_body',
    'update_meta', 'move', 'delete', 'restore', 'discard_draft',
  ],
  kb_audit: ['notes', 'provenances', 'submit', 'withdraw', 'review', 'review_provenance'],
  kb_relations: ['list', 'get_vocab', 'create', 'delete', 'set_vocab'],
  kb_attributes: ['list_types', 'get_values', 'set_values'],
  kb_learn: ['list_jobs', 'get_job', 'list_changes', 'start_job', 'update_change', 'end_job', 'review_job'],
};

test('catalog covers tender / dam / kb tools with exact expected actions', () => {
  const catalog = getCatalog();
  const names = catalog.tools.map((tool) => tool.name);
  assert.equal(names.length, 29);
  assert.deepEqual([...names].sort(), Object.keys(EXPECTED_ACTIONS).sort());
  const byProduct = { tender: 0, dam: 0, kb: 0 };
  for (const tool of catalog.tools) {
    byProduct[tool.product] += 1;
    assert.deepEqual(
      tool.actions.map((action) => action.name),
      EXPECTED_ACTIONS[tool.name],
      `actions mismatch for ${tool.name}`,
    );
    assert.ok(tool.summary.includes('Draftender'), `${tool.name} summary mentions Draftender`);
    assert.ok(tool.input.length > 0, `${tool.name} has input hint`);
  }
  assert.deepEqual(byProduct, { tender: 13, dam: 9, kb: 7 });
});

test('catalog never includes system debug, admin or internal tools', () => {
  const catalog = getCatalog();
  const names = catalog.tools.map((tool) => tool.name);
  const raw = readFileSync(path.join(repoRoot, 'catalog.json'), 'utf8');
  for (const name of names) {
    assert.match(name, /^(tender|dam|kb)_[a-z_]+$/);
    assert.ok(!/system_debug|admin|internal|debug/i.test(name), `unexpected tool ${name}`);
  }
  assert.ok(!names.includes('system_debug_sql'));
  assert.ok(!/system_debug/i.test(raw));
  assert.ok(!/apps\/|@[a-z-]+\/|#\d{3,}/.test(raw));
});

test('MCP tool definitions include catalog fields and deployment note', () => {
  const tools = getCatalogTools();
  assert.equal(tools.length, 29);
  for (const tool of tools) {
    const catalogTool = getCatalog().tools.find((entry) => entry.name === tool.name);
    assert.equal(tool.description, buildCatalogToolDescription(catalogTool));
    assert.ok(tool.description.startsWith(DEPLOYMENT_NOTE));
    assert.ok(tool.description.includes('需要自有 Draftender 部署'));
    assert.equal(tool.inputSchema.type, 'object');
    assert.deepEqual(tool.inputSchema.required, ['action']);
    assert.deepEqual(tool.inputSchema.properties.action.enum, catalogTool.actions.map((action) => action.name));
    assert.deepEqual(tool.inputSchema.properties.input.type, 'object');
  }
});

test('catalog tool names match the product tool definitions snapshot (and optional live source list)', () => {
  const fixtureNames = JSON.parse(readFileSync(expectedNamesPath, 'utf8'));
  assert.equal(fixtureNames.length, 29);
  assert.deepEqual([...getCatalogToolNames()].sort(), [...fixtureNames].sort());

  const liveListPath = process.env.DRAFTENDER_EXPECTED_TOOLS_FILE;
  if (liveListPath && existsSync(liveListPath)) {
    const liveNames = JSON.parse(readFileSync(liveListPath, 'utf8'));
    assert.equal(liveNames.length, 29);
    assert.deepEqual([...getCatalogToolNames()].sort(), [...liveNames].sort());
  }
});
