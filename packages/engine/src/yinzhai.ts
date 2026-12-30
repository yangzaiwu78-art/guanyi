// 阴宅（墓地）风水：坐山立向、双山五行、以水口定局、十二长生水法、八路黄泉、
// 年家三煞与岁破、玄空飞星（山星主丁、向星主财）、形峦（龙穴砂水向）核对。
// 主要依据：三合派（《地理五诀》以「四大水口」定局，龙、穴、砂、水、向五诀）。各派说法不一，仅供参考。
import { BRANCHES, mod } from './constants';
import { MOUNTAINS, flyingStars, mountainOf, periodOf, annualStar, STAR_NAMES } from './fengshui';

/** 双山五行：两山一组，配三合局 */
const SHUANGSHAN: [string, string][] = [['壬', '子'], ['癸', '丑'], ['艮', '寅'], ['甲', '卯'], ['乙', '辰'], ['巽', '巳'], ['丙', '午'], ['丁', '未'], ['坤', '申'], ['庚', '酉'], ['辛', '戌'], ['乾', '亥']];
/** 双山所属三合五行 */
const SHUANG_ELEMENT: Record<string, '水' | '火' | '金' | '木'> = {
  坤: '水', 申: '水', 壬: '水', 子: '水', 乙: '水', 辰: '水',
  艮: '火', 寅: '火', 丙: '火', 午: '火', 辛: '火', 戌: '火',
  巽: '金', 巳: '金', 庚: '金', 酉: '金', 癸: '金', 丑: '金',
  乾: '木', 亥: '木', 甲: '木', 卯: '木', 丁: '木', 未: '木',
};
/** 四大水口：水出墓库定局 */
const KU_JU: Record<string, { ju: '水' | '火' | '金' | '木'; label: string }> = {
  乙: { ju: '水', label: '乙辰' }, 辰: { ju: '水', label: '乙辰' },
  辛: { ju: '火', label: '辛戌' }, 戌: { ju: '火', label: '辛戌' },
  癸: { ju: '金', label: '癸丑' }, 丑: { ju: '金', label: '癸丑' },
  丁: { ju: '木', label: '丁未' }, 未: { ju: '木', label: '丁未' },
};
/** 各局长生所在地支 */
const CHANGSHENG: Record<string, string> = { 水: '申', 火: '寅', 金: '巳', 木: '亥' };
export const STAGES12 = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'] as const;
const STAGE_NOTE: Record<string, { tone: '吉' | '凶' | '平'; come: string; go: string }> = {
  长生: { tone: '吉', come: '生方来水，主人丁兴旺、福泽绵长', go: '水破长生，主伤丁、少亡' },
  沐浴: { tone: '平', come: '沐浴水来，主风流，宜收不宜冲', go: '' },
  冠带: { tone: '吉', come: '冠带水来，主少年得志、科名', go: '水冲冠带，主女淫男荡、不利功名' },
  临官: { tone: '吉', come: '临官水来，主出贵、仕途顺利', go: '水破临官，主损才俊' },
  帝旺: { tone: '吉', come: '帝旺水来，主大富，最为吉利', go: '水破帝旺，主败财伤丁' },
  衰: { tone: '平', come: '衰方来水，力量平平', go: '水出衰方，可用' },
  病: { tone: '凶', come: '病方来水，主多病', go: '水出病方，吉' },
  死: { tone: '凶', come: '死方来水，主不吉', go: '水出死方，吉' },
  墓: { tone: '平', come: '墓方来水，主滞', go: '水出墓库，正局，大吉' },
  绝: { tone: '凶', come: '绝方来水，主孤寡', go: '水出绝方，吉' },
  胎: { tone: '平', come: '胎方来水，主不稳', go: '水出胎方，可用' },
  养: { tone: '平', come: '养方来水，主平和', go: '' },
};
/** 八路黄泉：向上与某方来去水的关系（庚丁坤上是黄泉，乙丙须防巽水先，甲癸向中忧见艮，辛壬水路怕当乾） */
const HUANGQUAN: Record<string, string> = { 庚: '坤', 丁: '坤', 乙: '巽', 丙: '巽', 甲: '艮', 癸: '艮', 辛: '乾', 壬: '乾' };
/** 年家三煞（以年支三合论）：申子辰年煞南，寅午戌年煞北，巳酉丑年煞东，亥卯未年煞西 */
const SANSHA: Record<string, { dir: string; mountains: string[] }> = {
  水: { dir: '南方', mountains: ['巳', '丙', '午', '丁', '未'] }, 火: { dir: '北方', mountains: ['亥', '壬', '子', '癸', '丑'] },
  金: { dir: '东方', mountains: ['寅', '甲', '卯', '乙', '辰'] }, 木: { dir: '西方', mountains: ['申', '庚', '酉', '辛', '戌'] },
};
const BRANCH_SANHE: Record<string, '水' | '火' | '金' | '木'> = { 申: '水', 子: '水', 辰: '水', 寅: '火', 午: '火', 戌: '火', 巳: '金', 酉: '金', 丑: '金', 亥: '木', 卯: '木', 未: '木' };

