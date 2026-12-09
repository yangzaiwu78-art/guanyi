// 把 PDF / TXT 整理成书，放进 books/（随程序发布：服务器直接可读，手机打包时一并带上）
// 用法：
//   npx tsx scripts/import-book.ts 地理五诀.pdf --title 地理五诀 [--author 赵九峰] [--dynasty 清] [--modules 风水]
//        [--ocr auto|force|off] [--vertical] [--keep-pdf] [--edition "某某刻本"]
//   npx tsx scripts/import-book.ts --sync-mobile        只重新生成手机端内置书单
// 扫描版 PDF 需要安装 poppler-utils 与 tesseract-ocr（含 chi_sim、chi_tra，竖排另需 chi_tra_vert）。
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { CATALOG, bookIdOf, makeBook, splitBook, validateBookFile } from '@yijing/core';
import { toSimplified } from '@yijing/engine';
import { decodeText, pdfToPages } from '../apps/server/src/books/convert';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const booksDir = process.env.BOOKS_DIR || path.join(root, 'books');
const args = process.argv.slice(2);
const opt = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const flag = (k: string) => args.includes(`--${k}`);

/** 手机端：把 books/ 里的书复制为 App 资源（.yjb），并生成内置书单 */
export function syncMobile() {
  const assets = path.join(root, 'apps/mobile/assets/books');
  fs.rmSync(assets, { recursive: true, force: true });
  fs.mkdirSync(assets, { recursive: true });
  const ids = fs.existsSync(booksDir) ? fs.readdirSync(booksDir).filter((f) => f.endsWith('.pack.json')).map((f) => f.replace('.pack.json', '')) : [];
  const lines: string[] = [];
  for (const id of ids) {
    if (!fs.existsSync(path.join(booksDir, `${id}.text.json`))) continue;
    fs.copyFileSync(path.join(booksDir, `${id}.pack.json`), path.join(assets, `${id}.pack.yjb`));
    fs.copyFileSync(path.join(booksDir, `${id}.text.json`), path.join(assets, `${id}.text.yjb`));
    lines.push(`  { id: '${id}', pack: require('../assets/books/${id}.pack.yjb'), text: require('../assets/books/${id}.text.yjb') },`);
  }
  fs.writeFileSync(path.join(root, 'apps/mobile/src/books.generated.ts'),
    `// 由 scripts/import-book.ts 生成，请勿手改：App 内置的典籍（资源文件，用到时才读取）\n/* eslint-disable */\nexport const BUNDLED_BOOKS: { id: string; pack: number; text: number }[] = [\n${lines.join('\n')}\n];\n`);
  console.log(`手机端内置书单已更新：${lines.length} 本`);
}

/** 去掉维基文库页面上的模板提示、作者行和条目链接 */
function cleanWiki(text: string) {
  return text.split('\n').filter((l, i) => {
    const t = l.trim();
    if (/本作品排版不佳|请协助改善|請協助改善|此文檔未完成|此文档未完成|本作品收錄於|本作品收录于|^全覽\d*$/.test(t)) return false;
    if (i < 3 && /^\S{1,12}　作者：/.test(t)) return false;
    return true;
  }).map((l) => l.replace(/(参阅)?(维基百科|維基百科)(條目|条目|中的)?：\S{0,12}/g, '')).join('\n');
}

async function main() {
  if (flag('sync-mobile')) { syncMobile(); return; }
  const file = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !['--vertical', '--keep-pdf'].includes(args[i - 1])));
  if (!file || !fs.existsSync(file)) { console.error('用法：npx tsx scripts/import-book.ts <文件.pdf|txt|json> --title 书名'); process.exit(1); }
  const ext = path.extname(file).toLowerCase();
  let book;
  if (ext === '.json') book = validateBookFile(JSON.parse(fs.readFileSync(file, 'utf8')));
  else {
    const title = opt('title') || path.basename(file, ext);
    const cat = CATALOG.find((c) => toSimplified(c.title) === toSimplified(title));
    const meta = {
      id: bookIdOf(title), title, author: opt('author') || cat?.author || '', dynasty: opt('dynasty') || cat?.dynasty || '', category: opt('category') || cat?.category || '易学',
      modules: opt('modules') ? opt('modules')!.split(',') : cat?.modules || [], summary: opt('summary') || cat?.summary || '', edition: opt('edition') || '',
    };
    if (ext === '.pdf') {
      let last = '';
      // OCR 很慢：逐页结果缓存在 PDF 旁边，调整分章规则后可以直接重新整理
      const cache = `${file}.pages.json`;
      const cached = !flag('no-cache') && fs.existsSync(cache) ? JSON.parse(fs.readFileSync(cache, 'utf8')) : null;
      const { pages, ocrPages } = cached || await pdfToPages(file, {
        ocr: (opt('ocr') as any) || 'auto', vertical: flag('vertical'), concurrency: opt('jobs') ? Number(opt('jobs')) : undefined,
        onProgress: (p) => { const s = `${p.stage} ${p.done}/${p.total}`; if (s !== last) { process.stdout.write(`\r${s}   `); last = s; } },
      });
      process.stdout.write('\n');
      if (!cached) fs.writeFileSync(cache, JSON.stringify({ pages, ocrPages }));
      book = makeBook({ ...meta, ...(ocrPages ? { ocr: true } : {}), hasPdf: flag('keep-pdf') }, { pages });
      if (ocrPages) console.log(`其中 ${ocrPages} 页为 OCR 识别，请抽查错字`);
      if (flag('keep-pdf')) fs.copyFileSync(file, path.join(booksDir, `${book.meta.id}.pdf`));
    } else {
      let text = decodeText(fs.readFileSync(file));
      if (flag('clean-wiki')) text = cleanWiki(text);
      book = makeBook(meta, { text });
    }
  }
  fs.mkdirSync(booksDir, { recursive: true });
  const { pack, chapters } = splitBook(book);
  fs.writeFileSync(path.join(booksDir, `${pack.meta.id}.text.json`), JSON.stringify(chapters));
  fs.writeFileSync(path.join(booksDir, `${pack.meta.id}.pack.json`), JSON.stringify(pack));
  console.log(`《${pack.meta.title}》已导入：${pack.meta.chapters} 章，${pack.meta.chars} 字，术语索引 ${Object.keys(pack.index).length} 条 → books/${pack.meta.id}.*`);
  console.log('目录预览：' + pack.toc.slice(0, 12).map((t) => t.title).join(' / '));
  syncMobile();
}
main().catch((e) => { console.error(e.message || e); process.exit(1); });
