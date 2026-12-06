// 命局分析：五行力量、日主旺衰、格局、喜用神（扶抑/调候/通关）、性格；流年流月流日评分
import {
  BRANCHES, BRANCH_ELEMENT, ELEMENTS, ELEMENT_COLOR, ELEMENT_DIRECTION, ELEMENT_NUMBER, HIDDEN_STEMS, SANHE, STEMS, STEM_ELEMENT, TEN_GOD_GROUP,
  branchRelations, controlledBy, controls, ganzhiName, generatedBy, generates, mod, nayin, stemRelations, tenGod, type Element, type TenGod,
} from './constants';
import type { BaziChart } from './bazi';
import { dayGanzhiIndex, jdnFromYmd, monthStem, solarTerm } from './calendar';

export interface ElementScore { element: Element; score: number; percent: number; tenGodGroup: string }
export interface StrengthResult {
  level: '身强' | '身弱' | '中和' | '从强' | '从弱';
  ratio: number;
  deLing: boolean; deDi: boolean; deShi: boolean;
  basis: string[];
}
export interface YongshenMethod { method: '扶抑' | '调候' | '通关'; applicable: boolean; yong: Element[]; xi: Element[]; ji: Element[]; basis: string }
export interface YongshenResult { yong: Element[]; xi: Element[]; ji: Element[]; chosen: '扶抑' | '调候' | '通关'; methods: YongshenMethod[]; summary: string }
export interface PersonalityItem { key: string; title: string; text: string; basis: string }
export interface Personality {
  keywords: string[];
  /** 一段话总结（兼容旧版） */
  text: string;
  /** 分维度论述，每项附依据，可逐项追问 */
  items: PersonalityItem[];
  strengths: string[];
  cautions: string[];
}
export interface BaziAnalysis {
  elements: ElementScore[];
  missing: Element[];
  strength: StrengthResult;
  geju: { name: string; basis: string };
  yongshen: YongshenResult;
  personality: Personality;
  tenGodCounts: Record<string, number>;
  relations: { a: string; b: string; type: string }[];
  /** 六亲：父母、兄弟、配偶、子女 */
  liuqin: LiuqinItem[];
  /** 五行与健康（传统理论，非医疗诊断） */
  health: HealthResult;
  /** 每步大运的喜忌评分 */
  dayunScores: DayunScore[];
}
export interface LiuqinItem { key: 'parents' | 'siblings' | 'spouse' | 'children'; title: string; star: string; starWeight: number; palace: string; favorable: '喜' | '忌' | '平'; text: string; basis: string }
export interface HealthItem { element: Element; organs: string; level: '偏旺' | '偏弱' | '受克' | '平衡'; text: string; care: string }
export interface HealthResult { focus: HealthItem[]; all: HealthItem[]; summary: string; seasons: string; disclaimer: string }
export interface DayunScore { name: string; startAge: number; endAge: number; startYear: number; endYear: number; overall: number; career: number; wealth: number; love: number; health: number; phase: '顺遂期' | '平稳期' | '谨慎期'; tags: string[]; notes: string[]; stemFavor: string; branchFavor: string }

const groupOf = (dm: Element, e: Element) =>
  e === dm ? '比劫' : generates(dm) === e ? '食伤' : controls(dm) === e ? '财星' : controlledBy(dm) === e ? '官杀' : '印星';

