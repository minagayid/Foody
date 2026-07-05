import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.FOODY_DATA_DIR || path.join(here, '..', 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, 'foody.db'));
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT,
  sex TEXT NOT NULL,
  age INTEGER NOT NULL,
  height_cm REAL NOT NULL,
  weight_kg REAL NOT NULL,
  activity_level TEXT NOT NULL,
  goal TEXT NOT NULL,
  dietary_restrictions TEXT NOT NULL DEFAULT '[]',
  target_kcal INTEGER NOT NULL,
  target_protein_g INTEGER NOT NULL,
  target_carbs_g INTEGER NOT NULL,
  target_fat_g INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,               -- YYYY-MM-DD (local day of the meal)
  slot TEXT NOT NULL DEFAULT 'meal',-- breakfast | lunch | dinner | snack | meal
  name TEXT NOT NULL,
  items TEXT NOT NULL,              -- JSON array of {name, grams, kcal, protein_g, carbs_g, fat_g}
  kcal REAL NOT NULL,
  protein_g REAL NOT NULL,
  carbs_g REAL NOT NULL,
  fat_g REAL NOT NULL,
  photo TEXT,                       -- filename under uploads/, if logged from a photo
  source TEXT NOT NULL DEFAULT 'photo', -- photo | manual | plan
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_meals_date ON meals(date);

CREATE TABLE IF NOT EXISTS plan_meals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  slot TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  kcal REAL NOT NULL,
  protein_g REAL NOT NULL,
  carbs_g REAL NOT NULL,
  fat_g REAL NOT NULL,
  recipe TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_plan_date ON plan_meals(date);

CREATE TABLE IF NOT EXISTS weights (
  date TEXT PRIMARY KEY,            -- YYYY-MM-DD
  weight_kg REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS target_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  changed_at TEXT NOT NULL DEFAULT (datetime('now')),
  reason TEXT,
  target_kcal INTEGER NOT NULL,
  target_protein_g INTEGER NOT NULL,
  target_carbs_g INTEGER NOT NULL,
  target_fat_g INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
  week_start TEXT PRIMARY KEY,      -- Monday YYYY-MM-DD
  generated_at TEXT NOT NULL DEFAULT (datetime('now')),
  payload TEXT NOT NULL             -- JSON review document
);
`);

export default db;
