// 风水：二十四山、八宅（命卦、宅卦、游年八星）、玄空飞星（运盘、山星、向星、流年飞星）、阴宅坐向
import { mod } from './constants';
import { solarTerm } from './calendar';

export const MOUNTAINS = ['子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳', '丙', '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥', '壬'];
/** 二十四山阴阳（按三元龙：地元、天元、人元） */
const MOUNTAIN_YANG: Record<string, boolean> = {
  壬: true, 子: false, 癸: false, 丑: false, 艮: true, 寅: true, 甲: true, 卯: false, 乙: false, 辰: false, 巽: true, 巳: true,
  丙: true, 午: false, 丁: false, 未: false, 坤: true, 申: true, 庚: true, 酉: false, 辛: false, 戌: false, 乾: true, 亥: true,
};
export const PALACES = ['坎', '艮', '震', '巽', '离', '坤', '兑', '乾'] as const;
export const PALACE_DIR: Record<string, string> = { 坎: '北', 艮: '东北', 震: '东', 巽: '东南', 离: '南', 坤: '西南', 兑: '西', 乾: '西北', 中: '中宫' };
/** 洛书数 → 宫 */
const LUOSHU: Record<number, string> = { 1: '坎', 2: '坤', 3: '震', 4: '巽', 5: '中', 6: '乾', 7: '兑', 8: '艮', 9: '离' };
const PALACE_NUM: Record<string, number> = { 坎: 1, 坤: 2, 震: 3, 巽: 4, 中: 5, 乾: 6, 兑: 7, 艮: 8, 离: 9 };
/** 宫内三山（地元、天元、人元） */
const PALACE_MOUNTAINS: Record<string, string[]> = { 坎: ['壬', '子', '癸'], 艮: ['丑', '艮', '寅'], 震: ['甲', '卯', '乙'], 巽: ['辰', '巽', '巳'], 离: ['丙', '午', '丁'], 坤: ['未', '坤', '申'], 兑: ['庚', '酉', '辛'], 乾: ['戌', '乾', '亥'] };
/** 飞星顺序：中→乾→兑→艮→离→坎→坤→震→巽 */
const FLIGHT = ['中', '乾', '兑', '艮', '离', '坎', '坤', '震', '巽'];

/** 方位度数（0=正北，顺时针）→ 二十四山 */
export function mountainOf(deg: number) {
  const d = mod(deg, 360);
  const i = Math.floor(mod(d + 7.5, 360) / 15);
  const name = MOUNTAINS[i];
  const palace = Object.keys(PALACE_MOUNTAINS).find((p) => PALACE_MOUNTAINS[p].includes(name))!;
  const yuan = ['地元', '天元', '人元'][PALACE_MOUNTAINS[palace].indexOf(name)];
  const center = i * 15;
  const offset = ((d - center + 540) % 360) - 180;
  return { name, palace, yuan, yang: MOUNTAIN_YANG[name], center, offset: Math.round(offset * 10) / 10, kongwangWarning: Math.abs(offset) > 6 ? '接近两山交界（空亡线/出卦），建议复测' : '' };
}

// ---------- 八宅 ----------
export const BAZHAI_STARS = ['生气', '天医', '延年', '伏位', '绝命', '五鬼', '六煞', '祸害'] as const;
const STAR_LUCK: Record<string, '大吉' | '吉' | '凶' | '大凶'> = { 生气: '大吉', 天医: '吉', 延年: '吉', 伏位: '吉', 绝命: '大凶', 五鬼: '大凶', 六煞: '凶', 祸害: '凶' };
const STAR_DESC: Record<string, string> = {
  生气: '主活力、事业与财运，宜作大门、主卧、书房', 天医: '主健康与贵人，宜作卧室、厨房灶口朝向', 延年: '主人际、婚姻与稳定，宜作卧室、客厅', 伏位: '主平稳与安宁，宜作卧室、书房、神位',
  绝命: '主重大不利，宜作卫生间、储物间压制', 五鬼: '主是非、口舌与意外，宜作卫生间、杂物间', 六煞: '主感情与桃花纠纷，宜作卫生间、洗衣房', 祸害: '主小病与口舌，宜作储物间、卫生间',
};
// 宅（命）卦 → [生气, 天医, 延年, 伏位, 绝命, 五鬼, 六煞, 祸害] 所在宫
export const YOUNIAN: Record<string, string[]> = {
  坎: ['巽', '震', '离', '坎', '坤', '艮', '乾', '兑'], 离: ['震', '巽', '坎', '离', '乾', '兑', '坤', '艮'],
  震: ['离', '坎', '巽', '震', '兑', '乾', '艮', '坤'], 巽: ['坎', '离', '震', '巽', '艮', '坤', '兑', '乾'],
  乾: ['兑', '艮', '坤', '乾', '离', '震', '坎', '巽'], 坤: ['艮', '兑', '乾', '坤', '坎', '巽', '离', '震'],
  艮: ['坤', '乾', '兑', '艮', '巽', '坎', '震', '离'], 兑: ['乾', '坤', '艮', '兑', '震', '离', '巽', '坎'],
};
const EAST_GROUP = new Set(['坎', '离', '震', '巽']);