export function analyzeBazi(chart: BaziChart): BaziAnalysis {
  const dmEl = chart.dayMaster.element;
  const score: Record<Element, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  const basis: string[] = [];
  // 旺相休囚死：月令当令者旺，令生者相，生令者休，克令者囚，令克者死
  const monthEl = BRANCH_ELEMENT[chart.pillars[1].branch];
  const seasonF = (e: Element) => (e === monthEl ? 1.15 : generates(monthEl) === e ? 1.08 : generates(e) === monthEl ? 0.96 : controls(e) === monthEl ? 0.92 : 0.88);
  // 地支相冲（相邻两柱）：两支力量受损；三合、三会成局：该五行力量大增
  const ps0 = chart.pillars;
  const branchF = ps0.map(() => 1);
  for (let i = 0; i + 1 < ps0.length; i++) {
    if (branchRelations(ps0[i].branch, ps0[i + 1].branch).includes('冲')) {
      branchF[i] *= ps0[i].key === 'month' ? 0.9 : 0.8;
      branchF[i + 1] *= ps0[i + 1].key === 'month' ? 0.9 : 0.8;
      basis.push(`${ps0[i].label}${ps0[i].branchName}与${ps0[i + 1].label}${ps0[i + 1].branchName}相冲，两支力量受损`);
    }
  }
  for (const p of ps0) {
    score[p.stemElement] += 1 * seasonF(p.stemElement);
    const mult = p.key === 'month' ? 3 : 1;
    const bf = branchF[ps0.indexOf(p)];
    for (const h of p.hidden) score[h.element] += h.weight * mult * bf * seasonF(h.element);
  }
  const brs = new Set(ps0.map((p) => p.branch));
  for (const g of SANHE) if (g.branches.every((b) => brs.has(b))) { score[g.element] += 1.5; basis.push(`地支${g.branches.map((b) => BRANCHES[b]).join('')}三合${g.element}局，${g.element}势大增`); }
  for (const g of SANHUI) if (g.branches.every((b) => brs.has(b))) { score[g.element] += 1.8; basis.push(`地支${g.branches.map((b) => BRANCHES[b]).join('')}三会${g.element}方，${g.element}势极旺`); }
  // 半合（含月令的生地或墓地与旺地）
  for (const g of SANHE) {
    const [sheng, wang, mu] = g.branches;
    const mb = chart.pillars[1].branch;
    if (!g.branches.every((b) => brs.has(b)) && brs.has(wang) && (brs.has(sheng) || brs.has(mu)) && [sheng, wang, mu].includes(mb)) { score[g.element] += 0.6; basis.push(`月令参与${BRANCHES[wang]}${brs.has(sheng) ? BRANCHES[sheng] : BRANCHES[mu]}半合${g.element}局`); }
  }
  const total = ELEMENTS.reduce((s, e) => s + score[e], 0);
  const elements = ELEMENTS.map((e) => ({ element: e, score: round2(score[e]), percent: Math.round((score[e] / total) * 100), tenGodGroup: groupOf(dmEl, e) }));
  const missing = ELEMENTS.filter((e) => score[e] === 0);

  // 旺衰
  const support = score[dmEl] + score[generatedBy(dmEl)];
  const adjNotes = basis.splice(0);
  const ratio = support / total;
  const month = chart.pillars[1];
  const monthMain = STEM_ELEMENT[HIDDEN_STEMS[month.branch][0]];
  const deLing = monthMain === dmEl || monthMain === generatedBy(dmEl);
  const deDi = chart.pillars.some((p) => p.key !== 'month' && p.hidden.some((h) => h.element === dmEl || (h.element === generatedBy(dmEl) && h.weight >= 0.6)));
  const stemSupport = chart.pillars.filter((p) => p.key !== 'day' && (p.stemElement === dmEl || p.stemElement === generatedBy(dmEl))).length;
  const deShi = stemSupport >= 2;
  basis.push(`月令${month.branchName}，本气${STEMS[HIDDEN_STEMS[month.branch][0]]}${monthMain}，${deLing ? '得令' : '失令'}`);
  basis.push(deDi ? '地支有根（通根）' : '地支无根或根气弱');
  basis.push(`天干${stemSupport}个比印帮扶，${deShi ? '得势' : '不得势'}`);
  basis.push(`生扶（同类${round2(score[dmEl])} + 印${round2(score[generatedBy(dmEl)])}）占全局 ${Math.round(ratio * 100)}%（已计旺相休囚死${adjNotes.length ? '、' + adjNotes.join('；') : ''}）`);
  let level: StrengthResult['level'];
  if (ratio >= 0.8 && deLing) level = '从强';
  else if (ratio <= 0.15 && !deLing && !deDi) level = '从弱';
  else if (ratio >= 0.52 || (deLing && ratio >= 0.45)) level = '身强';
  else if (ratio <= 0.42 || (!deLing && ratio < 0.48)) level = '身弱';
  else level = '中和';
  const strength: StrengthResult = { level, ratio: round2(ratio), deLing, deDi, deShi, basis };

  // 格局：以月令本气（或透出之藏干）取格
  const dm = chart.dayMaster.stem;
  const visible = chart.pillars.filter((p) => p.key !== 'day').map((p) => p.stem);
  const touchu = HIDDEN_STEMS[month.branch].find((h) => visible.includes(h));
  const gejuStem = touchu ?? HIDDEN_STEMS[month.branch][0];
  const tg = tenGod(dm, gejuStem);
  let gejuName: string = tg === '比肩' ? '建禄格' : tg === '劫财' ? '月刃格' : tg + '格';
  if (level === '从强') gejuName = '从强格（专旺）';
  if (level === '从弱') gejuName = '从弱格（候选，需人工复核）';
  const geju = { name: gejuName, basis: `月令${month.branchName}藏${HIDDEN_STEMS[month.branch].map((h) => STEMS[h]).join('')}，${touchu !== undefined ? `${STEMS[touchu]}透出天干` : `取本气${STEMS[gejuStem]}`}，对日主为${tg}` };

  const yongshen = computeYongshen(chart, score, strength);
  const tenGodCounts: Record<string, number> = {};
  for (const p of chart.pillars) {
    if (p.key !== 'day') tenGodCounts[p.stemTenGod] = (tenGodCounts[p.stemTenGod] || 0) + 1;
    for (const h of p.hidden) tenGodCounts[h.tenGod] = round2((tenGodCounts[h.tenGod] || 0) + h.weight);
  }
  const relations: BaziAnalysis['relations'] = [];
  const ps = chart.pillars;
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    for (const t of stemRelations(ps[i].stem, ps[j].stem)) if (t !== '相克') relations.push({ a: ps[i].label + ps[i].stemName, b: ps[j].label + ps[j].stemName, type: '天干' + t });
    for (const t of branchRelations(ps[i].branch, ps[j].branch)) if (t !== '同') relations.push({ a: ps[i].label + ps[i].branchName, b: ps[j].label + ps[j].branchName, type: '地支' + t });
  }
  const an: BaziAnalysis = { elements, missing, strength, geju, yongshen, personality: personalityOf(chart, level, tenGodCounts, elements, tg), tenGodCounts, relations, liuqin: [], health: undefined as unknown as HealthResult, dayunScores: [] };
  an.liuqin = liuqinAnalysis(chart, an);
  an.health = healthAnalysis(chart, an);
  an.dayunScores = chart.dayun.map((d) => {
    const r = scorePeriod(chart, an, d.index, d.name);
    const fav = (e: Element) => (yongshen.yong.includes(e) ? '用神' : yongshen.xi.includes(e) ? '喜神' : yongshen.ji.includes(e) ? '忌神' : '闲神');
    return {
      name: d.name, startAge: d.startAge, endAge: d.endAge, startYear: d.startYear, endYear: d.endYear,
      overall: r.overall, career: r.career, wealth: r.wealth, love: r.love, health: r.health,
      phase: r.overall >= 72 ? '顺遂期' : r.overall >= 58 ? '平稳期' : '谨慎期', tags: r.tags.filter((t) => !['桃花', '红鸾', '天喜', '值太岁'].includes(t)), notes: r.notes,
      stemFavor: `${STEMS[d.index % 10]}${STEM_ELEMENT[d.index % 10]}·${d.stemTenGod}·${fav(STEM_ELEMENT[d.index % 10])}`,
      branchFavor: `${BRANCHES[d.index % 12]}${BRANCH_ELEMENT[d.index % 12]}·${d.branchTenGod}·${fav(BRANCH_ELEMENT[d.index % 12])}`,
    };
  });
  return an;
}

