import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { toTraditional } from '@yijing/engine';
import { config } from './config';
import { q } from './db';
import { HttpError, STREAMED, hashPassword, newId, now, readBody, sendJson, type Ctx } from './util';
import { purgeExpiredAssets, router, userFromToken } from './routes';
import { seedKnowledge } from './ai/safety';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
};

/** 繁体输出：用户自己输入的内容（称呼、问题、对话正文等）不做转换 */
const KEEP_KEYS = new Set(['question', 'content', 'email', 'displayName', 'notes', 'token', 'dataUrl', 'logoLight', 'logoDark', 'splash', 'id']);
function toHant(v: any, parent?: any, key?: string): any {
  if (typeof v === 'string') {
    if (key && KEEP_KEYS.has(key)) return v;
    if (parent && 'birth' in parent && (key === 'name' || key === 'relation')) return v;
    return toTraditional(v);
  }
  if (Array.isArray(v)) return v.map((x) => toHant(x, parent, key));
  if (v && typeof v === 'object') {
    const o: any = {};
    for (const [k, x] of Object.entries(v)) o[k] = toHant(x, v, k);
    return o;
  }
  return v;
}

export function bootstrap() {
  if (!q.get("SELECT 1 FROM providers WHERE id = 'prov_mock'")) {
    q.run('INSERT INTO providers(id, name, kind, base_url, enabled, models_json, cn_allowed, created_at) VALUES(?,?,?,?,?,?,?,?)',
      'prov_mock', '离线模板（无需 Key）', 'mock', '', 1, JSON.stringify([{ id: 'template-v1', label: '离线模板解读', vision: true, enabled: true }]), 1, now());
  }
  seedKnowledge();
  if (config.adminEmail && config.adminPassword) {
    const u = q.get('SELECT * FROM users WHERE email = ?', config.adminEmail.toLowerCase());
    if (!u) q.run('INSERT INTO users(id, email, password_hash, display_name, role, is_guest, lang, created_at) VALUES(?,?,?,?,?,?,?,?)', newId('u_'), config.adminEmail.toLowerCase(), hashPassword(config.adminPassword), '管理员', 'admin', 0, 'zh-Hans', now());
    else if (u.role !== 'admin') q.run("UPDATE users SET role = 'admin' WHERE id = ?", u.id);
  }
}

function serveStatic(pathname: string, req: http.IncomingMessage, res: http.ServerResponse) {
  if (!fs.existsSync(config.webDist)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('API 已启动。网页端尚未构建：请运行 npm run build:web');
    return;
  }
  let file = path.normalize(path.join(config.webDist, decodeURIComponent(pathname)));
  if (!file.startsWith(config.webDist)) { res.writeHead(403); res.end(); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(config.webDist, 'index.html');
  const ext = path.extname(file);
  // 带哈希的分包文件内容不会变，可长期缓存；入口文件短缓存，保证发布后能及时更新
  const immutable = /[\\/]chunks[\\/]/.test(file);
  const headers: Record<string, string> = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=3600', Vary: 'Accept-Encoding' };
  const gz = file + '.gz';
  if (/\bgzip\b/.test(String(req.headers['accept-encoding'] || '')) && fs.existsSync(gz)) { headers['Content-Encoding'] = 'gzip'; file = gz; }
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}

export function createApp() {
  bootstrap();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const origin = req.headers.origin;
    if (origin && (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Lang');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (!url.pathname.startsWith('/api/')) { serveStatic(url.pathname, req, res); return; }
    const m = router.match(req.method || 'GET', url.pathname);
    if (!m) { sendJson(res, 404, { error: '接口不存在' }); return; }
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || undefined;
    try {
      const user = userFromToken(token);
      if ((m.route.auth === 'user' || m.route.auth === 'admin') && !user) throw new HttpError(401, '请先登录', 'unauthorized');
      if (m.route.auth === 'admin' && user?.role !== 'admin') throw new HttpError(403, '需要管理员权限', 'forbidden');
      const langH = String(req.headers['x-lang'] || url.searchParams.get('lang') || user?.lang || 'zh-Hans');
      const lang = ['zh-Hans', 'zh-Hant', 'en'].includes(langH) ? langH : 'zh-Hans';
      const body = !m.route.raw && ['POST', 'PUT', 'DELETE'].includes(req.method || '') ? await readBody(req) : {};
      const ctx: Ctx = { req, res, url, params: m.params, body, user, ip, lang };
      const out = await m.route.handler(ctx);
      if (out === STREAMED) return;
      sendJson(res, 200, lang === 'zh-Hant' ? toHant(out) : out);
    } catch (e) {
      const he = e instanceof HttpError ? e : undefined;
      if (!he && !/[\u4e00-\u9fff]/.test((e as Error).message || '')) console.error(e);
      const msg = he ? he.message : (e as Error).message?.match(/[一-鿿]/) ? (e as Error).message : '服务器内部错误';
      if (!res.headersSent) sendJson(res, he?.status || ((e as Error).message?.match(/[一-鿿]/) ? 400 : 500), { error: msg, code: he?.code });
      else res.end();
    }
  });
  const timer = setInterval(() => { try { purgeExpiredAssets(); } catch (e) { console.error(e); } }, 3600_000);
  server.on('close', () => clearInterval(timer));
  return server;
}
