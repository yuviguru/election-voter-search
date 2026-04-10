import Database from 'better-sqlite3';
import { readdirSync, readFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// --- Types ---
interface RawVoter {
  serial_no: number;
  voter_id: string;
  name: string;
  relation_type: 'Father' | 'Husband' | 'Mother' | 'Other' | null;
  relation_name: string | null;
  house_number: string | null;
  age: number;
  gender: 'Male' | 'Female' | 'Third Gender';
  deleted?: number;
  modified?: number;
  supplement?: number;
}

interface PartFile {
  part_no: number;
  constituency_no: number;
  constituency_name: string;
  parliamentary_constituency: string;
  state: string;
  section_no: number;
  section_name: string;
  polling_station: string;
  polling_station_no: string;
  pin_code: string;
  district: string;
  revision_year: number;
  date_of_publication: string;
  voters: RawVoter[];
}

// --- Paths ---
const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', '..', 'data');
const OUT_DIR = join(__dirname, '..', '..', 'mobile', 'assets');
const DB_PATH = join(OUT_DIR, 'voters.db');

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
if (existsSync(DB_PATH)) unlinkSync(DB_PATH);

// --- Open DB ---
const db = new Database(DB_PATH);
// Use DELETE journal mode (default) so we don't leave .db-wal/.db-shm sidecar
// files in the assets directory after build. WAL is for concurrent runtime
// access, not one-shot builds.
db.pragma('journal_mode = DELETE');
db.pragma('synchronous = NORMAL');

// --- Schema ---
db.exec(`
  CREATE TABLE voters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    voter_id TEXT NOT NULL,
    serial_no INTEGER NOT NULL,
    name TEXT NOT NULL,
    relation_type TEXT,
    relation_name TEXT,
    house_number TEXT,
    age INTEGER NOT NULL,
    gender TEXT NOT NULL,
    part_no INTEGER NOT NULL,
    constituency_no INTEGER NOT NULL,
    constituency_name TEXT NOT NULL,
    parliamentary_constituency TEXT,
    state TEXT,
    section_no INTEGER,
    section_name TEXT,
    polling_station TEXT,
    pin_code TEXT,
    district TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    is_supplement INTEGER NOT NULL DEFAULT 0,
    is_modified INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX idx_voters_active ON voters(is_active);
  CREATE INDEX idx_voters_gender ON voters(gender);
  CREATE INDEX idx_voters_age ON voters(age);
  CREATE INDEX idx_voters_part ON voters(part_no);
  CREATE INDEX idx_voters_voterid ON voters(voter_id);
  CREATE INDEX idx_voters_house ON voters(house_number);

  CREATE VIRTUAL TABLE voters_fts USING fts5(
    name,
    relation_name,
    voter_id,
    house_number,
    content='voters',
    content_rowid='id',
    tokenize='unicode61 remove_diacritics 2'
  );

  CREATE TABLE meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// --- Insert statements ---
const insertVoter = db.prepare(`
  INSERT INTO voters (
    voter_id, serial_no, name, relation_type, relation_name, house_number,
    age, gender, part_no, constituency_no, constituency_name,
    parliamentary_constituency, state, section_no, section_name,
    polling_station, pin_code, district,
    is_active, is_supplement, is_modified
  ) VALUES (
    @voter_id, @serial_no, @name, @relation_type, @relation_name, @house_number,
    @age, @gender, @part_no, @constituency_no, @constituency_name,
    @parliamentary_constituency, @state, @section_no, @section_name,
    @polling_station, @pin_code, @district,
    @is_active, @is_supplement, @is_modified
  )
`);

const insertFts = db.prepare(`
  INSERT INTO voters_fts (rowid, name, relation_name, voter_id, house_number)
  VALUES (?, ?, ?, ?, ?)
`);

// --- Read JSON files ---
const files = readdirSync(DATA_DIR).filter(f => f.endsWith('.json'));
console.log(`Found ${files.length} JSON file(s) in ${DATA_DIR}`);

let totalVoters = 0;
let totalActive = 0;

const insertAll = db.transaction((parts: PartFile[]) => {
  for (const part of parts) {
    for (const v of part.voters) {
      const isActive = v.deleted ? 0 : 1;
      const result = insertVoter.run({
        voter_id: v.voter_id,
        serial_no: v.serial_no,
        name: v.name,
        relation_type: v.relation_type ?? null,
        relation_name: v.relation_name ?? null,
        house_number: v.house_number ?? null,
        age: v.age,
        gender: v.gender,
        part_no: part.part_no,
        constituency_no: part.constituency_no,
        constituency_name: part.constituency_name,
        parliamentary_constituency: part.parliamentary_constituency,
        state: part.state,
        section_no: part.section_no,
        section_name: part.section_name,
        polling_station: part.polling_station,
        pin_code: part.pin_code,
        district: part.district,
        is_active: isActive,
        is_supplement: v.supplement ? 1 : 0,
        is_modified: v.modified ? 1 : 0,
      });
      insertFts.run(
        result.lastInsertRowid,
        v.name,
        v.relation_name ?? '',
        v.voter_id,
        v.house_number ?? ''
      );
      totalVoters++;
      if (isActive) totalActive++;
    }
  }
});

const parts: PartFile[] = files.map(f => {
  const content = readFileSync(join(DATA_DIR, f), 'utf-8');
  return JSON.parse(content) as PartFile;
});

insertAll(parts);

// --- Metadata ---
const setMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
setMeta.run('built_at', new Date().toISOString());
setMeta.run('total_voters', String(totalVoters));
setMeta.run('total_active', String(totalActive));
setMeta.run('part_count', String(parts.length));
setMeta.run('schema_version', '1');

// --- Optimize FTS ---
db.exec(`INSERT INTO voters_fts(voters_fts) VALUES('optimize');`);
db.exec('VACUUM;');

db.close();

console.log(`Database built: ${DB_PATH}`);
console.log(`  Parts: ${parts.length}`);
console.log(`  Total voters: ${totalVoters}`);
console.log(`  Active: ${totalActive}`);
