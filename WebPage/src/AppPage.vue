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
  NImage,
  NInput,
  NLayout,
  NLayoutContent,
  NLayoutHeader,
  NList,
  NListItem,
  NModal,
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
type ClearScope = 'files' | 'texts' | 'all'
type ClearResponse = {
  ok: true
  cleared: { files: number; texts: number }
  deletedUploads: number
  failedDeletes: number
}

const message = useMessage()

const isBusy = ref(false)
const isUploading = ref(false)
const errorMessage = ref<string | null>(null)

const fileList = ref<FileItem[]>([])
const textList = ref<TextItem[]>([])

const textInput = ref('')
const publishing = ref(false)
const hasContent = computed(() => textInput.value.trim().length > 0)

const NICKNAME_KEY = 'wifi_file_nickname'
const nicknameMax = 24
const nickname = ref<string>('')
const showNicknameModal = ref(false)
const nicknameDraft = ref('')
const showHelpModal = ref(false)
const showClearModal = ref(false)
const clearing = ref(false)

const realtimeDetail = ref<string>('未连接')

let eventSource: EventSource | null = null
let pollTimer: number | null = null
let refreshTimer: number | null = null
let reconnectTimer: number | null = null
let consecutiveSseErrors = 0

const isDraggingFiles = ref(false)
let dragDepth = 0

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

function rawUrl(id: string): string {
  return `/api/files/${encodeURIComponent(id)}/raw`
}

function isImage(mimeType?: string): boolean {
  return typeof mimeType === 'string' && mimeType.toLowerCase().startsWith('image/')
}

function displayNickname(value?: string): string {
  const v = (value ?? '').trim()
  return v ? v : '匿名'
}

function loadNickname(): void {
  try {
    const raw = localStorage.getItem(NICKNAME_KEY) ?? ''
    nickname.value = raw.trim().slice(0, nicknameMax)
  } catch {
    nickname.value = ''
  }
}

function openNickname(): void {
  nicknameDraft.value = nickname.value
  showNicknameModal.value = true
}

function saveNickname(): void {
  const v = nicknameDraft.value.trim().slice(0, nicknameMax)
  nickname.value = v
  try {
    localStorage.setItem(NICKNAME_KEY, v)
  } catch {
    // ignore
  }
  showNicknameModal.value = false
  message.success(v ? `昵称已设置为：${v}` : '已清空昵称（将以匿名发送）')
}

function onTextKeydown(e: KeyboardEvent): void {
  if (e.key !== 'Enter') return
  if (!e.ctrlKey) return
  if (e.shiftKey || e.altKey || e.metaKey) return
  if ((e as unknown as { isComposing?: boolean }).isComposing) return

  e.preventDefault()
  if (publishing.value) return
  if (!hasContent.value) return
  void publishText()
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

function dataTransferHasFiles(dt: DataTransfer | null | undefined): boolean {
  if (!dt) return false

  try {
    if (Array.from(dt.types ?? []).includes('Files')) return true
  } catch {
    // ignore
  }

  const items = dt.items
  if (items && items.length > 0) return Array.from(items).some((it) => it.kind === 'file')
  return false
}

function onGlobalDragEnter(e: DragEvent): void {
  if (!dataTransferHasFiles(e.dataTransfer)) return
  e.preventDefault()
  dragDepth += 1
  isDraggingFiles.value = true
}

function onGlobalDragOver(e: DragEvent): void {
  if (!dataTransferHasFiles(e.dataTransfer)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
  isDraggingFiles.value = true
}

function onGlobalDragLeave(e: DragEvent): void {
  if (!isDraggingFiles.value) return
  e.preventDefault()
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) isDraggingFiles.value = false
}

async function uploadFileViaXhr(file: File, onProgress?: (percent: number) => void): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/files')

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return
      onProgress?.(Math.round((event.loaded / event.total) * 100))
    }

    xhr.onerror = () => {
      reject(new Error('上传失败（网络错误）'))
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve()
        return
      }

      let msg = `上传失败（HTTP ${xhr.status}）`
      try {
        const body = JSON.parse(xhr.responseText) as { error?: { message?: string } }
        if (body?.error?.message) msg = body.error.message
      } catch {
        // ignore
      }
      reject(new Error(msg))
    }

    const form = new FormData()
    form.append('file', file)
    form.append('nickname', nickname.value || '')
    xhr.send(form)
  })
}

