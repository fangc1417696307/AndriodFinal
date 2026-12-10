import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR } from './config.js';

fs.mkdirSync(DATA_DIR, { recursive: true });

/** 使用 Node 24 内置的 SQLite，避免原生模块编译。 */
export const db = new DatabaseSync(path.join(DATA_DIR, 'mogu.db'));

db.exec(`
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS admin_user (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user (
  user_id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  real_name TEXT NOT NULL,
  phone TEXT,
  avatar TEXT,
  status INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS category (
  category_id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  remark TEXT
);

CREATE TABLE IF NOT EXISTS mushroom (
  mushroom_id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  alias TEXT,
  category_code TEXT NOT NULL DEFAULT '',
  category_name TEXT NOT NULL DEFAULT '',
  edible_type INTEGER NOT NULL DEFAULT 3,
  growth_season TEXT,
  toxicity_desc TEXT,
  edible_advice TEXT,
  content TEXT,
  morphology TEXT,
  distribution TEXT,
  cover_image TEXT,
  view_count INTEGER NOT NULL DEFAULT 0,
  status INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_mushroom_name ON mushroom(name);
CREATE INDEX IF NOT EXISTS idx_mushroom_category ON mushroom(category_code);
CREATE INDEX IF NOT EXISTS idx_mushroom_edible ON mushroom(edible_type);

CREATE TABLE IF NOT EXISTS mushroom_region (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mushroom_id INTEGER NOT NULL,
  region_code TEXT NOT NULL,
  UNIQUE(mushroom_id, region_code)
);
CREATE INDEX IF NOT EXISTS idx_mushroom_region_code ON mushroom_region(region_code);

CREATE TABLE IF NOT EXISTS region (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  macro TEXT NOT NULL,
  cities_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS identify_record (
  record_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  image_url TEXT,
  mushroom_id INTEGER,
  predicted_name TEXT NOT NULL,
  edible_type INTEGER NOT NULL DEFAULT 3,
  confidence REAL NOT NULL DEFAULT 0,
  top3 TEXT NOT NULL DEFAULT '[]',
  favorite INTEGER NOT NULL DEFAULT 0,
  review_status INTEGER NOT NULL DEFAULT 0,
  review_remark TEXT,
  reviewer_id INTEGER,
  review_time INTEGER,
  identify_time INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'deepseek'
);
CREATE INDEX IF NOT EXISTS idx_record_user_time ON identify_record(user_id, identify_time DESC);
CREATE INDEX IF NOT EXISTS idx_record_review ON identify_record(review_status);
`);
