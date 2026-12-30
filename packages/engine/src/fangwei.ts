// 当年吉凶方位（太岁、岁破、三煞、戊己都天、灸退、岁德、流年与流月紫白飞星）与地理五诀（龙、穴、砂、水、向）图解
// 年份指干支年（以立春换年）：如 2026 年指 2026 年立春至 2027 年立春前。各派取用略有不同，仅供参考。
import { BRANCHES, STEMS, mod } from './constants';
import { PALACE_DIR, STAR_NAMES, annualStar, mountainOf } from './fengshui';
import { solarTerm, yearGanzhiIndexAt } from './calendar';

/** 当前所属的干支年（立春前仍算上一年） */
export const fangweiYearNow = (ms = Date.now()) => yearGanzhiIndexAt(ms).year;
const cnDate = (utcMs: number) => { const d = new Date(utcMs + 8 * 3600000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`; };
/** 干支年的起止：立春到次年立春 */
export function ganzhiYearRange(year: number) {
  return { start: cnDate(solarTerm(year, 315).utcMs), end: cnDate(solarTerm(year + 1, 315).utcMs - 86400000) };
}

const FLIGHT = ['中', '乾', '兑', '艮', '离', '坎', '坤', '震', '巽'];
const PALACE_MOUNTAINS: Record<string, string[]> = { 坎: ['壬', '子', '癸'], 艮: ['丑', '艮', '寅'], 震: ['甲', '卯', '乙'], 巽: ['辰', '巽', '巳'], 离: ['丙', '午', '丁'], 坤: ['未', '坤', '申'], 兑: ['庚', '酉', '辛'], 乾: ['戌', '乾', '亥'] };
const SANHE_OF: Record<string, '水' | '火' | '金' | '木'> = { 申: '水', 子: '水', 辰: '水', 寅: '火', 午: '火', 戌: '火', 巳: '金', 酉: '金', 丑: '金', 亥: '木', 卯: '木', 未: '木' };
/** 三煞：劫煞、灾煞、岁煞（申子辰煞南，寅午戌煞北，巳酉丑煞东，亥卯未煞西） */
const SANSHA3: Record<string, [string, string, string]> = { 水: ['巳', '午', '未'], 火: ['亥', '子', '丑'], 金: ['寅', '卯', '辰'], 木: ['申', '酉', '戌'] };
const SANSHA_FULL: Record<string, string[]> = { 水: ['巳', '丙', '午', '丁', '未'], 火: ['亥', '壬', '子', '癸', '丑'], 金: ['寅', '甲', '卯', '乙', '辰'], 木: ['申', '庚', '酉', '辛', '戌'] };
const SANSHA_DIR: Record<string, string> = { 水: '南', 火: '北', 金: '东', 木: '西' };
const STAR_TONE: Record<number, { tone: '吉' | '凶' | '平'; text: string }> = {
  1: { tone: '吉', text: '主文职、人缘、喜事，宜书房、会客' },
  2: { tone: '凶', text: '病符星，主病痛，忌动土，宜保持安静' },
  3: { tone: '凶', text: '是非星，主口舌争执、官非，不宜作谈判、会议区' },
  4: { tone: '吉', text: '文昌星，利学业、考试、文书' },
  5: { tone: '凶', text: '最凶之星，忌动土、修造、开门、安床' },
  6: { tone: '吉', text: '主权职、贵人、偏财' },
  7: { tone: '凶', text: '主破财、盗劫、口舌（九运为退气）' },
  8: { tone: '吉', text: '主正财、置业，九运虽退仍主稳定' },
  9: { tone: '吉', text: '主喜庆、姻缘、名声，九运当旺' },
};
const palaceOf = (m: string) => Object.keys(PALACE_MOUNTAINS).find((p) => PALACE_MOUNTAINS[p].includes(m))!;
/** 灸退：年三合局的死位（申子辰在卯，寅午戌在酉，巳酉丑在子，亥卯未在午） */
const JIUTUI: Record<string, string> = { 水: '卯', 火: '酉', 金: '子', 木: '午' };
/** 岁德：阳干年取本干，阴干年取所合之阳干 */
const SUIDE = ['甲', '庚', '丙', '壬', '戊', '甲', '庚', '丙', '壬', '戊'];
/** 戊己都天：以五虎遁从寅月起遁，遁得戊、己所临的地支 */
function wujiDutian(stemIdx: number) {
  const s0 = mod((stemIdx % 5) * 2 + 2, 10);
  const out: string[] = [];
  for (let i = 0; i < 10; i++) { const s = mod(s0 + i, 10); if (s === 4 || s === 5) out.push(BRANCHES[mod(2 + i, 12)]); }
  return out;
}
/** 各星化解与宜忌（传统做法，仅供参考） */
const STAR_ADVICE: Record<number, string> = {
  1: '宜作书房、会客，宜放水种植物', 2: '宜静，忌动土；传统挂铜葫芦或放六帝钱化病', 3: '忌争吵，传统用红色、灯光化是非', 4: '宜读书、文书，放文昌塔或四支富贵竹',
  5: '大忌动土、修造、开门、安床、修坟；传统挂铜铃、放六帝钱或铜器化煞', 6: '宜放金属摆件、办公、谈事', 7: '防盗、防破财，传统放蓝色或水养植物', 8: '宜置业、储物、放财位摆件', 9: '宜喜庆事、婚嫁布置，可用红色、灯光催旺',
};

/** 流月紫白：子午卯酉年正月八白入中，辰戌丑未年五黄入中，寅申巳亥年二黑入中，逐月逆退一位 */
export function monthlyStars(year: number) {
  const yb = mod(year - 4, 12);
  const c0 = [0, 6, 3, 9].includes(yb) ? 8 : [4, 10, 1, 7].includes(yb) ? 5 : 2;
  return Array.from({ length: 12 }, (_, m) => {
    const center = mod(c0 - 1 - m, 9) + 1;
    const stars: Record<string, number> = {};
    FLIGHT.forEach((p, i) => { stars[p] = mod(center - 1 + i, 9) + 1; });
    const at = (n: number) => FLIGHT.find((p) => stars[p] === n)!;
    const branch = BRANCHES[mod(m + 2, 12)];
    const term = solarTerm(m === 11 ? year + 1 : year, mod(315 + m * 30, 360));
    const ju = SANHE_OF[branch];
    return {
      index: m, branch, name: `${['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'][m]}月（${branch}月）`, start: cnDate(term.utcMs), startTerm: term.name,
      center, centerName: STAR_NAMES[center], stars,
      wuhuang: at(5), erhei: at(2), yuepo: BRANCHES[mod(m + 2 + 6, 12)], sansha: { dir: SANSHA_DIR[ju], mountains: SANSHA_FULL[ju] },
    };
  });
}

/** 当年吉凶方位；给了向首度数时，另判断此坐向当年是否犯太岁、岁破、三煞、五黄 */
export function annualFangwei(year: number, facingDeg?: number) {
  const yb = BRANCHES[mod(year - 4, 12)], ys = STEMS[mod(year - 4, 10)];
  const po = BRANCHES[mod(year - 4 + 6, 12)];
  const ju = SANHE_OF[yb];
  const [jie, zai, sui] = SANSHA3[ju];
  const center = annualStar(year);
  const stars: Record<string, number> = {};
  FLIGHT.forEach((p, i) => { stars[p] = mod(center - 1 + i, 9) + 1; });
  const palaceOfStar = (n: number) => FLIGHT.find((p) => stars[p] === n)!;
  const p5 = palaceOfStar(5), p2 = palaceOfStar(2);
  const si = mod(year - 4, 10);
  const dutian = wujiDutian(si);
  const jiutui = JIUTUI[ju];
  const suide = SUIDE[si];
  type Sha = { name: string; mountains: string[]; palace: string; tone: '吉' | '凶' | '平'; text: string; rule: string; advice: string };
  const sha: Sha[] = [
    { name: '太岁', mountains: [yb], palace: palaceOf(yb), tone: '平', text: `太岁在${yb}，宜坐不宜向：坐太岁尚可，向太岁或在此方大动土宜避`, rule: '太岁所在之方', advice: '可坐不可向、不可在此方大动土；传统于年初拜太岁，此方宜安静整洁' },
    { name: '岁破', mountains: [po], palace: palaceOf(po), tone: '凶', text: `岁破在${po}，忌坐此山、忌在此方动土修造`, rule: '太岁对冲之方', advice: '岁破无法化解，只能避开：当年不坐此山安葬，不在此方动土、修坟、拆建' },
    { name: '三煞', mountains: SANSHA_FULL[ju], palace: palaceOf(zai), tone: '凶', text: `三煞在${SANSHA_DIR[ju]}方（劫煞${jie}、灾煞${zai}、岁煞${sui}），宜向不宜坐，忌动土`, rule: '申子辰年煞南，寅午戌年煞北，巳酉丑年煞东，亥卯未年煞西', advice: '可向不可坐；不在此方动土修造、不背坐此方；传统在此方放三只麒麟（头朝外）化煞' },
    ...(dutian.length ? [{ name: '戊己都天', mountains: dutian, palace: palaceOf(dutian[0]), tone: '凶' as const, text: `戊己都天在${dutian.join('、')}，又称戊己大煞，忌修造、安葬坐此方`, rule: '五虎遁从寅月起，遁得戊、己所临之支', advice: '修坟、安葬与大型修造避开此方；论坐山时尤忌坐此' }] : []),
    { name: '灸退', mountains: [jiutui], palace: palaceOf(jiutui), tone: '凶', text: `灸退在${jiutui}，主退败，可向不可坐，忌坐此山安葬、修坟`, rule: '年三合局的死位：申子辰卯，寅午戌酉，巳酉丑子，亥卯未午', advice: '当年不坐此山安葬、修坟；向此方无妨。灸退是「气不足」，必须修造时选旺相的月日补气，不宜克制' },
    ...(p5 === '中' ? [] : [{ name: '五黄', mountains: PALACE_MOUNTAINS[p5], palace: p5, tone: '凶' as const, text: `五黄到${PALACE_DIR[p5]}（${p5}宫），忌动土、修造、开新门`, rule: '流年紫白飞星', advice: STAR_ADVICE[5] }]),
    ...(p2 === '中' ? [] : [{ name: '二黑', mountains: PALACE_MOUNTAINS[p2], palace: p2, tone: '凶' as const, text: `二黑病符到${PALACE_DIR[p2]}（${p2}宫），宜静不宜动`, rule: '流年紫白飞星', advice: STAR_ADVICE[2] }]),
    ...(suide === '戊' ? [] : [{ name: '岁德', mountains: [suide], palace: palaceOf(suide), tone: '吉' as const, text: `岁德在${suide}，当年吉神所在，修造此方可得福`, rule: '阳干年取本干，阴干年取所合之阳干', advice: '宜修造、宜作坐向；能压小煞' }]),
  ];
  const BAD_TAGS = ['岁破', '三煞', '五黄', '戊己都天', '灸退'];
  const palaces = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'].map((p) => {
    const n = stars[p];
    const tags = p === '中' ? [] : sha.filter((s) => s.mountains.some((m) => PALACE_MOUNTAINS[p].includes(m))).map((s) => s.name);
    const tone = n === 5 || tags.includes('岁破') || tags.includes('三煞') ? '凶' : STAR_TONE[n].tone;
    const dongtu = p !== '中' && n !== 5 && n !== 2 && !tags.some((g) => BAD_TAGS.includes(g)) && !tags.includes('太岁');
    const mts = PALACE_MOUNTAINS[p] || [];
    // 宫内逐山：该山逢哪些年神
    const detail = mts.map((m) => ({ mountain: m, tags: sha.filter((s) => s.mountains.includes(m)).map((s) => s.name) }));
    return { palace: p, direction: PALACE_DIR[p], star: n, starName: STAR_NAMES[n], tone, text: STAR_TONE[n].text, advice: STAR_ADVICE[n], tags, mountains: mts, dongtu, detail };
  });
  const range = ganzhiYearRange(year);
  const good = palaces.filter((p) => p.palace !== '中' && p.tone === '吉').map((p) => `${p.direction}（${p.starName.slice(0, 2)}）`);
  const hits: { tone: '吉' | '凶' | '平'; text: string }[] = [];
  let facing: ReturnType<typeof mountainOf> | undefined, sitting: ReturnType<typeof mountainOf> | undefined;
  if (facingDeg !== undefined && Number.isFinite(facingDeg)) {
    facing = mountainOf(facingDeg); sitting = mountainOf(facingDeg + 180);
    if (sitting.name === po) hits.push({ tone: '凶', text: `坐${sitting.name}山正犯岁破，当年忌动土、装修、安葬` });
    if (facing.name === yb) hits.push({ tone: '凶', text: `向${facing.name}为向太岁，当年宜低调，大门方忌动土` });
    if (sitting.name === yb) hits.push({ tone: '平', text: `坐${sitting.name}为坐太岁，太岁宜坐不宜向，可用，但当年忌在坐方大修` });
    if (SANSHA_FULL[ju].includes(sitting.name)) hits.push({ tone: '凶', text: `坐${sitting.name}山落在三煞方（${SANSHA_DIR[ju]}），三煞宜向不宜坐，当年忌修造坐方` });
    if (SANSHA_FULL[ju].includes(facing.name)) hits.push({ tone: '平', text: `向${facing.name}在三煞方，三煞宜向不宜坐，可用，向方忌动土` });
    if (dutian.includes(sitting.name)) hits.push({ tone: '凶', text: `坐${sitting.name}山逢戊己都天，当年忌安葬、修坟、大修` });
    if (sitting.name === jiutui) hits.push({ tone: '凶', text: `坐${sitting.name}山逢灸退，主退败，当年不宜安葬、修坟` });
    if (facing.name === jiutui) hits.push({ tone: '平', text: `向${facing.name}逢灸退，灸退可向不可坐，无妨` });
    if (sitting.name === suide || facing.name === suide) hits.push({ tone: '吉', text: `${sitting.name === suide ? '坐' : '向'}${suide}得岁德，吉神照临` });
    const sf = stars[sitting.palace], ff = stars[facing.palace];
    if (sf === 5) hits.push({ tone: '凶', text: `五黄到坐方（${PALACE_DIR[sitting.palace]}），坐方忌动土` });
    if (ff === 5) hits.push({ tone: '凶', text: `五黄到向方（${PALACE_DIR[facing.palace]}，多为大门所在），宜静不宜动，传统以金属（铜铃、铜葫芦）化解` });
    if (ff === 2) hits.push({ tone: '凶', text: `二黑病符到向方，留意家人健康` });
    if ([1, 4, 6, 8, 9].includes(ff)) hits.push({ tone: '吉', text: `向方飞到${STAR_NAMES[ff]}：${STAR_TONE[ff].text}` });
    if (!hits.some((h) => h.tone === '凶')) hits.push({ tone: '吉', text: '此坐向当年未犯太岁、岁破、三煞、都天、灸退与五黄到坐' });
  }
  const dongtu = { ok: palaces.filter((p) => p.dongtu).map((p) => p.direction), no: palaces.filter((p) => p.palace !== '中' && !p.dongtu).map((p) => `${p.direction}（${[...new Set([...(p.star === 5 ? ['五黄'] : p.star === 2 ? ['二黑'] : []), ...p.tags.filter((g) => g !== '岁德')])].join('、')}）`) };
  return {
    year, ganzhi: ys + yb, taisui: yb, suipo: po, sansha: { dir: SANSHA_DIR[ju], jie, zai, sui, mountains: SANSHA_FULL[ju] }, dutian, jiutui, suide,
    center, centerName: STAR_NAMES[center], palaces, sha, good, facing, sitting, hits, dongtu, range, months: monthlyStars(year),
    note: `${year}年按干支年论：${range.start} 立春起至 ${range.end} 止，立春前仍属上一年；紫白飞星以九运论吉凶`,
  };
}

/** 地理五诀：觅龙、点穴、察砂、观水、立向 */
export const DILI_WUJUE: { key: '龙' | '穴' | '砂' | '水' | '向'; title: string; motto: string; text: string; points: string[] }[] = [
  {
    key: '龙', title: '觅龙', motto: '龙要真',
    text: '龙指山脉。看风水先寻来龙：山脊从远处起伏而来，有起有伏、有收有放，到穴后收窄（束气）再开面，生气才有来源。',
    points: ['看来龙是否连绵起伏、不断不折', '入首处有无束气（先收窄、再展开）', '穴后有靠山（玄武）承接，不空不陷', '平原无山时，以略高之地、道路与建筑走势当作龙'],
  },
  {
    key: '穴', title: '点穴', motto: '穴要的',
    text: '穴是龙气停聚之处，即安坟、建宅的落点。穴场宜平坦干燥、土质坚实，前低后高，左右有护，藏风聚气。',
    points: ['穴场平整，不积水、不松散', '前有明堂、后有靠山、左右有砂', '避开山脊直冲、断崖、低洼潮湿处', '阳宅以住宅本身、大门与主要房间为穴'],
  },
  {
    key: '砂', title: '察砂', motto: '砂要秀',
    text: '砂指穴四周的山丘或建筑。左为青龙，右为白虎，前为案山、朝山。砂要环抱有情、高低适中，不压穴、不反背。',
    points: ['青龙（左）宜有、略高，主男丁、贵人', '白虎（右）宜低顺，不宜昂头高压', '案山近而低、朝山远而高，不宜逼压', '尖角、断崖、电塔等为形煞，宜避'],
  },
  {
    key: '水', title: '观水', motto: '水要抱',
    text: '水主财。来水宜曲折有情、环抱明堂（玉带水），去水宜缓、水口要紧，有山丘或建筑关锁，不直去。三合派以水口定局：水出乙辰为水局，辛戌火局，癸丑金局，丁未木局。',
    points: ['明堂开阔平正，能聚水', '水环抱为吉，直冲、反弓为凶', '水口有关锁，去水不直见', '来水宜自生、旺方，去水宜出衰、病、死、墓、绝方'],
  },
  {
    key: '向', title: '立向', motto: '向要吉',
    text: '向是穴前方所对的方位，用罗盘量定。向要配合来龙与水口（三合水法），也要避开空亡、出卦和当年的煞方。',
    points: ['向首不骑两山交界（空亡）', '按水口定局，向宜立在生、旺、墓、养等吉位', '留意八煞、黄泉方的来去水', '看当年太岁、岁破、三煞，选择动工、下葬年份'],
  },
];

/**
 * 五诀示意图：上方为向（前），下方为坐（后），左为青龙，右为白虎。
 * viewBox 0 0 360 300，形状按五诀分组，便于点击查看说明。
 */
export const WUJUE_DIAGRAM: { group: '龙' | '穴' | '砂' | '水' | '向'; kind: 'hill' | 'line' | 'water' | 'tang' | 'xue'; d: string; label?: { text: string; x: number; y: number } }[] = [
  { group: '砂', kind: 'hill', d: 'M112 50 Q146 10 180 50 Q214 18 248 50 Z', label: { text: '朝山', x: 180, y: 64 } },
  { group: '砂', kind: 'hill', d: 'M146 98 Q180 72 214 98 Z', label: { text: '案山', x: 180, y: 112 } },
  { group: '水', kind: 'water', d: 'M28 102 C80 140 130 132 180 130 C232 128 282 124 320 94', label: { text: '来水', x: 30, y: 92 } },
  { group: '水', kind: 'hill', d: 'M300 90 Q311 70 322 90 Z M324 110 Q336 90 348 110 Z', label: { text: '水口', x: 322, y: 126 } },
  { group: '水', kind: 'tang', d: 'M128 160 A52 18 0 1 0 232 160 A52 18 0 1 0 128 160 Z', label: { text: '明堂', x: 180, y: 165 } },
  { group: '砂', kind: 'hill', d: 'M140 258 Q78 208 106 128 Q100 206 156 250 Z', label: { text: '青龙', x: 70, y: 196 } },
  { group: '砂', kind: 'hill', d: 'M220 258 Q282 208 254 128 Q260 206 204 250 Z', label: { text: '白虎', x: 290, y: 196 } },
  { group: '龙', kind: 'hill', d: 'M136 250 Q180 210 224 250 Z', label: { text: '靠山', x: 180, y: 244 } },
  { group: '龙', kind: 'line', d: 'M180 298 C156 288 206 276 184 266 C166 258 196 254 180 246', label: { text: '来龙', x: 214, y: 286 } },
  { group: '向', kind: 'line', d: 'M180 194 L180 6', label: { text: '向', x: 196, y: 16 } },
  { group: '穴', kind: 'xue', d: 'M173 200 A7 7 0 1 0 187 200 A7 7 0 1 0 173 200 Z', label: { text: '穴', x: 202, y: 206 } },
];

/** 小图标（viewBox 0 0 80 48）：hill 为山形（填色），line 为山脊线，water 为水，xue 为穴位 */
export interface WujueIcon { hill?: string; line?: string; water?: string; xue?: [number, number] }
export interface WujueKind { name: string; tone: '吉' | '凶' | '平'; text: string; icon?: WujueIcon }
const WAVE = 'M4 44 Q14 26 24 36 Q34 22 44 34 Q54 22 64 34 Q72 26 76 44 Z';
/** 地理五诀细目：每一诀下的分类、形状与吉凶 */
export const WUJUE_DETAIL: Record<'龙' | '穴' | '砂' | '水' | '向', { title: string; note?: string; kinds: WujueKind[] }[]> = {
  龙: [
    { title: '五星（看山顶形状定五行）', note: '五星以山顶论：圆金、直木、曲水、尖火、方土。来龙五行与坐山五行相生为吉。', kinds: [
      { name: '金星', tone: '吉', text: '山顶圆净如覆钟，主富而有威', icon: { hill: 'M6 44 Q6 10 40 10 Q74 10 74 44 Z' } },
      { name: '木星', tone: '吉', text: '山身耸直、顶略圆，主文贵、人丁', icon: { hill: 'M26 44 L26 12 Q40 2 54 12 L54 44 Z' } },
      { name: '水星', tone: '平', text: '山顶起伏如波浪，主聪明多才，太散则不聚', icon: { hill: WAVE } },
      { name: '火星', tone: '平', text: '山顶尖锐、石骨嶙峋，宜作远方朝山，不宜作坐山', icon: { hill: 'M10 44 L24 22 L32 30 L40 6 L48 30 L56 22 L70 44 Z' } },
      { name: '土星', tone: '吉', text: '山顶平方如屏、如几，主厚重、富足', icon: { hill: 'M10 44 L16 14 L64 14 L70 44 Z' } },
    ] },
    { title: '九星（杨公《撼龙经》）', note: '贪狼、巨门、武曲与左辅、右弼为吉星，禄存、文曲、廉贞、破军为凶星，凶星须剥换成吉星方可结穴。', kinds: [
      { name: '贪狼', tone: '吉', text: '属木，形如竹笋、顶尖而圆，主文贵、人丁', icon: { hill: 'M28 44 Q32 6 40 4 Q48 6 52 44 Z' } },
      { name: '巨门', tone: '吉', text: '属土，方平如屏风、如御屏，主富贵绵长', icon: { hill: 'M8 44 L12 16 L68 16 L72 44 Z' } },
      { name: '禄存', tone: '凶', text: '属土，顶圆平而脚下多爪如蟹，须剥换后方可用', icon: { hill: 'M6 44 L10 34 L16 38 L20 18 L60 18 L64 38 L70 34 L74 44 Z' } },
      { name: '文曲', tone: '凶', text: '属水，柔软如蛇行、无顶无脚，主淫荡，多作过脉', icon: { hill: WAVE } },
      { name: '廉贞', tone: '凶', text: '属火，石骨尖利如火焰，为祖山则出大龙，到头须剥换', icon: { hill: 'M6 44 L16 24 L22 32 L30 8 L36 26 L42 12 L50 28 L58 18 L74 44 Z' } },
      { name: '武曲', tone: '吉', text: '属金，圆而高、端正，主富贵、武职', icon: { hill: 'M14 44 Q14 8 40 8 Q66 8 66 44 Z' } },
      { name: '破军', tone: '凶', text: '属金，头高尾斜、如破旗走窜，主劫掠、离乡', icon: { hill: 'M8 44 L40 8 L52 22 L60 16 L72 44 Z' } },
      { name: '左辅', tone: '吉', text: '属土（金），形如幞头、中高两肩低，主辅佐、贵人', icon: { hill: 'M8 44 L14 30 Q22 26 26 28 Q30 8 40 8 Q50 8 54 28 Q58 26 66 30 L72 44 Z' } },
      { name: '右弼', tone: '吉', text: '属金（水），隐伏平地、若有若无，平地结穴多见', icon: { hill: 'M4 44 Q40 34 76 44 Z' } },
    ] },
    { title: '龙格（看龙的势）', kinds: [
      { name: '生龙', tone: '吉', text: '起伏活动、枝脚分明，如生蛇行；对为死龙：直硬无起伏，如死鳝' },
      { name: '强龙', tone: '吉', text: '雄壮有力、枝脚齐整；对为弱龙：瘦削单薄、枝脚短缩' },
      { name: '顺龙', tone: '吉', text: '枝脚顺着行龙方向，向前有情；对为逆龙：枝脚逆转向后' },
      { name: '进龙', tone: '吉', text: '节节高起、愈行愈大；对为退龙：节节低小、愈行愈弱' },
      { name: '福龙', tone: '吉', text: '护送周密、仓库齐全；病龙半好半坏，劫龙分枝太多，杀龙尖利带石，皆不宜' },
    ] },
  ],
  穴: [
    { title: '四象（穴形）', note: '杨公点穴以「窝、钳、乳、突」为四大穴形：窝钳为阳穴（凹），乳突为阴穴（凸）。', kinds: [
      { name: '窝穴', tone: '吉', text: '形如鸡窝、掌心，四周微高中间圆凹，穴在窝心；须窝中有微突（弦棱）', icon: { line: 'M12 8 Q8 44 40 44 Q72 44 68 8', xue: [40, 32] } },
      { name: '钳穴', tone: '吉', text: '两股山脚伸出如钳、如叉，穴在两股之间；两股宜等长、有弯抱', icon: { line: 'M14 6 Q20 38 34 44 M66 6 Q60 38 46 44', xue: [40, 36] } },
      { name: '乳穴', tone: '吉', text: '山脚垂下一条如乳头，两旁有护，穴在乳头上', icon: { hill: 'M24 4 Q20 34 40 44 Q60 34 56 4 Z', xue: [40, 32] } },
      { name: '突穴', tone: '吉', text: '平地或山中凸起一块如覆锅、如鸡蛋，四周有低护，穴在突顶', icon: { hill: 'M4 44 Q20 44 26 30 Q40 16 54 30 Q60 44 76 44 Z', xue: [40, 26] } },
    ] },
    { title: '穴场要点', kinds: [
      { name: '穴晕', tone: '吉', text: '穴场有一圈若有若无的圆晕（太极晕），土色与四周不同，为真穴之证' },
      { name: '毡唇', tone: '吉', text: '穴前有余气铺出如毡、如唇，生气停聚而不泄' },
      { name: '蝉翼', tone: '吉', text: '穴两旁有微微隆起的薄砂如蝉翼，贴身护穴' },
      { name: '界水', tone: '吉', text: '穴后分水、穴前合水（虾须水），气有界限才能聚' },
    ] },
    { title: '五不葬（《葬书》）', kinds: [
      { name: '童山', tone: '凶', text: '寸草不生的秃山，土无生气' },
      { name: '断山', tone: '凶', text: '龙脉被挖断、截断，气脉不续' },
      { name: '石山', tone: '凶', text: '整片顽石无土，气不能行' },
      { name: '过山', tone: '凶', text: '龙脉仍在行走、未停的过路山' },
      { name: '独山', tone: '凶', text: '孤峰独立、四无护卫，风吹气散' },
    ] },
  ],
  砂: [
    { title: '吉砂', kinds: [
      { name: '文笔砂', tone: '吉', text: '尖秀挺拔如笔，主文才、科名', icon: { hill: 'M34 44 L40 4 L46 44 Z' } },
      { name: '笔架砂', tone: '吉', text: '三峰并列、中高旁低如笔架，主读书显贵', icon: { hill: 'M6 44 L18 18 L28 30 L40 8 L52 30 L62 18 L74 44 Z' } },
      { name: '贵人砂', tone: '吉', text: '端正圆秀、两肩开张如人拱立，主得贵人提携', icon: { hill: 'M10 44 L18 30 Q24 12 40 12 Q56 12 62 30 L70 44 Z' } },
      { name: '天马砂', tone: '吉', text: '一头高起一头低伸，如马奔腾，主升迁、远行得利', icon: { hill: 'M6 44 L18 18 Q40 26 62 12 L74 44 Z' } },
      { name: '印砂', tone: '吉', text: '小而方圆、在穴前或水中，主掌权、富贵', icon: { hill: 'M28 44 L28 30 Q40 24 52 30 L52 44 Z', xue: [40, 12] } },
      { name: '水口砂（罗星、捍门）', tone: '吉', text: '水口有小山或巨石关锁，水绕而出，主财能聚', icon: { water: 'M2 30 Q40 44 78 30', hill: 'M32 40 Q40 24 48 40 Z' } },
    ] },
    { title: '凶砂', kinds: [
      { name: '探头砂', tone: '凶', text: '主山背后露出半个山头窥视，主出盗贼、小人', icon: { hill: 'M10 44 L20 30 L46 30 Q52 12 58 30 L60 30 L70 44 Z' } },
      { name: '反背砂', tone: '凶', text: '砂头向外撇、背对穴场，主子孙离心、不孝', icon: { hill: 'M4 44 L24 10 L30 44 Z M76 44 L56 10 L50 44 Z', xue: [40, 40] } },
      { name: '尖射砂', tone: '凶', text: '尖角、山嘴直指穴场，主伤损、官非', icon: { hill: 'M2 28 L58 22 L2 16 Z', xue: [70, 22] } },
      { name: '破碎砂', tone: '凶', text: '山体崩裂、乱石破碎，主破败、伤病', icon: { hill: 'M6 44 L14 22 L22 30 L26 20 L34 34 L42 18 L48 44 Z M54 44 L60 30 L70 44 Z' } },
      { name: '压穴砂', tone: '凶', text: '高山逼近穴前或穴旁，压迫无余地，主压抑、不发', icon: { hill: 'M18 44 Q20 2 52 4 Q78 10 76 44 Z', xue: [8, 40] } },
      { name: '走窜砂', tone: '凶', text: '砂顺水而去、不回头，主财散、离乡', icon: { hill: 'M4 44 L18 28 L76 40 L76 44 Z', water: 'M4 46 L76 46' } },
    ] },
  ],
  水: [
    { title: '吉水', kinds: [
      { name: '朝水', tone: '吉', text: '水从向前屈曲而来，主进财，屈曲越多越好', icon: { water: 'M40 2 Q28 10 40 18 Q52 26 40 34', xue: [40, 43] } },
      { name: '环抱水（玉带水）', tone: '吉', text: '水绕穴前弯抱如玉带，穴在弯内，主富贵', icon: { water: 'M6 12 Q40 52 74 12', xue: [40, 18] } },
      { name: '九曲水', tone: '吉', text: '水之玄屈曲、来去缓慢，主官贵、绵长', icon: { water: 'M4 8 Q14 20 24 10 Q34 0 44 12 Q54 24 64 14 Q72 6 76 22', xue: [40, 40] } },
      { name: '聚水（池塘、湖）', tone: '吉', text: '明堂前有池塘、湖泊停蓄，主积财', icon: { water: 'M22 32 A18 8 0 1 0 58 32 A18 8 0 1 0 22 32 Z', xue: [40, 12] } },
    ] },
    { title: '凶水', kinds: [
      { name: '反弓水', tone: '凶', text: '水弯背向穴场，穴在弯外，主破财、离乡', icon: { water: 'M6 44 Q40 4 74 44', xue: [40, 10] } },
      { name: '直冲水', tone: '凶', text: '水或路直冲穴前而来，主凶伤、官非', icon: { water: 'M40 2 L40 34', xue: [40, 43] } },
      { name: '割脚水', tone: '凶', text: '水贴穴脚流过，没有余地，主败绝', icon: { water: 'M2 32 L78 32', xue: [40, 26] } },
      { name: '斜飞水', tone: '凶', text: '水从穴前斜着流走、一去不回，主财来财去', icon: { water: 'M30 32 L76 4', xue: [20, 38] } },
      { name: '穿心水', tone: '凶', text: '水从穴后或明堂中间穿过，主伤丁', icon: { water: 'M2 24 L78 24', xue: [40, 36] } },
    ] },
  ],
  向: [
    { title: '立向要诀', kinds: [
      { name: '避空亡', tone: '凶', text: '向首不可骑在两山交界线（大空亡、小空亡），否则气杂不纯' },
      { name: '避出卦', tone: '凶', text: '兼向不宜跨两卦（如子兼壬可、子兼癸出卦则不宜），阴宅尤忌' },
      { name: '合水口', tone: '吉', text: '按三合四大水口定局，向立在生、旺、墓、养等位，使来去水合法' },
      { name: '避八煞黄泉', tone: '凶', text: '坐山八煞方忌来龙、来水。黄泉分两种：甲庚丙壬向喜该方来水、忌去水；乙辛丁癸向喜该方去水、忌来水' },
      { name: '乘生气', tone: '吉', text: '向宜对着案山、朝山或明堂中心，不宜正对尖角、直路、深谷' },
      { name: '择年月', tone: '平', text: '立向、下葬避开当年岁破、三煞、都天、五黄所临的坐山，并配合亡命、后人生年' },
      { name: '用分金', tone: '平', text: '下葬时以一百二十分金定棺，取丙丁庚辛旺相分金，避孤虚与龟甲空亡' },
    ] },
  ],
};
