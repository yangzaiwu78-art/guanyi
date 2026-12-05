// 黄历：干支、农历、节气、建除十二神、黄道黑道、二十八宿、吉神方位、冲煞、彭祖百忌、宜忌（建除为主，参天德月德天赦四废四离四绝杨公忌）、时辰吉凶、择日
import { BRANCHES, STEMS, ZODIAC, branchRelations, ganzhiName, mod, nayin } from './constants';
import {
  dayGanzhiIndex, festivalsOf, hourStem, jdnFromYmd, lunarFromJdn, monthInfoAt, monthStem, solarTermOnDay, weekdayOfJdn, yearGanzhiIndexAt, ymdFromJdn,
} from './calendar';

const JIANCHU = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'];
const JIANCHU_YIJI: Record<string, [string[], string[]]> = {
  建: [['出行', '上任', '求职', '祈福', '会友'], ['动土', '开仓', '安葬']],
  除: [['扫舍', '沐浴', '求医', '治病', '解除'], ['嫁娶', '远行', '开市']],
  满: [['祭祀', '祈福', '开市', '交易', '纳财'], ['栽种', '下葬', '上任']],
  平: [['修饰', '涂泥', '平治道路'], ['开渠', '栽种', '嫁娶']],
  定: [['嫁娶', '签约', '交易', '纳畜', '入学'], ['诉讼', '出行', '求医']],
  执: [['捕捉', '修造', '纳财'], ['开市', '移徙', '出行']],
  破: [['破屋', '拆卸', '求医'], ['嫁娶', '开市', '签约', '出行', '入宅', '安葬']],
  危: [['安床', '祭祀', '祈福'], ['登高', '行船', '出行']],
  成: [['嫁娶', '开市', '入宅', '签约', '入学', '出行', '求职'], ['诉讼']],
  收: [['纳财', '收账', '入学', '纳畜'], ['安葬', '出行', '开市']],
  开: [['开市', '嫁娶', '入学', '入宅', '出行', '求职', '签约'], ['安葬', '动土']],
  闭: [['筑堤', '安葬', '补垣'], ['开市', '出行', '求医', '嫁娶']],
};
const HUANGDAO_GODS = ['青龙', '明堂', '天刑', '朱雀', '金匮', '天德', '白虎', '玉堂', '天牢', '玄武', '司命', '勾陈'];
const HUANGDAO_GOOD = new Set(['青龙', '明堂', '金匮', '天德', '玉堂', '司命']);
// 子午申、丑未戌、寅申子、卯酉寅、辰戌辰、巳亥午：月（日）支 → 青龙起位
const QINGLONG_START = [8, 10, 0, 2, 4, 6, 8, 10, 0, 2, 4, 6];
const godOf = (base: number, target: number) => HUANGDAO_GODS[mod(target - QINGLONG_START[base], 12)];

const PENGZU_STEM = ['甲不开仓财物耗散', '乙不栽植千株不长', '丙不修灶必见灾殃', '丁不剃头头必生疮', '戊不受田田主不祥', '己不破券二比并亡', '庚不经络织机虚张', '辛不合酱主人不尝', '壬不汲水更难提防', '癸不词讼理弱敌强'];
const PENGZU_BRANCH = ['子不问卜自惹祸殃', '丑不冠带主不还乡', '寅不祭祀神鬼不尝', '卯不穿井水泉不香', '辰不哭泣必主重丧', '巳不远行财物伏藏', '午不苫盖屋主更张', '未不服药毒气入肠', '申不安床鬼祟入房', '酉不会客醉坐颠狂', '戌不吃犬作怪上床', '亥不嫁娶不利新郎'];
const SHA_DIRECTION = (b: number) => ({ 0: '南', 4: '南', 8: '南', 2: '北', 6: '北', 10: '北', 11: '西', 3: '西', 7: '西', 5: '东', 9: '东', 1: '东' } as Record<number, string>)[b];
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

