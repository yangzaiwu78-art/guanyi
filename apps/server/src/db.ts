// 数据层：Node 内置 SQLite（node:sqlite）。生产环境可按同样的表结构迁移到 PostgreSQL。
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { config } from './config';

const file = config.dbFile || path.join(config.dataDir, 'yijing.db');
export const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT UNIQUE, password_hash TEXT, display_name TEXT,
  role TEXT NOT NULL DEFAULT 'user', is_guest INTEGER NOT NULL DEFAULT 0,
  lang TEXT NOT NULL DEFAULT 'zh-Hans', region TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, relation TEXT, gender TEXT NOT NULL,
  birth_enc TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS records (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, profile_id TEXT, title TEXT, input_json TEXT NOT NULL, result_json TEXT NOT NULL,
  feedback TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_records_user ON records(user_id, kind, created_at);
CREATE TABLE IF NOT EXISTS readings (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  record_id TEXT, task TEXT NOT NULL, cache_key TEXT, provider TEXT, model TEXT, prompt_version INTEGER,
  content TEXT NOT NULL, tokens_in INTEGER, tokens_out INTEGER, rating INTEGER, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_readings_cache ON readings(user_id, cache_key);
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  record_id TEXT, anchor_json TEXT NOT NULL, title TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL, content TEXT NOT NULL, saved_note INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL, mime TEXT NOT NULL, file TEXT NOT NULL, size INTEGER NOT NULL,
  expires_at INTEGER, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, base_url TEXT, api_key_enc TEXT,
  enabled INTEGER NOT NULL DEFAULT 1, models_json TEXT NOT NULL DEFAULT '[]', monthly_token_limit INTEGER,
  cn_allowed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS task_routes (
  task TEXT PRIMARY KEY, chain_json TEXT NOT NULL, temperature REAL NOT NULL DEFAULT 0.7, max_tokens INTEGER NOT NULL DEFAULT 2000
);
CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY, task TEXT NOT NULL, version INTEGER NOT NULL, content TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 0, note TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS usage_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, ip TEXT, task TEXT NOT NULL, provider TEXT, model TEXT,
  tokens_in INTEGER, tokens_out INTEGER, ok INTEGER NOT NULL, error TEXT, latency_ms INTEGER, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_time ON usage_logs(created_at);
CREATE TABLE IF NOT EXISTS knowledge (
  id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, tags TEXT
);
CREATE TABLE IF NOT EXISTS moderation_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, kind TEXT NOT NULL, excerpt TEXT, created_at INTEGER NOT NULL
);
-- 找回密码（邮件链接，一次性、1 小时有效）
CREATE TABLE IF NOT EXISTS password_resets (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
-- 正文翻译缓存（英文）
CREATE TABLE IF NOT EXISTS translations (hash TEXT NOT NULL, lang TEXT NOT NULL, dst TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (hash, lang));
-- 用户自己的模型（前台「我的 → 模型设置」）：只给本人使用
CREATE TABLE IF NOT EXISTS user_models (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, preset TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL,
  base_url TEXT, api_key_enc TEXT, model TEXT, vision_model TEXT, models_json TEXT NOT NULL DEFAULT '[]', enabled INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL
);
-- 预留：会员、订单、点数（第一版暂不商业化）
CREATE TABLE IF NOT EXISTS subscriptions (id TEXT PRIMARY KEY, user_id TEXT, plan TEXT, platform TEXT, status TEXT, expires_at INTEGER, created_at INTEGER);
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, user_id TEXT, platform TEXT, product TEXT, amount INTEGER, currency TEXT, status TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS points_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, delta INTEGER, reason TEXT, created_at INTEGER);
`);

export type Row = Record<string, any>;
export const q = {
  get: (sql: string, ...p: any[]) => db.prepare(sql).get(...p) as Row | undefined,
  all: (sql: string, ...p: any[]) => db.prepare(sql).all(...p) as Row[],
  run: (sql: string, ...p: any[]) => db.prepare(sql).run(...p),
};

export function getSetting<T>(key: string, fallback: T): T {
  const r = q.get('SELECT value_json FROM settings WHERE key = ?', key);
  return r ? (JSON.parse(r.value_json) as T) : fallback;
}
export function setSetting(key: string, value: unknown) {
  q.run('INSERT INTO settings(key, value_json) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json', key, JSON.stringify(value));
}
