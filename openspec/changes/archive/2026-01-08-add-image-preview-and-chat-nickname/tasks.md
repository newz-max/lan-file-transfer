## 1. Implementation（实现任务清单）
- [x] 1.1 服务端：为 `FileItem` 增加 `mimeType` 字段并持久化（兼容旧数据）
- [x] 1.2 服务端：新增图片预览接口（例如 `GET /api/files/:id/raw`，inline + 正确 Content-Type）
- [x] 1.3 前端：文件列表支持图片缩略图展示与点击预览（Naive UI `NImage`/`NImageGroup`）
- [x] 1.4 服务端：为 `TextItem` 增加 `nickname` 字段；`POST /api/texts` 接收并校验昵称
- [x] 1.5 前端：增加昵称设置（本地保存），发送文本时携带昵称
- [x] 1.6 前端：文本列表以聊天消息流展示（昵称/时间/内容），并与实时更新联动
- [x] 1.7 手工验收：两设备互传图片预览 + 聊天消息实时更新

## 2. Documentation（文档）
- [x] 2.1 README：补充“图片预览”“昵称/聊天室”说明与常见问题
