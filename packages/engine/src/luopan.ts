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

/** 盘面各层（半径为相对值 0–1，由内向外） */
export function luopanRings(): LuopanRing[] {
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
  };
}
