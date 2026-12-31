// 「说白了」：把一次测算的结果，用家里长辈也听得懂的话总结成几句，直接显示在结果页最上面。
// 全部在本机按规则写出来，不联网、不用 AI；只转述已经算出的结果，不另下判断。
import type { T } from './i18n';

export interface PlainResult {
  /** 一句话结论 */
  head: string;
  good: string[];
  care: string[];
  todo: string[];
  /** 这页会碰到的生词，点一下看解释 */
  terms: string[];
}
type Out = { head: string; good?: (string | false | undefined)[]; care?: (string | false | undefined)[]; todo?: (string | false | undefined)[]; terms: string[] };

const SEV: Record<string, number> = { 高: 0, 中: 1, 低: 2 };
/** 规避方案里不带术语的做法（带术语的留在下面的详细部分）；返回原文，由界面按语言翻译 */
const JARGON = /[旺煞卦爻宫柱冲克]|用神|喜用|忌神|原神|五行|流月|流年|大运|贵人|日课|择日|门：|命|空之日|化解|优先选|金属|「|[木火土金水]+(色|方|之力|的日)|借[木火土金水]/;
function easy(ins: any, n = 3): string[] {
  const out: string[] = [];
  for (const p of [...(ins?.plan || [])].sort((a: any, b: any) => SEV[a.severity] - SEV[b.severity])) {
    const a = (p.actions || []).find((x: string) => !JARGON.test(x) && !out.includes(`${x}。`));
    if (a) out.push(/[。！？]$/.test(a) ? a : `${a}。`);
    if (out.length >= n) break;
  }
  return out;
}

const ASPECT: [key: string, label: string, tip: string][] = [
  ['career', '事业', '工作上多核对一遍，先求稳再求快'],
  ['wealth', '财运', '花钱前先想一想，别借大钱、别替人担保'],
  ['love', '感情', '说话软一点，有事当面讲清楚'],
  ['health', '健康', '早睡、多动，不舒服就去看医生'],
];

function bazi(r: any, t: T): Out {
  const an = r.analysis, ln = r.liunian, u = r.remedy?.use, av = r.remedy?.avoid, lv: string = an.strength.level;
  const a = ASPECT.map((x) => ({ x, v: Number(ln[x[0]]) })).sort((p, q) => q.v - p.v), best = a[0], worst = a[3];
  const dirs = (l?: string[]) => [...new Set((l || []).map((d) => t(d.replace(/（.*/, ''))))].join(t('、'));
  const names = (l?: string[]) => (l || []).map((d) => t(`${d}色`)).join(t('、'));
  const y = ln.year;
  const span = (l?: any[]) => (l || []).slice(0, 2).map((m) => `${m.from} ～ ${m.to}`).join(t('；'));
  return {
    head: t(ln.overall >= 72 ? '{y} 年整体挺顺，想做的事可以放手去做。' : ln.overall >= 55 ? '{y} 年平平稳稳，按计划来就好。' : '{y} 年要稳一点：大事多想几遍，别冒进。', { y }),
    good: [
      lv.startsWith('从') ? t('你的命局偏向一边，顺着自己擅长的方向走最省力。')
        : lv.includes('弱') ? t('你像一条轻便的小船：靠团队、靠贵人、靠学本事，比一个人硬扛走得远。')
          : lv.includes('强') ? t('你主意大、扛得住事，适合自己拿主意、自己闯。') : t('你的命局比较平衡，大起大落少，稳着走就好。'),
      best.v - worst.v >= 8 && t('{y} 年相对最好的是「{a}」。', { y, a: t(best.x[1]) }),
    ],
    care: [
      best.v - worst.v >= 8 && t('{y} 年最弱的是「{a}」：{tip}。', { y, a: t(worst.x[1]), tip: t(worst.x[2]) }),
      !lv.startsWith('从') && lv.includes('强') && t('要提防太硬、听不进劝，动手前先问问身边人。'),
      !!r.remedy?.cautionMonths?.length && t('这几段时间别冲动做决定：{m}。', { m: span(r.remedy.cautionMonths) }),
    ],
    todo: [
      !!u?.colors?.length && t('多用这些颜色：{c}；常往这些方向走动：{d}。', { c: names(u.colors), d: dirs(u.directions) }),
      !!av?.colors?.length && t('少用这些颜色当主色：{c}。', { c: names(av.colors) }),
      !!r.remedy?.goodMonths?.length && t('签约、换工作这类大事，尽量放在：{m}。', { m: span(r.remedy.goodMonths) }),
    ],
    terms: ['日主', lv.includes('弱') ? '身弱' : lv.includes('强') ? '身强' : '日主旺衰', '用神', '忌神', '格局', '大运', '流年'],
  };
}