/** 水出四维（乾坤艮巽）：是各局的绝位，《地理五诀》以此立墓向、养向 */
const JUE_JU: Record<string, '水' | '火' | '金' | '木'> = { 巽: '水', 乾: '火', 艮: '金', 坤: '木' };
/** 由水口定局：四库、四维有正局，其余按双山五行参考 */
export const juOfExit = (m: string) => KU_JU[m]?.ju || JUE_JU[m] || SHUANG_ELEMENT[m];

/**
 * 《地理五诀》立向：水出四库（乙辰、辛戌、癸丑、丁未）可立正生、正旺、自生、自旺四向；
 * 水出四维（乾坤艮巽）可立正墓、正养两向。其余不在此列。
 */
export function xiangOf(facingM: string, exitM: string): { name: string; good: boolean; text: string } {
  const ju = juOfExit(exitM);
  const st = stageRing(ju)[facingM];
  const table: Record<string, [string, string]> | undefined = KU_JU[exitM] ? {
    长生: ['正生向', '右水倒左，水出墓库，合「旺去迎生」，主人丁旺、福寿长'],
    帝旺: ['正旺向', '左水倒右，水出墓库，合「生来会旺」，主财丁两旺'],
    绝: ['自生向', '右水倒左，借库消水，绝处逢生，可用'],
    死: ['自旺向', '左水倒右，借库消水，向上自成旺位，可用'],
  } : JUE_JU[exitM] ? {
    墓: ['正墓向', '左水倒右，水归绝位而出，合「两水夹出」，主发富贵'],
    养: ['正养向', '右水倒左，水归绝位而出，合「贵人禄马上御街」，主丁财功名'],
  } : undefined;
  const hit = table?.[st];
  if (hit) return { name: hit[0], good: true, text: hit[1] };
  return { name: `向在${st}位`, good: false, text: table ? `水出${exitM}时，此向（${st}位）不在《地理五诀》所列的吉向之内，宜请专业人士复核或调向` : `水口在${exitM}，不在四库、四维，没有对应的正局，只能按双山五行作${ju}局参考` };
}

/**
 * 黄泉（《地理五诀》）：甲庚丙壬向，该方来水为救贫、去水为杀人；乙辛丁癸向，该方去水为救贫、来水为杀人。
 * 返回 undefined 表示与黄泉无关。
 */
export function huangquanOf(facingM: string, waterM: string, dir: 'come' | 'go') {
  if (HUANGQUAN[facingM] !== waterM) return undefined;
  const good = '甲庚丙壬'.includes(facingM) ? dir === 'come' : dir === 'go';
  return { good, name: good ? '救贫黄泉' : '杀人黄泉', text: `${facingM}向，水${dir === 'come' ? '从' : '往'}${waterM}方${dir === 'come' ? '来' : '去'}，为${good ? '救贫黄泉，主吉' : '杀人黄泉，大凶'}` };
}

const HQ_BASIS = '《地理五诀》：甲庚丙壬向，乾坤艮巽临官水来为救贫、流去为杀人；乙辛丁癸向，水出绝位为救贫、流来为杀人';
/** 黄泉一句话：此向在哪一方，喜来还是喜去 */
export function huangquanNote(facingM: string) {
  const h = HUANGQUAN[facingM];
  return h ? ('甲庚丙壬'.includes(facingM) ? `${h}方宜来水，忌去水` : `${h}方宜去水，忌来水`) : '';
}

/** 局的十二长生排在二十四山上（双山同宫，阳局顺行） */
export function stageRing(ju: '水' | '火' | '金' | '木') {
  const start = BRANCHES.indexOf(CHANGSHENG[ju] as any);
  const ring: Record<string, (typeof STAGES12)[number]> = {};
  for (let i = 0; i < 12; i++) {
    const br = BRANCHES[(start + i) % 12];
    const pair = SHUANGSHAN.find(([, b]) => b === br)!;
    ring[pair[0]] = STAGES12[i];
    ring[pair[1]] = STAGES12[i];
  }
  return ring;
}

