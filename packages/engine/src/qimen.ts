// 奇门遁甲（时家奇门 · 转盘 · 拆补法定局）
// 定局：以起局时刻所在节气定阴阳遁与三元局数，以日之符头（甲、己日）所临地支定上中下元。
// 地盘：戊己庚辛壬癸丁丙乙依局数布九宫，阳遁顺、阴遁逆。
// 值符、值使：时辰旬首六仪所在宫的九星、八门；天盘：值符随时干转；八门：值使随时辰按宫数顺逆；八神：阳顺阴逆。
import { BRANCHES, STEMS, ganzhiName, mod } from './constants';
import { JIEQI_BY_ANGLE, dayGanzhiIndex, hourBranchOf, hourStem, jdnFromYmd } from './calendar';
import { solarLongitude } from './astro';
import { jdFromDate, ttFromUt } from './astro';
import { utcToWall } from './time';

/** 节气 → [阴阳, 上元局, 中元局, 下元局] */
const JU: Record<string, ['阳' | '阴', number, number, number]> = {
  冬至: ['阳', 1, 7, 4], 小寒: ['阳', 2, 8, 5], 大寒: ['阳', 3, 9, 6], 立春: ['阳', 8, 5, 2], 雨水: ['阳', 9, 6, 3], 惊蛰: ['阳', 1, 7, 4],
  春分: ['阳', 3, 9, 6], 清明: ['阳', 4, 1, 7], 谷雨: ['阳', 5, 2, 8], 立夏: ['阳', 4, 1, 7], 小满: ['阳', 5, 2, 8], 芒种: ['阳', 6, 3, 9],
  夏至: ['阴', 9, 3, 6], 小暑: ['阴', 8, 2, 5], 大暑: ['阴', 7, 1, 4], 立秋: ['阴', 2, 5, 8], 处暑: ['阴', 1, 4, 7], 白露: ['阴', 9, 3, 6],
  秋分: ['阴', 7, 1, 4], 寒露: ['阴', 6, 9, 3], 霜降: ['阴', 5, 8, 2], 立冬: ['阴', 6, 9, 3], 小雪: ['阴', 5, 8, 2], 大雪: ['阴', 4, 7, 1],
};
const YI_QI = ['戊', '己', '庚', '辛', '壬', '癸', '丁', '丙', '乙']; // 六仪三奇布局顺序
const XUN_YI = ['戊', '己', '庚', '辛', '壬', '癸']; // 甲子戊、甲戌己、甲申庚、甲午辛、甲辰壬、甲寅癸
export const QM_STARS = ['', '天蓬', '天芮', '天冲', '天辅', '天禽', '天心', '天柱', '天任', '天英']; // 按宫数
export const QM_GATES = ['', '休门', '死门', '伤门', '杜门', '', '开门', '惊门', '生门', '景门'];
export const QM_GODS = ['值符', '螣蛇', '太阴', '六合', '白虎', '玄武', '九地', '九天'];
export const QM_PALACE = ['', '坎', '坤', '震', '巽', '中', '乾', '兑', '艮', '离'];
export const QM_DIR = ['', '北', '西南', '东', '东南', '中', '西北', '西', '东北', '南'];
/** 外八宫顺时针：坎→艮→震→巽→离→坤→兑→乾 */
const RING = [1, 8, 3, 4, 9, 2, 7, 6];
const ringIdx = (p: number) => RING.indexOf(p === 5 ? 2 : p);

export interface QimenPalace {
  palace: number; name: string; direction: string;
  earth: string; heaven: string; star: string; gate: string; god: string;
  /** 天盘干带出的「寄」干（天禽随天芮时） */
  heavenExtra?: string;
  kong: boolean; horse: boolean;
  luck: '吉' | '平' | '凶'; notes: string[];
}
export interface QimenChart {
  time: string; ganzhi: { year?: string; day: string; hour: string };
  jieqi: string; dun: '阳' | '阴'; yuan: '上元' | '中元' | '下元'; ju: number; juName: string;
  xunShou: string; zhiFu: string; zhiShi: string; zhiFuPalace: number; zhiShiPalace: number;
  kongwang: string[]; horse: string;
  palaces: QimenPalace[];
  method: string;
}

