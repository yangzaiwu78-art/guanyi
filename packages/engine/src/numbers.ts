// 号码吉凶（手机号、车牌号）：
// 1. 数字磁场（现代「数字能量学」，以洛书数配后天八卦，两两相邻数字按八宅游年定八星）；
// 2. 数字五行（河图：一六水、二七火、三八木、四九金、五十土），与命主喜用神比对；
// 3. 81 数理（尾四位除以 80 取余，按姓名学 81 数理论吉凶）。
// 三者均为民间与现代流行说法，仅供参考。
import { ELEMENT_NUMBER, type Element } from './constants';
import { BAZHAI_STARS } from './fengshui';
import { shuliLuck } from './naming';

// 洛书数 → 后天八卦宫（5 为中宫，0 无卦）
const NUM_PALACE: Record<number, string> = { 1: '坎', 2: '坤', 3: '震', 4: '巽', 6: '乾', 7: '兑', 8: '艮', 9: '离' };
// 宅卦游年：[生气, 天医, 延年, 伏位, 绝命, 五鬼, 六煞, 祸害] 所在宫（与八宅相同）
const YOUNIAN: Record<string, string[]> = {
  坎: ['巽', '震', '离', '坎', '坤', '艮', '乾', '兑'], 离: ['震', '巽', '坎', '离', '乾', '兑', '坤', '艮'],
  震: ['离', '坎', '巽', '震', '兑', '乾', '艮', '坤'], 巽: ['坎', '离', '震', '巽', '艮', '坤', '兑', '乾'],
  乾: ['兑', '艮', '坤', '乾', '离', '震', '坎', '巽'], 坤: ['艮', '兑', '乾', '坤', '坎', '巽', '离', '震'],
  艮: ['坤', '乾', '兑', '艮', '巽', '坎', '震', '离'], 兑: ['乾', '坤', '艮', '兑', '震', '离', '巽', '坎'],
};
export type NumStar = (typeof BAZHAI_STARS)[number];
export const NUM_STAR_INFO: Record<NumStar, { luck: '吉' | '凶'; weight: number; text: string }> = {
  生气: { luck: '吉', weight: 3, text: '主贵人、人缘与乐观，利交际与机会' },
  天医: { luck: '吉', weight: 4, text: '主财运与健康，利正财、婚姻与心地' },
  延年: { luck: '吉', weight: 3, text: '主事业与担当，利领导力、专业与长寿' },
  伏位: { luck: '吉', weight: 1, text: '主平稳与蓄势，利守成，变化少' },
  绝命: { luck: '凶', weight: -4, text: '主冲动与大起大落，易因投机、冒险破财' },
  五鬼: { luck: '凶', weight: -3, text: '主多变与是非，聪明但多波折，防小人' },
  六煞: { luck: '凶', weight: -2, text: '主情绪与桃花纠缠，人际易生烦扰' },
  祸害: { luck: '凶', weight: -2, text: '主口舌与小病，言语易招是非' },
};
/** 两个数字组成的磁场 */
export function pairStar(a: number, b: number): NumStar | null {
  const pa = NUM_PALACE[a], pb = NUM_PALACE[b];
  if (!pa || !pb) return null;
  return BAZHAI_STARS[YOUNIAN[pa].indexOf(pb)];
}
/** 数字五行（河图） */
export const digitElement = (d: number): Element => (Object.entries(ELEMENT_NUMBER).find(([, ns]) => ns.includes(d))![0] as Element);

export interface PairInfo { pair: string; star: NumStar; luck: '吉' | '凶'; pos: number; hidden?: boolean; shown?: boolean }
export interface NumberResult {
  kind: 'phone' | 'plate';
  raw: string; digits: string;
  pairs: PairInfo[];
  starCount: Record<string, number>;
  tail: { pair?: PairInfo; text: string };
  elements: { element: Element; count: number }[];
  fav?: { good: number; bad: number; tailElement: Element; tailFav: '喜' | '忌' | '平'; text: string };
  shuli: { value: number; luck: '吉' | '半吉' | '凶' };
  score: number;
  level: '大吉' | '吉' | '平' | '凶';
  findings: { tone: '吉' | '凶' | '平'; aspect: string; text: string; basis: string }[];
}

