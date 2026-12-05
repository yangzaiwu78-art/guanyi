import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');

export const config = {
  port: Number(process.env.PORT || 8787),
  host: process.env.HOST || '0.0.0.0',
  dataDir: process.env.DATA_DIR || path.join(root, 'data'),
  webDist: process.env.WEB_DIST || path.join(root, 'apps/web/dist'),
  /** global=海外版（可接海外与国产模型）；cn=大陆版（只展示已备案的国产模型供应商） */
  region: (process.env.REGION || 'global') as 'global' | 'cn',
  appSecret: process.env.APP_SECRET || '',
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  /** 上传图片默认保留天数（手相面相分析完立即删除） */
  imageRetentionDays: Number(process.env.IMAGE_RETENTION_DAYS || 30),
  maxBodyBytes: Number(process.env.MAX_BODY_BYTES || 12 * 1024 * 1024),
  corsOrigins: (process.env.CORS_ORIGINS || '*').split(',').map((s) => s.trim()),
  /** 测试时使用内存数据库 */
  dbFile: process.env.DB_FILE || '',
};

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(path.join(config.dataDir, 'uploads'), { recursive: true });

// 未配置 APP_SECRET 时生成并持久化一个，用于加密模型 Key
if (!config.appSecret) {
  const f = path.join(config.dataDir, '.app_secret');
  if (fs.existsSync(f)) config.appSecret = fs.readFileSync(f, 'utf8').trim();
  else {
    config.appSecret = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(f, config.appSecret, { mode: 0o600 });
  }
}
