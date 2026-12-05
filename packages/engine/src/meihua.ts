// 梅花易数：时间起卦、数字起卦、报字（笔画）起卦；本卦、互卦、变卦与体用生克
import { BRANCH_ELEMENT, elementRelation, mod, type Element } from './constants';
import { TRIGRAMS, hexagramByTrigrams, type Hexagram } from './hexagrams';
import { hourBranchOf, jdnFromYmd, lunarFromJdn, monthInfoAt } from './calendar';
import { utcToWall } from './time';

const trigramByXiantian = (n: number) => TRIGRAMS.findIndex((t) => t.xiantian === (mod(n - 1, 8) + 1));

export interface MeihuaResult {
  method: string; question: string; numbers: Record<string, number>;
  main: Hexagram; hu: Hexagram; changed: Hexagram; movingLine: number;
  ti: { trigram: string; element: Element; position: '上卦' | '下卦' };
  yong: { trigram: string; element: Element; position: '上卦' | '下卦' };
  relation: string; verdict: '大吉' | '吉' | '平' | '小凶' | '凶'; explanation: string;
  season: { monthElement: Element; tiState: string };
  stages: { stage: string; hexagram: string; relation: string }[];
  /** 体卦、用卦的万物类象 */
  xiang: { ti: LeiXiang; yong: LeiXiang };
  /** 应期参考 */
  yingqi: string;
}
export interface LeiXiang { trigram: string; people: string; body: string; things: string; animal: string; season: string; color: string; number: number; direction: string }
// 八卦万物类象（据《梅花易数》八卦万物属类，择要）
const LEIXIANG: Record<string, Omit<LeiXiang, 'trigram' | 'number' | 'direction'>> = {
  乾: { people: '父亲、长者、上司、官贵', body: '头、骨、肺', things: '金玉、圆形物、帽、车', animal: '马、狮', season: '秋末冬初（戌亥月）', color: '白、金色' },
  兑: { people: '少女、口才之人、歌者', body: '口、舌、牙、肺', things: '金属刀具、乐器、有缺损之物', animal: '羊', season: '秋（酉月）', color: '白' },
  离: { people: '中女、文人、学者', body: '眼、心', things: '文书、火、电器、灯、甲胄', animal: '雉、龟、蟹', season: '夏（午月）', color: '红、紫' },
  震: { people: '长男、军警、运动员', body: '足、肝、声音', things: '竹木、乐器、车、鲜花', animal: '龙、蛇', season: '春（卯月）', color: '青、绿' },
  巽: { people: '长女、商人、修行人', body: '股、胆、气息', things: '绳索、草木、香、扇、长条物', animal: '鸡', season: '春夏之交（辰巳月）', color: '青绿、白' },
  坎: { people: '中男、江湖人士、渔人', body: '耳、肾、血', things: '水、酒、带核之物、弓', animal: '猪、鱼', season: '冬（子月）', color: '黑' },
  艮: { people: '少男、闲人、山居之人', body: '手、指、背、鼻', things: '土石、门、床、瓜果', animal: '狗、鼠', season: '冬春之交（丑寅月）', color: '黄' },
  坤: { people: '母亲、老妇、农人、众人', body: '腹、脾胃', things: '布帛、土地、方形物、五谷', animal: '牛', season: '夏秋之交（未申月）', color: '黄、黑' },
};
const leixiang = (t: (typeof TRIGRAMS)[number]): LeiXiang => ({ trigram: t.name, number: t.xiantian, direction: t.direction, ...LEIXIANG[t.name] });
const ELEMENT_SEASON: Record<Element, string> = { 木: '春季（寅卯月）', 火: '夏季（巳午月）', 土: '四季末（辰戌丑未月）', 金: '秋季（申酉月）', 水: '冬季（亥子月）' };

