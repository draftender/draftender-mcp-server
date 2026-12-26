<p align="center">
  <img src="docs/assets/hero.svg" alt="Draftender MCP Server — 把 Draftender 接进你的 AI 客户端" width="100%">
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/draftender-mcp-server"><img src="https://img.shields.io/npm/v/draftender-mcp-server?style=flat-square&label=npm&labelColor=111213&color=ffc400" alt="npm version"></a>
  <img src="https://img.shields.io/badge/MCP-stdio%20%7C%20Streamable%20HTTP-111213?style=flat-square&labelColor=3d4348" alt="MCP stdio / Streamable HTTP">
  <a href="./TOOLS.md"><img src="https://img.shields.io/badge/MCP%20Tools-29-ffc400?style=flat-square&labelColor=111213" alt="29 MCP tools"></a>
  <img src="https://img.shields.io/badge/Node-%E2%89%A5%2018-111213?style=flat-square&labelColor=3d4348" alt="Node >= 18">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-ffc400?style=flat-square&labelColor=111213" alt="MIT License"></a>
</p>

<p align="center">
  <a href="./README.en.md">English</a> · <a href="./TOOLS.md">工具清单</a> · <a href="#快速开始">快速开始</a> · <a href="./CHANGELOG.md">更新日志</a> · <a href="https://draftender.com/">draftender.com</a>
</p>

## 是什么

**Draftender MCP Server** 是一个 Model Context Protocol (MCP) stdio 服务端，把**你自己的 Draftender 私有化部署**接进 Cursor、Claude Code、OpenCode、VS Code 等 AI 客户端。