/** 紫微十二宫各管什么、落了「忌」该怎么留心 */
const ZW: Record<string, [string, string]> = {
  命宫: ['你自己的状态', '别给自己太大压力，累了就歇'], 兄弟: ['兄弟姐妹和合伙人', '合伙、借钱先把话写清楚'], 夫妻: ['感情和婚姻', '有话好好说，别翻旧账'],
  子女: ['孩子和晚辈', '多陪伴，少说教'], 财帛: ['赚钱和花钱', '先存后花，别跟风投资'], 疾厄: ['身体', '按时体检，早点休息'], 迁移: ['出门在外', '出行多留余量，注意安全'],
  交友: ['朋友和同事', '别替人担保，交心要慢一点'], 官禄: ['工作和事业', '多核对、多汇报，别急着跳槽'], 田宅: ['房子和家里', '买房、装修多比较几家'], 福德: ['心情和享受', '给自己留点放松的时间'], 父母: ['父母、长辈和上司', '多打电话问候，少顶嘴'],
};
function ziwei(z: any, t: T, year?: number): Out {
  const at = (f: (s: any) => boolean): string | undefined => z.palaces.find((p: any) => p.stars.some(f))?.name;
  const is = (h: string | undefined, k: string) => !!h && h.endsWith(k);
  const lu = at((s) => is(s.hua, '禄')), ji = at((s) => is(s.hua, '忌')), yl = at((s) => is(s.lnHua, '禄')), yj = at((s) => is(s.lnHua, '忌'));
  const m = (p?: string) => (p && ZW[p] ? t(ZW[p][0]) : ''), tip = (p?: string) => (p && ZW[p] ? t(ZW[p][1]) : '');
  const y = year || new Date().getFullYear();
  return {
    head: yl && yj && yl !== yj && ZW[yl] && ZW[yj] ? t('{y} 年好机会多在「{a}」，要多用心的是「{b}」。', { y, a: m(yl), b: m(yj) }) : yj && ZW[yj] ? t('{y} 年要多用心的是「{b}」。', { y, b: m(yj) }) : t('把人生分成 12 格来看，先看命宫，再看你最关心的那一格。'),
    good: [!!m(lu) && lu !== ji && t('你天生比较顺的一块：{a}。', { a: m(lu) })],
    care: [!!m(ji) && (lu === ji ? t('有好处也有操心事的一块：{a}。', { a: m(ji) }) : t('你天生要多费心的一块：{a}。', { a: m(ji) }))],
    todo: [yj, ji].filter((p, i, l) => p && l.indexOf(p) === i).map((p) => !!m(p) && t('{a}方面：{tip}。', { a: m(p), tip: tip(p) })),
    terms: ['命宫', '四化', '化禄', '化忌', '大限', '空宫'],
  };
}

