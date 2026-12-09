// 吉凶一览 · 推演过程 · 趋吉避凶方案
// 原则：好的坏的都如实列出；每个不利点都配套可执行的规避方案（做什么、何时、避免什么）；所有结论都附推演依据。
import { BRANCHES, BRANCH_ELEMENT, ELEMENT_COLOR, ELEMENT_DIRECTION, ELEMENT_NUMBER, controlledBy, generatedBy, type Element } from './constants';

export interface DeriveStep { step: string; result: string; basis: string }
export interface Finding { aspect: string; text: string; basis?: string }
export interface RemedyItem {
  key: string;
  /** 风险点 */
  risk: string;
  severity: '高' | '中' | '低';
  /** 为什么会有这个风险（推演依据） */
  why: string;
  /** 具体可执行的做法 */
  actions: string[];
  /** 时间窗口 */
  timing?: string;
  /** 需要避免的事 */
  avoid?: string[];
}
export interface Insight {
  derivation: DeriveStep[];
  good: Finding[];
  bad: Finding[];
  plan: RemedyItem[];
  /** 日常开运（补用神）建议 */
  general: string[];
  /** 一句话总结：有利、不利各几项 */
  summary: string;
}

const INDUSTRY: Record<Element, string> = {
  木: '教育、文化出版、设计、园艺、医药、服装纺织',
  火: '能源电力、餐饮、传媒广告、电子科技、美业、演艺',
  土: '房地产、建筑、农业、仓储物流中转、管理咨询、保险',
  金: '金融、机械制造、汽车、法律、五金、精密仪器',
  水: '贸易、物流运输、旅游、水产饮品、互联网传播、咨询服务',
};
const SEASON: Record<Element, string> = { 木: '春季（农历一至三月）', 火: '夏季（农历四至六月）', 土: '每季最后十八天', 金: '秋季（农历七至九月）', 水: '冬季（农历十至十二月）' };
const summaryOf = (good: Finding[], bad: Finding[], plan: RemedyItem[]) =>
  `有利 ${good.length} 项、不利 ${bad.length} 项${plan.length ? `，已为 ${plan.length} 个风险点制定规避方案` : ''}。`;
const done = (derivation: DeriveStep[], good: Finding[], bad: Finding[], plan: RemedyItem[], general: string[] = []): Insight => {
  const order = { 高: 0, 中: 1, 低: 2 };
  plan.sort((a, b) => order[a.severity] - order[b.severity]);
  return { derivation, good, bad, plan, general, summary: summaryOf(good, bad, plan) };
};