/** 四大水口（三合四局）：水出墓库定局 */
export const SIDA_SHUIKOU: { ju: '水' | '火' | '金' | '木'; exit: string; mountains: [string, string]; changsheng: string }[] = [
  { ju: '水', exit: '乙辰', mountains: ['乙', '辰'], changsheng: '坤申' },
  { ju: '火', exit: '辛戌', mountains: ['辛', '戌'], changsheng: '艮寅' },
  { ju: '金', exit: '癸丑', mountains: ['癸', '丑'], changsheng: '巽巳' },
  { ju: '木', exit: '丁未', mountains: ['丁', '未'], changsheng: '乾亥' },
];
const MOUNTAIN_PALACE: Record<string, string> = { 壬: '坎', 子: '坎', 癸: '坎', 丑: '艮', 艮: '艮', 寅: '艮', 甲: '震', 卯: '震', 乙: '震', 辰: '巽', 巽: '巽', 巳: '巽', 丙: '离', 午: '离', 丁: '离', 未: '坤', 坤: '坤', 申: '坤', 庚: '兑', 酉: '兑', 辛: '兑', 戌: '乾', 乾: '乾', 亥: '乾' };
const PALACE_DIR_ZH: Record<string, string> = { 坎: '北', 艮: '东北', 震: '东', 巽: '东南', 离: '南', 坤: '西南', 兑: '西', 乾: '西北' };

/**
 * 坐向的山水方位（不需要照片）：坐山、向首、青龙、白虎各在哪一山；
 * 按三合四大水口，列出此向在四局中各落十二长生哪一位、宜出哪个水口、宜从哪几山来水。
 */
export function shanshui(facingDeg: number) {
  const facing = mountainOf(facingDeg), sitting = mountainOf(facingDeg + 180);
  const at = (d: number) => { const m = mountainOf(d); return { name: m.name, palace: m.palace, direction: PALACE_DIR_ZH[m.palace], deg: m.center }; };
  const positions = [
    { key: 'xiang', label: '向首 · 明堂', ...at(facingDeg), note: '前方宜开阔平正，有案山、朝山相应，明堂能聚水' },
    { key: 'zuo', label: '坐山 · 来龙', ...at(facingDeg + 180), note: '后方宜有来龙、靠山，忌空旷、凹陷或有水冲背' },
    { key: 'qinglong', label: '青龙（左）', ...at(facingDeg - 90), note: '面朝向首时的左手边，宜有护砂环抱，略高于右边' },
    { key: 'baihu', label: '白虎（右）', ...at(facingDeg + 90), note: '面朝向首时的右手边，宜低顺驯伏，忌昂头高压' },
  ];
  const pair = SHUANGSHAN.find((p) => p.includes(facing.name))!;
  const SI_JUE: typeof SIDA_SHUIKOU = [['水', '巽'], ['火', '乾'], ['金', '艮'], ['木', '坤']].map(([ju, m]) => ({ ju: ju as '水', exit: m, mountains: [m, m], changsheng: SIDA_SHUIKOU.find((q) => q.ju === ju)!.changsheng }));
  // 四库水口全部列出；四维水口只在此向合用时列出
  const options = [...SIDA_SHUIKOU, ...SI_JUE.filter((s) => xiangOf(facing.name, s.exit).good)].map((s) => {
    const ring = stageRing(s.ju);
    const stage = ring[facing.name];
    const xiang = xiangOf(facing.name, s.mountains[0]);
    const good = xiang.good;
    const comeFrom = Object.keys(ring).filter((m) => ['长生', '冠带', '临官', '帝旺'].includes(ring[m]));
    return { ...s, stage, good, xiangName: xiang.name, comeFrom, exitDirection: PALACE_DIR_ZH[MOUNTAIN_PALACE[s.mountains[1]]] };
  });
  return {
    facing, sitting, positions, facingElement: SHUANG_ELEMENT[facing.name], shuangshan: pair.join(''), options,
    suggested: options.filter((o) => o.good).map((o) => o.exit),
    basis: '《地理五诀》：水出乙辛丁癸四库，可立正生、正旺、自生、自旺向；水出乾坤艮巽四维，可立正墓、正养向。来水宜自生、旺、官、带方，去水宜出衰、病、死、墓、绝方',
  };
}

