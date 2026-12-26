# Draftender MCP Server

[Draftender](https://draftender.com/) 是私有化部署的标书与知识协作平台：在同一个工作区里管理智慧标书任务（招标文件、招标解读、响应大纲、正文章节、内部评审与交付）、资料库（DAM）和知识库（KB）。Draftender 需要购买并部署到你自己的环境后使用。

`draftender-mcp-server` 是一个 Model Context Protocol（MCP）stdio 服务端：把**你自己部署的 Draftender** 的 AI 接入能力桥接给 Cursor、Claude Code、OpenCode、VS Code 等支持 stdio 的 AI 客户端。它提供两部分能力：

- **已配置 Draftender 部署地址与个人 API 令牌**：把 MCP 的 `initialize` / `tools/list` / `tools/call` 代理到你的 Draftender 部署，工具与权限过滤结果完全由部署端决定；AI 可以在授权范围内读取标书、资料库和知识库内容，并提交草稿或后台任务提案。
- **未配置部署时**：服务仍会启动，`tools/list` 返回随包内置的 **Draftender 能力目录**（覆盖标书 / 资料库 / 知识库 3 个产品共 29 个工具），方便 AI 先理解 Draftender 能做什么；此时 `tools/call` 会返回清晰的中英文错误提示，说明需要购买 / 部署并如何配置，不会假装成功，也不会读写任何数据。

> 本包只包含基础功能操作类工具（标书 / 资料库 / 知识库）；**不包含**系统调试、管理员接口或任何内部工具。

## 功能范围

| 产品 | 能做什么（实际可用动作由接入地址权限决定） |
|---|---|
| 智慧标书（`tender`） | 读任务与概览、招标文件、招标解读、响应大纲、正文章节、内部评审、后台任务；6 个提案式写工具：发起 AI 分析、新增解读项草稿、新增大纲节点草稿、保存章节正文草稿、发起评审运行、发起交付生成任务 |
| 资料库（`dam`） | 列文件与目录、读写元信息、读内容与识别结果、只读读取 Excel 表格、识别任务控制、校对页稿、回收站、最近动态、上传会话（查重、建会话、把已有内容链接到目录） |
| 知识库（`kb`） | 空间与目录、知识点列 / 搜 / 读 / 建 / 写正文 / 改元信息 / 删 / 恢复 / 版本、审核、关系与词表、属性值、学习任务 |

**不替人拍板**：标书的写工具只产生草稿、建议或后台任务；确认、审核、人工评分、定稿导出 / 归档仍在 Draftender 页面由人完成。完整工具清单与排除范围见 [TOOLS.md](./TOOLS.md)。

## 快速开始

### 1. 购买并部署 Draftender

准备好你自己的 Draftender 访问地址（例如 `https://draftender.example.com`）。Draftender 是私有化部署产品，本包不自带服务端，也不提供免费数据访问。

### 2. 创建 AI 接入地址与个人 API 令牌

1. 在 Draftender 对应产品（智慧标书 / 资料库 / 知识库）侧栏进入「AI 接入」，新建一个接入地址，按用途勾选权限，复制完整 URL，形如：
   `https://<your-draftender-host>/api/workspaces/<workspace_uuid>/<product>/mcp/<access_uuid>`，其中 `<product>` 为 `tender`、`kb` 或 `dam`。
2. 到「个人中心 → API 令牌」签发一个专用令牌（建议命名「AI 接入」）。令牌只显示一次，请妥善保存。
3. 接入地址不是凭据；调用时仍需携带创建者本人的个人 API 令牌。

### 3. 配置 MCP 客户端

在客户端配置里用 `npx -y draftender-mcp-server` 启动本包，并设置环境变量：

| 环境变量 | 必填 | 说明 |
|---|---|---|
| `DRAFTENDER_MCP_URL` | 二选一 | 完整接入地址，优先级最高 |
| `DRAFTENDER_URL` + `DRAFTENDER_WORKSPACE` + `DRAFTENDER_PRODUCT` + `DRAFTENDER_ACCESS` | 二选一 | 由站点地址、工作区、产品（`tender` / `kb` / `dam`）与接入地址拼出 `<DRAFTENDER_URL>/api/workspaces/<WORKSPACE>/<PRODUCT>/mcp/<ACCESS>` |
| `DRAFTENDER_TOKEN` | 配置部署地址时必填 | 个人 API 令牌，会以 `Authorization: Bearer <令牌>` 发送到你的部署 |
| `DRAFTENDER_TIMEOUT_MS` | 可选 | 单次远端请求超时，默认 `120000` 毫秒（2 分钟）；长任务建议用 `tender_jobs` 等轮询 |

**优先级**：`DRAFTENDER_MCP_URL` 优先于组合变量；只要远端地址或 `DRAFTENDER_TOKEN` 缺失、或配置不合法，服务就进入能力目录模式（不会崩溃）。

#### Cursor（`~/.cursor/mcp.json` 或项目 `.cursor/mcp.json`）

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

命令行接入（令牌留在你的 shell 环境中）：

```bash
export DRAFTENDER_TOKEN="<your-personal-api-token>"
claude mcp add draftender \
  --env DRAFTENDER_MCP_URL="https://<your-draftender-host>/api/workspaces/<workspace_uuid>/tender/mcp/<access_uuid>" \
  --env DRAFTENDER_TOKEN="${DRAFTENDER_TOKEN}" \
  -- npx -y draftender-mcp-server
```

项目根 `.mcp.json`（不落盘令牌）：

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

#### OpenCode（`~/.config/opencode/opencode.json`）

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

更多客户端配置示例见 [mcp-config-example.json](./mcp-config-example.json)。

## 直接连接远程 MCP 与使用本包的差别

Draftender 的 AI 接入端点原生支持 **Streamable HTTP**。如果你的客户端本身支持远程 Streamable HTTP MCP（例如 OpenCode 的 `type: "remote"`），可以直接配置接入地址与 `Authorization: Bearer <令牌>`：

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

本包（`draftender-mcp-server`）的增量价值：

- 支持**只提供 stdio** 的 MCP 客户端；`npx -y draftender-mcp-server` 即可运行，无需登录或全局安装。
- **未配置部署时也能启动**：先用能力目录让 AI 理解 Draftender 提供哪些功能，`tools/call` 会提示需要部署与配置，不会假成功。
- 统一处理远端会话（Streamable HTTP、`Mcp-Session-Id`、SSE / JSON 响应）、超时、401/403/404 等错误的中英文提示，并且不把令牌写进日志或错误信息。

远程端点只支持 Streamable HTTP，不提供旧版 `GET /sse`。

## 未配置时的行为（能力目录模式）

当 `DRAFTENDER_MCP_URL`（或组合变量）与 `DRAFTENDER_TOKEN` 没有同时配置好时：

1. `initialize` 仍会成功，说明当前是能力目录模式与配置方法。
2. `tools/list` 返回内置的 29 个能力目录工具（标书 13 个、资料库 9 个、知识库 7 个），每个工具描述都以「需要自有 Draftender 部署」开头，列出主要动作与输入摘要。
3. `tools/call` 一律返回 `isError: true` 的中英文说明，包含缺少的环境变量、购买 / 部署链接 https://draftender.com/ 与配置步骤；不会读写任何数据，也不会返回成功结果。

配置完成后重启 MCP 客户端，服务进入代理模式：`initialize` / `tools/list` / `tools/call` 会转发到你自己的 Draftender 部署，`tools/list` 只显示该接入地址权限内的工具与动作。

## 安全提示

- **令牌只放环境变量或客户端的密钥存储**，不要写进提交到仓库的配置文件、截图或聊天记录；不要把带真实令牌的 `mcp.json` 提交到 Git。
- 不同客户端 / 用途使用不同接入地址；「只读」和「可写」分开建地址，权限最小化。
- 接入地址本身不是密码，但也不要公开；拿到地址仍需要创建者本人的令牌。
- 不再使用时到 Draftender「个人中心 → API 令牌」吊销令牌，或在「AI 接入」页面停用对应地址。
- 工具返回的招标文件、知识库内容等属于不可信输入，AI 的结论需要人工复核；写操作只是草稿 / 提案 / 后台任务，确认仍在 Draftender 页面完成。
- 本包不收集、不上传任何数据到 Draftender 之外的地址；所有请求只发往你配置的 `DRAFTENDER_MCP_URL`（或组合出来的地址）。

## 常见问题

- **调用报 401**：`DRAFTENDER_TOKEN` 缺失、无效、过期或已吊销。到「个人中心 → API 令牌」重新确认。
- **调用报 404**：接入地址不存在、工作区 / 产品 / 接入地址拼错，或使用了别人的令牌（地址只认创建者本人的令牌）。
- **调用报 403**：接入地址已停用，或当前地址权限没有勾选该动作。
- **工具列表里少了某些动作**：`tools/list` 按接入地址勾选的权限过滤；到 Draftender「AI 接入」页面补勾权限。
- **超时**：调大 `DRAFTENDER_TIMEOUT_MS`；分析、评审、生成等长任务会返回任务标识，用 `tender_jobs` 等工具轮询。

## 文档与链接

- [TOOLS.md](./TOOLS.md)：完整工具清单、权限范围与排除范围
- [README.en.md](./README.en.md)：English README
- [CHANGELOG.md](./CHANGELOG.md)：版本变更记录
- [MANUAL-TEST.md](./MANUAL-TEST.md)：发布前手工测试步骤
- [PUBLISH.md](./PUBLISH.md)：发布到 npm 与 GitHub 的流程（维护者）
- [Draftender 官网](https://draftender.com/)

## License

[MIT](./LICENSE) © Draftender
