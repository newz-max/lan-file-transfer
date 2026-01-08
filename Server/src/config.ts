import path from 'node:path';

export type AppConfig = {
  port: number;
  dataDir: string;
  uploadDir: string;
  maxUploadBytes: number;
  maxTextChars: number;
  maxNicknameChars: number;
  webDistDir: string;
};

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(projectRootDir: string): AppConfig {
  const port = intFromEnv('PORT', 3000);
  const maxUploadBytes = intFromEnv('MAX_UPLOAD_BYTES', 200 * 1024 * 1024);
  const maxTextChars = intFromEnv('MAX_TEXT_CHARS', 10_000);
  const maxNicknameChars = intFromEnv('MAX_NICKNAME_CHARS', 24);

  const dataDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.resolve(projectRootDir, '..', 'data');

  const uploadDir = path.join(dataDir, 'uploads');

  const webDistDir = process.env.WEB_DIST_DIR
    ? path.resolve(process.env.WEB_DIST_DIR)
    : path.resolve(projectRootDir, '..', 'WebPage', 'dist');

  return {
    port,
    dataDir,
    uploadDir,
    maxUploadBytes,
    maxTextChars,
    maxNicknameChars,
    webDistDir,
  };
}
