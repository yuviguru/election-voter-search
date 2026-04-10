/**
 * Application configuration constants.
 *
 * For production deployment with the full 117k voter dataset:
 *   1. Build the real images.db with `npm run build-images-db`
 *   2. Upload it to a CDN (Cloudflare R2, GitHub Releases, S3, etc.)
 *   3. Set IMAGES_DB_URL below to that public URL
 *   4. Replace mobile/assets/images.db with the placeholder built by
 *      `npm run make-placeholder-db` so the APK stays small
 *   5. Build the APK with `eas build -p android --profile preview`
 *
 * For development with a small sample:
 *   - Leave IMAGES_DB_URL blank or unchanged
 *   - The bundled images.db is the real (small) one and the download
 *     flow is skipped automatically
 */

/** Public URL to download the real images.db on first launch. */
export const IMAGES_DB_URL = '';

/** Expected schema version in the images.db `meta` table. */
export const IMAGES_DB_SCHEMA_VERSION = '1';

/**
 * Minimum number of rows the bundled images.db must have to be
 * considered "real" (vs the production placeholder which contains
 * zero rows). If the count is below this, the bootstrap triggers
 * the download flow.
 */
export const IMAGES_DB_MIN_ROWS = 1;
