// 八字合婚：年命生肖、日柱干支、五行互补、配偶星、婚恋神煞
import { BRANCHES, ZODIAC, branchRelations, stemRelations, type Element } from './constants';
import type { BaziChart } from './bazi';
import type { BaziAnalysis } from './analysis';

export interface HehunItem { key: string; title: string; score: number; max: number; detail: string }
/** marriage=男女合婚；couple=任意性别伴侣；partner=朋友、合伙人 */
export type PairMode = 'marriage' | 'couple' | 'partner';
export interface HehunResult { mode: PairMode; total: number; level: string; items: HehunItem[]; advice: string[] }
const TIANYI: number[][] = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [6, 2], [6, 2], [3, 5], [3, 5]];

export function hehun(a: BaziChart, aa: BaziAnalysis, b: BaziChart, ba: BaziAnalysis, mode: PairMode = 'marriage'): HehunResult {
  const items: HehunItem[] = [];
  // 1. 生肖（年支）
  const yr = branchRelations(a.pillars[0].branch, b.pillars[0].branch);
  let s1 = 12;
  if (yr.includes('六合') || yr.includes('半合')) s1 = 20;
  if (yr.includes('冲')) s1 = 4;
  else if (yr.includes('害') || yr.includes('刑')) s1 = 7;
  items.push({ key: 'zodiac', title: '生肖配对', score: s1, max: 20, detail: `${ZODIAC[a.pillars[0].branch]}与${ZODIAC[b.pillars[0].branch]}：${yr.filter((x) => x !== '同').join('、') || (yr.includes('同') ? '同属相' : '无明显刑冲合')}` });
  // 2. 日柱（夫妻宫）
  const ds = stemRelations(a.pillars[2].stem, b.pillars[2].stem);
  const db = branchRelations(a.pillars[2].branch, b.pillars[2].branch);
  let s2 = 12;
  if (ds.includes('五合')) s2 += 8;
  if (db.includes('六合') || db.includes('半合')) s2 += 5;
  if (db.includes('冲')) s2 -= 8;
  if (ds.includes('相冲')) s2 -= 4;
  items.push({ key: 'day', title: mode === 'marriage' ? '日柱夫妻宫' : mode === 'couple' ? '日柱伴侣宫' : '日柱相合', score: clamp(s2, 0, 25), max: 25, detail: `日柱${a.pillars[2].name}与${b.pillars[2].name}：天干${ds.join('、') || '无合冲'}，地支${db.filter((x) => x !== '同').join('、') || '无合冲'}` });
  // 3. 五行互补
  const helps = (x: BaziAnalysis, y: BaziAnalysis) => {
    const need = [...x.yongshen.yong, ...x.yongshen.xi];
    return y.elements.filter((e) => need.includes(e.element)).reduce((s, e) => s + e.percent, 0);
  };
  const h1 = helps(aa, ba), h2 = helps(ba, aa);
  const s3 = Math.round(Math.min(30, (h1 + h2) / 200 * 30 + 6));
  items.push({ key: 'wuxing', title: '五行互补', score: s3, max: 30, detail: `对方八字中有你所喜五行约${Math.round(h1)}%，你的八字中有对方所喜五行约${Math.round(h2)}%` });
  if (mode === 'partner') return partnerTail(a, aa, b, ba, items, yr, db, h1 + h2);
  // 4. 配偶星（伴侣模式下财官皆视为感情星）
  const spouseStar = (c: BaziChart) => {
    const want = mode === 'couple' ? ['正财', '偏财', '正官', '七杀'] : c.gender === 'male' ? ['正财', '偏财'] : ['正官', '七杀'];
    return c.pillars.some((p) => want.includes(p.stemTenGod as string) || p.hidden.some((h) => want.includes(h.tenGod)));
  };
  const s4 = (spouseStar(a) ? 7 : 3) + (spouseStar(b) ? 8 : 3);
  items.push({ key: 'spouse', title: mode === 'couple' ? '感情星' : '配偶星', score: s4, max: 15, detail: `${spouseStar(a) ? '一方配偶星明现' : '一方配偶星不显'}；${spouseStar(b) ? '另一方配偶星明现' : '另一方配偶星不显'}` });
  // 5. 神煞
  const flags = (c: BaziChart) => c.pillars.flatMap((p) => p.shensha).filter((s) => ['孤辰', '寡宿', '红鸾', '天喜', '桃花'].includes(s));
  const fa = flags(a), fb = flags(b);
  let s5 = 8;
  s5 += [...fa, ...fb].filter((s) => s === '红鸾' || s === '天喜').length;
  s5 -= [...fa, ...fb].filter((s) => s === '孤辰' || s === '寡宿').length * 2;
  items.push({ key: 'shensha', title: '婚恋神煞', score: clamp(s5, 0, 10), max: 10, detail: `双方：${[...fa, ...fb].join('、') || '无特别婚恋神煞'}` });
  const total = items.reduce((s, i) => s + i.score, 0);
  const level = mode === 'marriage' ? (total >= 80 ? '上等婚' : total >= 68 ? '中上婚' : total >= 55 ? '中等婚' : '需多经营') : levelOf(total);
  const advice: string[] = [];
  if (yr.includes('冲')) advice.push('生肖相冲，彼此个性差异较大，宜多沟通、互相让步');
  if (db.includes('冲')) advice.push('日支相冲，生活习惯易有摩擦，宜约定分工与边界');
  if (h1 + h2 > 80) advice.push('五行互补明显，能在事业与生活上互相成就');
  advice.push(mode === 'marriage' ? '合婚结果仅反映传统命理倾向，感情的长久取决于双方的经营与尊重' : '配对结果仅反映传统命理倾向，关系的长久取决于双方的经营与尊重');
  return { mode, total, level, items, advice };
}
const levelOf = (t: number) => (t >= 80 ? '非常契合' : t >= 68 ? '较为契合' : t >= 55 ? '一般' : '需多磨合');