/** 八煞（坎龙坤兔震山猴，巽鸡乾马兑蛇头，艮虎离猪为煞曜）：坐宫 → 忌来龙来水之支 */
const BASHA: Record<string, string> = { 坎: '辰', 坤: '卯', 震: '申', 巽: '酉', 乾: '午', 兑: '巳', 艮: '寅', 离: '亥' };
const COME_GOOD = ['长生', '冠带', '临官', '帝旺'];
const GO_GOOD = ['衰', '病', '死', '墓', '绝'];
const relSide = (rel: number) => (rel < 10 || rel > 350 ? 'front' : rel > 160 && rel < 200 ? 'back' : rel < 180 ? 'right' : 'left');
const SIDE_ZH: Record<string, string> = { front: '前方', back: '后方', right: '右边（白虎）', left: '左边（青龙）' };

/**
 * 逐山水法：以实测水口（无则取此向最合的水口）定局，列出二十四山各在十二长生哪一位、
 * 作来水与去水的吉凶，并判断左水倒右或右水倒左、杨公向名、八煞黄泉、收水出煞。
 */
export function shuifa(facingDeg: number, exitM?: string, fromM?: string) {
  const ss = shanshui(facingDeg);
  const facing = ss.facing, sitting = ss.sitting;
  const best = ss.options.find((o) => o.good) || ss.options[0];
  const ex = exitM || best.mountains[0];
  const ju = juOfExit(ex);
  const basedOn = exitM ? `实测水口 ${exitM}` : `未测水口，按此向最合的 ${best.exit} 水口（${best.ju}局）推算`;
  const ring = stageRing(ju);
  const hq = HUANGQUAN[facing.name];
  const basha = BASHA[sitting.palace];
  const mDeg = (m: string) => MOUNTAINS.indexOf(m) * 15;
  const rows = MOUNTAINS.map((m) => {
    const st = ring[m];
    const rel = mod(mDeg(m) - facingDeg, 360);
    const flags: string[] = [];
    if (m === facing.name) flags.push('向');
    if (m === sitting.name) flags.push('坐');
    if (exitM && m === exitM) flags.push('水口');
    if (fromM && m === fromM) flags.push('来水');
    if (m === hq) flags.push('黄泉');
    if (m === basha) flags.push('八煞');
    const come = COME_GOOD.includes(st) ? '吉' : ['病', '死', '绝'].includes(st) ? '凶' : '平';
    const go = GO_GOOD.includes(st) ? '吉' : COME_GOOD.includes(st) ? '凶' : '平';
    return { mountain: m, deg: mDeg(m), stage: st, side: SIDE_ZH[relSide(rel)], come: come as '吉' | '凶' | '平', go: go as '吉' | '凶' | '平', comeText: STAGE_NOTE[st].come, goText: STAGE_NOTE[st].go || (go === '凶' ? '水破此方不宜' : '可用'), flags };
  });
  const checks: { tone: '吉' | '凶' | '平'; label: string; text: string }[] = [];
  // 左右水
  let flow: { name: string; tone: '吉' | '凶' | '平'; text: string } | undefined;
  const exitDeg = mDeg(ex);
  const exitSide = relSide(mod(exitDeg - facingDeg, 360));
  if (exitSide === 'front') flow = { name: '水口正对向首', tone: '凶', text: '去水在正前方直出，一览无余，主财难聚，宜有案山或树木遮挡' };
  else if (exitSide === 'back') flow = { name: '去水在坐后', tone: '凶', text: '水从穴后流出，主退败，宜复核水口方位' };
  else flow = exitSide === 'right' ? { name: '左水倒右', tone: '平', text: '水自左边（青龙）流过明堂，从右边（白虎）流出' } : { name: '右水倒左', tone: '平', text: '水自右边（白虎）流过明堂，从左边（青龙）流出' };
  if (fromM) {
    const fs = relSide(mod(mDeg(fromM) - facingDeg, 360));
    if (fs === exitSide && fs !== 'front') checks.push({ tone: '凶', label: '水不过堂', text: `来水（${fromM}）与水口同在${SIDE_ZH[fs]}，水不经明堂，难以收用` });
    else if (fs === 'back') checks.push({ tone: '凶', label: '水从后来', text: `来水自坐后（${fromM}）而来，主冲背，宜有靠山阻隔` });
    else if (fs === 'front') checks.push({ tone: '吉', label: '朝水', text: `来水自向前（${fromM}）朝来，主进财` });
    else checks.push({ tone: '吉', label: '水过明堂', text: `来水自${SIDE_ZH[fs]}来，经明堂从${SIDE_ZH[exitSide]}出，来去分明` });
  }
  // 向名（《地理五诀》）
  const xq = xiangOf(facing.name, ex);
  const xiang = { name: xq.name, tone: (xq.good ? '吉' : ['病', '沐浴', '胎'].includes(ring[facing.name]) ? '凶' : '平') as '吉' | '凶' | '平', text: xq.text };
  // 黄泉八煞
  if (hq) {
    const hits = [fromM ? huangquanOf(facing.name, fromM, 'come') : undefined, exitM ? huangquanOf(facing.name, exitM, 'go') : undefined].filter(Boolean) as { good: boolean; name: string; text: string }[];
    for (const h of hits) checks.push({ tone: h.good ? '吉' : '凶', label: h.name, text: h.text });
    if (!hits.length) checks.push({ tone: '平', label: '黄泉', text: huangquanNote(facing.name) });
  }
  if (fromM === basha) checks.push({ tone: '凶', label: '八煞', text: `坐${sitting.palace}宫，${basha}方为八煞，来水犯之主凶` });
  else checks.push({ tone: '平', label: '八煞', text: `坐${sitting.palace}宫，八煞在${basha}，此方忌来龙、来水、开路` });
  // 收水出煞
  const exitSt = ring[ex];
  const chu = GO_GOOD.includes(exitSt);
  const shou = fromM ? COME_GOOD.includes(ring[fromM]) : undefined;
  const conclusion = `${chu ? '出煞合法' : '出煞不合'}（去水在${exitSt}）${shou === undefined ? '，来水未测' : shou ? `，收水合法（来水在${ring[fromM!]}）` : `，收水不合（来水在${ring[fromM!]}）`}`;
  return { ju, basedOn, ring, rows, flow, xiang, checks, conclusion, conclusionTone: (chu && shou !== false ? '吉' : !chu && shou === false ? '凶' : '平') as '吉' | '凶' | '平', huangquan: hq, basha };
}