[Draftender](https://draftender.com/) 是私有化部署的 AI 招投标响应工作台：在同一个工作区里管理智慧标书、资料库（DAM）和知识库（KB）。本包让 AI 在授权范围内读标书、查资料、用知识库，并把分析、评审与草稿写成提案；**确认、审核与导出仍在工作台由人完成，不替人拍板**。需要购买并部署 Draftender 后实际可用。

> 只包含标书 / 资料库 / 知识库的基础功能操作类工具；不包含系统调试、管理员接口或内部工具。

<p align="center">
  <img src="docs/assets/how-it-works.svg" alt="Draftender MCP Server 两种工作方式：已配置时代理到你的部署；未配置时提供 29 个工具的能力目录" width="100%">
</p>

| 你能得到什么 | 说明 |
|---|---|
| **已配置 → 代理模式** | `initialize` / `tools/list` / `tools/call` 转发到你的 Draftender 部署；工具与权限过滤结果由部署端决定，本包不放大权限。 |
| **未配置 → 能力目录** | 服务照常启动，`tools/list` 返回 29 个工具的内置目录；`tools/call` 返回清晰的 `isError` 中英文提示，不假装成功、不读写数据。 |
| **一条命令即用** | `npx -y draftender-mcp-server`，兼容只提供 stdio 的 MCP 客户端；令牌只放环境变量或密钥存储。 |

## 三个产品 · 29 个工具

<p align="center">
  <img src="docs/assets/card-tender.svg" alt="智慧标书 · 13 个工具" width="31%">
  <img src="docs/assets/card-dam.svg" alt="资料库 · 9 个工具" width="31%">
  <img src="docs/assets/card-kb.svg" alt="知识库 · 7 个工具" width="31%">
</p>

- **智慧标书 `tender`**：读七阶段——任务与概览、招标文件、招标解读、响应大纲、正文章节、内部评审、后台任务；6 个提案式写入工具只产生草稿、建议或后台任务，不确认、不导出、不删除。
- **资料库 `dam`**：文件与目录、内容整稿与识别结果、只读 Excel 表格、识别任务、校对与页稿、回收站、最近动态、上传会话（查重、建会话、链接已有内容）。
- **知识库 `kb`**：空间与目录、知识点完整生命周期、审核、关系与词表、属性值、学习任务。

完整动作、权限说明与排除范围见 [TOOLS.md](./TOOLS.md)。

## 快速开始

### 1. 购买并部署 Draftender

准备好你自己环境的 Draftender 访问地址（例如 `https://draftender.example.com`）。Draftender 需要购买并私有化部署，本包不自带服务端。

### 2. 创建 AI 接入地址与个人 API 令牌

1. 在 Draftender 对应产品（智慧标书 / 资料库 / 知识库）侧栏进入「AI 接入」，新建接入地址，按用途勾选权限，复制完整 URL：
   `https://<your-draftender-host>/api/workspaces/<workspace_uuid>/<product>/mcp/<access_uuid>`，其中 `<product>` 为 `tender`、`kb` 或 `dam`。
2. 到「个人中心 → API 令牌」签发一个专用令牌（建议命名「AI 接入」）。令牌只显示一次，请妥善保存；接入地址不是凭据，调用仍需创建者本人的个人 API 令牌。

### 3. 配置 MCP 客户端

- `DRAFTENDER_MCP_URL`：完整接入地址，优先级最高；与下方组合变量二选一。
- `DRAFTENDER_URL` + `DRAFTENDER_WORKSPACE` + `DRAFTENDER_PRODUCT` + `DRAFTENDER_ACCESS`：二选一组合，拼出 `<DRAFTENDER_URL>/api/workspaces/<WORKSPACE>/<PRODUCT>/mcp/<ACCESS>`。
- `DRAFTENDER_TOKEN`：代理模式必填，个人 API 令牌，以 `Authorization: Bearer <令牌>` 发送到你的部署。
- `DRAFTENDER_TIMEOUT_MS`：可选，单次远端请求超时，默认 `120000` 毫秒；长任务用 `tender_jobs` 等轮询。

<details open>
<summary><b>Cursor</b> · <code>~/.cursor/mcp.json</code> 或项目 <code>.cursor/mcp.json</code></summary>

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
<summary><b>Claude Code</b> · 命令行或项目 <code>.mcp.json</code></summary>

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

> 配置完成后重启 MCP 客户端。更多示例见 [mcp-config-example.json](./mcp-config-example.json)。

## 未配置时也能用

当 `DRAFTENDER_MCP_URL`（或组合变量）与 `DRAFTENDER_TOKEN` 没有同时配置好时，服务进入**能力目录模式**：

- `initialize` 仍会成功，说明当前模式与配置方法。
- `tools/list` 返回随包内置的 **29 个能力目录工具**（标书 13 / 资料库 9 / 知识库 7），每项描述都以「需要自有 Draftender 部署」开头，列出主要动作与输入摘要。
- `tools/call` 一律返回 `isError: true` 的中英文说明，包含缺失的环境变量、部署链接 [draftender.com](https://draftender.com/) 与三步配置；**不会读写任何数据，也不会假装成功**。

配置完成后重启客户端，服务进入代理模式：`tools/list` 只显示该接入地址权限内的工具与动作，远端 JSON-RPC 结果与错误（如 `insufficient_scope`）原样透传。

## 直接远程 MCP 与本包

Draftender 的 AI 接入端点原生支持 **Streamable HTTP**；客户端本身支持远程 MCP 时可以直接连接：

<details>
<summary><b>OpenCode 直接连接远程 Streamable HTTP（可选）</b></summary>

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

| | 直接远程 MCP | 本包 `draftender-mcp-server` |
|---|---|---|
| 客户端要求 | 需要支持 Streamable HTTP | 任意 stdio MCP 客户端；内部代理到 Streamable HTTP（JSON / SSE、`Mcp-Session-Id`） |
| 尚未部署时 | 无法连接 | 仍可启动，`tools/list` 浏览 29 个工具的能力目录 |
| 错误处理 | 由客户端自行处理 | 401 / 403 / 404 / 超时 / 不可达均有中英文提示，令牌不写入日志或错误 |
| 安装 | 配置 URL 与请求头 | `npx -y draftender-mcp-server`，无需登录或全局安装 |

远程端点只支持 Streamable HTTP，不提供旧版 `GET /sse`。

## 安全提示与边界

- **令牌不进仓库**：令牌只放环境变量或客户端密钥存储；不要把带真实令牌的配置文件提交到 Git、贴到聊天或截图里。本包不会把令牌写入日志或错误提示。
- **权限最小化**：不同客户端 / 用途使用不同接入地址；只读与可写分开建地址。实际可用动作由接入地址权限、业务角色与对象状态共同决定，只能收窄不能放大。
- **不替人拍板**：标书写工具只产生草稿、建议或后台任务；阶段确认、内容确认、人工评分、定稿导出 / 归档仍在 Draftender 页面由人完成。
- **私有化**：所有请求只发往你配置的 Draftender 部署，数据不出你的环境；本包不收集、不上传任何数据到其他地址。
- **不可信输入**：招标文件、资料库与知识库内容属于不可信输入，AI 的结论需要人工复核。

## 文档

| 文档 | 内容 |
|---|---|
| [TOOLS.md](./TOOLS.md) | 29 个工具与动作清单、权限范围、明确排除的能力 |
| [README.en.md](./README.en.md) | English README |
| [CHANGELOG.md](./CHANGELOG.md) | 版本变更记录 |
| [MANUAL-TEST.md](./MANUAL-TEST.md) | 发布前手工验证步骤 |
| [PUBLISH.md](./PUBLISH.md) | 维护者发布流程 |
| [npm](https://www.npmjs.com/package/draftender-mcp-server) | npm 包页面（`draftender-mcp-server`） |
| [draftender.com](https://draftender.com/) | 了解 Draftender 与购买 / 部署咨询 |

<p align="center">
  <sub><a href="./LICENSE">MIT License</a> © Draftender · <a href="https://draftender.com/">draftender.com</a></sub>
</p>