/** 朋友、合伙人：以事业互补和贵人互助代替配偶星与婚恋神煞 */
function partnerTail(a: BaziChart, aa: BaziAnalysis, b: BaziChart, ba: BaziAnalysis, items: HehunItem[], yr: string[], db: string[], help: number): HehunResult {
  const dominant = (x: BaziAnalysis) => x.elements.reduce((m, e) => (e.percent > m.percent ? e : m)).element;
  let s4 = 3;
  if (aa.yongshen.yong.includes(dominant(ba))) s4 += 6;
  if (ba.yongshen.yong.includes(dominant(aa))) s4 += 6;
  items.push({ key: 'career', title: '事业互补', score: s4, max: 15, detail: `一方五行以${dominant(aa)}为主，另一方以${dominant(ba)}为主；双方用神分别为${aa.yongshen.yong.join('')}、${ba.yongshen.yong.join('')}` });
  const guiren = (x: BaziChart, y: BaziChart) => y.pillars.some((p) => TIANYI[x.pillars[2].stem].includes(p.branch));
  const g1 = guiren(a, b), g2 = guiren(b, a);
  items.push({ key: 'guiren', title: '贵人互助', score: 4 + (g1 ? 3 : 0) + (g2 ? 3 : 0), max: 10, detail: `${g1 ? '对方命中有你的天乙贵人' : '对方命中未见你的天乙贵人'}；${g2 ? '你的命中有对方的天乙贵人' : '你的命中未见对方的天乙贵人'}` });
  const total = items.reduce((s, i) => s + i.score, 0);
  const advice: string[] = [];
  if (yr.includes('冲') || db.includes('冲')) advice.push('干支有冲，做事风格差异大，宜事先约定分工与决策规则');
  if (help > 80) advice.push('五行互补明显，适合长期合作、各展所长');
  if (g1 || g2) advice.push('有贵人互助之象，关键时刻能彼此扶持');
  advice.push('配对结果仅反映传统命理倾向，合作成败取决于规则、沟通与信任');
  return { mode: 'partner', total, level: levelOf(total), items, advice };
}
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export type { Element };
export { BRANCHES };
