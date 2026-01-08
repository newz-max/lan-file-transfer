import type { Response } from 'express';
import { nowIso } from './utils.js';

type ChangeType = 'files' | 'texts' | 'all';

export type RealtimeEvent = {
  type: ChangeType;
  ts: string;
};

type Client = {
  res: Response;
  pingTimer: NodeJS.Timeout;
};

function writeSse(res: Response, line: string): void {
  res.write(`${line}\n`);
}

function writeEvent(res: Response, eventName: string, data: unknown): void {
  writeSse(res, `event: ${eventName}`);
  writeSse(res, `data: ${JSON.stringify(data)}`);
  writeSse(res, '');
}

export class RealtimeHub {
  private readonly clients = new Set<Client>();
  private readonly pingIntervalMs: number;

  constructor(pingIntervalMs = 25_000) {
    this.pingIntervalMs = pingIntervalMs;
  }

  addClient(res: Response): () => void {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    // Express will write headers on first res.write; flush if available.
    if (typeof (res as unknown as { flushHeaders?: () => void }).flushHeaders === 'function') {
      (res as unknown as { flushHeaders: () => void }).flushHeaders();
    }

    // Tell browser to retry quickly on disconnect.
    writeSse(res, 'retry: 3000');
    writeSse(res, '');

    const pingTimer = setInterval(() => {
      // Comment line keeps some proxies from timing out idle connections.
      writeSse(res, `: ping ${nowIso()}`);
      writeSse(res, '');
    }, this.pingIntervalMs);

    const client: Client = { res, pingTimer };
    this.clients.add(client);

    // Initial hello.
    writeEvent(res, 'hello', { ts: nowIso() });

    return () => {
      if (!this.clients.has(client)) return;
      this.clients.delete(client);
      clearInterval(pingTimer);
    };
  }

  broadcastChanged(type: ChangeType): void {
    const payload: RealtimeEvent = { type, ts: nowIso() };
    for (const client of this.clients) {
      try {
        writeEvent(client.res, 'changed', payload);
      } catch {
        // Best-effort: if write fails, drop the client.
        this.clients.delete(client);
        clearInterval(client.pingTimer);
      }
    }
  }
}

