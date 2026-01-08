<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NCode,
  NDivider,
  NFlex,
  NGrid,
  NGridItem,
  NInput,
  NLayout,
  NLayoutContent,
  NLayoutHeader,
  NList,
  NListItem,
  NSpin,
  NText,
  NUpload,
  type UploadCustomRequestOptions,
  useMessage,
} from 'naive-ui'
import { apiFetch } from './apiClient'
import type { FileItem, TextItem } from './models'

type FilesResponse = { files: FileItem[] }
type TextsResponse = { texts: TextItem[] }

const message = useMessage()

const isBusy = ref(false)
const errorMessage = ref<string | null>(null)

const fileList = ref<FileItem[]>([])
const textList = ref<TextItem[]>([])

const textInput = ref('')
const publishing = ref(false)
const hasContent = computed(() => textInput.value.trim().length > 0)

const realtimeDetail = ref<string>('未连接')

let eventSource: EventSource | null = null
let pollTimer: number | null = null
let refreshTimer: number | null = null
let reconnectTimer: number | null = null
let consecutiveSseErrors = 0

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return '-'
  const units = ['B', 'KB', 'MB', 'GB']
  let v = bytes
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString()
}

function downloadUrl(id: string): string {
  return `/api/files/${encodeURIComponent(id)}/download`
}

async function refreshAll(): Promise<void> {
  errorMessage.value = null
  isBusy.value = true
  try {
    const [files, texts] = await Promise.all([
      apiFetch<FilesResponse>('/api/files'),
      apiFetch<TextsResponse>('/api/texts'),
    ])
    fileList.value = files.files
    textList.value = texts.texts
  } catch (e) {
    errorMessage.value = e instanceof Error ? e.message : String(e)
  } finally {
    isBusy.value = false
  }
}

function scheduleRefresh(delayMs = 400): void {
  if (refreshTimer !== null) return
  refreshTimer = window.setTimeout(async () => {
    refreshTimer = null
    await refreshAll()
  }, delayMs)
}

function startPolling(intervalMs = 8000): void {
  stopPolling()
  realtimeDetail.value = `轮询（${Math.round(intervalMs / 1000)}s）`
  pollTimer = window.setInterval(() => {
    scheduleRefresh(0)
  }, intervalMs)
}

function stopPolling(): void {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer)
    pollTimer = null
  }
}

function stopSse(): void {
  if (eventSource) {
    eventSource.close()
    eventSource = null
  }
}

function scheduleReconnect(delayMs: number): void {
  if (reconnectTimer !== null) return
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null
    startRealtime()
  }, delayMs)
}

function startRealtime(): void {
  stopSse()

  try {
    const es = new EventSource('/api/events')
    eventSource = es
    realtimeDetail.value = '连接中…'

    es.onopen = () => {
      consecutiveSseErrors = 0
      stopPolling()
      realtimeDetail.value = '实时连接'
    }

    es.addEventListener('changed', () => {
      scheduleRefresh(300)
    })

    es.onerror = () => {
      stopSse()
      consecutiveSseErrors += 1

      if (consecutiveSseErrors >= 3) {
        startPolling(8000)
        scheduleReconnect(15000)
        return
      }

      realtimeDetail.value = '重连中…'
      scheduleReconnect(3000)
    }
  } catch {
    startPolling(8000)
    scheduleReconnect(15000)
  }
}

function uploadRequest(options: UploadCustomRequestOptions): void {
  const xhr = new XMLHttpRequest()
  xhr.open('POST', '/api/files')

  xhr.upload.onprogress = (event) => {
    if (!event.lengthComputable) return
    options.onProgress?.({ percent: Math.round((event.loaded / event.total) * 100) })
  }

  xhr.onerror = () => {
    options.onError?.()
    errorMessage.value = '上传失败（网络错误）'
    message.error(errorMessage.value)
  }

  xhr.onload = async () => {
    if (xhr.status >= 200 && xhr.status < 300) {
      options.onFinish?.()
      message.success('上传成功')
      await refreshAll()
      return
    }

    let msg = `上传失败（HTTP ${xhr.status}）`
    try {
      const body = JSON.parse(xhr.responseText) as { error?: { message?: string } }
      if (body?.error?.message) msg = body.error.message
    } catch {
      // ignore
    }
    options.onError?.()
    errorMessage.value = msg
    message.error(msg)
  }

  const form = new FormData()
  form.append('file', options.file.file as File)
  xhr.send(form)
}

