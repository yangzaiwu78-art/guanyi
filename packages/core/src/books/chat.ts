// 在原文段落上「问 AI」时给模型的上下文：原文、前后段、出处；从排盘结果跳来时附上那张盘
import { chatBaseContext, type Dal } from '../domain';
import type { Library } from './library';

export async function bookChatContext(lib: Library, dal: Dal | null, anchor: any) {
  const base: Record<string, unknown> = {};
  const m = /^para:(\d+):(\d+)$/.exec(String(anchor?.itemKey || ''));
  if (m) {
    try {
      const { meta, chapter } = await lib.chapter(String(anchor.refId), Number(m[1]));
      const p = Number(m[2]);
      Object.assign(base, {
        book: meta.title, author: meta.author, dynasty: meta.dynasty, edition: meta.edition, ocr: meta.ocr || undefined, chapter: chapter.title,
        passage: chapter.paras[p]?.t, before: chapter.paras[p - 1]?.t.slice(-300), after: chapter.paras[p + 1]?.t.slice(0, 300),
      });
    } catch { /* 书已删除时只用锚点里的原文 */ }
  }
  if (!base.passage && anchor?.value) base.passage = String(anchor.value).slice(0, 1500);
  if (dal && anchor?.fromKind && anchor?.fromRef) {
    const related = chatBaseContext(dal, { kind: anchor.fromKind, refId: anchor.fromRef, year: anchor.year });
    if (related) base.related = related;
  }
  return base;
}

/** 给 AI 解读附上相关古籍原文（只取文字本，不取 OCR 扫描本），让引用有据可查 */
export async function classicsFor(lib: Library, kind: string, context: any, limit = 4) {
  try {
    const ins = context?.insight;
    const texts: string[] = ins ? [...(ins.derivation || []).map((d: any) => `${d.step} ${d.result} ${d.basis || ''}`), ...(ins.good || []).map((g: any) => g.text), ...(ins.bad || []).map((b: any) => b.text)] : [];
    if (context?.analysis?.yongshen?.methods) texts.push(...context.analysis.yongshen.methods.map((m: any) => m.basis));
    if (!texts.length) return [];
    const hits = (await lib.lookup({ text: texts.join('。').slice(0, 2000), kind, limit: limit * 3 })).filter((h) => !h.ocr);
    const out: { book: string; chapter: string; text: string }[] = [];
    for (const h of hits) {
      if (out.length >= limit || out.some((o) => o.book === h.title && o.chapter === h.chapterTitle)) continue;
      try {
        const { chapter } = await lib.chapter(h.bookId, h.chapter);
        out.push({ book: h.title, chapter: h.chapterTitle, text: chapter.paras[h.para]?.t.slice(0, 360) || h.snippet });
      } catch { /* 书已删除 */ }
    }
    return out;
  } catch { return []; }
}
