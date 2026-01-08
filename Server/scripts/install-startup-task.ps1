$ErrorActionPreference = 'Stop'

$taskName = 'wifi_file_server'
$serverDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$entry = Join-Path $serverDir 'dist\index.js'

if (-not (Test-Path $entry)) {
  throw "未找到服务端入口：$entry`n请先在 Server/ 运行：npm run build"
}

$node = (Get-Command node -ErrorAction Stop).Source
$action = New-ScheduledTaskAction -Execute $node -Argument ('"' + $entry + '"') -WorkingDirectory $serverDir
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)

try {
  if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false | Out-Null
  }
} catch {
  # ignore
}

$task = New-ScheduledTask -Action $action -Trigger $trigger -Principal $principal -Settings $settings
Register-ScheduledTask -TaskName $taskName -InputObject $task | Out-Null

Write-Host "已创建计划任务：$taskName"
Write-Host "下次登录后将自动启动服务。你也可以手动运行：schtasks /Run /TN $taskName"