const LY: Record<string, [good: string, bad: string]> = {
  用神旺衰: ['你问的这件事本身有力气，底子不差。', '你问的这件事眼下力气不够，时机还没到。'],
  世应: ['对方或外面的环境对你有利。', '对方或外面的环境不太配合你。'],
  忌神发动: ['', '有人或有事在中间挡着，阻力比较大。'], 原神发动: ['有贵人或外力在帮你。', ''], 原神忌神同动: ['看着有阻力，最后反而能变成助力。', ''],
  旬空: ['', '这件事眼下还落不到实处，先别当真。'], 用神动变: ['事情会往好的方向走。', '事情走到一半容易泄劲、打折扣。'],
  六冲卦: ['', '这事变化快、容易散，拖久了不利；如果问的是了结、分开，反而顺。'], 六合卦: ['事情和和气气，容易成，就是慢一点。', ''],
  伏吟: ['', '容易原地打转、反复拖延。'], 反吟: ['', '容易来回折腾，刚定又变。'], 入墓: ['', '事情像被关着，要等一等才有动静。'], 三合局: ['有好几方一起帮忙。', '阻力抱成了团，先避一避。'],
  用神: ['', '眼下看不清楚，过些日子再问更合适。'], 伏神: ['事情还藏着没露头，但有机会。', '事情被压着，暂时出不了头。'],
};
const VERDICT: Record<string, string> = { 吉: '这件事成的把握比较大，可以往前走。', 小吉: '大体是顺的，有几处小地方要留意。', 平: '好坏各一半，成不成看你怎么做、选什么时候。', 偏忧: '阻力偏多，先放慢、准备好第二个方案。', 凶: '眼下不合适硬来，换个方向或等等再说。' };
function liuyao(r: any, t: T, ins: any): Out {
  const j = r.judgement, good: string[] = [], care: string[] = [];
  for (const p of j.points) { const s = LY[p.title]?.[p.tone === 'good' ? 0 : 1]; if (s && p.tone !== 'neutral') (p.tone === 'good' ? good : care).push(t(s)); }
  const d = [...new Set((j.yingqiDates || []).map((x: any) => x.date))].slice(0, 3).join(t('、'));
  return { head: t(VERDICT[j.verdict] || VERDICT.平), good, care, todo: [...easy(ins, 2), !!d && t('比较可能有动静的日子：{d}。', { d })], terms: ['本卦', '变卦', '用神（占卜）', '世爻', '应爻', '动爻', '应期'] };
}

const MH: Record<string, [string, 'good' | 'care']> = {
  用生体: ['外面的条件在帮你，顺势做就好。', 'good'], 体用比和: ['你和对方、和环境合得来。', 'good'], 体克用: ['你能掌握主动，只是要多费点力气。', 'good'],
  体生用: ['你付出多、得到少，要量力而行。', 'care'], 用克体: ['外面的压力压着你，别硬碰硬。', 'care'],
};
function meihua(r: any, t: T, ins: any): Out {
  const m = MH[r.relation], weak = !/为旺|为相/.test(r.season?.tiState || '');
  const v: Record<string, string> = { 大吉: '吉', 吉: '小吉', 平: '平', 小凶: '偏忧', 凶: '凶' };
  return {
    head: t(VERDICT[v[r.verdict]] || VERDICT.平), good: [m?.[1] === 'good' && t(m[0]), !weak && t('这个时节对你有利，自己也有力气。')], care: [m?.[1] === 'care' && t(m[0]), weak && t('这个时节你自己的力气偏弱，多找人帮忙，别一个人扛。')],
    todo: easy(ins, 3), terms: ['体用', '本卦', '互卦', '变卦', '应期'],
  };
}