function computeYongshen(chart: BaziChart, score: Record<Element, number>, st: StrengthResult): YongshenResult {
  const dmEl = chart.dayMaster.element;
  const yin = generatedBy(dmEl), shi = generates(dmEl), cai = controls(dmEl), guan = controlledBy(dmEl);
  const total = ELEMENTS.reduce((s, e) => s + score[e], 0);
  const methods: YongshenMethod[] = [];

  // 扶抑
  let fy: YongshenMethod;
  if (st.level === '从强') fy = { method: '扶抑', applicable: true, yong: [dmEl], xi: [yin, shi], ji: [guan, cai], basis: '日主极旺成从强之势，宜顺其气势，喜比印与食伤泄秀，忌官杀财星逆势' };
  else if (st.level === '从弱') fy = { method: '扶抑', applicable: true, yong: [maxOf(score, [cai, guan, shi])], xi: [cai, guan, shi].filter((e) => e !== maxOf(score, [cai, guan, shi])), ji: [dmEl, yin], basis: '日主极弱无根，宜从其旺神，忌比印扶身（从格需人工复核）' };
  else if (st.level === '身弱' || (st.level === '中和' && st.ratio < 0.47)) {
    const guanHeavy = score[guan] >= score[cai] && score[guan] >= score[shi];
    fy = guanHeavy
      ? { method: '扶抑', applicable: true, yong: [yin], xi: [dmEl], ji: [cai, guan], basis: `日主偏弱，官杀（${guan}）为主要克泄，取印星${yin}化杀生身，比劫${dmEl}为喜` }
      : { method: '扶抑', applicable: true, yong: [dmEl], xi: [yin], ji: [cai, shi], basis: `日主偏弱，${score[cai] >= score[shi] ? '财星' : '食伤'}耗泄为主，取比劫${dmEl}帮身任财，印星${yin}为喜` };
  } else {
    const yinHeavy = score[yin] >= score[dmEl];
    fy = yinHeavy
      ? { method: '扶抑', applicable: true, yong: [cai], xi: [shi], ji: [yin, dmEl], basis: `日主偏旺且印星（${yin}）多，取财星${cai}制印，食伤${shi}为喜` }
      : score[guan] / total < 0.12
        ? { method: '扶抑', applicable: true, yong: [shi], xi: [cai], ji: [dmEl, yin], basis: `日主偏旺，比劫多，取食伤${shi}泄秀，财星${cai}为喜` }
        : { method: '扶抑', applicable: true, yong: [guan], xi: [cai], ji: [dmEl, yin], basis: `日主偏旺，比劫多，取官杀${guan}制身，财星${cai}生官为喜` };
  }
  methods.push(fy);

  // 调候：按《穷通宝鉴》十干分月取用
  const mb = chart.pillars[1].branch;
  const winter = [11, 0, 1].includes(mb), summer = [5, 6, 7].includes(mb);
  const thStems = TIAOHOU[chart.dayMaster.stem][mod(mb - 2, 12)];
  const thEls = uniq([...thStems].map((c) => STEM_ELEMENT[STEMS.indexOf(c as any)]));
  const MONTH_NAMES = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
  const th: YongshenMethod = {
    method: '调候', applicable: true, yong: thEls.slice(0, 1), xi: thEls.slice(1).filter((e) => e !== thEls[0]),
    ji: [controlledBy(thEls[0])].filter((e) => !thEls.includes(e)),
    basis: `《穷通宝鉴》：${MONTH_NAMES[mod(mb - 2, 12)]}${STEMS[chart.dayMaster.stem]}${dmEl}，取${[...thStems].join('、')}（${[...thStems].map((c) => STEM_ELEMENT[STEMS.indexOf(c as any)]).join('')}）${winter ? '；冬月寒冻，调候尤急' : summer ? '；夏月炎燥，调候尤急' : ''}`,
  };
  methods.push(th);

  // 通关：两行相战且都旺
  let tg: YongshenMethod = { method: '通关', applicable: false, yong: [], xi: [], ji: [], basis: '未见两行势均相战之象' };
  for (const a of ELEMENTS) {
    const b = controls(a);
    if (score[a] / total >= 0.25 && score[b] / total >= 0.25) {
      const bridge = generates(a);
      tg = { method: '通关', applicable: true, yong: [bridge], xi: [generates(bridge) === b ? b : generates(bridge)], ji: [controls(bridge)], basis: `${a}（${Math.round((score[a] / total) * 100)}%）克${b}（${Math.round((score[b] / total) * 100)}%），两强相战，取${bridge}通关（${a}生${bridge}，${bridge}生${b}）` };
      break;
    }
  }
  methods.push(tg);

  // 选择：调候急迫（金水冬生、木火土夏生）优先；扶抑与调候所取一致时从之；两强相战且不违扶抑才取通关；否则扶抑
  let chosen: YongshenMethod = fy;
  let why = '';
  const urgent = ((winter && ['金', '水'].includes(dmEl)) || (summer && ['木', '火', '土'].includes(dmEl))) && !['从强', '从弱'].includes(st.level);
  // 冬生金水、夏生木火土：调候为急，以《穷通宝鉴》所取为用；其余以扶抑为主，调候所取作喜神参考
  if (urgent && th.yong[0] && (!fy.ji.includes(th.yong[0]) || (winter ? th.yong[0] === '火' : th.yong[0] === '水'))) { chosen = th; why = '寒暖燥湿为急，先调候'; }
  else if (fy.yong[0] && fy.yong[0] === th.yong[0]) { chosen = fy; why = '扶抑与调候所取相同，取用最为可靠'; }
  else if (tg.applicable && st.level === '中和' && !fy.ji.includes(tg.yong[0])) { chosen = tg; why = '日主中和而两行相战，以通关为先'; }
  else why = tg.applicable && st.level === '中和' ? `虽有两行相战，但通关之${tg.yong[0]}为扶抑所忌，仍从扶抑` : '以日主强弱定喜忌';
  const yong = chosen.yong;
  // 克用神之五行不能为喜，只能为忌；其余方法所取若与用神不冲突，作喜神参考
  const enemy = yong[0] ? controlledBy(yong[0]) : undefined;
  const ji = uniq([...chosen.ji, ...(enemy ? [enemy] : [])]).filter((e) => !yong.includes(e));
  const xi = uniq([...chosen.xi, ...fy.yong, ...fy.xi, ...th.yong]).filter((e) => !yong.includes(e) && !ji.includes(e));
  const agree = methods.filter((m) => m.applicable && m.yong[0] === yong[0]).map((m) => m.method);
  chosen.basis += `（${why}${agree.length > 1 ? `；${agree.join('、')}均取${yong[0]}` : ''}）`;
  const summary = `取${chosen.method}法：用神${yong.join('、')}${xi.length ? '，喜' + xi.join('、') : ''}${ji.length ? '，忌' + ji.join('、') : ''}`;
  return { yong, xi, ji, chosen: chosen.method, methods, summary };
}

const uniq = <T,>(a: T[]) => [...new Set(a)];
/** 三会方 */
const SANHUI: { branches: number[]; element: Element }[] = [{ branches: [2, 3, 4], element: '木' }, { branches: [5, 6, 7], element: '火' }, { branches: [8, 9, 10], element: '金' }, { branches: [11, 0, 1], element: '水' }];
/**
 * 《穷通宝鉴》调候用神（十干 × 正月至十二月，寅至丑），按书中先后次序。
 * 已与书中各月原文逐条核对（见 packages/core/test/accuracy.test.ts 中的校对测试）。
 */
export const TIAOHOU: string[][] = [
  ['丙癸', '庚丙丁戊己', '庚壬', '癸丁庚', '癸丁庚', '丁庚癸', '庚丁壬', '庚丁丙', '庚甲丁壬癸', '庚丁丙戊', '丁庚丙', '庚丁'],
  ['丙癸', '丙癸', '癸丙戊', '癸', '癸丙', '癸丙', '丙癸己', '癸丙丁', '癸辛', '丙戊', '丙', '丙'],
  ['壬庚', '壬己', '壬甲', '壬癸庚', '壬庚', '壬庚', '壬戊', '壬癸', '甲壬', '甲戊庚壬', '壬戊己', '壬甲'],
  ['甲庚', '庚甲', '甲庚', '甲庚', '壬庚癸', '甲壬庚', '甲庚丙戊', '甲庚丙戊', '甲庚戊', '甲庚', '甲庚', '甲庚'],
  ['丙甲癸', '丙甲癸', '甲丙癸', '甲丙癸', '壬甲丙', '癸丙甲', '丙癸甲', '丙癸', '甲丙癸', '甲丙', '丙甲', '丙甲'],
  ['丙庚甲', '甲癸丙', '丙癸甲', '癸丙', '癸丙', '癸丙', '丙癸', '丙癸', '甲丙癸', '丙甲戊', '丙甲戊', '丙甲戊'],
  ['戊甲壬丙丁', '丁甲庚丙', '甲丁壬癸', '壬戊丙丁', '壬癸', '丁甲', '丁甲', '丁甲丙', '甲壬', '丁丙', '丁甲丙', '丙丁甲'],
  ['己壬庚', '壬甲', '壬甲', '壬甲癸', '壬己癸', '壬庚甲', '壬甲戊', '壬甲', '壬甲', '壬丙', '丙戊壬甲', '丙壬戊己'],
  ['庚丙戊', '戊辛庚', '甲庚', '壬辛庚癸', '癸庚辛', '辛甲', '戊丁', '甲庚', '甲丙', '戊丙庚', '戊丙', '丙丁甲'],
  ['辛丙', '庚辛', '丙辛甲', '辛', '庚辛壬癸', '庚辛', '丁', '辛丙', '辛甲壬癸', '庚辛戊丁', '丙辛', '丙丁'],
];
const round2 = (n: number) => Math.round(n * 100) / 100;
const maxOf = (s: Record<Element, number>, es: Element[]) => es.reduce((m, e) => (s[e] > s[m] ? e : m), es[0]);