// =============== 八字 ===============
/** chart / analysis / liunian / liuyue 均为 baziReport 的返回结构 */
export function baziInsight(chart: any, an: any, ln: any, liuyueList: any[] = []): Insight {
  const d: DeriveStep[] = [], good: Finding[] = [], bad: Finding[] = [], plan: RemedyItem[] = [];
  const yong: Element[] = an.yongshen.yong, xi: Element[] = an.yongshen.xi, ji: Element[] = an.yongshen.ji;
  const fav = [...yong, ...xi];

  // ---- 推演过程 ----
  d.push({ step: '排盘', result: chart.pillars.map((p: any) => p.name).join(' '), basis: chart.shichenLabel ? `按所选时段${chart.shichenLabel}排时柱` : chart.trueSolar ? `按真太阳时 ${chart.trueSolar.text} 排盘` : `按${chart.solar.text}排盘${chart.hourKnown ? '' : '（时辰不详，只排三柱）'}` });
  d.push({ step: '定日主', result: `${chart.dayMaster.name}${chart.dayMaster.element}（${chart.dayMaster.yinYang}）`, basis: '以日柱天干为命主' });
  d.push({ step: '五行力量', result: an.elements.map((e: any) => `${e.element}${e.percent}%`).join(' '), basis: '天干计 1，藏干按本气、中气、余气加权，月令加倍' });
  d.push({ step: '旺衰', result: an.strength.level, basis: an.strength.basis.join('；') });
  d.push({ step: '取格局', result: an.geju.name, basis: an.geju.basis });
  for (const m of an.yongshen.methods) d.push({ step: `${m.method}法`, result: m.applicable ? `用${m.yong.join('')}，喜${m.xi.join('')}，忌${m.ji.join('')}` : '不适用', basis: m.basis });
  d.push({ step: '定喜用', result: `用神${yong.join('、')}，喜神${xi.join('、') || '—'}，忌神${ji.join('、')}`, basis: `采用${an.yongshen.chosen}法：${an.yongshen.summary}` });
  const curDy = (an.dayunScores || []).find((x: any) => ln && ln.year >= x.startYear && ln.year <= x.endYear);
  if (curDy) d.push({ step: '当前大运', result: `${curDy.name}（${curDy.startAge}–${curDy.endAge}岁）${curDy.phase}，${curDy.overall}分`, basis: `天干${curDy.stemFavor}；地支${curDy.branchFavor}` });
  if (ln) d.push({ step: `${ln.year}年流年`, result: `${ln.ganzhi}，综合${ln.overall}分${ln.tags.length ? '，' + ln.tags.join('、') : ''}`, basis: ln.notes.join('；') });

  // ---- 吉凶一览 ----
  if (['中和'].includes(an.strength.level)) good.push({ aspect: '命局', text: '日主中和，五行流通较好，抗风险能力较强。', basis: an.strength.basis[0] });
  else if (an.strength.level.startsWith('从')) good.push({ aspect: '命局', text: `成${an.strength.level}之势，顺势而为则发展集中。`, basis: an.geju.name });
  else bad.push({ aspect: '命局', text: `日主${an.strength.level}，命局有所偏颇，需要靠${fav.join('、')}来平衡。`, basis: an.strength.basis.join('；') });
  for (const e of an.elements) {
    if (fav.includes(e.element) && e.percent >= 15) good.push({ aspect: '喜用', text: `喜用${e.element}在命中有一定力量（${e.percent}%），自带助力。` });
    if (ji.includes(e.element) && e.percent >= 30) bad.push({ aspect: '忌神', text: `忌神${e.element}偏旺（${e.percent}%），是一生需要化解的主要压力来源。` });
  }
  if (an.missing.length) bad.push({ aspect: '五行', text: `命中缺${an.missing.join('、')}，相关方面需要后天补足。` });
  for (const q of an.liuqin || []) {
    if (q.favorable === '喜') good.push({ aspect: q.title, text: q.text.split('。')[0] + '。', basis: q.basis });
    else if (q.favorable === '忌') bad.push({ aspect: q.title, text: q.text, basis: q.basis });
  }
  for (const s of an.personality?.strengths || []) good.push({ aspect: '性格长处', text: s });
  for (const s of an.personality?.cautions || []) bad.push({ aspect: '性格短板', text: s });
  for (const h of an.health?.focus || []) bad.push({ aspect: '健康', text: h.text });
  if (curDy && curDy.phase !== '平稳期') (curDy.phase === '谨慎期' ? bad : good).push({ aspect: '当前大运', text: `${curDy.name}运为${curDy.phase}（${curDy.overall}分）。` });
  const nextBad = (an.dayunScores || []).filter((x: any) => x.phase === '谨慎期' && ln && x.startYear > ln.year).slice(0, 2);
  for (const x of nextBad) bad.push({ aspect: '未来大运', text: `${x.startYear}–${x.endYear}年（${x.startAge}–${x.endAge}岁）${x.name}运为谨慎期，宜提前准备。` });
  if (ln) {
    if (ln.overall >= 72) good.push({ aspect: `${ln.year}年`, text: `流年${ln.ganzhi}综合${ln.overall}分，整体偏顺。` });
    if (ln.overall < 55) bad.push({ aspect: `${ln.year}年`, text: `流年${ln.ganzhi}综合${ln.overall}分，整体偏弱。` });
    for (const [k, n] of [['career', '事业'], ['wealth', '财运'], ['love', '感情'], ['health', '健康']] as const) {
      if (ln[k] >= 78) good.push({ aspect: `${ln.year}年${n}`, text: `${n} ${ln[k]} 分，是今年的亮点。` });
      if (ln[k] <= ({ career: 55, wealth: 55, love: 52, health: 58 } as const)[k]) bad.push({ aspect: `${ln.year}年${n}`, text: `${n}只有 ${ln[k]} 分，需要重点防范。` });
    }
    const TAG_BAD: Record<string, string> = {
      冲太岁: '冲太岁：变动多、易有波折，出行与健康需留意', 值太岁: '值太岁（本命年）：心态易起伏，宜稳中求进', 刑太岁: '刑太岁：易有是非、纠纷', 害太岁: '害太岁：易遇小人、暗中受损',
      冲日支: '冲夫妻宫：感情与家庭易有波动', 岁运并临: '岁运并临：吉凶都会被放大，重大决策需谨慎',
    };
    for (const tg of ln.tags) {
      if (['桃花', '红鸾', '天喜', '合日支'].includes(tg)) good.push({ aspect: `${ln.year}年`, text: `逢${tg}，感情与人缘机会增多。` });
      if (TAG_BAD[tg]) bad.push({ aspect: `${ln.year}年`, text: TAG_BAD[tg] + '。', basis: ln.notes.find((n: string) => n.includes(tg.slice(0, 1))) });
    }
  }

  // ---- 趋吉避凶方案 ----
  const y0 = yong[0] || xi[0];
  if (y0) plan.push({
    key: 'yongshen', risk: `命局以${yong.join('、')}为用神、${ji.join('、')}为忌神，需长期调和`, severity: '中',
    why: `${an.yongshen.chosen}法取用：${an.yongshen.summary}`,
    actions: [
      `行业方向：优先考虑属${y0}的行业（${INDUSTRY[y0]}）${xi[0] && xi[0] !== y0 ? `，或属${xi[0]}的${INDUSTRY[xi[0]].split('、').slice(0, 3).join('、')}` : ''}`,
      `发展方位：${ELEMENT_DIRECTION[y0]}方（出行、工作、居住、办公桌朝向）`,
      `常用颜色：${ELEMENT_COLOR[y0].join('、')}色（衣着、家居、手机壳等）`,
      `幸运数字：${ELEMENT_NUMBER[y0].join('、')}`,
      `发力时机：${SEASON[y0]}以及用神、喜神旺的年份`,
    ],
    avoid: ji.map((e) => `少在${ELEMENT_DIRECTION[e]}方长期发展，少用${ELEMENT_COLOR[e].join('、')}色作主色`),
  });
  if (ln) {
    const lowMonths = liuyueList.filter((m: any) => m.overall < 58 || m.tags.some((t: string) => ['冲太岁', '冲日支', '岁运并临'].includes(t))).map((m: any) => `${m.label}（${m.startDate.slice(5)}起）`);
    const timing = lowMonths.length ? `需特别留意：${lowMonths.join('、')}` : `${ln.year}年全年`;
    const T = ln.tags as string[];
    if (T.includes('冲太岁') || T.includes('值太岁') || T.includes('刑太岁') || T.includes('害太岁')) plan.push({
      key: 'taisui', risk: `${ln.year}年犯太岁（${T.filter((t) => t.includes('太岁')).join('、')}）`, severity: T.includes('冲太岁') ? '高' : '中',
      why: `流年${ln.ganzhi}与年支形成${T.filter((t) => t.includes('太岁')).join('、')}，主变动、波折`,
      actions: ['重大决定（换工作、创业、买房、大额投资）放慢节奏，至少多比较两个方案再定', '主动做一次全面体检，出行注意交通安全', '把变动变成主动的：可主动搬家、旅行、进修，以小变化应对大变化', '财务上留出 6 个月生活费的备用金'],
      timing, avoid: ['替人担保、借大额款项', '冲动辞职或冒进扩张', '高风险运动与夜间长途驾驶'],
    });
    if (T.includes('冲日支')) plan.push({
      key: 'chongri', risk: `${ln.year}年冲夫妻宫`, severity: '中', why: `流年地支冲日支（夫妻宫），主感情与家庭波动`,
      actions: ['每周固定一段时间与伴侣/家人深入沟通，把分歧摊开说', '重要家庭决定共同商量，避免单方面拍板', '单身者可多参加社交，但新感情宜放慢节奏、多观察'],
      timing, avoid: ['冷战、翻旧账', '在情绪激动时做分手、离婚等决定'],
    });
    if (T.includes('岁运并临')) plan.push({
      key: 'suiyun', risk: `${ln.year}年岁运并临`, severity: '高', why: '流年与大运干支相同，吉凶都会被放大',
      actions: ['顺的时候不贪多，逆的时候不硬拼，凡事留三分余地', '重大决策请信得过的人复核一遍', '保持规律作息，重视身体信号'],
      timing, avoid: ['孤注一掷', '高杠杆投资'],
    });
    if (ln.wealth <= 55) plan.push({
      key: 'wealth', risk: `${ln.year}年财运偏弱（${ln.wealth}分）`, severity: ln.wealth <= 45 ? '高' : '中', why: ln.notes.find((n: string) => n.includes('财') || n.includes('比劫')) || '流年财星受制或比劫夺财',
      actions: ['先守后攻：固定支出做预算，非必要大额消费延后', '收入以稳定的主业为主，副业小步试错', '合伙、借贷都签书面协议，写清权责'],
      timing, avoid: ['借钱给他人或为他人担保', '跟风投机'],
    });
    if (ln.career <= 55) plan.push({
      key: 'career', risk: `${ln.year}年事业压力较大（${ln.career}分）`, severity: '中', why: ln.notes.find((n: string) => n.includes('官杀') || n.includes('压力')) || '流年对事业宫不利',
      actions: ['把精力放在能力积累：考证、学新技能、整理作品集', '与上司保持定期沟通，主动汇报进展', `需要变动时选择${y0 ? ELEMENT_DIRECTION[y0] + '方或属' + y0 + '的行业' : '有助力的方向'}`],
      timing, avoid: ['与上司或客户正面冲突', '在没有下家时裸辞'],
    });
    if (ln.health <= 58) plan.push({
      key: 'lnhealth', risk: `${ln.year}年健康需留意（${ln.health}分）`, severity: '中', why: '流年冲克或忌神到位',
      actions: ['年内安排一次全面体检，有不适及时就医', '规律作息，每周至少三次中等强度运动', '注意出行与运动安全'],
      timing, avoid: ['长期熬夜', '带病硬撑'],
    });
    if (ln.love <= 52) plan.push({
      key: 'love', risk: `${ln.year}年感情运偏弱（${ln.love}分）`, severity: '低', why: '流年对夫妻宫或配偶星不利',
      actions: ['已有伴侣：多陪伴、多表达感谢，一起安排一次旅行', '单身：把重心放在提升自己，感情顺其自然'],
      timing, avoid: ['因寂寞仓促开始一段关系'],
    });
  }
  for (const h of an.health?.focus || []) plan.push({
    key: `health:${h.element}`, risk: `${h.organs.split('、')[0]}方面（${h.element}${h.level}）`, severity: '低', why: h.text,
    actions: [h.care, '定期体检，相关指标异常及时就医'], timing: `${SEASON[h.element as Element]}重点保养`,
  });
  for (const q of (an.liuqin || []).filter((x: any) => x.favorable === '忌')) plan.push({
    key: `liuqin:${q.key}`, risk: `${q.title}方面为忌`, severity: '低', why: q.basis,
    actions: q.key === 'parents' ? ['尊重长辈但保持适度边界，重大人生决定自己拿主意', '多以行动表达关心，少争论观念'] : q.key === 'siblings' ? ['合伙求财写清分工与分成', '不轻易为朋友担保借贷', '社交重质不重量'] : q.key === 'spouse' ? ['相处中多包容、少计较，约定家务与财务分工', '择偶时多看对方的稳定性与责任感'] : ['教育上多鼓励、少操心，给孩子成长空间', '把对子女的期待说出来，避免误解'],
  });
  for (const x of nextBad) plan.push({
    key: `dayun:${x.name}`, risk: `${x.startYear}–${x.endYear}年 ${x.name}大运为谨慎期`, severity: '中', why: `天干${x.stemFavor}；地支${x.branchFavor}`,
    actions: ['在此之前的顺运期积累储蓄与核心技能', '进入该运前降低负债，避免高杠杆', '该运期间以守成为主，稳中求进'], timing: `${x.startYear}年起，提前 2–3 年准备`,
  });
  for (const c of (an.personality?.cautions || []).slice(0, 2)) plan.push({
    key: `trait:${c}`, risk: `性格短板：${c}`, severity: '低', why: '来自日主与十神组合的性格倾向',
    actions: [`遇事先停 10 秒再回应，觉察「${c}」的冲动`, '请身边信任的人在你出现这种倾向时提醒你'],
  });
  const general = y0 ? [`多接触属${y0}的人事物：${ELEMENT_COLOR[y0].join('、')}色、${ELEMENT_DIRECTION[y0]}方、数字${ELEMENT_NUMBER[y0].join('/')}`, `忌神${ji.join('、')}旺的年份、月份以守为主`, '命理只反映倾向，个人努力和选择同样重要'] : [];
  return done(d, good, bad, plan, general);
}

