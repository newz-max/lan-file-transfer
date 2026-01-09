import fs from 'node:fs/promises';
import path from 'node:path';
import type { FileItem, TextItem } from './types.js';

type DbShape = {
  files: FileItem[];
  texts: TextItem[];
};

const DB_FILE_NAME = 'db.json';

async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}

async function atomicWriteJson(filePath: string, value: unknown): Promise<void> {
  const dir = path.dirname(filePath);
  const tmp = path.join(dir, `${path.basename(filePath)}.${process.pid}.tmp`);
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(tmp, filePath);
}

export class Storage {
  private readonly dataDir: string;
  private readonly uploadDir: string;
  private readonly dbPath: string;
  private db: DbShape | null = null;

  constructor(dataDir: string, uploadDir: string) {
    this.dataDir = dataDir;
    this.uploadDir = uploadDir;
    this.dbPath = path.join(dataDir, DB_FILE_NAME);
  }

  async init(): Promise<void> {
    await ensureDir(this.dataDir);
    await ensureDir(this.uploadDir);
    await this.load();
  }

  private async load(): Promise<void> {
    try {
      const raw = await fs.readFile(this.dbPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DbShape>;
      this.db = {
        files: Array.isArray(parsed.files) ? (parsed.files as FileItem[]) : [],
        texts: Array.isArray(parsed.texts) ? (parsed.texts as TextItem[]) : [],
      };
    } catch (error) {
      const anyError = error as { code?: string };
      if (anyError?.code === 'ENOENT') {
        this.db = { files: [], texts: [] };
        await atomicWriteJson(this.dbPath, this.db);
        return;
      }
      throw error;
    }
  }

  private async save(): Promise<void> {
    if (!this.db) throw new Error('Storage not initialized');
    await atomicWriteJson(this.dbPath, this.db);
  }

  listFiles(): FileItem[] {
    if (!this.db) throw new Error('Storage not initialized');
    return [...this.db.files].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async addFile(item: FileItem): Promise<void> {
    if (!this.db) throw new Error('Storage not initialized');
    this.db.files.push(item);
    await this.save();
  }

  async clearFiles(): Promise<void> {
    if (!this.db) throw new Error('Storage not initialized');
    this.db.files = [];
    await this.save();
  }

  findFile(id: string): FileItem | undefined {
    if (!this.db) throw new Error('Storage not initialized');
    return this.db.files.find((f) => f.id === id);
  }

  listTexts(): TextItem[] {
    if (!this.db) throw new Error('Storage not initialized');
    return [...this.db.texts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async addText(item: TextItem): Promise<void> {
    if (!this.db) throw new Error('Storage not initialized');
    this.db.texts.push(item);
    await this.save();
  }

  async clearTexts(): Promise<void> {
    if (!this.db) throw new Error('Storage not initialized');
    this.db.texts = [];
    await this.save();
  }
}
