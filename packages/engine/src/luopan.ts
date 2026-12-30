// 罗盘：各层盘面数据（供网页与手机端绘制）与读数（正针 / 中针 / 缝针、三元龙、兼向、空亡、节气）
import { mod, type Element } from './constants';
import { JIEQI_BY_ANGLE } from './calendar';
import { MOUNTAINS, mountainOf, PALACE_DIR } from './fengshui';

export const MOUNTAIN_ELEMENT: Record<string, Element> = {
  壬: '水', 子: '水', 癸: '水', 亥: '水', 甲: '木', 卯: '木', 乙: '木', 寅: '木', 巽: '木', 丙: '火', 午: '火', 丁: '火', 巳: '火',
  庚: '金', 酉: '金', 辛: '金', 申: '金', 乾: '金', 辰: '土', 戌: '土', 丑: '土', 未: '土', 坤: '土', 艮: '土',
};
const YANG = new Set(['壬', '艮', '寅', '甲', '巽', '巳', '丙', '坤', '申', '庚', '乾', '亥']);
// 三元龙：子午卯酉乾坤艮巽为天元，寅申巳亥癸丁乙辛为人元，甲庚丙壬辰戌丑未为地元
const YUAN_OF: Record<string, string> = {};
MOUNTAINS.forEach((m, i) => { YUAN_OF[m] = ['天', '人', '地'][i % 3]; });

export interface LuopanLabel { text: string; angle: number; sub?: string; element?: Element; yang?: boolean; strong?: boolean }
export interface LuopanRing { key: string; name: string; inner: number; outer: number; labels: LuopanLabel[]; /** 分隔线角度 */ divisions: number[]; symbol?: boolean }

const TRIGRAM_SYMBOL: Record<string, string> = { 乾: '☰', 兑: '☱', 离: '☲', 震: '☳', 巽: '☴', 坎: '☵', 艮: '☶', 坤: '☷' };
// 先天八卦方位：乾南、坤北、离东、坎西、兑东南、震东北、巽西南、艮西北
const XIANTIAN: [string, number][] = [['坤', 0], ['震', 45], ['离', 90], ['兑', 135], ['乾', 180], ['巽', 225], ['坎', 270], ['艮', 315]];
// 后天八卦方位与洛书数
const HOUTIAN: [string, number, number][] = [['坎', 0, 1], ['艮', 45, 8], ['震', 90, 3], ['巽', 135, 4], ['离', 180, 9], ['坤', 225, 2], ['兑', 270, 7], ['乾', 315, 6]];
const EIGHT_DIR = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
const range = (n: number, step: number, start = 0) => Array.from({ length: n }, (_, i) => start + i * step);

// 八煞（八曜煞）：「坎龙坤兔震山猴，巽鸡乾马兑蛇头，艮虎离猪为煞曜」——坐山所在卦宫忌此地支方
export const BASHA: Record<string, string> = { 坎: '辰', 坤: '卯', 震: '申', 巽: '酉', 乾: '午', 兑: '巳', 艮: '寅', 离: '亥' };
// 黄泉（四路黄泉）：「庚丁坤上是黄泉，乙丙须防巽水先，甲癸向中忧见艮，辛壬水路怕当乾」，四维向反之
export const HUANGQUAN: Record<string, string> = { 庚: '坤', 丁: '坤', 乙: '巽', 丙: '巽', 甲: '艮', 癸: '艮', 辛: '乾', 壬: '乾', 坤: '庚丁', 巽: '乙丙', 艮: '甲癸', 乾: '辛壬' };
// 双山五行（三合五行）：一干（维）配一支，五行从地支三合局
const SHUANGSHAN: [string, Element][] = [['壬子', '水'], ['癸丑', '金'], ['艮寅', '火'], ['甲卯', '木'], ['乙辰', '水'], ['巽巳', '金'], ['丙午', '火'], ['丁未', '木'], ['坤申', '水'], ['庚酉', '金'], ['辛戌', '火'], ['乾亥', '木']];
const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
/**
 * 穿山七十二龙：每个双山（30°）分六格、每格 5°，首格为空（以干维名记），其后五格为该支的五个甲子，
 * 甲子起于壬山（子组：甲子 丙子 戊子 庚子 壬子；丑组：乙丑 丁丑 …）。丙、庚两旬为「珠宝」，传统取用。
 */
