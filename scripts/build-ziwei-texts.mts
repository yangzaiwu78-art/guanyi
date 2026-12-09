// 从「紫微斗数开源解读数据集 v4.0」（CC BY 4.0）提炼十三维断语库：packages/core/src/ziwei-texts.data.ts
// 用法：先下载 release v4.0-13d 的 year-1984…1995 与 2001 的 .jsonl.zst（核对 SHA256SUMS.txt），然后
//   npx tsx scripts/build-ziwei-texts.mts <数据目录> build packages/core/src/ziwei-texts.data.ts
//   npx tsx scripts/build-ziwei-texts.mts <数据目录> check   （用 2001 年数据逐段核对）
import fs from 'node:fs';
import { computeZiwei } from '../packages/engine/src/index';
import { textKeys, textAtoms } from '../packages/core/src/ziwei-texts';
import zlib from 'node:zlib'; import readline from 'node:readline';
const KT = ['-','F','S','SG','SB','SH','SBG','SHG','SBH','SBHG'];
const chart = (o: any) => computeZiwei({ calendar: 'solar', year: o.y, month: o.m, day: o.d, hour: o.h * 2, minute: 0, gender: o.g, timezone: 'Asia/Shanghai' } as any, 2026);
const feats = (c: any, t: string) => textKeys(c, t).keys;
const atoms = (c: any, t: string) => textAtoms(c, t);
async function* rows(years: number[], step: number, dir: string, off = 0) { let n = off; for (const y of years) { const r = readline.createInterface({ input: fs.createReadStream(`${dir}/year-${y}.jsonl.zst`).pipe((zlib as any).createZstdDecompress({ params: { [(zlib.constants as any).ZSTD_d_windowLogMax]: 31 } })) }); for await (const l of r) { if (n++ % step) continue; yield JSON.parse(l); } } }
const dir = process.argv[2], mode = process.argv[3], OUT = process.argv[4];
const SHA = ['擎羊','陀罗','火星','铃星','地空','地劫'];
// ---- 文本清理：去掉倪海厦原话、校勘旁注与站点自述 ----
function clean(p: string): string {
  let s = p.replace(/（★校勘[^（）]*(?:（[^（）]*）[^（）]*)*）/g, '').replace(/★校勘.*$/,'').replace(/^>\s*|^#+\s*.*$/g, '').replace(/\*/g, '').replace(/^[·◆◇⭐✦⚠️🟢🔵🟡🔴\s]+/u, '').trim();
  if (/^倪海厦/.test(s)) return '';
  const hasNi = /倪|天纪|第\d+集/.test(s);
  if (hasNi) { // 切句时把「…」视为整体
    const parts: string[] = []; let cur = '', d = 0;
    for (let i = 0; i < s.length; i++) { const c = s[i]; cur += c; if ('「（〔《'.includes(c)) d++; if ('」）〕》'.includes(c)) d = Math.max(0, d - 1); if (d === 0 && '。；'.includes(c)) { while (i + 1 < s.length && '（〔'.includes(s[i + 1]) && /^[（〔](倪|同集|第|《天纪)/.test(s.slice(i + 1))) { const e = s.slice(i + 1).search(/[）〕]/); cur += s.slice(i + 1, i + 2 + e); i += e + 1; } parts.push(cur); cur = ''; } }
    if (cur) parts.push(cur);
    s = parts.filter((x) => !(/「/.test(x) && (/倪|天纪|第\d+集|同集|原话|又说|他说/.test(x) || !/《|书上|古书|口诀/.test(x)))).join('').replace(/[（〔][^（）〔〕]*(?:天纪|第\d+集)[^（）〔〕]*[）〕]/g, '');
    if (/第\d+集|《天纪》/.test(s)) s = '';
  }
  s = s.split(/(?<=。)/).filter((x) => !/本平台|本站|倪师断法引擎/.test(x)).join('').trim();
  if (s.endsWith('；')) s = s.slice(0, -1) + '。';
  return s.length < 6 || /^[^：]{0,30}(条：「[^」]{0,14}诀：」|——|：)$/.test(s) ? '' : s;
}
// ---- 取段：返回 [栏目, 清理后文字] ----
function pick(txt: string, all = false): [string, string][] { const out: [string, string][] = []; let sec = '', own = false, take = false;
  for (const p of txt.split('\n')) { if (!p.trim() || p === '---') continue;
    const m = p.match(/^\*\*【(.+?)】\*\*$/);
    if (m) { const h = m[1]; sec = h.includes('总览') ? '总览' : h === '一句话定调' ? '定调' : h === '核心论断' ? '论断' : h === '命盘依据' ? '依据' : h === '经典出处' ? '出处' : h.includes('风险') ? '提醒' : h.startsWith('针对') ? '细看' : h.startsWith('年干') ? '四化' : h.startsWith('四化路径') ? 'HUA' : h.startsWith('三方') ? 'SF' : ''; own = false; take = false; continue; }
    if (/^▍\*\*特殊格局/.test(p)) { sec = '细看'; continue; } if (/^\*\*关键推导/.test(p)) { sec = ''; continue; }
    if (/^## ✦ 双星/.test(p)) { sec = '双星'; continue; } if (/^## ⚙/.test(p)) { sec = '辅曜'; continue; } if (/^## /.test(p)) { sec = ''; continue; }
    if (!sec || /^#/.test(p) || /^\*你的/.test(p) || /^> \*\*重要|^> 紫微斗数讲究|^▸/.test(p)) continue;
    let s = sec, q = p;
    if (sec === 'SF') { if (p.startsWith('▍')) { own = p.startsWith('▍**本宫'); continue; } if (!own || /^\s|^◇/.test(p) === true || !/^\S{1,3} ?\*\*/u.test(p)) continue; s = '辅曜'; }
    if (sec === 'HUA') { if (/^◇/.test(p)) s = '辅曜'; else if (/^\S+ \*\*/u.test(p)) { const h = p.match(/\*\*(.+?)\*\*（落.*本宫）/); take = !!h; own = false; if (h) HN = h[1]; continue; } else if (take) { take = false; s = '四化'; q = HN.slice(0, 2) + p.trim(); } else continue; }
    if (sec === '四化' && /^◇/.test(p)) s = '辅曜';
    if (/你当前大限/.test(p) || (!all && /煞星累计|多颗煞星/.test(p))) continue; // 由代码按命盘生成或随年份变化
    const c = clean(q); if (c) out.push([s, c]); }
  const seen = new Set(); return out.filter(([s, c]) => !seen.has(s + c) && seen.add(s + c)); }
let HN = '';
if (mode === 'build') {
  const tot: any = {}, P: any = {}; let n = 0;
  for await (const o of rows([1984,1985,1986,1987,1988,1989,1990,1991,1992,1993,1994,1995], 3, dir, 1)) { const c = chart(o); n++;
    for (const t in o.c) { const f: any = feats(c, t), A = new Set(atoms(c, t)); const T = tot[t] ||= { K: {}, A: {} }; for (const k of KT) { const q = T.K[k] ||= {}; q[f[k]] = (q[f[k]] || 0) + 1; } for (const a of A) T.A[a] = (T.A[a] || 0) + 1;
      pick(o.c[t]).forEach(([s, p], i) => { const id = s + '\t' + p; const r = (P[t] ||= {})[id] ||= { n: 0, pos: 0, k: {}, A: null }; r.n++; r.pos += i; for (const k of KT) { const q = r.k[k] ||= {}; q[f[k]] = (q[f[k]] || 0) + 1; } if (!r.A) r.A = Object.fromEntries([...A].map((a) => [a, 0])); for (const a in r.A) if (A.has(a)) r.A[a]++; }); } }
  const texts: string[] = [], ti = new Map<string, number>(), rules: any = {}; const none: any = {}; const stat: any = {};
  for (const t in P) { rules[t] = []; for (const [id, r] of (Object.entries(P[t]) as any[]).sort((a, b) => a[1].pos / a[1].n - b[1].pos / b[1].n)) { const [s, p] = id.split('\t');
      const T = tot[t]; let k = KT.find((k) => Object.keys(r.k[k]).every((v) => r.k[k][v] === T.K[k][v])); const cand = Object.keys(r.A).filter((a) => r.A[a] === r.n); const a = cand.find((a: string) => T.A[a] === r.n);
      let rule: any; if (a && (!k || k.length > 1 || k === 'F' || k === 'S')) rule = ['@', a]; if (k && (!rule || k === 'F' || k === 'S' || k === '-')) rule = [k, Object.keys(r.k[k]).join('|')];
      if (!rule) { const b = Object.keys(r.A).filter((x) => r.A[x] >= r.n * 0.9 && r.n >= 20).map((x: string) => [x, r.A[x] / T.A[x]] as [string, number]).filter((x: any) => x[1] >= 0.5).sort((x: any, y: any) => y[1] - x[1])[0]; if (b) { rule = ['@', b[0]]; (stat.relaxed ||= 0); stat.relaxed++; } }
      const q = stat[s] ||= { ok: 0, no: 0 }; if (!rule) { q.no++; (none[s] ||= []).push([r.n, t, p]); continue; } q.ok++;
      if (!ti.has(p)) { ti.set(p, texts.length); texts.push(p); } rules[t].push([s, ti.get(p), ...rule]); } }
  const js = JSON.stringify({ texts, rules }); fs.writeFileSync(dir + '/lib.json', js); fs.writeFileSync(OUT, '// 由 scripts/build-ziwei-texts.mts 生成，勿手改。文字来源与授权见 ziwei-texts.ts 文件头\n/* eslint-disable */\nconst D: any = ' + js + ';\nexport default D;\n'); console.log('charts', n, 'texts', texts.length, 'chars', texts.join('').length, 'bytes', Buffer.byteLength(js), stat);
  for (const s in none) { console.log('== NONE', s, none[s].length); for (const x of none[s].sort((a: any, b: any) => b[0] - a[0]).slice(0, 14)) console.log(x[0], x[1], x[2].slice(0, 110)); }
  console.log('NI left', texts.filter((x) => /倪/.test(x)).length); for (const x of texts.filter((x) => /倪/.test(x)).slice(0, 400).filter((_, i) => i % 9 === 0)) console.log('  ', x.slice(0, 160));
} else if (mode === 'check') {
  const { ziweiTexts } = await import('../packages/core/src/ziwei-texts'); let ok = 0, miss = 0, extra = 0, n = 0; const M: any = {}, E: any = {};
  for await (const o of rows([2001], 5, dir)) { n++; const c = chart(o); const all = ziweiTexts(c).topics; for (const t in o.c) { const got = new Set(all.find((x) => x.key === t)!.sections.flatMap((s) => s.lines.map((l) => s.key + l))); const want = new Set(pick(o.c[t], true).map(([s, p]) => s + p));
      for (const w of want) if (got.has(w)) ok++; else { miss++; M[w.slice(0, 60)] = (M[w.slice(0, 60)] || 0) + 1; } for (const g of got as any) if (!want.has(g)) { extra++; E[g.slice(0, 60)] = (E[g.slice(0, 60)] || 0) + 1; } } }
  console.log({ n, ok, miss, extra }); const top = (o: any) => Object.entries(o).sort((a: any, b: any) => b[1] - a[1]).slice(0, 12); console.log(top(M), top(E));
}