function qimen(r: any, t: T, ins: any): Out {
  const adv = r.advice, D = (l?: string[]) => (l || []).map((d) => t(d)).join(t('、'));
  const goodDirs = adv?.goodDirections || r.palaces.filter((p: any) => p.luck === '吉').map((p: any) => p.direction), badDirs = adv?.badDirections || r.palaces.filter((p: any) => p.luck === '凶').map((p: any) => p.direction);
  const use = adv?.usePalaces || [], empty = use.some((p: any) => p.notes?.includes('落空亡')), bad = empty || use.some((p: any) => p.luck === '凶'), ok = !bad && use.some((p: any) => p.luck === '吉');
  const topic = adv ? t(adv.topic) : '';
  return {
    head: !use.length ? (goodDirs.length ? t('这个时辰往「{d}」走比较顺。', { d: D(goodDirs) }) : t('这个时辰没有特别顺的方向，不急的事可以换个时间。'))
      : bad ? t('这个时辰办「{a}」不太合适，能换时间就换。', { a: topic }) : ok ? t('这个时辰办「{a}」比较有利，可以去做。', { a: topic }) : t('这个时辰办「{a}」不好不坏，按部就班就行。', { a: topic }),
    good: [!!goodDirs.length && t('比较顺的方向：{d}。出门、谈事、坐的位置可以优先选。', { d: D(goodDirs) })],
    care: [empty && t('你要办的事容易落空，对方答应了也要再确认。'), !!badDirs.length && t('尽量少去的方向：{d}。', { d: D(badDirs) })],
    todo: [...easy(ins, 2), t('方向和时辰只当参考，安全和实际情况优先。'), !goodDirs.length && t('不急的话，隔两三个小时再起一次看看。')], terms: ['奇门遁甲', '开门', '休门', '生门', '死门'],
  };
}

function liuren(r: any, t: T, ins: any): Out {
  const g = (p: string) => (ins?.good || []).some((x: any) => x.aspect === p), P = ['初传', '中传', '末传'], n = P.map(g);
  const W = (b: boolean) => t(b ? '比较顺' : '不太顺');
  return {
    head: t(n[2] ? (n[0] ? '开头和结果都不错，可以放心推进。' : '先难后易：开头费劲，结果还可以。') : n[0] ? '开头容易、收尾难，别高兴太早，盯紧最后一步。' : '这事阻力偏多，不急就先放一放。'),
    good: [], care: [r.sanchuan?.some((s: any) => s.kong) && t('这事有容易「落空」的环节，口头答应的要写下来。')],
    todo: [t('开头{a}，中间{b}，最后{c}。', { a: W(n[0]), b: W(n[1]), c: W(n[2]) }), ...easy(ins, 2)], terms: ['六壬', '三传'],
  };
}

const HH: Record<string, [good: string, bad: string]> = {
  zodiac: ['属相合得来。', '属相上有些犯冲，个性差异大，要互相让一让。'], nayin: ['两人的「年命」互相帮衬。', '两人的「年命」不太互补，多体谅。'],
  gua: ['两人适合住的方位差不多，家里好安排。', '两人适合的方位不一样，床和书桌各按各的来放。'], day: ['日常相处合拍。', '过日子容易有小摩擦，家务和钱怎么管先讲清楚。'],
  wuxing: ['你缺的对方正好有，能互相补。', '两人能互补的地方不多，要靠一起经营。'], spouse: ['两人对另一半的缘分都不差。', '对彼此的期待容易对不上，要多说出来。'],
  shensha: ['感情缘分的信号不错。', '感情路上多几道弯，慢一点、想清楚再定。'], dayun: ['两人的好运和低谷步调差不多。', '两人的好运不在同一个时候，低谷的那位要多被照顾。'],
  career: ['做事的长处能互补。', '做事的路子太像，要提前分好工。'], guiren: ['你们是能帮到对方的人。', '互相带来的助力一般，别全指望对方。'],
};
function hehun(r: any, t: T): Out {
  const biz = r.mode === 'partner', it = r.items.map((i: any) => ({ i, k: i.score / i.max })).sort((a: any, b: any) => b.k - a.k);
  const ys = (l?: any[]) => [...new Set((l || []).map((y) => y.year))].slice(0, 3).join(t('、'));
  return {
    head: t(r.total >= 80 ? '很合得来，好好珍惜就行。' : r.total >= 68 ? '比较合得来，小地方互相让一让。' : r.total >= 55 ? '中等：有合拍的地方，也有要磨合的地方，能不能长久看怎么经营。' : '要磨合的地方比较多，但分数低不等于不能在一起，多沟通更重要。'),
    good: it.filter((x: any) => x.k >= 0.7).slice(0, 3).map((x: any) => HH[x.i.key] && t(HH[x.i.key][0])),
    care: it.filter((x: any) => x.k < 0.55).reverse().slice(0, 3).map((x: any) => HH[x.i.key] && t(HH[x.i.key][1])),
    todo: [!!r.years?.good?.length && t(biz ? '适合开始合作的年份：{y}。' : '适合结婚的年份：{y}。', { y: ys(r.years.good) }), !!r.years?.avoid?.length && t('最好避开的年份：{y}。', { y: ys(r.years.avoid) })],
    terms: ['合婚打分', '五行', '纳音', '日柱', '大运'],
  };
}