// =============== 六爻 ===============
const LIUQIN_MEANING: Record<string, string> = {
  父母: '长辈、上司、文书合同、房屋车辆、消息', 兄弟: '朋友同事、竞争者、开销', 子孙: '晚辈、医药、娱乐、解忧之事',
  妻财: '钱财、物资、妻子或女友', 官鬼: '工作职位、上司、压力、丈夫或男友', 世爻: '自己',
};
const liuqinOfEl = (r: any, el: Element) => r.lines.find((l: any) => l.element === el)?.liuqin as string | undefined;
export function liuyaoInsight(r: any): Insight {
  const d: DeriveStep[] = [], good: Finding[] = [], bad: Finding[] = [], plan: RemedyItem[] = [];
  const j = r.judgement;
  d.push({ step: '起卦时间', result: `${r.time.yearGz}年 ${r.time.monthGz}月 ${r.time.dayGz}日 ${r.time.hourGz}时`, basis: `月建${r.time.monthGz[1]}、日辰${r.time.dayGz[1]}，旬空${r.kongwang.join('')}` });
  d.push({ step: '成卦', result: `本卦${r.main.fullName}${r.changed ? `，变卦${r.changed.fullName}` : '（静卦）'}`, basis: `${r.method}，动爻${r.movingPositions.length ? '第' + r.movingPositions.join('、') + '爻' : '无'}` });
  d.push({ step: '定卦宫', result: `${r.main.palaceName}（${r.main.palaceElement}）`, basis: `以卦宫五行定六亲；${r.main.palaceOrder}卦，世在第${r.main.shi}爻、应在第${r.main.ying}爻` });
  d.push({ step: '取用神', result: `${r.yongshen.liuqin}${r.yongshen.positions.length ? `（第${r.yongshen.positions.join('、')}爻）` : ''}`, basis: r.yongshen.note });
  for (const p of j?.points || []) d.push({ step: p.title, result: p.tone === 'good' ? '有利' : p.tone === 'bad' ? '不利' : '中性', basis: p.text });
  if (j) d.push({ step: '结论', result: `${j.verdict}（${j.score}分）`, basis: j.summary });
  for (const p of j?.points || []) (p.tone === 'good' ? good : p.tone === 'bad' ? bad : []).push({ aspect: p.title, text: p.text });
  const yq = r.yongshen.liuqin as string;
  // 用神元素：世爻 → 世爻五行；上卦 → 该爻五行；不上卦 → 伏神五行
  const onLine = r.lines.find((l: any) => r.yongshen.positions.includes(l.position) && l.liuqin === yq);
  const fuLine = r.lines.find((l: any) => r.yongshen.positions.includes(l.position) && l.fushen?.liuqin === yq);
  const yel: Element | undefined = yq === '世爻' ? r.lines[r.main.shi - 1].element
    : onLine ? onLine.element : fuLine ? BRANCH_ELEMENT[BRANCHES.indexOf(fuLine.fushen.branch)] : undefined;
  const yuanEl = yel ? generatedBy(yel) : undefined, jiEl = yel ? controlledBy(yel) : undefined;
  const yuanQ = yuanEl ? liuqinOfEl(r, yuanEl) : undefined, jiQ = jiEl ? liuqinOfEl(r, jiEl) : undefined;
  const has = (t: string) => (j?.points || []).some((p: any) => p.title === t && p.tone !== 'good');
  const yingqi = j?.yingqi;
  if (has('忌神发动') && jiEl) plan.push({
    key: 'jishen', risk: '忌神发动，阻力明显', severity: '高', why: `忌神${jiEl}（${jiQ || '—'}，代表${LIUQIN_MEANING[jiQ || ''] || '阻碍之事'}）发动克用神`,
    actions: [`借原神之力：多寻求「${yuanQ || yuanEl}」所代表的人事帮助（${LIUQIN_MEANING[yuanQ || ''] || '生扶用神之人'}）`, `与「${jiQ || '阻力方'}」相关的人事保持距离，避免正面冲突`, `行动选在${yuanEl}旺的日子（${yuanEl ? ELEMENT_DIRECTION[yuanEl] : ''}方、${SEASON[yuanEl as Element]}）`, '准备好备选方案，主方案受阻时能及时切换'],
    timing: yingqi, avoid: [`在${jiEl}旺的日子推进关键环节`],
  });
  if (j?.points?.some((p: any) => p.title === '用神旺衰' && p.tone === 'bad')) plan.push({
    key: 'yongweak', risk: `用神（${yq}）偏弱`, severity: '中', why: j.points.find((p: any) => p.title === '用神旺衰').text,
    actions: ['时机未到：先做准备工作，不急于求成', `等${yel ? SEASON[yel] : '用神旺相之时'}或${yuanEl ? yuanEl + '、' + yel : ''}旺的日子再推进`, '在此期间补强自己的条件（能力、资金、人脉）'],
    timing: yingqi, avoid: ['在用神受克、被冲的日子做最终决定'],
  });
  if (j?.points?.some((p: any) => p.title === '用神旺衰' && p.text.includes('月破'))) plan.push({
    key: 'yuepo', risk: '用神月破', severity: '高', why: '用神被月建所冲，本月内力量全无',
    actions: ['本月不宜推进此事，出月之后再看', '如必须本月做，降低预期、分步进行'], timing: '出月或填实之时',
  });
  if (has('旬空')) plan.push({
    key: 'kong', risk: '用神旬空', severity: '中', why: '用神落空亡，事情虚而不实或自己心意未定',
    actions: ['先确认自己真正的需求与底线，写下来', '对方的承诺要落实到书面', '等出空之日再观察进展'], timing: yingqi,
  });
  if (has('世应')) plan.push({
    key: 'shiying', risk: '对方或环境对我不利（应克世）', severity: '中', why: (j.points.find((p: any) => p.title === '世应') || {}).text || '',
    actions: ['以柔克刚：先倾听对方诉求，找共同利益点', '必要时请中间人或第三方协调', '谈判留有余地，不一次摊牌'], avoid: ['硬碰硬、激化矛盾'],
  });
  if (j?.special?.includes('六冲卦')) plan.push({
    key: 'liuchong', risk: '六冲卦，事易散、变化快', severity: '中', why: '本卦初四、二五、三六爻地支两两相冲',
    actions: ['近期的事抓紧推进，夜长梦多', '关键约定当场确认、书面留档', '长远的事做好随时调整的准备'],
  });
  if (j?.special?.some((x: string) => x.includes('伏吟') || x.includes('反吟'))) plan.push({
    key: 'yin', risk: '伏吟 / 反吟，事情反复', severity: '中', why: j.special.filter((x: string) => x.includes('吟')).join('、'),
    actions: ['给这件事设定明确的截止时间与止损点', '每一步都确认结果再进入下一步', '情绪上接受反复，不因一时进退而动摇'],
  });
  if (has('用神动变')) plan.push({
    key: 'tuishen', risk: '用神化退或回头克，中途减力', severity: '中', why: (j.points.find((p: any) => p.title === '用神动变') || {}).text || '',
    actions: ['见好就收，阶段性成果先落袋', '不要追加投入去挽回已减弱的局面'],
  });
  if (!plan.length && j) plan.push({
    key: 'keep', risk: '整体偏顺，防止疏忽', severity: '低', why: j.summary,
    actions: ['按计划推进，抓住应期前后的窗口', '细节上多核对，防止小失误'], timing: yingqi,
  });
  return done(d, good, bad, plan);
}

