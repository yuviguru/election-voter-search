/**
 * Generates a tiny placeholder images.db.
 *
 * Used in production builds: the real images.db (~580MB for 117k voters)
 * is too large to ship inside the APK, so we ship this ~4KB placeholder
 * instead. The app's bootstrap module detects the placeholder via the
 * `is_placeholder=true` meta row and downloads the real DB on first
 * launch from IMAGES_DB_URL.
 *
 * To switch a build into "production placeholder" mode:
 *   npm run make-placeholder-db
 * Then build the APK. To go back to dev mode (real bundled DB):
 *   npm run build-images-db
 */
import Database from 'better-sqlite3';
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = join(__dirname, '..', '..', 'mobile', 'assets', 'images.db');

if (existsSync(OUT_PATH)) unlinkSync(OUT_PATH);
mkdirSync(dirname(OUT_PATH), { recursive: true });

const db = new Database(OUT_PATH);
db.pragma('journal_mode = DELETE');

// Same schema as the real images.db, just with no rows.
db.exec(`
  CREATE TABLE images (
    voter_id TEXT PRIMARY KEY,
    mime TEXT NOT NULL DEFAULT 'image/jpeg',
    width INTEGER,
    height INTEGER,
    bytes INTEGER NOT NULL,
    data BLOB NOT NULL
  );
  CREATE TABLE meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const setMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
setMeta.run('is_placeholder', 'true');
setMeta.run('built_at', new Date().toISOString());
setMeta.run('image_count', '0');
setMeta.run('schema_version', '1');

db.exec('VACUUM;');
db.close();

const { statSync } = await import('node:fs');
console.log(`Wrote placeholder ${OUT_PATH} (${statSync(OUT_PATH).size} bytes)`);
console.log('The app bootstrap will detect this and download the real DB.');
