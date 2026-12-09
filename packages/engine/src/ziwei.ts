// 紫微斗数：命宫身宫、十二宫、宫干、五行局、十四主星、六吉六煞等辅星、生年/大限/流年四化、大限、小限、流年命宫、三方四正、星曜与宫位释义
import { BRANCHES, STEMS, ZODIAC, ganzhiIndex, isYangStem, mod, nayin } from './constants';
import { jdnFromYmd, lunarFromJdn, monthStem } from './calendar';
import { resolveBirthTime, type BirthInput } from './bazi';
import { detectZiweiPatterns, flowMonths, flyHua, minorStars, twelveShen, type ZiweiMonth, type ZiweiPattern, type ZiweiShen } from './ziwei-extra';

export const PALACE_NAMES = ['命宫', '兄弟', '夫妻', '子女', '财帛', '疾厄', '迁移', '交友', '官禄', '田宅', '福德', '父母'] as const;
export const MAIN_STARS = ['紫微', '天机', '太阳', '武曲', '天同', '廉贞', '天府', '太阴', '贪狼', '巨门', '天相', '天梁', '七杀', '破军'] as const;
const JU: Record<string, [number, string]> = { 水: [2, '水二局'], 木: [3, '木三局'], 金: [4, '金四局'], 土: [5, '土五局'], 火: [6, '火六局'] };
const NAYIN_EL = (s: string) => s.slice(-1);

// 生年四化：[禄, 权, 科, 忌]
const SIHUA: string[][] = [
  ['廉贞', '破军', '武曲', '太阳'], ['天机', '天梁', '紫微', '太阴'], ['天同', '天机', '文昌', '廉贞'], ['太阴', '天同', '天机', '巨门'], ['贪狼', '太阴', '右弼', '天机'],
  ['武曲', '贪狼', '天梁', '文曲'], ['太阳', '武曲', '太阴', '天同'], ['巨门', '太阳', '文曲', '文昌'], ['天梁', '紫微', '左辅', '武曲'], ['破军', '巨门', '太阴', '贪狼'],
];
const HUA = ['化禄', '化权', '化科', '化忌'];
const KUI_YUE: [number, number][] = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [1, 7], [6, 2], [3, 5], [3, 5]]; // 甲戊庚牛羊，乙己鼠猴乡，丙丁猪鸡位，六辛逢马虎，壬癸兔蛇藏
const LUCUN = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0];
const MING_ZHU = ['贪狼', '巨门', '禄存', '文曲', '廉贞', '武曲', '破军', '武曲', '廉贞', '文曲', '禄存', '巨门'];
const SHEN_ZHU = ['火星', '天相', '天梁', '天同', '文昌', '天机', '火星', '天相', '天梁', '天同', '文昌', '天机'];

/** 紫微星所在地支：按局数与农历日，起寅宫，补数为奇逆行、为偶顺行 */
export function ziweiPosition(ju: number, day: number) {
  let k = 0;
  while ((day + k) % ju !== 0) k++;
  const q = (day + k) / ju;
  return mod(2 + q - 1 + (k % 2 === 1 ? -k : k), 12);
}

export interface ZiweiStar { name: string; type: '主星' | '吉星' | '煞星' | '杂曜'; hua?: string; dxHua?: string; lnHua?: string; brightness?: '庙' | '旺' | '利' | '平' | '陷' }
export interface ZiweiPalace {
  branch: number; branchName: string; stemName: string; ganzhi: string; name: string;
  isShen: boolean; stars: ZiweiStar[]; daxian: { from: number; to: number }; liunianYear?: number;
  /** 三方四正（本宫、对宫、两个三合宫）的地支 */
  sanfang: number[];
  /** 流年流曜：流禄、流羊、流陀、流昌、流曲、流魁、流钺、流马 */
  flowStars: string[];
  isXiaoxian?: boolean; isDaxian?: boolean;
  /** 杂曜（天刑、天姚、龙池、截空、旬空等） */
  minor: string[];
  /** 长生、博士、将前、岁前十二神 */
  shen: ZiweiShen;
  /** 本宫宫干四化飞入何宫；selfHua 为自化 */
  fly: string[]; selfHua: string[];
  /** 宫位含义与本宫星曜的简述 */
  meaning: string; reading: string;
}
export interface ZiweiChart {
  lunar: string; lunarMonthUsed: number; lunarDay: number; hourBranch: string; gender: 'male' | 'female';
  yearGanzhi: string; zodiac: string;
  juName: string; juNumber: number; mingBranch: string; shenBranch: string; shenPalaceName: string;
  mingZhu: string; shenZhu: string;
  sihua: { star: string; hua: string }[];
  palaces: ZiweiPalace[]; // 按地支 子..亥 排列
  daxianForward: boolean;
  currentYear: number; liunianBranch: string; currentDaxian?: string;
  daxianSihua?: { star: string; hua: string }[]; liunianSihua: { star: string; hua: string }[];
  xiaoxianBranch: string;
  patterns: ZiweiPattern[]; months: ZiweiMonth[];
  mingSummary: string;
  notes: string[];
}