const nameHead = (s: number) => (s >= 85 ? '这个名字很不错，可以放心用。' : s >= 70 ? '这个名字还可以，没有大问题。' : '这个名字分数一般；已经用惯了不必急着改，叫得顺更重要。');
function naming(r: any, t: T): Out {
  const now = () => t('现在用的名字：{s}', { s: t(nameHead(r.current.score)) });
  const top = r.names.slice(0, 3).map((n: any) => n.name).join(t('、'));
  return {
    head: top ? t('最推荐这几个：{n}。', { n: top }) : t('没有找到合适的名字，换个字数或条件再试。'),
    good: [r.current?.score >= 70 && now()], care: [r.current?.score < 70 && now()],
    todo: [t('先大声念几遍，挑叫着顺口、寓意喜欢的；分数只差几分不用在意。'), t('定下来之前，查一查有没有不好听的谐音，生僻字办证件也麻烦。')], terms: ['姓名打分', '五格', '三才', '五行'],
  };
}
const evaluate = (r: any, t: T): Out => ({ head: t(nameHead(r.score)), todo: [t('分数是按笔画、读音、字义算的，自己和家人喜欢最重要。'), t('定下来之前，查一查有没有不好听的谐音，生僻字办证件也麻烦。')], terms: ['姓名打分', '五格', '人格', '总格', '三才'] });

/** 八宅方位：哪边适合住人、哪边适合放杂物 */
function rooms(dirs: any[] | undefined, t: T) {
  const both = (d: any, f: (l: string) => boolean) => f(d.luck) && (!d.personalLuck || f(d.personalLuck));
  const pick = (f: (l: string) => boolean) => (dirs || []).filter((d) => both(d, f)).map((d) => t(d.direction)).join(t('、'));
  return { yes: pick((l) => l.includes('吉')), no: pick((l) => l === '大凶') };
}
const dirOf = (p: any, t: T) => (p.palace === '中' ? t('屋子正中') : t(p.direction));
function fengshui(r: any, t: T, year?: number): Out {
  const { yes, no } = rooms(r.bazhai?.directions, t), ch: any[] = r.flyingStars?.chart || [], y = year || new Date().getFullYear();
  const s5 = ch.find((p) => p.annual === 5), s2 = ch.find((p) => p.annual === 2), m = r.bazhai?.match as string | undefined;
  return {
    head: t(m === '宅命相配' ? '这房子的朝向跟你合得来，照下面小调整就行。' : m ? '这房子的朝向跟你不算最合，但不用搬家，把床和书桌放对位置就好。' : '先看哪边适合睡觉、哪边今年别动工，照着小调整就行。'),
    good: [!!yes && t('长年适合睡觉、开大门、放书桌的方位：{d}。', { d: yes })],
    care: [
      !!s5 && t('{y} 年这一边别敲墙、别装修：{d}。', { y, d: dirOf(s5, t) }), !!s2 && t('{y} 年这一边保持干净通风，老人和病人尽量别睡：{d}。', { y, d: dirOf(s2, t) }),
      !!r.shaQi?.length && t('屋外有让人不舒服的东西（{a}），用窗帘、绿植挡一挡。', { a: r.shaQi.map((s: any) => t(s.type)).join(t('、')) }),
    ],
    todo: [!!no && t('这些方位适合放卫生间、杂物，少睡人：{d}。', { d: no }), t('先保证通风、采光、安静，再谈方位。')],
    terms: ['坐向', '八宅', '宅命配合', '玄空飞星', '五黄', '二黑'],
  };
}
/** r = { match, directions, year, hits, windows } 罗盘页现场算出的结果 */
function compass(r: any, t: T): Out {
  const bad = (r.hits || []).some((h: any) => h.tone === '凶'), { yes, no } = rooms(r.directions, t), y = r.year;
  const p5 = (r.palaces || []).find((p: any) => p.star === 5 && p.palace !== '中');
  return {
    head: t(bad ? '{y} 年这个朝向不适合动土、装修、换大门；平时照常住，不受影响。' : '{y} 年这个朝向没有犯大忌讳，要修修补补可以安排。', { y }),
    good: [!!yes && t('长年适合睡觉、开大门、放书桌的方位：{d}。', { d: yes })],
    care: [!!p5 && t('{y} 年这一边别敲墙、别装修：{d}。', { y, d: t(p5.direction) }), !!no && t('这些方位适合放卫生间、杂物，少睡人：{d}。', { d: no })],
    todo: [t('量朝向时离开冰箱、车、铁门，多量两三次，数字差不多才算准。')],
    terms: ['坐向', '太岁', '岁破', '三煞', '五黄', '明堂', '水口'],
  };
}

