import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';
import { Asset } from 'expo-asset';
import {
  IMAGES_DB_MIN_ROWS,
  IMAGES_DB_SCHEMA_VERSION,
  IMAGES_DB_URL,
} from './config';

const DB_NAME = 'images.db';

function dbDir(): string {
  return `${FileSystem.documentDirectory}SQLite`;
}

function dbPath(): string {
  return `${dbDir()}/${DB_NAME}`;
}

async function ensureDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(dbDir());
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dbDir(), { intermediates: true });
  }
}

/**
 * Open the candidate file at `path` and return its row count + meta.
 * Returns null if the file is not a valid images.db.
 */
async function inspectDb(path: string): Promise<{
  rowCount: number;
  schemaVersion: string;
  isPlaceholder: boolean;
} | null> {
  const info = await FileSystem.getInfoAsync(path);
  if (!info.exists || info.size === 0) return null;

  // expo-sqlite opens DBs by name relative to the SQLite directory.
  // The candidate is already in that directory if it's at dbPath().
  let db: SQLite.SQLiteDatabase | null = null;
  try {
    db = await SQLite.openDatabaseAsync(DB_NAME);
    const countRow = await db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) as n FROM images'
    );
    const metaRows = await db.getAllAsync<{ key: string; value: string }>(
      'SELECT key, value FROM meta'
    );
    const meta = Object.fromEntries(metaRows.map(r => [r.key, r.value]));
    return {
      rowCount: countRow?.n ?? 0,
      schemaVersion: meta.schema_version ?? '',
      isPlaceholder: meta.is_placeholder === 'true',
    };
  } catch {
    return null;
  } finally {
    if (db) {
      try {
        await db.closeAsync();
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Try to copy the bundled images.db asset into the SQLite directory.
 * Returns true on success, false if the asset is missing.
 *
 * In production, the user replaces the bundled file with a placeholder
 * so this still succeeds, but the file's row count will be below the
 * minimum and the caller will then trigger the download flow.
 */
async function copyBundledIfPresent(): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const asset = Asset.fromModule(require('../assets/images.db'));
    await asset.downloadAsync();
    if (!asset.localUri) return false;
    await FileSystem.copyAsync({ from: asset.localUri, to: dbPath() });
    return true;
  } catch (err) {
    console.warn('copyBundledIfPresent failed', err);
    return false;
  }
}

export interface DownloadProgress {
  totalBytes: number;
  receivedBytes: number;
  fraction: number;
}

/**
 * Download the real images.db from IMAGES_DB_URL into a temp file,
 * validate it, then atomically move it into place. Throws on failure.
 */
async function downloadImagesDb(
  url: string,
  onProgress: (p: DownloadProgress) => void
): Promise<void> {
  if (!url) {
    throw new Error('IMAGES_DB_URL is not configured');
  }

  await ensureDir();
  const tempPath = `${dbDir()}/${DB_NAME}.download`;

  // Clean up any leftover from a previous failed attempt
  const tempInfo = await FileSystem.getInfoAsync(tempPath);
  if (tempInfo.exists) {
    await FileSystem.deleteAsync(tempPath, { idempotent: true });
  }

  const downloadResumable = FileSystem.createDownloadResumable(
    url,
    tempPath,
    {},
    progress => {
      const total = progress.totalBytesExpectedToWrite || 1;
      const received = progress.totalBytesWritten;
      onProgress({
        totalBytes: total,
        receivedBytes: received,
        fraction: total > 0 ? received / total : 0,
      });
    }
  );

  const result = await downloadResumable.downloadAsync();
  if (!result || result.status >= 400) {
    await FileSystem.deleteAsync(tempPath, { idempotent: true });
    throw new Error(`Download failed with status ${result?.status ?? '?'}`);
  }

  // Move temp into the real path (replacing the placeholder if any)
  const existing = await FileSystem.getInfoAsync(dbPath());
  if (existing.exists) {
    await FileSystem.deleteAsync(dbPath(), { idempotent: true });
  }
  await FileSystem.moveAsync({ from: tempPath, to: dbPath() });

  // Validate after the move
  const inspection = await inspectDb(dbPath());
  if (!inspection) {
    await FileSystem.deleteAsync(dbPath(), { idempotent: true });
    throw new Error('Downloaded file is not a valid SQLite database');
  }
  if (inspection.isPlaceholder) {
    await FileSystem.deleteAsync(dbPath(), { idempotent: true });
    throw new Error('Downloaded file is a placeholder, not the real bundle');
  }
  if (inspection.rowCount < IMAGES_DB_MIN_ROWS) {
    await FileSystem.deleteAsync(dbPath(), { idempotent: true });
    throw new Error(
      `Downloaded file has only ${inspection.rowCount} rows ` +
        `(minimum is ${IMAGES_DB_MIN_ROWS})`
    );
  }
  if (inspection.schemaVersion !== IMAGES_DB_SCHEMA_VERSION) {
    console.warn(
      `Schema version mismatch: got ${inspection.schemaVersion}, ` +
        `expected ${IMAGES_DB_SCHEMA_VERSION}`
    );
  }
}

export type BootstrapState =
  | { kind: 'checking' }
  | { kind: 'downloading'; progress: DownloadProgress }
  | { kind: 'ready' }
  | { kind: 'error'; message: string };

/**
 * Top-level bootstrap. Resolves once the images.db in the SQLite
 * directory contains real data (above IMAGES_DB_MIN_ROWS).
 *
 * Flow:
 *  1. If a real images.db is already in documents, done.
 *  2. Else copy bundled asset into documents.
 *     - If bundled is the real one (dev), done.
 *     - If bundled is a placeholder (prod), fall through to download.
 *  3. Download from IMAGES_DB_URL into temp + atomic move + validate.
 */
export async function ensureImagesDb(
  onState: (s: BootstrapState) => void
): Promise<void> {
  onState({ kind: 'checking' });
  await ensureDir();

  let inspection = await inspectDb(dbPath());

  if (!inspection) {
    // Try to copy from bundled asset
    const copied = await copyBundledIfPresent();
    if (copied) {
      inspection = await inspectDb(dbPath());
    }
  }

  const isRealDb =
    inspection !== null &&
    !inspection.isPlaceholder &&
    inspection.rowCount >= IMAGES_DB_MIN_ROWS;

  if (isRealDb) {
    onState({ kind: 'ready' });
    return;
  }

  // Either no DB at all, or only a placeholder. Need to download.
  if (!IMAGES_DB_URL) {
    onState({
      kind: 'error',
      message:
        'Images bundle is missing and no download URL is configured. ' +
        'Set IMAGES_DB_URL in src/config.ts.',
    });
    throw new Error('No download URL configured');
  }

  onState({
    kind: 'downloading',
    progress: { totalBytes: 0, receivedBytes: 0, fraction: 0 },
  });

  try {
    await downloadImagesDb(IMAGES_DB_URL, progress => {
      onState({ kind: 'downloading', progress });
    });
    onState({ kind: 'ready' });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    onState({ kind: 'error', message });
    throw err;
  }
}
