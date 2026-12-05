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