const DM_TRAITS: Record<number, [string[], string]> = {
  0: [['正直', '上进', '有担当'], '甲木如参天大树，正直有原则，进取心强，富有领导气质，但有时固执、不易变通。'],
  1: [['柔韧', '细腻', '善协调'], '乙木如花草藤萝，柔中带韧，善于借力与协调，适应力强，但易多虑、依赖环境。'],
  2: [['热情', '开朗', '慷慨'], '丙火如太阳，热情开朗、乐于助人，表现欲强，但可能急躁、做事有头无尾。'],
  3: [['温和', '细心', '内敛'], '丁火如灯烛，温和细腻、思维敏锐，重情义，但情绪波动较大、容易多思。'],
  4: [['稳重', '诚信', '包容'], '戊土如高山厚土，稳重守信、包容力强，值得托付，但反应偏慢、较保守。'],
  5: [['务实', '耐心', '亲和'], '己土如田园之土，务实耐心、善于照顾他人，但心思较多、容易犹豫。'],
  6: [['果断', '刚毅', '重义气'], '庚金如刀剑钢铁，果断刚毅、讲义气，执行力强，但锋芒较露、容易伤人伤己。'],
  7: [['精致', '敏感', '有品位'], '辛金如珠玉首饰，追求精致与品位，自尊心强，但较敏感、在意他人评价。'],
  8: [['聪慧', '灵活', '有胸襟'], '壬水如江河大海，聪明灵活、视野开阔，但易随性、缺少定性。'],
  9: [['沉静', '智慧', '善思考'], '癸水如雨露，沉静内敛、富有智慧与想象力，但易多愁善感、行动力不足。'],
};
// 十神心性：[优点, 需留意, 关键词]
const TG_TRAITS: Record<TenGod, [string, string, string]> = {
  比肩: ['独立自主、自尊心强、讲平等，做事靠自己', '固执己见、不轻易妥协', '独立'],
  劫财: ['热情豪爽、好胜心强、善于交际与竞争', '冲动、花钱大方，易因朋友破财', '好胜'],
  食神: ['温和乐观、心宽有福、富才艺与品味，懂得享受生活', '安于现状、进取心不足', '乐观'],
  伤官: ['聪明敏锐、表达力与创造力强、不拘一格', '傲气、言辞锋利，不喜被管束', '才华'],
  偏财: ['慷慨大方、机灵、善抓机会、人缘广', '不拘小节、易投机、计划性不足', '机敏'],
  正财: ['踏实勤俭、务实守信、有责任感', '保守、计较得失、不爱冒险', '务实'],
  七杀: ['有魄力与威严、果敢、抗压能力强', '急躁多疑、给自己压力过大', '魄力'],
  正官: ['正直自律、守规矩、重名誉与责任', '拘谨、放不开、过于在意他人眼光', '自律'],
  偏印: ['领悟力强、思维独特、钻研冷门与专业', '孤僻多疑、兴趣多变、易虎头蛇尾', '独到'],
  正印: ['仁慈宽厚、好学有涵养、重精神追求', '依赖心、被动、行动偏慢', '宽厚'],
};
const GROUP_MUCH: Record<string, string> = {
  比劫: '比劫多：自我意识强，重朋友与义气，喜欢自己做主',
  食伤: '食伤多：表达欲强、才华外露，崇尚自由、不服约束',
  财星: '财星多：现实务实，重效率与物质回报',
  官杀: '官杀多：自我要求高、责任感重，常感压力，处事谨慎',
  印星: '印星多：思虑周全、重精神与学习，但易想多做少',
};
const GROUP_NONE: Record<string, string> = {
  比劫: '比劫弱：主见与自信需培养，凡事少帮手，宜多结交同道',
  食伤: '食伤弱：情感较内敛，不太善于自我表达与展示',
  财星: '财星弱：对金钱与物质不太敏感，理财宜多规划',
  官杀: '官杀弱：性情随性，不喜束缚，纪律与规则意识需加强',
  印星: '印星弱：多从实践中学习，少依赖他人，需注意劳逸与休养',
};
const ELEMENT_MUCH: Record<Element, string> = {
  木: '木旺（主仁）：仁厚有原则、向上心强，但易固执、不易变通',
  火: '火旺（主礼）：热情开朗、重礼貌与面子，但易急躁',
  土: '土旺（主信）：稳重守信、包容力强，但易迟缓保守',
  金: '金旺（主义）：刚断讲义气、是非分明，但言行易锋利',
  水: '水旺（主智）：聪明多谋、适应力强，但易多变、思虑过多',
};
const ELEMENT_NONE: Record<Element, string> = {
  木: '缺木：计划性与长远规划可加强',
  火: '缺火：热情不常外露，较含蓄',
  土: '缺土：耐心与稳定性可加强',
  金: '缺金：决断力稍弱，有时心太软',
  水: '缺水：灵活应变与变通可加强',
};
const DAY_BRANCH_TG: Record<TenGod, string> = {
  比肩: '在亲密关系中重平等，希望双方各自独立、互相尊重',
  劫财: '感情热烈而好胜，相处中宜少争输赢',
  食神: '对伴侣温和体贴，重视生活情趣',
  伤官: '对伴侣要求较高，说话直接，宜多注意语气',
  偏财: '感情上大方浪漫，异性缘较好',
  正财: '重家庭、务实专一，愿意为家付出',
  七杀: '感情中较强势或易遇强势的伴侣，宜互相体谅',
  正官: '重承诺与名分，感情较规矩',
  偏印: '内心有孤独感，需要个人空间，不喜被过度干涉',
  正印: '渴望被照顾与理解，重视精神契合',
};
const SHENSHA_TRAIT: Record<string, string> = {
  魁罡: '魁罡：刚毅果决、聪明有主见，不喜受制于人',
  华盖: '华盖：气质清高、喜独处，亲近艺术、哲学与玄学',
  桃花: '桃花：有魅力、人缘好，审美与社交能力强',
  驿马: '驿马：好动不喜拘束，适合在外奔走、变动中发展',
  文昌: '文昌：聪明好学，文字与表达能力好',
  将星: '将星：有领导与组织才能，能服众',
  羊刃: '羊刃：性情刚烈、敢作敢为，宜以修养化解冲动',
  天乙贵人: '天乙贵人：为人有亲和力，遇事多得人帮助',
  天德贵人: '天德贵人：心地仁慈，处事宽厚',
  月德贵人: '月德贵人：性情温和，福厚少灾',
  孤辰: '孤辰：性情独立，喜欢自己的空间',
  寡宿: '寡宿：性情独立，喜欢自己的空间',
};

