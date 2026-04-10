/**
 * Prepares an images.db release for upload.
 *
 * Copies the freshly built mobile/assets/images.db to a release/ directory
 * with a versioned filename, prints its size and SHA256 hash, and reminds
 * the user how to wire it into the production build.
 */
import { copyFileSync, existsSync, mkdirSync, statSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', '..', 'mobile', 'assets', 'images.db');
const RELEASE_DIR = join(__dirname, '..', '..', 'release');

if (!existsSync(SRC)) {
  console.error(`Source not found: ${SRC}`);
  console.error('Run `npm run build-images-db` first.');
  process.exit(1);
}

if (!existsSync(RELEASE_DIR)) mkdirSync(RELEASE_DIR, { recursive: true });

const date = new Date().toISOString().slice(0, 10);
const dest = join(RELEASE_DIR, `images-${date}.db`);
copyFileSync(SRC, dest);

const size = statSync(dest).size;
const hash = createHash('sha256').update(readFileSync(dest)).digest('hex');

console.log(`Release file: ${dest}`);
console.log(`Size:         ${(size / (1024 * 1024)).toFixed(1)} MB`);
console.log(`SHA256:       ${hash}`);
console.log();
console.log('Next steps:');
console.log('  1. Upload this file to your CDN / object storage / GitHub Release.');
console.log('  2. Set IMAGES_DB_URL in mobile/src/config.ts to its public URL.');
console.log('  3. Run `npm run make-placeholder-db` to swap the bundled file for a placeholder.');
console.log('  4. Build the APK with `eas build -p android --profile preview`.');
