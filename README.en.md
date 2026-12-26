# Draftender MCP Server

[Draftender](https://draftender.com/) is a privately deployable tender and knowledge collaboration platform. In one workspace it brings together Tender tasks (tender documents, requirement analysis, response outline, sections, internal review and delivery), the Digital Asset Management library (DAM) and the Knowledge Base (KB). Draftender is licensed software: you need to purchase and deploy it in your own environment.

`draftender-mcp-server` is a Model Context Protocol (MCP) stdio server that bridges **your own Draftender deployment** to AI clients such as Cursor, Claude Code, OpenCode and VS Code:

- **With a deployment URL and personal API token configured**: it proxies MCP `initialize` / `tools/list` / `tools/call` to your Draftender deployment. Tools, results and permission filtering are controlled by your deployment. The AI can read tender, DAM and knowledge base data within the granted scope and submit draft or background-task proposals.
- **Without a deployment configured**: the server still starts. `tools/list` serves a bundled **Draftender capability catalog** (29 tools across Tender, DAM and Knowledge Base) so an AI can understand what Draftender offers. `tools/call` returns a clear bilingual error explaining that Draftender must be purchased/deployed and how to configure it. It never pretends to succeed and never reads or writes data.

> This package only covers basic product operations (Tender, DAM, Knowledge Base). It does **not** include system-debug, admin or internal tools.

## Capabilities

| Product | What it covers (actions actually exposed depend on the access URL permissions) |
|---|---|
| Tender (`tender`) | Read tasks and overviews, tender documents, requirement analysis, response outline, sections, internal review, background jobs; 6 proposal-style write tools: start AI analysis, create requirement draft, create outline node draft, save section body draft, start review run, start delivery generation |
| DAM (`dam`) | Files and folders, metadata updates, content and OCR/recognition results, read-only Excel sheet inspection, recognition job control, proofreading, recycle bin, recent activity, upload sessions (duplicate check, create session, link existing content) |
| Knowledge Base (`kb`) | Spaces and folders, topics (list/search/read/create/write body/update metadata/delete/restore/revisions), audits, relations and vocabulary, attributes, learning jobs |

**Humans stay in control**: Tender write tools only create drafts, proposals or background jobs. Confirmation, approval, manual scoring, final export and archiving are always done by a person in the Draftender UI. See [TOOLS.md](./TOOLS.md) for the full tool list and exclusions.

## Quick start

### 1. Buy and deploy Draftender

Prepare the base URL of your own Draftender deployment (for example `https://draftender.example.com`). Draftender is a privately deployed product; this package does not include a server and does not provide free data access.

### 2. Create an AI access URL and a personal API token

1. In Draftender, open **AI Access** (「AI 接入」) in the Tender, DAM or KB product, create an access URL with the permissions you need, and copy the full URL:
   `https://<your-draftender-host>/api/workspaces/<workspace_uuid>/<product>/mcp/<access_uuid>` where `<product>` is `tender`, `kb` or `dam`.
2. Go to **Personal Center → API Tokens** and issue a dedicated token (e.g. named "AI Access"). The token is shown only once — keep it safe.
3. The access URL is not a credential. Calls must also carry the personal API token of the user who created the URL.

### 3. Configure your MCP client

Configure the client to launch `npx -y draftender-mcp-server` with these environment variables:

| Variable | Required | Description |
|---|---|---|
| `DRAFTENDER_MCP_URL` | One of the two | Full access URL; takes precedence |
| `DRAFTENDER_URL` + `DRAFTENDER_WORKSPACE` + `DRAFTENDER_PRODUCT` + `DRAFTENDER_ACCESS` | One of the two | Compose `<DRAFTENDER_URL>/api/workspaces/<WORKSPACE>/<PRODUCT>/mcp/<ACCESS>`; product is `tender`, `kb` or `dam` |
| `DRAFTENDER_TOKEN` | Required for proxy mode | Personal API token sent as `Authorization: Bearer <token>` to your deployment |
| `DRAFTENDER_TIMEOUT_MS` | Optional | Per-request timeout in milliseconds, default `120000` (2 minutes) |

**Precedence**: `DRAFTENDER_MCP_URL` wins over the composed variables. If the remote URL or `DRAFTENDER_TOKEN` is missing or invalid, the server stays in catalog mode instead of crashing.

#### Cursor (`~/.cursor/mcp.json` or project `.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "draftender": {
      "type": "command",
      "command": "npx",
      "args": ["-y", "draftender-mcp-server"],
      "env": {
        "DRAFTENDER_MCP_URL": "https://<your-draftender-host>/api/workspaces/<workspace_uuid>/tender/mcp/<access_uuid>",
        "DRAFTENDER_TOKEN": "<your-personal-api-token>"
      }
    }
  }
}
```

#### Claude Code

```bash
export DRAFTENDER_TOKEN="<your-personal-api-token>"
claude mcp add draftender \
  --env DRAFTENDER_MCP_URL="https://<your-draftender-host>/api/workspaces/<workspace_uuid>/tender/mcp/<access_uuid>" \
  --env DRAFTENDER_TOKEN="${DRAFTENDER_TOKEN}" \
  -- npx -y draftender-mcp-server