function personalityOf(chart: BaziChart, level: string, tgc: Record<string, number>, elements: ElementScore[], gejuTg: TenGod): Personality {
  const dm = chart.dayMaster.stem;
  const [kw, dmText] = DM_TRAITS[dm];
  const items: PersonalityItem[] = [];
  const strengths: string[] = [], cautions: string[] = [];
  const keywords = [...kw];

  // 1. 日主本性
  items.push({ key: 'daymaster', title: '日主本性', text: dmText, basis: `日主${STEMS[dm]}${STEM_ELEMENT[dm]}` });
  strengths.push(kw.slice(0, 2).join('、'));
  const dmCaution = dmText.split('但')[1]?.replace(/^(可能|易|较)/, '').replace(/[。，]$/, '');
  if (dmCaution) cautions.push(dmCaution.split('、')[0]);

  // 2. 旺衰与气质
  const lv = level === '身强' || level === '从强' ? '强' : level === '身弱' || level === '从弱' ? '弱' : '中';
  const lvText = lv === '强'
    ? '日主偏旺，精力充沛、主见强、行动力足，遇事敢于承担；需注意刚愎自用、急于求成，宜多听他人意见。'
    : lv === '弱'
      ? '日主偏弱，心思细腻、善于观察与借力，懂得配合团队；需注意犹豫不决、易受环境影响，宜多积累自信与体力。'
      : '日主中和，性情较平衡，能进能退，处事分寸感好；需注意有时过于求稳，错过时机。';
  items.push({ key: 'strength', title: '气质与行事', text: lvText, basis: `日主${level}` });
  if (lv === '强') { strengths.push('主见强、行动力足'); cautions.push('刚愎、急进'); }
  else if (lv === '弱') { strengths.push('细腻、善于合作借力'); cautions.push('犹豫、易受影响'); }
  else strengths.push('性情平衡、分寸感好');

  // 3. 十神心性：取权重最高的两个十神
  const tgs = (Object.keys(TG_TRAITS) as TenGod[]).map((g) => ({ g, w: tgc[g] || 0 })).sort((a, b) => b.w - a.w);
  const top = tgs.filter((x) => x.w >= 0.9).slice(0, 2);
  if (top.length) {
    const txt = top.map(({ g }) => `${g}：${TG_TRAITS[g][0]}；但${TG_TRAITS[g][1]}。`).join('');
    items.push({ key: 'tengod', title: '十神心性', text: `命中${top.map((x) => x.g).join('、')}较突出。${txt}`, basis: top.map((x) => `${x.g}≈${round2(x.w)}`).join('，') + '（天干计 1，藏干按本中余气权重）' });
    for (const { g } of top) { strengths.push(TG_TRAITS[g][0].split('、').slice(0, 2).join('、')); cautions.push(TG_TRAITS[g][1].split('、')[0]); if (!keywords.includes(TG_TRAITS[g][2])) keywords.push(TG_TRAITS[g][2]); }
  }

  // 4. 十神五类的多寡
  const groups: Record<string, number> = { 比劫: 0, 食伤: 0, 财星: 0, 官杀: 0, 印星: 0 };
  for (const g of Object.keys(TG_TRAITS) as TenGod[]) groups[TEN_GOD_GROUP[g]] += tgc[g] || 0;
  const gTotal = Object.values(groups).reduce((a, b) => a + b, 0) || 1;
  const much = Object.keys(groups).filter((k) => groups[k] / gTotal >= 0.35);
  const none = Object.keys(groups).filter((k) => groups[k] / gTotal < 0.08);
  if (much.length || none.length) {
    items.push({ key: 'groups', title: '心性偏向', text: [...much.map((k) => GROUP_MUCH[k]), ...none.map((k) => GROUP_NONE[k])].join('；') + '。', basis: Object.entries(groups).map(([k, v]) => `${k}${Math.round((v / gTotal) * 100)}%`).join('，') });
  }

  // 5. 处事与能力（格局）
  items.push({ key: 'work', title: '处事风格', text: `月令取格为${gejuTg}，做事方式多带${gejuTg}的特点：${TG_TRAITS[gejuTg][0]}。`, basis: `格局取月令，对日主为${gejuTg}` });

  // 6. 人际与情感（日支）
  const dayPillar = chart.pillars[2];
  const dzTg = dayPillar.hidden[0].tenGod as TenGod;
  items.push({ key: 'relation', title: '人际与情感', text: `日支（夫妻宫，也代表内心）坐${dzTg}：${DAY_BRANCH_TG[dzTg]}。`, basis: `日支${dayPillar.branchName}，本气${dayPillar.hidden[0].name}为${dzTg}` });

  // 7. 五行偏枯与五常
  const excess = elements.filter((e) => e.percent >= 35).map((e) => ELEMENT_MUCH[e.element]);
  const lack = elements.filter((e) => e.percent === 0).map((e) => ELEMENT_NONE[e.element]);
  if (excess.length || lack.length) items.push({ key: 'wuchang', title: '五行与五常', text: [...excess, ...lack].join('；') + '。', basis: elements.map((e) => `${e.element}${e.percent}%`).join('，') });

  // 8. 神煞
  const ss = [...new Set(chart.pillars.flatMap((p) => p.shensha))].filter((x) => SHENSHA_TRAIT[x]);
  if (ss.length) items.push({ key: 'shensha', title: '神煞点缀', text: ss.map((x) => SHENSHA_TRAIT[x]).join('；') + '。神煞仅作参考，以五行十神为主。', basis: ss.join('、') });

  const text = `${dmText}${lvText}${top.length ? `命中${top.map((x) => x.g).join('、')}突出，${TG_TRAITS[top[0].g][0]}。` : ''}`;
  return { keywords: keywords.slice(0, 5), text, items, strengths: [...new Set(strengths)].slice(0, 4), cautions: [...new Set(cautions)].slice(0, 4) };
}