// =============== 梅花易数 ===============
export function meihuaInsight(r: any): Insight {
  const d: DeriveStep[] = [], good: Finding[] = [], bad: Finding[] = [], plan: RemedyItem[] = [];
  d.push({ step: '起卦', result: Object.entries(r.numbers).map(([k, v]) => `${k}${v}`).join('，'), basis: r.method });
  d.push({ step: '本卦', result: r.main.fullName, basis: `动爻第${r.movingLine}爻` });
  d.push({ step: '分体用', result: `体${r.ti.trigram}${r.ti.element}（${r.ti.position}），用${r.yong.trigram}${r.yong.element}（${r.yong.position}）`, basis: '动爻所在之卦为用，另一卦为体' });
  d.push({ step: '体用生克', result: `${r.relation} · ${r.verdict}`, basis: r.explanation });
  d.push({ step: '体卦旺衰', result: r.season.tiState, basis: '以月令论体卦旺相休囚死' });
  for (const s of r.stages) d.push({ step: s.stage, result: s.hexagram, basis: s.relation });
  if (r.yingqi) d.push({ step: '应期', result: '见右', basis: r.yingqi });
  const ti: Element = r.ti.element;
  ['大吉', '吉'].includes(r.verdict) ? good.push({ aspect: '体用', text: `${r.relation}：${r.explanation}` }) : bad.push({ aspect: '体用', text: `${r.relation}：${r.explanation}` });
  /为旺|为相/.test(r.season.tiState) ? good.push({ aspect: '时令', text: `${r.season.tiState}，自身有力。` }) : bad.push({ aspect: '时令', text: `${r.season.tiState}，自身力量不足。` });
  for (const s of r.stages.slice(1)) {
    if (s.relation.includes('生体')) good.push({ aspect: s.stage, text: `${s.hexagram}：${s.relation}，此阶段有助力。` });
    if (s.relation.includes('克体')) bad.push({ aspect: s.stage, text: `${s.hexagram}：${s.relation}，此阶段有阻力。` });
  }
  const helper = generatedBy(ti), enemy = controlledBy(ti);
  if (!['大吉', '吉'].includes(r.verdict) || bad.length) plan.push({
    key: 'tiyong', risk: `${r.relation}${bad.some((b) => b.aspect.includes('变卦')) ? '，结果阶段有阻力' : ''}`, severity: r.verdict === '凶' ? '高' : '中',
    why: `体卦${ti}，${r.explanation}；生体者为${helper}，克体者为${enemy}`,
    actions: [`借${helper}之力：多往${ELEMENT_DIRECTION[helper]}方活动，用${ELEMENT_COLOR[helper].join('、')}色`, `寻求「${r.xiang?.yong?.people && r.relation === '用生体' ? r.xiang.yong.people : '能支持你的长辈或贵人'}」的帮助`, `关键行动放在${SEASON[ti]}或${SEASON[helper]}`, r.relation === '体生用' ? '控制付出：设定投入上限，量力而行' : '先稳住自身，再逐步推进'],
    timing: r.yingqi, avoid: [`${ELEMENT_DIRECTION[enemy]}方与${ELEMENT_COLOR[enemy].join('、')}色作主调`, '在体卦休囚的时节强行推进'],
  });
  else plan.push({ key: 'keep', risk: '整体顺利，防止大意', severity: '低', why: r.explanation, actions: ['顺势推进，抓住应期', '保持谦和，善用身边助力'], timing: r.yingqi });
  return done(d, good, bad, plan);
}