/** 命卦（以立春为年界的出生年） */
export function lifeGua(birthYear: number, gender: 'male' | 'female') {
  const yy = birthYear % 100;
  let n: number;
  if (birthYear < 2000) n = gender === 'male' ? (100 - yy) % 9 : (yy - 4) % 9;
  else n = gender === 'male' ? (99 - yy) % 9 : (yy + 6) % 9;
  if (n <= 0) n += 9;
  let gua = LUOSHU[n];
  if (n === 5) gua = gender === 'male' ? '坤' : '艮';
  return { number: n, gua, group: EAST_GROUP.has(gua) ? '东四命' : '西四命' };
}
/** 出生公历日期是否在当年立春前 */
export function guaYearOf(y: number, m: number, d: number) {
  const lc = solarTerm(y, 315);
  const birthMs = Date.UTC(y, m - 1, d, 4);
  return birthMs < lc.utcMs ? y - 1 : y;
}

export function bazhai(sittingDeg: number, person?: { gua: string }) {
  const sit = mountainOf(sittingDeg);
  const houseGua = sit.palace;
  const stars = YOUNIAN[houseGua];
  const directions = PALACES.map((p) => {
    const star = BAZHAI_STARS[stars.indexOf(p)];
    const personal = person ? BAZHAI_STARS[YOUNIAN[person.gua].indexOf(p)] : undefined;
    return { palace: p, direction: PALACE_DIR[p], star, luck: STAR_LUCK[star], desc: STAR_DESC[star], personalStar: personal, personalLuck: personal ? STAR_LUCK[personal] : undefined };
  });
  const houseGroup = EAST_GROUP.has(houseGua) ? '东四宅' : '西四宅';
  const match = person ? (EAST_GROUP.has(person.gua) === EAST_GROUP.has(houseGua) ? '宅命相配' : '宅命不配，可通过床位、灶向、门向调整') : undefined;
  return { sitting: sit, facing: mountainOf(sittingDeg + 180), houseGua: houseGua + '宅', houseGroup, match, directions };
}

// ---------- 玄空飞星 ----------
export function periodOf(year: number) {
  const p = Math.floor(mod(year - 1864, 180) / 20) + 1;
  return p;
}
function fly(center: number, forward: boolean): Record<string, number> {
  const res: Record<string, number> = {};
  FLIGHT.forEach((pal, i) => { res[pal] = mod(center - 1 + (forward ? i : -i), 9) + 1; });
  return res;
}
/** 年飞星：2024 三碧入中，逐年递减（以立春换年） */
export const annualStar = (year: number) => mod(3 - (year - 2024) - 1, 9) + 1;
export const STAR_NAMES: Record<number, string> = { 1: '一白贪狼', 2: '二黑巨门', 3: '三碧禄存', 4: '四绿文曲', 5: '五黄廉贞', 6: '六白武曲', 7: '七赤破军', 8: '八白左辅', 9: '九紫右弼' };