/** 形峦核对项（五诀：龙、穴、砂、水、向） */
export const YIN_FORMS: { key: string; group: '龙' | '穴' | '砂' | '水' | '向'; label: string; good: string; bad: string; ref: string }[] = [
  { key: 'longBack', group: '龙', label: '穴后有来龙（山脊起伏连绵）', good: '来龙有起伏顿跌，生气有源', bad: '后无来龙或龙脉断折，气无所承', ref: '来龙' },
  { key: 'shuqi', group: '龙', label: '入首处束气（收窄后再开）', good: '入首束气，结穴有力', bad: '入首臃肿无束气，结穴不真', ref: '束气' },
  { key: 'kaoshan', group: '穴', label: '背后有靠山', good: '背有靠山，主人丁安稳、有依靠', bad: '背后空旷或凹陷，主后继乏力', ref: '靠山' },
  { key: 'xuechang', group: '穴', label: '穴场平坦干燥、土质坚实', good: '穴场藏风聚气，土色光润', bad: '穴场潮湿积水或土质松散，忌葬', ref: '穴场' },
  { key: 'qinglong', group: '砂', label: '左侧（青龙）有护砂', good: '青龙环抱，主男丁与贵人', bad: '青龙低陷或缺，主男丁与长房不利', ref: '青龙砂' },
  { key: 'baihu', group: '砂', label: '右侧（白虎）有护砂、不高压', good: '白虎驯伏，主女眷与财', bad: '白虎昂头高压或缺，主是非、女眷不安', ref: '白虎砂' },
  { key: 'anshan', group: '砂', label: '前方有案山、朝山，不逼压', good: '前有案朝，主有贵人相应', bad: '前无案山，气散；或逼压过近，主压抑', ref: '案山' },
  { key: 'mingtang', group: '水', label: '明堂开阔平正', good: '明堂宽平，主财禄与心胸', bad: '明堂狭窄倾泻，主财来财去', ref: '明堂' },
  { key: 'shuiwan', group: '水', label: '水流环抱（玉带），不直冲不反弓', good: '水抱有情，主富', bad: '水直冲或反弓，主破财、离乡', ref: '水法' },
  { key: 'shuikou', group: '水', label: '水口紧密有关锁（去水不直见）', good: '水口关锁，财能聚', bad: '水口直去无关拦，财难留', ref: '水口' },
  { key: 'noSha', group: '向', label: '周边无尖角、断崖、道路直冲', good: '四周无形煞', bad: '有尖射、直冲等形煞，主伤损', ref: '形煞' },
];

