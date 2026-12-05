// 网页端构建：esbuild 打包 React 与共享引擎
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(here, 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(path.join(here, 'public'))) fs.copyFileSync(path.join(here, 'public', f), path.join(out, f));
await build({
  entryPoints: { app: path.join(here, 'src/main.tsx') },
  bundle: true, minify: true, sourcemap: true, format: 'esm', target: ['es2020', 'chrome90', 'safari15', 'firefox90'],
  outdir: out, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  alias: { '@yijing/engine': path.join(here, '../../packages/engine/src/index.ts'), '@yijing/client': path.join(here, '../../packages/client/src/index.ts') },
  logLevel: 'info',
});
