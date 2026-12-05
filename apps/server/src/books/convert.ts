// PDF / TXT → 书：带文字层的 PDF 直接提取；扫描版逐页 OCR（tesseract 简繁中文，可选竖排）。
// 服务器后台导入与 scripts/import-book.ts 共用。依赖系统命令：pdftotext、pdfinfo、pdftoppm（poppler-utils）、tesseract。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface Progress { stage: string; done: number; total: number }
export interface ConvertOptions {
  /** auto：文字少的页才 OCR；force：每页都 OCR；off：不 OCR */
  ocr?: 'auto' | 'force' | 'off';
  /** 竖排古籍（需要 tesseract 的 chi_tra_vert 语言包） */
  vertical?: boolean;
  concurrency?: number;
  onProgress?: (p: Progress) => void;
  signal?: AbortSignal;
}

function run(cmd: string, args: string[], signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const out: Buffer[] = [], err: Buffer[] = [];
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => err.push(d));
    const onAbort = () => p.kill('SIGKILL');
    signal?.addEventListener('abort', onAbort);
    p.on('error', (e: NodeJS.ErrnoException) => reject(e.code === 'ENOENT' ? new Error(`缺少系统命令 ${cmd}，请安装 poppler-utils 与 tesseract-ocr（见 README）`) : e));
    p.on('close', (code) => {
      signal?.removeEventListener('abort', onAbort);
      if (signal?.aborted) reject(new Error('已取消'));
      else if (code === 0) resolve(Buffer.concat(out).toString('utf8'));
      else reject(new Error(`${cmd} 执行失败：${Buffer.concat(err).toString('utf8').slice(0, 300)}`));
    });
  });
}

let langCache: string[] | null = null;
export async function tesseractLangs(): Promise<string[]> {
  if (langCache) return langCache;
  try { langCache = (await run('tesseract', ['--list-langs'])).split('\n').map((s) => s.trim()).filter((s) => /^[a-z_]+$/.test(s)); } catch { langCache = []; }
  return langCache;
}
async function ocrLang(vertical: boolean) {
  const have = await tesseractLangs();
  const want = vertical ? ['chi_tra_vert', 'chi_sim_vert'] : ['chi_tra', 'chi_sim'];
  const ok = want.filter((l) => have.includes(l));
  if (ok.length) return ok.join('+');
  const flat = ['chi_tra', 'chi_sim'].filter((l) => have.includes(l));
  if (flat.length) return flat.join('+');
  throw new Error('服务器没有安装 tesseract 中文语言包（chi_sim / chi_tra），扫描版 PDF 无法识别');
}

