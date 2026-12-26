import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DEPLOYMENT_NOTE = '[需要自有 Draftender 部署 / requires a Draftender deployment]';
export const DRAFTENDER_WEBSITE = 'https://draftender.com/';

const toolSchema = z.object({
  name: z.string().regex(/^(tender|dam|kb)_[a-z_]+$/),
  product: z.enum(['tender', 'dam', 'kb']),
  summary: z.string().min(1),
  actions: z
    .array(
      z.object({
        name: z.string().regex(/^[a-z_]+$/),
        description: z.string().min(1),
      }),
    )
    .min(1),
  input: z.string().min(1),
});

const catalogSchema = z.object({
  schema: z.literal(1),
  name: z.string().min(1),
  summary: z.string().min(1),
  products: z.array(
    z.object({
      id: z.enum(['tender', 'dam', 'kb']),
      name: z.string().min(1),
      description: z.string().min(1),
    }),
  ),
  tools: z.array(toolSchema).min(1),
});

let cachedCatalog = null;

export function getCatalog() {
  if (!cachedCatalog) {
    const file = path.join(__dirname, '..', 'catalog.json');
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    cachedCatalog = catalogSchema.parse(parsed);
  }
  return cachedCatalog;
}

export function getCatalogToolNames() {
  return getCatalog().tools.map((tool) => tool.name);
}

export function buildCatalogToolDescription(tool) {
  const actions = tool.actions.map((action) => `${action.name}：${action.description}`).join('；');
  return `${DEPLOYMENT_NOTE} ${tool.summary} 主要动作：${actions}。输入字段：${tool.input}`;
}

let cachedToolDefinitions = null;

/** Catalog rendered as MCP tools/list entries (name, description, inputSchema). */
export function getCatalogTools() {
  if (!cachedToolDefinitions) {
    cachedToolDefinitions = getCatalog().tools.map((tool) => ({
      name: tool.name,
      description: buildCatalogToolDescription(tool),
      inputSchema: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: tool.actions.map((action) => action.name),
            description: '动作 / action',
          },
          input: {
            type: 'object',
            description: tool.input,
            additionalProperties: true,
          },
        },
        required: ['action'],
      },
    }));
  }
  return cachedToolDefinitions;
}

export function buildCatalogInstructions() {
  const catalog = getCatalog();
  return [
    'Draftender MCP Server（能力目录模式 / catalog mode）。',
    '当前没有配置 Draftender 部署地址或令牌，因此 tools/list 只返回 Draftender 能力目录：涵盖智慧标书（tender）、资料库（DAM）、知识库（KB）的基础操作；tools/call 会明确提示需要部署，不会真正读写任何数据。',
    `要实际使用这些能力：购买并部署 Draftender（${DRAFTENDER_WEBSITE}），在对应产品的「AI 接入」页面创建接入地址，在个人中心签发个人 API 令牌，然后配置 DRAFTENDER_MCP_URL（或 DRAFTENDER_URL + DRAFTENDER_WORKSPACE + DRAFTENDER_PRODUCT + DRAFTENDER_ACCESS）与 DRAFTENDER_TOKEN，并重启 MCP 客户端。`,
    'English: Draftender MCP Server is running in catalog mode because no deployment URL/token is configured. tools/list shows the Draftender capability catalog (Tender, DAM, Knowledge Base); tools/call explains that a Draftender deployment is required and never pretends to succeed. To use it, buy and deploy Draftender, create an AI access URL and a personal API token, configure the environment variables above, and restart your MCP client.',
  ].join('\n');
}

export function buildNotConfiguredMessage(toolName, config = {}) {
  const reasons = [];
  if (Array.isArray(config.missing) && config.missing.length > 0) {
    reasons.push(`缺少配置 / missing: ${config.missing.join('; ')}`);
  }
  if (Array.isArray(config.problems) && config.problems.length > 0) {
    reasons.push(`配置无效 / invalid: ${config.problems.join('; ')}`);
  }
  const reasonText = reasons.length > 0 ? reasons.join(' | ') : '未配置 DRAFTENDER_MCP_URL / DRAFTENDER_TOKEN';
  return [
    `无法执行工具「${toolName}」：Draftender MCP 尚未配置，当前为能力目录模式（catalog mode），不会读写任何数据。`,
    `原因 / Reason：${reasonText}`,
    '',
    '要实际使用 Draftender 能力：',
    `1. 购买并部署 Draftender：${DRAFTENDER_WEBSITE} ，在对应产品（智慧标书 / 资料库 / 知识库）的「AI 接入」创建接入地址，并在个人中心签发个人 API 令牌。`,
    '2. 配置环境变量：DRAFTENDER_MCP_URL=<完整接入地址>（或 DRAFTENDER_URL + DRAFTENDER_WORKSPACE + DRAFTENDER_PRODUCT + DRAFTENDER_ACCESS），以及 DRAFTENDER_TOKEN=<个人 API 令牌>。',
    '3. 重启 MCP 客户端后重新连接。',
    '',
    `English: Tool "${toolName}" cannot run yet. Draftender MCP is not configured and is running in catalog mode — no data is read or written. Buy and deploy Draftender (${DRAFTENDER_WEBSITE}), create an AI access URL and a personal API token in Draftender, set DRAFTENDER_MCP_URL (or DRAFTENDER_URL + DRAFTENDER_WORKSPACE + DRAFTENDER_PRODUCT + DRAFTENDER_ACCESS) and DRAFTENDER_TOKEN, then restart your MCP client.`,
  ].join('\n');
}