/** 实景照片的拍摄位置：rel 为相对向首的角度（前 0、右 90、后 180、左 270），null 表示方位不固定 */
export const YIN_PHOTO_SLOTS: { key: string; label: string; tip: string; rel: number | null; forms: string[] }[] = [
  { key: 'front', label: '前方：明堂与案山', tip: '站在墓碑前，背对墓碑拍正前方', rel: 0, forms: ['anshan', 'mingtang', 'noSha'] },
  { key: 'back', label: '后方：来龙与靠山', tip: '拍墓后方的山势，尽量拍到山脊走向', rel: 180, forms: ['longBack', 'shuqi', 'kaoshan'] },
  { key: 'left', label: '左侧：青龙砂', tip: '面朝向首时的左手边', rel: 270, forms: ['qinglong'] },
  { key: 'right', label: '右侧：白虎砂', tip: '面朝向首时的右手边', rel: 90, forms: ['baihu'] },
  { key: 'waterFrom', label: '来水方', tip: '对准水流进来的方向，会自动记下来水方位', rel: null, forms: ['shuiwan'] },
  { key: 'waterExit', label: '水口（去水方）', tip: '对准水流出去、最后看不见的地方，会自动记下水口方位', rel: null, forms: ['shuikou'] },
  { key: 'xue', label: '穴场近景', tip: '拍墓地本身和地面土质，不必拍碑文', rel: null, forms: ['xuechang'] },
  { key: 'other', label: '周边形煞', tip: '电塔、道路直冲、尖角、断崖、大型建筑等', rel: null, forms: ['noSha'] },
];

export interface YinzhaiInput {
  facingDeg: number;
  /** 水口（去水方）度数，可选 */
  waterExitDeg?: number;
  /** 来水方度数，可选 */
  waterFromDeg?: number;
  /** 安葬或修坟年份 */
  year?: number;
  /** 形峦核对：key → true（具备）/ false（不具备） */
  forms?: Record<string, boolean>;
  /** 亡者出生年（看与安葬年、坐山相冲） */
  deceasedBirthYear?: number;
  /** 实景照片：拍摄位置与罗盘方位 */
  photos?: { slot: string; deg?: number }[];
  /** 照片识别出、并经用户确认的形煞 */
  photoSha?: { type: string; detail?: string; slot?: string; deg?: number }[];
}

