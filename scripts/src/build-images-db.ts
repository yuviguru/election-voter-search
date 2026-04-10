/**
 * Builds the images database.
 *
 * Reads every JPEG from mobile/assets/voter-images/ and stores it as a BLOB
 * in mobile/assets/images.db keyed by voter_id (the filename stem).
 *
 * Why a separate DB from voters.db:
 * - voters.db is small (~70MB for 117k voters) and ships in the APK.
 * - images.db is large (~470MB for 117k voters) and downloads on first launch.
 * - Keeping them separate lets us version and host them independently.
 */
import Database from 'better-sqlite3';
import { readdirSync, readFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const IMAGES_DIR = join(__dirname, '..', '..', 'mobile', 'assets', 'voter-images');
const OUT_PATH = join(__dirname, '..', '..', 'mobile', 'assets', 'images.db');

if (!existsSync(IMAGES_DIR)) {
  console.error(`Image directory not found: ${IMAGES_DIR}`);
  console.error(`Run extract_images.py first.`);
  process.exit(1);
}

if (existsSync(OUT_PATH)) unlinkSync(OUT_PATH);
mkdirSync(dirname(OUT_PATH), { recursive: true });

const db = new Database(OUT_PATH);
db.pragma('journal_mode = DELETE');
db.pragma('synchronous = NORMAL');
db.pragma('page_size = 4096');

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

const insert = db.prepare(`
  INSERT INTO images (voter_id, mime, bytes, data)
  VALUES (?, 'image/jpeg', ?, ?)
`);

const files = readdirSync(IMAGES_DIR).filter(f => f.endsWith('.jpg'));
console.log(`Found ${files.length} image files in ${IMAGES_DIR}`);

let totalBytes = 0;
const insertAll = db.transaction((entries: string[]) => {
  for (const f of entries) {
    const voterId = f.replace(/\.jpg$/, '');
    const data = readFileSync(join(IMAGES_DIR, f));
    insert.run(voterId, data.length, data);
    totalBytes += data.length;
  }
});
insertAll(files);

const setMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
setMeta.run('built_at', new Date().toISOString());
setMeta.run('image_count', String(files.length));
setMeta.run('total_image_bytes', String(totalBytes));
setMeta.run('schema_version', '1');

db.exec('VACUUM;');
db.close();

const dbStat = readFileSync(OUT_PATH).length;

console.log(`Wrote ${OUT_PATH}`);
console.log(`  Images:    ${files.length}`);
console.log(`  Raw bytes: ${(totalBytes / 1024).toFixed(0)} KB`);
console.log(`  DB size:   ${(dbStat / 1024).toFixed(0)} KB`);
console.log(`  Overhead:  ${(((dbStat - totalBytes) / totalBytes) * 100).toFixed(1)}%`);