export const ZIWEI_STAR_DESC: Record<string, string> = {
  紫微: '帝星，主尊贵、领导力与自尊心，有主见、重面子，喜得百官（左右昌曲魁钺）朝拱。',
  天机: '智慧之星，主聪明机变、善谋划，思虑多、好学，宜动脑的工作，忌心神不定。',
  太阳: '光明之星，主热情、博爱、重名声，乐于付出，男命看父、子，女命看夫。',
  武曲: '财星，主刚毅果断、务实重利，执行力强，宜金融、技术，感情上较直接。',
  天同: '福星，主温和随缘、享受生活，人缘好，少年多辛劳而晚福，忌懒散。',
  廉贞: '次桃花与囚星，主个性鲜明、好胜，处事有原则，喜怒形于色，宜公职、法务。',
  天府: '库星，主稳重保守、善于守成理财，有包容力与组织力，宜管理、财务。',
  太阴: '富星与田宅主，主温柔细腻、重家庭与积蓄，审美好，男命看母、妻。',
  贪狼: '桃花星，主多才多艺、交际广、欲望强，善于应变，宜娱乐、销售、玄学。',
  巨门: '暗星，主口才与是非，善分析、疑心较重，宜以口为业（教学、律师、销售）。',
  天相: '印星，主公正、乐于助人、重仪表，善于协调，宜辅佐、服务、管理。',
  天梁: '荫星，主清高稳重、有长者风范，逢凶化吉，宜医药、教育、监察。',
  七杀: '将星，主刚强独立、敢闯敢拼，变动大，宜开创、军警、技术，忌冲动。',
  破军: '耗星，主破旧立新、勇于变革，一生起伏较大，先破后成，宜开拓性工作。',
  文昌: '主科名文书、学业考试，气质斯文。', 文曲: '主口才才艺、异路功名。', 左辅: '主助力、贵人与合作。', 右弼: '主助力、人缘与灵活。',
  天魁: '阳贵人，主长辈提携。', 天钺: '阴贵人，主异性与暗中相助。', 禄存: '主财禄与保守稳健。',
  擎羊: '刑星，主冲动、竞争与外伤，化为魄力则有利开创。', 陀罗: '忌星，主拖延、纠缠，做事宜果断。',
  火星: '主急躁、突发，亦主爆发力。', 铃星: '主暗中波折与心事。', 地空: '主想法超脱、理财易空。', 地劫: '主破耗、起落。',
  天马: '主奔波、迁动、外出发展。', 红鸾: '主婚恋喜庆。', 天喜: '主喜事与好人缘。',
};
const PALACE_MEANING: Record<string, string> = {
  命宫: '先天个性、才能与一生格局', 兄弟: '兄弟姐妹、同辈与合伙关系', 夫妻: '婚姻、伴侣与感情模式', 子女: '子女、晚辈与性生活、合伙投资',
  财帛: '赚钱方式、理财观与财运', 疾厄: '体质与健康倾向', 迁移: '外出、环境变动与社会形象', 交友: '朋友、下属与人际',
  官禄: '事业、职业方向与工作态度', 田宅: '家庭、房产与居住环境', 福德: '精神享受、兴趣与福分', 父母: '父母、长辈、上司与文书',
};
// 十四主星庙旺利陷（据《紫微斗数全书》卷三；未列之宫为平）
const BRIGHT_RAW: Record<string, Partial<Record<'庙' | '旺' | '利' | '陷', string>>> = {
  紫微: { 庙: '丑未午', 旺: '寅申卯酉巳亥' }, 天机: { 庙: '子午', 旺: '辰酉', 陷: '丑未' }, 太阳: { 庙: '卯', 旺: '寅辰巳午', 陷: '子' },
  武曲: { 庙: '辰戌丑未', 旺: '子午' }, 天同: { 庙: '巳亥', 旺: '子申', 陷: '午' }, 廉贞: { 庙: '寅申', 利: '辰戌丑未', 陷: '巳亥' },
  天府: { 庙: '子丑未寅辰戌', 旺: '午酉', 利: '卯巳申亥' }, 太阴: { 庙: '亥子丑', 旺: '寅酉戌', 陷: '卯辰巳' }, 贪狼: { 庙: '辰戌丑未', 旺: '子午', 陷: '巳亥' },
  巨门: { 庙: '寅申卯酉', 旺: '子午巳亥', 陷: '辰戌' }, 天相: { 庙: '子午丑寅申', 利: '辰戌巳亥未', 陷: '卯酉' }, 天梁: { 庙: '子午寅卯辰戌', 旺: '丑未', 利: '酉', 陷: '申巳亥' },
  七杀: { 庙: '辰戌丑未寅申', 旺: '子午卯酉' }, 破军: { 庙: '子午', 旺: '辰戌丑未', 陷: '卯酉' },
};
export function brightnessOf(star: string, branch: number): ZiweiStar['brightness'] {
  const r = BRIGHT_RAW[star];
  if (!r) return undefined;
  const b = BRANCHES[branch];
  for (const k of ['庙', '旺', '利', '陷'] as const) if (r[k]?.includes(b)) return k;
  return '平';
}
// 流昌、流曲（按流年天干）
const LIU_CHANG = [5, 6, 8, 9, 8, 9, 11, 0, 2, 3];
const LIU_QU = [9, 8, 6, 5, 6, 5, 3, 2, 0, 11];
const SANFANG = (b: number) => [b, mod(b + 6, 12), mod(b + 4, 12), mod(b + 8, 12)];