const TIMING = ['三煞', '岁破', '五黄'], WATER = ['水口', '去水', '来水', '向与局', '黄泉'];
function yinzhai(r: any, t: T): Out {
  const f: any[] = r.findings || [], y = r.year, has = (l: string[], tone: string) => f.filter((x) => x.tone === tone && l.includes(x.aspect)).length;
  const late = has(TIMING, '凶') > 0, wg = has(WATER, '吉'), wb = has(WATER, '凶'), chong = has(['亡命'], '凶') > 0, chongS = has(['坐山冲命'], '凶') > 0;
  const land = f.filter((x) => x.aspect.includes('·') && !x.aspect.startsWith('形煞')), lg = land.filter((x) => x.tone === '吉').length, lb = land.filter((x) => x.tone === '凶').length, sha = f.filter((x) => x.aspect.startsWith('形煞')).length;
  const place = wb + lb + sha + (chongS ? 1 : 0), fine = wg + lg;
  const unknown = !r.waterExit && !r.waterFrom;
  return {
    head: t(late || chong ? (place > fine ? '{y} 年先别在这里下葬或修坟；位置本身也有几处要再看看。' : '位置本身没有大问题，但 {y} 年不适合在这里下葬或修坟，最好换一年。')
      : place > fine ? '这个位置有几处不理想，先别急着定，照下面核对一遍。' : unknown && !land.length ? '{y} 年这个朝向没有犯大忌讳；水从哪来、往哪去还没填，补上才看得全。' : '这个位置整体不错，{y} 年也可以安排。', { y }),
    good: [wg > 0 && !wb && t('水的来去方向和朝向配得上。'), !!lg && t('周围的山形地势有 {n} 处是好的。', { n: lg })],
    care: [
      late && t('{y} 年这个朝向犯忌，动土、下葬、立碑都先缓一缓。', { y }), chong && t('{y} 年跟先人的属相相冲，换一年更稳妥。', { y }), chongS && t('墓的朝向跟先人的属相相冲，定下来之前请懂的人再看看。'),
      wb > 0 && t(wg > 0 ? '水的来去方向有配得上的，也有配不上的；差几度结果就不同，先回现场重新量一次。' : '水的来去方向和朝向配得不好；差几度结果就不同，先回现场重新量一次。'), has(['分金'], '凶') > 0 && t('朝向正好压在两格中间，要重新量准。'),
      !!lb && t('周围的山形地势有 {n} 处不理想。', { n: lb }), !!sha && t('现场有让人不舒服的东西，能避就避，避不开就种树挡一挡。'),
    ],
    todo: [unknown && t('把「水口」和「来水」填上，下雨天去看水往哪边流最清楚。'), t('已经安葬好的不必惊慌，平时除草、清沟、保持整洁就好。'), t('真要动工，先跟家里人商量好，再请当地懂行的人到现场看。')],
    terms: ['阴宅', '坐向', '水口', '来水', '黄泉', '三煞', '分金'],
  };
}

