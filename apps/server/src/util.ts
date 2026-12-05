import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { config } from './config';

export const now = () => Date.now();
export const newId = (prefix = '') => prefix + crypto.randomBytes(9).toString('base64url');

// ---------- 密码与令牌 ----------
export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 32);
  return `scrypt$${salt.toString('hex')}$${h.toString('hex')}`;
}
export function verifyPassword(pw: string, stored: string) {
  const [, saltHex, hashHex] = stored.split('$');
  if (!saltHex || !hashHex) return false;
  const h = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), 32);
  return crypto.timingSafeEqual(h, Buffer.from(hashHex, 'hex'));
}
export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = () => crypto.randomBytes(32).toString('base64url');

// ---------- 对称加密（模型 Key、出生信息） ----------
const key = crypto.createHash('sha256').update(config.appSecret).digest();
export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `v1.${iv.toString('base64url')}.${c.getAuthTag().toString('base64url')}.${enc.toString('base64url')}`;
}
export function decrypt(token: string): string {
  const [v, iv, tag, data] = token.split('.');
  if (v !== 'v1') throw new Error('bad cipher');
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
}
export const maskKey = (k: string) => (k.length <= 4 ? '****' : '****' + k.slice(-4));

// ---------- HTTP ----------
import { AppError as HttpError } from '@yijing/core';
export { HttpError };
export const STREAMED = Symbol('streamed');

export interface User { id: string; email: string | null; role: string; is_guest: number; display_name: string | null; lang: string }
export interface Ctx {
  req: IncomingMessage; res: ServerResponse; url: URL; params: Record<string, string>;
  body: any; user?: User; ip: string; lang: string;
}
export type Handler = (ctx: Ctx) => Promise<unknown> | unknown;
export type AuthLevel = 'none' | 'optional' | 'user' | 'admin';
interface Route { method: string; re: RegExp; keys: string[]; handler: Handler; auth: AuthLevel; raw?: boolean }

export class Router {
  routes: Route[] = [];
  add(method: string, pattern: string, auth: AuthLevel, handler: Handler, raw = false) {
    const keys: string[] = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    this.routes.push({ method, re, keys, handler, auth, raw });
  }
  /** 请求体不按 JSON 解析（大文件上传，处理函数自己读 ctx.req） */
  upload(p: string, a: AuthLevel, h: Handler) { this.add('POST', p, a, h, true); }
  get(p: string, a: AuthLevel, h: Handler) { this.add('GET', p, a, h); }
  post(p: string, a: AuthLevel, h: Handler) { this.add('POST', p, a, h); }
  put(p: string, a: AuthLevel, h: Handler) { this.add('PUT', p, a, h); }
  del(p: string, a: AuthLevel, h: Handler) { this.add('DELETE', p, a, h); }
  match(method: string, pathname: string) {
    for (const r of this.routes) {
      if (r.method !== method) continue;
      const m = r.re.exec(pathname);
      if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
    }
    return undefined;
  }
}

export async function readBody(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > config.maxBodyBytes) throw new HttpError(413, '请求内容过大');
    chunks.push(c as Buffer);
  }
  if (!size) return {};
  const text = Buffer.concat(chunks).toString('utf8');
  try { return JSON.parse(text); } catch { throw new HttpError(400, '请求格式错误（需要 JSON）'); }
}

export function sendJson(res: ServerResponse, status: number, data: unknown) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

export function sseStart(res: ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  return (event: Record<string, unknown>) => res.write(`data: ${JSON.stringify(event)}\n\n`);
}

/** 简单的参数校验 */
export function need<T>(v: T | undefined | null, msg: string): T {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) throw new HttpError(400, msg);
  return v;
}
export function num(v: unknown, msg: string, min?: number, max?: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || (min !== undefined && n < min) || (max !== undefined && n > max)) throw new HttpError(400, msg);
  return n;
}