async function uploadDroppedFiles(files: File[]): Promise<void> {
  if (isUploading.value) {
    message.warning('正在上传中，请稍候…')
    return
  }

  const validFiles = files.filter((f) => f instanceof File)
  if (validFiles.length === 0) return

  errorMessage.value = null
  isUploading.value = true

  let succeeded = 0
  let failed = 0

  try {
    if (validFiles.length === 1) {
      const first = validFiles[0]
      if (!first) return
      await uploadFileViaXhr(first)
      succeeded = 1
      message.success('上传成功')
    } else {
      message.info(`开始上传 ${validFiles.length} 个文件…`)
      for (const f of validFiles) {
        try {
          await uploadFileViaXhr(f)
          succeeded += 1
        } catch (e) {
          failed += 1
          const msg = e instanceof Error ? e.message : String(e)
          message.error(`${f.name}：${msg}`)
        }
      }

      if (failed === 0) {
        message.success(`上传完成：成功 ${succeeded}`)
      } else {
        message.warning(`上传完成：成功 ${succeeded}，失败 ${failed}`)
        errorMessage.value = `有 ${failed} 个文件上传失败（详见提示）`
      }
    }

    if (succeeded > 0) {
      await refreshAll()
    }
  } finally {
    isUploading.value = false
  }
}

function onGlobalDrop(e: DragEvent): void {
  if (!dataTransferHasFiles(e.dataTransfer)) return
  e.preventDefault()

  const files = Array.from(e.dataTransfer?.files ?? [])

  dragDepth = 0
  isDraggingFiles.value = false

  void uploadDroppedFiles(files)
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
  errorMessage.value = null
  isUploading.value = true

  uploadFileViaXhr(options.file.file as File, (percent) => {
    options.onProgress?.({ percent })
  })
    .then(async () => {
      options.onFinish?.()
      message.success('上传成功')
      await refreshAll()
    })
    .catch((e) => {
      const msg = e instanceof Error ? e.message : String(e)
      options.onError?.()
      errorMessage.value = msg
      message.error(msg)
    })
    .finally(() => {
      isUploading.value = false
    })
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
      body: JSON.stringify({ content, nickname: nickname.value || undefined }),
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

async function clearRecords(scope: ClearScope): Promise<void> {
  if (clearing.value) return
  errorMessage.value = null
  clearing.value = true
  try {
    const res = await apiFetch<ClearResponse>('/api/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope }),
    })

    const clearedFiles = res.cleared?.files ?? 0
    const clearedTexts = res.cleared?.texts ?? 0
    const failedDeletes = res.failedDeletes ?? 0
    const detail =
      failedDeletes > 0
        ? `（已清空：文件 ${clearedFiles}，文本 ${clearedTexts}；有 ${failedDeletes} 个文件删除失败）`
        : `（已清空：文件 ${clearedFiles}，文本 ${clearedTexts}）`
    message.success(`清空完成${detail}`)
    showClearModal.value = false
    await refreshAll()
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    errorMessage.value = msg
    message.error(msg)
  } finally {
    clearing.value = false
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
  loadNickname()
  void refreshAll()
  startRealtime()

  window.addEventListener('dragenter', onGlobalDragEnter, true)
  window.addEventListener('dragover', onGlobalDragOver, true)
  window.addEventListener('dragleave', onGlobalDragLeave, true)
  window.addEventListener('drop', onGlobalDrop, true)
})

onBeforeUnmount(() => {
  stopSse()
  stopPolling()
  if (refreshTimer !== null) window.clearTimeout(refreshTimer)
  if (reconnectTimer !== null) window.clearTimeout(reconnectTimer)
  refreshTimer = null
  reconnectTimer = null

  window.removeEventListener('dragenter', onGlobalDragEnter, true)
  window.removeEventListener('dragover', onGlobalDragOver, true)
  window.removeEventListener('dragleave', onGlobalDragLeave, true)
  window.removeEventListener('drop', onGlobalDrop, true)
})
</script>

