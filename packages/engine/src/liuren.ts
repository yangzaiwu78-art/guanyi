// 大六壬：月将加时成天地盘、四课、三传（九宗门）、十二天将、六亲、旬空
import { BRANCHES, BRANCH_ELEMENT, STEMS, STEM_ELEMENT, elementRelation, ganzhiName, mod, type Element } from './constants';
import { JIEQI_BY_ANGLE, dayGanzhiIndex, hourBranchOf, jdnFromYmd } from './calendar';
import { jdFromDate, solarLongitude, ttFromUt } from './astro';
import { utcToWall } from './time';

/** 月将：以中气换将（雨水后亥将登明……冬至后丑将大吉、大寒后子将神后） */
const ZHONGQI_JIANG: Record<string, number> = { 雨水: 11, 春分: 10, 谷雨: 9, 小满: 8, 夏至: 7, 大暑: 6, 处暑: 5, 秋分: 4, 霜降: 3, 小雪: 2, 冬至: 1, 大寒: 0 };
export const JIANG_NAMES = ['神后', '大吉', '功曹', '太冲', '天罡', '太乙', '胜光', '小吉', '传送', '从魁', '河魁', '登明'];
/** 日干寄宫 */
const JIGONG = [2, 4, 5, 7, 5, 7, 8, 10, 11, 1];
export const TIANJIANG = ['贵人', '螣蛇', '朱雀', '六合', '勾陈', '青龙', '天空', '白虎', '太常', '玄武', '太阴', '天后'];
// 贵人：甲戊庚牛羊，乙己鼠猴乡，丙丁猪鸡位，壬癸兔蛇藏，六辛逢马虎（[昼, 夜]）
const GUIREN: [number, number][] = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [1, 7], [6, 2], [3, 5], [3, 5]];
// 三刑：子卯、寅巳申、丑戌未；辰午酉亥自刑
const XING: Record<number, number> = { 0: 3, 3: 0, 2: 5, 5: 8, 8: 2, 1: 10, 10: 7, 7: 1, 4: 4, 6: 6, 9: 9, 11: 11 };
// 天干五合
const GAN_HE = [5, 6, 7, 8, 9, 0, 1, 2, 3, 4];
const isYangStem = (s: number) => s % 2 === 0;
const isYangBranch = (b: number) => b % 2 === 0;

export interface Ke { index: number; upper: number; lower: number; lowerLabel: string; upperName: string; relation: '下贼上' | '上克下' | '' }
export interface LiurenChart {
  time: string; dayGz: string; hourGz: string; jieqi: string;
  yueJiang: { branch: string; name: string }; zhanShi: string;
  /** 地盘（子…亥）上所临天盘地支 */
  tianpan: string[];
  ke: Ke[];
  sanchuan: { pos: '初传' | '中传' | '末传'; branch: string; liuqin: string; jiang: string; kong: boolean }[];
  method: string; methodNote: string;
  guiren: { branch: string; day: boolean; forward: boolean };
  /** 天盘各支所乘天将 */
  jiangOf: Record<string, string>;
  kongwang: string[];
}

const liuqinOf = (dayEl: Element, el: Element) => {
  const r = elementRelation(dayEl, el);
  return r === '同' ? '兄弟' : r === '生' ? '子孙' : r === '克' ? '妻财' : r === '被克' ? '官鬼' : '父母';
};

