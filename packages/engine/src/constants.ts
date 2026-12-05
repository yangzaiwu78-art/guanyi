// 基础常量：天干地支、五行、生克、刑冲合害等关系表
export const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const;
export const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const;
export const ZODIAC = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'] as const;

export type Element = '木' | '火' | '土' | '金' | '水';
export const ELEMENTS: Element[] = ['木', '火', '土', '金', '水'];

export const STEM_ELEMENT: Element[] = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
export const BRANCH_ELEMENT: Element[] = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];

/** 地支藏干（本气在前） */
export const HIDDEN_STEMS: number[][] = [
  [9], // 子 癸
  [5, 9, 7], // 丑 己癸辛
  [0, 2, 4], // 寅 甲丙戊
  [1], // 卯 乙
  [4, 1, 9], // 辰 戊乙癸
  [2, 6, 4], // 巳 丙庚戊
  [3, 5], // 午 丁己
  [5, 3, 1], // 未 己丁乙
  [6, 8, 4], // 申 庚壬戊
  [7], // 酉 辛
  [4, 7, 3], // 戌 戊辛丁
  [8, 0], // 亥 壬甲
];
export const HIDDEN_WEIGHTS: Record<number, number[]> = { 1: [1], 2: [0.7, 0.3], 3: [0.6, 0.3, 0.1] };

export const mod = (n: number, m: number) => ((n % m) + m) % m;
export const isYangStem = (s: number) => s % 2 === 0;
export const ganzhiName = (i: number) => STEMS[i % 10] + BRANCHES[i % 12];
/** 由干支序号求六十甲子序号 */
export const ganzhiIndex = (stem: number, branch: number) => {
  for (let i = 0; i < 60; i++) if (i % 10 === stem && i % 12 === branch) return i;
  throw new Error('invalid ganzhi');
};

const GEN: Record<Element, Element> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const CTRL: Record<Element, Element> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
export const generates = (a: Element) => GEN[a];
export const controls = (a: Element) => CTRL[a];
export const generatedBy = (a: Element) => (Object.keys(GEN) as Element[]).find((k) => GEN[k] === a)!;
export const controlledBy = (a: Element) => (Object.keys(CTRL) as Element[]).find((k) => CTRL[k] === a)!;

export type Relation = '同' | '生' | '克' | '被生' | '被克';
/** a 对 b 的关系 */
export function elementRelation(a: Element, b: Element): Relation {
  if (a === b) return '同';
  if (GEN[a] === b) return '生';
  if (CTRL[a] === b) return '克';
  if (GEN[b] === a) return '被生';
  return '被克';
}

export const TEN_GODS = ['比肩', '劫财', '食神', '伤官', '偏财', '正财', '七杀', '正官', '偏印', '正印'] as const;
export type TenGod = (typeof TEN_GODS)[number];
/** 以日干 dm 看他干 s 的十神 */
export function tenGod(dm: number, s: number): TenGod {
  const rel = elementRelation(STEM_ELEMENT[dm], STEM_ELEMENT[s]);
  const same = isYangStem(dm) === isYangStem(s);
  switch (rel) {
    case '同': return same ? '比肩' : '劫财';
    case '生': return same ? '食神' : '伤官';
    case '克': return same ? '偏财' : '正财';
    case '被克': return same ? '七杀' : '正官';
    default: return same ? '偏印' : '正印';
  }
}
/** 十神所属类别 */
export const TEN_GOD_GROUP: Record<TenGod, '比劫' | '食伤' | '财星' | '官杀' | '印星'> = {
  比肩: '比劫', 劫财: '比劫', 食神: '食伤', 伤官: '食伤', 偏财: '财星', 正财: '财星', 七杀: '官杀', 正官: '官杀', 偏印: '印星', 正印: '印星',
};

/** 纳音（每两个甲子共用一个） */
export const NAYIN = ['海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火', '涧下水', '城头土', '白蜡金', '杨柳木', '泉中水', '屋上土', '霹雳火', '松柏木', '长流水', '砂中金', '山下火', '平地木', '壁上土', '金箔金', '覆灯火', '天河水', '大驿土', '钗钏金', '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'];
export const nayin = (gz: number) => NAYIN[Math.floor(gz / 2)];