// =============== 合婚 / 配对 ===============
const HEHUN_REMEDY: Record<string, string[]> = {
  zodiac: ['认识到双方节奏与习惯差异较大，约定「冷静期」规则：争执时先暂停 30 分钟', '多做共同爱好，增加正面互动'],
  day: ['明确家务、财务分工，写下来定期回顾', '各自保留一部分独立空间与时间'],
  wuxing: ['在对方薄弱的方面主动补位（如一方理财、一方开拓）', '家居与共同活动多用双方喜用五行的颜色与方位'],
  spouse: ['把对彼此的期待说清楚，避免猜测', '定期安排二人时间，维持感情温度'],
  shensha: ['把握红鸾天喜、合日支的年份推进关系', '桃花较旺的年份彼此多些坦诚与安全感'],
  career: ['事业上分工互补，一个主攻、一个主守', '重大投资共同决定'],
  guiren: ['多引荐彼此的人脉资源', '遇到困难时主动开口求助对方'],
  nayin: ['年命纳音相克，传统看法认为个性互相牵制：分歧时先听完对方再表态', '大事决定前各自写下理由再讨论'],
  gua: ['卧室与床头宜选双方命卦都属吉的方位（可在风水页分别输入两人命卦查看）', '一方睡不安稳时，可先调整床头朝向'],
  dayun: ['一方处于谨慎期时，另一方多承担、少施压', '重大投资、置业放在双方运势都顺的年份'],
};
export function hehunInsight(r: any): Insight {
  const d: DeriveStep[] = [], good: Finding[] = [], bad: Finding[] = [], plan: RemedyItem[] = [];
  for (const it of r.items) {
    d.push({ step: it.title, result: `${it.score}/${it.max}`, basis: it.detail });
    const ratio = it.score / it.max;
    if (ratio >= 0.7) good.push({ aspect: it.title, text: it.detail });
    else if (ratio < 0.5) {
      bad.push({ aspect: it.title, text: it.detail });
      plan.push({ key: it.key, risk: `${it.title}得分偏低（${it.score}/${it.max}）`, severity: ratio < 0.3 ? '高' : '中', why: it.detail, actions: HEHUN_REMEDY[it.key] || ['多沟通、互相体谅'] });
    }
  }
  if (r.years?.good?.length) good.push({ aspect: '宜成婚年份', text: r.years.good.slice(0, 3).map((y: any) => `${y.year}${y.ganzhi}（${y.reasons.filter((x: string) => !/冲/.test(x)).join('，')}）`).join('；'), basis: '流年红鸾天喜、合夫妻宫、配偶星透出' });
  if (r.years?.avoid?.length) bad.push({ aspect: '宜避开的年份', text: r.years.avoid.map((y: any) => `${y.year}${y.ganzhi}（${y.reasons.filter((x: string) => /冲/.test(x)).join('，')}）`).join('；'), basis: '流年冲夫妻宫、冲太岁' });
  d.push({ step: '总评', result: `${r.total} 分 · ${r.level}`, basis: '各项加总' });
  return done(d, good, bad, plan, r.advice || []);
}

// =============== 紫微斗数 ===============
const PALACE_REMEDY: Record<string, string[]> = {
  命宫: ['凡事多给自己留余地，避免钻牛角尖', '培养一项稳定情绪的习惯（运动、书写）'],
  兄弟: ['合伙、借贷写清协议', '与兄弟姐妹、同事少涉金钱往来'],
  夫妻: ['多表达、少猜疑，定期深入沟通', '重大感情决定多给自己冷静期'],
  子女: ['对子女多陪伴、少苛责', '投资合伙谨慎，不盲目扩张'],
  财帛: ['建立预算与备用金，不做高风险投资', '收入来源多元化但以主业为根'],
  疾厄: ['定期体检，规律作息', '有不适及时就医，不拖延'],
  迁移: ['出行注意安全，提前规划行程', '外地发展先小规模试水'],
  交友: ['交友重质不重量，不轻信他人承诺', '管理团队时把规则讲清楚'],
  官禄: ['与上级保持沟通，避免越权', '工作中多留书面记录，防口舌是非'],
  田宅: ['置业、装修多比较、看清合同', '家中保持整洁、安全检查'],
  福德: ['给自己留出休息与兴趣时间，防焦虑', '减少不必要的欲望与比较'],
  父母: ['多关心长辈健康', '文书合同仔细核对，与上司关系多经营'],
};
export function ziweiInsight(z: any): Insight {
  const d: DeriveStep[] = [], good: Finding[] = [], bad: Finding[] = [], plan: RemedyItem[] = [];
  const ming = z.palaces.find((p: any) => p.name === '命宫');
  d.push({ step: '定命身宫', result: `命宫${z.mingBranch}，身宫在${z.shenPalaceName}`, basis: `农历${z.lunarMonthUsed}月、${z.hourBranch}起命宫` });
  d.push({ step: '定五行局', result: z.juName, basis: '以命宫干支纳音五行定局' });
  d.push({ step: '安主星', result: ming.stars.filter((s: any) => s.type === '主星').map((s: any) => s.name).join('、') || '命宫空宫', basis: `按${z.juName}与生日${z.lunarDay}定紫微星位置，再排十四主星` });
  d.push({ step: '生年四化', result: z.sihua.map((s: any) => s.star + s.hua).join('、'), basis: `年干${z.yearGanzhi[0]}` });
  if (z.currentDaxian) d.push({ step: '当前大限', result: z.currentDaxian, basis: `大限四化：${(z.daxianSihua || []).map((s: any) => s.star + s.hua).join('、')}` });
  d.push({ step: `${z.currentYear}年流年`, result: `流年命宫${z.liunianBranch}，小限${z.xiaoxianBranch}`, basis: `流年四化：${(z.liunianSihua || []).map((s: any) => s.star + s.hua).join('、')}` });
  const pats: any[] = z.patterns || [];
  d.push({ step: '看格局', result: pats.map((p) => p.name).join('、') || '未见所收古格，以各宫星曜与四化为主', basis: pats.map((p) => `${p.name}：${p.basis}`).join('；') || '逐条核对命宫、身宫与三方四正' });
  for (const p of pats) {
    const f = { aspect: `格局·${p.name}`, text: `${p.text}${p.minus.length ? '但本盘有减力因素，力量打折。' : ''}`, basis: `${p.basis}（${p.source}${p.disputed ? '，古注有歧义，按通行读法' : ''}）` };
    if (p.tone === 'good') good.push(f);
    if (p.tone === 'bad') { bad.push(f); plan.push({ key: `geju:${p.name}`, risk: `格局·${p.name}`, severity: p.disputed ? '低' : '中', why: `${p.basis}。${p.text}`, actions: p.actions, timing: '长期' }); }
  }
  const find = (star: string) => z.palaces.find((p: any) => p.stars.some((s: any) => s.name === star));
  const layers: [string, any[]][] = [['生年', z.sihua], ['大限', z.daxianSihua || []], ['流年', z.liunianSihua || []]];
  for (const [layer, list] of layers) for (const s of list) {
    const p = find(s.star); if (!p) continue;
    const f = { aspect: `${layer}${s.hua}`, text: `${s.star}${s.hua}入${p.name}：${s.hua === '化忌' ? `${p.name}（${p.meaning}）方面易有阻滞、执着或损耗` : `${p.name}（${p.meaning}）方面得${s.hua === '化禄' ? '机会与收获' : s.hua === '化权' ? '主导权与能力' : '名声与贵人'}`}。` };
    if (s.hua === '化忌') {
      bad.push(f);
      plan.push({ key: `ji:${layer}:${p.name}`, risk: `${layer}化忌入${p.name}`, severity: layer === '流年' ? '高' : layer === '大限' ? '中' : '低', why: `${s.star}${s.hua}落${p.name}，${p.meaning}方面是${layer === '生年' ? '一生' : layer === '大限' ? '这十年' : '今年'}的功课`, actions: PALACE_REMEDY[p.name] || ['多留余地'], timing: layer === '流年' ? `${z.currentYear}年` : layer === '大限' ? z.currentDaxian : '长期' });
    } else good.push(f);
  }
  for (const name of ['命宫', '财帛', '官禄', '夫妻']) {
    const p = z.palaces.find((x: any) => x.name === name);
    const sha = p.stars.filter((s: any) => s.type === '煞星').map((s: any) => s.name);
    const lucky = p.stars.filter((s: any) => s.type === '吉星').map((s: any) => s.name);
    if (lucky.length) good.push({ aspect: name, text: `${name}会${lucky.join('、')}，得助力。` });
    if (sha.length) { bad.push({ aspect: name, text: `${name}见${sha.join('、')}，多波折。` }); if (sha.length >= 2) plan.push({ key: `sha:${name}`, risk: `${name}煞星较多（${sha.join('、')}）`, severity: '中', why: `${sha.join('、')}同宫，主冲动、波折与损耗`, actions: PALACE_REMEDY[name] || [] }); }
  }
  return done(d, good, bad, plan);
}

