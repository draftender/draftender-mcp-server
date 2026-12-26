#!/usr/bin/env node

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createDraftenderServer } from './lib/server.js';
import { getPackageInfo } from './lib/version.js';

async function main() {
  const { server, config } = createDraftenderServer({ env: process.env });
  const transport = new StdioServerTransport();
  await server.connect(transport);
  const { version } = getPackageInfo();
  const mode = config.mode === 'proxy' ? 'proxy mode' : 'catalog mode';
  console.error(`Draftender MCP Server v${version} started (${mode})`);
}

main().catch((error) => {
  console.error('Draftender MCP Server failed to start:', error?.message ?? error);
  process.exit(1);
});
