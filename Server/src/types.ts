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
  size: number;
  createdAt: string;
};

export type TextItem = {
  id: string;
  content: string;
  createdAt: string;
};

