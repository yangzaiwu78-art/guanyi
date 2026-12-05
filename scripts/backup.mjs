// 数据备份：数据库一致性快照（VACUUM INTO）+ 上传目录 + 加密密钥，按日期存放，自动清理旧备份
// 用法：DATA_DIR=./data BACKUP_DIR=./backups BACKUP_KEEP=14 node scripts/backup.mjs
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = process.env.DATA_DIR || './data';
const outRoot = process.env.BACKUP_DIR || './backups';
const keep = Number(process.env.BACKUP_KEEP || 14);
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const out = path.join(outRoot, stamp);
fs.mkdirSync(out, { recursive: true });
const dbFile = path.join(dataDir, 'yijing.db');
if (fs.existsSync(dbFile)) {
  const db = new DatabaseSync(dbFile);
  db.exec(`VACUUM INTO '${path.join(out, 'yijing.db').replace(/'/g, "''")}'`);
  db.close();
}
for (const f of ['.app_secret']) if (fs.existsSync(path.join(dataDir, f))) fs.copyFileSync(path.join(dataDir, f), path.join(out, f));
const up = path.join(dataDir, 'uploads');
if (fs.existsSync(up)) fs.cpSync(up, path.join(out, 'uploads'), { recursive: true });
const all = fs.readdirSync(outRoot).filter((d) => /^\d{4}-/.test(d)).sort();
for (const d of all.slice(0, Math.max(0, all.length - keep))) fs.rmSync(path.join(outRoot, d), { recursive: true, force: true });
console.log(`备份完成：${out}（保留最近 ${keep} 份）`);