// =============== 风水 ===============
export function fengshuiInsight(r: any): Insight {
  const d: DeriveStep[] = [], good: Finding[] = [], bad: Finding[] = [], plan: RemedyItem[] = [];
  const f = r.flyingStars, b = r.bazhai;
  d.push({ step: '测坐向', result: `坐${f.sitting.name}向${f.facing.name}`, basis: `朝向 ${r.facingDeg ?? ''}°` });
  d.push({ step: '定宅卦', result: b.houseGua, basis: '以坐山定八宅宅卦' });
  if (r.person) d.push({ step: '宅主命卦', result: `${r.person.gua}命（${r.person.group}）`, basis: b.match || '' });
  d.push({ step: '定元运', result: f.periodName, basis: '以建成或入住年份定元运' });
  d.push({ step: '排飞星', result: f.pattern, basis: f.note });
  if (f.annualCenter) d.push({ step: '流年星', result: `${f.annualCenter}入中`, basis: '年飞星顺飞九宫' });
  if (/旺山旺向|双星到向/.test(f.pattern)) good.push({ aspect: '格局', text: `${f.pattern}，利财利丁。` }); else if (/上山下水/.test(f.pattern)) bad.push({ aspect: '格局', text: '上山下水，旺星失位，财丁两损之象。' });
  if (b.match) (b.match.includes('相配') || b.match.includes('合') ? good : bad).push({ aspect: '宅命', text: b.match });
  for (const p of f.patterns || []) {
    d.push({ step: '全局格局', result: p.name, basis: p.text });
    (p.tone === 'good' ? good : bad).push({ aspect: p.name, text: p.text, basis: '玄空飞星全局格局' });
  }
  // 星曜组合：吉组合指出宜用之宫，凶组合给化解
  const COMBO_FIX: Record<string, string[]> = {
    '2-5': ['此宫保持安静，不作卧室、不动土', '传统放置金属物（如铜葫芦、铜铃）泄土气'],
    '2-3': ['不作会客、谈判区', '传统用红色、灯光（火）化解木土相战'],
    '3-7': ['门窗加装安全锁，贵重物品不放此方', '传统以蓝色或静水化解'],
    '6-7': ['此方不放刀剪利器，避免在此争执', '传统用蓝黑色、静水泄金气'],
    '7-9': ['此方远离炉灶、电器堆叠，检查电线', '传统用静水、蓝色化解'],
    '2-7': ['检查电线与燃气，不堆易燃物', '传统用静水化解'],
    '6-9': ['家中长辈不宜长住此方', '注意通风，传统以黄色、陶瓷（土）通关'],
    '5-9': ['此方本年绝不动土、装修', '传统放金属物泄五黄土气'],
    '2-9': ['病人不宜睡此方', '传统放金属物泄土气'],
  };
  for (const c of f.chart) {
    for (const cb of c.advice?.combos || []) {
      const key = `${Math.min(...cb.stars)}-${Math.max(...cb.stars)}`;
      if (cb.tone === 'good') good.push({ aspect: `${c.direction}（${c.palace}宫）`, text: cb.text, basis: `${cb.pair}组合` });
      else if (cb.tone === 'bad' && !cb.text.includes('凶性减轻')) {
        bad.push({ aspect: `${c.direction}（${c.palace}宫）`, text: cb.text, basis: `${cb.pair}组合` });
        if (COMBO_FIX[key]) plan.push({ key: `combo:${c.palace}:${key}`, risk: `${c.direction}${cb.text.split('：')[0]}`, severity: key === '2-5' || key === '5-9' ? '高' : '中', why: cb.text, actions: COMBO_FIX[key], timing: cb.pair.startsWith('流年') ? '本年（以立春换年）' : '长期' });
      }
    }
  }
  for (const c of f.chart) {
    if (c.advice?.level === '吉') good.push({ aspect: c.direction, text: c.advice.tips[0] });
    if (c.advice?.level === '注意') {
      bad.push({ aspect: c.direction, text: c.advice.tips.find((t: string) => t.startsWith('流年')) || c.advice.tips[0] });
      plan.push({ key: `fs:${c.palace}`, risk: `${c.direction}（${c.palace}宫）需注意`, severity: c.annual === 5 || c.annual === 2 ? '高' : '中', why: `山星${c.shan}${c.advice.shanStatus}、向星${c.xiang}${c.advice.xiangStatus}${c.annual ? `、流年${c.annual}` : ''}`, actions: c.advice.tips, timing: c.annual ? '本年（以立春换年）' : '长期' });
    }
  }
  for (const s of r.shaQi || []) { bad.push({ aspect: '形煞', text: `${s.type}：${s.detail}` }); plan.push({ key: `sha:${s.type}`, risk: `形煞：${s.type}`, severity: '中', why: s.detail, actions: ['能遮挡的用窗帘、屏风、绿植遮挡', '调整床位、书桌避开冲射方向', '保持该区域明亮整洁'] }); }
  return done(d, good, bad, plan);
}

