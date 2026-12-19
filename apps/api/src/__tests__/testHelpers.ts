import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { WorkerEnv } from '../infrastructure/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

function createSqliteD1Adapter(sqlite: DatabaseSync): D1Database {
  function buildPrepared(sql: string, boundParams: unknown[] = []): D1PreparedStatement {
    const stmt = sqlite.prepare(sql);
    return {
      bind(...values: unknown[]) {
        return buildPrepared(sql, values);
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        stmt.setReturnArrays(false);
        const row = stmt.get(...(boundParams as SQLInputValue[])) as
          | Record<string, unknown>
          | undefined;
        if (!row) return null;
        if (colName !== undefined) {
          return (row[colName] as T) ?? null;
        }
        return row as T;
      },
      async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const res = stmt.run(...(boundParams as SQLInputValue[]));
        return {
          results: [] as T[],
          success: true,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: 0,
            rows_written: Number(res.changes),
            last_row_id: Number(res.lastInsertRowid),
            changed_db: Number(res.changes) > 0,
            changes: Number(res.changes),
          },
        };
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        stmt.setReturnArrays(false);
        const rows = stmt.all(...(boundParams as SQLInputValue[])) as T[];
        return {
          results: rows,
          success: true,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: rows.length,
            rows_written: 0,
            last_row_id: 0,
            changed_db: false,
            changes: 0,
          },
        };
      },
      async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
        stmt.setReturnArrays(true);
        const rows = stmt.all(...(boundParams as SQLInputValue[])) as unknown as unknown[][];
        if (options?.columnNames) {
          const cols = stmt.columns().map((c) => c.name);
          return [cols, ...rows] as T[];
        }
        return rows as T[];
      },
    } as unknown as D1PreparedStatement;
  }

  return {
    prepare(query: string) {
      return buildPrepared(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      for (const stmt of statements) {
        results.push(await stmt.all<T>());
      }
      return results;
    },
    async exec(query: string): Promise<D1ExecResult> {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
    withSession() {
      return this;
    },
  } as unknown as D1Database;
}

export interface StoredR2Entry {
  data: Uint8Array;
  contentType?: string;
  cacheControl?: string;
}

export function createInMemoryR2Bucket(): {
  bucket: R2Bucket;
  store: Map<string, StoredR2Entry>;
} {
  const store = new Map<string, StoredR2Entry>();

  const toR2Object = (key: string, entry: StoredR2Entry): R2ObjectBody => {
    const copy = new Uint8Array(entry.data);
    return {
      key,
      version: '1',
      size: copy.byteLength,
      etag: 'mock-etag',
      httpEtag: '"mock-etag"',
      checksums: {},
      uploaded: new Date(),
      httpMetadata: {
        contentType: entry.contentType,
        cacheControl: entry.cacheControl,
      },
      customMetadata: {},
      storageClass: 'Standard',
      writeHttpMetadata(headers: Headers) {
        if (entry.contentType) headers.set('Content-Type', entry.contentType);
        if (entry.cacheControl) headers.set('Cache-Control', entry.cacheControl);
      },
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(copy);
          controller.close();
        },
      }),
      bodyUsed: false,
      async arrayBuffer() {
        return copy.slice().buffer;
      },
      async bytes() {
        return new Uint8Array(copy);
      },
      async text() {
        return new TextDecoder().decode(copy);
      },
      async json<T>() {
        return JSON.parse(new TextDecoder().decode(copy)) as T;
      },
      async blob() {
        return new Blob([copy], { type: entry.contentType ?? 'application/octet-stream' });
      },
    } as unknown as R2ObjectBody;
  };

  const bucket = {
    async put(
      key: string,
      value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob | null,
      options?: R2PutOptions
    ) {
      let data: Uint8Array;
      if (value === null) {
        data = new Uint8Array(0);
      } else if (typeof value === 'string') {
        data = new TextEncoder().encode(value);
      } else if (value instanceof ArrayBuffer) {
        data = new Uint8Array(value.slice(0));
      } else if (ArrayBuffer.isView(value)) {
        data = new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
      } else if (value instanceof Blob) {
        data = new Uint8Array(await value.arrayBuffer());
      } else {
        const reader = value.getReader();
        const chunks: Uint8Array[] = [];
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          if (chunk) chunks.push(chunk);
        }
        const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
        data = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          data.set(chunk, offset);
          offset += chunk.byteLength;
        }
      }

      const httpMetadata =
        options?.httpMetadata && !(options.httpMetadata instanceof Headers)
          ? options.httpMetadata
          : undefined;
      const entry: StoredR2Entry = {
        data,
        contentType: httpMetadata?.contentType,
        cacheControl: httpMetadata?.cacheControl,
      };
      store.set(key, entry);
      return toR2Object(key, entry);
    },
    async get(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      return toR2Object(key, entry);
    },
    async head(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      return toR2Object(key, entry);
    },
    async delete(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) {
        store.delete(k);
      }
    },
    async list() {
      return {
        objects: Array.from(store.entries()).map(([key, entry]) => toR2Object(key, entry)),
        truncated: false,
        delimitedPrefixes: [],
      };
    },
  } as unknown as R2Bucket;

  return { bucket, store };
}