export const TWELVE_STAGES = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'] as const;
const STAGE_START = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3]; // 甲亥 乙午 丙寅 丁酉 戊寅 己酉 庚巳 辛子 壬申 癸卯
export function twelveStage(stem: number, branch: number) {
  const start = STAGE_START[stem];
  const k = isYangStem(stem) ? mod(branch - start, 12) : mod(start - branch, 12);
  return TWELVE_STAGES[k];
}

// 地支关系
const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const CHONG = new Set([[0, 6], [1, 7], [2, 8], [3, 9], [4, 10], [5, 11]].map(([a, b]) => pairKey(a, b)));
const LIUHE = new Map<string, Element>([
  [pairKey(0, 1), '土'], [pairKey(2, 11), '木'], [pairKey(3, 10), '火'], [pairKey(4, 9), '金'], [pairKey(5, 8), '水'], [pairKey(6, 7), '土'],
]);
const HAI = new Set([[0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10]].map(([a, b]) => pairKey(a, b)));
const PO = new Set([[0, 9], [3, 6], [4, 1], [7, 10], [2, 11], [5, 8]].map(([a, b]) => pairKey(a, b)));
const XING = new Set([[2, 5], [5, 8], [2, 8], [1, 10], [10, 7], [1, 7], [0, 3]].map(([a, b]) => pairKey(a, b)));
const SELF_XING = new Set([4, 6, 9, 11]);
export const SANHE: { branches: number[]; element: Element }[] = [
  { branches: [8, 0, 4], element: '水' },
  { branches: [2, 6, 10], element: '火' },
  { branches: [5, 9, 1], element: '金' },
  { branches: [11, 3, 7], element: '木' },
];
export const sanheGroup = (b: number) => SANHE.find((g) => g.branches.includes(b))!;

export function branchRelations(a: number, b: number): string[] {
  const r: string[] = [];
  const k = pairKey(a, b);
  if (a === b) {
    r.push('同');
    if (SELF_XING.has(a)) r.push('自刑');
    return r;
  }
  if (CHONG.has(k)) r.push('冲');
  if (LIUHE.has(k)) r.push('六合');
  if (sanheGroup(a) === sanheGroup(b)) r.push('半合');
  if (HAI.has(k)) r.push('害');
  if (PO.has(k)) r.push('破');
  if (XING.has(k)) r.push('刑');
  return r;
}
export const liuheElement = (a: number, b: number) => LIUHE.get(pairKey(a, b));

const STEM_HE = new Map<string, Element>([[pairKey(0, 5), '土'], [pairKey(1, 6), '金'], [pairKey(2, 7), '水'], [pairKey(3, 8), '木'], [pairKey(4, 9), '火']]);
const STEM_CHONG = new Set([[0, 6], [1, 7], [2, 8], [3, 9]].map(([a, b]) => pairKey(a, b)));
export function stemRelations(a: number, b: number): string[] {
  const k = pairKey(a, b);
  const r: string[] = [];
  if (STEM_HE.has(k)) r.push('五合');
  if (STEM_CHONG.has(k)) r.push('相冲');
  if (a !== b && controls(STEM_ELEMENT[a]) === STEM_ELEMENT[b]) r.push('相克');
  return r;
}
export const stemHeElement = (a: number, b: number) => STEM_HE.get(pairKey(a, b));

export const ELEMENT_COLOR: Record<Element, string[]> = { 木: ['绿', '青'], 火: ['红', '紫'], 土: ['黄', '棕'], 金: ['白', '金'], 水: ['黑', '蓝'] };
export const ELEMENT_DIRECTION: Record<Element, string> = { 木: '东', 火: '南', 土: '中央', 金: '西', 水: '北' };
export const ELEMENT_NUMBER: Record<Element, number[]> = { 水: [1, 6], 火: [2, 7], 木: [3, 8], 金: [4, 9], 土: [5, 0] };
export const SEASON_OF_MONTH_BRANCH = (b: number): '春' | '夏' | '秋' | '冬' | '四季土' =>
  [2, 3].includes(b) ? '春' : [5, 6].includes(b) ? '夏' : [8, 9].includes(b) ? '秋' : [11, 0].includes(b) ? '冬' : '四季土';
