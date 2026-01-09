export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'NOT_FOUND'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'INTERNAL';

export type ApiErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
  };
};

export type FileItem = {
  id: string;
  originalName: string;
  safeName: string;
  mimeType?: string;
  size: number;
  nickname?: string;
  createdAt: string;
};

export type TextItem = {
  id: string;
  content: string;
  nickname?: string;
  createdAt: string;
};