export function createTestEnv(
  options: { seed?: boolean; siteAccessPassword?: string; cookieSecure?: boolean } = {}
): {
  env: WorkerEnv;
  sqlite: DatabaseSync;
  r2Store: Map<string, StoredR2Entry>;
} {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  const initialSql = fs.readFileSync(path.join(MIGRATIONS_DIR, '0001_initial.sql'), 'utf-8');
  sqlite.exec(initialSql);
  const spotlightSql = fs.readFileSync(
    path.join(MIGRATIONS_DIR, '0003_contest_spotlight.sql'),
    'utf-8'
  );
  sqlite.exec(spotlightSql);
  const designTimerSql = fs.readFileSync(
    path.join(MIGRATIONS_DIR, '0004_contest_design_timer.sql'),
    'utf-8'
  );
  sqlite.exec(designTimerSql);
  const bracketSql = fs.readFileSync(
    path.join(MIGRATIONS_DIR, '0005_contest_ratings_brackets.sql'),
    'utf-8'
  );
  sqlite.exec(bracketSql);
  const rateLimitsSql = fs.readFileSync(
    path.join(MIGRATIONS_DIR, '0006_security_rate_limits.sql'),
    'utf-8'
  );
  sqlite.exec(rateLimitsSql);

  if (options.seed) {
    const seedSql = fs.readFileSync(path.join(MIGRATIONS_DIR, '0002_seed.sql'), 'utf-8');
    sqlite.exec(seedSql);
    // Activate seeded admin password only in ephemeral test DBs (never in production migrations)
    sqlite
      .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .run(
        'pbkdf2_sha256$100000$9a7a83c3b621ae59f105b2b988ea5445$bf9249bbfe7fd826a47bb981d5884d9a597ce7e88f26c7b0d97fd72d351de598',
        '00000000-0000-4000-8000-000000000001'
      );
  }

  const db = createSqliteD1Adapter(sqlite);
  const { bucket, store } = createInMemoryR2Bucket();

  return {
    env: {
      trikot_bee_db: db,
      MEDIA_BUCKET: bucket,
      JWT_SECRET: 'test-jwt-access-secret-32-characters-long',
      JWT_REFRESH_SECRET: 'test-jwt-refresh-secret-32-characters-long',
      SITE_ACCESS_PASSWORD: options.siteAccessPassword,
      COOKIE_SECURE: options.cookieSecure ? 'true' : 'false',
      PUBLIC_API_URL: '',
    },
    sqlite,
    r2Store: store,
  };
}

/** Minimal valid PNG byte buffer with arbitrary IHDR dimensions for unit/integration tests. */
export function makePngBytes(width = 64, height = 64): Uint8Array {
  const buf = new Uint8Array(32);
  // PNG signature
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR chunk length = 13
  buf[8] = 0;
  buf[9] = 0;
  buf[10] = 0;
  buf[11] = 13;
  // "IHDR"
  buf.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  buf[24] = 8; // bit depth
  buf[25] = 6; // RGBA
  return buf;
}

/** Minimal valid WebP VP8L byte buffer with arbitrary dimensions. */
export function makeWebpVp8lBytes(width = 64, height = 64): Uint8Array {
  const buf = new Uint8Array(28);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  const view = new DataView(buf.buffer);
  view.setUint32(4, 20, true);
  buf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  buf.set([0x56, 0x50, 0x38, 0x4c], 12); // VP8L
  view.setUint32(16, 8, true);
  buf[20] = 0x2f; // VP8L signature
  const w = width - 1;
  const h = height - 1;
  const packed = (w & 0x3fff) | ((h & 0x3fff) << 14);
  view.setUint32(21, packed, true);
  return buf;
}

/** Minimal valid WebP VP8 (lossy) byte buffer with arbitrary dimensions. */
export function makeWebpVp8Bytes(width = 64, height = 64): Uint8Array {
  const buf = new Uint8Array(32);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  const view = new DataView(buf.buffer);
  view.setUint32(4, 24, true);
  buf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  buf.set([0x56, 0x50, 0x38, 0x20], 12); // "VP8 "
  view.setUint32(16, 12, true);
  buf[23] = 0x9d;
  buf[24] = 0x01;
  buf[25] = 0x2a;
  view.setUint16(26, width & 0x3fff, true);
  view.setUint16(28, height & 0x3fff, true);
  return buf;
}

/** Minimal valid WebP VP8X (extended) byte buffer with arbitrary dimensions. */
export function makeWebpVp8xBytes(width = 64, height = 64): Uint8Array {
  const buf = new Uint8Array(32);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  const view = new DataView(buf.buffer);
  view.setUint32(4, 24, true);
  buf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  buf.set([0x56, 0x50, 0x38, 0x58], 12); // VP8X
  view.setUint32(16, 10, true);
  const w = width - 1;
  const h = height - 1;
  buf[24] = w & 0xff;
  buf[25] = (w >> 8) & 0xff;
  buf[26] = (w >> 16) & 0xff;
  buf[27] = h & 0xff;
  buf[28] = (h >> 8) & 0xff;
  buf[29] = (h >> 16) & 0xff;
  return buf;
}

/** Minimal valid JPEG byte buffer with SOF0 dimensions. */
export function makeJpegBytes(width = 64, height = 64): Uint8Array {
  const buf = new Uint8Array(20);
  buf[0] = 0xff;
  buf[1] = 0xd8; // SOI
  buf[2] = 0xff;
  buf[3] = 0xc0; // SOF0
  buf[4] = 0x00;
  buf[5] = 11; // segment length
  buf[6] = 8; // precision
  const view = new DataView(buf.buffer);
  view.setUint16(7, height, false);
  view.setUint16(9, width, false);
  buf[11] = 3; // components
  buf[18] = 0xff;
  buf[19] = 0xd9; // EOI
  return buf;
}

export function toDataUrl(mimeType: 'image/webp' | 'image/png', bytes: Uint8Array): string {
  return `data:${mimeType};base64,${Buffer.from(bytes).toString('base64')}`;
}
