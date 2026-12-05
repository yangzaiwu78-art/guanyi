// 八卦与六十四卦基础数据（卦辞为《周易》原文，属公共领域）
import type { Element } from './constants';

/** 三爻卦，bits 自下而上（1=阳） */
export interface Trigram { name: string; image: string; nature: string; bits: [number, number, number]; element: Element; xiantian: number; houtian: number; direction: string; family: string; body: string }
export const TRIGRAMS: Trigram[] = [
  { name: '乾', image: '天', nature: '健', bits: [1, 1, 1], element: '金', xiantian: 1, houtian: 6, direction: '西北', family: '父', body: '首' },
  { name: '兑', image: '泽', nature: '说', bits: [1, 1, 0], element: '金', xiantian: 2, houtian: 7, direction: '西', family: '少女', body: '口' },
  { name: '离', image: '火', nature: '丽', bits: [1, 0, 1], element: '火', xiantian: 3, houtian: 9, direction: '南', family: '中女', body: '目' },
  { name: '震', image: '雷', nature: '动', bits: [1, 0, 0], element: '木', xiantian: 4, houtian: 3, direction: '东', family: '长男', body: '足' },
  { name: '巽', image: '风', nature: '入', bits: [0, 1, 1], element: '木', xiantian: 5, houtian: 4, direction: '东南', family: '长女', body: '股' },
  { name: '坎', image: '水', nature: '陷', bits: [0, 1, 0], element: '水', xiantian: 6, houtian: 1, direction: '北', family: '中男', body: '耳' },
  { name: '艮', image: '山', nature: '止', bits: [0, 0, 1], element: '土', xiantian: 7, houtian: 8, direction: '东北', family: '少男', body: '手' },
  { name: '坤', image: '地', nature: '顺', bits: [0, 0, 0], element: '土', xiantian: 8, houtian: 2, direction: '西南', family: '母', body: '腹' },
];
export const trigramByBits = (b: number[]) => TRIGRAMS.findIndex((t) => t.bits[0] === b[0] && t.bits[1] === b[1] && t.bits[2] === b[2]);
export const trigramByName = (n: string) => TRIGRAMS.findIndex((t) => t.name === n);

// [序号, 卦名, 上卦, 下卦, 卦辞]
const RAW: [number, string, string, string, string][] = [
  [1, '乾', '乾', '乾', '元亨利贞。'],
  [2, '坤', '坤', '坤', '元亨，利牝马之贞。君子有攸往，先迷后得主，利西南得朋，东北丧朋。安贞吉。'],
  [3, '屯', '坎', '震', '元亨利贞，勿用有攸往，利建侯。'],
  [4, '蒙', '艮', '坎', '亨。匪我求童蒙，童蒙求我。初筮告，再三渎，渎则不告。利贞。'],
  [5, '需', '坎', '乾', '有孚，光亨，贞吉。利涉大川。'],
  [6, '讼', '乾', '坎', '有孚，窒惕，中吉，终凶。利见大人，不利涉大川。'],
  [7, '师', '坤', '坎', '贞，丈人吉，无咎。'],
  [8, '比', '坎', '坤', '吉。原筮元永贞，无咎。不宁方来，后夫凶。'],
  [9, '小畜', '巽', '乾', '亨。密云不雨，自我西郊。'],
  [10, '履', '乾', '兑', '履虎尾，不咥人，亨。'],
  [11, '泰', '坤', '乾', '小往大来，吉亨。'],
  [12, '否', '乾', '坤', '否之匪人，不利君子贞，大往小来。'],
  [13, '同人', '乾', '离', '同人于野，亨。利涉大川，利君子贞。'],
  [14, '大有', '离', '乾', '元亨。'],
  [15, '谦', '坤', '艮', '亨，君子有终。'],
  [16, '豫', '震', '坤', '利建侯行师。'],
  [17, '随', '兑', '震', '元亨利贞，无咎。'],
  [18, '蛊', '艮', '巽', '元亨，利涉大川。先甲三日，后甲三日。'],
  [19, '临', '坤', '兑', '元亨利贞。至于八月有凶。'],
  [20, '观', '巽', '坤', '盥而不荐，有孚颙若。'],
  [21, '噬嗑', '离', '震', '亨。利用狱。'],
  [22, '贲', '艮', '离', '亨。小利有攸往。'],
  [23, '剥', '艮', '坤', '不利有攸往。'],
  [24, '复', '坤', '震', '亨。出入无疾，朋来无咎。反复其道，七日来复，利有攸往。'],
  [25, '无妄', '乾', '震', '元亨利贞。其匪正有眚，不利有攸往。'],
  [26, '大畜', '艮', '乾', '利贞，不家食吉，利涉大川。'],
  [27, '颐', '艮', '震', '贞吉。观颐，自求口实。'],
  [28, '大过', '兑', '巽', '栋桡，利有攸往，亨。'],
  [29, '坎', '坎', '坎', '习坎，有孚，维心亨，行有尚。'],
  [30, '离', '离', '离', '利贞，亨。畜牝牛，吉。'],
  [31, '咸', '兑', '艮', '亨，利贞，取女吉。'],
  [32, '恒', '震', '巽', '亨，无咎，利贞，利有攸往。'],
  [33, '遁', '乾', '艮', '亨，小利贞。'],
  [34, '大壮', '震', '乾', '利贞。'],
  [35, '晋', '离', '坤', '康侯用锡马蕃庶，昼日三接。'],
  [36, '明夷', '坤', '离', '利艰贞。'],
  [37, '家人', '巽', '离', '利女贞。'],
  [38, '睽', '离', '兑', '小事吉。'],
  [39, '蹇', '坎', '艮', '利西南，不利东北；利见大人，贞吉。'],
  [40, '解', '震', '坎', '利西南，无所往，其来复吉。有攸往，夙吉。'],
  [41, '损', '艮', '兑', '有孚，元吉，无咎，可贞，利有攸往。曷之用，二簋可用享。'],
  [42, '益', '巽', '震', '利有攸往，利涉大川。'],
  [43, '夬', '兑', '乾', '扬于王庭，孚号，有厉，告自邑，不利即戎，利有攸往。'],
  [44, '姤', '乾', '巽', '女壮，勿用取女。'],
  [45, '萃', '兑', '坤', '亨。王假有庙，利见大人，亨，利贞。用大牲吉，利有攸往。'],
  [46, '升', '坤', '巽', '元亨，用见大人，勿恤，南征吉。'],
  [47, '困', '兑', '坎', '亨，贞，大人吉，无咎，有言不信。'],
  [48, '井', '坎', '巽', '改邑不改井，无丧无得，往来井井。汔至，亦未繘井，羸其瓶，凶。'],
  [49, '革', '兑', '离', '己日乃孚，元亨利贞，悔亡。'],
  [50, '鼎', '离', '巽', '元吉，亨。'],
  [51, '震', '震', '震', '亨。震来虩虩，笑言哑哑。震惊百里，不丧匕鬯。'],
  [52, '艮', '艮', '艮', '艮其背，不获其身，行其庭，不见其人，无咎。'],
  [53, '渐', '巽', '艮', '女归吉，利贞。'],
  [54, '归妹', '震', '兑', '征凶，无攸利。'],
  [55, '丰', '震', '离', '亨，王假之，勿忧，宜日中。'],
  [56, '旅', '离', '艮', '小亨，旅贞吉。'],
  [57, '巽', '巽', '巽', '小亨，利有攸往，利见大人。'],
  [58, '兑', '兑', '兑', '亨，利贞。'],
  [59, '涣', '巽', '坎', '亨。王假有庙，利涉大川，利贞。'],
  [60, '节', '坎', '兑', '亨。苦节不可贞。'],
  [61, '中孚', '巽', '兑', '豚鱼吉，利涉大川，利贞。'],
  [62, '小过', '震', '艮', '亨，利贞，可小事，不可大事。飞鸟遗之音，不宜上宜下，大吉。'],
  [63, '既济', '坎', '离', '亨，小利贞，初吉终乱。'],
  [64, '未济', '离', '坎', '亨，小狐汔济，濡其尾，无攸利。'],
];

