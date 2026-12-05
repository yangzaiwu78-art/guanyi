// 把 PDF 提取的逐页文字或 TXT 全文整理成书：去页眉页脚、合并断行、识别卷章标题、分段，并建立术语索引
import { toSimplified } from '@yijing/engine';
import { BOOK_TERMS } from './terms';
import type { BookChapter, BookFile, BookMeta, BookPara, IndexRef } from './types';

const CN_NUM = '一二三四五六七八九十百千零〇两廿卅';
const END_PUNCT = /[。！？；」』”）\)!?…]$/;
const RE_VOLUME = new RegExp(`^(卷|巻)\\s*[${CN_NUM}\\d]+[上中下]?$|^(卷|巻)[之第]?[${CN_NUM}\\d]+|^第[${CN_NUM}\\d]+卷`);
const RE_HEAD = new RegExp(
  `^(第[${CN_NUM}\\d]+[章节節篇回部集]|[論论説说辨訣诀賦赋歌]\\S{1,14}$|\\S{1,14}([篇論论賦赋歌訣诀經经說说法章節节圖图例格局]|總論|总论|提綱|提纲)$)`,
);

export interface ParseInput {
  /** PDF 逐页文字（下标即页码-1）；或只给 text */
  pages?: string[];
  text?: string;
}

interface Line { s: string; pg?: number; indent: boolean }

/** 页眉页脚：在很多页的开头或结尾重复出现的短行、纯页码 */
function stripRunningHeads(pages: string[][]): string[][] {
  if (pages.length < 6) return pages;
  const count = new Map<string, number>();
  const norm = (l: string) => l.replace(/[\d\s第页頁\-—·.]/g, '');
  for (const p of pages) {
    const edge = new Set([...p.slice(0, 2), ...p.slice(-2)].map(norm).filter((x) => x && x.length <= 20));
    for (const e of edge) count.set(e, (count.get(e) || 0) + 1);
  }
  const heads = new Set([...count].filter(([, n]) => n >= Math.max(3, pages.length * 0.3)).map(([k]) => k));
  return pages.map((p) => p.filter((l, i) => {
    const t = l.trim();
    if (/^[\-—\s]*[\d一二三四五六七八九十百〇]+[\-—\s]*$/.test(t) || /^第?\s*\d+\s*[页頁]$/.test(t)) return false;
    if ((i < 2 || i >= p.length - 2) && heads.has(norm(t))) return false;
    return true;
  }));
}

function isHeading(s: string, typical: number) {
  const t = s.trim();
  if (!t || t.length > 22 || /[，,。：:；]/.test(t.slice(0, -1)) || /[。，]$/.test(t)) return false;
  if (RE_VOLUME.test(t)) return true;
  return RE_HEAD.test(t) && t.length < Math.max(12, typical * 0.7);
}

/** 文字 → 章节 */
export function parseBookText(input: ParseInput): BookChapter[] {
  let pages: string[][];
  if (input.pages) pages = input.pages.map((p) => p.replace(/\r/g, '').split('\n'));
  else pages = [(input.text || '').replace(/\r/g, '').split('\n')];
  const usePages = !!input.pages;
  pages = stripRunningHeads(pages);
  const lines: Line[] = [];
  pages.forEach((p, i) => {
    for (const raw of p) {
      const s = raw.replace(/\t/g, '  ').replace(/\s+$/, '');
      lines.push({ s: s.trim(), pg: usePages ? i + 1 : undefined, indent: /^(　|\s{2,})/.test(s) });
    }
    lines.push({ s: '', pg: usePages ? i + 1 : undefined, indent: false, ...(usePages ? { pageBreak: true } : {}) } as Line);
  });
  const lens = lines.map((l) => l.s.length).filter((n) => n > 8).sort((a, b) => a - b);
  const typical = lens.length ? lens[Math.floor(lens.length * 0.6)] : 30;

  const chapters: BookChapter[] = [];
  let volume: string | undefined;
  let cur: BookChapter = { n: 1, title: '卷首', paras: [] };
  let buf = '', bufPg: number | undefined;
  const flush = () => {
    const t = buf.replace(/\s+/g, ' ').trim();
    if (t) for (const piece of splitLong(t)) cur.paras.push({ t: piece, ...(bufPg ? { pg: bufPg } : {}) });
    buf = ''; bufPg = undefined;
  };
  const newChapter = (title: string) => {
    flush();
    if (cur.paras.length || chapters.length === 0 && cur.title !== '卷首') chapters.push(cur);
    cur = { n: chapters.length + 1, title, volume, paras: [] };
  };
  let prevLen = 0, prevEnd = true;
  for (const l of lines) {
    const md = /^(#{1,3})\s*(.+)$/.exec(l.s);
    if (md) {
      const t = md[2].trim();
      if (RE_VOLUME.test(t)) volume = t;
      newChapter(t); prevEnd = true; continue;
    }
    // 【標題】正文……（OCR 常把篇名框识别成方括号）
    const br = /^[【\[〔]([^】\]〕]{1,16})[】\]〕]\s*(.*)$/.exec(l.s);
    if (br && /[\u4e00-\u9fff]{2}/.test(br[1])) {
      newChapter(br[1].replace(/\s+/g, ''));
      prevEnd = true; prevLen = 0;
      if (br[2] && br[2].replace(/[;；\s|]/g, '')) { bufPg = l.pg; buf = br[2].replace(/^[;；\s|]+/, ''); prevLen = buf.length; prevEnd = END_PUNCT.test(buf); }
      continue;
    }
    if (!l.s) {
      // 空行：TXT 里是分段；PDF 换页时只有上一行已结句才分段
      if (!(l as any).pageBreak || prevEnd) flush();
      continue;
    }
    // 标题：上一行已结句；或是「卷X」「論X」「第X章」这类很短的强标题（OCR 常丢句号）
    if (isHeading(l.s, typical) && (prevEnd || !buf || (l.s.length <= 10 && /^(卷|巻|第|論|论)/.test(l.s)))) {
      if (RE_VOLUME.test(l.s)) { volume = l.s; newChapter(l.s); } else newChapter(l.s);
      prevEnd = true; prevLen = 0;
      continue;
    }
    // 新段落：缩进开头，或上一行明显短于版心且已结句
    if (buf && (l.indent || (prevEnd && prevLen < typical * 0.8))) flush();
    if (!buf) bufPg = l.pg;
    // 中文断行直接相连；英文单词之间补空格
    buf += buf && /[A-Za-z0-9]$/.test(buf) && /^[A-Za-z0-9]/.test(l.s) ? ' ' + l.s : l.s;
    prevLen = l.s.length; prevEnd = END_PUNCT.test(l.s);
  }
  flush();
  if (cur.paras.length) chapters.push(cur);
  // 没识别出标题：按页数或长度切成若干部分，方便阅读
  if (chapters.length <= 1 && (chapters[0]?.paras.length || 0) > 80) {
    const all = chapters[0].paras;
    const out: BookChapter[] = [];
    for (let i = 0; i < all.length; i += 60) {
      const part = all.slice(i, i + 60);
      const a = part[0].pg, b = part[part.length - 1].pg;
      out.push({ n: out.length + 1, title: a ? `第${out.length + 1}部分（第${a}–${b}页）` : `第${out.length + 1}部分`, paras: part });
    }
    return out;
  }
  return chapters.map((c, i) => ({ ...c, n: i + 1 }));
}