// ---------- 六亲 ----------
function liuqinAnalysis(chart: BaziChart, an: BaziAnalysis): LiuqinItem[] {
  const dm = chart.dayMaster.stem, dmEl = STEM_ELEMENT[dm];
  const male = chart.gender === 'male';
  const w = (g: TenGod[]) => round2(g.reduce((sum, x) => sum + (an.tenGodCounts[x] || 0), 0));
  const favOf = (e: Element): LiuqinItem['favorable'] => (an.yongshen.yong.includes(e) || an.yongshen.xi.includes(e) ? '喜' : an.yongshen.ji.includes(e) ? '忌' : '平');
  const elOfGroup = (g: string): Element => (g === '比劫' ? dmEl : g === '食伤' ? generates(dmEl) : g === '财星' ? controls(dmEl) : g === '官杀' ? controlledBy(dmEl) : generatedBy(dmEl));
  const [yearP, monthP, dayP] = chart.pillars;
  const hourP = chart.pillars[3];
  const relWithDay = (p: typeof yearP) => branchRelations(p.branch, dayP.branch).filter((x) => x !== '同');
  const amount = (x: number) => (x >= 2.2 ? '旺' : x >= 1 ? '有力' : x > 0.3 ? '偏弱' : '不显');
  const items: LiuqinItem[] = [];

  // 父母
  const yin = w(['正印', '偏印']), fa = w(['偏财']);
  const yinFav = favOf(elOfGroup('印星'));
  items.push({
    key: 'parents', title: '父母', star: `印星（母）${amount(yin)}，偏财（父）${amount(fa)}`, starWeight: yin, palace: `月柱${monthP.name}（父母宫）、年柱${yearP.name}（祖上）`, favorable: yinFav,
    text: (yin >= 1 ? '印星有力，得长辈关照与家庭教育较多，' : '印星偏弱，较早独立，凡事多靠自己，') + (yinFav === '喜' ? '印为喜用，长辈是助力，与母亲缘分较深。' : yinFav === '忌' ? '印为忌神，长辈的关心有时变成管束，宜适度保持边界。' : '与长辈关系平和。')
      + (relWithDay(monthP).includes('冲') ? '月支与日支相冲，成年后易与父母分居两地或观念不同。' : relWithDay(monthP).includes('六合') ? '月支与日支相合，与父母关系亲近。' : ''),
    basis: `印星权重 ${yin}，偏财权重 ${fa}；月支${monthP.branchName}与日支${dayP.branchName}${relWithDay(monthP).join('、') || '无冲合'}`,
  });
  // 兄弟
  const bj = w(['比肩', '劫财']);
  const bjFav = favOf(dmEl);
  items.push({
    key: 'siblings', title: '兄弟朋友', star: `比劫${amount(bj)}`, starWeight: bj, palace: `月柱${monthP.name}`, favorable: bjFav,
    text: (bj >= 2.2 ? '比劫旺，兄弟朋友多，社交圈广，' : bj >= 1 ? '比劫有力，有同辈相助，' : '比劫少，同辈助力有限，做事较独立，') + (bjFav === '喜' ? '比劫为喜用，朋友是助力，适合合作。' : bjFav === '忌' ? '比劫为忌，合伙求财宜谨慎，避免为朋友担保借贷。' : '与同辈关系平和。'),
    basis: `比劫权重 ${bj}，日主${an.strength.level}`,
  });
  // 配偶
  const spouseStars: TenGod[] = male ? ['正财', '偏财'] : ['正官', '七杀'];
  const sw = w(spouseStars);
  const spEl = elOfGroup(male ? '财星' : '官杀');
  const spFav = favOf(spEl);
  const dayRel = chart.pillars.filter((p) => p.key !== 'day').flatMap((p) => branchRelations(p.branch, dayP.branch).filter((x) => ['冲', '刑', '六合', '害'].includes(x)).map((x) => `${p.label}${x}`));
  const dayTg = dayP.hidden[0].tenGod;
  const mixed = !male && (an.tenGodCounts['正官'] || 0) >= 0.9 && (an.tenGodCounts['七杀'] || 0) >= 0.9;
  items.push({
    key: 'spouse', title: '配偶婚姻', star: `${male ? '财星' : '官杀'}${amount(sw)}`, starWeight: sw, palace: `日支${dayP.branchName}（夫妻宫，坐${dayTg}）`, favorable: spFav,
    text: (sw >= 1 ? `${male ? '妻星' : '夫星'}有力，姻缘较早到来，` : `${male ? '妻星' : '夫星'}偏弱，婚姻宜晚不宜早，多在${male ? '财星' : '官杀'}运中遇到合适对象，`)
      + (spFav === '喜' ? '配偶星为喜用，伴侣能带来助力。' : spFav === '忌' ? '配偶星为忌，相处中宜多包容、少计较。' : '')
      + (['正财', '正官', '正印', '食神'].includes(dayTg) ? `夫妻宫坐${dayTg}，伴侣较稳重顾家。` : `夫妻宫坐${dayTg}，伴侣个性较鲜明，相处需互相尊重。`)
      + (dayRel.some((x) => x.endsWith('冲')) ? '日支逢冲，婚姻中易有分离或变动，宜多沟通。' : dayRel.some((x) => x.endsWith('六合')) ? '日支逢合，夫妻感情和睦。' : dayRel.some((x) => x.endsWith('刑')) ? '日支逢刑，相处中易有小摩擦，宜多体谅。' : '')
      + (mixed ? '官杀混杂，感情选择较多，宜专一。' : ''),
    basis: `${spouseStars.join('、')}权重 ${sw}；日支本气${dayP.hidden[0].name}为${dayTg}${dayRel.length ? '；' + dayRel.join('、') : ''}`,
  });
  // 子女
  const childStars: TenGod[] = male ? ['七杀', '正官'] : ['食神', '伤官'];
  const cw = w(childStars);
  const chFav = favOf(elOfGroup(male ? '官杀' : '食伤'));
  items.push({
    key: 'children', title: '子女', star: `${male ? '官杀' : '食伤'}${amount(cw)}`, starWeight: cw, palace: hourP ? `时柱${hourP.name}（子女宫）` : '时柱未知', favorable: chFav,
    text: (cw >= 1 ? '子女星有力，子女缘较好，' : '子女星偏弱，子女缘来得较晚或子女较少，') + (chFav === '喜' ? '子女星为喜用，晚年能得子女照应。' : chFav === '忌' ? '子女星为忌，教育上宜多用心、少操心。' : '')
      + (hourP ? (relWithDay(hourP).includes('冲') ? '时支冲日支，子女长大后多在外发展。' : '') + (['长生', '冠带', '临官', '帝旺'].includes(hourP.stage) ? '时柱星运强旺，子女有出息。' : '') : '未知时辰，子女宫只作参考。'),
    basis: `${childStars.join('、')}权重 ${cw}${hourP ? `；时支${hourP.branchName}星运${hourP.stage}` : ''}`,
  });
  return items;
}