export interface Hexagram {
  number: number; name: string; fullName: string; upper: number; lower: number; judgment: string;
  /** 六爻自下而上，1=阳 */
  lines: number[];
  palace: number; palaceOrder: string; shi: number; ying: number;
}

const key = (u: number, l: number) => u * 8 + l;
const BY_TRIGRAMS = new Map<number, Hexagram>();
const BY_NUMBER: Hexagram[] = [];
for (const [num, name, up, lo, j] of RAW) {
  const u = trigramByName(up), l = trigramByName(lo);
  const lines = [...TRIGRAMS[l].bits, ...TRIGRAMS[u].bits];
  const full = u === l ? `${up}为${TRIGRAMS[u].image}` : `${TRIGRAMS[u].image}${TRIGRAMS[l].image}${name}`;
  const h: Hexagram = { number: num, name, fullName: full, upper: u, lower: l, judgment: j, lines, palace: -1, palaceOrder: '', shi: 0, ying: 0 };
  BY_TRIGRAMS.set(key(u, l), h);
  BY_NUMBER[num] = h;
}
// 京房八宫：本宫、一世…五世、游魂、归魂
const ORDER = ['本宫', '一世', '二世', '三世', '四世', '五世', '游魂', '归魂'];
const SHI = [6, 1, 2, 3, 4, 5, 4, 3];
for (let p = 0; p < 8; p++) {
  const base = [...TRIGRAMS[p].bits, ...TRIGRAMS[p].bits];
  const seq: number[][] = [base.slice()];
  const cur = base.slice();
  for (let i = 0; i < 5; i++) { cur[i] ^= 1; seq.push(cur.slice()); }
  const you = seq[5].slice(); you[3] ^= 1; seq.push(you);
  const gui = you.slice(); for (let i = 0; i < 3; i++) gui[i] = base[i]; seq.push(gui);
  seq.forEach((ls, i) => {
    const h = hexagramByLines(ls);
    h.palace = p; h.palaceOrder = ORDER[i]; h.shi = SHI[i]; h.ying = ((SHI[i] + 2) % 6) + 1;
  });
}
export function hexagramByLines(lines: number[]): Hexagram {
  const l = trigramByBits(lines.slice(0, 3)), u = trigramByBits(lines.slice(3, 6));
  return BY_TRIGRAMS.get(key(u, l))!;
}
export const hexagramByNumber = (n: number) => BY_NUMBER[n];
export const hexagramByTrigrams = (upper: number, lower: number) => BY_TRIGRAMS.get(key(upper, lower))!;
export const ALL_HEXAGRAMS = () => BY_NUMBER.slice(1);
