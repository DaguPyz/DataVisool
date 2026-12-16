# Codex Java 移植对照

基线为 [OpenAI Codex 6b5312b8](https://github.com/openai/codex/tree/6b5312b8cd19a173a6f71934ff5086ce015c3f94/codex-rs/core/src)。以下路径相对于 codex-rs/core/src。Java 17 版本把 Rust 的异步任务改为可持久化的回合片段，用宿主接口接入模型、权限和数据库。上游 LICENSE 和 NOTICE 随 JAR 打包在 META-INF/codex。

| Rust 源码 | Java 实现 |
| --- | --- |
| session/turn.rs run_turn, thread_input.rs | AgentLoop.runTurn 在采样前、工具组间及结束前吸收追加输入 |
| tools/parallel.rs, tools/orchestrator.rs, tools/approvals.rs | AgentLoop.Tools 只读并发、独占写入、拒绝、等待外部回执 |
| context_manager/history.rs 的 record_item_with_metadata、../../utils/output-truncation/src/lib.rs、../../utils/string/src/truncate.rs | AgentContext.add 分开记录检查点原文和模型可见内容。truncateMiddle 按 UTF-8 边界保留首尾，裁剪提示计入上限 |
| session/context_window.rs | AgentContext.Window 采用 Total 模式的当前窗口用量，结合本地估算、最近一次模型实际输入和输出预留判断是否需要压缩。累计消耗由 AgentBudget 独立管理 |
| compact_remote_v2.rs 的 select_retained_items、compact_remote_history.rs | AgentContext.retainNewest 先保留必需组，再从最近的可选组开始分配剩余容量，按原顺序交付。宿主保护完整组件目录、最新规格和操作回执，并在必要时缩短工具结果正文 |
| compact.rs 的本地摘要、context_manager/history.rs 的 remove_first_item | AgentContext.chunks 和 retryOnOverflow 不拆分工具批次。摘要超限时从最早一组开始移除并重试。主请求仍超限时保留任务和关键回执，只重试模型请求 |
| agent/control.rs, skills.rs, mcp_tool_call.rs, hook_runtime.rs | AgentExtensions 子任务隔离、技能、生命周期回调。McpTools 通过宿主已初始化的连接分页枚举、授权、调用和撤回工具 |
| rollout_budget.rs, thread_manager.rs | AgentBudget 在暂停后继承时长、调用数和用量。AgentSessions 根据历史消息分叉，跳过检查点已覆盖的回合。服务用既有任务、会话和检查点表保存进度 |

DataVisool 采用 Codex 的本地摘要路径。宿主通过 datavisool-model-client 请求当前型号生成交接摘要，并从未裁剪的检查点提取操作编号、待确认项和版本。跨窗口保留规则移植自远程压缩的客户端代码。没有接入 OpenAI 专用远程压缩接口、后台预压缩或跳过摘要直接重置窗口的可选模式。
