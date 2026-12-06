// 书房：书目（内置《周易》+ 已导入全文 + 待导入书目）、阅读、术语查找、全文搜索
import { toSimplified } from '@yijing/engine';
import { AppError } from '../errors';
import { CATALOG } from './catalog';
import { KIND_MODULE, findTerms } from './terms';
import { zhouyiPack } from './zhouyi';
import type { BookChapter, BookFile, BookHit, BookMeta, BookPack } from './types';

/** 书的存放处：服务器是磁盘目录，手机是 App 内置文件 + 本机导入 */
export interface BookStore {
  listPacks(): Promise<BookPack[]>;
  loadChapters(id: string): Promise<BookChapter[]>;
  save?(book: BookFile): Promise<void>;
  remove?(id: string): Promise<void>;
}

const NO_BOOKS = new Set(['haoma']);

export class Library {
  private packs: Map<string, BookPack> | null = null;
  private loading: Promise<Map<string, BookPack>> | null = null;
  private texts = new Map<string, BookChapter[]>(); // 最近读过的几本正文
  private zy = zhouyiPack();
  constructor(private store: BookStore, private opts: { maxCached?: number } = {}) {}

  invalidate() { this.packs = null; this.loading = null; this.texts.clear(); }

  private async all(): Promise<Map<string, BookPack>> {
    if (this.packs) return this.packs;
    return (this.loading ??= (async () => {
      const m = new Map<string, BookPack>();
      m.set(this.zy.pack.meta.id, this.zy.pack);
      for (const p of await this.store.listPacks().catch(() => [] as BookPack[])) if (p?.meta?.id) m.set(p.meta.id, p);
      this.packs = m;
      return m;
    })());
  }

  /** 书目：已有全文的在前，其余为待导入 */
  async list(): Promise<BookMeta[]> {
    const m = await this.all();
    const full = [...m.values()].map((p) => p.meta);
    const titles = new Set(full.map((b) => toSimplified(b.title)));
    const rest = CATALOG.filter((c) => !m.has(c.id) && !titles.has(toSimplified(c.title)));
    return [...full, ...rest];
  }

  async meta(id: string): Promise<{ meta: BookMeta; toc: BookPack['toc'] }> {
    const p = (await this.all()).get(id);
    if (p) return { meta: p.meta, toc: p.toc };
    const c = CATALOG.find((x) => x.id === id);
    if (c) return { meta: c, toc: [] };
    throw new AppError(404, '没有这本书');
  }

  private async chapters(id: string): Promise<BookChapter[]> {
    if (id === this.zy.pack.meta.id) return this.zy.chapters;
    const hit = this.texts.get(id);
    if (hit) { this.texts.delete(id); this.texts.set(id, hit); return hit; }
    if (!(await this.all()).has(id)) throw new AppError(404, '这本书还没有导入全文');
    const ch = await this.store.loadChapters(id);
    this.texts.set(id, ch);
    while (this.texts.size > (this.opts.maxCached ?? 4)) this.texts.delete(this.texts.keys().next().value!);
    return ch;
  }

  async chapter(id: string, n: number) {
    const { meta, toc } = await this.meta(id);
    const all = await this.chapters(id);
    const chapter = all.find((c) => c.n === n);
    if (!chapter) throw new AppError(404, '没有这一章');
    const i = toc.findIndex((t) => t.n === n);
    return { meta, chapter, prev: toc[i - 1] || null, next: toc[i + 1] || null };
  }