export function computeZiwei(inp: BirthInput, currentYear = new Date().getFullYear()): ZiweiChart {
  const { chartTime, hourKnown } = resolveBirthTime(inp);
  if (!hourKnown) throw new Error('紫微斗数需要出生时辰，请在档案中补充出生时间或时段');
  let jdn = jdnFromYmd(chartTime.year, chartTime.month, chartTime.day);
  if (chartTime.hour >= 23 && (inp.ziRule || 'next_day') === 'next_day') jdn += 1; // 子时归次日
  const lunar = lunarFromJdn(jdn);
  const notes: string[] = [];
  // 闰月：前十五日按本月，十六日后按下月（常用规则）
  let month = lunar.month;
  if (lunar.leap && lunar.day > 15) { month = (month % 12) + 1; notes.push('闰月十六日后出生，按下月安星'); } else if (lunar.leap) notes.push('闰月十五日前出生，按本月安星');
  const day = lunar.day;
  const hour = Math.floor((chartTime.hour + 1) / 2) % 12;
  const yIdx = mod(lunar.year - 4, 60);
  const yStem = yIdx % 10, yBranch = yIdx % 12;

  // 命宫、身宫
  const monthPos = mod(2 + month - 1, 12);
  const ming = mod(monthPos - hour, 12);
  const shen = mod(monthPos + hour, 12);
  const stemOf = (b: number) => mod(monthStem(yStem, 0) + mod(b - 2, 12), 10);
  // 五行局
  const mingNayin = nayin(ganzhiIndex(stemOf(ming), ming));
  const [ju, juName] = JU[NAYIN_EL(mingNayin)];
  // 紫微星
  const zw = ziweiPosition(ju, day);
  const tf = mod(4 - zw, 12);
  const pos: Record<string, number> = {
    紫微: zw, 天机: mod(zw - 1, 12), 太阳: mod(zw - 3, 12), 武曲: mod(zw - 4, 12), 天同: mod(zw - 5, 12), 廉贞: mod(zw - 8, 12),
    天府: tf, 太阴: mod(tf + 1, 12), 贪狼: mod(tf + 2, 12), 巨门: mod(tf + 3, 12), 天相: mod(tf + 4, 12), 天梁: mod(tf + 5, 12), 七杀: mod(tf + 6, 12), 破军: mod(tf + 10, 12),
  };
  const lucun = LUCUN[yStem];
  const group = [[2, 6, 10], [8, 0, 4], [5, 9, 1], [11, 3, 7]].findIndex((g) => g.includes(yBranch));
  const huoStart = [1, 2, 3, 9][group], lingStart = [3, 10, 10, 10][group];
  // 天马：申子辰→寅，寅午戌→申，巳酉丑→亥，亥卯未→巳
  const maMap: Record<number, number> = { 8: 2, 0: 2, 4: 2, 2: 8, 6: 8, 10: 8, 5: 11, 9: 11, 1: 11, 11: 5, 3: 5, 7: 5 };
  const aux: [string, ZiweiStar['type'], number][] = [
    ['文昌', '吉星', mod(10 - hour, 12)], ['文曲', '吉星', mod(4 + hour, 12)], ['左辅', '吉星', mod(4 + month - 1, 12)], ['右弼', '吉星', mod(10 - (month - 1), 12)],
    ['天魁', '吉星', KUI_YUE[yStem][0]], ['天钺', '吉星', KUI_YUE[yStem][1]], ['禄存', '吉星', lucun],
    ['擎羊', '煞星', mod(lucun + 1, 12)], ['陀罗', '煞星', mod(lucun - 1, 12)], ['火星', '煞星', mod(huoStart + hour, 12)], ['铃星', '煞星', mod(lingStart + hour, 12)],
    ['地劫', '煞星', mod(11 + hour, 12)], ['地空', '煞星', mod(11 - hour, 12)],
    ['天马', '杂曜', maMap[yBranch]],
    ['红鸾', '杂曜', mod(3 - yBranch, 12)], ['天喜', '杂曜', mod(9 - yBranch, 12)],
  ];

  const huaOf = (name: string) => { const i = SIHUA[yStem].indexOf(name); return i >= 0 ? HUA[i] : undefined; };
  const forward = isYangStem(yStem) === (inp.gender === 'male');
  const lnBranch = mod(currentYear - 4, 12);
  const extra = { yStem, yBranch, month, day, hour, ming, shen, ju, lucun, forward };
  const minor = minorStars(extra);
  const virtualAge = currentYear - lunar.year + 1;
  const palaces: ZiweiPalace[] = BRANCHES.map((bn, b) => {
    const nameIdx = mod(ming - b, 12);
    const step = forward ? mod(b - ming, 12) : mod(ming - b, 12);
    const stars: ZiweiStar[] = [];
    for (const s of MAIN_STARS) if (pos[s] === b) stars.push({ name: s, type: '主星', hua: huaOf(s), brightness: brightnessOf(s, b) });
    for (const [n, t, p] of aux) if (p === b) stars.push({ name: n, type: t, hua: huaOf(n) });
    return {
      branch: b, branchName: bn, stemName: STEMS[stemOf(b)], ganzhi: STEMS[stemOf(b)] + bn, name: PALACE_NAMES[nameIdx], isShen: b === shen, stars,
      daxian: { from: ju + step * 10, to: ju + step * 10 + 9 }, liunianYear: b === lnBranch ? currentYear : undefined,
      sanfang: SANFANG(b), flowStars: [], meaning: '', reading: '',
      minor: minor.filter(([, p]) => p === b).map(([n]) => n), shen: twelveShen(extra, b), fly: [], selfHua: [],
    };
  });
  const cur = palaces.find((p) => virtualAge >= p.daxian.from && virtualAge <= p.daxian.to);
  // 流年四化（流年天干）与大限四化（大限宫干）
  const lnStem = mod(currentYear - 4, 10);
  const lnSihua = SIHUA[lnStem].map((st, i) => ({ star: st, hua: HUA[i] }));
  const dxSihua = cur ? SIHUA[STEMS.indexOf(cur.stemName as (typeof STEMS)[number])].map((st, i) => ({ star: st, hua: HUA[i] })) : undefined;
  // 小限：寅午戌年生起辰、申子辰起戌、巳酉丑起未、亥卯未起丑；男顺女逆
  const xxStart = [4, 10, 7, 1][group];
  const xiaoxian = mod(xxStart + (inp.gender === 'male' ? 1 : -1) * (virtualAge - 1), 12);
  for (const p of palaces) {
    p.isXiaoxian = p.branch === xiaoxian;
    p.isDaxian = p === cur;
    for (const st of p.stars) {
      const l = lnSihua.find((x) => x.star === st.name); if (l) st.lnHua = l.hua;
      const d = dxSihua?.find((x) => x.star === st.name); if (d) st.dxHua = d.hua;
    }
  }
  // 流年流曜
  const lnB = mod(currentYear - 4, 12);
  const lnLu = LUCUN[lnStem];
  const flows: [string, number][] = [['流禄', lnLu], ['流羊', mod(lnLu + 1, 12)], ['流陀', mod(lnLu - 1, 12)], ['流昌', LIU_CHANG[lnStem]], ['流曲', LIU_QU[lnStem]], ['流魁', KUI_YUE[lnStem][0]], ['流钺', KUI_YUE[lnStem][1]], ['流马', maMap[lnB]]];
  for (const [n, b] of flows) palaces[b].flowStars.push(n);
  const byBranch = (b: number) => palaces[b];
  for (const p of palaces) {
    const f = flyHua(palaces, p, SIHUA); p.fly = f.fly; p.selfHua = f.self;
    p.meaning = PALACE_MEANING[p.name];
    const mains = p.stars.filter((x) => x.type === '主星');
    const opp = byBranch(mod(p.branch + 6, 12)).stars.filter((x) => x.type === '主星');
    const lucky = p.stars.filter((x) => x.type === '吉星').map((x) => x.name), bad = p.stars.filter((x) => x.type === '煞星').map((x) => x.name);
    const hua = p.stars.filter((x) => x.hua).map((x) => x.name + x.hua);
    const mainText = mains.length
      ? mains.map((m) => `${m.name}（${m.brightness}）：${ZIWEI_STAR_DESC[m.name]}${m.brightness === '陷' ? '此星落陷，优点打折、缺点放大，宜借吉星化解。' : m.brightness === '庙' || m.brightness === '旺' ? '此星庙旺，力量充足。' : ''}`).join('')
      : `本宫无主星（空宫），借对宫${opp.map((x) => x.name).join('、') || '（亦空）'}来看，${opp[0] ? ZIWEI_STAR_DESC[opp[0].name] : '受辅星与流运影响较大。'}力量稍减。`;
    p.reading = `${p.name}看${p.meaning}。${mainText}${lucky.length ? `会${lucky.join('、')}，得助力。` : ''}${bad.length ? `逢${bad.join('、')}，多波折，宜谨慎。` : ''}${hua.length ? `生年${hua.join('、')}${hua.some((h) => h.endsWith('化忌')) ? '，化忌所在为一生较执着、易有缺憾之处' : '，此宫是发挥所长之处'}。` : ''}`;
  }
  return {
    lunar: lunar.text, lunarMonthUsed: month, lunarDay: day, hourBranch: BRANCHES[hour] + '时', gender: inp.gender,
    yearGanzhi: STEMS[yStem] + BRANCHES[yBranch], zodiac: ZODIAC[yBranch],
    juName, juNumber: ju, mingBranch: BRANCHES[ming], shenBranch: BRANCHES[shen], shenPalaceName: PALACE_NAMES[mod(ming - shen, 12)],
    mingZhu: MING_ZHU[ming], shenZhu: SHEN_ZHU[yBranch],
    sihua: SIHUA[yStem].map((s, i) => ({ star: s, hua: HUA[i] })),
    palaces, daxianForward: forward, currentYear, liunianBranch: BRANCHES[lnBranch],
    liunianSihua: lnSihua, daxianSihua: dxSihua, xiaoxianBranch: BRANCHES[xiaoxian],
    patterns: detectZiweiPatterns(palaces, ming, shen), months: flowMonths(palaces, lnStem, lnBranch, month, hour, SIHUA),
    mingSummary: palaces[ming].reading,
    currentDaxian: cur ? `${cur.name}（${cur.ganzhi}，${cur.daxian.from}–${cur.daxian.to}岁）` : undefined,
    notes: [...notes, '大限、小限按虚岁；庙旺利陷据《紫微斗数全书》，未列之宫作平'],
  };
}