/** 过长的段落在句末切开（OCR 识别出的整页文字常常没有分段） */
function splitLong(t: string, max = 420): string[] {
  if (t.length <= max) return [t];
  const out: string[] = [];
  let rest = t;
  while (rest.length > max) {
    let cut = -1;
    for (let i = Math.floor(max * 0.6); i < Math.min(rest.length, max + 120); i++) if ('。！？；'.includes(rest[i])) { cut = i + 1; break; }
    if (cut < 0) cut = max;
    out.push(rest.slice(0, cut)); rest = rest.slice(cut);
  }
  if (rest.trim()) out.push(rest);
  return out;
}

/** 建立术语索引：每个术语保留最相关的若干段 */
export function buildIndex(chapters: BookChapter[], perTerm = 12): Record<string, IndexRef[]> {
  const index: Record<string, IndexRef[]> = {};
  for (const c of chapters) {
    const titleS = toSimplified(c.title);
    c.paras.forEach((p: BookPara, pi) => {
      const s = toSimplified(p.t);
      for (const term of BOOK_TERMS) {
        const at = s.indexOf(term);
        const inTitle = titleS.includes(term);
        if (at < 0 && !(inTitle && pi === 0)) continue;
        let n = 0;
        for (let i = at; i >= 0 && n < 4; i = s.indexOf(term, i + term.length)) n++;
        const w = (inTitle ? 8 - Math.min(pi, 6) : 0) + (at >= 0 && at < 6 ? 3 : 0) + n + (p.t.length < 240 ? 1 : 0);
        const from = Math.max(0, (at < 0 ? 0 : at) - 20);
        (index[term] ||= []).push({ c: c.n, p: pi, s: (from > 0 ? '…' : '') + p.t.slice(from, from + 80), w });
      }
    });
  }
  for (const k of Object.keys(index)) index[k] = index[k].sort((a, b) => b.w - a.w || a.c - b.c || a.p - b.p).slice(0, perTerm);
  return index;
}

/** 生成完整的书 */
export function makeBook(meta: Omit<BookMeta, 'status' | 'chapters' | 'chars'>, input: ParseInput): BookFile {
  const chapters = parseBookText(input).filter((c) => c.paras.length);
  if (!chapters.length) throw new Error('没有识别出正文文字');
  const chars = chapters.reduce((n, c) => n + c.paras.reduce((m, p) => m + p.t.length, 0), 0);
  return {
    format: 'guanyi-book', version: 1,
    meta: { ...meta, status: 'full', chapters: chapters.length, chars, importedAt: Date.now() },
    toc: chapters.map((c) => ({ n: c.n, title: c.title, volume: c.volume })),
    index: buildIndex(chapters), chapters,
  };
}

/** 书名转成 id（只用字母数字，中文书名用编码） */
export function bookIdOf(title: string) {
  const s = toSimplified(title).trim();
  let h = 0;
  for (const ch of s) h = (h * 131 + ch.codePointAt(0)!) >>> 0;
  return 'bk_' + h.toString(36);
}