const cjkCount = (s: string) => (s.match(/[㐀-鿿]/g) || []).length;
/** OCR 结果中汉字之间的空格去掉 */
const HALF2FULL: Record<string, string> = { ',': '，', '.': '。', ';': '；', ':': '：', '?': '？', '!': '！' };
const CJK = /[㐀-鿿]/g;
export const cleanOcr = (s: string) => s
  // 汉字旁边的半角标点改成全角
  .replace(/([㐀-鿿])[ \t]*([,.;:?!])/g, (_, a: string, b: string) => a + HALF2FULL[b])
  // 汉字、全角标点之间的空格去掉
  .replace(/([㐀-鿿　-〿＀-￯])[ \t]+(?=[㐀-鿿　-〿＀-￯])/g, '$1')
  .split('\n')
  .map((l) => l.replace(/^[\s|_;:'"`~\-,.】\]]+/, '').replace(/[\s|_;:'"`~\-,.【\[]+$/, ''))
  // 去掉噪点行：版框、污渍、透字识别出的零星符号
  .filter((l) => { const c = (l.match(CJK) || []).length; const n = l.replace(/\s/g, '').length; return n === 0 || (c >= 2 && c / n >= 0.6) || (c >= 6 && c / n >= 0.45); })
  .join('\n')
  // 行首常见误识：諭 → 論（标题）
  .replace(/^諭(?=\S{1,10}$)/gm, '論');

/** 每页尺寸（pt） */
async function pageSizes(file: string, total: number): Promise<{ w: number; h: number }[]> {
  const info = await run('pdfinfo', ['-f', '1', '-l', String(total), file]);
  const out: { w: number; h: number }[] = [];
  for (const m of info.matchAll(/Page\s+(\d+)\s+size:\s+([\d.]+)\s+x\s+([\d.]+)/g)) out[Number(m[1]) - 1] = { w: Number(m[2]), h: Number(m[3]) };
  return out;
}

export async function pdfPageCount(file: string) {
  const info = await run('pdfinfo', [file]);
  const m = /Pages:\s+(\d+)/.exec(info);
  if (!m) throw new Error('无法读取 PDF 页数，文件可能已损坏或加密');
  return Number(m[1]);
}

/** PDF → 逐页文字；返回是否用过 OCR */
export async function pdfToPages(file: string, o: ConvertOptions = {}): Promise<{ pages: string[]; ocrPages: number }> {
  const total = await pdfPageCount(file);
  o.onProgress?.({ stage: '提取文字层', done: 0, total });
  const text = o.ocr === 'force' ? '' : await run('pdftotext', ['-enc', 'UTF-8', file, '-'], o.signal);
  const pages = text ? text.split('\f').slice(0, total) : [];
  while (pages.length < total) pages.push('');
  const need = pages.map((p, i) => (o.ocr === 'force' || (o.ocr !== 'off' && cjkCount(p) < 15) ? i : -1)).filter((i) => i >= 0);
  if (!need.length) return { pages, ocrPages: 0 };
  const lang = await ocrLang(!!o.vertical);
  const sizes = await pageSizes(file, total).catch(() => [] as { w: number; h: number }[]);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yjocr-'));
  let done = 0;
  o.onProgress?.({ stage: 'OCR 识别扫描页', done, total: need.length });
  try {
    const queue = need.slice();
    const worker = async () => {
      for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
        // 竖排古籍：放大渲染（扫描分辨率普遍偏低），对开的两页拆开、先右后左；Sauvola 局部二值化压掉透字与污渍
        const sz = sizes[i];
        const dpi = o.vertical ? 500 : 300;
        const pw = sz ? Math.round((sz.w / 72) * dpi) : 0, ph = sz ? Math.round((sz.h / 72) * dpi) : 0;
        const crops: (number[] | null)[] = o.vertical && sz && sz.w / sz.h > 1.05 ? [[Math.round(pw / 2), 0, pw - Math.round(pw / 2), ph], [0, 0, Math.round(pw / 2), ph]] : [null];
        const texts: string[] = [];
        for (let k = 0; k < crops.length; k++) {
          const prefix = path.join(tmp, `p${i + 1}_${k}`);
          const cr = crops[k];
          await run('pdftoppm', ['-f', String(i + 1), '-l', String(i + 1), '-r', String(dpi), '-gray', '-png', '-singlefile', ...(cr ? ['-x', String(cr[0]), '-y', String(cr[1]), '-W', String(cr[2]), '-H', String(cr[3])] : []), file, prefix], o.signal);
          const png = `${prefix}.png`;
          texts.push(await run('tesseract', [png, 'stdout', '-l', lang, '--psm', o.vertical ? '5' : '6', '-c', 'thresholding_method=2'], o.signal));
          fs.rmSync(png, { force: true });
        }
        pages[i] = cleanOcr(texts.join('\n'));
        o.onProgress?.({ stage: 'OCR 识别扫描页', done: ++done, total: need.length });
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(o.concurrency ?? Math.max(1, os.cpus().length - 1), 4)) }, worker));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { pages, ocrPages: need.length };
}

/** TXT 编码自动识别：UTF-8 / GB18030（含 GBK）/ Big5 */
export function decodeText(buf: Buffer): string {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.subarray(3).toString('utf8');
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf.subarray(2));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { /* 不是 UTF-8 */ }
  const cands = ['gb18030', 'big5'].map((enc) => {
    const s = new TextDecoder(enc).decode(buf);
    const bad = (s.match(/�/g) || []).length;
    // 常用字多、乱码少的为准
    const common = (s.match(/[的之不一人而以其者也於于为為有曰天地五行日月年水火木金土]/g) || []).length;
    return { s, score: common - bad * 5 };
  });
  return cands.sort((a, b) => b.score - a.score)[0].s;
}
