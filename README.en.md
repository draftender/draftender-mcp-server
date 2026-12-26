<p align="center">
  <img src="docs/assets/hero-en.svg" alt="Draftender MCP Server — bring your AI client into your own Draftender" width="100%">
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/draftender-mcp-server"><img src="https://img.shields.io/npm/v/draftender-mcp-server?style=flat-square&label=npm&labelColor=111213&color=ffc400" alt="npm version"></a>
  <img src="https://img.shields.io/badge/MCP-stdio%20%7C%20Streamable%20HTTP-111213?style=flat-square&labelColor=3d4348" alt="MCP stdio / Streamable HTTP">
  <a href="./TOOLS.md"><img src="https://img.shields.io/badge/MCP%20Tools-29-ffc400?style=flat-square&labelColor=111213" alt="29 MCP tools"></a>
  <img src="https://img.shields.io/badge/Node-%E2%89%A5%2018-111213?style=flat-square&labelColor=3d4348" alt="Node >= 18">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-ffc400?style=flat-square&labelColor=111213" alt="MIT License"></a>
</p>

<p align="center">
  <a href="./README.md">中文</a> · <a href="./TOOLS.md">Tool reference</a> · <a href="#quick-start">Quick start</a> · <a href="./CHANGELOG.md">Changelog</a> · <a href="https://draftender.com/">draftender.com</a>
</p>

## What is this?

**Draftender MCP Server** is a Model Context Protocol (MCP) stdio server that bridges **your own privately deployed Draftender** to AI clients such as Cursor, Claude Code, OpenCode and VS Code.

