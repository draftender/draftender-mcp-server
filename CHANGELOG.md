# Changelog

All notable changes to `draftender-mcp-server` are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-26

### Added

- Initial public-ready release of `draftender-mcp-server`: a stdio MCP server that bridges Draftender AI Access endpoints.
- **Proxy mode**: when a remote URL and `DRAFTENDER_TOKEN` are configured, `initialize`, `tools/list` and `tools/call` are forwarded to the user's own Draftender deployment over Streamable HTTP (JSON or SSE responses, `Mcp-Session-Id` handling, permission-filtered tool lists, remote JSON-RPC error passthrough).
- **Catalog mode**: when unconfigured, invalidly configured, or missing a token, the server still starts and serves a bundled capability catalog for `tools/list` (29 tools across Tender, DAM and Knowledge Base). `tools/call` returns a bilingual (`zh` / `en`) `isError: true` message explaining that a Draftender deployment is required and how to configure it; it never pretends to succeed.
- Configuration via `DRAFTENDER_MCP_URL` or `DRAFTENDER_URL` + `DRAFTENDER_WORKSPACE` + `DRAFTENDER_PRODUCT` + `DRAFTENDER_ACCESS`, plus `DRAFTENDER_TOKEN` and optional `DRAFTENDER_TIMEOUT_MS` (default 120000 ms).
- Actionable bilingual errors for HTTP 401 / 403 / 404 / 429 / 5xx, timeouts and network failures; tokens are never logged or echoed in error messages.
- Documentation: Chinese and English README, `TOOLS.md` (tool inventory, permissions and explicit exclusions), `mcp-config-example.json`, `MANUAL-TEST.md`, `PUBLISH.md`.
- Automated tests using `node --test` with a local mock Streamable HTTP MCP server covering both modes, env resolution, error paths, SSE/JSON transports, stdio smoke tests and catalog-vs-source tool name consistency.

### Scope

- Includes only basic product operations for Tender (`tender`), DAM (`dam`) and Knowledge Base (`kb`) tools.
- Excludes system-debug MCP, admin interfaces, internal tools, workspace/member settings and confirmation/export actions.
- Write tools only create drafts, proposals or background jobs; humans confirm and export in the Draftender UI.