// =============== 相学（手相、面相） ===============
const XIANG_ACTIONS: Record<string, string[]> = {
  lifeLine: ['规律作息，每周至少运动三次', '每年做一次体检，身体不适及时就医'],
  headLine: ['重要决定列出利弊清单，并给自己设定决策期限', '把想法写下来，减少反复思虑'],
  heartLine: ['与伴侣或家人约定固定的沟通时间', '表达需求时多说「我感到……」，少指责'],
  marriageLine: ['感情中主动经营：定期安排二人时间', '遇到分歧先倾听再表达'],
  fateLine: ['写下 3–5 年的职业目标，每季度回顾一次', '选定一个领域持续深耕，积累代表作'],
  sunLine: ['建立作品集或个人品牌，让成果被看见', '主动争取展示与表达的机会'],
  eyebrows: ['人际中多主动沟通，少憋在心里', '与兄弟朋友合作时写清分工'],
  eyes: ['遇事多观察、多求证再下结论'], mouth: ['说话前想一想对方的感受，减少口舌是非'],
  nose: ['理财上量入为出，建立备用金'], chin: ['晚年规划宜早：储蓄、健康与兴趣同步准备'],
  santing: ['对应的人生阶段提前做规划，补强薄弱的一段'], forehead: ['早年基础不足的部分可通过学习与进修弥补'],
};
export function xiangxueInsight(r: any): Insight {
  const d: DeriveStep[] = [], good: Finding[] = [], bad: Finding[] = [], plan: RemedyItem[] = [];
  d.push({ step: '确认特征', result: r.items.map((i: any) => `${i.label}·${i.value}`).join('，'), basis: '由照片识别后经本人核对，或手动选择' });
  for (const i of r.items) {
    d.push({ step: i.label, result: i.value, basis: i.reading });
    const caution = /宜|但|需|注意|起伏|一般|较多|不足|易/.test(i.reading);
    (caution ? bad : good).push({ aspect: i.label, text: `${i.value}：${i.reading}` });
    if (caution) {
      const yi = /宜([^。；]+)/.exec(i.reading)?.[1];
      plan.push({ key: `xiang:${i.key}`, risk: `${i.label}（${i.value}）`, severity: '低', why: i.reading, actions: [...(yi ? [`按相学建议：${yi}`] : []), ...(XIANG_ACTIONS[i.key] || ['把这项提示当作自我觉察的提醒，结合实际情况调整'])] });
    }
  }
  if (r.liunian) d.push({ step: '面相流年', result: r.liunian.position, basis: r.liunian.note });
  d.push({ step: '汇总', result: `优势 ${good.length} 项、需留意 ${bad.length} 项`, basis: '相学只反映倾向，可通过后天习惯改善' });
  return done(d, good, bad, plan, ['相由心生：良好的作息、心态与习惯会让面貌与手纹随之改变', r.disclaimer]);
}

// =============== 奇门遁甲 ===============
const GATE_ACTION: Record<string, string> = {
  开门: '主动开拓、谈合作、求职面试', 休门: '休养、拜访贵人、修复关系', 生门: '求财、投资、开业', 景门: '宣传、考试、递交文书',
  杜门: '保密、躲避、做研究', 伤门: '催债、竞争、体育运动', 惊门: '诉讼、辩论（易起惊扰）', 死门: '处理丧事、结束旧事',
};
export function qimenInsight(r: any): Insight {
  const d: DeriveStep[] = [], good: Finding[] = [], bad: Finding[] = [], plan: RemedyItem[] = [];
  d.push({ step: '定节气', result: r.jieqi, basis: `${r.dun}遁：冬至后用阳遁，夏至后用阴遁` });
  d.push({ step: '定三元', result: r.yuan, basis: `日干支 ${r.ganzhi.day}，以符头（甲、己日）所临地支定元：子午卯酉上元、寅申巳亥中元、辰戌丑未下元（拆补法）` });
  d.push({ step: '定局', result: r.juName, basis: '节气三元对应局数' });
  d.push({ step: '布地盘', result: r.palaces.filter((p: any) => p.palace !== 5).map((p: any) => `${p.name}${p.earth}`).join(' ') + ` 中${r.palaces[4].earth}`, basis: `戊起${r.ju}宫，${r.dun === '阳' ? '顺' : '逆'}布六仪三奇` });
  d.push({ step: '找旬首', result: r.xunShou, basis: `时干支 ${r.ganzhi.hour}` });
  d.push({ step: '值符值使', result: `值符${r.zhiFu}，值使${r.zhiShi}`, basis: '旬首六仪所在宫的星与门' });
  d.push({ step: '转天盘', result: `值符落${QM_P[r.zhiFuPalace]}宫`, basis: '值符随时干所在地盘宫转动，九星带地盘干同转' });
  d.push({ step: '排八门', result: `值使落${QM_P[r.zhiShiPalace]}宫`, basis: `值使从旬首宫按宫数${r.dun === '阳' ? '顺' : '逆'}行至时辰` });
  d.push({ step: '排八神', result: `值符神随天盘值符，${r.dun === '阳' ? '顺' : '逆'}时针排列`, basis: '阳遁顺、阴遁逆' });
  for (const p of r.palaces.filter((x: any) => x.palace !== 5)) {
    const desc = `${p.direction}（${p.name}宫）：${p.god}·${p.star}·${p.gate}，天盘${p.heaven}${p.notes.length ? '，' + p.notes.join('、') : ''}`;
    if (p.luck === '吉') good.push({ aspect: p.direction, text: desc });
    if (p.luck === '凶') bad.push({ aspect: p.direction, text: desc });
  }
  const adv = r.advice;
  if (adv) {
    d.push({ step: '取用神', result: adv.usePalaces.map((p: any) => `${p.direction}${p.name}宫`).join('、') || '用神不显', basis: adv.note });
    for (const u of adv.usePalaces) {
      if (u.luck === '凶' || u.notes.includes('落空亡')) {
        bad.push({ aspect: `用神·${adv.topic}`, text: `用神落${u.direction}（${u.name}宫），${u.luck === '凶' ? '宫中组合不利' : ''}${u.notes.includes('落空亡') ? '且落空亡，事虚难成' : ''}` });
        plan.push({ key: `use:${u.palace}`, risk: `${adv.topic}的用神落${u.direction}不利`, severity: u.notes.includes('落空亡') ? '高' : '中', why: `${u.god}·${u.star}·${u.gate}，天盘${u.heaven}`,
          actions: ['此事暂缓，换一个时辰或日子再看用神是否得力', `行动时改走吉方：${adv.goodDirections.join('、') || '（本局无明显吉方）'}`, '先做准备工作与备选方案，不急于在本时辰落定'], avoid: [`往${u.direction}方行事`] });
      } else good.push({ aspect: `用神·${adv.topic}`, text: `用神落${u.direction}（${u.name}宫），${u.god}·${u.star}·${u.gate}，有利推进。` });
    }
    if (adv.goodDirections.length) plan.push({ key: 'dir', risk: '选择有利方位与做法', severity: '低', why: `本局吉方：${adv.goodDirections.join('、')}`,
      actions: [`出行、谈事、办公座位朝向优先选：${adv.goodDirections.join('、')}`, ...r.palaces.filter((p: any) => p.luck === '吉' && GATE_ACTION[p.gate]).slice(0, 2).map((p: any) => `${p.direction}方${p.gate}：宜${GATE_ACTION[p.gate]}`)],
      avoid: adv.badDirections.length ? [`尽量避开：${adv.badDirections.join('、')}`] : undefined, timing: `本局有效时段：${r.ganzhi.hour}时（约两小时）` });
  }
  return done(d, good, bad, plan, ['奇门一局只管一个时辰，事情不急时可换时辰再看', `本局旬空：${r.kongwang.join('')}；马星：${r.horse}`]);
}
const QM_P = ['', '坎', '坤', '震', '巽', '中', '乾', '兑', '艮', '离'];

