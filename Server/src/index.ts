import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';
import { ApiError } from './errors.js';
import { loadConfig } from './config.js';
import { RealtimeHub } from './realtime.js';
import { Storage } from './storage.js';
import {
  formatContentDisposition,
  formatContentDispositionFilename,
  guessMimeTypeFromFileName,
  makeId,
  nowIso,
  sanitizeFileName,
} from './utils.js';
import type { ApiErrorBody, FileItem, TextItem } from './types.js';

const projectRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = loadConfig(projectRootDir);

const storage = new Storage(config.dataDir, config.uploadDir);
await storage.init();

const realtime = new RealtimeHub();

const app = express();

app.disable('x-powered-by');

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: nowIso() });
});

app.get('/api/events', (req, res) => {
  const remove = realtime.addClient(res);
  req.on('close', () => {
    remove();
  });
});

app.get('/api/files', (_req, res) => {
  const files = storage.listFiles().map((f) => ({
    ...f,
    mimeType: f.mimeType ?? guessMimeTypeFromFileName(f.safeName),
  })) satisfies FileItem[];
  res.json({ files });
});

app.get('/api/texts', (_req, res) => {
  res.json({ texts: storage.listTexts() satisfies TextItem[] });
});

app.use(
  '/api',
  express.json({
    limit: '256kb',
    type: ['application/json', 'application/*+json'],
  })
);

const upload = multer({
  storage: multer.diskStorage({
    destination: async (_req, _file, cb) => cb(null, config.uploadDir),
    filename: async (_req, _file, cb) => cb(null, makeId()),
  }),
  limits: {
    fileSize: config.maxUploadBytes,
    files: 1,
  },
});

app.post('/api/files', (req, res, next) => {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) return next();
    const anyErr = err as { code?: string; message?: string };
    if (anyErr.code === 'LIMIT_FILE_SIZE') {
      return next(
        new ApiError(
          'PAYLOAD_TOO_LARGE',
          413,
          `文件过大，已超过上传限制（MAX_UPLOAD_BYTES=${config.maxUploadBytes}）`
        )
      );
    }
    return next(new ApiError('BAD_REQUEST', 400, anyErr.message ?? '上传失败'));
  });
});

app.post('/api/files', async (req, res, next) => {
  try {
    const file = (req as Request & { file?: Express.Multer.File }).file;
    if (!file) throw new ApiError('BAD_REQUEST', 400, '缺少上传文件字段：file');

    const body = (req as Request & { body?: Record<string, unknown> }).body;
    const nicknameRaw = typeof body?.nickname === 'string' ? body.nickname : '';
    const nickname = nicknameRaw.trim();
    if (nickname.length > config.maxNicknameChars) {
      throw new ApiError('BAD_REQUEST', 400, `昵称过长（最大 ${config.maxNicknameChars} 字符）`);
    }

    const safeName = sanitizeFileName(file.originalname);
    const item: FileItem = {
      id: path.basename(file.filename),
      originalName: file.originalname,
      safeName,
      mimeType: file.mimetype,
      size: file.size,
      nickname: nickname ? nickname : undefined,
      createdAt: nowIso(),
    };

    await storage.addFile(item);
    realtime.broadcastChanged('files');
    res.status(201).json({ file: item });
  } catch (error) {
    next(error);
  }
});

app.get('/api/files/:id/download', async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!id) throw new ApiError('BAD_REQUEST', 400, '缺少文件 ID');
    if (!/^[a-f0-9-]{16,64}$/i.test(id)) throw new ApiError('NOT_FOUND', 404, '文件不存在');

    const item = storage.findFile(id);
    if (!item) throw new ApiError('NOT_FOUND', 404, '文件不存在');
    const mimeType = item.mimeType ?? guessMimeTypeFromFileName(item.safeName);

    const filePath = path.join(config.uploadDir, id);
    const stat = await fsp.stat(filePath).catch(() => null);
    if (!stat || !stat.isFile()) throw new ApiError('NOT_FOUND', 404, '文件不存在或已被删除');

    res.setHeader('Content-Type', mimeType ?? 'application/octet-stream');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', formatContentDispositionFilename(item.safeName));

    const stream = fs.createReadStream(filePath);
    stream.on('error', (err) => next(err));
    stream.pipe(res);
  } catch (error) {
    next(error);
  }
});

