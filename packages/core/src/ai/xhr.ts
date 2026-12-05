// React Native / 浏览器：用 XMLHttpRequest 增量读取流式响应（RN 的 fetch 不支持读取流）
import type { HttpTransport } from './providers';

export const xhrTransport: HttpTransport = (url, init) => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  xhr.open(init.method, url);
  for (const [k, v] of Object.entries(init.headers)) xhr.setRequestHeader(k, v);
  let seen = 0, finished = false, failed: Error | null = null;
  let wake: (() => void) | null = null;
  const notify = () => { const w = wake; wake = null; w?.(); };
  let settled = false;
  const settle = () => {
    if (settled) return;
    settled = true;
    const status = xhr.status;
    resolve({
      ok: status >= 200 && status < 300, status,
      text: () => new Promise((res) => { if (finished) res(xhr.responseText); else xhr.addEventListener('loadend', () => res(xhr.responseText)); }),
      async *chunks() {
        for (;;) {
          const all = xhr.responseText || '';
          if (all.length > seen) { const c = all.slice(seen); seen = all.length; yield c; continue; }
          if (failed) throw failed;
          if (finished) return;
          await new Promise<void>((r) => { wake = r; });
        }
      },
    });
  };
  xhr.onreadystatechange = () => { if (xhr.readyState >= 2) settle(); };
  xhr.onprogress = notify;
  xhr.onload = () => { finished = true; settle(); notify(); };
  xhr.onerror = () => { failed = new Error('网络连接失败，请检查网络'); finished = true; if (!settled) reject(failed); notify(); };
  xhr.ontimeout = xhr.onerror;
  if (init.signal) init.signal.addEventListener('abort', () => { xhr.abort(); failed = new Error('已取消'); finished = true; notify(); });
  xhr.send(init.body ?? null);
});