<template>
  <NLayout embedded class="layout">
    <div v-if="isDraggingFiles" class="dropOverlay" aria-hidden="true">
      <div class="dropOverlayInner">
        <div class="dropOverlayTitle">松开即可上传</div>
        <div class="dropOverlaySub">把文件拖到页面任意位置都可以</div>
      </div>
    </div>

    <NLayoutHeader bordered class="header">
      <NFlex justify="space-between" align="center" wrap>
        <div>
          <NText strong class="title">wifi_file</NText>
          <div class="subtitle">局域网内文件/文本互传（只需浏览器）</div>
          <div class="subtitle metaLine">
            实时更新：<span class="rt">{{ realtimeDetail }}</span>
            <span v-if="isUploading" class="metaSep">·</span>
            <span v-if="isUploading" class="rt">上传中…</span>
          </div>
        </div>
        <NFlex align="center" justify="end" wrap class="headerActions">
          <NButton secondary size="small" @click="showHelpModal = true">问题提示</NButton>
          <NButton secondary size="small" @click="openNickname">
            昵称：{{ displayNickname(nickname) }}
          </NButton>
          <NButton secondary type="error" size="small" :disabled="clearing" @click="showClearModal = true">
            清空记录
          </NButton>
          <NButton type="primary" size="small" :loading="isBusy" @click="refreshAll">刷新</NButton>
        </NFlex>
      </NFlex>
    </NLayoutHeader>

    <NLayoutContent class="content">
      <NSpin :show="isBusy || isUploading">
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
              <div class="hintLine">也可以把文件拖拽到本页面任意位置，松开即可自动上传。</div>

              <NDivider />

              <NText depth="2">文件列表</NText>
              <div v-if="fileList.length > 0" class="listWrap listWrapFiles">
                <NList style="margin-top: 8px">
                  <NListItem v-for="f in fileList" :key="f.id">
                    <template #prefix>
                      <div v-if="isImage(f.mimeType)" class="thumb">
                        <NImage :src="rawUrl(f.id)" :width="48" :height="48" object-fit="cover" />
                      </div>
                      <div v-else class="dot" />
                    </template>
                    <template #suffix>
                      <NButton tag="a" :href="downloadUrl(f.id)" secondary>下载</NButton>
                    </template>
                    <div class="itemTitle">{{ f.safeName }}</div>
                    <div class="itemMeta">
                      <span class="metaNick">上传者：{{ displayNickname(f.nickname) }}</span>
                      <span class="metaSep">·</span>
                      {{ formatBytes(f.size) }} · {{ formatTime(f.createdAt) }}
                      <span v-if="f.mimeType" class="metaSep">·</span>
                      <span v-if="f.mimeType" class="metaMime">{{ f.mimeType }}</span>
                    </div>
                  </NListItem>
                </NList>
              </div>
              <div v-else class="empty">暂无文件</div>
            </NCard>
          </NGridItem>

          <NGridItem>
            <NCard title="发送文本" segmented>
              <NInput
                v-model:value="textInput"
                type="textarea"
                :autosize="{ minRows: 4, maxRows: 10 }"
                placeholder="输入消息（可当聊天室用）"
                @keydown="onTextKeydown"
              />
              <div class="hintLine">快捷键：<code>Ctrl</code> + <code>Enter</code> 发送，<code>Enter</code> 换行</div>
              <NFlex justify="end" style="margin-top: 10px">
                <NButton type="primary" :disabled="!hasContent" :loading="publishing" @click="publishText">
                  发送
                </NButton>
              </NFlex>

              <NDivider />

              <NText depth="2">文本列表</NText>
              <div v-if="textList.length > 0" class="listWrap listWrapTexts">
                <NList style="margin-top: 8px">
                  <NListItem v-for="t in textList" :key="t.id">
                    <template #suffix>
                      <NButton secondary @click="copyText(t.content)">复制</NButton>
                    </template>
                    <div class="chatHeader">
                      <span class="chatNick">{{ displayNickname(t.nickname) }}</span>
                      <span class="chatTime">{{ formatTime(t.createdAt) }}</span>
                    </div>
                    <NCode :code="t.content" language="text" word-wrap />
                  </NListItem>
                </NList>
              </div>
              <div v-else class="empty">暂无文本</div>
            </NCard>
          </NGridItem>
        </NGrid>

        <div class="footnote">
          提示：局域网设备访问 <code>http://&lt;本机IP&gt;:3000/</code>（需要放行防火墙端口）。
        </div>
      </NSpin>

      <NModal v-model:show="showHelpModal" preset="card" title="常见问题 / 使用提示" style="width: min(560px, 92vw)">
        <NFlex vertical size="small">
          <NText depth="3">
            其它设备在浏览器访问：<code>http://&lt;本机IP&gt;:3000/</code>（端口由服务端 <code>PORT</code> 决定）
          </NText>
          <ul class="helpList">
            <li>打不开页面：确认两台设备在同一局域网/同网段，并放行服务端机器的防火墙端口。</li>
            <li>实时更新显示“轮询”：说明 SSE 长连接被网络/代理限制，不影响使用（会自动定时刷新）。</li>
            <li>文件列表的“上传者昵称”来自上传时携带的昵称；未设置则显示为匿名。</li>
            <li>“清空记录”会清空服务端保存的列表，影响所有设备；清空文件记录会尽力删除已上传文件。</li>
          </ul>
          <NFlex justify="end">
            <NButton type="primary" @click="showHelpModal = false">知道了</NButton>
          </NFlex>
        </NFlex>
      </NModal>

      <NModal v-model:show="showClearModal" preset="card" title="清空记录" style="width: min(520px, 92vw)">
        <NFlex vertical>
          <NAlert type="warning" title="确认清空？">
            此操作会清空服务端保存的记录，影响所有已连接到该服务的设备；清空文件记录时，会尽力删除服务器磁盘上的上传文件。
          </NAlert>
          <NFlex justify="end" wrap style="margin-top: 12px" :size="8">
            <NButton :disabled="clearing" @click="showClearModal = false">取消</NButton>
            <NButton secondary type="error" :loading="clearing" @click="clearRecords('texts')">仅清空文本</NButton>
            <NButton secondary type="error" :loading="clearing" @click="clearRecords('files')">仅清空文件</NButton>
            <NButton type="error" :loading="clearing" @click="clearRecords('all')">全部清空</NButton>
          </NFlex>
        </NFlex>
      </NModal>

      <NModal v-model:show="showNicknameModal" preset="card" title="设置昵称" style="width: min(420px, 92vw)">
        <NFlex vertical>
          <NText depth="3">昵称会保存在本地浏览器中，并随消息一起发送。</NText>
          <NInput
            v-model:value="nicknameDraft"
            :maxlength="nicknameMax"
            show-count
            placeholder="例如：小明（留空则匿名）"
          />
          <NFlex justify="end">
            <NButton @click="showNicknameModal = false">取消</NButton>
            <NButton type="primary" @click="saveNickname">保存</NButton>
          </NFlex>
        </NFlex>
      </NModal>
    </NLayoutContent>
  </NLayout>