  /**
   * 推演结果 → 书中原文。terms 可直接给，也可给一段文字自动找术语；
   * kind 用来优先推荐对应门类的书（如六爻优先《增删卜易》）。
   */
  async lookup(q: { terms?: string[]; text?: string; kind?: string; limit?: number; perTerm?: number }): Promise<BookHit[]> {
    if (q.kind && NO_BOOKS.has(q.kind)) return []; // 号码等现代方法没有对应古籍
    const terms = [...new Set([...(q.terms || []).map((t) => (t.includes(':') ? t : toSimplified(t.trim()))), ...(q.text ? findTerms(q.text) : [])])].filter(Boolean).slice(0, 20);
    if (!terms.length) return [];
    const mod = q.kind ? KIND_MODULE[q.kind] : '';
    const m = await this.all();
    const hits: BookHit[] = [];
    for (const p of m.values()) {
      // 同门类的书优先（如八字的「用神」不该排到六爻书的「用神」前面）
      const boost = !mod ? 0 : p.meta.modules.includes(mod) ? 10 : -3;
      for (const term of terms) {
        const refs = p.index[term];
        if (!refs) continue;
        refs.slice(0, q.perTerm ?? 3).forEach((r, i) => hits.push({
          bookId: p.meta.id, title: p.meta.title, chapter: r.c, chapterTitle: p.toc.find((t) => t.n === r.c)?.title || '', para: r.p,
          snippet: r.s, term, score: r.w + boost - i, ...(p.meta.ocr ? { ocr: true } : {}),
        }));
      }
    }
    const seen = new Set<string>();
    return hits.sort((a, b) => b.score - a.score).filter((h) => { const k = `${h.bookId}:${h.chapter}:${h.para}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, q.limit ?? 8);
  }

  /** 一次查多条（吉凶一览、推演过程每一条各取最相关的原文） */
  async refs(items: string[], kind?: string, per = 2): Promise<BookHit[][]> {
    const out: BookHit[][] = [];
    for (const text of items.slice(0, 60)) out.push(text ? await this.lookup({ text: text.slice(0, 600), kind, limit: per, perTerm: 1 }) : []);
    return out;
  }

  /** 全文搜索（简繁通搜） */
  async search(qs: string, opts: { bookId?: string; limit?: number } = {}): Promise<BookHit[]> {
    const q = toSimplified(qs.trim());
    if (q.length < 1) return [];
    const m = await this.all();
    const ids = opts.bookId ? [opts.bookId] : [...m.keys()];
    const hits: BookHit[] = [];
    const limit = opts.limit ?? 50;
    for (const id of ids) {
      const p = m.get(id);
      if (!p) continue;
      const chs = await this.chapters(id);
      for (const c of chs) {
        for (let i = 0; i < c.paras.length; i++) {
          const s = toSimplified(c.paras[i].t);
          const at = s.indexOf(q);
          if (at < 0) continue;
          const from = Math.max(0, at - 24);
          hits.push({ bookId: id, title: p.meta.title, chapter: c.n, chapterTitle: c.title, para: i, snippet: (from ? '…' : '') + c.paras[i].t.slice(from, from + 90), term: qs, score: toSimplified(c.title).includes(q) ? 2 : 1 });
          if (hits.length >= limit) return hits;
        }
      }
    }
    return hits.sort((a, b) => b.score - a.score);
  }

  async save(book: BookFile) {
    if (!this.store.save) throw new AppError(400, '这里不能导入书籍');
    if (book.meta.id === this.zy.pack.meta.id) throw new AppError(400, '内置书籍不能覆盖，请换一个书名');
    await this.store.save(book);
    this.invalidate();
  }
  async remove(id: string) {
    if (!this.store.remove) throw new AppError(400, '这里不能删除书籍');
    if (id === this.zy.pack.meta.id) throw new AppError(400, '内置书籍不能删除');
    await this.store.remove(id);
    this.invalidate();
  }
}

/** 拆成 目录索引包 + 正文（分开保存，启动时只载入小的那份） */
export function splitBook(b: BookFile): { pack: BookPack; chapters: BookChapter[] } {
  const { chapters, ...pack } = b;
  return { pack, chapters };
}
/** 校验导入的书文件 */
export function validateBookFile(x: any): BookFile {
  if (x?.format !== 'guanyi-book' || !x.meta?.id || !x.meta?.title || !Array.isArray(x.chapters) || !x.chapters.length) throw new AppError(400, '不是有效的书籍文件');
  if (!/^[\w-]{1,64}$/.test(String(x.meta.id))) throw new AppError(400, '书籍文件的编号无效');
  if (!x.toc || !x.index) Object.assign(x, { toc: x.chapters.map((c: any) => ({ n: c.n, title: c.title, volume: c.volume })), index: x.index || {} });
  return x as BookFile;
}
