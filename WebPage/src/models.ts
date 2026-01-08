export type FileItem = {
  id: string
  originalName: string
  safeName: string
  mimeType?: string
  size: number
  createdAt: string
}

export type TextItem = {
  id: string
  content: string
  nickname?: string
  createdAt: string
}