async function publishText(): Promise<void> {
  const content = textInput.value.trim()
  if (!content) return
  errorMessage.value = null
  publishing.value = true
  try {
    await apiFetch<{ text: TextItem }>('/api/texts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    })
    textInput.value = ''
    message.success('发送成功')
    await refreshAll()
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    errorMessage.value = msg
    message.error(msg)
  } finally {
    publishing.value = false
  }
}

async function copyText(content: string): Promise<void> {
  errorMessage.value = null
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(content)
      message.success('已复制')
      return
    }
    const ta = document.createElement('textarea')
    ta.value = content
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
    message.success('已复制')
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    errorMessage.value = msg
    message.error(msg)
  }
}

onMounted(() => {
  void refreshAll()
  startRealtime()
})

onBeforeUnmount(() => {
  stopSse()
  stopPolling()
  if (refreshTimer !== null) window.clearTimeout(refreshTimer)
  if (reconnectTimer !== null) window.clearTimeout(reconnectTimer)
  refreshTimer = null
  reconnectTimer = null
})
</script>

<template>
  <NLayout embedded class="layout">
    <NLayoutHeader bordered class="header">
      <NFlex justify="space-between" align="center">
        <div>
          <NText strong style="font-size: 18px">wifi_file</NText>
          <div class="subtitle">局域网内文件/文本互传（只需浏览器）</div>
          <div class="subtitle">
            实时更新：<span class="rt">{{ realtimeDetail }}</span>
          </div>
        </div>
        <NButton :loading="isBusy" @click="refreshAll">刷新</NButton>
      </NFlex>
    </NLayoutHeader>

    <NLayoutContent class="content">
      <NSpin :show="isBusy">
        <NAlert v-if="errorMessage" type="error" title="出错了" style="margin-bottom: 12px">
          {{ errorMessage }}
        </NAlert>

        <NGrid cols="1 s:1 m:2" x-gap="12" y-gap="12" responsive="screen">
          <NGridItem>
            <NCard title="发送文件" segmented>
              <NUpload
                :max="1"
                :custom-request="uploadRequest"
                :default-upload="true"
                accept="*/*"
              >
                <NButton type="primary">选择文件并上传</NButton>
              </NUpload>

              <NDivider />

              <NText depth="2">文件列表</NText>
              <NList v-if="fileList.length > 0" style="margin-top: 8px">
                <NListItem v-for="f in fileList" :key="f.id">
                  <template #prefix>
                    <div class="dot" />
                  </template>
                  <template #suffix>
                    <NButton tag="a" :href="downloadUrl(f.id)" secondary>下载</NButton>
                  </template>
                  <div class="itemTitle">{{ f.safeName }}</div>
                  <div class="itemMeta">{{ formatBytes(f.size) }} · {{ formatTime(f.createdAt) }}</div>
                </NListItem>
              </NList>
              <div v-else class="empty">暂无文件</div>
            </NCard>
          </NGridItem>

          <NGridItem>
            <NCard title="发送文本" segmented>
              <NInput
                v-model:value="textInput"
                type="textarea"
                :autosize="{ minRows: 4, maxRows: 10 }"
                placeholder="粘贴/输入文本（例如口令、链接、代码片段）"
              />
              <NFlex justify="end" style="margin-top: 10px">
                <NButton type="primary" :disabled="!hasContent" :loading="publishing" @click="publishText">
                  发送
                </NButton>
              </NFlex>

              <NDivider />

              <NText depth="2">文本列表</NText>
              <NList v-if="textList.length > 0" style="margin-top: 8px">
                <NListItem v-for="t in textList" :key="t.id">
                  <template #suffix>
                    <NButton secondary @click="copyText(t.content)">复制</NButton>
                  </template>
                  <div class="itemMeta" style="margin-bottom: 6px">{{ formatTime(t.createdAt) }}</div>
                  <NCode :code="t.content" language="text" word-wrap />
                </NListItem>
              </NList>
              <div v-else class="empty">暂无文本</div>
            </NCard>
          </NGridItem>
        </NGrid>

        <div class="footnote">
          提示：局域网设备访问 <code>http://&lt;本机IP&gt;:3000/</code>（需要放行防火墙端口）。
        </div>
      </NSpin>
    </NLayoutContent>
  </NLayout>
</template>

<style scoped>
.layout {
  min-height: 100vh;
}

.header {
  padding: 12px 14px;
}

.content {
  padding: 12px 14px 18px;
  max-width: 1100px;
  margin: 0 auto;
}

.subtitle {
  margin-top: 4px;
  font-size: 12px;
  opacity: 0.75;
}

.rt {
  font-variant-numeric: tabular-nums;
}

.empty {
  margin-top: 10px;
  opacity: 0.7;
  font-size: 13px;
}

.itemTitle {
  font-size: 14px;
  word-break: break-word;
}

.itemMeta {
  margin-top: 2px;
  font-size: 12px;
  opacity: 0.7;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: rgba(100, 108, 255, 0.9);
}

.footnote {
  margin-top: 12px;
  font-size: 12px;
  opacity: 0.75;
}
</style>
