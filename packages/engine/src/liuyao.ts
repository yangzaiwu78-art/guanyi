// 六爻纳甲：起卦、装卦（纳甲、六亲、世应、六神、旬空、月建日辰、动变、伏神）
import { BRANCHES, BRANCH_ELEMENT, STEMS, branchRelations, controlledBy, controls, elementRelation, ganzhiName, generatedBy, generates, mod, type Element } from './constants';
import { TRIGRAMS, hexagramByLines, type Hexagram } from './hexagrams';
import { dayGanzhiIndex, hourBranchOf, jdnFromYmd, monthInfoAt, monthStem, yearGanzhiIndexAt, ymdFromJdn } from './calendar';
import { utcToWall } from './time';

/** 纳甲：每卦内三爻、外三爻的地支（自下而上）与天干 */
const NAJIA: Record<string, { inner: number[]; outer: number[]; innerStem: number; outerStem: number }> = {
  乾: { inner: [0, 2, 4], outer: [6, 8, 10], innerStem: 0, outerStem: 8 },
  坤: { inner: [7, 5, 3], outer: [1, 11, 9], innerStem: 1, outerStem: 9 },
  震: { inner: [0, 2, 4], outer: [6, 8, 10], innerStem: 6, outerStem: 6 },
  巽: { inner: [1, 11, 9], outer: [7, 5, 3], innerStem: 7, outerStem: 7 },
  坎: { inner: [2, 4, 6], outer: [8, 10, 0], innerStem: 4, outerStem: 4 },
  离: { inner: [3, 1, 11], outer: [9, 7, 5], innerStem: 5, outerStem: 5 },
  艮: { inner: [4, 6, 8], outer: [10, 0, 2], innerStem: 2, outerStem: 2 },
  兑: { inner: [5, 3, 1], outer: [11, 9, 7], innerStem: 3, outerStem: 3 },
};
export const LIUQIN = ['兄弟', '子孙', '妻财', '官鬼', '父母'] as const;
export type Liuqin = (typeof LIUQIN)[number];
const LIUSHEN = ['青龙', '朱雀', '勾陈', '螣蛇', '白虎', '玄武'];
const LIUSHEN_START = [0, 0, 1, 1, 2, 3, 4, 4, 5, 5]; // 甲乙青龙、丙丁朱雀、戊勾陈、己螣蛇、庚辛白虎、壬癸玄武

export function liuqinOf(palaceEl: Element, lineEl: Element): Liuqin {
  const r = elementRelation(palaceEl, lineEl);
  return r === '同' ? '兄弟' : r === '生' ? '子孙' : r === '克' ? '妻财' : r === '被克' ? '官鬼' : '父母';
}

export interface YaoLine {
  position: number; // 1..6
  value: 6 | 7 | 8 | 9;
  yang: boolean; moving: boolean;
  stem: string; branch: string; ganzhi: string; element: Element;
  liuqin: Liuqin; liushen: string;
  shi: boolean; ying: boolean; kong: boolean;
  monthRelation: string; dayRelation: string; strength: '旺' | '相' | '休' | '囚' | '死';
  changed?: { branch: string; ganzhi: string; element: Element; liuqin: Liuqin; relation: string };
  fushen?: { branch: string; ganzhi: string; liuqin: Liuqin };
}
export interface LiuyaoResult {
  question: string; category: string; method: string;
  time: { solar: string; yearGz: string; monthGz: string; dayGz: string; hourGz: string };
  kongwang: string[];
  main: Hexagram & { palaceName: string; palaceElement: Element };
  changed?: Hexagram & { palaceName: string };
  hu: Hexagram;
  lines: YaoLine[];
  movingPositions: number[];
  yongshen: { liuqin: Liuqin | '世爻'; positions: number[]; note: string };
  /** 自动断卦要点（规则推断，供参考） */
  judgement: LiuyaoJudgement;
}
export interface JudgePoint { title: string; text: string; tone: 'good' | 'bad' | 'neutral' }
export interface LiuyaoJudgement { score: number; verdict: '吉' | '小吉' | '平' | '偏忧' | '凶'; summary: string; points: JudgePoint[]; yingqi: string; special: string[]; yingqiDates?: { label: string; date: string }[] }