function build(upperN: number, lowerN: number, moving: number, method: string, question: string, numbers: Record<string, number>, timeMs: number): MeihuaResult {
  const u = trigramByXiantian(upperN), l = trigramByXiantian(lowerN);
  const main = hexagramByTrigrams(u, l);
  const mv = mod(moving - 1, 6) + 1;
  const lines = main.lines.slice();
  lines[mv - 1] ^= 1;
  const lowerC = TRIGRAMS.findIndex((t) => t.bits.join() === lines.slice(0, 3).join());
  const upperC = TRIGRAMS.findIndex((t) => t.bits.join() === lines.slice(3).join());
  const changed = hexagramByTrigrams(upperC, lowerC);
  const ml = main.lines;
  const huLower = TRIGRAMS.findIndex((t) => t.bits.join() === [ml[1], ml[2], ml[3]].join());
  const huUpper = TRIGRAMS.findIndex((t) => t.bits.join() === [ml[2], ml[3], ml[4]].join());
  const hu = hexagramByTrigrams(huUpper, huLower);
  // 动爻所在为用，另一卦为体
  const tiIsUpper = mv <= 3;
  const tiT = TRIGRAMS[tiIsUpper ? u : l], yongT = TRIGRAMS[tiIsUpper ? l : u];
  const rel = elementRelation(yongT.element, tiT.element); // 用对体
  const map: Record<string, [MeihuaResult['verdict'], string, string]> = {
    生: ['大吉', '用生体', '外部条件生扶自身，事易成，多有助力'],
    同: ['吉', '体用比和', '内外同气，诸事顺遂，可得同道相助'],
    被克: ['吉', '体克用', '自身能掌控局面，事可成但需费力'],
    被生: ['小凶', '体生用', '自身付出多、耗损大，宜量力而行'],
    克: ['凶', '用克体', '外部阻力克制自身，宜守不宜进'],
  };
  const [verdict, relation, explanation] = map[rel];
  const monthEl = BRANCH_ELEMENT[monthInfoAt(timeMs).branch];
  const tr = elementRelation(monthEl, tiT.element);
  const tiState = tr === '同' ? '旺' : tr === '生' ? '相' : tr === '被生' ? '休' : tr === '被克' ? '囚' : '死';
  const relWith = (h: Hexagram) => {
    const parts = [TRIGRAMS[h.upper], TRIGRAMS[h.lower]].map((t) => {
      const r = elementRelation(t.element, tiT.element);
      return `${t.name}${t.element}${r === '生' ? '生体' : r === '克' ? '克体' : r === '同' ? '比和' : r === '被生' ? '泄体' : '体克'}`;
    });
    return parts.join('，');
  };
  // 应期：用生体以用卦数断，否则以体卦数断；近取日、远取月；体卦五行得令之时
  const baseT = rel === '生' ? yongT : tiT;
  const yingqi = `以${rel === '生' ? '生体之用卦' : '体卦'}${baseT.name}的先天数 ${baseT.xiantian} 推：近事约 ${baseT.xiantian} 日或 ${baseT.xiantian + mv} 日，远事约 ${baseT.xiantian} 个月；体卦${tiT.element}在${ELEMENT_SEASON[tiT.element]}得令，事情多在此时见分晓。`;
  return {
    xiang: { ti: leixiang(tiT), yong: leixiang(yongT) }, yingqi,
    method, question, numbers, main, hu, changed, movingLine: mv,
    ti: { trigram: tiT.name, element: tiT.element, position: tiIsUpper ? '上卦' : '下卦' },
    yong: { trigram: yongT.name, element: yongT.element, position: tiIsUpper ? '下卦' : '上卦' },
    relation, verdict, explanation,
    season: { monthElement: monthEl, tiState: `体卦${tiT.element}在${monthEl}月为${tiState}` },
    stages: [
      { stage: '本卦（开始）', hexagram: main.fullName, relation },
      { stage: '互卦（过程）', hexagram: hu.fullName, relation: relWith(hu) },
      { stage: '变卦（结果）', hexagram: changed.fullName, relation: relWith(changed) },
    ],
  };
}

/** 时间起卦：(年支数+农历月+农历日)÷8 为上卦，再加时支数÷8 为下卦，总数÷6 为动爻 */
export function meihuaByTime(timeMs: number, question = '', offsetMinutes = 480): MeihuaResult {
  const w = utcToWall(timeMs, offsetMinutes);
  let jdn = jdnFromYmd(w.year, w.month, w.day);
  if (w.hour >= 23) jdn += 1;
  const l = lunarFromJdn(jdn);
  const yb = mod(l.year - 4, 12) + 1;
  const hb = hourBranchOf(w.hour) + 1;
  const sum = yb + l.month + l.day;
  return build(sum, sum + hb, sum + hb, '时间起卦', question, { 年支数: yb, 农历月: l.month, 农历日: l.day, 时支数: hb }, timeMs);
}
/** 数字起卦：第一个数为上卦，第二个数为下卦，两数之和（加时支数）为动爻 */
export function meihuaByNumbers(a: number, b: number, timeMs: number, question = '', addHour = true, offsetMinutes = 480): MeihuaResult {
  const hb = hourBranchOf(utcToWall(timeMs, offsetMinutes).hour) + 1;
  return build(a, b, a + b + (addHour ? hb : 0), '数字起卦', question, { 上数: a, 下数: b, ...(addHour ? { 时支数: hb } : {}) }, timeMs);
}