// 替卦诀（《沈氏玄空学》）：子癸甲申贪狼一，壬卯乙未坤巨门二，乾亥辰巽巳戌武曲六，酉辛丑艮丙破军七，寅午庚丁右弼九
export const TI_STAR: Record<string, number> = {
  子: 1, 癸: 1, 甲: 1, 申: 1, 壬: 2, 卯: 2, 乙: 2, 未: 2, 坤: 2, 乾: 6, 亥: 6, 辰: 6, 巽: 6, 巳: 6, 戌: 6, 酉: 7, 辛: 7, 丑: 7, 艮: 7, 丙: 7, 寅: 9, 午: 9, 庚: 9, 丁: 9,
};
/**
 * 玄空飞星。replacement=true 时用替卦：山、向两盘的起星按替卦诀换成替星（阴阳顺逆仍按原星所在宫同元龙之山）。
 * 兼向（偏离本山中线超过 4.5°）时通常用替卦。
 */
export function flyingStars(sittingDeg: number, period: number, year?: number, replacement = false) {
  const sit = mountainOf(sittingDeg), face = mountainOf(sittingDeg + 180);
  const yun = fly(period, true);
  const dir = (star: number, own: { palace: string; yuan: string; yang: boolean }) => {
    if (star === 5) return own.yang;
    const pal = LUOSHU[star];
    const m = PALACE_MOUNTAINS[pal][['地元', '天元', '人元'].indexOf(own.yuan)];
    return MOUNTAIN_YANG[m];
  };
  const tiOf = (star: number, own: { name: string; palace: string; yuan: string }) => {
    if (!replacement) return star;
    const m = star === 5 ? own.name : PALACE_MOUNTAINS[LUOSHU[star]][['地元', '天元', '人元'].indexOf(own.yuan)];
    return TI_STAR[m] ?? star;
  };
  const shanStart = yun[sit.palace], xiangStart = yun[face.palace];
  const shan = fly(tiOf(shanStart, sit), dir(shanStart, sit));
  const xiang = fly(tiOf(xiangStart, face), dir(xiangStart, face));
  const annual = year ? fly(annualStar(year), true) : undefined;
  const palaces = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'].map((p) => ({
    palace: p, direction: PALACE_DIR[p], yun: yun[p], shan: shan[p], xiang: xiang[p], annual: annual?.[p],
    advice: palaceAdvice(shan[p], xiang[p], annual?.[p], period, p),
  }));
  let pattern = '';
  const wang = period;
  if (shan[sit.palace] === wang && xiang[face.palace] === wang) pattern = '旺山旺向';
  else if (shan[face.palace] === wang && xiang[sit.palace] === wang) pattern = '上山下水';
  else if (shan[face.palace] === wang && xiang[face.palace] === wang) pattern = '双星到向';
  else if (shan[sit.palace] === wang && xiang[sit.palace] === wang) pattern = '双星到坐';
  // 全局格局：伏吟、反吟、合十、连珠三般卦、父母三般卦
  const outer = ['巽', '离', '坤', '震', '兑', '艮', '坎', '乾'];
  const patterns: { name: string; tone: 'good' | 'bad'; text: string }[] = [];
  for (const [label, g] of [['山星', shan], ['向星', xiang]] as [string, Record<string, number>][]) {
    if (outer.every((p) => g[p] === PALACE_NUM[p])) patterns.push({ name: `${label}伏吟`, tone: 'bad', text: `五黄入中顺飞，${label}与洛书原数相同（伏吟），${label === '山星' ? '主人丁健康' : '主财运'}停滞反复` });
    if (outer.every((p) => g[p] + PALACE_NUM[p] === 10)) patterns.push({ name: `${label}反吟`, tone: 'bad', text: `五黄入中逆飞，${label}与洛书原数对冲（反吟），${label === '山星' ? '主人丁健康' : '主财运'}起落大` });
    if (outer.every((p) => g[p] + yun[p] === 10)) patterns.push({ name: `${label}合十`, tone: 'good', text: `${label}与运星各宫合十，气运相通，${label === '山星' ? '利人丁' : '利财运'}` });
  }
  const sorted = (p: string) => [yun[p], shan[p], xiang[p]].sort((a, b) => a - b);
  if (outer.every((p) => { const [a, b, c] = sorted(p); const k = `${a}${b}${c}`; return (b === a + 1 && c === b + 1) || k === '189' || k === '129'; })) patterns.push({ name: '连珠三般卦', tone: 'good', text: '各宫运、山、向三星相连（如一二三），气运连贯，主旺丁旺财、绵延长久' });
  if (outer.every((p) => { const [a, b, c] = sorted(p); return (b - a === 3 && c - b === 3); })) patterns.push({ name: '父母三般卦', tone: 'good', text: '各宫运、山、向三星为一四七、二五八或三六九，三元通气，主福泽长久' });
  return {
    sitting: sit, facing: face, period, periodName: `${period}运`, chart: palaces, pattern: pattern || '一般格局', patterns,
    annualCenter: year ? STAR_NAMES[annualStar(year)] : undefined,
    annualAlerts: annual ? (['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'] as const).filter((p) => [2, 3, 5, 7].includes(annual[p])).map((p) => `${PALACE_DIR[p]}（${p}宫）流年${STAR_NAMES[annual[p]]}：${ANNUAL_TEXT[annual[p]][1]}`) : [],
    note: replacement ? '替卦：山、向起星按替卦诀换为替星，飞行顺逆仍依原星；五黄到山向时以本山替星（各派有异）' : '下卦（正向飞星）；兼向超过 4.5° 时宜参看替卦盘',
    replacement, jianxiang: Math.abs(face.offset) > 4.5,
    starts: { shan: tiOf(shanStart, sit), xiang: tiOf(xiangStart, face), shanOriginal: shanStart, xiangOriginal: xiangStart },
    luoshu: PALACE_NUM,
  };
}