function najiaOf(hex: Hexagram) {
  const lo = TRIGRAMS[hex.lower].name, up = TRIGRAMS[hex.upper].name;
  const res: { stem: number; branch: number }[] = [];
  for (let i = 0; i < 3; i++) res.push({ stem: NAJIA[lo].innerStem, branch: NAJIA[lo].inner[i] });
  for (let i = 0; i < 3; i++) res.push({ stem: NAJIA[up].outerStem, branch: NAJIA[up].outer[i] });
  return res;
}
const stemBranchIdx = (s: number, b: number) => { for (let k = 0; k < 60; k++) if (k % 10 === s && k % 12 === b) return k; return 0; };

const SEASON_STRENGTH = (monthEl: Element, e: Element): YaoLine['strength'] => {
  // 旺相休囚死：当令者旺，令生者相，生令者休，克令者囚，令克者死
  if (e === monthEl) return '旺';
  if (generates(monthEl) === e) return '相';
  if (generates(e) === monthEl) return '休';
  if (controls(e) === monthEl) return '囚';
  return '死';
};
const relText = (from: number, to: number) => {
  const r = branchRelations(from, to).filter((x) => x !== '同' && x !== '半合');
  const er = elementRelation(BRANCH_ELEMENT[from], BRANCH_ELEMENT[to]);
  const e = er === '生' ? '生' : er === '克' ? '克' : er === '同' ? '比和' : er === '被生' ? '泄' : '被克';
  return [e, ...r].join('、');
};

export const QUESTION_CATEGORIES: Record<string, { male: Liuqin | '世爻'; female: Liuqin | '世爻'; note: string }> = {
  事业: { male: '官鬼', female: '官鬼', note: '问工作、职位以官鬼为用神' },
  财运: { male: '妻财', female: '妻财', note: '问求财以妻财为用神' },
  感情: { male: '妻财', female: '官鬼', note: '男问妻/女友以妻财为用神，女问夫/男友以官鬼为用神' },
  健康: { male: '子孙', female: '子孙', note: '问病以子孙为福神（医药），官鬼为病；此处以子孙为用' },
  考试: { male: '父母', female: '父母', note: '问考试文书以父母为用神，官鬼为功名' },
  出行: { male: '世爻', female: '世爻', note: '问自身出行以世爻为用神' },
  失物: { male: '妻财', female: '妻财', note: '问失物以妻财为用神' },
  官非: { male: '官鬼', female: '官鬼', note: '问诉讼以官鬼为官府，世应论双方' },
  房屋: { male: '父母', female: '父母', note: '问房屋、车辆、文书以父母为用神' },
  子女: { male: '子孙', female: '子孙', note: '问子女以子孙为用神' },
  其他: { male: '世爻', female: '世爻', note: '泛问以世爻为自身' },
};

/** 铜钱摇卦：每爻三枚硬币，正面记 3、反面记 2，和为 6/7/8/9 */
export function castCoins(random: () => number = Math.random): (6 | 7 | 8 | 9)[] {
  return Array.from({ length: 6 }, () => [0, 0, 0].reduce((s) => s + (random() < 0.5 ? 3 : 2), 0) as 6 | 7 | 8 | 9);
}

export interface LiuyaoInput {
  values: (6 | 7 | 8 | 9)[]; // 自下而上
  /** 起卦时刻 UTC 毫秒 */
  timeMs: number;
  question?: string;
  category?: string;
  gender?: 'male' | 'female';
  method?: string;
  /** 起卦地时区偏移（分钟），默认东八区 480 */
  offsetMinutes?: number;
}

