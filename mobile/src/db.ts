import * as SQLite from 'expo-sqlite';
import * as FileSystem from 'expo-file-system/legacy';
import { Asset } from 'expo-asset';
import type { Filters, SearchArgs, SortKey, Voter } from './types';

const DB_NAME = 'voters.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Copy the bundled voters.db asset into the app's SQLite directory
 * (if not already there) and open it.
 *
 * expo-sqlite reads from `${documentDirectory}SQLite/<name>` by default,
 * so we materialize the bundled asset there on first launch.
 */
async function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  const dbDir = `${FileSystem.documentDirectory}SQLite`;
  const dbPath = `${dbDir}/${DB_NAME}`;

  const dirInfo = await FileSystem.getInfoAsync(dbDir);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(dbDir, { intermediates: true });
  }

  const dbInfo = await FileSystem.getInfoAsync(dbPath);
  if (!dbInfo.exists) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const asset = Asset.fromModule(require('../assets/voters.db'));
    await asset.downloadAsync();
    if (!asset.localUri) {
      throw new Error('Failed to resolve bundled voters.db asset');
    }
    await FileSystem.copyAsync({ from: asset.localUri, to: dbPath });
  }

  return SQLite.openDatabaseAsync(DB_NAME);
}

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = openDatabase();
  }
  return dbPromise;
}

/**
 * Turn a free-text user query into a safe FTS5 MATCH expression.
 * - Strips punctuation (prevents FTS syntax errors)
 * - Lowercases
 * - Appends `*` to each token so search-as-you-type does prefix matching
 * - Returns empty string if nothing usable remains
 */
function buildFtsQuery(raw: string): string {
  const tokens = raw
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(t => t.length > 0);
  if (tokens.length === 0) return '';
  return tokens.map(t => `${t}*`).join(' ');
}

export interface SearchResult {
  voters: Voter[];
  total: number;
}

/**
 * Main search function. Uses FTS5 when there is a query, otherwise
 * falls back to a plain filtered browse of the voters table.
 */
export async function searchVoters(args: SearchArgs): Promise<SearchResult> {
  const db = await getDb();
  const { query, filters, sort, limit, offset } = args;

  const ftsExpr = buildFtsQuery(query);
  const hasFts = ftsExpr.length > 0;

  const where: string[] = ['v.is_active = 1'];
  const params: (string | number)[] = [];

  if (hasFts) {
    where.push('voters_fts MATCH ?');
    params.push(ftsExpr);
  }
  if (filters.gender !== 'All') {
    where.push('v.gender = ?');
    params.push(filters.gender);
  }
  if (filters.minAge !== null) {
    where.push('v.age >= ?');
    params.push(filters.minAge);
  }
  if (filters.maxAge !== null) {
    where.push('v.age <= ?');
    params.push(filters.maxAge);
  }

  const whereSql = where.join(' AND ');
  const fromSql = hasFts
    ? 'FROM voters_fts f JOIN voters v ON v.id = f.rowid'
    : 'FROM voters v';

  const orderSql = buildOrderBy(sort, hasFts);

  const listSql = `
    SELECT v.*
    ${fromSql}
    WHERE ${whereSql}
    ORDER BY ${orderSql}
    LIMIT ? OFFSET ?
  `;

  const countSql = `
    SELECT COUNT(*) as n
    ${fromSql}
    WHERE ${whereSql}
  `;

  const listParams = [...params, limit, offset];

  const [voters, countRow] = await Promise.all([
    db.getAllAsync<Voter>(listSql, listParams),
    db.getFirstAsync<{ n: number }>(countSql, params),
  ]);

  return {
    voters,
    total: countRow?.n ?? 0,
  };
}

function buildOrderBy(sort: SortKey, hasFts: boolean): string {
  switch (sort) {
    case 'relevance':
      return hasFts ? 'rank, v.name COLLATE NOCASE' : 'v.part_no, v.serial_no';
    case 'name':
      return 'v.name COLLATE NOCASE';
    case 'age':
      return 'v.age DESC, v.name COLLATE NOCASE';
    case 'serial_no':
      return 'v.part_no, v.serial_no';
    default:
      return 'v.part_no, v.serial_no';
  }
}

export interface DbMeta {
  totalVoters: number;
  totalActive: number;
  partCount: number;
  builtAt: string;
}

export async function getMeta(): Promise<DbMeta> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM meta'
  );
  const map = Object.fromEntries(rows.map(r => [r.key, r.value]));
  return {
    totalVoters: Number(map.total_voters ?? 0),
    totalActive: Number(map.total_active ?? 0),
    partCount: Number(map.part_count ?? 0),
    builtAt: map.built_at ?? '',
  };
}

export const DEFAULT_FILTERS: Filters = {
  gender: 'All',
  minAge: null,
  maxAge: null,
};