/** 把号码拆成磁场：0 为「隐」（遇 0 吉凶减弱，取跨过 0 的两数），5 为「显」（加强，取跨过 5 的两数） */
function scanPairs(ds: number[]): PairInfo[] {
  const out: PairInfo[] = [];
  for (let i = 0; i < ds.length; i++) {
    const a = ds[i];
    if (a === 0 || a === 5) continue;
    let j = i + 1, hidden = false, shown = false;
    while (j < ds.length && (ds[j] === 0 || ds[j] === 5)) { if (ds[j] === 0) hidden = true; else shown = true; j++; }
    if (j >= ds.length) break;
    const star = pairStar(a, ds[j]);
    if (star) out.push({ pair: ds.slice(i, j + 1).join(''), star, luck: NUM_STAR_INFO[star].luck, pos: i, ...(hidden ? { hidden } : {}), ...(shown ? { shown } : {}) });
  }
  return out;
}

export function analyzeNumber(raw: string, opts: { kind?: 'phone' | 'plate'; yong?: Element[]; xi?: Element[]; ji?: Element[] } = {}): NumberResult {
  const kind = opts.kind || 'phone';
  const digits = (raw.match(/\d/g) || []).join('');
  if (digits.length < (kind === 'phone' ? 7 : 3)) throw new Error(kind === 'phone' ? '请输入完整的手机号码' : '车牌号中至少要有 3 位数字');
  // 手机号去掉国家区号前缀
  const intl = /^\s*(\+|00)/.test(raw);
  const body = kind === 'phone' && intl ? digits.replace(/^(00)?(852|853|886|86|65|60|66|62|63|84|61|44|1)(?=\d{7,})/, '') : digits;
  const ds = [...body].map(Number);
  // 手机号前三位是号段，磁场主要看后八位；车牌看全部数字
  const scope = kind === 'phone' && ds.length >= 11 ? ds.slice(3) : ds;
  const pairs = scanPairs(scope);
  const starCount: Record<string, number> = {};
  for (const p of pairs) starCount[p.star] = (starCount[p.star] || 0) + 1;
  const last = pairs[pairs.length - 1];
  const tail = last
    ? { pair: last, text: `尾部磁场为「${last.star}」（${last.pair}）：${NUM_STAR_INFO[last.star].text}。尾数影响最大。` }
    : { text: '尾部为 0 或 5，磁场不显。' };
  const ec: Record<string, number> = {};
  for (const d of body) ec[digitElement(Number(d))] = (ec[digitElement(Number(d))] || 0) + 1;
  const elements = (['木', '火', '土', '金', '水'] as Element[]).map((e) => ({ element: e, count: ec[e] || 0 }));
  let fav: NumberResult['fav'];
  if (opts.yong?.length) {
    const good = new Set([...opts.yong, ...(opts.xi || [])]);
    const bad = new Set(opts.ji || []);
    // 越靠后的数字权重越高
    let g = 0, b = 0;
    ds.forEach((d, i) => { const w = 1 + i / ds.length; const e = digitElement(d); if (good.has(e)) g += w; else if (bad.has(e)) b += w; });
    const tailEl = digitElement(ds[ds.length - 1]);
    const tailFav = good.has(tailEl) ? '喜' : bad.has(tailEl) ? '忌' : '平';
    fav = {
      good: Math.round(g * 10) / 10, bad: Math.round(b * 10) / 10, tailElement: tailEl, tailFav,
      text: `号码中喜用五行（${[...good].join('、')}）的数字加权 ${g.toFixed(1)}，忌神五行（${[...bad].join('、') || '无'}）${b.toFixed(1)}；尾数 ${ds[ds.length - 1]} 属${tailEl}，为${tailFav === '喜' ? '喜用' : tailFav === '忌' ? '忌神' : '闲神'}。`,
    };
  }
  const n4 = Number(body.slice(-4));
  const r = n4 % 80 || 80;
  const shuli = { value: r, luck: shuliLuck(r) };

  // 评分：磁场（尾部加倍）+ 五行喜忌 + 数理
  let score = 60;
  pairs.forEach((p, i) => {
    const w = NUM_STAR_INFO[p.star].weight * (i === pairs.length - 1 ? 2 : 1) * (p.hidden ? 0.5 : p.shown ? 1.3 : 1);
    score += w;
  });
  if (fav) score += Math.max(-12, Math.min(12, (fav.good - fav.bad) * 1.5)) + (fav.tailFav === '喜' ? 5 : fav.tailFav === '忌' ? -5 : 0);
  score += shuli.luck === '吉' ? 6 : shuli.luck === '凶' ? -6 : 0;
  score = Math.max(0, Math.min(100, Math.round(score)));
  const level = score >= 80 ? '大吉' : score >= 65 ? '吉' : score >= 50 ? '平' : '凶';

  const findings: NumberResult['findings'] = [];
  const goodStars = pairs.filter((p) => p.luck === '吉'), badStars = pairs.filter((p) => p.luck === '凶');
  findings.push({ tone: goodStars.length > badStars.length ? '吉' : goodStars.length < badStars.length ? '凶' : '平', aspect: '数字磁场', text: `吉星 ${goodStars.length} 组（${goodStars.map((p) => p.star).join('、') || '无'}），凶星 ${badStars.length} 组（${badStars.map((p) => p.star).join('、') || '无'}）。`, basis: pairs.map((p) => `${p.pair}${p.star}${p.hidden ? '（隐）' : p.shown ? '（显）' : ''}`).join(' ') || '无成对磁场' });
  findings.push({ tone: last ? (last.luck === '吉' ? '吉' : '凶') : '平', aspect: '尾部磁场', text: tail.text, basis: '数字能量学以末两位最重' });
  for (const s of ['绝命', '五鬼'] as NumStar[]) if ((starCount[s] || 0) >= 2) findings.push({ tone: '凶', aspect: s, text: `「${s}」出现 ${starCount[s]} 次：${NUM_STAR_INFO[s].text}。`, basis: '同类凶星叠见，作用加重' });
  if (fav) findings.push({ tone: fav.good > fav.bad && fav.tailFav !== '忌' ? '吉' : fav.bad > fav.good || fav.tailFav === '忌' ? '凶' : '平', aspect: '五行喜忌', text: fav.text, basis: '河图数：一六水、二七火、三八木、四九金、五十土' });
  findings.push({ tone: shuli.luck === '吉' ? '吉' : shuli.luck === '凶' ? '凶' : '平', aspect: '81 数理', text: `尾四位 ${body.slice(-4)} ÷ 80 余 ${r}，数理${shuli.luck}。`, basis: '姓名学 81 数理' });
  return { kind, raw, digits: body, pairs, starCount, tail, elements, fav, shuli, score, level, findings };
}