// ---------- 宫位建议 ----------
export type StarStatus = '当旺' | '生气' | '退气' | '衰死' | '五黄';
export function starStatus(star: number, period: number): StarStatus {
  if (star === period) return '当旺';
  if (star === 5) return '五黄';
  if (star === (period % 9) + 1 || star === ((period + 1) % 9) + 1) return '生气';
  if (star === ((period + 7) % 9) + 1) return '退气';
  return '衰死';
}
// [含义, 化解或用法]（传统建议）
const ANNUAL_TEXT: Record<number, [string, string]> = {
  1: ['一白：利文职、人缘与桃花', '宜作书房或会客区'],
  2: ['二黑病符：主病痛、身体不适', '宜保持安静，少动土；传统用金属摆件（如铜葫芦）化解'],
  3: ['三碧是非：主口舌、争执、官非', '不宜作会议、谈判区；传统以红色或灯光（火）化解'],
  4: ['四绿文昌：利学业、考试与创作', '宜放书桌、学习区'],
  5: ['五黄：最凶之星，主意外、病灾、破财', '当年忌动土、装修、钉钉打孔；保持安静，传统用金属摆件化解，少用红黄色'],
  6: ['六白：利偏财、贵人与权威', '宜作办公、决策区'],
  7: ['七赤：主口舌、防盗、破耗', '门窗注意安全；传统以蓝色或水（如鱼缸）化解'],
  8: ['八白：主正财、置业（九运为退气，仍属吉）', '宜保持整洁，可作储物、收纳区'],
  9: ['九紫：九运当旺，主喜庆、名声、红运', '宜多用、多动，适合主要活动区'],
};
/**
 * 星曜组合断语（玄空：《紫白诀》《飞星赋》及通行说法）。吉凶随星的旺衰而变：当令则吉者更吉、凶者减轻，失令则反之。
 * key 为两星由小到大。
 */