function xiang(r: any, t: T, ins: any): Out {
  const bad = (ins?.bad || []).length, good = (ins?.good || []).length;
  return {
    head: t(!bad ? '整体给人的印象不错，照自己的长处发挥就好。' : good >= bad ? '长处多过短处，留意下面写的几点就行。' : '有几处传统上说要留意，当作提醒自己就好。'),
    todo: [t('脸色、手相会随作息和心情变，过一段时间再看也正常。'), t('这不是体检，身体不舒服要去看医生。')],
    terms: r.kind === 'palm' ? ['生命线', '智慧线', '感情线', '事业线'] : ['脸型', '面相流年'],
  };
}
function haoma(r: any, t: T): Out {
  const tail = r.tail?.pair?.luck;
  return {
    head: t(r.score >= 80 ? '这个号码不错，放心用。' : r.score >= 65 ? '这个号码还行，没有大问题。' : r.score >= 50 ? '这个号码普普通通，用惯了不必换。' : '这个号码分数偏低；想换可以换，不换也不影响什么。'),
    good: [tail === '吉' && t('最后两位是好的，尾数影响最大。')], care: [tail === '凶' && t('最后两位不太好，尾数影响最大。')],
    todo: [!!r.owner?.lucky?.length && t('以后选号，尾数可以挑：{n}。', { n: r.owner.lucky.join(t('、')) }), t('号码好记最重要，别花大钱买号。')], terms: ['号码吉凶', '五行', '用神'],
  };
}

/** 一次测算的「说白了」；旧记录缺字段或没有对应说法时返回 undefined */
export function plainResult(kind: string, r: any, t: T, o: { insight?: any; year?: number } = {}): PlainResult | undefined {
  const F: Record<string, () => Out> = {
    bazi: () => bazi(r, t), ziwei: () => ziwei(r, t, o.year), liuyao: () => liuyao(r, t, o.insight), meihua: () => meihua(r, t, o.insight), qimen: () => qimen(r, t, o.insight), liuren: () => liuren(r, t, o.insight),
    hehun: () => hehun(r, t), naming: () => naming(r, t), evaluate: () => evaluate(r, t), fengshui: () => fengshui(r, t, o.year), compass: () => compass(r, t), yinzhai: () => yinzhai(r, t), xiangxue: () => xiang(r, t, o.insight), haoma: () => haoma(r, t),
  };
  try {
    const x = F[kind]?.();
    if (!x) return undefined;
    const cl = (l?: (string | false | undefined)[]) => [...new Set((l || []).filter((s): s is string => !!s))];
    return { head: x.head, good: cl(x.good), care: cl(x.care), todo: cl(x.todo), terms: x.terms };
  } catch { return undefined; }
}
/** 分享用的纯文字：只有结论和建议，不带档案里的称呼和生日 */
export function plainResultText(title: string, p: PlainResult, t: T): string {
  const sec = (k: string, l: string[]) => (l.length ? ['', `${t(k)}：`, ...l.map((s) => `· ${s}`)] : []);
  return [`【${title}】${t('说白了')}`, p.head, ...sec('好的地方', p.good), ...sec('要留意', p.care), ...sec('可以这样做', p.todo), '', t('传统文化说法，仅供参考')].join('\n');
}