export function chuanShan72(): { angle: number; text: string; empty: boolean; zhubao: boolean }[] {
  const out: { angle: number; text: string; empty: boolean; zhubao: boolean }[] = [];
  SHUANGSHAN.forEach(([pair], k) => {
    for (let j = 0; j < 6; j++) {
      const angle = mod(337.5 + k * 30 + j * 5 + 2.5, 360);
      if (j === 0) { out.push({ angle, text: pair[0], empty: true, zhubao: false }); continue; }
      const idx = k + (j - 1) * 12; // 六十甲子序号
      const stem = STEMS[idx % 10];
      out.push({ angle, text: stem + BRANCHES[k], empty: false, zhubao: stem === '丙' || stem === '庚' });
    }
  });
  return out;
}

/** 完整盘各层的半径（标准盘沿用下方 luopanRings 里的默认值） */
const FULL_LAYOUT: Record<string, [number, number]> = {
  xiantian: [0.15, 0.225], houtian: [0.225, 0.31], basha: [0.31, 0.355], dir: [0.355, 0.415], di: [0.415, 0.515], yuan: [0.515, 0.56],
  shuangshan: [0.56, 0.605], ren: [0.605, 0.67], tian: [0.67, 0.735], huangquan: [0.735, 0.78], jieqi: [0.78, 0.84], long72: [0.84, 0.915], deg: [0.915, 1],
};

/** 盘面各层（半径为相对值 0–1，由内向外）。full=true 为完整盘：另加八煞、双山五行、黄泉、穿山七十二龙 */
export function luopanRings(full = false): LuopanRing[] {
  const base = standardRings();
  if (!full) return base;
  const eightDiv = range(8, 45, 22.5);
  const mDiv = range(24, 15, 7.5);
  const extra: LuopanRing[] = [
    { key: 'basha', name: '八煞（坐山忌方）', inner: 0, outer: 0, divisions: eightDiv, labels: HOUTIAN.map(([n, a]) => ({ text: BASHA[n], sub: n, angle: a })) },
    { key: 'shuangshan', name: '双山五行（三合）', inner: 0, outer: 0, divisions: range(12, 30, 337.5), labels: SHUANGSHAN.map(([p, el], k) => ({ text: el, sub: p, angle: mod(352.5 + k * 30, 360), element: el })) },
    { key: 'huangquan', name: '黄泉（向上看水）', inner: 0, outer: 0, divisions: mDiv, labels: MOUNTAINS.map((m, i) => ({ text: HUANGQUAN[m] || '', sub: m, angle: i * 15 })).filter((l) => l.text) },
    { key: 'long72', name: '穿山七十二龙', inner: 0, outer: 0, divisions: range(72, 5, 337.5).map((a) => mod(a, 360)), labels: chuanShan72().map((d) => ({ text: d.empty ? '' : d.text, sub: d.text, angle: d.angle, strong: d.zhubao })).filter((l) => l.text) },
  ];
  const order = ['xiantian', 'houtian', 'basha', 'dir', 'di', 'yuan', 'shuangshan', 'ren', 'tian', 'huangquan', 'jieqi', 'long72', 'deg'];
  const all = [...base, ...extra];
  return order.map((k) => { const r = all.find((x) => x.key === k)!; const [inner, outer] = FULL_LAYOUT[k]; return { ...r, inner, outer }; });
}

