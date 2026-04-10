import Database from 'better-sqlite3';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, '..', '..', 'mobile', 'assets', 'voters.db');

const db = new Database(DB_PATH, { readonly: true });

console.log('--- Meta ---');
for (const row of db.prepare('SELECT * FROM meta').all()) {
  console.log(row);
}

console.log('\n--- Counts by gender (active only) ---');
for (const row of db
  .prepare("SELECT gender, COUNT(*) as n FROM voters WHERE is_active = 1 GROUP BY gender")
  .all()) {
  console.log(row);
}

console.log('\n--- FTS search: "jain" (top 5) ---');
const ftsResults = db
  .prepare(
    `SELECT v.serial_no, v.name, v.relation_name, v.age, v.gender, v.house_number
     FROM voters_fts f
     JOIN voters v ON v.id = f.rowid
     WHERE voters_fts MATCH ?
       AND v.is_active = 1
     ORDER BY rank
     LIMIT 5`
  )
  .all('jain');
for (const r of ftsResults) console.log(r);

console.log('\n--- FTS search: "ashok*" prefix (top 5) ---');
const prefixResults = db
  .prepare(
    `SELECT v.serial_no, v.name, v.relation_name, v.age
     FROM voters_fts f
     JOIN voters v ON v.id = f.rowid
     WHERE voters_fts MATCH ?
       AND v.is_active = 1
     ORDER BY rank
     LIMIT 5`
  )
  .all('ashok*');
for (const r of prefixResults) console.log(r);

console.log('\n--- Lookup by voter_id: UKV0572776 ---');
console.log(db.prepare('SELECT name, age, gender FROM voters WHERE voter_id = ?').get('UKV0572776'));

console.log('\n--- Filter: Female + age 30-40 (count) ---');
console.log(
  db
    .prepare(
      "SELECT COUNT(*) as n FROM voters WHERE is_active = 1 AND gender = 'Female' AND age BETWEEN 30 AND 40"
    )
    .get()
);

db.close();
