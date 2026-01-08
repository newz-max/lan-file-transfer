# lan-transfer Specification

## Purpose
TBD - created by archiving change add-lan-file-text-transfer. Update Purpose after archive.
## Requirements
### Requirement: 局域网访问与首页加载
服务端启动后，局域网内的用户 MUST 能通过浏览器访问首页并加载前端资源。

#### Scenario: 设备在同一局域网访问
- **GIVEN** A 设备已启动服务端并监听在一个可访问的端口
- **WHEN** B 设备在同一局域网中使用浏览器访问 `http://<A的IP>:<端口>/`
- **THEN** 返回前端页面并可正常加载静态资源（HTML/CSS/JS）

### Requirement: 文件上传
用户 MUST 能通过浏览器上传文件，服务端 MUST 保存文件并返回可识别的文件元信息（至少包含 ID、文件名、大小、创建时间）。

#### Scenario: 上传单个文件成功
- **GIVEN** 用户已打开首页并选择一个本地文件
- **WHEN** 用户触发上传
- **THEN** 服务端返回上传成功结果，包含文件 ID 与元信息
- **AND** 文件在后续“文件列表”中可见

### Requirement: 文件列表与下载
服务端 MUST 提供文件列表；用户 MUST 能通过列表入口下载文件；服务端 MUST 只允许下载已登记的文件 ID。

#### Scenario: 通过列表下载
- **GIVEN** 已存在一个成功上传的文件条目（含文件 ID）
- **WHEN** 用户点击该条目的下载入口
- **THEN** 浏览器开始下载对应文件内容
- **AND** 下载的文件名与展示文件名一致（在浏览器允许的范围内）

### Requirement: 文本发布与获取
用户 MUST 能发布文本内容；服务端 MUST 返回发布结果并允许其它用户获取文本列表用于复制。

#### Scenario: 发布文本后可被其它设备看到
- **GIVEN** 用户在页面中输入一段文本内容
- **WHEN** 用户点击发布
- **THEN** 服务端返回成功结果并生成文本条目 ID
- **AND** 其它设备请求文本列表时能看到该条目

### Requirement: 基础安全与限制
服务端 MUST 防止路径穿越与非法覆盖；服务端 MUST 对上传体积做限制，并在超限时返回结构化错误。

#### Scenario: 上传超出限制返回明确错误
- **GIVEN** 服务端配置了上传大小上限
- **WHEN** 用户上传一个超过限制的文件
- **THEN** 服务端拒绝请求并返回 JSON 错误结构，包含错误码与可读消息

### Requirement: 实时更新（文件/文本列表）
客户端 MUST 在无需手动刷新页面的情况下，及时看到文件列表与文本列表的最新变更。

#### Scenario: 新文件上传后其它客户端自动看到
- **GIVEN** B 设备已打开页面并保持在线
- **AND** B 设备已建立实时订阅（例如 SSE 连接）
- **WHEN** A 设备成功上传一个新文件
- **THEN** B 设备在短时间内自动刷新文件列表
- **AND** 文件列表中出现该新文件条目

#### Scenario: 新文本发布后其它客户端自动看到
- **GIVEN** B 设备已打开页面并保持在线
- **AND** B 设备已建立实时订阅（例如 SSE 连接）
- **WHEN** A 设备成功发布一条新文本
- **THEN** B 设备在短时间内自动刷新文本列表
- **AND** 文本列表中出现该新文本条目

