# 发布指南（维护者）

本文件记录把 `draftender-mcp-server` 公开发布到 GitHub 与 npm 的步骤。

> **当前状态**：公开 GitHub 仓库已创建并推送 `main`：`https://github.com/draftender/draftender-mcp-server`；npm `draftender-mcp-server@0.1.0` 已发布，`latest` 指向 `0.1.0`（新包首次发布期间 npm 自动生成的 `0.0.0-stage` 是占位版本，不是正式版本，不要手动发布或删除）。发布后验证已通过：`npm view draftender-mcp-server version` 返回 `0.1.0`，干净缓存 `npx -y draftender-mcp-server@0.1.0` 冒烟返回 29 个目录工具。

## 包信息

- 包名：`draftender-mcp-server`（无作用域，首次发布即公开）
- 当前版本：`0.1.0`（同步位置：`package.json`、`CHANGELOG.md`）
- 仓库：`https://github.com/draftender/draftender-mcp-server`
- 官网：`https://draftender.com/`
- License：MIT
- Node：`>= 18.0.0`

## 0. 发布前检查（本地，必须全部通过）

```bash
# 1) 安装依赖并运行测试
npm install
npm test

# 2) 确认打包内容干净（不应包含 node_modules、测试、.git、.env 或任何密钥）
npm pack --dry-run

# 3) 确认包名在 npm 未被占用（应返回 404 表示可用）
npm view draftender-mcp-server version

# 4) 确认已登录 npm 且账号正确（发布前需操作者登录）
npm whoami
```

检查清单：

- [ ] `npm test` 全部通过（当前 40 项测试）
- [ ] `npm pack --dry-run` 只包含：`index.js`、`lib/`、`catalog.json`、`docs/assets/`（README 视觉图）、`README.md`、`README.en.md`、`TOOLS.md`、`LICENSE`、`CHANGELOG.md`、`mcp-config-example.json`、`package.json`
- [ ] 仓库内没有任何真实令牌、内部资料、内部代号或内部路径
- [ ] `package.json` 的 `version`、`description`、`repository`、`homepage`、`bugs` 正确
- [ ] 已取得负责人对「创建公开仓库 / push / npm publish」的明确确认
- [ ] 操作者已登录 npm（`npm whoami` 返回有发布权限的账号）

## 1. 创建公开 GitHub 仓库并推送

```bash
# 确认本地分支与提交
git status
git log --oneline -5

# 创建公开仓库并添加 remote（在 draftender 组织下）
gh repo create draftender/draftender-mcp-server \
  --public \
  --description "Draftender MCP Server - stdio MCP bridge and capability catalog for Draftender (Tender, DAM, Knowledge Base)" \
  --source=. \
  --remote=origin

# 推送 main
git push -u origin main
```

给仓库打 topics（便于搜索）：

```bash
gh repo edit draftender/draftender-mcp-server \
  --add-topic mcp \
  --add-topic model-context-protocol \
  --add-topic draftender \
  --add-topic tender \
  --add-topic bid-management \
  --add-topic dam \
  --add-topic knowledge-base \
  --add-topic ai
```

建议同时确认仓库设置：Issues 开启、License 识别为 MIT、默认分支 `main`。

## 2. 发布到 npm

```bash
# 首次发布（无作用域包默认 public；显式 --access public 保持一致）
npm publish --access public
```

发布后验证：

```bash
npm view draftender-mcp-server version
npm view draftender-mcp-server dist-tags
npm view draftender-mcp-server repository.url

# 用 npx 安装并做一次 stdio 能力目录冒烟（未配置部署时应返回能力目录）
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"smoke","version":"0"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | npx -y draftender-mcp-server
```

预期：stderr 出现 `Draftender MCP Server v0.1.0 started (catalog mode)`；stdout 返回 `initialize` 与 `tools/list` 响应，工具数为 29。

## 3. 后续版本发布

1. 更新 `package.json` 的 `version` 与 `CHANGELOG.md`；如有必要同步更新 `TOOLS.md` 末尾的适用版本。
2. 运行 `npm test` 与 `npm pack --dry-run`。
3. 提交并推送：`git commit`、`git tag vX.Y.Z`、`git push && git push --tags`。
4. 发布：`npm publish`（版本号必须递增）。

## 4. 回滚 / 应急

- npm 支持在 72 小时内撤回刚发布的版本：`npm unpublish draftender-mcp-server@0.1.0`（会从 registry 移除该版本；谨慎使用，已依赖该版本的客户端会受影响）。
- GitHub 仓库如需下线，先转私有或删除仓库；发布记录与 CHANGELOG 保留在 Git 历史中。

## 5. 发布状态清单

- [x] 负责人确认在 `draftender` 组织下创建公开仓库
- [x] `gh repo create draftender/draftender-mcp-server --public ...`
- [x] `git push -u origin main`
- [x] 打 topics
- [x] 操作者登录 npm（已完成 `npm whoami` → `xiaohui-zhangxh`）
- [x] `npm publish --access public`（发布 `0.1.0`，web 2FA 确认完成）
- [x] 发布后验证：`npm view draftender-mcp-server version` 返回 `0.1.0`；干净缓存 `npx -y draftender-mcp-server@0.1.0` 冒烟返回 29 个目录工具
- [ ] 在 Draftender 官网 / 文档补充 MCP 介绍与链接（另行确认）