app.get('/api/files/:id/raw', async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!id) throw new ApiError('BAD_REQUEST', 400, '缺少文件 ID');
    if (!/^[a-f0-9-]{16,64}$/i.test(id)) throw new ApiError('NOT_FOUND', 404, '文件不存在');

    const item = storage.findFile(id);
    if (!item) throw new ApiError('NOT_FOUND', 404, '文件不存在');
    const mimeType = item.mimeType ?? guessMimeTypeFromFileName(item.safeName);

    const filePath = path.join(config.uploadDir, id);
    const stat = await fsp.stat(filePath).catch(() => null);
    if (!stat || !stat.isFile()) throw new ApiError('NOT_FOUND', 404, '文件不存在或已被删除');

    res.setHeader('Content-Type', mimeType ?? 'application/octet-stream');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', formatContentDisposition('inline', item.safeName));

    const stream = fs.createReadStream(filePath);
    stream.on('error', (err) => next(err));
    stream.pipe(res);
  } catch (error) {
    next(error);
  }
});

app.post('/api/texts', async (req, res, next) => {
  try {
    const body = req.body as { content?: unknown; nickname?: unknown } | undefined;
    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    if (!content) throw new ApiError('BAD_REQUEST', 400, '文本内容不能为空');
    if (content.length > config.maxTextChars) {
      throw new ApiError('BAD_REQUEST', 400, `文本过长（最大 ${config.maxTextChars} 字符）`);
    }

    const nicknameRaw = typeof body?.nickname === 'string' ? body.nickname : '';
    const nickname = nicknameRaw.trim();
    if (nickname.length > config.maxNicknameChars) {
      throw new ApiError('BAD_REQUEST', 400, `昵称过长（最大 ${config.maxNicknameChars} 字符）`);
    }

    const item: TextItem = {
      id: makeId(),
      content,
      nickname: nickname ? nickname : undefined,
      createdAt: nowIso(),
    };

    await storage.addText(item);
    realtime.broadcastChanged('texts');
    res.status(201).json({ text: item });
  } catch (error) {
    next(error);
  }
});

app.post('/api/clear', async (req, res, next) => {
  try {
    const body = req.body as { scope?: unknown } | undefined;
    const scopeRaw = typeof body?.scope === 'string' ? body.scope : 'all';
    const scope = scopeRaw.trim();
    if (scope !== 'files' && scope !== 'texts' && scope !== 'all') {
      throw new ApiError('BAD_REQUEST', 400, 'scope 只能是 files | texts | all');
    }

    const result: {
      ok: true;
      cleared: { files: number; texts: number };
      deletedUploads: number;
      failedDeletes: number;
    } = {
      ok: true,
      cleared: { files: 0, texts: 0 },
      deletedUploads: 0,
      failedDeletes: 0,
    };

    if (scope === 'files' || scope === 'all') {
      const files = storage.listFiles();
      result.cleared.files = files.length;
      await storage.clearFiles();

      for (const f of files) {
        const filePath = path.join(config.uploadDir, f.id);
        try {
          await fsp.unlink(filePath);
          result.deletedUploads += 1;
        } catch (error) {
          const anyError = error as { code?: string };
          if (anyError?.code === 'ENOENT') continue;
          result.failedDeletes += 1;
        }
      }

      realtime.broadcastChanged('files');
    }

    if (scope === 'texts' || scope === 'all') {
      const texts = storage.listTexts();
      result.cleared.texts = texts.length;
      await storage.clearTexts();
      realtime.broadcastChanged('texts');
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
});

if (fs.existsSync(config.webDistDir)) {
  app.use(express.static(config.webDistDir));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(config.webDistDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res
      .status(200)
      .type('html')
      .send(
        `<html><body><h2>前端尚未构建</h2><p>请先在 WebPage/ 运行 yarn build，然后重启服务端。</p></body></html>`
      );
  });
}

app.use((err: unknown, _req: Request, res: Response<ApiErrorBody>, _next: NextFunction) => {
  if (err instanceof ApiError) {
    res.status(err.status).json(err.toBody());
    return;
  }

  const anyErr = err as { type?: string; status?: number; message?: string };
  if (anyErr?.type === 'entity.too.large') {
    res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: '请求体过大' } });
    return;
  }

  res
    .status(500)
    .json({ error: { code: 'INTERNAL', message: anyErr?.message ?? '服务器内部错误' } });
});

app.listen(config.port, () => {
  console.log(`Server listening on http://0.0.0.0:${config.port}`);
  console.log(`Data dir: ${config.dataDir}`);
  console.log(`Web dist dir: ${config.webDistDir}`);

  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.internal) continue;
      if (entry.family === 'IPv4' && entry.address) addresses.push(entry.address);
      if (entry.family === 'IPv6' && entry.address && !entry.address.startsWith('fe80:')) {
        addresses.push(`[${entry.address}]`);
      }
    }
  }

  const unique = Array.from(new Set(addresses)).sort();
  console.log('Accessible URLs:');
  console.log(`  http://127.0.0.1:${config.port}/`);
  for (const addr of unique) {
    console.log(`  http://${addr}:${config.port}/`);
  }
});
