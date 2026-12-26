# Draftender MCP Server · 工具清单与范围

本文档列出 `draftender-mcp-server` 能力目录覆盖的工具、主要动作与权限范围，供客户、开发者和 AI 客户端参考。实际连接到你自己的 Draftender 部署时，`tools/list` 只返回该接入地址权限内的工具与动作（由部署端过滤），`tools/call` 也会再次校验；本文档与内置能力目录列出的是全部基础功能工具面。

- 工具总数：**29**（智慧标书 13、资料库 9、知识库 7）
- 所有工具统一入参形状：`{ "action": "<动作名>", "input": { ... } }`；`input` 内字段随动作而定，见各工具表格与目录里的输入摘要。
- 只包含基础功能操作类工具：**标书 / 资料库 / 知识库**。
- 不包含：**系统调试 MCP、管理员接口、内部工具、设置与成员管理**（详见文末「排除范围」）。

## 1. 智慧标书（tender）

标书任务覆盖七阶段协作：读任务、读招标文件、读解读、读响应大纲、读章节正文、读评审、读后台任务；写操作只有 6 个提案式工具，**只产生草稿 / 建议 / 后台任务，不确认、不导出、不删除，不替人拍板**，确认仍在工作台由人完成。写工具只在任务绑定地址上出现。

### 只读工具（7 个 / 11 个动作）

| 工具 | 动作 | 用途 | 权限 |
|---|---|---|---|
| `tender_tasks` | `list`、`get` | 列出当前用户有权限的标书任务；读取任务概览（七阶段状态、阶段确认、成员、截止时间） | 读取 |
| `tender_documents` | `list`、`outline` | 列出招标文件清单；读取招标目录投影 | 读取 |
| `tender_interpret` | `list`、`get` | 分页读取要求清单；读取单条要求及原文来源 | 读取 |
| `tender_outline` | `tree` | 按父节点分页读取响应大纲节点 | 读取 |
| `tender_sections` | `list`、`get` | 列出正文章节清单；读取单节正文与引用 | 读取 |
| `tender_review` | `get` | 读取内部评审标准、评审结果与问题清单 | 读取 |
| `tender_jobs` | `get` | 读取分析 / 团队运行任务的状态与结果摘要（长任务轮询用） | 读取 |

### 提案式写入（6 个工具 / 6 个动作，仅任务绑定地址）

| 工具 | 动作 | 结果 | 地址权限 |
|---|---|---|---|
| `tender_analysis` | `start` | 发起 AI 分析后台任务（返回 job 标识） | `analyze` |
| `tender_interpret_write` | `create` | 新增解读项草稿 | `draft` |
| `tender_outline_write` | `create` | 新增响应大纲节点草稿 | `draft` |
| `tender_section_write` | `save` | 保存章节正文草稿 | `draft` |
| `tender_review_write` | `start` | 发起 AI 评审运行（不确认人工分） | `review` |
| `tender_delivery_write` | `generate` | 发起交付内容生成任务（不下载、不导出、不归档） | `deliver` |

写工具不提供确认（confirm / apply）、删除、解锁、导出、下载动作；这些仍在工作台由人完成。写工具支持可选 `idempotency_key`（≤128 字）用于重试去重。长任务用 `tender_jobs` 轮询。

## 2. 资料库（DAM）（9 个工具）

| 工具 | 动作 | 用途 | 权限 |
|---|---|---|---|
| `dam_files` | `list`、`get`、`history`、`download_info`、`rename`、`move`、`trash` | 列文件 / 目录、读详情与历史、获取下载信息、改名、移动、删到回收站 | 读；写动作需整理或删除 |
| `dam_folders` | `create`、`rename`、`move`、`delete` | 新建、改名、移动、删除目录（非空目录需显式递归） | 整理；删除需删除权限 |
| `dam_read` | `content`、`recognition`、`pages`、`page_raw`、`assembled`、`figures` | 读内容整稿、识别结果、页稿、单页原始结果、整稿合成、图片清单 | 读取 |
| `dam_sheets` | `describe`、`read`、`query`、`search` | 只读查看 Excel 工作簿结构、读行段、筛选 / 聚合 / 排序、搜单元格 | 读取 |
| `dam_recognize` | `job`、`jobs`、`stats`、`start`、`stop`、`pause`、`resume`、`retag`、`reindex` | 读识别任务与统计、开始 / 停止 / 暂停 / 继续识别、重新打标、重建检索索引 | 读；写动作需识别与校对 |
| `dam_proofread` | `save_page`、`rerun`、`reassemble`、`image_visual`、`replace_image` | 保存页稿、重跑识别、重新合成整稿、调整图片视觉字段、替换图片信息 | 识别与校对 |
| `dam_recycle` | `list`、`restore` | 列出回收站；从回收站恢复文件 | 读；恢复需删除与恢复 |
| `dam_operations` | `list` | 列出最近动态（可按分类过滤） | 读取 |
| `dam_upload` | `protocol`、`issue_token`、`check_duplicate`、`link_existing` | 查看上传协议、创建上传会话并返回可执行步骤、上传前查重、按已有内容建条目 | 上传与导入 |

