// 八字合婚：生肖、年命纳音、命卦（八宅游年）、日柱夫妻宫、五行互补、配偶星、婚恋神煞（含孤鸾、阴差阳错）、大运同步，并推算适合成婚的年份。
// 各项写明依据；男女合婚按惯例男命在前。
import { BRANCHES, ZODIAC, branchRelations, mod, nayin, stemRelations, tenGod, type Element } from './constants';
import type { BaziChart } from './bazi';
import { liunian, type BaziAnalysis } from './analysis';
import { BAZHAI_STARS, YOUNIAN, lifeGua } from './fengshui';

export interface HehunItem { key: string; title: string; score: number; max: number; detail: string; basis?: string }
/** marriage=男女合婚；couple=任意性别伴侣；partner=朋友、合伙人 */
export type PairMode = 'marriage' | 'couple' | 'partner';
export interface MarriageYear { year: number; ganzhi: string; score: number; reasons: string[] }
export interface HehunResult {
  mode: PairMode; total: number; level: string; items: HehunItem[]; advice: string[];
  /** 未来几年中较宜成婚（或确定关系、签约合作）的年份，以及宜避开的年份 */
  years?: { good: MarriageYear[]; avoid: MarriageYear[] };
}
const TIANYI: number[][] = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [6, 2], [6, 2], [3, 5], [3, 5]];
const NAYIN_EL = (s: string) => s.slice(-1) as Element;
const GEN: Record<Element, Element> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const CTL: Record<Element, Element> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
/** 孤鸾日：日柱犯之，传统认为感情多波折 */
const GULUAN = ['甲寅', '乙巳', '丙午', '丁巳', '戊午', '戊申', '辛亥', '壬子'];
/** 阴差阳错日 */
const YINCHA = ['丙子', '丁丑', '戊寅', '辛卯', '壬辰', '癸巳', '丙午', '丁未', '戊申', '辛酉', '壬戌', '癸亥'];
/** 八宅游年：由一方命卦看另一方命卦所落之星（延年为夫妇和睦之星） */
const GUA_SCORE: Record<string, number> = { 延年: 10, 生气: 9, 天医: 8, 伏位: 7, 祸害: 4, 六煞: 3, 五鬼: 2, 绝命: 0 };

const yearIndex = (c: BaziChart) => { const p = c.pillars[0]; for (let i = 0; i < 60; i++) if (i % 10 === p.stem && i % 12 === p.branch) return i; return 0; };
/** 以立春为界的出生年（与年柱一致） */
const pillarYear = (c: BaziChart) => { const y = Number(c.solar.text.slice(0, 4)); return mod(y - 4, 60) === yearIndex(c) ? y : y - 1; };
const dayName = (c: BaziChart) => c.pillars[2].name;
const hongluan = (yb: number) => mod(3 - yb, 12);

