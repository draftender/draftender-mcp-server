# 手工测试指南

发布前可以按本指南手工检查包的行为；自动化测试已覆盖大部分场景（`npm test`）。

## 准备

```bash
cd /path/to/draftender-mcp-server
node -v    # 需要 >= 18
npm install
```

## 1. 运行自动化测试

```bash
npm test
```

预期：40 项测试全部通过（config、catalog、catalog mode、proxy mode、docs、stdio 冒烟）。

## 2. 检查打包内容

```bash
npm pack --dry-run
```

预期只包含：

- `package.json`
- `index.js`
- `lib/catalog.js`、`lib/config.js`、`lib/remote.js`、`lib/server.js`、`lib/version.js`
- `catalog.json`
- `docs/assets/*.svg`（README 视觉图）
- `README.md`、`README.en.md`、`TOOLS.md`、`LICENSE`、`CHANGELOG.md`、`mcp-config-example.json`

不应包含 `node_modules/`、`test/`、`.git/`、`.env`、`PUBLISH.md`、`MANUAL-TEST.md`、`*.tgz`。

## 3. stdio 冒烟（未配置 → 能力目录模式）

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"manual","version":"0"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"tender_tasks","arguments":{"action":"list"}}}' \
  | node index.js
```

预期：

- stderr：`Draftender MCP Server v0.1.0 started (catalog mode)`
- stdout 第 1 条：`initialize` 结果，`serverInfo.name` 为 `draftender-mcp-server`，`instructions` 说明能力目录模式与配置方法。
- stdout 第 2 条：`tools/list` 返回 29 个工具，每个描述以「需要自有 Draftender 部署」开头；不包含任何系统调试 / 管理员工具。
- stdout 第 3 条：`tools/call` 返回 `isError: true`，文本为中文 + 英文错误说明，包含 `https://draftender.com/` 与 `DRAFTENDER_TOKEN`。

## 4. stdio 冒烟（已配置 → 代理模式，本地 mock）

可用一段临时 Node 脚本起一个 mock 远端，或直接依赖自动化测试覆盖（`test/proxy.test.js`、`test/stdio.test.js`）。手工方式：

```bash
DRAFTENDER_MCP_URL="https://your-draftender-host/api/workspaces/<workspace_uuid>/tender/mcp/<access_uuid>" \
DRAFTENDER_TOKEN="<your-personal-api-token>" \
node index.js
```

预期：

- stderr：`Draftender MCP Server v0.1.0 started (proxy mode)`。
- 客户端发 `initialize` 会转发到你的部署并返回部署端的 `serverInfo` / `instructions`。
- `tools/list` 返回该接入地址权限过滤后的工具；`tools/call` 结果或错误原样返回。
- 令牌不会出现在 stderr / stdout / 错误提示中。

## 5. 临时目录安装检查（发布前）

```bash
npm pack
mkdir -p /tmp/draftender-mcp-manual && cd /tmp/draftender-mcp-manual
npm init -y
npm install /path/to/draftender-mcp-server/draftender-mcp-server-0.1.0.tgz
ls node_modules/.bin/draftender-mcp-server
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"manual","version":"0"}}}' \
  | node node_modules/.bin/draftender-mcp-server
rm -rf /tmp/draftender-mcp-manual
```

预期：bin 链接存在，能返回 `initialize` 结果且 stderr 显示 `catalog mode`。清理时删除临时目录与仓库里的 `.tgz`。

## 检查清单

- [ ] `npm test` 通过
- [ ] `npm pack --dry-run` 内容干净
- [ ] 未配置时 `tools/list` 返回 29 个目录工具且描述标注需要部署
- [ ] 未配置时 `tools/call` 返回 `isError: true` 中英文提示
- [ ] 已配置时 `initialize` / `tools/list` / `tools/call` 正确代理到远端
- [ ] 错误路径（401/403/404/超时/不可达）信息清晰且不泄露令牌
- [ ] 打包安装后 bin 可运行