export function computeLiuyao(inp: LiuyaoInput): LiuyaoResult {
  if (inp.values.length !== 6) throw new Error('需要六个爻值');
  const lines0 = inp.values.map((v) => (v === 7 || v === 9 ? 1 : 0));
  const changedLines = inp.values.map((v, i) => (v === 6 ? 1 : v === 9 ? 0 : lines0[i]));
  const moving = inp.values.map((v, i) => (v === 6 || v === 9 ? i + 1 : 0)).filter(Boolean);
  const main = hexagramByLines(lines0);
  const changed = moving.length ? hexagramByLines(changedLines) : undefined;
  const hu = hexagramByLines([lines0[1], lines0[2], lines0[3], lines0[2], lines0[3], lines0[4]]);
  const palaceEl = TRIGRAMS[main.palace].element;

  // 时间干支（以北京时间）
  const wall = utcToWall(inp.timeMs, inp.offsetMinutes ?? 480);
  const yg = yearGanzhiIndexAt(inp.timeMs).index;
  const mi = monthInfoAt(inp.timeMs);
  const mgz = stemBranchIdx(monthStem(yg % 10, mi.monthIndex), mi.branch);
  let jdn = jdnFromYmd(wall.year, wall.month, wall.day);
  if (wall.hour >= 23) jdn += 1;
  const dgz = dayGanzhiIndex(jdn);
  const hb = hourBranchOf(wall.hour);
  const hgz = stemBranchIdx(mod((dgz % 10 % 5) * 2 + hb, 10), hb);
  const xun = dgz - (dgz % 10);
  const kong = [mod((xun % 12) + 10, 12), mod((xun % 12) + 11, 12)];
  const monthB = mi.branch, dayB = dgz % 12;
  const monthEl = BRANCH_ELEMENT[monthB];

  const nj = najiaOf(main);
  const njC = changed ? najiaOf(changed) : undefined;
  const lsStart = LIUSHEN_START[dgz % 10];
  const lines: YaoLine[] = nj.map((x, i) => {
    const el = BRANCH_ELEMENT[x.branch];
    const line: YaoLine = {
      position: i + 1, value: inp.values[i], yang: lines0[i] === 1, moving: inp.values[i] === 6 || inp.values[i] === 9,
      stem: STEMS[x.stem], branch: BRANCHES[x.branch], ganzhi: STEMS[x.stem] + BRANCHES[x.branch], element: el,
      liuqin: liuqinOf(palaceEl, el), liushen: LIUSHEN[(lsStart + i) % 6],
      shi: main.shi === i + 1, ying: main.ying === i + 1, kong: kong.includes(x.branch),
      monthRelation: relText(monthB, x.branch), dayRelation: relText(dayB, x.branch), strength: SEASON_STRENGTH(monthEl, el),
    };
    if (line.moving && njC) {
      const cb = njC[i].branch, cel = BRANCH_ELEMENT[cb];
      const r = elementRelation(cel, el);
      line.changed = {
        branch: BRANCHES[cb], ganzhi: STEMS[njC[i].stem] + BRANCHES[cb], element: cel, liuqin: liuqinOf(palaceEl, cel),
        relation: r === '生' ? '回头生' : r === '克' ? '回头克' : r === '同' ? ([1, 3].includes(mod(cb - x.branch, 12)) ? '化进神' : '化退神') : r === '被生' ? '化泄' : '化出被克',
      };
    }
    return line;
  });
  // 伏神：卦中缺失的六亲，取本宫纯卦同位之爻
  const present = new Set(lines.map((l) => l.liuqin));
  const missing = LIUQIN.filter((q) => !present.has(q));
  if (missing.length) {
    const pure = hexagramByLines([...TRIGRAMS[main.palace].bits, ...TRIGRAMS[main.palace].bits]);
    najiaOf(pure).forEach((x, i) => {
      const q = liuqinOf(palaceEl, BRANCH_ELEMENT[x.branch]);
      if (missing.includes(q)) lines[i].fushen = { branch: BRANCHES[x.branch], ganzhi: STEMS[x.stem] + BRANCHES[x.branch], liuqin: q };
    });
  }
  const cat = QUESTION_CATEGORIES[inp.category || '其他'] || QUESTION_CATEGORIES['其他'];
  const yq = inp.gender === 'female' ? cat.female : cat.male;
  const positions = yq === '世爻' ? [main.shi] : lines.filter((l) => l.liuqin === yq).map((l) => l.position);
  const fuPos = (yq as string) !== '世爻' && !positions.length ? lines.filter((l) => l.fushen?.liuqin === yq).map((l) => l.position) : [];
  const yongNote = yq === '世爻' ? cat.note : positions.length ? `${cat.note}；${yq}在第${positions.join('、')}爻` : fuPos.length ? `${cat.note}；${yq}不上卦，伏于第${fuPos.join('、')}爻之下` : cat.note;

  const judgement = judgeLiuyao(lines, yq, positions, fuPos, monthB, dayB, kong, main.shi, main.ying);
  // 应期落到具体日期：起卦日之后第一个对应地支日
  const dates: { label: string; date: string }[] = [];
  for (const m of judgement.yingqi.matchAll(/([子丑寅卯辰巳午未申酉戌亥])日/g)) {
    const b = BRANCHES.indexOf(m[1] as (typeof BRANCHES)[number]);
    const off = mod(b - dayB, 12) || 12;
    const d = ymdFromJdn(jdn + off);
    const date = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
    if (!dates.some((x) => x.date === date)) dates.push({ label: `${m[1]}日`, date });
  }
  judgement.yingqiDates = dates.sort((a, b) => a.date.localeCompare(b.date));
  return {
    judgement,
    question: inp.question || '', category: inp.category || '其他', method: inp.method || '铜钱摇卦',
    time: { solar: `${wall.year}-${wall.month}-${wall.day} ${wall.hour}:${String(wall.minute).padStart(2, '0')}`, yearGz: ganzhiName(yg), monthGz: ganzhiName(mgz), dayGz: ganzhiName(dgz), hourGz: ganzhiName(hgz) },
    kongwang: kong.map((b) => BRANCHES[b]),
    main: { ...main, palaceName: TRIGRAMS[main.palace].name + '宫', palaceElement: palaceEl },
    changed: changed ? { ...changed, palaceName: TRIGRAMS[changed.palace].name + '宫' } : undefined,
    hu, lines, movingPositions: moving,
    yongshen: { liuqin: yq, positions: positions.length ? positions : fuPos, note: yongNote },
  };
}