export function hehun(a: BaziChart, aa: BaziAnalysis, b: BaziChart, ba: BaziAnalysis, mode: PairMode = 'marriage', now = new Date().getFullYear()): HehunResult {
  const items: HehunItem[] = [];
  const who = mode === 'marriage' ? ['男方', '女方'] : ['甲方', '乙方'];
  // 1. 生肖（年支）
  const yr = branchRelations(a.pillars[0].branch, b.pillars[0].branch);
  let s1 = 6;
  if (yr.includes('六合') || yr.includes('三合') || yr.includes('半合')) s1 = 10;
  if (yr.includes('冲')) s1 = 2;
  else if (yr.includes('害') || yr.includes('刑') || yr.includes('破')) s1 = 4;
  items.push({ key: 'zodiac', title: '生肖配对', score: s1, max: 10, detail: `${ZODIAC[a.pillars[0].branch]}与${ZODIAC[b.pillars[0].branch]}：${yr.filter((x) => x !== '同').join('、') || (yr.includes('同') ? '同属相' : '无明显刑冲合')}`, basis: '年支六合、三合为吉，六冲为忌，刑害次之' });
  // 2. 年命纳音
  const na = nayin(yearIndex(a)), nb = nayin(yearIndex(b));
  const ea = NAYIN_EL(na), eb = NAYIN_EL(nb);
  const rel = GEN[ea] === eb ? `${who[0]}生${who[1]}` : GEN[eb] === ea ? `${who[1]}生${who[0]}` : ea === eb ? '比和' : CTL[ea] === eb ? `${who[0]}克${who[1]}` : `${who[1]}克${who[0]}`;
  const s2 = rel.includes('生') ? 8 : rel === '比和' ? 6 : 2;
  items.push({ key: 'nayin', title: '年命纳音', score: s2, max: 8, detail: `${who[0]}${na}，${who[1]}${nb}：${rel}`, basis: '古法纳音合婚：相生为上，比和次之，相克为下' });
  // 3. 命卦（八宅游年）
  const ga = lifeGua(pillarYear(a), a.gender), gb = lifeGua(pillarYear(b), b.gender);
  const star = BAZHAI_STARS[YOUNIAN[ga.gua].indexOf(gb.gua)];
  const s3 = GUA_SCORE[star] ?? 5;
  items.push({ key: 'gua', title: '命卦相配', score: s3, max: 10, detail: `${who[0]}${ga.gua}卦（${ga.group}），${who[1]}${gb.gua}卦（${gb.group}），相遇为「${star}」${ga.group === gb.group ? '，同属一组，起居方位容易一致' : '，东西四命不同组，卧室、床位朝向宜按各自吉方调和'}`, basis: '八宅合婚：延年（夫妇和睦）最佳，生气、天医次之，绝命、五鬼不利' });
  // 4. 日柱夫妻宫
  const ds = stemRelations(a.pillars[2].stem, b.pillars[2].stem);
  const db = branchRelations(a.pillars[2].branch, b.pillars[2].branch);
  let s4 = 10;
  const why: string[] = [];
  if (ds.includes('五合')) { s4 += 5; why.push('日干五合，心意相通'); }
  if (db.includes('六合') || db.includes('三合') || db.includes('半合')) { s4 += 3; why.push('日支相合，生活合拍'); }
  if (db.includes('冲')) { s4 -= 6; why.push('日支相冲，起居习惯易摩擦'); }
  if (db.includes('刑') || db.includes('害')) { s4 -= 3; why.push('日支刑害，易有心结'); }
  if (ds.includes('相冲')) { s4 -= 2; why.push('日干相冲，想法常不同步'); }
  // 对方日支五行是否为我所喜
  const dbEl = (c: BaziChart) => c.pillars[2].hidden[0]?.element as Element;
  const likes = (x: BaziAnalysis, el: Element) => (x.yongshen.yong.includes(el) ? 2 : x.yongshen.xi.includes(el) ? 1 : x.yongshen.ji.includes(el) ? -1.5 : 0);
  const l1 = likes(aa, dbEl(b)), l2 = likes(ba, dbEl(a));
  s4 += l1 + l2;
  if (l1 > 0 && l2 > 0) why.push('双方日支五行互为喜用，相处中能互相滋养');
  else if (l1 < 0 || l2 < 0) why.push('一方日支五行为另一方所忌，需多体谅');
  items.push({ key: 'day', title: mode === 'marriage' ? '日柱夫妻宫' : mode === 'couple' ? '日柱伴侣宫' : '日柱相合', score: clamp(Math.round(s4), 0, 20), max: 20, detail: `日柱${dayName(a)}与${dayName(b)}：天干${ds.join('、') || '无合冲'}，地支${db.filter((x) => x !== '同').join('、') || '无合冲'}${why.length ? `。${why.join('；')}` : ''}`, basis: '日支为夫妻宫；日干五合、日支六合三合为吉，冲刑害为忌；并看对方日支五行是否为己之喜用' });
  // 5. 五行互补
  const helps = (x: BaziAnalysis, y: BaziAnalysis) => {
    const need = [...x.yongshen.yong, ...x.yongshen.xi];
    return y.elements.filter((e) => need.includes(e.element)).reduce((s, e) => s + e.percent, 0);
  };
  const h1 = helps(aa, ba), h2 = helps(ba, aa);
  const s5 = Math.round(Math.min(22, ((h1 + h2) / 200) * 22 + 4));
  items.push({ key: 'wuxing', title: '五行互补', score: s5, max: 22, detail: `${who[1]}八字中有${who[0]}所喜五行（${[...aa.yongshen.yong, ...aa.yongshen.xi].join('')}）约${Math.round(h1)}%，${who[0]}八字中有${who[1]}所喜五行（${[...ba.yongshen.yong, ...ba.yongshen.xi].join('')}）约${Math.round(h2)}%`, basis: '一方的八字能补另一方所缺所喜，则相处互相成就' });
  if (mode === 'partner') return partnerTail(a, aa, b, ba, items, yr, db, h1 + h2, now);
  // 6. 配偶星（伴侣模式下财官皆视为感情星）
  const spouse = (c: BaziChart, x: BaziAnalysis) => {
    const it = x.liuqin.find((l) => l.key === 'spouse');
    const want = mode === 'couple' ? ['正财', '偏财', '正官', '七杀'] : c.gender === 'male' ? ['正财', '偏财'] : ['正官', '七杀'];
    const shown = c.pillars.some((p) => want.includes(p.stemTenGod as string));
    const hidden = c.pillars.some((p) => p.hidden.some((h) => want.includes(h.tenGod)));
    let sc = shown ? 3 : hidden ? 2 : 1;
    if (it?.favorable === '喜') sc += 2; else if (it?.favorable === '忌') sc -= 1;
    return { sc: clamp(sc, 0, 5), text: `${shown ? '配偶星透干' : hidden ? '配偶星藏支' : '配偶星不现'}${it ? `，为${it.favorable}` : ''}` };
  };
  const sa = spouse(a, aa), sb = spouse(b, ba);
  items.push({ key: 'spouse', title: mode === 'couple' ? '感情星' : '配偶星', score: sa.sc + sb.sc, max: 10, detail: `${who[0]}${sa.text}；${who[1]}${sb.text}`, basis: mode === 'couple' ? '财官为感情星，透干明显且为喜用者，感情投入度高' : '男以财为妻星，女以官杀为夫星；透干且为喜用者，婚姻缘分厚' });
  // 7. 婚恋神煞（含孤鸾日、阴差阳错日）
  const flags = (c: BaziChart) => {
    const f = c.pillars.flatMap((p) => p.shensha).filter((s) => ['孤辰', '寡宿', '红鸾', '天喜', '桃花'].includes(s));
    if (GULUAN.includes(dayName(c))) f.push('孤鸾日');
    if (YINCHA.includes(dayName(c))) f.push('阴差阳错');
    return f;
  };
  const fa = flags(a), fb = flags(b), all = [...fa, ...fb];
  let s7 = 7 + all.filter((s) => s === '红鸾' || s === '天喜').length - all.filter((s) => s === '孤辰' || s === '寡宿').length * 1.5 - all.filter((s) => s === '孤鸾日' || s === '阴差阳错').length * 2;
  items.push({ key: 'shensha', title: '婚恋神煞', score: clamp(Math.round(s7), 0, 10), max: 10, detail: `${who[0]}：${fa.join('、') || '无'}；${who[1]}：${fb.join('、') || '无'}`, basis: '红鸾、天喜主喜庆；孤辰、寡宿、孤鸾日、阴差阳错日传统认为婚姻多波折，宜晚婚或多经营' });
  // 8. 大运同步（当前与未来十年）
  const phase = (c: BaziChart, x: BaziAnalysis) => {
    const cur = x.dayunScores.find((d) => d.startYear <= now && now <= d.endYear);
    const next = x.dayunScores.find((d) => d.startYear > now);
    return { cur, next };
  };
  const pa = phase(a, aa), pb = phase(b, ba);
  const v = (d?: { overall: number }) => (d ? (d.overall >= 65 ? 2 : d.overall >= 50 ? 1 : 0) : 1);
  const s8 = 2 + v(pa.cur) + v(pb.cur) + (v(pa.next) + v(pb.next)) / 2;
  const desc = (p: typeof pa) => (p.cur ? `${p.cur.name}运（${p.cur.startYear}–${p.cur.endYear}）${p.cur.phase}` : '尚未起运');
  items.push({ key: 'dayun', title: '大运同步', score: clamp(Math.round(s8), 0, 10), max: 10, detail: `${who[0]}${desc(pa)}；${who[1]}${desc(pb)}${pa.cur && pb.cur && pa.cur.phase !== pb.cur.phase ? '。双方运势起伏不同步，一方低潮时需另一方多支持' : ''}`, basis: '双方同处顺运则同心协力；一顺一逆时，顺者宜多扶持' });

  const total = items.reduce((s, i) => s + i.score, 0);
  const level = mode === 'marriage' ? (total >= 80 ? '上等婚' : total >= 68 ? '中上婚' : total >= 55 ? '中等婚' : '需多经营') : levelOf(total);
  const advice: string[] = [];
  if (yr.includes('冲')) advice.push('生肖相冲，彼此个性差异较大，宜多沟通、互相让步');
  if (db.includes('冲')) advice.push('日支相冲，生活习惯易有摩擦，宜约定分工与边界');
  if (s3 <= 3) advice.push(`命卦相遇为「${star}」，家中卧室和床头宜朝双方都较好的方位（可在风水页按两人命卦查看）`);
  if (all.includes('孤鸾日') || all.includes('阴差阳错')) advice.push('日柱带孤鸾或阴差阳错，传统主婚姻多磨，宜晚婚、婚前充分了解');
  if (h1 + h2 > 80) advice.push('五行互补明显，能在事业与生活上互相成就');
  const years = marriageYears(a, aa, b, ba, mode, now, 8, who);
  if (years.good.length) advice.push(`较宜成婚的年份：${years.good.slice(0, 3).map((y) => `${y.year}（${y.ganzhi}）`).join('、')}；具体日子可到黄历「择日」按两人八字挑选`);
  advice.push(mode === 'marriage' ? '合婚结果仅反映传统命理倾向，感情的长久取决于双方的经营与尊重' : '配对结果仅反映传统命理倾向，关系的长久取决于双方的经营与尊重');
  return { mode, total, level, items, advice, years };
}
const levelOf = (t: number) => (t >= 80 ? '非常契合' : t >= 68 ? '较为契合' : t >= 55 ? '一般' : '需多磨合');

