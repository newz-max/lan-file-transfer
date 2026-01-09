## ADDED Requirements

### Requirement: 文件拖拽上传
用户 SHOULD 能将本地文件直接拖拽到网页中完成上传；客户端 MUST 在拖拽悬停时提供明确提示，并在松开时自动开始上传。

#### Scenario: 拖拽文件到页面后自动上传
- **GIVEN** 用户已打开首页
- **WHEN** 用户将一个本地文件拖拽到页面并松开
- **THEN** 客户端自动发起上传请求（`multipart/form-data`，字段名为 `file`）
- **AND** 上传成功后，该文件出现在“文件列表”中
- **AND** 页面不会因浏览器默认行为而跳转或打开该文件