// ---------- 健康（五行脏腑，传统理论） ----------
const ORGANS: Record<Element, [string, string, string]> = {
  木: ['肝胆、筋腱、眼睛', '易有肝火、眼睛疲劳、筋骨僵硬、情绪易怒', '多食绿色蔬菜，规律作息、少熬夜，适合舒展类运动（拉伸、瑜伽）'],
  火: ['心脏、小肠、血液循环', '易有心火、失眠、口舌生疮、血压波动', '饮食清淡少辛辣，保持心态平和，午间小憩'],
  土: ['脾胃、肌肉、消化系统', '易有消化不良、腹胀、湿气重、体重波动', '三餐定时、少生冷油腻，多食黄色食物（小米、南瓜），饭后散步'],
  金: ['肺、大肠、呼吸系统、皮肤', '易有咽喉不适、皮肤干燥、过敏、便秘', '注意防燥保湿，多食白色食物（百合、梨、银耳），多做有氧运动'],
  水: ['肾、膀胱、骨骼、听力', '易有腰膝酸软、怕冷、精力不足', '注意保暖、勿过劳，适量黑色食物（黑豆、黑芝麻），早睡'],
};
function healthAnalysis(chart: BaziChart, an: BaziAnalysis): HealthResult {
  const pct: Record<Element, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  for (const e of an.elements) pct[e.element] = e.percent;
  const all: HealthItem[] = ELEMENTS.map((e) => {
    const [organs, risk, care] = ORGANS[e];
    const over = pct[controlledBy(e)];
    let level: HealthItem['level'] = '平衡', text = `${e}气适中，${organs.split('、')[0]}方面相对平稳。`;
    if (pct[e] >= 35) { level = '偏旺'; text = `${e}过旺（${pct[e]}%），${risk.replace('易有', '可能出现')}，宜疏泄。`; }
    else if (pct[e] <= 6) { level = '偏弱'; text = `${e}偏弱（${pct[e]}%），${organs}相对薄弱，${risk.replace('易有', '可能出现')}。`; }
    else if (over >= 35 && pct[e] <= 15) { level = '受克'; text = `${controlledBy(e)}旺克${e}（${controlledBy(e)}${over}%，${e}${pct[e]}%），${organs}需多加保养。`; }
    return { element: e, organs, level, text, care };
  });
  const focus = all.filter((x) => x.level !== '平衡');
  const dmEl = chart.dayMaster.element;
  const weak = ['身弱', '从弱'].includes(an.strength.level);
  const summary = (focus.length ? `需多关注：${focus.map((f) => `${f.organs.split('、')[0]}（${f.element}${f.level}）`).join('；')}。` : '五行分布较均衡，整体体质较平稳。')
    + (weak ? `日主${dmEl}偏弱，体力精力恢复较慢，宜劳逸结合。` : ['身强', '从强'].includes(an.strength.level) ? `日主${dmEl}偏旺，精力充沛，但要防止透支与上火。` : '');
  const monthB = chart.pillars[1].branch;
  const season = [2, 3, 4].includes(monthB) ? '春' : [5, 6, 7].includes(monthB) ? '夏' : [8, 9, 10].includes(monthB) ? '秋' : '冬';
  const seasons = `生于${season}季。` + (focus[0] ? `${{ 木: '春季', 火: '夏季', 土: '四季交替（每季最后十八天）', 金: '秋季', 水: '冬季' }[focus[0].element]}是${focus[0].organs.split('、')[0]}的保养关键期。` : '四季注意顺时养生即可。');
  return { focus, all, summary, seasons, disclaimer: '以上为传统五行理论的养生参考，不构成医疗诊断，身体不适请及时就医。' };
}

// ---------- 流年 / 流月 / 流日 ----------
export interface PeriodScore {
  label: string; ganzhi: string; overall: number; career: number; wealth: number; love: number; health: number;
  tags: string[]; notes: string[];
}

function scorePeriod(chart: BaziChart, an: BaziAnalysis, gzIdx: number, label: string, dayunIdx?: number): PeriodScore {
  const s = gzIdx % 10, b = gzIdx % 12;
  const dm = chart.dayMaster.stem;
  const sEl = STEM_ELEMENT[s], bEl = BRANCH_ELEMENT[b];
  const { yong, xi, ji } = an.yongshen;
  const val = (e: Element) => (yong.includes(e) ? 12 : xi.includes(e) ? 7 : ji.includes(e) ? -10 : 0);
  let overall = 62 + val(sEl) + val(bEl) * 0.8;
  const notes: string[] = [];
  const tags: string[] = [];
  const tgS = tenGod(dm, s);
  const tgB = tenGod(dm, HIDDEN_STEMS[b][0]);
  notes.push(`${STEMS[s]}${BRANCHES[b]}：天干${tgS}（${sEl}${yong.includes(sEl) ? '，用神' : xi.includes(sEl) ? '，喜神' : ji.includes(sEl) ? '，忌神' : ''}），地支${tgB}（${bEl}${yong.includes(bEl) ? '，用神' : xi.includes(bEl) ? '，喜神' : ji.includes(bEl) ? '，忌神' : ''}）`);
  const yearB = chart.pillars[0].branch, dayB = chart.pillars[2].branch;
  const relY = branchRelations(b, yearB), relD = branchRelations(b, dayB);
  let health = 70, love = 60, career = 60, wealth = 60;
  if (relY.includes('同')) { tags.push('值太岁'); overall -= 4; notes.push('与年支相同，值太岁，宜稳中求进'); }
  if (relY.includes('冲')) { tags.push('冲太岁'); overall -= 6; health -= 6; notes.push('冲年支（冲太岁），变动较多，出行与健康多留意'); }
  if (relY.includes('刑')) { tags.push('刑太岁'); overall -= 3; }
  if (relY.includes('害')) { tags.push('害太岁'); overall -= 2; }
  if (relD.includes('冲')) { tags.push('冲日支'); love -= 10; health -= 5; notes.push('冲日支（夫妻宫），感情与家庭易有波动'); }
  if (relD.includes('六合')) { tags.push('合日支'); love += 10; notes.push('合日支（夫妻宫），利感情、合作'); }
  if (dayunIdx !== undefined && dayunIdx === gzIdx) { tags.push('岁运并临'); overall -= 5; health -= 5; notes.push('流年与大运干支相同（岁运并临），吉凶都会被放大'); }
  // 与日柱：天克地冲（流年干克日干、支冲日支）、天干五合日主
  const dayS = chart.pillars[2].stem;
  if (controls(sEl) === STEM_ELEMENT[dayS] && relD.includes('冲')) { tags.push('天克地冲'); overall -= 6; health -= 6; notes.push(`${STEMS[s]}${BRANCHES[b]}与日柱${chart.pillars[2].name}天克地冲，主变动大，身体、感情与家宅都宜稳`); }
  if (stemRelations(s, dayS).includes('五合')) { tags.push('合日主'); love += 5; career += 3; notes.push(`${STEMS[s]}与日主${STEMS[dayS]}五合，人缘与机会多，也易被人事牵绊`); }
  // 冲月令：工作环境、家宅变动
  if (branchRelations(b, chart.pillars[1].branch).includes('冲')) { tags.push('冲月令'); career -= 4; notes.push('冲月柱（月令），工作环境、住所易有变动'); }
  // 与原局两支合成三合局：局之五行为喜用则吉，为忌则凶
  const natal = chart.pillars.map((p) => p.branch);
  for (const g of SANHE) {
    if (!g.branches.includes(b)) continue;
    const others = g.branches.filter((x) => x !== b);
    if (others.every((x) => natal.includes(x))) {
      const e = g.element;
      const v = yong.includes(e) || xi.includes(e) ? 6 : ji.includes(e) ? -6 : 0;
      overall += v; tags.push(`三合${e}局`);
      notes.push(`与原局${others.map((x) => BRANCHES[x]).join('')}合成${g.branches.map((x) => BRANCHES[x]).join('')}${e}局，${v > 0 ? `${e}为喜用，助力明显` : v < 0 ? `${e}为忌神，压力集中` : '影响中性'}`);
    }
  }
  // 运岁相冲：流年支冲大运支
  if (dayunIdx !== undefined && branchRelations(b, dayunIdx % 12).includes('冲')) { tags.push('岁运相冲'); overall -= 4; notes.push('流年冲大运，运势起伏较大，重大决定宜多斟酌'); }
  // 日柱空亡：吉凶减力
  if (chart.kongwang.day.includes(BRANCHES[b])) { tags.push('空亡'); overall = 62 + (overall - 62) * 0.7; notes.push(`${BRANCHES[b]}落日柱空亡，吉凶都打折扣，事多虚而不实，宜务实`); }
  const grpS = TEN_GOD_GROUP[tgS], grpB = TEN_GOD_GROUP[tgB];
  const has = (g: string) => grpS === g || grpB === g;
  const strong = ['身强', '从强'].includes(an.strength.level);
  if (has('官杀')) { career += strong ? 12 : -2; notes.push(strong ? '官杀到位，身强能任，利升职、担责' : '官杀到位，压力较大，量力而行'); }
  if (has('印星')) { career += strong ? 2 : 8; health += strong ? 0 : 5; }
  if (has('财星')) { wealth += strong ? 15 : 3; if (chart.gender === 'male') love += 8; notes.push(strong ? '财星到位，身强能任财，利求财' : '财星到位，但身弱财多，宜稳健理财'); }
  if (has('食伤')) { wealth += 4; career += strong ? 6 : -2; if (chart.gender === 'female') love += 3; }
  if (has('比劫')) { wealth -= strong ? 10 : -2; notes.push(strong ? '比劫到位，竞争与支出增多，谨防破财' : '比劫帮身，利合作与朋友助力'); }
  if (chart.gender === 'female' && has('官杀')) love += 8;
  const taohua = [9, 3, 6, 0][['水', '火', '金', '木'].indexOf(sanheEl(yearB))];
  if (b === taohua || b === [9, 3, 6, 0][['水', '火', '金', '木'].indexOf(sanheEl(dayB))]) { love += 8; tags.push('桃花'); }
  if (mod(3 - yearB, 12) === b) { love += 10; tags.push('红鸾'); }
  if (mod(9 - yearB, 12) === b) { love += 6; tags.push('天喜'); }
  const adj = (overall - 62) * 0.5;
  return {
    label, ganzhi: ganzhiName(gzIdx), overall: clamp(overall), career: clamp(career + adj), wealth: clamp(wealth + adj), love: clamp(love + adj * 0.5), health: clamp(health + adj * 0.5),
    tags, notes,
  };
}
const sanheEl = (b: number) => (([8, 0, 4].includes(b) ? '水' : [2, 6, 10].includes(b) ? '火' : [5, 9, 1].includes(b) ? '金' : '木'));
const clamp = (n: number) => Math.max(20, Math.min(98, Math.round(n)));

