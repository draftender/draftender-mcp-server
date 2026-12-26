import { z } from 'zod';

export const PRODUCTS = Object.freeze(['tender', 'dam', 'kb']);
export const DEFAULT_TIMEOUT_MS = 120000;
export const MAX_TIMEOUT_MS = 600000;

const ENV_KEYS = [
  'DRAFTENDER_MCP_URL',
  'DRAFTENDER_URL',
  'DRAFTENDER_WORKSPACE',
  'DRAFTENDER_PRODUCT',
  'DRAFTENDER_ACCESS',
  'DRAFTENDER_TOKEN',
  'DRAFTENDER_TIMEOUT_MS',
];

const timeoutSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, '必须是正整数')
  .transform((value) => Number(value))
  .refine(
    (value) => Number.isSafeInteger(value) && value >= 1 && value <= MAX_TIMEOUT_MS,
    `必须在 1–${MAX_TIMEOUT_MS} 毫秒之间`,
  );

function clean(value) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function validateHttpUrl(value, envName, problems) {
  const cleaned = value.replace(/\/+$/, '');
  try {
    const url = new URL(cleaned);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      problems.push(`${envName} 必须以 http:// 或 https:// 开头`);
      return null;
    }
    return cleaned;
  } catch {
    problems.push(`${envName} 不是合法的 URL`);
    return null;
  }
}

/**
 * Resolve environment configuration.
 *
 * Proxy mode requires a remote URL (DRAFTENDER_MCP_URL, or the composed
 * DRAFTENDER_URL + DRAFTENDER_WORKSPACE + DRAFTENDER_PRODUCT + DRAFTENDER_ACCESS)
 * and DRAFTENDER_TOKEN. Anything missing or invalid keeps the server in catalog
 * mode so tools/list still works without a deployment.
 */
export function resolveConfig(env = process.env) {
  const raw = {};
  for (const key of ENV_KEYS) raw[key] = typeof env?.[key] === 'string' ? env[key] : undefined;

  const missing = [];
  const problems = [];
  let timeoutMs = DEFAULT_TIMEOUT_MS;

  const rawTimeout = clean(raw.DRAFTENDER_TIMEOUT_MS);
  if (rawTimeout !== undefined) {
    const parsedTimeout = timeoutSchema.safeParse(rawTimeout);
    if (parsedTimeout.success) {
      timeoutMs = parsedTimeout.data;
    } else {
      const reason = parsedTimeout.error.issues?.[0]?.message ?? `必须在 1–${MAX_TIMEOUT_MS} 毫秒之间`;
      problems.push(`DRAFTENDER_TIMEOUT_MS 不合法：${reason}`);
    }
  }

  const directUrl = clean(raw.DRAFTENDER_MCP_URL);
  const baseUrl = clean(raw.DRAFTENDER_URL);
  const workspace = clean(raw.DRAFTENDER_WORKSPACE);
  const product = clean(raw.DRAFTENDER_PRODUCT);
  const access = clean(raw.DRAFTENDER_ACCESS);

  let mcpUrl = null;
  let urlSource = null;

  if (directUrl !== undefined) {
    urlSource = 'DRAFTENDER_MCP_URL';
    mcpUrl = validateHttpUrl(directUrl, 'DRAFTENDER_MCP_URL', problems);
  } else {
    const anyPart = [baseUrl, workspace, product, access].some((value) => value !== undefined);
    if (!anyPart) {
      missing.push(
        'DRAFTENDER_MCP_URL（或 DRAFTENDER_URL + DRAFTENDER_WORKSPACE + DRAFTENDER_PRODUCT + DRAFTENDER_ACCESS）',
      );
    } else {
      const parts = [
        ['DRAFTENDER_URL', baseUrl],
        ['DRAFTENDER_WORKSPACE', workspace],
        ['DRAFTENDER_PRODUCT', product],
        ['DRAFTENDER_ACCESS', access],
      ];
      for (const [name, value] of parts) {
        if (value === undefined) missing.push(name);
      }
      if (product !== undefined && !PRODUCTS.includes(product)) {
        problems.push(`DRAFTENDER_PRODUCT 只能是 ${PRODUCTS.join(' / ')}（当前：${product}）`);
      }
      if (baseUrl !== undefined) {
        const normalizedBase = validateHttpUrl(baseUrl, 'DRAFTENDER_URL', problems);
        if (
          normalizedBase !== null &&
          workspace !== undefined &&
          access !== undefined &&
          product !== undefined &&
          PRODUCTS.includes(product)
        ) {
          mcpUrl = `${normalizedBase}/api/workspaces/${encodeURIComponent(workspace)}/${product}/mcp/${encodeURIComponent(access)}`;
          urlSource = 'composed';
        }
      }
    }
  }

  const token = clean(raw.DRAFTENDER_TOKEN);
  if (token === undefined) missing.push('DRAFTENDER_TOKEN');

  const mode = problems.length === 0 && missing.length === 0 && mcpUrl !== null && token !== undefined ? 'proxy' : 'catalog';

  return {
    mode,
    configured: mode === 'proxy',
    mcpUrl,
    urlSource,
    token: token ?? null,
    timeoutMs,
    missing,
    problems,
  };
}
