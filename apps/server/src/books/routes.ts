// 书房接口：书目、目录、章节正文、术语查原文、全文搜索、原书 PDF；管理员导入与删除
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../config';
import { HttpError, STREAMED, type Router } from '../util';
import { enqueueImport, library, listJobs, pdfPath } from './store';

export function registerBookRoutes(router: Router) {
  // 原书 PDF 是否在服务器上（books/ 目录不随代码包分发 PDF 时，阅读页就不显示「原书页」）
  router.get('/api/books', 'none', async () => (await library.list()).map((b) => ({ ...b, hasPdf: b.status === 'full' && !!pdfPath(b.id) })));
  router.post('/api/books/refs', 'none', ({ body }) => library.refs((Array.isArray(body.items) ? body.items : []).map((x: unknown) => String(x || '')), body.kind ? String(body.kind) : undefined, Math.min(3, Number(body.per) || 2)));
  router.get('/api/books/lookup', 'none', ({ url }) => {
    const sp = url.searchParams;
    return library.lookup({ terms: (sp.get('terms') || '').split(',').map((s) => s.trim()).filter(Boolean), text: (sp.get('text') || '').slice(0, 2000), kind: sp.get('kind') || undefined, limit: Math.min(20, Number(sp.get('limit')) || 8) });
  });
  router.get('/api/books/search', 'none', ({ url }) => {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 40);
    if (!q) throw new HttpError(400, '请输入要搜索的字词');
    return library.search(q, { bookId: url.searchParams.get('book') || undefined, limit: 60 });
  });
  router.get('/api/books/:id', 'none', async ({ params }) => { const m = await library.meta(params.id); return { ...m, meta: { ...m.meta, hasPdf: !!pdfPath(params.id) } }; });
  router.get('/api/books/:id/chapters/:n', 'none', async ({ params }) => { const c = await library.chapter(params.id, Number(params.n)); return { ...c, meta: { ...c.meta, hasPdf: !!pdfPath(params.id) } }; });
  // 支持分段读取：浏览器的 PDF 阅读器只下载要看的那几页，不必先下完整本（扫描本动辄上百 MB）
  router.get('/api/books/:id/pdf', 'none', ({ params, req, res }) => {
    const f = pdfPath(params.id);
    if (!f) throw new HttpError(404, '这本书没有原书 PDF');
    const size = fs.statSync(f).size;
    const base = { 'Content-Type': 'application/pdf', 'Cache-Control': 'public, max-age=86400', 'Accept-Ranges': 'bytes' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
      let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      if (start > end || start >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); res.end(); return STREAMED; }
      res.writeHead(206, { ...base, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
      fs.createReadStream(f, { start, end }).pipe(res);
      return STREAMED;
    }
    res.writeHead(200, { ...base, 'Content-Length': size });
    fs.createReadStream(f).pipe(res);
    return STREAMED;
  });

  // 管理员导入：请求体是文件原始内容；书名等放在查询参数里
  router.upload('/api/admin/books/upload', 'admin', async ({ req, url }) => {
    const sp = url.searchParams;
    const title = (sp.get('title') || '').trim();
    const filename = sp.get('filename') || '';
    const ext = path.extname(filename).toLowerCase();
    const kind = ext === '.pdf' ? 'pdf' : ext === '.txt' || ext === '.md' ? 'txt' : ext === '.json' ? 'json' : null;
    if (!kind) throw new HttpError(400, '只支持 PDF、TXT、JSON（书房导出的书）文件');
    if (kind !== 'json' && !title) throw new HttpError(400, '请填写书名');
    const tmp = path.join(os.tmpdir(), `yjbook-${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
    const out = fs.createWriteStream(tmp);
    let size = 0;
    try {
      for await (const c of req) {
        size += (c as Buffer).length;
        if (size > config.maxBookBytes) throw new HttpError(413, `文件不能超过 ${Math.round(config.maxBookBytes / 1048576)}MB`);
        if (!out.write(c)) await new Promise<void>((r) => out.once('drain', () => r()));
      }
      await new Promise<void>((r, j) => out.end((e?: Error) => (e ? j(e) : r())));
    } catch (e) { out.destroy(); fs.rmSync(tmp, { force: true }); throw e; }
    if (!size) { fs.rmSync(tmp, { force: true }); throw new HttpError(400, '文件是空的'); }
    if (kind === 'pdf' && fs.readFileSync(tmp).subarray(0, 5).toString() !== '%PDF-') { fs.rmSync(tmp, { force: true }); throw new HttpError(400, '这不是有效的 PDF 文件'); }
    const ocr = (['auto', 'force', 'off'] as const).find((x) => x === sp.get('ocr')) || 'auto';
    const job = enqueueImport(tmp, kind, {
      title, author: sp.get('author') || '', dynasty: sp.get('dynasty') || '', category: sp.get('category') || '', edition: sp.get('edition') || '',
      modules: (sp.get('modules') || '').split(',').map((s) => s.trim()).filter(Boolean), summary: sp.get('summary') || '',
    }, { ocr, vertical: sp.get('vertical') === '1' });
    return job;
  });
  router.get('/api/admin/books/jobs', 'admin', () => listJobs());
  router.del('/api/admin/books/:id', 'admin', async ({ params }) => { await library.remove(params.id); return { ok: true }; });
}