const STAR_LUCK: Record<string, '吉' | '平' | '凶'> = { 天心: '吉', 天任: '吉', 天辅: '吉', 天禽: '吉', 天冲: '平', 天英: '平', 天蓬: '凶', 天芮: '凶', 天柱: '凶' };
const GATE_LUCK: Record<string, '吉' | '平' | '凶'> = { 开门: '吉', 休门: '吉', 生门: '吉', 景门: '平', 杜门: '平', 伤门: '凶', 惊门: '凶', 死门: '凶' };
const GOD_LUCK: Record<string, '吉' | '平' | '凶'> = { 值符: '吉', 太阴: '吉', 六合: '吉', 九天: '吉', 九地: '吉', 螣蛇: '凶', 白虎: '凶', 玄武: '凶' };

/** 起局：timeMs 为 UTC 毫秒，offsetMinutes 为当地时区偏移（默认东八区） */
export function computeQimen(timeMs: number, offsetMinutes = 480): QimenChart {
  const wall = utcToWall(timeMs, offsetMinutes);
  // 节气（按太阳黄经）
  const lon = solarLongitude(ttFromUt(jdFromDate(new Date(timeMs))));
  const jieqi = JIEQI_BY_ANGLE[Math.floor(lon / 15) * 15 % 360];
  const [dun, ...jus] = JU[jieqi];
  // 日干支（子初换日）、时干支
  let jdn = jdnFromYmd(wall.year, wall.month, wall.day);
  if (wall.hour >= 23) jdn += 1;
  const dIdx = dayGanzhiIndex(jdn);
  const hb = hourBranchOf(wall.hour);
  const hs = hourStem(dIdx % 10, hb);
  const hIdx = [...Array(60).keys()].find((k) => k % 10 === hs && k % 12 === hb)!;
  // 符头：最近的甲或己日
  const futou = dIdx - (dIdx % 5);
  const fb = futou % 12;
  const yuanIdx = [0, 6, 3, 9].includes(fb) ? 0 : [2, 8, 5, 11].includes(fb) ? 1 : 2; // 子午卯酉上元，寅申巳亥中元，辰戌丑未下元
  const yuan = (['上元', '中元', '下元'] as const)[yuanIdx];
  const ju = jus[yuanIdx];
  const step = dun === '阳' ? 1 : -1;
  // 地盘
  const earth: string[] = Array(10).fill('');
  YI_QI.forEach((g, i) => { earth[mod(ju - 1 + step * i, 9) + 1] = g; });
  // 旬首
  const xun = Math.floor(hIdx / 10);
  const xunYi = XUN_YI[xun];
  const xunShou = `甲${BRANCHES[(xun * 10) % 12]}`;
  const P = earth.indexOf(xunYi);
  const zhiFu = QM_STARS[P];
  const zhiShi = P === 5 ? QM_GATES[2] : QM_GATES[P];
  // 天盘：值符移到时干所在地盘宫（时干为甲则取旬首六仪）
  const hourGan = STEMS[hs] === '甲' ? xunYi : STEMS[hs];
  let target = earth.indexOf(hourGan);
  if (target === 5) target = 2;
  const shift = ringIdx(target) - ringIdx(P);
  const heaven: string[] = Array(10).fill(''), stars: string[] = Array(10).fill(''), extra: string[] = Array(10).fill('');
  for (const p of RING) {
    const from = RING[mod(RING.indexOf(p) - shift, 8)];
    stars[p] = QM_STARS[from];
    heaven[p] = earth[from];
    if (from === 2) extra[p] = earth[5]; // 天禽寄坤，随天芮
  }
  stars[5] = '天禽'; heaven[5] = earth[5];
  const zhiFuPalace = target;
  // 八门：值使从旬首宫按宫数顺/逆走过的时辰数
  const steps = hIdx - xun * 10;
  let gp = mod(P - 1 + step * steps, 9) + 1;
  if (gp === 5) gp = 2;
  const gateHome = P === 5 ? 2 : P;
  const gShift = ringIdx(gp) - ringIdx(gateHome);
  const gates: string[] = Array(10).fill('');
  for (const p of RING) gates[p] = QM_GATES[RING[mod(RING.indexOf(p) - gShift, 8)]];
  // 八神：值符神随天盘值符，阳遁顺时针、阴遁逆时针
  const gods: string[] = Array(10).fill('');
  const g0 = ringIdx(zhiFuPalace);
  QM_GODS.forEach((g, i) => { gods[RING[mod(g0 + step * i, 8)]] = g; });
  // 旬空、马星（以时支）
  const kong = [mod((xun * 10) % 12 + 10, 12), mod((xun * 10) % 12 + 11, 12)];
  const horseB = ({ 8: 2, 0: 2, 4: 2, 2: 8, 6: 8, 10: 8, 5: 11, 9: 11, 1: 11, 11: 5, 3: 5, 7: 5 } as Record<number, number>)[hb];
  const BRANCH_PALACE: Record<number, number> = { 0: 1, 1: 8, 2: 8, 3: 3, 4: 4, 5: 4, 6: 9, 7: 2, 8: 2, 9: 7, 10: 6, 11: 6 };
  const kongPalaces = new Set(kong.map((b) => BRANCH_PALACE[b]));
  const palaces: QimenPalace[] = [];
  for (let p = 1; p <= 9; p++) {
    const notes: string[] = [];
    let sc = 0;
    if (p !== 5) {
      sc += { 吉: 1, 平: 0, 凶: -1 }[GATE_LUCK[gates[p]]] * 2 + { 吉: 1, 平: 0, 凶: -1 }[STAR_LUCK[stars[p]]] + { 吉: 1, 平: 0, 凶: -1 }[GOD_LUCK[gods[p]]];
      if (['乙', '丙', '丁'].includes(heaven[p])) { sc += 1; notes.push(`天盘${heaven[p]}奇`); }
      if (heaven[p] === '庚') { sc -= 1; notes.push('天盘庚（阻隔）'); }
      if (kongPalaces.has(p)) { sc -= 1; notes.push('落空亡'); }
      if (BRANCH_PALACE[horseB] === p) notes.push('马星');
      if (heaven[p] === earth[p]) notes.push('伏吟');
    }
    palaces.push({
      palace: p, name: QM_PALACE[p], direction: QM_DIR[p], earth: earth[p], heaven: heaven[p], heavenExtra: extra[p] || undefined,
      star: stars[p], gate: gates[p], god: gods[p], kong: kongPalaces.has(p), horse: BRANCH_PALACE[horseB] === p,
      luck: p === 5 ? '平' : sc >= 2 ? '吉' : sc <= -2 ? '凶' : '平', notes,
    });
  }
  return {
    time: `${wall.year}-${String(wall.month).padStart(2, '0')}-${String(wall.day).padStart(2, '0')} ${String(wall.hour).padStart(2, '0')}:${String(wall.minute).padStart(2, '0')}`,
    ganzhi: { day: ganzhiName(dIdx), hour: ganzhiName(hIdx) },
    jieqi, dun, yuan, ju, juName: `${dun}遁${'一二三四五六七八九'[ju - 1]}局（${jieqi}${yuan}）`,
    xunShou: `${xunShou}${xunYi}`, zhiFu, zhiShi, zhiFuPalace, zhiShiPalace: gp,
    kongwang: kong.map((b) => BRANCHES[b]), horse: BRANCHES[horseB],
    palaces, method: '时家奇门 · 转盘 · 拆补法定局；中五宫寄坤二',
  };
}