function standardRings(): LuopanRing[] {
  const eightDiv = range(8, 45, 22.5);
  const mDiv = range(24, 15, 7.5);
  return [
    { key: 'xiantian', name: '先天八卦', inner: 0.15, outer: 0.24, symbol: true, divisions: eightDiv, labels: XIANTIAN.map(([n, a]) => ({ text: TRIGRAM_SYMBOL[n], sub: n, angle: a })) },
    { key: 'houtian', name: '后天八卦 · 洛书', inner: 0.24, outer: 0.35, divisions: eightDiv, labels: HOUTIAN.map(([n, a, num]) => ({ text: n, sub: String(num), angle: a, strong: true })) },
    { key: 'dir', name: '八方', inner: 0.35, outer: 0.43, divisions: eightDiv, labels: EIGHT_DIR.map((d, i) => ({ text: d, angle: i * 45 })) },
    { key: 'di', name: '地盘正针（立向）', inner: 0.43, outer: 0.55, divisions: mDiv, labels: MOUNTAINS.map((m, i) => ({ text: m, angle: i * 15, element: MOUNTAIN_ELEMENT[m], yang: YANG.has(m), strong: true })) },
    { key: 'yuan', name: '三元龙', inner: 0.55, outer: 0.61, divisions: mDiv, labels: MOUNTAINS.map((m, i) => ({ text: YUAN_OF[m], angle: i * 15 })) },
    { key: 'ren', name: '人盘中针（消砂）', inner: 0.61, outer: 0.7, divisions: range(24, 15, 0), labels: MOUNTAINS.map((m, i) => ({ text: m, angle: mod(i * 15 - 7.5, 360), element: MOUNTAIN_ELEMENT[m] })) },
    { key: 'tian', name: '天盘缝针（纳水）', inner: 0.7, outer: 0.79, divisions: range(24, 15, 15), labels: MOUNTAINS.map((m, i) => ({ text: m, angle: mod(i * 15 + 7.5, 360), element: MOUNTAIN_ELEMENT[m] })) },
    { key: 'jieqi', name: '二十四节气', inner: 0.79, outer: 0.88, divisions: mDiv, labels: MOUNTAINS.map((_, i) => ({ text: JIEQI_BY_ANGLE[mod(270 + i * 15, 360)], angle: i * 15 })) },
    { key: 'deg', name: '周天度数', inner: 0.88, outer: 1, divisions: [], labels: range(36, 10).map((a) => ({ text: String(a), angle: a })) },
  ];
}

export interface LuopanReading {
  deg: number;
  facing: { name: string; palace: string; direction: string; yuan: string; yang: boolean; element: Element; offset: number };
  sitting: { name: string; palace: string; direction: string; yuan: string; yang: boolean; element: Element };
  text: string; // 例：子山午向兼癸丁
  jian: boolean;
  renPan: { facing: string; sitting: string };
  tianPan: { facing: string; sitting: string };
  jieqi: string;
  kongwang: '' | '小空亡' | '大空亡';
  warning: string;
  houseGua: string;
  /** 八煞：坐山卦宫所忌的地支方 */
  basha: string;
  /** 黄泉：向上要留意来去水的方位（地支向为空） */
  huangquan: string;
  /** 穿山七十二龙：坐山所在的那一格 */
  long72: { text: string; empty: boolean; zhubao: boolean };
}

/** 罗盘读数：deg 为朝向（向）的度数，0 为正北，顺时针 */
export function luopanReading(deg: number): LuopanReading {
  const d = Math.round(mod(deg, 360) * 10) / 10;
  const f = mountainOf(d), s = mountainOf(d + 180);
  const jian = Math.abs(f.offset) > 4.5;
  const side = f.offset > 0 ? 1 : -1;
  const nb = (deg0: number) => mountainOf(deg0 + side * 15).name;
  const text = `${s.name}山${f.name}向${jian ? `兼${nb(d + 180)}${nb(d)}` : ''}`;
  let kongwang: LuopanReading['kongwang'] = '';
  if (Math.abs(f.offset) >= 6) {
    kongwang = mountainOf(d + side * 3).palace !== f.palace ? '大空亡' : '小空亡';
  }
  const warning = kongwang === '大空亡'
    ? '朝向落在两卦交界（大空亡 / 出卦），传统上不宜立向，请复测或微调'
    : kongwang === '小空亡' ? '朝向落在两山交界（小空亡），阴阳差错，建议复测或微调' : jian ? '偏离本山中线超过 4.5°，属兼向，玄空需用替卦' : '';
  const info = (m: ReturnType<typeof mountainOf>) => ({ name: m.name, palace: m.palace, direction: PALACE_DIR[m.palace], yuan: m.yuan, yang: m.yang, element: MOUNTAIN_ELEMENT[m.name] });
  return {
    deg: d, facing: { ...info(f), offset: f.offset }, sitting: info(s), text, jian,
    renPan: { facing: mountainOf(d + 7.5).name, sitting: mountainOf(d + 187.5).name },
    tianPan: { facing: mountainOf(d - 7.5).name, sitting: mountainOf(d + 172.5).name },
    jieqi: JIEQI_BY_ANGLE[mod(270 + f.center, 360)],
    kongwang, warning, houseGua: `${s.palace}宅`,
    basha: BASHA[s.palace] || '', huangquan: HUANGQUAN[f.name] || '',
    long72: (() => { const sd = mod(d + 180, 360); const slot = Math.floor(mod(sd - 337.5, 360) / 5); const x = chuanShan72()[slot]; return { text: x.text, empty: x.empty, zhubao: x.zhubao }; })(),
  };
}