// ---------- 自动断卦 ----------
const BI = (name: string) => BRANCHES.indexOf(name as (typeof BRANCHES)[number]);
const CHONG_OF = (b: number) => (b + 6) % 12;
const LIUHE_OF = (b: number) => mod(1 - b, 12); // 子丑、寅亥、卯戌、辰酉、巳申、午未

const CHANGSHENG_OF: Record<string, number> = { 木: 11, 火: 2, 土: 8, 金: 5, 水: 8 }; // 水土同宫长生在申
const STAGES = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'];
/** 五行在某地支的十二长生（阳顺排，六爻以五行论） */
const STAGE_AT = (e: Element, b: number) => STAGES[mod(b - CHANGSHENG_OF[e], 12)];

function judgeLiuyao(lines: YaoLine[], yq: Liuqin | '世爻', positions: number[], fuPos: number[], monthB: number, dayB: number, kong: number[], shi: number, ying: number): LiuyaoJudgement {
  const points: JudgePoint[] = [];
  const special: string[] = [];
  let score = 50;
  const moving = lines.filter((l) => l.moving);

  // 卦象整体：六冲 / 六合（以初四、二五、三六爻地支论）
  const pairs = [[0, 3], [1, 4], [2, 5]].map(([a, b]) => branchRelations(BI(lines[a].branch), BI(lines[b].branch)));
  if (pairs.every((r) => r.includes('冲'))) { special.push('六冲卦'); score -= 4; points.push({ title: '六冲卦', text: '卦逢六冲，主事情易散、变化快，近事速而远事难成；若问解脱、了结之事反吉。', tone: 'bad' }); }
  if (pairs.every((r) => r.includes('六合'))) { special.push('六合卦'); score += 5; points.push({ title: '六合卦', text: '卦逢六合，主事情和合、易成，但进展可能较慢；问解散、了结则不利。', tone: 'good' }); }
  points.push({ title: '动静', text: moving.length === 0 ? '静卦：事态平稳，吉凶以用神旺衰与日月生克为主，应期多在逢冲之时。' : moving.length === 6 ? '六爻皆动：变化剧烈，以变卦为主要参考。' : moving.length >= 3 ? `${moving.length} 爻发动：头绪较多，变数大，宜抓主要矛盾。` : `第${moving.map((l) => l.position).join('、')}爻发动：事情的变化点在此。`, tone: 'neutral' });
  for (const l of moving) {
    const cb = BI(l.changed!.branch), ob = BI(l.branch);
    if (cb === ob) special.push(`第${l.position}爻伏吟`);
    else if (CHONG_OF(ob) === cb) special.push(`第${l.position}爻反吟`);
  }
  if (special.some((x) => x.includes('伏吟'))) points.push({ title: '伏吟', text: '动而化出同一地支为伏吟，主事情反复、停滞、心中忧闷，进退两难。', tone: 'bad' });
  if (special.some((x) => x.includes('反吟'))) points.push({ title: '反吟', text: '动而化出相冲之支为反吟，主反复变动、得而复失，宜防事情来回折腾。', tone: 'bad' });

  // 用神
  const yongPos = positions.length ? positions : fuPos;
  const isFu = !positions.length && fuPos.length > 0;
  const pick = (yq === '世爻' ? lines.find((l) => l.shi) : lines.filter((l) => yongPos.includes(l.position)).sort((a, b) => Number(b.moving) - Number(a.moving) || Number(b.shi) - Number(a.shi))[0]);
  let yb = -1, yel: Element | undefined, yLine: YaoLine | undefined;
  if (isFu && pick?.fushen) { yb = BI(pick.fushen.branch); yel = BRANCH_ELEMENT[yb]; }
  else if (pick) { yLine = pick; yb = BI(pick.branch); yel = pick.element; }
  if (yb < 0 || !yel) {
    points.push({ title: '用神', text: '用神不上卦也无伏神可取，所问之事缺少依托，宜另择时机再问。', tone: 'bad' });
    return finish(score - 15, points, special, '难以确定');
  }
  const yName = yq === '世爻' ? '世爻' : yq;
  const mEl = BRANCH_ELEMENT[monthB], dEl = BRANCH_ELEMENT[dayB];
  const season = SEASON_STRENGTH(mEl, yel);
  const monthPo = CHONG_OF(monthB) === yb;
  const dayRel = elementRelation(dEl, yel);
  const dayChong = CHONG_OF(dayB) === yb;
  const wang = season === '旺' || season === '相';
  const dayHelp = dayRel === '生' || dayRel === '同' || dayB === yb;
  const lineMoving = !!yLine?.moving;
  const isKong = kong.includes(yb);

  // 旺衰
  let st = `用神${yName}${BRANCHES[yb]}${yel}${isFu ? '（伏神）' : `在第${yLine!.position}爻`}，`;
  st += monthPo ? `被月建${BRANCHES[monthB]}所冲，为月破` : `于月建${BRANCHES[monthB]}${mEl}为${season}`;
  st += dayB === yb ? `，日辰临之（临日）` : dayChong ? (wang && !monthPo ? '，日辰相冲为暗动（旺而逢冲，反主事动）' : '，日辰相冲为日破') : dayRel === '生' ? `，得日辰${BRANCHES[dayB]}相生` : dayRel === '克' ? `，受日辰${BRANCHES[dayB]}相克` : dayRel === '同' ? '，得日辰比扶' : '';
  if (monthPo) score -= 18; else score += wang ? 14 : season === '休' ? 0 : -8;
  if (dayB === yb || dayHelp) score += 10; else if (dayRel === '克') score -= 10;
  if (dayChong) score += wang && !monthPo ? 4 : -10;
  const strong = !monthPo && (wang || dayHelp) && !(dayChong && !wang);
  points.push({ title: '用神旺衰', text: st + `。总体${strong ? '有力' : '偏弱'}。`, tone: strong ? 'good' : 'bad' });
  // 用神在日辰的十二长生：长生、帝旺有力；墓主阻滞，绝主无根
  const stage = STAGE_AT(yel, dayB);
  if (stage === '墓') { score -= strong ? 3 : 8; points.push({ title: '入墓', text: `用神${yel}入日墓（${BRANCHES[dayB]}），事多阻滞、迟缓，或当事人困顿不出；待冲开墓库（${BRANCHES[CHONG_OF(dayB)]}日）时方见动静。`, tone: 'bad' }); }
  else if (stage === '绝') { score -= strong ? 2 : 6; points.push({ title: '日辰绝地', text: `用神${yel}临日辰${BRANCHES[dayB]}为绝地，根气薄弱${lineMoving ? '，但发动为「绝处逢生」之机' : ''}。`, tone: lineMoving ? 'neutral' : 'bad' }); }
  else if (stage === '长生' || stage === '帝旺') { score += 4; points.push({ title: `日辰${stage}`, text: `用神${yel}于日辰${BRANCHES[dayB]}为${stage}，生机旺盛。`, tone: 'good' }); }
  if (isFu) {
    const fei = lines[yongPos[0] - 1];
    const r = elementRelation(fei.element, yel);
    points.push({ title: '伏神', text: `用神不上卦，伏于第${fei.position}爻${fei.ganzhi}之下。飞神${r === '生' ? '生伏，伏神得助，事尚可为' : r === '克' ? '克伏，伏神受制，事难出头' : r === '被克' ? '受伏神克，伏神能出' : '与伏神比和或相泄，需待时机'}。`, tone: r === '生' || r === '被克' ? 'good' : 'bad' });
    score += r === '生' ? 4 : r === '克' ? -8 : 0;
    score -= 6;
  }
  if (isKong) {
    const real = lineMoving || wang;
    score -= real ? 3 : 10;
    points.push({ title: '旬空', text: real ? `用神旬空，但${lineMoving ? '发动' : '旺相'}，为空而不空，出空或逢冲之日事可应。` : '用神旬空且衰，所求之事暂时落空，或心意未定。', tone: real ? 'neutral' : 'bad' });
  }
  // 用神自身动变
  if (yLine?.moving && yLine.changed) {
    const rel = yLine.changed.relation;
    const cb = BI(yLine.changed.branch);
    const cst = STAGE_AT(yel, cb);
    const good = rel === '回头生' || rel === '化进神' || cst === '长生' || cst === '帝旺';
    const bad = rel === '回头克' || rel === '化退神' || kong.includes(cb) || CHONG_OF(monthB) === cb || cst === '墓' || cst === '绝';
    if (cst === '墓' || cst === '绝' || cst === '长生' || cst === '帝旺') special.push(`用神化${cst}`);
    score += good ? 10 : bad ? -12 : 0;
    points.push({ title: '用神动变', text: `用神发动，化出${yLine.changed.ganzhi}，${rel}${kong.includes(cb) ? '，又化空' : ''}${CHONG_OF(monthB) === cb ? '，又化月破' : ''}${['墓', '绝', '长生', '帝旺'].includes(cst) ? `，化${cst}` : ''}。${good ? '事情向好发展。' : bad ? '事情中途有反复或减力。' : '变化平平。'}`, tone: good ? 'good' : bad ? 'bad' : 'neutral' });
  }
  // 原神、忌神、仇神
  const yuanEl = generatedBy(yel), jiEl = controlledBy(yel), chouEl = controlledBy(yuanEl);
  const mv = (e: Element) => moving.filter((l) => l.element === e && l.position !== yLine?.position);
  const yuan = mv(yuanEl), ji = mv(jiEl), chou = mv(chouEl);
  if (yuan.length && ji.length) { score += 6; points.push({ title: '原神忌神同动', text: `忌神${jiEl}与原神${yuanEl}同时发动，忌神生原神、原神生用神，连续相生（贪生忘克），反为吉兆。`, tone: 'good' }); }
  else if (yuan.length) { score += 12; points.push({ title: '原神发动', text: `原神${yuanEl}（第${yuan.map((l) => l.position).join('、')}爻）发动生用神，有贵人或外力相助。`, tone: 'good' }); }
  else if (ji.length) { score -= 15; points.push({ title: '忌神发动', text: `忌神${jiEl}（第${ji.map((l) => l.position).join('、')}爻）发动克用神，阻力较大${chou.length ? '，且仇神也动，助忌为患' : ''}，宜谨慎行事。`, tone: 'bad' }); }
  else points.push({ title: '原神忌神', text: `原神为${yuanEl}，忌神为${jiEl}，二者都未发动，吉凶主要看用神本身与日月。`, tone: 'neutral' });

  // 三合局：动爻（含变爻）与日月合成某一五行之局，力量最大
  const pool = new Set<number>([monthB, dayB, ...moving.map((l) => BI(l.branch)), ...moving.map((l) => BI(l.changed!.branch))]);
  for (const g of [[8, 0, 4, '水'], [2, 6, 10, '火'], [5, 9, 1, '金'], [11, 3, 7, '木']] as [number, number, number, Element][]) {
    const bs = [g[0], g[1], g[2]];
    if (moving.length >= 1 && bs.every((b) => pool.has(b)) && moving.some((l) => bs.includes(BI(l.branch)))) {
      const e = g[3];
      const effect = e === yel || e === yuanEl ? 'good' : e === jiEl ? 'bad' : 'neutral';
      score += effect === 'good' ? 8 : effect === 'bad' ? -8 : 0;
      special.push(`${bs.map((b) => BRANCHES[b]).join('')}三合${e}局`);
      points.push({ title: '三合局', text: `动爻与日月合成${bs.map((b) => BRANCHES[b]).join('')}${e}局，${effect === 'good' ? '合局生扶用神，事易成且有众人相助' : effect === 'bad' ? '合成忌神之局，阻力集中，宜避其锋' : '合局对用神影响不大'}。`, tone: effect });
    }
  }

  // 世应
  const sL = lines[shi - 1], yL = lines[ying - 1];
  const sy = elementRelation(yL.element, sL.element);
  const syText = sy === '生' ? '应生世，对方或外部环境对我有利' : sy === '克' ? '应克世，对方或外部环境对我不利，宜防阻力' : sy === '同' ? '世应比和，双方关系平和' : sy === '被克' ? '世克应，我方占主动' : '世生应，我方付出较多';
  score += sy === '生' ? 5 : sy === '克' ? -5 : sy === '被克' ? 2 : 0;
  points.push({ title: '世应', text: `世爻第${shi}爻${sL.ganzhi}，应爻第${ying}爻${yL.ganzhi}：${syText}。${sL.kong ? '世爻旬空，自己心意未定或信心不足。' : ''}`, tone: sy === '生' || sy === '被克' ? 'good' : sy === '克' ? 'bad' : 'neutral' });

  // 应期
  const parts: string[] = [];
  if (isKong) parts.push(`出空之日（逢${BRANCHES[yb]}或冲空的${BRANCHES[CHONG_OF(yb)]}日）`);
  if (monthPo) parts.push(`出月或填实之时（${BRANCHES[yb]}月/日）`);
  if (lineMoving) parts.push(`逢合之日（${BRANCHES[LIUHE_OF(yb)]}日）或值日（${BRANCHES[yb]}日）`);
  else if (strong && !isKong) parts.push(`逢冲之日（${BRANCHES[CHONG_OF(yb)]}日）`);
  else parts.push(`逢生扶之时（${BRANCHES.filter((_, i) => BRANCH_ELEMENT[i] === yuanEl || BRANCH_ELEMENT[i] === yel).join('、')}日或月）`);
  return finish(score, points, special, parts.join('；'));
}
function finish(score: number, points: JudgePoint[], special: string[], yingqi: string): LiuyaoJudgement {
  const sc = Math.max(5, Math.min(95, Math.round(score)));
  const verdict: LiuyaoJudgement['verdict'] = sc >= 72 ? '吉' : sc >= 60 ? '小吉' : sc >= 45 ? '平' : sc >= 32 ? '偏忧' : '凶';
  const summary = { 吉: '用神有力、得生扶，所问之事成功的把握较大。', 小吉: '整体偏顺，但仍有需要留意的环节。', 平: '吉凶参半，事情能否成取决于后续努力与时机。', 偏忧: '阻力较多，宜放慢节奏、做好备选方案。', 凶: '用神受制较重，近期不宜强求，可换个方向或等待时机。' }[verdict];
  return { score: sc, verdict, summary, points, yingqi, special };
}
