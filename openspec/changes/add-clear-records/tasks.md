## 1. Implementation
- [ ] 1.1 Spec：为 `lan-transfer` 增加“清空记录（文件/文本）”需求与场景
- [ ] 1.2 Server：新增 `POST /api/clear`，支持 `scope=files|texts|all`，并触发实时广播
- [ ] 1.3 Server：实现存储层清空逻辑；清空文件时 best-effort 删除上传文件
- [ ] 1.4 Web：增加“清空记录”入口与确认弹窗，并调用 API 刷新列表
- [ ] 1.5 验证：Server/Web build 通过