export function computeLiuren(timeMs: number, offsetMinutes = 480): LiurenChart {
  const wall = utcToWall(timeMs, offsetMinutes);
  const lon = solarLongitude(ttFromUt(jdFromDate(new Date(timeMs))));
  const jieqi = JIEQI_BY_ANGLE[Math.floor(lon / 15) * 15 % 360];
  // 当前中气（向前找最近的中气）
  const zqAngle = Math.floor(mod(lon - 330, 360) / 30) * 30 + 330;
  const zq = JIEQI_BY_ANGLE[mod(zqAngle, 360)];
  const yj = ZHONGQI_JIANG[zq];
  let jdn = jdnFromYmd(wall.year, wall.month, wall.day);
  if (wall.hour >= 23) jdn += 1;
  const dIdx = dayGanzhiIndex(jdn);
  const ds = dIdx % 10, db = dIdx % 12;
  const hb = hourBranchOf(wall.hour);
  const hs = mod((ds % 5) * 2 + hb, 10);
  // 天盘：月将加占时
  const tian = (b: number) => mod(yj + (b - hb), 12);
  const under = (t: number) => mod(t - yj + hb, 12); // 天盘某支所临地盘
  const dayEl = STEM_ELEMENT[ds];
  // 四课
  const g = JIGONG[ds];
  const k1u = tian(g), k2u = tian(k1u), k3u = tian(db), k4u = tian(k3u);
  const raw: [number, number, string][] = [[k1u, -1, STEMS[ds]], [k2u, k1u, BRANCHES[k1u]], [k3u, db, BRANCHES[db]], [k4u, k3u, BRANCHES[k3u]]];
  const elOfLower = (lower: number) => (lower === -1 ? dayEl : BRANCH_ELEMENT[lower]);
  const ke: Ke[] = raw.map(([u, l, label], i) => {
    const le = elOfLower(l), ue = BRANCH_ELEMENT[u];
    const r = elementRelation(le, ue);
    return { index: i + 1, upper: u, lower: l, lowerLabel: label, upperName: BRANCHES[u], relation: r === '克' ? '下贼上' : r === '被克' ? '上克下' : '' };
  });
  const chuan = (first: number) => [first, tian(first), tian(tian(first))];
  const yinYangSame = (b: number) => isYangBranch(b) === isYangStem(ds);
  let method = '', note = '';
  let sc: number[] = [];
  const fuyin = tian(0) === 0, fanyin = tian(0) === 6;
  const pick = (cands: Ke[], label: string) => {
    // 去重（同一上神只算一次）
    const uniq = cands.filter((c, i) => cands.findIndex((x) => x.upper === c.upper) === i);
    if (uniq.length === 1) { method = label; return uniq[0].upper; }
    const same = uniq.filter((c) => yinYangSame(c.upper));
    if (same.length === 1) { method = '比用'; note = `多课${label === '重审' ? '下贼上' : '上克下'}，取与日干阴阳相同者`; return same[0].upper; }
    // 涉害：取临孟（寅申巳亥）者，次仲，再季；仍同则阳日取干上、阴日取支上
    const pool = same.length ? same : uniq;
    const rank = (c: Ke) => { const l = c.lower === -1 ? g : c.lower; return [2, 8, 5, 11].includes(l) ? 0 : [0, 6, 3, 9].includes(l) ? 1 : 2; };
    pool.sort((a, b) => rank(a) - rank(b) || (isYangStem(ds) ? a.index - b.index : b.index - a.index));
    method = '涉害'; note = '多课俱比或俱不比，按「孟深仲浅」取临孟者（简法）';
    return pool[0].upper;
  };
  if (fuyin) {
    method = '伏吟';
    const first = isYangStem(ds) ? k1u : k3u;
    const x1 = XING[first];
    const mid = x1 === first ? (isYangStem(ds) ? k3u : k1u) : x1;
    const x2 = XING[mid];
    const last = x2 === mid || x2 === first ? mod(mid + 6, 12) : x2;
    sc = [first, mid, last]; note = '天地盘同位：阳日取干上神、阴日取支上神为初传，以刑传中末（自刑取冲）';
  } else {
    const zei = ke.filter((k) => k.relation === '下贼上'), kk = ke.filter((k) => k.relation === '上克下');
    if (zei.length) sc = chuan(pick(zei, '重审'));
    else if (kk.length) sc = chuan(pick(kk, '元首'));
    else {
      // 遥克：先取上神克日干（蒿矢），再取日干克上神（弹射）
      const haoshi = ke.slice(1).filter((k) => elementRelation(BRANCH_ELEMENT[k.upper], dayEl) === '克');
      const tanshe = ke.slice(1).filter((k) => elementRelation(dayEl, BRANCH_ELEMENT[k.upper]) === '克');
      if (fanyin) {
        const ma = ({ 8: 2, 0: 2, 4: 2, 2: 8, 6: 8, 10: 8, 5: 11, 9: 11, 1: 11, 11: 5, 3: 5, 7: 5 } as Record<number, number>)[db];
        method = '返吟'; note = '天地盘相冲且无克：取日支驿马为初传，支上神为中传，干上神为末传';
        sc = [ma, k3u, k1u];
      } else if (haoshi.length || tanshe.length) {
        const c = haoshi.length ? haoshi : tanshe;
        sc = chuan(pick(c, haoshi.length ? '遥克·蒿矢' : '遥克·弹射'));
        if (!method.startsWith('遥克')) method = `遥克（${method}）`;
      } else {
        const distinct = new Set(ke.map((k) => `${k.upper}-${k.lower}`)).size;
        const bazhuan = g === db;
        if (bazhuan) {
          method = '八专';
          const first = isYangStem(ds) ? mod(k1u + 2, 12) : mod(k4u - 2, 12);
          sc = [first, k1u, k1u]; note = '干支同位：阳日从干上神顺数三位，阴日从第四课上神逆数三位，中末俱取干上神';
        } else if (distinct < 4) {
          method = '别责';
          const first = isYangStem(ds) ? tian(JIGONG[GAN_HE[ds]]) : [mod(db + 4, 12), mod(db + 8, 12)].sort((a, b) => mod(a - db, 12) - mod(b - db, 12))[0];
          sc = [first, k1u, k1u]; note = '四课不备：阳日取干合之上神，阴日取支三合之前一辰，中末俱取干上神';
        } else {
          method = '昂星';
          const first = isYangStem(ds) ? tian(9) : under(9);
          sc = isYangStem(ds) ? [first, k3u, k1u] : [first, k1u, k3u];
          note = '无克无遥：阳日取地盘酉上神，阴日取天盘酉下神为初传';
        }
      }
    }
  }
  if (!note && method === '重审') note = '下贼上，以下贼上之上神为初传';
  if (!note && method === '元首') note = '上克下，以上克下之上神为初传';
  // 贵人与十二天将
  const day = hb >= 3 && hb <= 8; // 卯至申为昼
  const gr = GUIREN[ds][day ? 0 : 1];
  const grUnder = under(gr);
  const forward = [11, 0, 1, 2, 3, 4].includes(grUnder); // 贵人临亥子丑寅卯辰顺行，临巳午未申酉戌逆行
  const jiangOf: Record<string, string> = {};
  for (let i = 0; i < 12; i++) jiangOf[BRANCHES[mod(gr + (forward ? i : -i), 12)]] = TIANJIANG[i];
  const xun = dIdx - (dIdx % 10);
  const kong = [mod((xun % 12) + 10, 12), mod((xun % 12) + 11, 12)];
  return {
    time: `${wall.year}-${String(wall.month).padStart(2, '0')}-${String(wall.day).padStart(2, '0')} ${String(wall.hour).padStart(2, '0')}:${String(wall.minute).padStart(2, '0')}`,
    dayGz: ganzhiName(dIdx), hourGz: STEMS[hs] + BRANCHES[hb], jieqi,
    yueJiang: { branch: BRANCHES[yj], name: JIANG_NAMES[yj] }, zhanShi: BRANCHES[hb],
    tianpan: BRANCHES.map((_, b) => BRANCHES[tian(b)]),
    ke, method, methodNote: note,
    sanchuan: sc.map((b, i) => ({ pos: (['初传', '中传', '末传'] as const)[i], branch: BRANCHES[b], liuqin: liuqinOf(dayEl, BRANCH_ELEMENT[b]), jiang: '', kong: kong.includes(b) })).map((x) => ({ ...x, jiang: jiangOf[x.branch] })),
    guiren: { branch: BRANCHES[gr], day, forward }, jiangOf, kongwang: kong.map((b) => BRANCHES[b]),
  };
}
