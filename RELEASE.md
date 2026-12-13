## v0.10.2（2026-12-14）

本版本修复 Electron 客户端生成的若干问题：使用参考图时生成立即失败、画廊与 Agent 的滚动位置互相串用、响应读取中断被误判为可恢复任务，以及删除最后一个对话后立刻新建会话。

### 修复

- 修复 Linux 客户端带参考图生成时立即失败并提示「API 服务器不可达或地址有误」的问题。
- 修复画廊与 Agent 页面共用滚动位置，切换后沿用在另一页面的滚动位置的问题。
- 修复 Linux 客户端在读取流式响应时断流被判定为可恢复任务、导致 Agent 长时间停留等待重连的问题。
- 修复在 Agent 中删除最后一个对话后立即新建空会话的问题，现在保持空状态，开始输入或主动新建时再创建。

---

## v0.10.2 (2026-12-14)

This release fixes several issues in the Electron client: generations failing immediately when reference images are attached, the Gallery and Agent sharing one scroll position, interrupted response reads being treated as recoverable tasks, and a new empty conversation appearing right after deleting the last one.

### Fixed

- Fixed generations failing immediately with “API server unreachable or wrong URL” when reference images were attached in the Linux client.
- Fixed the Gallery and Agent sharing one scroll position after switching pages.
- Fixed interrupted streaming reads in the Linux client being treated as recoverable tasks, which left Agent waiting to reconnect.
- Fixed a new empty conversation appearing right after deleting the last one in Agent; it now stays empty until you type or create a conversation.