const COMBO: Record<string, [tone: 'good' | 'bad' | 'neutral', text: string]> = {
  '1-4': ['good', '一四同宫：利文昌、考试与升迁（《紫白诀》：四一同宫，准发科名之显）'],
  '1-6': ['good', '一六共宗：金水相生，利官贵、文武兼备'],
  '1-7': ['neutral', '一七金水多情：利交际口才；失令时防桃花纠纷'],
  '1-9': ['neutral', '一九合十、水火既济：当令则通达，失令则防心肾不调'],
  '2-3': ['bad', '二三斗牛煞：主口舌、争执、官非'],
  '2-5': ['bad', '二五交加：主病灾、损主（《紫白诀》：二五交加，罹死亡并生疾病）'],
  '2-7': ['bad', '二七合火（先天火数）：防火灾，注意心血管'],
  '2-8': ['neutral', '二八合十：土星相会，利田产；二黑失令时仍防病'],
  '2-9': ['bad', '九紫生二黑：病符得火生，防病情加重'],
  '3-7': ['bad', '三七叠临：防盗劫、官非（《紫白诀》：三七叠临，盗劫更见官灾）'],
  '3-8': ['neutral', '三八为朋：木克土，防小儿与脾胃'],
  '4-9': ['good', '四九为友：木火通明，利文才、名声'],
  '5-9': ['bad', '五黄遇九紫：火生土，灾病加重，此宫尤忌动土'],
  '6-7': ['bad', '六七交剑煞：主争斗、口角、破财，防刀伤'],
  '6-8': ['good', '六八：利武职、权贵与财富（通行说法：六八武科发迹）'],
  '6-9': ['bad', '九六火烧天门：防长辈健康、头部与肺部'],
  '7-9': ['bad', '九七合辙：防火灾（《紫白诀》：九七合辙，常招回禄之灾）'],
  '8-9': ['good', '八九：主喜庆、婚嫁、置业'],
};
const TIMELY = (s: StarStatus) => s === '当旺' || s === '生气';
/** 一宫之内两星的组合断语；pair 注明是山向两星，还是与流年星叠加 */
export function starCombos(shan: number, xiang: number, annual: number | undefined, period: number) {
  const out: { pair: string; stars: [number, number]; tone: 'good' | 'bad' | 'neutral'; text: string }[] = [];
  const seen = new Set<string>();
  const add = (pair: string, a: number, b: number) => {
    if (a === b) return;
    const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
    if (seen.has(key)) return; // 同一组合只说一次
    seen.add(key);
    const c = COMBO[key];
    const timely = TIMELY(starStatus(a, period)) && TIMELY(starStatus(b, period));
    if (c) {
      let [tone, text] = c;
      if (tone === 'bad' && timely) text += '（两星当令，凶性减轻）';
      if (tone === 'good' && !timely && !(TIMELY(starStatus(a, period)) || TIMELY(starStatus(b, period)))) { text += '（两星失令，吉性减弱）'; tone = 'neutral'; }
      out.push({ pair, stars: [a, b], tone, text });
    } else if (a === 5 || b === 5) out.push({ pair, stars: [a, b], tone: 'bad', text: `五黄同宫（${STAR_NAMES[a === 5 ? b : a]}）：此宫宜静，忌动土、装修` });
  };
  add('山向', shan, xiang);
  if (annual) { add('流年与向星', xiang, annual); add('流年与山星', shan, annual); }
  return out;
}
function palaceAdvice(shan: number, xiang: number, annual: number | undefined, period: number, palace: string) {
  const ss = starStatus(shan, period), xs = starStatus(xiang, period);
  const tips: string[] = [];
  if (palace !== '中') {
    if (xs === '当旺' || xs === '生气') tips.push(`向星${xiang}${xs}，主财气：宜开门窗、多走动，可放活水或作客厅。`);
    else if (xs === '五黄') tips.push(`向星五黄：此方宜静，不宜开门、放水或频繁走动。`);
    else tips.push(`向星${xiang}${xs}：财气较弱，宜安静，不宜作大门或放水。`);
    if (ss === '当旺' || ss === '生气') tips.push(`山星${shan}${ss}，主人丁健康：宜作卧室，可放高大稳重的家具。`);
    else if (ss === '五黄') tips.push('山星五黄：不宜作主卧，宜保持整洁安静。');
    else tips.push(`山星${shan}${ss}：不宜堆放高大重物，作卧室时注意作息。`);
  } else tips.push('中宫宜保持开阔整洁，不宜堆放杂物或设厨卫。');
  if (annual) tips.push(`流年${STAR_NAMES[annual]}——${ANNUAL_TEXT[annual][0]}；${ANNUAL_TEXT[annual][1]}。`);
  const combos = palace === '中' ? [] : starCombos(shan, xiang, annual, period);
  for (const c of combos) tips.push(`${c.pair}组合 ${c.stars.join('、')}：${c.text}`);
  const good = (xs === '当旺' || xs === '生气' ? 1 : 0) + (ss === '当旺' || ss === '生气' ? 1 : 0) - (annual && [2, 3, 5, 7].includes(annual) ? 1 : 0)
    + combos.filter((c) => c.tone === 'good').length * 0.5 - combos.filter((c) => c.tone === 'bad').length;
  return { shanStatus: ss, xiangStatus: xs, level: good >= 2 ? '吉' : good <= -1 ? '注意' : '平', tips, combos };
}