export function yinzhai(inp: YinzhaiInput) {
  const facing = mountainOf(inp.facingDeg);
  const sitting = mountainOf(inp.facingDeg + 180);
  const year = inp.year || new Date().getFullYear();
  const yearBranch = BRANCHES[mod(year - 4, 12)];
  const findings: { tone: '吉' | '凶' | '平'; aspect: string; text: string; basis: string }[] = [];
  const steps: { step: string; result: string; basis: string }[] = [];
  steps.push({ step: '立向', result: `坐${sitting.name}向${facing.name}`, basis: `向首 ${Math.round(inp.facingDeg * 10) / 10}°，${facing.yuan}龙，${facing.yang ? '阳' : '阴'}向` });
  if (facing.kongwangWarning) findings.push({ tone: '凶', aspect: '分金', text: `向首${facing.kongwangWarning}。阴宅尤忌骑缝出卦，下葬前务必复测分金。`, basis: `偏离山中线 ${facing.offset}°` });
  const facingEl = SHUANG_ELEMENT[facing.name];
  steps.push({ step: '双山五行', result: `向属${facingEl}（${SHUANGSHAN.find((p) => p.includes(facing.name))!.join('')}）`, basis: '坤壬乙、申子辰属水；艮丙辛、寅午戌属火；巽庚癸、巳酉丑属金；乾甲丁、亥卯未属木' });

  // 以水口定局
  let ju: '水' | '火' | '金' | '木' | undefined, exit: ReturnType<typeof mountainOf> | undefined;
  let ring: Record<string, string> | undefined;
  if (inp.waterExitDeg !== undefined && Number.isFinite(inp.waterExitDeg)) {
    exit = mountainOf(inp.waterExitDeg);
    const k = KU_JU[exit.name];
    if (k) {
      ju = k.ju;
      steps.push({ step: '水口定局', result: `水出${k.label}，为${ju}局`, basis: '四大水口：水出乙辰为水局，辛戌为火局，癸丑为金局，丁未为木局' });
      findings.push({ tone: '吉', aspect: '水口', text: `去水出${k.label}墓库，四大局之正水口，收水合法。`, basis: '《地理五诀》以四大水口定局' });
    } else {
      ju = juOfExit(exit.name);
      const jue = !!JUE_JU[exit.name];
      steps.push({ step: '水口定局', result: jue ? `水出${exit.name}，为${ju}局绝位` : `水出${exit.name}（不在四库、四维），暂按双山五行作${ju}局参考`, basis: jue ? '《地理五诀》：水出乾坤艮巽四绝位，可立墓向、养向' : '水口不在四库、四维，三合派视为不正之水口' });
      if (jue) findings.push({ tone: '吉', aspect: '水口', text: `去水出${exit.name}，为${ju}局绝位，立墓向、养向时合用。`, basis: '《地理五诀》' });
      else findings.push({ tone: '平', aspect: '水口', text: `去水出${exit.name}，不在四库、四维，宜细察水口是否另有关锁，或调整立向。`, basis: '四大水口定局' });
    }
    ring = stageRing(ju);
    const fs = ring[facing.name];
    const xq = xiangOf(facing.name, exit.name);
    steps.push({ step: '向上论长生', result: `以${ju}局论，向在${fs}位`, basis: `${ju}局长生在${CHANGSHENG[ju]}，双山同宫顺排十二长生` });
    findings.push({ tone: xq.good ? '吉' : ['病', '沐浴', '胎'].includes(fs) ? '凶' : '平', aspect: '向与局', text: xq.good ? `${xq.name}：${xq.text}。` : `${xq.text}。`, basis: '《地理五诀》：四库水口立正生、正旺、自生、自旺向；四维水口立正墓、正养向' });
    const es = ring[exit.name];
    const goNote = STAGE_NOTE[es]?.go;
    if (goNote) findings.push({ tone: ['墓', '绝', '病', '死', '衰', '胎'].includes(es) ? '吉' : '凶', aspect: '去水', text: `去水在${es}方：${goNote}。`, basis: '水宜去衰、病、死、墓、绝方，忌冲破生、旺、官、带' });
  }
  if (inp.waterFromDeg !== undefined && Number.isFinite(inp.waterFromDeg)) {
    const from = mountainOf(inp.waterFromDeg);
    if (ring) {
      const st = ring[from.name];
      const n = STAGE_NOTE[st];
      findings.push({ tone: n.tone, aspect: '来水', text: `来水自${from.name}方（${st}）：${n.come}。`, basis: '水宜从生、旺、官、带方来' });
    } else findings.push({ tone: '平', aspect: '来水', text: `来水自${from.name}方。补充水口方位后可按十二长生判断来水吉凶。`, basis: '十二长生水法需先定局' });
    const hc = huangquanOf(facing.name, from.name, 'come');
    if (hc) findings.push({ tone: hc.good ? '吉' : '凶', aspect: '黄泉', text: `${hc.text}。`, basis: HQ_BASIS });
  }
  const hg = exit ? huangquanOf(facing.name, exit.name, 'go') : undefined;
  if (hg) findings.push({ tone: hg.good ? '吉' : '凶', aspect: '黄泉', text: `${hg.text}。`, basis: HQ_BASIS });
  if (HUANGQUAN[facing.name]) findings.push({ tone: '平', aspect: '黄泉', text: `${facing.name}向，${huangquanNote(facing.name)}。`, basis: HQ_BASIS });

  // 玄空飞星：阴宅看山星主丁、向星主财
  const period = periodOf(year);
  const fs = flyingStars(inp.facingDeg + 180, period, year);
  steps.push({ step: '玄空飞星', result: `${fs.periodName}，${fs.pattern}`, basis: '阴宅以下葬之年定元运；山星管人丁，向星管财禄' });
  if (/旺山旺向|双星到向/.test(fs.pattern)) findings.push({ tone: '吉', aspect: '飞星', text: `${fs.pattern}，丁财两旺之局。`, basis: fs.note });
  else if (/上山下水/.test(fs.pattern)) findings.push({ tone: '凶', aspect: '飞星', text: '上山下水：旺山星落向方、旺向星落坐方，宜「山上龙神不下水」，坐后见水、向前见山者尤忌。', basis: fs.note });

  // 年家三煞、岁破、五黄
  const ss = SANSHA[BRANCH_SANHE[yearBranch]];
  const poBranch = BRANCHES[(BRANCHES.indexOf(yearBranch as any) + 6) % 12];
  if (ss.mountains.includes(sitting.name)) findings.push({ tone: '凶', aspect: '三煞', text: `${year}年三煞在${ss.dir}，坐${sitting.name}山正犯三煞，忌当年下葬、动土修坟。`, basis: '年家三煞：申子辰年煞南，寅午戌年煞北，巳酉丑年煞东，亥卯未年煞西' });
  if (sitting.name === poBranch) findings.push({ tone: '凶', aspect: '岁破', text: `${year}年岁破在${poBranch}，坐山犯岁破，忌当年安葬。`, basis: '太岁对冲之方为岁破' });
  const y5 = fs.chart.find((c) => c.annual === 5);
  if (y5 && y5.palace === sitting.palace) findings.push({ tone: '凶', aspect: '五黄', text: `${year}年五黄到坐山（${y5.direction}），动土修造宜避开。`, basis: '流年五黄所到之方忌动土' });
  steps.push({ step: '年家吉凶', result: `${year}年（${yearBranch}年）三煞在${ss.dir}，岁破在${poBranch}，${STAR_NAMES[annualStar(year)]}入中`, basis: '修坟、安葬看坐山' });
  if (inp.deceasedBirthYear) {
    const db = BRANCHES[mod(inp.deceasedBirthYear - 4, 12)];
    const chong = BRANCHES[(BRANCHES.indexOf(db as any) + 6) % 12];
    if (chong === yearBranch) findings.push({ tone: '凶', aspect: '亡命', text: `亡者属${db}，${year}年（${yearBranch}）冲亡命，当年安葬宜另择年或以日课化解。`, basis: '亡命与年支相冲' });
    if (chong === sitting.name) findings.push({ tone: '凶', aspect: '坐山冲命', text: `坐${sitting.name}山冲亡者${db}命，宜调整坐向或请专业人士复核。`, basis: '坐山与亡命地支相冲' });
  }

  // 形峦
  for (const f of YIN_FORMS) {
    const v = inp.forms?.[f.key];
    if (v === undefined) continue;
    findings.push({ tone: v ? '吉' : '凶', aspect: `${f.group}·${f.ref}`, text: v ? f.good : f.bad, basis: f.label });
  }
  // 实景照片：拍摄方位与坐向是否吻合；照片中确认的形煞落在哪一方
  const photos = (inp.photos || []).filter((p) => YIN_PHOTO_SLOTS.some((x) => x.key === p.slot));
  for (const p of photos) {
    const sl = YIN_PHOTO_SLOTS.find((x) => x.key === p.slot)!;
    if (sl.rel === null || p.deg === undefined || !Number.isFinite(p.deg)) continue;
    const off = Math.abs(((p.deg - (inp.facingDeg + sl.rel)) % 360 + 540) % 360 - 180);
    if (off > 45) findings.push({ tone: '平', aspect: '照片方位', text: `「${sl.label}」照片是朝${mountainOf(p.deg).name}方（${Math.round(p.deg)}°）拍的，与按坐向推算的方位相差约 ${Math.round(off)}°。请确认坐向是否测准，或该照片是否拍错方向。`, basis: '照片方位与坐向核对' });
  }
  for (const sh of inp.photoSha || []) {
    const where = sh.deg !== undefined && Number.isFinite(sh.deg) ? `${mountainOf(sh.deg).name}方（${Math.round(sh.deg)}°）` : YIN_PHOTO_SLOTS.find((x) => x.key === sh.slot)?.label.split('：')[0] || '周边';
    const inSha = sh.deg !== undefined && (SANSHA[BRANCH_SANHE[yearBranch]].mountains.includes(mountainOf(sh.deg).name));
    findings.push({ tone: '凶', aspect: `形煞·${sh.type}`.slice(0, 20), text: `${where}见${sh.type}${sh.detail ? `：${sh.detail}` : ''}。${inSha ? `该方位正值${year}年三煞方，当年尤忌在此方动土。` : ''}`, basis: '实景照片识别，已由你确认（建议现场复核）' });
  }
  if (photos.length) steps.push({ step: '实景照片', result: `${photos.length} 张：${[...new Set(photos.map((p) => YIN_PHOTO_SLOTS.find((x) => x.key === p.slot)!.label.split('：')[0]))].join('、')}`, basis: '照片带罗盘方位，用于核对形峦与水口' });
  const formsChecked = YIN_FORMS.filter((f) => inp.forms?.[f.key] !== undefined).length;
  steps.push({ step: '形峦五诀', result: formsChecked ? `已核对 ${formsChecked} 项` : '未填写', basis: '龙要真、穴要的、砂要秀、水要抱、向要吉' });

  return { kind: 'yin' as const, facingDeg: inp.facingDeg, facing, sitting, year, ju, waterExit: exit ? exit.name : undefined,
    waterFrom: inp.waterFromDeg !== undefined && Number.isFinite(inp.waterFromDeg) ? mountainOf(inp.waterFromDeg).name : undefined, ring, flyingStars: fs, steps, findings, mountains: MOUNTAINS };
}
