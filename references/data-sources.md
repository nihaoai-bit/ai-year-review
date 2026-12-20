# 数据来源与核算

所有来源按本机时区切年。对于跨年的会话，当前年度只汇总当年发生的记录。历史累计值用于计算年度开始后的增量。用量覆盖与历史可读性分开描述，缺失数值存为 null。日期、月份、工具、会话和项目使用同一批已归并的计数。

| 工具 | 数据源 | 用量规则 |
|---|---|---|
| Codex | `$CODEX_HOME/sessions` 与 `$CODEX_HOME/archived_sessions`，默认 `~/.codex` | 新日志的 `token_usage_record.payload.usage` 是单次响应报告值。用 `response_id` 去重，并核对 `thread_id`。首条逐次记录之前的历史使用 `total_token_usage` 的输入输出增量。缓存输入、推理输出是分项。 |
| Claude Code | `~/.claude/projects/**/*.jsonl` | 按 `message.id` 取最终用量。总输入等于普通输入和缓存读写之和。 |
| WorkBuddy | `~/.workbuddy/projects/**/*.jsonl` | `message` 与 `function_call` 都可能承载用量。优先用 `providerData.conversationRequestId + stepSeq`，加会话 ID 去重。比较记录的 `total_tokens` 与输入、输出、缓存字段，确认缓存口径。 |
| Cursor | `%APPDATA%/Cursor/User/globalStorage/state.vscdb` | 读取 composer 和 bubble。部分版本的 `tokenCount` 是空值或全零哨兵，覆盖范围按实际有效记录标明。 |
| OpenCode | `~/.local/share/opencode/opencode.db` | 合并 `session_v2` / `session_message` 与旧版 `session` / `message`，按消息 ID 去重。把缓存读取和写入加回输入，把单列的推理加回输出。若日志带有总量，分项合计须与总量相符。 |
| Antigravity | `~/.gemini/antigravity/conversation_summaries.db` 及 `~/.gemini/antigravity-cli/conversation_summaries.db` | 两份索引按会话 ID 合并，跳过无效日期。只统计会话，步骤不当作提问。 |

## 核对机制

- Codex 的 `thread_token_usage` 仅用于逐次检查输入、输出的累计增量。可能有压缩上下文等调用只出现在逐次记录中。避免把会话索引、累计快照和逐次响应相加。
- WorkBuddy 用 `rawUsage` 与 `usage` 的合计字段检查消息用量，校验失败时不累加。思考量从输出中单列。Claude Code 的全零占位消息不视为有效用量。
- 计数以记录时间为准。没有独立缓存字段时，保留未拆分输入，在合计中只减已知读取。若所有缓存字段缺失，则扣除值未知。总量没有按缓存权重或模型单价折算。

豆包、TRAE、Qoder、Claude 桌面端、CodeBuddy 和 Gemini CLI 按已知路径登记本地痕迹。痕迹日期是文件时间，只能反映探测范围内的文件变化。接入其他版本或工具时，保留独立的适配器并用实际样本核对字段语义。

项目归属使用结构化工作目录、仓库与确定的工具操作。仅供本地复核的会话标题和路径留在完整报告里。朋友圈海报使用年度、汇总数字和每日提问强度。

- [Codex 用量字段说明](https://github.com/openai/symphony/blob/main/elixir/docs/token_accounting.md)
- [Codex 逐次用量写入](https://github.com/openai/codex/blob/main/codex-rs/core/src/session/mod.rs)
- [Claude 缓存输入口径](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [OpenCode 用量归一化源码](https://github.com/anomalyco/opencode/blob/dev/packages/opencode/src/session/session.ts)
