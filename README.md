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

## 图片预览与聊天室
- **图片缩略图/预览**：对 `image/*` 类型文件，文件列表会显示缩略图，点击可直接预览；下载按钮仍可用于保存文件。
- **昵称与聊天室**：可在页面顶部设置昵称；发送文本会携带昵称并在列表中展示，配合实时更新可作为轻量聊天室使用。

## 开机自启动（Windows）
推荐使用“任务计划程序（Task Scheduler）”实现开机/登录后自动启动服务端。

### 方式 1：登录后自动启动（推荐，最省心）
适用于：你正常开机后会登录 Windows 用户。

1) 确保已构建：
- `cd WebPage; yarn build`
- `cd Server; npm run build`

2) 以 PowerShell 运行安装脚本（会为当前用户创建一个“登录触发”的计划任务）：
```powershell
cd Server
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-startup-task.ps1
```

3) 卸载（移除计划任务）：
```powershell
cd Server
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\uninstall-startup-task.ps1
```

### 方式 2：系统启动即运行（无需登录）
适用于：你希望机器开机后即使不登录也运行服务。

实现方式通常是把 Node 进程注册为 Windows Service（例如使用 NSSM / WinSW）。这会涉及服务账户与 Node 路径（SYSTEM 环境变量）等配置；如果你需要这一种，我可以按你的机器环境给出一套可复制的命令与配置。
