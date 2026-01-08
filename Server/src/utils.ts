import crypto from 'node:crypto';
import path from 'node:path';

export function nowIso(): string {
  return new Date().toISOString();
}

export function makeId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return crypto.randomBytes(16).toString('hex');
}

export function sanitizeFileName(originalName: string): string {
  const base = path.basename(originalName);
  const replaced = base.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').trim();
  if (!replaced) return 'file';
  return replaced.slice(0, 200);
}

export function formatContentDispositionFilename(name: string): string {
  const fallback = name.replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(name);
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

