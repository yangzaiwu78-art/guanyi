// 当年吉凶方位（太岁、岁破、三煞、流年紫白飞星）与地理五诀（龙、穴、砂、水、向）图解
// 年份按公历年号取干支，严格应以立春换年。各派取用略有不同，仅供参考。
import { BRANCHES, STEMS, mod } from './constants';
import { PALACE_DIR, STAR_NAMES, annualStar, mountainOf } from './fengshui';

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
  const sha = [
    { name: '太岁', mountains: [yb], palace: palaceOf(yb), tone: '平' as const, text: `太岁在${yb}，宜坐不宜向：坐太岁尚可，向太岁或在此方大动土宜避`, rule: '太岁所在之方' },
    { name: '岁破', mountains: [po], palace: palaceOf(po), tone: '凶' as const, text: `岁破在${po}，忌坐此山、忌在此方动土修造`, rule: '太岁对冲之方' },
    { name: '三煞', mountains: SANSHA_FULL[ju], palace: palaceOf(zai), tone: '凶' as const, text: `三煞在${SANSHA_DIR[ju]}方（劫煞${jie}、灾煞${zai}、岁煞${sui}），宜向不宜坐，忌动土`, rule: '申子辰年煞南，寅午戌年煞北，巳酉丑年煞东，亥卯未年煞西' },
    ...(p5 === '中' ? [] : [{ name: '五黄', mountains: PALACE_MOUNTAINS[p5], palace: p5, tone: '凶' as const, text: `五黄到${PALACE_DIR[p5]}（${p5}宫），忌动土、修造、开新门`, rule: '流年紫白飞星' }]),
    ...(p2 === '中' ? [] : [{ name: '二黑', mountains: PALACE_MOUNTAINS[p2], palace: p2, tone: '凶' as const, text: `二黑病符到${PALACE_DIR[p2]}（${p2}宫），宜静不宜动`, rule: '流年紫白飞星' }]),
  ];
  const palaces = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'].map((p) => {
    const n = stars[p];
    const tags = p === '中' ? [] : sha.filter((s) => s.mountains.some((m) => PALACE_MOUNTAINS[p].includes(m))).map((s) => s.name);
    const tone = n === 5 || tags.includes('岁破') || tags.includes('三煞') ? '凶' : STAR_TONE[n].tone;
    return { palace: p, direction: PALACE_DIR[p], star: n, starName: STAR_NAMES[n], tone, text: STAR_TONE[n].text, tags, mountains: PALACE_MOUNTAINS[p] || [] };
  });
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
    const sf = stars[sitting.palace], ff = stars[facing.palace];
    if (sf === 5) hits.push({ tone: '凶', text: `五黄到坐方（${PALACE_DIR[sitting.palace]}），坐方忌动土` });
    if (ff === 5) hits.push({ tone: '凶', text: `五黄到向方（${PALACE_DIR[facing.palace]}，多为大门所在），宜静不宜动，传统以金属（铜铃、铜葫芦）化解` });
    if (ff === 2) hits.push({ tone: '凶', text: `二黑病符到向方，留意家人健康` });
    if ([1, 4, 6, 8, 9].includes(ff)) hits.push({ tone: '吉', text: `向方飞到${STAR_NAMES[ff]}：${STAR_TONE[ff].text}` });
    if (!hits.some((h) => h.tone === '凶')) hits.push({ tone: '吉', text: '此坐向当年未犯太岁、岁破、三煞与五黄到坐' });
  }
  return {
    year, ganzhi: ys + yb, taisui: yb, suipo: po, sansha: { dir: SANSHA_DIR[ju], jie, zai, sui, mountains: SANSHA_FULL[ju] },
    center, centerName: STAR_NAMES[center], palaces, sha, good, facing, sitting, hits,
    note: '年份按公历年号取干支，严格应以立春换年；紫白飞星以九运论吉凶',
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
    points: ['向首不骑两山交界（空亡）', '按水口定局，向宜立在生、旺、墓、养等吉位', '避开八煞、黄泉方来去水', '看当年太岁、岁破、三煞，选择动工、下葬年份'],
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
