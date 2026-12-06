// 汉字信息：康熙笔画、繁体、拼音、常用度、部首（约 2.2 万字，数据见 hanzi-data.ts）
// 五行取法：精选字库按字义；其余按部首（氵雨冫→水、火灬→火、木艹竹禾→木、金钅→金、土山→土）；再不行按字音（声母五音）。
import { HANZI_RAW } from './hanzi-data';
import type { Element } from './constants';

export interface HanziInfo {
  char: string;
  /** 计算康熙笔画所用的繁体字形 */
  trad: string;
  /** 康熙笔画（姓名学用） */
  kangxi: number;
  /** 规范字笔画（书写难度参考） */
  strokes: number;
  /** 读音，数字调（如 zhang1），第一个为常用读音 */
  readings: string[];
  /** 在 GB2312 常用字集内（户籍、输入法都没问题） */
  common: boolean;
  core: boolean;
  radical: number;
}

let MAP: Map<string, HanziInfo> | null = null;
function load() {
  if (MAP) return MAP;
  MAP = new Map();
  const byTrad: [string, HanziInfo][] = [];
  for (const line of HANZI_RAW.split('\n')) {
    const [cc, k, py, s, fl, rad] = line.split('|');
    const cps = Array.from(cc);
    const info: HanziInfo = { char: cps[0], trad: cps[1] || cps[0], kangxi: Number(k), readings: py.split(',').filter(Boolean), strokes: Number(s), common: fl.includes('g'), core: fl.includes('c'), radical: Number(rad) };
    MAP.set(info.char, info);
    if (cps[1]) byTrad.push([cps[1], info]);
  }
  // 输入繁体字也能查到（繁体自身若有条目则以自身为准）
  for (const [t, info] of byTrad) if (!MAP.has(t)) MAP.set(t, { ...info, char: t, trad: t });
  return MAP;
}
export const hanzi = (c: string) => load().get(c);
export const hanziCount = () => load().size;

/** 数字调转声调符号：zhang1 → zhāng */
export function pinyinMark(p: string) {
  const m = /^([a-zü:v]+)([1-5])$/i.exec(p);
  if (!m) return p;
  const s = m[1].replace(/v|u:/g, 'ü'), tone = Number(m[2]);
  if (tone === 5) return s;
  const marks: Record<string, string> = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
  const idx = /a|e/.test(s) ? s.search(/a|e/) : s.includes('ou') ? s.indexOf('o') : (() => { let k = -1; for (let i = 0; i < s.length; i++) if ('aeiouü'.includes(s[i])) k = i; return k; })();
  if (idx < 0) return s;
  return s.slice(0, idx) + marks[s[idx]][tone - 1] + s.slice(idx + 1);
}
export const toneOf = (p: string) => Number(/([1-5])$/.exec(p)?.[1] || 5);
export const syllableOf = (p: string) => p.replace(/[1-5]$/, '');

const RADICAL_ELEMENT: Record<number, Element> = { 85: '水', 15: '水', 173: '水', 86: '火', 75: '木', 140: '木', 118: '木', 115: '木', 167: '金', 32: '土', 46: '土' };
/** 声母五音：唇音水、舌音火、牙音木、喉音土、齿音金（现代普通话近似） */
export function soundElement(p: string): Element {
  const s = syllableOf(p);
  const ini = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/.exec(s)?.[1] || '';
  if ('bpmf'.includes(ini) && ini) return '水';
  if (['d', 't', 'n', 'l'].includes(ini)) return '火';
  if (['g', 'k'].includes(ini)) return '木';
  if (['h', 'y', 'w', ''].includes(ini)) return '土';
  return '金';
}
export const radicalElement = (rad: number): Element | undefined => RADICAL_ELEMENT[rad];
/** 笔画数理五行：尾数 1、2 木，3、4 火，5、6 土，7、8 金，9、0 水 */
export const strokeElement = (n: number): Element => (['水', '木', '木', '火', '火', '土', '土', '金', '金', '水'] as Element[])[n % 10];

/** 复姓（含常见双字姓） */
export const COMPOUND_SURNAMES = ('欧阳 司马 上官 诸葛 东方 皇甫 尉迟 公孙 慕容 长孙 宇文 司徒 夏侯 轩辕 令狐 钟离 闾丘 端木 独孤 南宫 西门 百里 呼延 澹台 公冶 太史 申屠 濮阳 淳于 单于 赫连 拓跋 第五 万俟 司空 闻人 东郭 公羊 梁丘 左丘 谷梁 宰父 乐正 漆雕 壤驷 公良 巫马 段干 归海 羊舌 微生 公西 仲孙 叔孙 东门 南门 公户 公玉 公仪 梁丘 子车 颛孙 拓拔 完颜 爱新觉罗 叶赫那拉 张简 范姜 张廖 简张 陈林'
  + ' 歐陽 司馬 上官 諸葛 東方 尉遲 公孫 長孫 夏侯 軒轅 鍾離 閭丘 獨孤 南宮 呼延 澹臺 濮陽 單于 赫連 萬俟 聞人 東郭 穀梁 樂正 壤駟 巫馬 歸海 公西 仲孫 叔孫 東門 顓孫').split(' ');

/** 常见多音姓氏读音（姓氏读法与常用读音不同） */
export const SURNAME_READING: Record<string, string[]> = {
  单: ['shan4'], 曾: ['zeng1'], 解: ['xie4'], 区: ['ou1'], 仇: ['qiu2'], 朴: ['piao2'], 查: ['zha1'], 盖: ['ge3'], 缪: ['miao4'], 翟: ['zhai2'], 种: ['chong2'], 秘: ['bi4'],
  乐: ['yue4'], 员: ['yun4'], 覃: ['qin2'], 隗: ['wei3'], 冼: ['xian3'], 召: ['shao4'], 那: ['na1'], 黑: ['he4'], 谌: ['chen2'], 华: ['hua4'], 任: ['ren2'], 纪: ['ji3'],
  过: ['guo1'], 宁: ['ning4'], 柏: ['bai3'], 薄: ['bo2'], 阚: ['kan4'], 句: ['gou1'], 尉: ['wei4'], 长: ['chang2'], 折: ['she2'], 繁: ['po2'], 能: ['nai4'], 燕: ['yan1'],
  祭: ['zhai4'], 都: ['du1'], 臧: ['zang1'], 万俟: ['mo4', 'qi2'], 尉迟: ['yu4', 'chi2'], 单于: ['chan2', 'yu2'], 长孙: ['zhang3', 'sun1'], 令狐: ['ling2', 'hu2'],
};
