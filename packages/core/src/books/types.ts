// 典籍书房的数据格式（服务器与手机共用）
export type BookCategory = '易学' | '命理' | '卜筮' | '风水' | '相学' | '择日';
/** 书目信息 */
export interface BookMeta {
  id: string; title: string; author: string; dynasty: string; category: BookCategory | string;
  /** 适用模块：八字、紫微、六爻、梅花、奇门、六壬、风水、相学、择日、易学 */
  modules: string[];
  summary: string;
  /** full=已有全文；catalog=只有书目，等待导入 */
  status: 'full' | 'catalog';
  builtin?: boolean;
  /** 底本 / 来源说明 */
  edition?: string;
  /** 由扫描件 OCR 识别而来（可能有错字） */
  ocr?: boolean;
  /** 原书为 PDF 时可查看原页 */
  hasPdf?: boolean;
  chapters?: number; chars?: number; importedAt?: number;
}
export interface BookPara { t: string; /** 原书页码（PDF） */ pg?: number }
export interface BookChapter { n: number; title: string; volume?: string; note?: string; paras: BookPara[] }
export interface TocItem { n: number; title: string; volume?: string }
/** 术语索引的一条：c=章，p=段，s=摘录，w=权重 */
export interface IndexRef { c: number; p: number; s: string; w: number }
/** 一本书的目录与索引（不含正文，体积小，启动时载入） */
export interface BookPack { format: 'guanyi-book'; version: 1; meta: BookMeta; toc: TocItem[]; index: Record<string, IndexRef[]> }
/** 完整的书（导入、导出用） */
export interface BookFile extends BookPack { chapters: BookChapter[] }
/** 查找结果 */
export interface BookHit { bookId: string; title: string; chapter: number; chapterTitle: string; para: number; snippet: string; term: string; score: number; ocr?: boolean }