// =============== 大六壬 ===============
const GOOD_JIANG = new Set(['贵人', '六合', '青龙', '太常', '太阴', '天后']);
const LQ_MEANING: Record<string, string> = { 妻财: '钱财、物资、妻子', 官鬼: '官职、压力、疾病、是非', 子孙: '解忧、晚辈、医药、娱乐', 父母: '文书、长辈、房屋、消息', 兄弟: '朋友、竞争、破耗' };
export function liurenInsight(r: any): Insight {
  const d: DeriveStep[] = [], good: Finding[] = [], bad: Finding[] = [], plan: RemedyItem[] = [];
  d.push({ step: '月将', result: `${r.yueJiang.branch}（${r.yueJiang.name}）`, basis: `以中气换将；起课时在${r.jieqi}` });
  d.push({ step: '占时', result: `${r.hourGz}时`, basis: `日干支 ${r.dayGz}` });
  d.push({ step: '天地盘', result: `${r.yueJiang.branch}加${r.zhanShi}`, basis: '月将加于占时之上，十二支依次顺布' });
  r.ke.forEach((k: any) => d.push({ step: `第${'一二三四'[k.index - 1]}课`, result: `${k.upperName}/${k.lowerLabel}`, basis: k.relation || '无克' }));
  d.push({ step: '发用', result: r.method, basis: r.methodNote });
  d.push({ step: '三传', result: r.sanchuan.map((s: any) => `${s.pos}${s.branch}（${s.liuqin}·${s.jiang}）`).join(' → '), basis: '中传为初传上神，末传为中传上神（特殊课例另有取法）' });
  d.push({ step: '贵人', result: `${r.guiren.day ? '昼' : '夜'}贵在${r.guiren.branch}，${r.guiren.forward ? '顺' : '逆'}行`, basis: '甲戊庚牛羊，乙己鼠猴乡，丙丁猪鸡位，壬癸兔蛇藏，六辛逢马虎' });
  const stage = ['开始', '过程', '结果'];
  r.sanchuan.forEach((s: any, i: number) => {
    const g = GOOD_JIANG.has(s.jiang);
    const lqGood = ['妻财', '子孙', '父母'].includes(s.liuqin);
    const txt = `${s.pos}${s.branch}为${s.liuqin}（${LQ_MEANING[s.liuqin]}），乘${s.jiang}${s.kong ? '，落空亡' : ''}：事情${stage[i]}阶段${g && lqGood && !s.kong ? '顺利' : !g && !lqGood ? '多阻' : '有得有失'}。`;
    if (s.kong || (!g && !lqGood)) bad.push({ aspect: s.pos, text: txt }); else good.push({ aspect: s.pos, text: txt });
  });
  if (r.method === '伏吟') bad.push({ aspect: '课体', text: '伏吟：事情停滞、迟缓，宜守不宜动。' });
  if (r.method === '返吟') bad.push({ aspect: '课体', text: '返吟：反复变动、来去不定。' });
  if (r.method === '元首') good.push({ aspect: '课体', text: '元首：上克下，事顺理正，利主动。' });
  if (r.method === '重审') bad.push({ aspect: '课体', text: '重审：下贼上，事多由下而起，宜谨慎、先难后易。' });
  const last = r.sanchuan[2];
  for (const s of r.sanchuan) {
    if (s.kong) plan.push({ key: `kong:${s.pos}`, risk: `${s.pos}${s.branch}空亡`, severity: s.pos === '末传' ? '高' : '中', why: '空亡主虚而不实、言而无信', actions: ['对方承诺务必落实到书面', '等出空之日再推进关键环节', '准备备选方案'] });
    if (s.liuqin === '官鬼' && !GOOD_JIANG.has(s.jiang)) plan.push({ key: `gui:${s.pos}`, risk: `${s.pos}官鬼乘${s.jiang}`, severity: '中', why: '官鬼主压力、是非或身体不适', actions: ['凡事按规矩办，留存凭证，防口舌是非', '注意休息与身体信号', '遇争执寻求第三方调解'] });
    if (s.liuqin === '兄弟') plan.push({ key: `xiong:${s.pos}`, risk: `${s.pos}兄弟爻`, severity: '低', why: '兄弟主竞争、破耗', actions: ['控制开销，不借贷、不担保', '与竞争者保持距离，先保自身利益'] });
  }
  if (r.method === '伏吟' || r.method === '返吟') plan.push({ key: 'keti', risk: `${r.method}课`, severity: '中', why: r.methodNote, actions: r.method === '伏吟' ? ['不急于求成，先把基础工作做扎实', '等事情自然推进，避免强行变动'] : ['做好反复的心理准备，每一步都确认后再进行', '给关键决定设截止时间，防止来回拉扯'] });
  if (!plan.length) plan.push({ key: 'keep', risk: '整体可行，防止疏忽', severity: '低', why: `结果落在末传${last.branch}（${last.liuqin}·${last.jiang}）`, actions: ['按计划推进', '关键环节多核对一遍'] });
  return done(d, good, bad, plan, [`本课旬空：${r.kongwang.join('')}`]);
}
