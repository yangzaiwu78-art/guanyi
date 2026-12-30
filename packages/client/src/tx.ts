// 正文翻译：繁体在本机转换；英文按批请求服务器（模型翻译 + 服务器缓存）。网页与手机共用。
import { toTraditional } from '@yijing/engine';
type Lang = 'zh-Hans' | 'zh-Hant' | 'en';

type Poster = (path: string, body: unknown) => Promise<any>;
const cache = new Map<string, string>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let poster: Poster | undefined;
/** 站点与个人都没有可用模型时为 true（英文正文暂时保留中文） */
export const txState = { unavailable: false };

export function setTxPoster(p: Poster) { poster = p; }
export function onTx(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
const notify = () => listeners.forEach((f) => f());

function flush() {
  timer = undefined;
  if (!poster || !pending.size) return;
  const batch = [...pending].slice(0, 60);
  batch.forEach((s) => pending.delete(s));
  poster('/api/translate', { lang: 'en', texts: batch }).then((r: { translations: (string | null)[] }) => {
    batch.forEach((s, i) => {
      const v = r.translations?.[i];
      cache.set(s, v || s);
      if (!v) txState.unavailable = true;
    });
    notify();
  }).catch(() => { batch.forEach((s) => cache.set(s, s)); txState.unavailable = true; notify(); });
  if (pending.size) timer = setTimeout(flush, 30);
}
const hasHan = (s: string) => /[一-鿿]/.test(s);

/** 把一段正文转成当前语言 */
export function tx(lang: Lang, s: string | undefined | null): string {
  if (!s) return '';
  if (lang === 'zh-Hans') return s;
  if (lang === 'zh-Hant') return toTraditional(s);
  if (!hasHan(s)) return s;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  if (!pending.has(s)) { pending.add(s); if (!timer) timer = setTimeout(flush, 40); }
  return s;
}

/** 同 tx，但英文只取已有译文，不会触发新的翻译请求（导出 PDF 时用） */
export function txPeek(lang: Lang, s: string): string {
  return lang === 'zh-Hant' ? toTraditional(s) : lang === 'en' ? cache.get(s) ?? s : s;
}