// 二十八宿：[宿名, 七政, 动物, 吉凶]；JDN 偏移已用 2025-01-01（参宿）、2026-10-17（氐宿）校验
const XIU: [string, string, string, '吉' | '凶'][] = [
  ['角', '木', '蛟', '吉'], ['亢', '金', '龙', '凶'], ['氐', '土', '貉', '凶'], ['房', '日', '兔', '吉'], ['心', '月', '狐', '凶'], ['尾', '火', '虎', '吉'], ['箕', '水', '豹', '吉'],
  ['斗', '木', '獬', '吉'], ['牛', '金', '牛', '凶'], ['女', '土', '蝠', '凶'], ['虚', '日', '鼠', '凶'], ['危', '月', '燕', '凶'], ['室', '火', '猪', '吉'], ['壁', '水', '貐', '吉'],
  ['奎', '木', '狼', '吉'], ['娄', '金', '狗', '吉'], ['胃', '土', '雉', '吉'], ['昴', '日', '鸡', '凶'], ['毕', '月', '乌', '吉'], ['觜', '火', '猴', '凶'], ['参', '水', '猿', '吉'],
  ['井', '木', '犴', '吉'], ['鬼', '金', '羊', '凶'], ['柳', '土', '獐', '凶'], ['星', '日', '马', '凶'], ['张', '月', '鹿', '吉'], ['翼', '火', '蛇', '凶'], ['轸', '水', '蚓', '吉'],
];
const XIU_GROUP = ['东方青龙', '北方玄武', '西方白虎', '南方朱雀'];
export const xiuOf = (jdn: number) => mod(jdn + 11, 28);
const XISHEN = ['东北', '西北', '西南', '正南', '东南', '东北', '西北', '西南', '正南', '东南'];
const CAISHEN = ['东北', '东北', '西南', '西南', '正北', '正北', '正东', '正东', '正南', '正南'];
// 福神、阳贵神、阴贵神：采用通行老黄历一派（贵神取「庚辛逢马虎」），按日干 甲→癸
const FUSHEN = ['正北', '西南', '西北', '东南', '东北', '正北', '西南', '西北', '东南', '东北'];
const YANGGUI = ['西南', '西南', '正西', '西北', '东北', '正北', '正南', '东北', '正东', '东南'];
const YINGUI = ['东北', '正北', '西北', '正西', '西南', '西南', '东北', '正南', '东南', '正东'];
// 天德（按月支，寅月起）：天干或地支
const TIANDE_BY_MONTH: Record<number, string> = { 2: '丁', 3: '申', 4: '壬', 5: '辛', 6: '亥', 7: '甲', 8: '癸', 9: '寅', 10: '丙', 11: '乙', 0: '巳', 1: '庚' };
// 月德（三合局）：寅午戌丙、申子辰壬、亥卯未甲、巳酉丑庚
const YUEDE_BY_MONTH = (mb: number) => (([2, 6, 10].includes(mb) ? '丙' : [8, 0, 4].includes(mb) ? '壬' : [11, 3, 7].includes(mb) ? '甲' : '庚'));
const seasonOf = (mb: number) => ([2, 3, 4].includes(mb) ? 0 : [5, 6, 7].includes(mb) ? 1 : [8, 9, 10].includes(mb) ? 2 : 3);
const TIANSHE = ['戊寅', '甲午', '戊申', '甲子'];
const SIFEI = [['庚申', '辛酉'], ['壬子', '癸亥'], ['甲寅', '乙卯'], ['丙午', '丁巳']];
const YANGGONG: [number, number][] = [[1, 13], [2, 11], [3, 9], [4, 7], [5, 5], [6, 3], [7, 1], [7, 29], [8, 27], [9, 25], [10, 23], [11, 21], [12, 19]];
const BIG_EVENTS = ['嫁娶', '开市', '入宅', '动土', '安葬', '出行', '签约'];

export interface HourInfo { branch: string; ganzhi: string; range: string; god: string; good: boolean; chong: string }
export interface Almanac {
  date: string; weekday: string; lunar: string; lunarMonthDay: string;
  yearGz: string; monthGz: string; dayGz: string; zodiac: string; nayin: string;
  solarTerm?: string; festivals: string[];
  jianchu: string; huangdao: { god: string; good: boolean };
  chong: string; sha: string; pengzu: string[];
  yi: string[]; ji: string[];
  hours: HourInfo[];
  /** 值日星宿 */
  xiu: { name: string; full: string; group: string; luck: '吉' | '凶' };
  /** 吉神方位 */
  directions: { xishen: string; caishen: string; fushen: string; yanggui: string; yingui: string };
  /** 当日吉神、凶煞 */
  jishen: string[]; xiongsha: string[];
  /** 当日总体：大吉 / 吉 / 平 / 不宜大事 */
  level: '大吉' | '吉' | '平' | '不宜大事';
  note: string;
}