/** 按所问之事取用神（常用取法），并给出最宜方位 */
export const QIMEN_TOPICS: Record<string, { gate?: string; star?: string; god?: string; stem?: string; note: string }> = {
  求财: { gate: '生门', stem: '戊', note: '求财以生门为用，戊为资本' },
  事业: { gate: '开门', note: '工作、职位以开门为用，兼看值符' },
  婚恋: { god: '六合', stem: '乙', note: '婚恋以六合为用，乙为女方、庚为男方' },
  考试: { gate: '景门', star: '天辅', note: '考试、文书以景门、天辅为用' },
  出行: { gate: '开门', note: '出行看开门与马星方位' },
  健康: { star: '天心', note: '求医以天心为医生、乙为药，天芮为病' },
  谈判: { god: '六合', gate: '开门', note: '合作谈判看六合、开门' },
  诉讼: { gate: '开门', star: '天柱', note: '官司看开门、惊门与值符' },
};
export function qimenAdvice(c: QimenChart, topic: string) {
  const t = QIMEN_TOPICS[topic] || QIMEN_TOPICS['事业'];
  const hit = c.palaces.filter((p) => p.palace !== 5 && ((t.gate && p.gate === t.gate) || (t.star && p.star === t.star) || (t.god && p.god === t.god) || (t.stem && p.heaven === t.stem)));
  const best = [...c.palaces].filter((p) => p.palace !== 5).sort((a, b) => ({ 吉: 2, 平: 1, 凶: 0 }[b.luck] - { 吉: 2, 平: 1, 凶: 0 }[a.luck]));
  return { topic, note: t.note, usePalaces: hit.map((p) => ({ palace: p.palace, name: p.name, direction: p.direction, luck: p.luck, gate: p.gate, star: p.star, god: p.god, heaven: p.heaven, notes: p.notes })), goodDirections: best.filter((p) => p.luck === '吉').map((p) => p.direction), badDirections: c.palaces.filter((p) => p.luck === '凶').map((p) => p.direction) };
}