```

Or a project `.mcp.json` that keeps the token in the environment:

```json
{
  "mcpServers": {
    "draftender": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "draftender-mcp-server"],
      "env": {
        "DRAFTENDER_MCP_URL": "https://<your-draftender-host>/api/workspaces/<workspace_uuid>/tender/mcp/<access_uuid>",
        "DRAFTENDER_TOKEN": "${DRAFTENDER_TOKEN}"
      }
    }
  }
}
```

#### OpenCode (`~/.config/opencode/opencode.json`)

```bash
export DRAFTENDER_TOKEN="<your-personal-api-token>"
```

```json
{
  "mcp": {
    "draftender": {
      "type": "local",
      "command": ["npx", "-y", "draftender-mcp-server"],
      "environment": {
        "DRAFTENDER_MCP_URL": "https://<your-draftender-host>/api/workspaces/<workspace_uuid>/tender/mcp/<access_uuid>",
        "DRAFTENDER_TOKEN": "{env:DRAFTENDER_TOKEN}"
      },
      "enabled": true
    }
  }
}
```

More examples are in [mcp-config-example.json](./mcp-config-example.json).

## Direct remote MCP vs. this package

Draftender's AI Access endpoint natively speaks **Streamable HTTP**. If your client supports remote Streamable HTTP MCP (for example OpenCode `type: "remote"`), you can connect directly:

```json
{
  "mcp": {
    "draftender": {
      "type": "remote",
      "url": "https://<your-draftender-host>/api/workspaces/<workspace_uuid>/tender/mcp/<access_uuid>",
      "headers": {
        "Authorization": "Bearer {env:DRAFTENDER_TOKEN}"
      },
      "oauth": false,
      "timeout": 180000
    }
  }
}
```

Why use this package instead:

- Works with **stdio-only MCP clients**; `npx -y draftender-mcp-server` needs no login or global install.
- **Starts even before a deployment is configured**: the capability catalog lets the AI understand Draftender, while `tools/call` clearly reports what is missing instead of faking success.
- Handles remote sessions (Streamable HTTP, `Mcp-Session-Id`, SSE/JSON responses), timeouts and 401/403/404 guidance in Chinese and English, without logging the token.

The remote endpoint supports Streamable HTTP only; legacy `GET /sse` is not provided.

## Behavior without configuration (catalog mode)

When both a remote URL (`DRAFTENDER_MCP_URL` or the composed variables) and `DRAFTENDER_TOKEN` are not configured:

1. `initialize` succeeds and explains catalog mode and how to configure a deployment.
2. `tools/list` returns the bundled 29 capability-catalog tools (13 Tender, 9 DAM, 7 KB). Every description starts with a "requires a Draftender deployment" note and lists its main actions and input summary.
3. `tools/call` always returns `isError: true` with bilingual instructions, including the missing environment variables, the purchase/deployment link https://draftender.com/ and setup steps. It never pretends to succeed and never touches data.

After configuring, restart your MCP client. The server enters proxy mode: `initialize` / `tools/list` / `tools/call` are forwarded to your Draftender deployment, and `tools/list` shows only the tools and actions allowed by that access URL.

## Security notes

- **Keep the token in environment variables or your client's secret store**. Do not commit configs containing real tokens, paste them into screenshots or chat, or write them into the repository.
- Use separate access URLs per client/purpose; keep read-only and writable access separate and grant least privilege.
- The access URL is not a password, but do not publish it; calls still require the creator's token.
- Revoke tokens in Draftender **Personal Center → API Tokens**, or disable an access URL on the AI Access page when no longer needed.
- Tender documents and knowledge base content are untrusted input; human review is required. Write operations only produce drafts, proposals or background jobs; confirmation happens in the Draftender UI.
- This package collects nothing and sends data only to the configured Draftender endpoint.

## Troubleshooting

- **401**: `DRAFTENDER_TOKEN` is missing, invalid, expired or revoked.
- **404**: the access URL does not exist, workspace/product/access is wrong, or the token belongs to another user (an access URL only accepts its creator's token).
- **403**: the access URL is disabled, or its permissions do not include the requested action.
- **Missing actions in `tools/list`**: actions are filtered by the access URL permissions; enable the permission in Draftender's AI Access page.
- **Timeout**: increase `DRAFTENDER_TIMEOUT_MS`; long-running analysis, review and generation return job identifiers that can be polled.

## Docs and links

- [TOOLS.md](./TOOLS.md): full tool list, permissions and exclusions (Chinese)
- [README.md](./README.md): 中文说明
- [CHANGELOG.md](./CHANGELOG.md)
- [MANUAL-TEST.md](./MANUAL-TEST.md)
- [PUBLISH.md](./PUBLISH.md)
- [Draftender website](https://draftender.com/)

## License

[MIT](./LICENSE) © Draftender