说明：

- `dam_upload` 的字节上传不经过 MCP JSON 通道：`issue_token` 返回 `upload_id`、`upload_url`、会话令牌、`mode`（单发 / 分片）与 `howto`，客户端再按协议直接向上传接口发送字节；完整协议可用 `protocol` 动作查看。
- 资料库地址权限共五档：`read`（读取，固定包含）、`upload`（上传与导入）、`organize`（整理）、`recognize`（识别与校对）、`delete`（删除与恢复）。
- 彻底删除（purge）不在工具范围内；只提供删到回收站与从回收站恢复。

## 3. 知识库（KB）（7 个工具）

| 工具 | 动作 | 用途 | 权限 |
|---|---|---|---|
| `kb_spaces` | `list`、`get`、`stats`、`recent` | 列出知识空间（可含归档）、读空间详情 / 统计 / 最近动态 | 读取 |
| `kb_folders` | `list`、`search`、`create`、`rename`、`move`、`delete` | 列出与搜索目录、新建、改名、移动、删除目录 | 读；写动作需写入 |
| `kb_topics` | `list`、`search`、`get`、`revisions`、`revision_get`、`create`、`write_body`、`update_meta`、`move`、`delete`、`restore`、`discard_draft` | 列出 / 搜索 / 读取知识点、查看历史版本、新建、写正文修订、改元信息、移动、软删、恢复、丢弃草稿 | 读；写动作需写入 |
| `kb_audit` | `notes`、`provenances`、`submit`、`withdraw`、`review`、`review_provenance` | 查看审核记录与出处、送审、撤回送审、审核知识点、审核出处结论 | 读；送审需送审，审核需审核 |
| `kb_relations` | `list`、`get_vocab`、`create`、`delete`、`set_vocab` | 列出 / 新建 / 删除知识点关系，读取 / 设置关系词表 | 读；写动作需写入 |
| `kb_attributes` | `list_types`、`get_values`、`set_values` | 列出知识类型、读取知识点属性值、写入属性值 | 读；写入需写入 |
| `kb_learn` | `list_jobs`、`get_job`、`list_changes`、`start_job`、`update_change`、`end_job`、`review_job` | 列出 / 查看学习任务、查看与修改改动、发起 / 结束 / 审核学习任务 | 读；发起 / 改 / 结束需学习任务，审核需审核 |

说明：知识库地址权限共五档：`read`（读取，固定包含）、`write`（写入）、`submit`（送审）、`review`（审核）、`learn`（学习任务）。外部知识空间目前只读，写动作会按部署端规则拒绝。

## 4. 权限与行为规则

- **实际可用 = 接入地址权限**：部署端在 `tools/list` 按接入地址勾选的权限过滤工具与动作；未勾的动作不会出现，直接调用也会被拒绝（`isError`）。
- **三层校验**：接入地址权限、令牌持有人在该工作区 / 任务 / 空间中的业务权限、对象与阶段状态（如编辑锁、版本、阶段状态）；有效权限只能收窄，不能放大。
- **写入留痕**：写操作会记录到调用记录与最近动态，执行身份是令牌持有人本人，并标注来源接入地址与客户端。
- **长任务**：分析、评审、生成等可能返回任务标识（job / run id），不要当成已经完成；用 `tender_jobs` 或对应查询工具轮询，最终结果回到页面确认。
- **有界返回**：列表分页，章节正文等大文本有长度上限并返回截断标记；不返回整本 PDF / 识别稿。

## 5. 排除范围（明确不提供）

以下能力**不在本包与内置能力目录内**，也不会通过本包暴露：

- 系统调试 MCP（管理员只读数据库 SQL 排障工具）及其调用日志页面。
- 管理员接口与平台管理能力：工作区设置、成员与角色管理、系统配置、识别 / 属性等管理配置、审计后台。
- 接入地址与调用记录的管理接口（创建、修改、停用、删除地址、查看 / 清空调用记录仍在 Draftender 页面完成），本包只做调用桥接与能力目录。
- 标书的阶段确认、内容确认、人工评分、定稿导出 / 归档、任务删除与彻底删除：这些永远在工作台由人完成，AI 接入没有对应工具。
- 其他厂商 / 内部接口、内部工具或未公开能力；不提供任意 URL 拉取、文件路径读取或代码执行。

## 6. 与其他文档的关系

- 客户端配置与快速开始见 [README.md](./README.md) / [README.en.md](./README.en.md)。
- 版本变更见 [CHANGELOG.md](./CHANGELOG.md)。
- 维护者发布流程见 [PUBLISH.md](./PUBLISH.md)。

---

**适用版本**：0.1.0
