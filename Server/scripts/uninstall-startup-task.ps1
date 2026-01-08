$ErrorActionPreference = 'Stop'

$taskName = 'wifi_file_server'

if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false | Out-Null
  Write-Host "已删除计划任务：$taskName"
} else {
  Write-Host "未找到计划任务：$taskName（无需删除）"
}

