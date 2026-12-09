// 紫微斗数进阶：杂曜、十二神、宫干飞化与自化、流月、格局
// 功能范围与部分判据参考 https://github.com/Renhuai123/ziwei-doushu（MIT，见 THIRD_PARTY_NOTICES.md）；
// 格局以书房所收《紫微斗数全书》原文为准重写，与上游不同之处见 docs 校对清单。
import { BRANCHES, STEMS, mod } from './constants';
import { monthStem } from './calendar';
import type { ZiweiPalace } from './ziwei';

// ---------------- 杂曜 ----------------
const at = (s: string) => [...s].map((c) => (BRANCHES as readonly string[]).indexOf(c));
const JIESHEN = at('申申戌戌子子寅寅辰辰午午'), TIANWU = at('巳申寅亥'), TIANYUE = at('戌巳辰寅未卯亥未寅午戌寅'), YINSHA = at('寅子戌申午辰');
const TIANGUAN = at('未辰巳寅卯酉亥酉戌午'), TIANFU = at('酉申子亥卯寅午巳午巳'), FEILIAN = at('申酉戌巳午未寅卯辰亥子丑');
const POSUI = at('巳丑酉');

export interface ExtraInput { yStem: number; yBranch: number; month: number; day: number; hour: number; ming: number; shen: number; ju: number; lucun: number; forward: boolean }

/** 截路空亡、旬中空亡（论生年，各占两宫） */
export function kongwang(yStem: number, yBranch: number) {
  const jie = mod(8 - (yStem % 5) * 2, 12), xun = mod(yBranch - yStem + 10, 12);
  return { jiekong: [jie, jie + 1], xunkong: [xun, mod(xun + 1, 12)] };
}

/** 杂曜：返回 [星名, 地支] 列表 */
export function minorStars(i: ExtraInput): [string, number][] {
  const { yStem, yBranch: y, hour: h, day: d } = i, m = i.month - 1;
  const k = kongwang(yStem, y);
  const season = Math.floor(mod(y - 2, 12) / 3); // 寅卯辰 0、巳午未 1、申酉戌 2、亥子丑 3
  const list: [string, number][] = [
    ['天刑', 9 + m], ['天姚', 1 + m], ['解神', JIESHEN[m]], ['天巫', TIANWU[m % 4]], ['天月', TIANYUE[m]], ['阴煞', YINSHA[m % 6]],
    ['三台', 4 + m + d - 1], ['八座', 10 - m - (d - 1)], ['恩光', 10 - h + d - 2], ['天贵', 4 + h + d - 2], ['台辅', 6 + h], ['封诰', 2 + h],
    ['龙池', 4 + y], ['凤阁', 10 - y], ['天哭', 6 - y], ['天虚', 6 + y], ['孤辰', 5 + season * 3], ['寡宿', 1 + season * 3],
    ['天才', i.ming + y], ['天寿', i.shen + y], ['天官', TIANGUAN[yStem]], ['天福', TIANFU[yStem]],
    ['天德', 9 + y], ['月德', 5 + y], ['天空', y + 1], ['破碎', POSUI[y % 3]], ['蜚廉', FEILIAN[y]],
    ['天伤', i.ming - 7], ['天使', i.ming - 5],
    ...k.jiekong.map((b): [string, number] => ['截空', b]), ...k.xunkong.map((b): [string, number] => ['旬空', b]),
  ];
  return list.map(([n, b]) => [n, mod(b, 12)]);
}

// ---------------- 十二神 ----------------
const CHANGSHENG = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'];
const BOSHI = ['博士', '力士', '青龙', '小耗', '将军', '奏书', '飞廉', '喜神', '病符', '大耗', '伏兵', '官府'];
const JIANGQIAN = ['将星', '攀鞍', '岁驿', '息神', '华盖', '劫煞', '灾煞', '天煞', '指背', '咸池', '月煞', '亡神'];
const SUIQIAN = ['岁建', '晦气', '丧门', '贯索', '官符', '小耗', '岁破', '龙德', '白虎', '天德', '吊客', '病符'];
const CS_START: Record<number, number> = { 2: 8, 3: 11, 4: 5, 5: 8, 6: 2 };
export interface ZiweiShen { changsheng: string; boshi: string; jiangqian: string; suiqian: string }
/** 长生、博士十二神随阴阳男女顺逆；将前、岁前十二神以生年支起，一律顺行 */
export function twelveShen(i: ExtraInput, b: number): ZiweiShen {
  const run = (start: number) => mod(i.forward ? b - start : start - b, 12);
  return {
    changsheng: CHANGSHENG[run(CS_START[i.ju])], boshi: BOSHI[run(i.lucun)],
    jiangqian: JIANGQIAN[mod(b - [0, 9, 6, 3][i.yBranch % 4], 12)], suiqian: SUIQIAN[mod(b - i.yBranch, 12)],
  };
}