export function almanac(y: number, m: number, d: number): Almanac {
  const jdn = jdnFromYmd(y, m, d);
  const noonUtc = Date.UTC(y, m - 1, d, 4); // 北京时间正午
  const dgz = dayGanzhiIndex(jdn);
  const mi = monthInfoAt(noonUtc);
  const yg = yearGanzhiIndexAt(noonUtc).index;
  const mgzStem = monthStem(yg % 10, mi.monthIndex);
  const mgz = ganzhiName([...Array(60).keys()].find((k) => k % 10 === mgzStem && k % 12 === mi.branch)!);
  const db = dgz % 12, ds = dgz % 10;
  const jc = JIANCHU[mod(db - mi.branch, 12)];
  const god = godOf(mi.branch, db);
  const good = HUANGDAO_GOOD.has(god);
  let [yi, ji] = JIANCHU_YIJI[jc].map((a) => a.slice());
  if (jc === '破') yi = ['诸事不宜'], ji = ['大事勿用'];
  const chongB = mod(db + 6, 12);
  const l = lunarFromJdn(jdn);
  const dayName = ganzhiName(dgz);
  const jishen: string[] = [], xiongsha: string[] = [];
  const ss = seasonOf(mi.branch);
  if (good) jishen.push(god);
  const td = TIANDE_BY_MONTH[mi.branch];
  if (td === STEMS[ds] || td === BRANCHES[db]) jishen.push('天德');
  if (YUEDE_BY_MONTH(mi.branch) === STEMS[ds]) jishen.push('月德');
  if (TIANSHE[ss] === dayName) jishen.push('天赦');
  if (!good) xiongsha.push(god);
  if (jc === '破') xiongsha.push('月破');
  if (SIFEI[ss].includes(dayName)) xiongsha.push('四废');
  const nextTerm = solarTermOnDay(jdn + 1)?.name;
  if (nextTerm && ['春分', '夏至', '秋分', '冬至'].includes(nextTerm)) xiongsha.push('四离');
  if (nextTerm && ['立春', '立夏', '立秋', '立冬'].includes(nextTerm)) xiongsha.push('四绝');
  if (!l.leap && YANGGONG.some(([mm, dd]) => mm === l.month && dd === l.day)) xiongsha.push('杨公忌');
  const xiu = XIU[xiuOf(jdn)];
  const add = (arr: string[], items: string[]) => { for (const x of items) if (!arr.includes(x)) arr.push(x); };
  if (jishen.includes('天赦')) add(yi, ['祭祀', '祈福', '解除', '求医']);
  if (jishen.includes('天德') || jishen.includes('月德')) add(yi, ['祭祀', '祈福', '求职', '入学']);
  const severe = xiongsha.some((x) => ['四废', '四离', '四绝', '杨公忌', '月破'].includes(x));
  if (severe) { yi = yi.filter((x) => !BIG_EVENTS.includes(x)); add(ji, BIG_EVENTS.filter((x) => !ji.includes(x))); if (!yi.length) yi = ['祭祀', '扫舍']; }
  const level: Almanac['level'] = severe ? '不宜大事' : jishen.length >= 3 || (jishen.length >= 2 && xiu[3] === '吉') ? '大吉' : good || jishen.length ? '吉' : '平';
  const term = solarTermOnDay(jdn);
  const hours: HourInfo[] = Array.from({ length: 12 }, (_, hb) => {
    const g = godOf(db, hb);
    const hs = hourStem(ds, hb);
    return { branch: BRANCHES[hb], ganzhi: STEMS[hs] + BRANCHES[hb], range: `${String(mod(hb * 2 - 1, 24)).padStart(2, '0')}:00-${String(hb * 2 + 1).padStart(2, '0')}:00`, god: g, good: HUANGDAO_GOOD.has(g), chong: ZODIAC[mod(hb + 6, 12)] };
  });
  const ymd = ymdFromJdn(jdn);
  return {
    date: `${ymd.year}-${String(ymd.month).padStart(2, '0')}-${String(ymd.day).padStart(2, '0')}`, weekday: '星期' + WEEK[weekdayOfJdn(jdn)],
    lunar: l.text, lunarMonthDay: l.monthName + l.dayName,
    yearGz: ganzhiName(yg), monthGz: mgz, dayGz: ganzhiName(dgz), zodiac: ZODIAC[yg % 12], nayin: nayin(dgz),
    solarTerm: term?.name, festivals: festivalsOf(jdn),
    jianchu: jc + '日', huangdao: { god, good },
    chong: `冲${ZODIAC[chongB]}（${STEMS[mod(ds + 6, 10)]}${BRANCHES[chongB]}）`, sha: '煞' + SHA_DIRECTION(db),
    pengzu: [PENGZU_STEM[ds], PENGZU_BRANCH[db]],
    yi, ji, hours,
    xiu: { name: xiu[0], full: `${xiu[0]}${xiu[1]}${xiu[2]}`, group: XIU_GROUP[Math.floor(xiuOf(jdn) / 7)], luck: xiu[3] },
    directions: { xishen: XISHEN[ds], caishen: CAISHEN[ds], fushen: FUSHEN[ds], yanggui: YANGGUI[ds], yingui: YINGUI[ds] },
    jishen, xiongsha, level,
    note: '宜忌以建除十二神为主，参考黄道黑道、天德、月德、天赦、月破、四废、四离、四绝、杨公忌日；结婚、搬家等大事建议再结合个人八字择日。',
  };
}

