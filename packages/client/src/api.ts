// 三端共用的 API 客户端（网页与 React Native 均可用：流式输出基于 XMLHttpRequest 的增量读取）
export type Lang = 'zh-Hans' | 'zh-Hant' | 'en';
export interface ClientOptions {
  baseUrl: string;
  getToken: () => string | null;
  setToken: (t: string | null) => void;
  getLang: () => Lang;
  onUnauthorized?: () => void;
}
export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
export interface StreamEvent { type: 'start' | 'delta' | 'done' | 'error'; text?: string; message?: string; code?: string; [k: string]: unknown }

export function createClient(o: ClientOptions) {
  let guestPromise: Promise<void> | null = null;
  async function ensureToken() {
    if (o.getToken()) return;
    if (!guestPromise) {
      guestPromise = (async () => {
        const r = await raw('POST', '/api/auth/guest', { lang: o.getLang() }, false);
        o.setToken(r.token);
      })().finally(() => { guestPromise = null; });
    }
    await guestPromise;
  }
  async function raw(method: string, path: string, body?: unknown, auth = true): Promise<any> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Lang': o.getLang() };
    const t = o.getToken();
    if (auth && t) headers.Authorization = `Bearer ${t}`;
    const res = await fetch(o.baseUrl + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let data: any;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
      if (res.status === 401 && auth) { o.setToken(null); o.onUnauthorized?.(); }
      throw new ApiError(res.status, data?.error || `请求失败（${res.status}）`, data?.code);
    }
    return data;
  }
  async function request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    await ensureToken();
    try {
      return await raw(method, path, body);
    } catch (e) {
      // 令牌失效时自动换一个游客身份重试一次
      if (e instanceof ApiError && e.status === 401 && !o.getToken()) { await ensureToken(); return raw(method, path, body); }
      throw e;
    }
  }
  /** 流式请求（SSE），每收到一个事件回调一次 */
  async function stream(path: string, body: unknown, onEvent: (e: StreamEvent) => void, signal?: { abort?: () => void }): Promise<void> {
    await ensureToken();
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', o.baseUrl + path);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('X-Lang', o.getLang());
      const t = o.getToken();
      if (t) xhr.setRequestHeader('Authorization', `Bearer ${t}`);
      let seen = 0;
      let buf = '';
      const pump = () => {
        const chunk = xhr.responseText.slice(seen);
        seen = xhr.responseText.length;
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          for (const line of block.split('\n')) {
            if (line.startsWith('data: ')) { try { onEvent(JSON.parse(line.slice(6))); } catch { /* ignore */ } }
          }
        }
      };
      xhr.onprogress = pump;
      xhr.onload = () => {
        if (xhr.status >= 400) {
          let msg = `请求失败（${xhr.status}）`;
          try { msg = JSON.parse(xhr.responseText).error || msg; } catch { /* ignore */ }
          if (xhr.status === 401) o.setToken(null);
          reject(new ApiError(xhr.status, msg));
          return;
        }
        pump();
        resolve();
      };
      xhr.onerror = () => reject(new ApiError(0, '网络连接失败，请检查网络后重试'));
      if (signal) signal.abort = () => { xhr.abort(); resolve(); };
      xhr.send(JSON.stringify(body));
    });
  }
  return {
    request, stream, ensureToken,
    get: <T = any>(p: string) => request<T>('GET', p),
    post: <T = any>(p: string, b?: unknown) => request<T>('POST', p, b ?? {}),
    put: <T = any>(p: string, b?: unknown) => request<T>('PUT', p, b ?? {}),
    del: <T = any>(p: string) => request<T>('DELETE', p),
    login: async (email: string, password: string) => { const r = await raw('POST', '/api/auth/login', { email, password }, false); o.setToken(r.token); return r.user; },
    register: async (email: string, password: string, displayName?: string) => {
      await ensureToken();
      const r = await raw('POST', '/api/auth/register', { email, password, displayName, lang: o.getLang() });
      o.setToken(r.token); return r.user;
    },
    logout: async () => { try { await raw('POST', '/api/auth/logout', {}); } finally { o.setToken(null); } },
  };
}
export type Client = ReturnType<typeof createClient>;