// ---------------- 宫干飞化、流月 ----------------
const HUA = ['化禄', '化权', '化科', '化忌'];
const palaceOf = (ps: ZiweiPalace[], star: string) => ps.find((p) => p.stars.some((s) => s.name === star))!;
/** 宫干四化飞入何宫；飞入本宫为自化 */
export function flyHua(ps: ZiweiPalace[], p: ZiweiPalace, sihua: string[][]) {
  const fly: string[] = [], self: string[] = [];
  sihua[(STEMS as readonly string[]).indexOf(p.stemName)].forEach((star, i) => {
    const to = palaceOf(ps, star);
    if (to === p) self.push(`${star}自${HUA[i]}`);
    fly.push(`${star}${HUA[i]}入${to === p ? '本宫' : to.name}`);
  });
  return { fly, self };
}

export interface ZiweiMonth { month: number; label: string; ganzhi: string; branch: number; palace: string; lu: string; ji: string; sihua: string[] }
const MONTHS = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
/** 流月：流年支起正月逆数至生月，再起子时顺数至生时为斗君（正月命宫），逐月顺行；四化用五虎遁月干 */
export function flowMonths(ps: ZiweiPalace[], lnStem: number, lnBranch: number, birthMonth: number, hour: number, sihua: string[][]): ZiweiMonth[] {
  return MONTHS.map((n, k) => {
    const branch = mod(lnBranch - (birthMonth - 1) + hour + k, 12), stem = mod(monthStem(lnStem, 0) + k, 10);
    const s = sihua[stem];
    return {
      month: k + 1, label: `${n}月`, ganzhi: STEMS[stem] + BRANCHES[mod(2 + k, 12)], branch, palace: ps[branch].name,
      lu: palaceOf(ps, s[0]).name, ji: palaceOf(ps, s[3]).name, sihua: s.map((x, i) => x + HUA[i]),
    };
  });
}

// ---------------- 格局 ----------------
export interface ZiweiPattern {
  name: string; tone: 'good' | 'neutral' | 'bad';
  /** 本盘成立的条件 */
  basis: string;
  text: string; source: string;
  /** 加分与减力因素（只用于吉格、中性格） */
  plus: string[]; minus: string[];
  /** 古注有歧义，按通行读法判 */
  disputed?: boolean;
  /** 凶格的应对做法 */
  actions?: string[];
}
interface Ctx {
  m: number; s: number; sf: number[];
  has: (b: number, ...names: string[]) => boolean;
  /** 各星都在命宫三方四正 */
  meet: (...names: string[]) => boolean;
  pos: (star: string) => number;
  /** 两星分居某宫前后 */
  jia: (b: number, x: string, y: string) => boolean;
  hua: (b: number, h: string) => boolean;
  kong: (b: number) => boolean;
  lucky: (b: number) => boolean;
  /** 宫名所在地支 */
  gong: (name: string) => number;
  mains: (b: number) => number;
}
interface Rule { name: string; tone: ZiweiPattern['tone']; cond: string; text: string; source: string; fn: (c: Ctx) => boolean; disputed?: boolean; actions?: string[] }