export function dayunAt(chart: BaziChart, year: number) {
  return chart.dayun.find((d) => year >= d.startYear && year <= d.endYear);
}

/** 流年评分 */
export function liunian(chart: BaziChart, an: BaziAnalysis, year: number): PeriodScore & { year: number; age: number; dayun?: string } {
  const idx = mod(year - 4, 60);
  const dy = dayunAt(chart, year);
  const birthYear = Number(chart.solar.text.slice(0, 4));
  return { ...scorePeriod(chart, an, idx, `${year}年`, dy?.index), year, age: year - birthYear + 1, dayun: dy?.name };
}
/** 人生运势曲线 */
export function lifeCurve(chart: BaziChart, an: BaziAnalysis, years = 90) {
  const birthYear = Number(chart.solar.text.slice(0, 4));
  return Array.from({ length: years }, (_, i) => {
    const r = liunian(chart, an, birthYear + i);
    return { year: r.year, age: r.age, ganzhi: r.ganzhi, overall: r.overall, career: r.career, wealth: r.wealth, love: r.love, health: r.health };
  });
}
/** 流月（以节为界的 12 个月） */
export function liuyue(chart: BaziChart, an: BaziAnalysis, year: number) {
  const yStem = mod(year - 4, 10);
  return Array.from({ length: 12 }, (_, i) => {
    const branch = mod(i + 2, 12);
    const stem = monthStem(yStem, i);
    const idx = (() => { for (let k = 0; k < 60; k++) if (k % 10 === stem && k % 12 === branch) return k; return 0; })();
    const jie = solarTerm(i === 11 ? year + 1 : year, mod(315 + i * 30, 360));
    const start = new Date(jie.utcMs + 8 * 3600000);
    return { ...scorePeriod(chart, an, idx, `${BRANCHES[branch]}月`), month: i + 1, startDate: start.toISOString().slice(0, 10) };
  });
}
/** 每日运势 */
export function dailyFortune(chart: BaziChart, an: BaziAnalysis, y: number, m: number, d: number) {
  const jdn = jdnFromYmd(y, m, d);
  const idx = dayGanzhiIndex(jdn);
  const r = scorePeriod(chart, an, idx, `${y}-${m}-${d}`);
  const luckyEl = an.yongshen.yong[0] || an.yongshen.xi[0] || '土';
  // 个人吉时：时支五行为喜用、为天乙贵人者吉；冲日支（夫妻宫）、冲当天日支（日破）者避
  const { yong, xi, ji } = an.yongshen;
  const dm = chart.dayMaster.stem, dayB = chart.pillars[2].branch, todayB = idx % 12;
  const GUI: number[][] = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [6, 2], [6, 2], [3, 5], [3, 5]];
  const hours = Array.from({ length: 12 }, (_, hb) => {
    const e = BRANCH_ELEMENT[hb];
    let sc = yong.includes(e) ? 3 : xi.includes(e) ? 2 : ji.includes(e) ? -2 : 0;
    const why: string[] = [];
    if (yong.includes(e) || xi.includes(e)) why.push(`${e}为${yong.includes(e) ? '用神' : '喜神'}`);
    if (GUI[dm].includes(hb)) { sc += 3; why.push('天乙贵人'); }
    if (branchRelations(hb, dayB).includes('冲')) { sc -= 3; why.push('冲日支'); }
    if (branchRelations(hb, todayB).includes('冲')) { sc -= 2; why.push('冲当日'); }
    if (branchRelations(hb, dayB).includes('六合')) { sc += 1; why.push('合日支'); }
    const start = (hb * 2 + 23) % 24;
    return { branch: BRANCHES[hb], range: `${String(start).padStart(2, '0')}–${String((start + 2) % 24).padStart(2, '0')}`, score: sc, why };
  });
  const sorted = [...hours].sort((a, b) => b.score - a.score);
  return {
    ...r, date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    lucky: { element: luckyEl, colors: ELEMENT_COLOR[luckyEl], direction: ELEMENT_DIRECTION[luckyEl], numbers: ELEMENT_NUMBER[luckyEl] },
    nayin: nayin(idx),
    hours: { good: sorted.filter((h) => h.score >= 3).slice(0, 3), avoid: sorted.filter((h) => h.score <= -3).slice(-2) },
  };
}
export { ganzhiName };
