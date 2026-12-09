// 网页端构建：esbuild 打包 React 与共享引擎
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(path.join(here, 'public'))) fs.copyFileSync(path.join(here, 'public', f), path.join(out, f));
await build({
  entryPoints: { app: path.join(here, 'src/main.tsx') },
  bundle: true, minify: true, sourcemap: true, format: 'esm', splitting: true, chunkNames: 'chunks/[name]-[hash]', target: ['es2020', 'chrome90', 'safari15', 'firefox90'],
  outdir: out, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  alias: { '@yijing/engine': path.join(here, '../../packages/engine/src/index.ts'), '@yijing/client': path.join(here, '../../packages/client/src/index.ts'), '@yijing/core': path.join(here, '../../packages/core/src/index.ts') },
  logLevel: 'info',
});

// 预压缩：服务器对支持 gzip 的浏览器直接发 .gz，减少传输量
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
let raw = 0, gz = 0;
for (const f of walk(out)) {
  if (!/\.(js|css|html|svg|json|webmanifest)$/.test(f)) continue;
  const buf = fs.readFileSync(f);
  const z = zlib.gzipSync(buf, { level: 9 });
  fs.writeFileSync(f + '.gz', z);
  raw += buf.length; gz += z.length;
}
console.log(`gzip：${Math.round(raw / 1024)}KB → ${Math.round(gz / 1024)}KB`);