export const ZERI_EVENTS = ['嫁娶', '入宅', '开市', '出行', '签约', '动土', '安葬', '求医', '入学', '求职'] as const;

export interface ZeriPerson { name: string; branches: number[]; fav: string[]; ji: string[] }
const STEM_EL = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
const BRANCH_EL = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];
/**
 * 择日：在未来 days 天内挑选宜某事的日子。
 * - 排除与当事人年支、日支相冲的日子；
 * - persons 给出当事人喜用、忌神五行时，日干支五行为喜用加分、为忌神减分（个人择日）；
 * - 同时给出当天不冲当事人的黄道吉时。
 */
export function selectDays(event: string, from: { y: number; m: number; d: number }, days: number, personBranches: number[] = [], persons: ZeriPerson[] = []) {
  const start = jdnFromYmd(from.y, from.m, from.d);
  const allBranches = [...new Set([...personBranches, ...persons.flatMap((p) => p.branches)])];
  const res: { date: string; lunar: string; dayGz: string; jianchu: string; huangdao: string; score: number; reasons: string[]; hours: string[]; level: string }[] = [];
  for (let i = 0; i < days; i++) {
    const { year, month, day } = ymdFromJdn(start + i);
    const a = almanac(year, month, day);
    if (!a.yi.includes(event) || a.ji.includes(event) || a.level === '不宜大事') continue;
    const db = BRANCHES.indexOf(a.dayGz[1] as (typeof BRANCHES)[number]);
    const ds = STEMS.indexOf(a.dayGz[0] as (typeof STEMS)[number]);
    const reasons: string[] = [`${a.jianchu}宜${event}`];
    let score = 60;
    if (a.huangdao.good) { score += 20; reasons.push(`${a.huangdao.god}黄道日`); } else reasons.push(`${a.huangdao.god}黑道日`);
    for (const g of a.jishen.filter((x) => ['天德', '月德', '天赦'].includes(x))) { score += 8; reasons.push(`${g}日`); }
    if (a.xiu.luck === '吉') { score += 4; reasons.push(`${a.xiu.full}（吉宿）`); }
    let clash = false;
    for (const pb of allBranches) {
      const r = branchRelations(db, pb);
      if (r.includes('冲')) { clash = true; reasons.push(`日支冲当事人${BRANCHES[pb]}`); }
      if (r.includes('六合') || r.includes('半合')) { score += 8; reasons.push(`日支与当事人${BRANCHES[pb]}相合`); }
    }
    if (clash) continue;
    for (const p of persons) {
      const se = STEM_EL[ds], be = BRANCH_EL[db];
      const good = [se, be].filter((e) => p.fav.includes(e)), bad = [se, be].filter((e) => p.ji.includes(e));
      score += good.length * 6 - bad.length * 6;
      if (good.length) reasons.push(`日干支${[...new Set(good)].join('')}为${p.name}喜用`);
      if (bad.length) reasons.push(`日干支${[...new Set(bad)].join('')}为${p.name}忌神`);
    }
    const hours = a.hours.filter((h) => h.good && !allBranches.some((pb) => branchRelations(BRANCHES.indexOf(h.branch as (typeof BRANCHES)[number]), pb).includes('冲'))).map((h) => `${h.branch}时 ${h.range}`);
    res.push({ date: a.date, lunar: a.lunarMonthDay, dayGz: a.dayGz, jianchu: a.jianchu, huangdao: a.huangdao.god, score, reasons, hours, level: a.level });
  }
  return res.sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
}