</template>

<style scoped>
.layout {
  min-height: 100vh;
}

.dropOverlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.dropOverlayInner {
  width: min(520px, calc(100vw - 28px));
  border-radius: 16px;
  border: 2px dashed rgba(255, 255, 255, 0.75);
  background: rgba(17, 17, 17, 0.65);
  padding: 22px 16px;
  text-align: center;
}

.dropOverlayTitle {
  font-size: 18px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.95);
}

.dropOverlaySub {
  margin-top: 8px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.78);
}

.header {
  padding: 12px 14px;
}

.title {
  font-size: 18px;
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

.metaLine {
  display: flex;
  align-items: center;
  gap: 0;
  flex-wrap: wrap;
}

.headerActions {
  gap: 8px;
}

.helpList {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  opacity: 0.9;
  line-height: 1.7;
}

.rt {
  font-variant-numeric: tabular-nums;
}

.listWrap {
  overflow: auto;
  padding-right: 2px;
}

.listWrapFiles {
  max-height: clamp(180px, 35vh, 320px);
}

.listWrapTexts {
  max-height: clamp(220px, 45vh, 420px);
}

.hintLine {
  margin-top: 6px;
  font-size: 12px;
  opacity: 0.7;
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

.thumb {
  width: 48px;
  height: 48px;
  border-radius: 10px;
  overflow: hidden;
}

.footnote {
  margin-top: 12px;
  font-size: 12px;
  opacity: 0.75;
}

.chatHeader {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}

.chatNick {
  font-weight: 600;
}

.chatTime {
  opacity: 0.7;
  font-size: 12px;
  white-space: nowrap;
}

.metaSep {
  opacity: 0.5;
  margin: 0 6px;
}

.metaMime {
  opacity: 0.7;
}

.metaNick {
  opacity: 0.9;
}
</style>
