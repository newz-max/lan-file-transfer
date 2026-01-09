export type FileItem = {
  id: string
  originalName: string
  safeName: string
  mimeType?: string
  size: number
  nickname?: string
  createdAt: string
}

export type TextItem = {
  id: string
  content: string
  nickname?: string
  createdAt: string
}
