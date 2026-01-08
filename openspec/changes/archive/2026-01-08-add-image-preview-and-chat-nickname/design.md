## 设计摘要（Design Summary）
本变更保持“轻量、少依赖”原则：

### 图片缩略图/预览
- 服务端在保存文件时记录 `mimeType`（来自上传请求的 `file.mimetype`）
- 前端根据 `mimeType` 是否以 `image/` 开头判断是否展示缩略图
- 为避免下载接口的 `Content-Disposition: attachment` 影响预览，建议新增：
  - `GET /api/files/:id/raw`：返回原始内容，`Content-Disposition: inline`（或不设置），`Content-Type` 为 `mimeType`
- 预览 UI 使用 Naive UI 的 `NImage`（点击自动进入预览模式）

### 昵称与聊天室化文本
- 昵称属于“用户本地偏好”，默认存储在浏览器 `localStorage`
- `POST /api/texts` 增加可选字段 `nickname`
- `TextItem` 持久化记录 `nickname`，列表返回给所有客户端显示
- 服务端校验：
  - `nickname` trim 后允许空（空则视为匿名）
  - 最大长度限制（例如 20～40 字符，具体以实现为准）

### 与实时更新协作
现有 SSE 机制已在“文本变更/文件变更”时广播事件：
- 上传图片后触发 `files` 事件，客户端自动刷新文件列表
- 发送消息后触发 `texts` 事件，客户端自动刷新消息列表

