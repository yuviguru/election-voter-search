import * as SQLite from 'expo-sqlite';

const DB_NAME = 'images.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Open images.db by name. By the time this is called, the
 * imageBundleBootstrap module has already placed the real file in
 * the SQLite directory (either by copying from a bundled asset in
 * dev or by downloading on first launch in production).
 */
async function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  return SQLite.openDatabaseAsync(DB_NAME);
}

function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = openDatabase();
  }
  return dbPromise;
}

/**
 * Encode a Uint8Array of bytes into a base64 string.
 * Uses btoa which is available in React Native's global scope.
 * Safe for the small (~5 KB) JPEG images we store.
 */
function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(
      null,
      Array.from(chunk) as unknown as number[]
    );
  }
  // eslint-disable-next-line no-undef
  return btoa(binary);
}

// --- In-memory LRU cache so scroll back doesn't re-query SQLite ---
const CACHE_SIZE = 200;
const cache = new Map<string, string>();

function cacheGet(key: string): string | undefined {
  const v = cache.get(key);
  if (v !== undefined) {
    // Touch (move to end) for LRU
    cache.delete(key);
    cache.set(key, v);
  }
  return v;
}

function cacheSet(key: string, value: string): void {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  if (cache.size > CACHE_SIZE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

interface ImageRow {
  data: Uint8Array;
  mime: string;
}

/**
 * Get a data URI for the given voter's card image, or null if missing.
 * Result is cached in memory by voter_id.
 */
export async function getImageDataUri(voterId: string): Promise<string | null> {
  const cached = cacheGet(voterId);
  if (cached) return cached;

  const db = await getDb();
  const row = await db.getFirstAsync<ImageRow>(
    'SELECT data, mime FROM images WHERE voter_id = ?',
    [voterId]
  );
  if (!row) return null;

  const b64 = uint8ToBase64(row.data);
  const uri = `data:${row.mime};base64,${b64}`;
  cacheSet(voterId, uri);
  return uri;
}

export async function getImageDbMeta(): Promise<{
  imageCount: number;
  builtAt: string;
}> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM meta'
  );
  const map = Object.fromEntries(rows.map(r => [r.key, r.value]));
  return {
    imageCount: Number(map.image_count ?? 0),
    builtAt: map.built_at ?? '',
  };
}
