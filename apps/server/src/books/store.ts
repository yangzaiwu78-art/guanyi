// 服务器上的书：随程序发布的 books/ 目录 + 管理员导入的 DATA_DIR/books；导入任务排队执行
import fs from 'node:fs';
import path from 'node:path';
import { CATALOG, Library, bookIdOf, makeBook, splitBook, validateBookFile, type BookChapter, type BookFile, type BookMeta, type BookPack, type BookStore } from '@yijing/core';
import { toSimplified } from '@yijing/engine';
import { config } from '../config';
import { decodeText, pdfToPages, type ConvertOptions, type Progress } from './convert';

const userDir = () => path.join(config.dataDir, 'books');
const dirs = () => [config.booksDir, userDir()];
const readJson = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));

export const diskStore: BookStore = {
  async listPacks() {
    const m = new Map<string, BookPack>();
    for (const d of dirs()) {
      if (!fs.existsSync(d)) continue;
      for (const f of fs.readdirSync(d)) {
        if (!f.endsWith('.pack.json')) continue;
        try { const p = readJson(path.join(d, f)) as BookPack; if (p.format === 'guanyi-book') m.set(p.meta.id, p); } catch (e) { console.error('书目读取失败', f, (e as Error).message); }
      }
    }
    return [...m.values()];
  },
  async loadChapters(id) {
    if (!safeId(id)) throw new Error('书的编号无效');
    for (const d of [userDir(), config.booksDir]) {
      const f = path.join(d, `${id}.text.json`);
      if (fs.existsSync(f)) return readJson(f) as BookChapter[];
    }
    throw new Error('正文文件缺失');
  },
  async save(book) {
    const { pack, chapters } = splitBook(book);
    fs.writeFileSync(path.join(userDir(), `${pack.meta.id}.text.json`), JSON.stringify(chapters));
    fs.writeFileSync(path.join(userDir(), `${pack.meta.id}.pack.json`), JSON.stringify(pack));
  },
  async remove(id) {
    if (!safeId(id)) throw new Error('书的编号无效');
    let found = false;
    for (const ext of ['.pack.json', '.text.json', '.pdf']) {
      const f = path.join(userDir(), id + ext);
      if (fs.existsSync(f)) { fs.rmSync(f); found = true; }
    }
    if (!found) throw new Error(fs.existsSync(path.join(config.booksDir, `${id}.pack.json`)) ? '随程序发布的书请在 books/ 目录中删除' : '没有这本书');
  },
};

export const library = new Library(diskStore, { maxCached: 6 });
const safeId = (id: string) => /^[\w-]{1,64}$/.test(id);
export const pdfPath = (id: string) => {
  if (!safeId(id)) return null; const f = path.join(userDir(), `${id}.pdf`); return fs.existsSync(f) ? f : (fs.existsSync(path.join(config.booksDir, `${id}.pdf`)) ? path.join(config.booksDir, `${id}.pdf`) : null); };

// ---------------- 导入任务 ----------------
export interface ImportMeta { title: string; author?: string; dynasty?: string; category?: string; modules?: string[]; summary?: string; edition?: string }
export interface Job { id: string; title: string; status: 'queued' | 'running' | 'done' | 'error'; progress?: Progress; message?: string; bookId?: string; createdAt: number }
const jobs = new Map<string, Job>();
let chain: Promise<void> = Promise.resolve();

export function listJobs() { return [...jobs.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 30); }

/** 把上传的文件整理成书。file 处理完即删除（PDF 会另存一份原件，供阅读页「查看原书页」） */
export function enqueueImport(file: string, kind: 'pdf' | 'txt' | 'json', meta: ImportMeta, opts: ConvertOptions = {}): Job {
  const job: Job = { id: 'job_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: meta.title, status: 'queued', createdAt: Date.now() };
  jobs.set(job.id, job);
  chain = chain.then(async () => {
    job.status = 'running';
    try {
      const book = await convertFile(file, kind, meta, { ...opts, onProgress: (p) => { job.progress = p; } });
      await library.save(book);
      if (kind === 'pdf') fs.copyFileSync(file, path.join(userDir(), `${book.meta.id}.pdf`));
      job.status = 'done'; job.bookId = book.meta.id;
      job.message = `已导入 ${book.meta.chapters} 章，约 ${Math.round((book.meta.chars || 0) / 1000)} 千字${book.meta.ocr ? '（含 OCR 识别页，可能有错字）' : ''}`;
    } catch (e) {
      job.status = 'error'; job.message = (e as Error).message;
    } finally { fs.rmSync(file, { force: true }); }
  });
  return job;
}

export async function convertFile(file: string, kind: 'pdf' | 'txt' | 'json', meta: ImportMeta, opts: ConvertOptions = {}): Promise<BookFile> {
  if (kind === 'json') {
    const b = validateBookFile(JSON.parse(decodeText(fs.readFileSync(file))));
    return b;
  }
  // 书名与书目一致时，作者、朝代、门类等自动补全
  const cat = CATALOG.find((c) => toSimplified(c.title) === toSimplified(meta.title.trim()));
  const base: Omit<BookMeta, 'status' | 'chapters' | 'chars'> = {
    id: bookIdOf(meta.title), title: meta.title.trim().slice(0, 40), author: (meta.author || cat?.author || '').slice(0, 60), dynasty: (meta.dynasty || cat?.dynasty || '').slice(0, 20),
    category: meta.category || cat?.category || '易学', modules: (meta.modules?.length ? meta.modules : cat?.modules || []).slice(0, 6),
    summary: (meta.summary || cat?.summary || '').slice(0, 300), edition: (meta.edition || '').slice(0, 120),
  };
  if (kind === 'txt') return makeBook(base, { text: decodeText(fs.readFileSync(file)) });
  const { pages, ocrPages } = await pdfToPages(file, opts);
  const b = makeBook({ ...base, hasPdf: true, ...(ocrPages ? { ocr: true } : {}) }, { pages });
  return b;
}
