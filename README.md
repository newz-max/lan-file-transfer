# wifi_file

轻便的内网文件/文本传输工具：一台设备启动服务端，局域网内其它设备用浏览器打开网页即可上传/下载文件、发送/复制文本。

## 目录
- `WebPage/`：前端（Vite + Vue 3 + TypeScript）
- `Server/`：服务端（Node.js + TypeScript），提供 API 并托管前端构建产物
- `openspec/`：OpenSpec 规格与变更提案

## 快速开始（生产模式：单入口）
1) 构建前端：

```bash
cd WebPage
yarn
yarn build
```

2) 启动服务端（默认端口 `3000`）：

```bash
cd Server
npm i
npm run build
npm run start
```

3) 在同一局域网内访问：
- 本机访问：`http://127.0.0.1:3000/`
- 其它设备：`http://<这台机器的局域网IP>:3000/`

## 开发模式（前后端分离）
1) 启动服务端（API）：

```bash
cd Server
npm i
npm run dev
```

2) 启动前端（Vite）：

```bash
cd WebPage
yarn
yarn dev
```

前端已配置将 `/api` 代理到服务端（默认 `http://127.0.0.1:3000`）。

## 常见问题
- **手机访问不到**：检查 Windows 防火墙/安全软件是否拦截了端口；确认手机与电脑在同一 Wi-Fi/同网段。
- **端口冲突**：设置环境变量 `PORT` 变更端口，例如 `PORT=8080`。

## 实时更新（无需手动刷新）
页面默认启用实时更新：
- 优先使用 SSE（`GET /api/events`）建立长连接，服务端在“上传文件/发送文本”成功后广播变更事件
- 客户端收到事件后会自动刷新文件/文本列表（带节流，避免频繁刷新）

如果网络环境不适合长连接（例如某些热点/代理），前端会自动回退为轮询（约每 8 秒刷新一次），并周期性尝试恢复 SSE。