const GUI = '《紫微斗数全书·定贵局》', FU = '《紫微斗数全书·定富局》', PIN = '《紫微斗数全书·定贫贱局》', QS = '《紫微斗数全书》', FUWEN = '《紫微斗数全书·斗数骨髓赋》', TX = '通行说法';
const LIUHE = (b: number) => mod(1 - b, 12);
const G = (name: string, cond: string, text: string, source: string, fn: Rule['fn'], disputed = false): Rule => ({ name, tone: 'good', cond, text, source, fn, disputed });
const N = (name: string, cond: string, text: string, source: string, fn: Rule['fn']): Rule => ({ name, tone: 'neutral', cond, text, source, fn });
const B = (name: string, cond: string, text: string, source: string, actions: string[], fn: Rule['fn'], disputed = false): Rule => ({ name, tone: 'bad', cond, text, source, fn, disputed, actions });

const RULES: Rule[] = [
  // 紫微、天府系
  G('君臣庆会', '紫微与左辅、右弼同守命宫', '有主见又得人扶持，宜带团队、担主责。', GUI, (c) => c.has(c.m, '紫微', '左辅', '右弼')),
  G('辅弼拱主', '紫微守命，左辅、右弼在三方四正拱照或前后相夹', '做事有帮手，领导力容易发挥。', GUI, (c) => c.has(c.m, '紫微') && !c.has(c.m, '左辅', '右弼') && (c.meet('左辅', '右弼') || c.jia(c.m, '左辅', '右弼'))),
  G('紫府同宫', '紫微、天府在寅或申同守命宫', '稳重而有格局，衣食较丰，宜管理、理财。', FUWEN, (c) => c.has(c.m, '紫微', '天府')),
  G('紫府夹命', '紫微、天府分居命宫前后', '身边多有能力、有资源的人。', QS, (c) => c.jia(c.m, '紫微', '天府')),
  G('府相朝垣', '天府、天相分居财帛、官禄来朝命宫（命在寅申为上格，别宫次之）', '事业与收入都较稳，宜机构、管理类工作。', GUI, (c) => c.pos('天府') !== c.m && c.pos('天相') !== c.m && [4, 8].includes(mod(c.pos('天府') - c.m, 12)) && [4, 8].includes(mod(c.pos('天相') - c.m, 12))),
  // 杀破狼、武曲
  G('七杀朝斗', '七杀在寅、申、子、午守命', '果断能担当，适合独当一面的工作。', GUI, (c) => [0, 2, 6, 8].includes(c.m) && c.has(c.m, '七杀')),
  G('武曲守垣', '武曲在卯守命', '刚毅务实，宜财务、技术与执行。', GUI, (c) => c.m === 3 && c.has(3, '武曲')),
  G('贪武同行', '武曲、贪狼在丑或未同守命宫', '先苦后成，书云「三十才发福」，不宜早年求速。', FUWEN, (c) => c.has(c.m, '武曲', '贪狼')),
  G('火贪格', '贪狼与火星同宫，在命宫三方四正', '有爆发力与突来的机会，得手后宜及时守成。', QS, (c) => c.meet('贪狼') && c.has(c.pos('贪狼'), '火星')),
  G('铃贪格', '贪狼与铃星同宫，在命宫三方四正', '有突破的机会，宜见好就收。', FUWEN, (c) => c.meet('贪狼') && c.has(c.pos('贪狼'), '铃星')),
  N('杀破狼', '七杀、破军、贪狼会于命宫三方', '一生变动较多，宜开创、业务、技术，重大变动前先留退路。', TX, (c) => c.meet('七杀', '破军', '贪狼')),
  // 机月同梁、巨门
  N('机月同梁', '天机、太阴、天同、天梁会于命宫三方四正（书云命在寅申方论）', '细致有条理，宜公职、教研、医疗、策划等稳定积累的工作。', FUWEN, (c) => [2, 8].includes(c.m) && c.meet('天机', '太阴', '天同', '天梁')),
  G('石中隐玉', '巨门在子或午守命', '才华藏于内，越磨越显，宜靠专业与口才立足。', QS, (c) => [0, 6].includes(c.m) && c.has(c.m, '巨门')),
  G('巨机居卯', '巨门、天机在卯同守命宫', '思辨与口才俱佳，宜研究、策划、法律。', GUI, (c) => c.m === 3 && c.has(3, '巨门', '天机')),
  G('巨日同宫', '巨门、太阳在寅或申同守命宫（寅宫为佳）', '以口才、传播、教学成名。', FUWEN, (c) => c.has(c.m, '巨门', '太阳')),
  // 日月
  G('日出扶桑', '太阳在卯，守命宫或官禄宫', '热情有名望，宜公众性的工作。', GUI, (c) => c.pos('太阳') === 3 && (c.m === 3 || c.gong('官禄') === 3)),
  G('金灿光辉', '太阳单守午宫命宫', '光明磊落、名利较显，注意别过度操劳。', FU, (c) => c.m === 6 && c.has(6, '太阳') && c.mains(6) === 1),
  G('月朗天门', '太阴在亥守命（又名月落亥宫）', '清雅细腻，利文化、财务与置业。', GUI, (c) => c.m === 11 && c.has(11, '太阴')),
  G('月生沧海', '太阴在子守田宅宫', '利房产与家庭积蓄。', GUI, (c) => c.pos('太阴') === 0 && c.gong('田宅') === 0),
  G('日月并明', '太阳在巳、太阴在酉，三合照丑宫命宫', '内外兼顾，易得提携。', GUI, (c) => c.m === 1 && c.pos('太阳') === 5 && c.pos('太阴') === 9, true),
  G('明珠出海', '太阳在卯、太阴在亥，三合照未宫命宫', '起步平常而后来有成，利学业与外出发展。', GUI, (c) => c.m === 7 && c.pos('太阳') === 3 && c.pos('太阴') === 11, true),
  G('日月同临', '太阳、太阴同在丑或未，守命或在对宫照命', '刚柔并济，人缘广，注意情绪起伏。', GUI, (c) => c.pos('太阳') === c.pos('太阴') && [0, 6].includes(mod(c.pos('太阳') - c.m, 12)), true),
  G('日月夹命', '太阳、太阴夹命，命宫有吉星且不坐空亡', '多得长辈与异性贵人相助。', GUI, (c) => c.jia(c.m, '太阳', '太阴') && !c.kong(c.m) && c.lucky(c.m)),
  G('日月夹财', '武曲守命宫或财帛宫，太阳、太阴前后相夹', '财源较稳，善于经营。', FU, (c) => [c.m, c.gong('财帛')].includes(c.pos('武曲')) && c.jia(c.pos('武曲'), '太阳', '太阴')),
  G('日月照璧', '太阳、太阴同临田宅宫', '利置业与家业。', FU, (c) => c.has(c.gong('田宅'), '太阳', '太阴')),
  // 辅星、禄马、四化
  G('昌曲夹命', '文昌、文曲分居命宫前后', '利学业、考试与文书。', QS, (c) => c.jia(c.m, '文昌', '文曲')),
  G('魁钺夹命', '天魁、天钺分居命宫前后', '关键时候有人提携。', QS, (c) => c.jia(c.m, '天魁', '天钺')),
  G('坐贵向贵', '天魁、天钺一在命宫、一在对宫', '贵人运好，也适合做他人的贵人。', GUI, (c) => (c.has(c.m, '天魁') && c.has(mod(c.m + 6, 12), '天钺')) || (c.has(c.m, '天钺') && c.has(mod(c.m + 6, 12), '天魁'))),
  G('阳梁昌禄', '太阳、天梁、文昌、禄存会于命宫三方四正', '利考试、学术与专业资格。', TX, (c) => c.meet('太阳', '天梁', '文昌', '禄存')),
  G('科权禄拱', '化禄、化权、化科会于命宫三方四正（又称三奇加会）', '机会、能力、名声相互配合。', GUI, (c) => ['化禄', '化权', '化科'].every((h) => c.sf.some((b) => c.hua(b, h)))),
  G('双禄朝垣', '化禄与禄存会于命宫三方四正', '财源较宽，宜积累。', TX, (c) => c.meet('禄存') && c.sf.some((b) => c.hua(b, '化禄'))),
  G('明禄暗禄', '命宫坐一禄，六合之宫坐另一禄（化禄与禄存）', '明处有收入，暗处有人帮衬。', GUI, (c) => (c.has(c.m, '禄存') && c.hua(LIUHE(c.m), '化禄')) || (c.hua(c.m, '化禄') && c.has(LIUHE(c.m), '禄存')), true),
  G('科明禄暗', '化科守命，禄存在六合之宫', '以名声、专业带来收入。', GUI, (c) => c.hua(c.m, '化科') && c.has(LIUHE(c.m), '禄存'), true),
  G('权禄生逢', '化权、化禄同守命宫，所化之星不落陷', '有机会也抓得住，行动力强。', GUI, (c) => c.hua(c.m, '化权') && c.hua(c.m, '化禄')),
  G('禄马交驰', '天马与禄存会于命宫三方四正，天马不落空亡', '越动越有财，利外出、贸易、异地发展。', QS, (c) => c.meet('天马', '禄存') && !c.kong(c.pos('天马'))),
  G('财禄夹马', '天马守命，武曲、禄存前后相夹', '利奔走求财。', FU, (c) => c.has(c.m, '天马') && c.jia(c.m, '武曲', '禄存')),
  N('羊刃入庙', '擎羊在辰、戌、丑、未守命，又遇吉星', '有魄力、能攻坚，宜技术、外科、军警、竞技；行事留余地。', GUI, (c) => c.m % 3 === 1 && c.has(c.m, '擎羊') && c.lucky(c.m)),
  N('刑囚夹印', '天刑、廉贞同临命宫或身宫', '武勇而重规则，宜法务、军警；处事注意合规。', GUI, (c) => [c.m, c.s].some((b) => c.has(b, '天刑', '廉贞'))),
  // 凶格
  B('羊陀夹忌', '化忌守命，擎羊、陀罗前后相夹', '容易被夹在中间、进退受制。', QS, ['重要决定先找第三方意见，不在压力下答应', '同时只推进一两件大事，给自己留退路'], (c) => c.hua(c.m, '化忌') && c.jia(c.m, '擎羊', '陀罗')),
  B('火铃夹命', '火星、铃星分居命宫前后', '环境多突发干扰，容易急躁；书云吉星多则无妨。', QS, ['遇事先缓一天再回复或决定', '家中与出行做好防火、用电和交通安全检查'], (c) => c.jia(c.m, '火星', '铃星')),
  B('空劫夹命', '地空、地劫分居命宫前后', '钱财不易聚，想法常与现实有落差。', QS, ['收入到账先存固定比例，再安排开支', '不做担保，不投自己看不懂的项目'], (c) => c.jia(c.m, '地空', '地劫')),
  B('生不逢时', '廉贞守命，命宫坐空亡', '才能与时机常错位，起步较慢。', PIN, ['先积累可带走的技能与资历，不急于一次求成', '主动换环境、换平台，不在一处硬等'], (c) => c.kong(c.m) && c.has(c.m, '廉贞')),
  B('禄逢两杀', '命宫有禄而坐空亡，又逢地空、地劫', '有进账但难留住。', PIN, ['收入及时转为定期储蓄等不易动用的形式', '避免高杠杆与合伙垫资'], (c) => (c.has(c.m, '禄存') || c.hua(c.m, '化禄')) && c.kong(c.m) && c.has(c.m, '地空', '地劫')),
  B('马落空亡', '天马守命而坐空亡', '奔波多、收效少。', PIN, ['出差、搬迁、跳槽前先确认明确的收益', '把精力集中在一个地方或一个行业'], (c) => c.has(c.m, '天马') && c.kong(c.m), true),
  B('日月藏辉', '太阳在戌、亥、子而太阴失时（日月反背），与巨门同会命宫三方四正', '付出多而不易被看见，易有口舌；书云离乡发展也吉。', PIN, ['工作成果留书面记录，主动汇报', '可考虑到外地或新环境发展'], (c) => [10, 11, 0].includes(c.pos('太阳')) && c.meet('巨门') && (c.meet('太阳') || c.meet('太阴')), true),
  B('财与囚仇', '武曲、廉贞分守命宫与身宫', '容易为钱财与原则起冲突。', PIN, ['合作、借贷一律写清合同', '争执时就事论事，不因一时之气动用资金'], (c) => c.s !== c.m && ((c.has(c.m, '武曲') && c.has(c.s, '廉贞')) || (c.has(c.m, '廉贞') && c.has(c.s, '武曲')))),
  B('破军失地', '破军在卯或酉落陷守命（原书名「一生孤贫」）', '变动大、耗费多，古书评价偏低，并非定论。', PIN, ['保留至少半年生活费的备用金', '改行、创业先小规模试行再投入'], (c) => [3, 9].includes(c.m) && c.has(c.m, '破军')),
  B('两重华盖', '禄存、化禄同守命宫，又遇地空或地劫', '财来财去，兴趣偏精神层面。', PIN, ['把理财交给固定规则，如自动转存', '以专业、研究、文化类工作为主'], (c) => c.has(c.m, '禄存') && c.hua(c.m, '化禄') && (c.has(c.m, '地空') || c.has(c.m, '地劫'))),
  B('巨火羊', '巨门、火星、擎羊会于命宫三方四正', '古书列为凶组合，今人多解作言语冲突与情绪激烈。', FUWEN, ['情绪上来时先离开现场，不当场争辩', '压力持续时找信任的人或专业人士聊聊'], (c) => c.meet('巨门', '火星', '擎羊')),
  B('铃昌陀武', '铃星、文昌、陀罗、武曲会于命宫三方四正', '古书列为凶组合，今人多解作决策失误与钱财文书上的挫折。', FUWEN, ['大额投资与合同请专业人士复核', '受挫时先止损，不急着翻本'], (c) => c.meet('铃星', '文昌', '陀罗', '武曲')),
];
/** 全部格局名，供典籍检索 */
export const ZIWEI_PATTERN_NAMES = RULES.map((r) => r.name);