/**
 * 婚期：流年红鸾天喜星动、合夫妻宫、配偶星透出者为宜；冲夫妻宫、冲本命年支者宜避。
 * 只看年份，具体日子另按黄历择日。
 */
export function marriageYears(a: BaziChart, aa: BaziAnalysis, b: BaziChart, ba: BaziAnalysis, mode: PairMode, now: number, span = 8, who: string[] = ['一方', '另一方']) {
  const out: MarriageYear[] = [];
  for (let y = now; y < now + span; y++) {
    const yb = mod(y - 4, 12), ys = mod(y - 4, 10);
    let score = 0;
    const reasons: string[] = [];
    for (const [c, x, label] of [[a, aa, who[0]], [b, ba, who[1]]] as [BaziChart, BaziAnalysis, string][]) {
      const hl = hongluan(c.pillars[0].branch), tx = mod(hl + 6, 12);
      if (yb === hl) { score += 2; reasons.push(`${label}红鸾星动`); }
      if (yb === tx) { score += 1.5; reasons.push(`${label}天喜星动`); }
      const rd = branchRelations(yb, c.pillars[2].branch);
      if (rd.includes('六合') || rd.includes('三合') || rd.includes('半合')) { score += 1.5; reasons.push(`流年合${label}夫妻宫`); }
      if (rd.includes('冲')) { score -= 2.5; reasons.push(`流年冲${label}夫妻宫`); }
      if (branchRelations(yb, c.pillars[0].branch).includes('冲')) { score -= 1.5; reasons.push(`${label}冲太岁`); }
      const tg = tenGod(c.dayMaster.stem, ys) as string;
      const want = mode === 'couple' || mode === 'partner' ? ['正财', '偏财', '正官', '七杀'] : c.gender === 'male' ? ['正财', '偏财'] : ['正官', '七杀'];
      if (want.includes(tg)) { score += 1.5; reasons.push(`${label}流年${tg}透出（配偶星）`); }
      const ln = liunian(c, x, y);
      if (ln.overall >= 65) score += 0.5; else if (ln.overall < 45) score -= 0.5;
    }
    out.push({ year: y, ganzhi: `${'甲乙丙丁戊己庚辛壬癸'[ys]}${BRANCHES[yb]}`, score: Math.round(score * 10) / 10, reasons });
  }
  return { good: out.filter((x) => x.score >= 2.5).sort((p, q) => q.score - p.score), avoid: out.filter((x) => x.score <= -2) };
}