/**
 * 按喜用神推荐尾号（手机号可自选尾号时用；车牌可自选号码时用）。
 * length：推荐几位；prefix：已确定的前面数字（如号段），影响与尾号相接处的磁场。
 */
export function suggestTails(opts: { length?: number; yong?: Element[]; xi?: Element[]; ji?: Element[]; prefix?: string; count?: number; avoid4?: boolean }) {
  const len = Math.min(5, Math.max(2, opts.length || 4));
  const good = new Set([...(opts.yong || []), ...(opts.xi || [])]);
  const bad = new Set(opts.ji || []);
  const pre = (opts.prefix || '').replace(/\D/g, '').slice(-1);
  const out: { tail: string; score: number; stars: string[]; elements: string }[] = [];
  const max = 10 ** len;
  for (let n = 0; n < max; n++) {
    const tail = String(n).padStart(len, '0');
    if (opts.avoid4 && tail.includes('4')) continue;
    const ds = [...(pre + tail)].map(Number);
    const pairs = scanPairs(ds);
    if (!pairs.length || pairs.some((p) => p.luck === '凶')) continue;
    const lastP = pairs[pairs.length - 1];
    let s = pairs.reduce((a, p) => a + NUM_STAR_INFO[p.star].weight, 0) + NUM_STAR_INFO[lastP.star].weight;
    for (const c of tail) { const e = digitElement(Number(c)); s += good.has(e) ? 1.2 : bad.has(e) ? -1.5 : 0; }
    const te = digitElement(Number(tail[len - 1]));
    if (good.size && !good.has(te)) continue; // 尾数须为喜用
    if (bad.has(te)) continue;
    s += shuliLuck(Number(tail.slice(-4)) % 80 || 80) === '吉' ? 2 : -2;
    if (/0$|5$/.test(tail)) s -= 2;
    out.push({ tail, score: Math.round(s * 10) / 10, stars: pairs.map((p) => p.star), elements: [...tail].map((c) => digitElement(Number(c))).join('') });
  }
  // 去掉过于相似的（同样的磁场序列只留最高分）
  const seen = new Set<string>();
  return out.sort((a, b) => b.score - a.score).filter((x) => { const k = x.stars.join(); if (seen.has(k) && seen.size > 6) return false; seen.add(k); return true; }).slice(0, opts.count || 12);
}

/** 喜用五行对应的幸运数字 */
export const luckyDigits = (els: Element[]) => [...new Set(els.flatMap((e) => ELEMENT_NUMBER[e]))].sort();