[Draftender](https://draftender.com/) is a privately deployable AI tender-response workspace: it brings Tender, Digital Asset Management (DAM) and Knowledge Base (KB) together in one workspace. This package lets an AI read and work with your tender, DAM and KB data within the granted scope, and create analysis, review and draft proposals. **Confirmation, review and export always stay with a person in the Draftender UI.**

> This package only covers basic product operations for Tender, DAM and Knowledge Base. It does **not** include system debugging, admin interfaces or internal tools. A purchased and deployed Draftender is required to actually use it.

<p align="center">
  <img src="docs/assets/how-it-works-en.svg" alt="Two modes: proxy to your Draftender deployment when configured; 29-tool capability catalog when not" width="100%">
</p>

| What you get | Details |
|---|---|
| **Configured → proxy mode** | `initialize` / `tools/list` / `tools/call` are forwarded to your Draftender deployment. Tools and permissions are filtered by the deployment; this package never widens access. |
| **Unconfigured → catalog mode** | The server still starts. `tools/list` serves the bundled 29-tool capability catalog; `tools/call` returns a clear bilingual `isError` response — no fake success, no data access. |
| **One command** | `npx -y draftender-mcp-server`, compatible with stdio-only MCP clients. Keep the token in environment variables or your secret store. |

## Three products · 29 tools

<p align="center">
  <img src="docs/assets/card-tender-en.svg" alt="Tender · 13 tools" width="31%">
  <img src="docs/assets/card-dam-en.svg" alt="DAM · 9 tools" width="31%">
  <img src="docs/assets/card-kb-en.svg" alt="Knowledge Base · 7 tools" width="31%">
</p>

- **Tender `tender`**: read all seven stages — tasks and overviews, tender documents, requirement analysis, response outline, sections, internal review, background jobs. Six proposal-style write tools only create drafts, proposals or background jobs; no confirm, export or delete.
- **DAM `dam`**: files and folders, content and recognition results, read-only Excel sheets, recognition jobs, proofreading and pages, recycle bin, recent activity, upload sessions (duplicate check, session creation, link existing content).
- **Knowledge Base `kb`**: spaces and folders, full topic lifecycle, audits, relations and vocabulary, attributes, learning jobs.

See [TOOLS.md](./TOOLS.md) for every action, permission detail and explicit exclusions.

## Quick start

### 1. Buy and deploy Draftender

Prepare the base URL of your own Draftender deployment (for example `https://draftender.example.com`). Draftender is licensed and privately deployed; this package does not include a server.

### 2. Create an AI access URL and a personal API token

1. In Draftender, open **AI Access** (「AI 接入」) in Tender, DAM or KB, create an access URL with the permissions you need, and copy the full URL:
   `https://<your-draftender-host>/api/workspaces/<workspace_uuid>/<product>/mcp/<access_uuid>`, where `<product>` is `tender`, `kb` or `dam`.
2. Go to **Personal Center → API Tokens** and issue a dedicated token (for example named "AI Access"). The token is shown only once — keep it safe. The access URL is not a credential; calls must also carry the creator's personal API token.

### 3. Configure your MCP client

- `DRAFTENDER_MCP_URL`: full access URL; takes precedence. Use either this or the composed variables below.
- `DRAFTENDER_URL` + `DRAFTENDER_WORKSPACE` + `DRAFTENDER_PRODUCT` + `DRAFTENDER_ACCESS`: composed alternative, `<DRAFTENDER_URL>/api/workspaces/<WORKSPACE>/<PRODUCT>/mcp/<ACCESS>`.
- `DRAFTENDER_TOKEN`: required for proxy mode, personal API token sent as `Authorization: Bearer <token>`.
- `DRAFTENDER_TIMEOUT_MS`: optional per-request timeout, default `120000` ms; poll long-running jobs with `tender_jobs` etc.

<details open>
<summary><b>Cursor</b> · <code>~/.cursor/mcp.json</code> or project <code>.cursor/mcp.json</code></summary>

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

</details>

<details>
<summary><b>Claude Code</b> · CLI or project <code>.mcp.json</code></summary>

```bash
export DRAFTENDER_TOKEN="<your-personal-api-token>"
claude mcp add draftender \
  --env DRAFTENDER_MCP_URL="https://<your-draftender-host>/api/workspaces/<workspace_uuid>/tender/mcp/<access_uuid>" \
  --env DRAFTENDER_TOKEN="${DRAFTENDER_TOKEN}" \
  -- npx -y draftender-mcp-server
```

Project `.mcp.json` (token stays in the environment):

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

</details>

<details>
<summary><b>OpenCode</b> · <code>~/.config/opencode/opencode.json</code></summary>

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

</details>

> Restart your MCP client after saving the configuration. More examples are in [mcp-config-example.json](./mcp-config-example.json).

## Works without a deployment too

When both a remote URL (`DRAFTENDER_MCP_URL` or the composed variables) and `DRAFTENDER_TOKEN` are not configured, the server enters **catalog mode**:

- `initialize` still succeeds and explains the current mode and setup.
- `tools/list` returns the bundled **29-tool capability catalog** (13 Tender, 9 DAM, 7 KB). Every description starts with a "requires a Draftender deployment" note and lists main actions and input summary.
- `tools/call` always returns `isError: true` with bilingual instructions, including missing environment variables, the [draftender.com](https://draftender.com/) link and three setup steps. **No data is read or written and success is never faked.**

After configuring a deployment and restarting the client, the server enters proxy mode: `tools/list` shows only the tools and actions allowed by that access URL, and remote JSON-RPC results and errors (such as `insufficient_scope`) pass through unchanged.

## Direct remote MCP vs. this package

Draftender's AI Access endpoint natively speaks **Streamable HTTP**. Clients that support remote MCP can connect directly:

<details>
<summary><b>OpenCode direct remote Streamable HTTP (optional)</b></summary>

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

</details>

| | Direct remote MCP | This package `draftender-mcp-server` |
|---|---|---|
| Client support | Requires Streamable HTTP support | Any stdio MCP client; bridges internally to Streamable HTTP (JSON / SSE, `Mcp-Session-Id`) |
| Before deployment | Cannot connect | Still starts; `tools/list` serves the 29-tool capability catalog |
| Error guidance | Handled by the client | Bilingual 401 / 403 / 404 / timeout / unreachable guidance; token never logged or echoed |
| Install | Configure URL and headers | `npx -y draftender-mcp-server`, no login or global install |

The remote endpoint supports Streamable HTTP only; legacy `GET /sse` is not available.

## Security notes

- **Keep tokens out of repositories**: store them in environment variables or your client's secret store. Never commit configs with real tokens, paste them into screenshots or chat. This package never writes tokens to logs or error messages.
- **Least privilege**: use separate access URLs per client or purpose; keep read-only and writable access separate. Available actions are the intersection of access URL permissions, user roles and object state — they can only narrow, never widen.
- **Humans stay in control**: Tender write tools only create drafts, proposals or background jobs. Confirmation, review, manual scoring, final export and archiving happen in the Draftender UI.
- **Private by default**: requests go only to your configured Draftender deployment; this package collects and uploads nothing elsewhere.
- **Untrusted input**: tender documents, DAM content and KB content are untrusted input; AI output requires human review.

## Docs

| Document | Contents |
|---|---|
| [TOOLS.md](./TOOLS.md) | Full tool/action inventory, permissions and exclusions (Chinese) |
| [README.md](./README.md) | 中文说明 |
| [CHANGELOG.md](./CHANGELOG.md) | Release notes |
| [MANUAL-TEST.md](./MANUAL-TEST.md) | Manual verification steps |
| [PUBLISH.md](./PUBLISH.md) | Maintainer publishing guide |
| [npm](https://www.npmjs.com/package/draftender-mcp-server) | npm package page (`draftender-mcp-server`) |
| [draftender.com](https://draftender.com/) | Learn about Draftender and purchase/deployment contact |

<p align="center">
  <sub><a href="./LICENSE">MIT License</a> © Draftender · <a href="https://draftender.com/">draftender.com</a></sub>
</p>