export function detectZiweiPatterns(ps: ZiweiPalace[], m: number, s: number): ZiweiPattern[] {
  const where: Record<string, number> = {};
  for (const p of ps) { for (const x of p.stars) where[x.name] = p.branch; for (const x of p.minor) if (x !== '截空' && x !== '旬空') where[x] = p.branch; }
  const sf = ps[m].sanfang;
  const c: Ctx = {
    m, s, sf, mains: (b) => ps[b].stars.filter((x) => x.type === '主星').length,
    has: (b, ...names) => names.every((n) => where[n] === b), meet: (...names) => names.every((n) => sf.includes(where[n])), pos: (n) => where[n],
    jia: (b, x, y) => [where[x], where[y]].sort((p, q) => p - q).join() === [mod(b - 1, 12), mod(b + 1, 12)].sort((p, q) => p - q).join(),
    hua: (b, h) => ps[b].stars.some((x) => x.hua === h), kong: (b) => ps[b].minor.some((x) => x === '截空' || x === '旬空'),
    lucky: (b) => ps[b].stars.some((x) => x.type === '吉星' || (x.hua && x.hua !== '化忌')), gong: (n) => ps.find((p) => p.name === n)!.branch,
  };
  const plus: string[] = [], minus: string[] = [];
  for (const [a, b] of [['左辅', '右弼'], ['文昌', '文曲'], ['天魁', '天钺']]) if (c.meet(a, b)) plus.push(`三方四正会${a}、${b}`);
  const ke = ['化禄', '化权', '化科'].filter((h) => sf.some((b) => c.hua(b, h)));
  if (ke.length) plus.push(`三方四正见${ke.join('、')}`);
  const sha = ['擎羊', '陀罗', '火星', '铃星'].filter((n) => c.meet(n));
  if (sha.length >= 3) minus.push(`三方四正煞星重（${sha.join('、')}）`);
  if (c.hua(m, '化忌')) minus.push('命宫有化忌');
  const kj = ['地空', '地劫'].filter((n) => c.has(m, n));
  if (kj.length) minus.push(`命宫坐${kj.join('、')}`);
  return RULES.filter((r) => r.fn(c) && !(r.name === '权禄生逢' && ps[m].stars.some((x) => (x.hua === '化权' || x.hua === '化禄') && x.brightness === '陷')))
    .map((r) => ({ name: r.name, tone: r.tone, basis: r.cond, text: r.text, source: r.source, plus: r.tone === 'bad' ? [] : plus, minus: r.tone === 'bad' ? [] : minus, ...(r.disputed ? { disputed: true } : {}), ...(r.actions ? { actions: r.actions } : {}) }));
}
