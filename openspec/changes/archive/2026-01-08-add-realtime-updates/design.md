## 设计摘要（Design Summary）
本变更采用 **Server-Sent Events（SSE）** 实现“服务端 → 浏览器”的单向实时通知：
- 浏览器通过 `EventSource` 订阅 `/api/events`
- 服务端在数据变更时广播 `event: changed`（或 `files-changed` / `texts-changed`）事件
- 前端收到事件后调用现有 REST API 重新拉取列表

## 为什么选择 SSE（而不是 WebSocket）
- 浏览器原生支持，客户端实现更轻
- 只需要“服务端推送通知”，无需双向消息
- 与现有 HTTP/Express 架构贴合，便于兼容与排障

## 服务端建议
- 路由：`GET /api/events`
- 返回头：
  - `Content-Type: text/event-stream`
  - `Cache-Control: no-cache`
  - `Connection: keep-alive`
- 心跳：每 15～30 秒发送 `: ping\n\n` 防止中间设备超时
- 事件格式（建议最小化）：
  - `event: changed`
  - `data: {"type":"files"|"texts"|"all","ts":"..."}`

## 前端建议
- 页面加载即建立订阅
- 收到事件后做节流刷新（例如 300～800ms）
- `onerror` 时进入退避重连；如果连续失败则启用轮询作为兜底

