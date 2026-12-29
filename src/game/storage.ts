// Tessera storage adapter — SQLite everywhere, same kv schema.
//
// Backends, in priority order:
//   1. Tauri (native): Rust rusqlite owns tessera.sqlite3 in the app data
//      dir; commands storage_get_all / storage_set / storage_delete.
//   2. Web/PWA: sql.js (SQLite WASM, self-hosted ./sql-wasm.wasm) with the
//      database file persisted as a blob in IndexedDB — fully offline.
//   3. Fallback: localStorage, if sql.js cannot load.
//
// Schema (owned by Rust in src-tauri/src/db.rs, mirrored here for sql.js):
//   kv(key TEXT PRIMARY KEY, value TEXT NOT NULL)  -- JSON-encoded values
//   PRAGMA user_version = 1
//
// Reads are synchronous from an in-memory cache loaded by initStorage()
// before first render; writes update the cache immediately and persist
// asynchronously. Legacy localStorage keys from the single-file original
// are migrated on first run.

import type { Database } from 'sql.js';
import {
  STORAGE_KEY_STATS,
  STORAGE_KEY_ACHIEVEMENTS,
  STORAGE_KEY_SETTINGS,
  STORAGE_KEY_3D_RECORDS,
} from './engine';
import {
  STORAGE_KEY_LEADERBOARD,
  STORAGE_KEY_PLAYER_NAME,
} from './leaderboard';
import { STORAGE_KEY_STARS } from './stars';
import { STORAGE_KEY_DAILY } from './daily';

export type StorageBackend = 'tauri-sqlite' | 'sqljs-indexeddb' | 'localstorage';

export const KNOWN_STORAGE_KEYS = [
  STORAGE_KEY_STATS,
  STORAGE_KEY_ACHIEVEMENTS,
  STORAGE_KEY_SETTINGS,
  STORAGE_KEY_3D_RECORDS,
  STORAGE_KEY_LEADERBOARD,
  STORAGE_KEY_PLAYER_NAME,
  STORAGE_KEY_STARS,
  STORAGE_KEY_DAILY,
] as const;
const LEGACY_KEYS = KNOWN_STORAGE_KEYS;
const SCHEMA_SQL =
  'CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL); PRAGMA user_version = 1;';

const cache = new Map<string, string>();
let backend: StorageBackend = 'localstorage';
let persistFn: ((key: string, value: string) => void) | null = null;
let initPromise: Promise<StorageBackend> | null = null;

export function storageBackend(): StorageBackend {
  return backend;
}

export function storageGet<T>(key: string, fallback: T): T {
  const raw = cache.get(key);
  if (raw === undefined) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function storageSet<T>(key: string, value: T): void {
  const raw = JSON.stringify(value);
  if (cache.get(key) === raw) return;
  cache.set(key, raw);
  persistFn?.(key, raw);
}

function migrateLegacy(persist: (key: string, value: string) => void): void {
  try {
    for (const key of LEGACY_KEYS) {
      if (cache.has(key)) continue;
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        cache.set(key, raw);
        persist(key, raw);
      }
    }
  } catch {
    // localStorage unavailable — nothing to migrate
  }
}

async function initTauri(): Promise<boolean> {
  const w = window as unknown as { __TAURI_INTERNALS__?: unknown };
  if (!w.__TAURI_INTERNALS__) return false;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const rows = await invoke<[string, string][]>('storage_get_all');
    for (const [key, value] of rows) cache.set(key, value);
    persistFn = (key, value) => {
      void invoke('storage_set', { key, value }).catch((err) => {
        console.warn('[storage] tauri storage_set failed:', err);
      });
    };
    backend = 'tauri-sqlite';
    migrateLegacy(persistFn);
    return true;
  } catch (err) {
    console.warn('[storage] tauri sqlite unavailable:', err);
    return false;
  }
}

// --- sql.js + IndexedDB blob (web/PWA), KingCraft pattern ---

const BLOB_DB = 'tessera_sqlite_blob';
const BLOB_STORE = 'dbfile';
const BLOB_KEY = 'tessera.sqlite3';

function openBlobDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(BLOB_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(BLOB_STORE)) {
          req.result.createObjectStore(BLOB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function loadBlob(): Promise<Uint8Array | null> {
  const idb = await openBlobDb();
  if (!idb) return null;
  return new Promise((resolve) => {
    try {
      const req = idb.transaction(BLOB_STORE, 'readonly').objectStore(BLOB_STORE).get(BLOB_KEY);
      req.onsuccess = () => resolve(req.result instanceof Uint8Array ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveBlob(bytes: Uint8Array): Promise<void> {
  const idb = await openBlobDb();
  if (!idb) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).put(bytes, BLOB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function initSqlJs(): Promise<boolean> {
  try {
    const { default: initSqlJs } = await import('sql.js');
    const SQL = await initSqlJs({
      locateFile: () => `${import.meta.env.BASE_URL}sql-wasm.wasm`,
    });
    const blob = await loadBlob();
    const db: Database = blob ? new SQL.Database(blob) : new SQL.Database();
    db.run(SCHEMA_SQL);
    const stmt = db.prepare('SELECT key, value FROM kv');
    while (stmt.step()) {
      const row = stmt.getAsObject();
      cache.set(String(row.key), String(row.value));
    }
    stmt.free();

    let persistTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleBlobSave = () => {
      if (persistTimer) clearTimeout(persistTimer);
      persistTimer = setTimeout(() => void saveBlob(db.export()), 250);
    };
    persistFn = (key, value) => {
      try {
        db.run('INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
        scheduleBlobSave();
      } catch (err) {
        console.warn('[storage] sql.js write failed:', err);
      }
    };
    backend = 'sqljs-indexeddb';
    migrateLegacy(persistFn);
    return true;
  } catch (err) {
    console.warn('[storage] sql.js init failed, falling back to localStorage:', err);
    return false;
  }
}

function initLocalStorage(): void {
  backend = 'localstorage';
  try {
    for (const key of LEGACY_KEYS) {
      const raw = localStorage.getItem(key);
      if (raw !== null) cache.set(key, raw);
    }
  } catch {
    // storage unavailable; cache-only session
  }
  persistFn = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // quota/privacy mode — cache still holds it
    }
  };
}

export function initStorage(): Promise<StorageBackend> {
  if (!initPromise) {
    initPromise = (async () => {
      if (await initTauri()) return backend;
      if (await initSqlJs()) return backend;
      initLocalStorage();
      return backend;
    })();
  }
  return initPromise;
}