/** 朋友、合伙人：以事业互补和贵人互助代替配偶星与婚恋神煞 */
function partnerTail(a: BaziChart, aa: BaziAnalysis, b: BaziChart, ba: BaziAnalysis, items: HehunItem[], yr: string[], db: string[], help: number, now: number): HehunResult {
  const dominant = (x: BaziAnalysis) => x.elements.reduce((m, e) => (e.percent > m.percent ? e : m)).element;
  let s4 = 3;
  if (aa.yongshen.yong.includes(dominant(ba))) s4 += 6;
  if (ba.yongshen.yong.includes(dominant(aa))) s4 += 6;
  items.push({ key: 'career', title: '事业互补', score: s4, max: 15, detail: `一方五行以${dominant(aa)}为主，另一方以${dominant(ba)}为主；双方用神分别为${aa.yongshen.yong.join('')}、${ba.yongshen.yong.join('')}`, basis: '对方命中旺的五行正是自己的用神，合作时能补己之短' });
  const guiren = (x: BaziChart, y: BaziChart) => y.pillars.some((p) => TIANYI[x.pillars[2].stem].includes(p.branch));
  const g1 = guiren(a, b), g2 = guiren(b, a);
  items.push({ key: 'guiren', title: '贵人互助', score: 4 + (g1 ? 3 : 0) + (g2 ? 3 : 0), max: 15, detail: `${g1 ? '对方命中有你的天乙贵人' : '对方命中未见你的天乙贵人'}；${g2 ? '你的命中有对方的天乙贵人' : '你的命中未见对方的天乙贵人'}`, basis: '以日干查天乙贵人，落在对方四柱地支中者为对方之贵人' });
  const total = Math.min(100, items.reduce((s, i) => s + i.score, 0));
  const advice: string[] = [];
  if (yr.includes('冲') || db.includes('冲')) advice.push('干支有冲，做事风格差异大，宜事先约定分工与决策规则');
  if (help > 80) advice.push('五行互补明显，适合长期合作、各展所长');
  if (g1 || g2) advice.push('有贵人互助之象，关键时刻能彼此扶持');
  const years = marriageYears(a, aa, b, ba, 'partner', now);
  if (years.good.length) advice.push(`较宜签约、启动合作的年份：${years.good.slice(0, 3).map((y) => `${y.year}（${y.ganzhi}）`).join('、')}`);
  advice.push('配对结果仅反映传统命理倾向，合作成败取决于规则、沟通与信任');
  return { mode: 'partner', total, level: levelOf(total), items, advice, years };
}
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export type { Element };
export { BRANCHES };
