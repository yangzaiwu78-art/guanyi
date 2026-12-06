// 起名、改名、姓名测评：姓与名分开处理（复姓、单名、三字名），按康熙笔画排五格，
// 结合 81 数理、三才、八字喜用、音律（含姓氏声调、双声叠韵、谐音）与字形字义逐项打分，每项写明依据。
import { CHAR_DICT, CHAR_MAP, CUSTOM_CHARS, SURNAME_STROKES, type CharInfo } from './chardict';
import { controls, generates, type Element } from './constants';
import { COMPOUND_SURNAMES, SURNAME_READING, hanzi, pinyinMark, radicalElement, soundElement, strokeElement, syllableOf, toneOf } from './hanzi';

// ---------------- 81 数理 ----------------
const JI = new Set([1, 3, 5, 6, 7, 8, 11, 13, 15, 16, 17, 18, 21, 23, 24, 25, 29, 31, 32, 33, 35, 37, 39, 41, 45, 47, 48, 52, 57, 61, 63, 65, 67, 68, 81]);
const BANJI = new Set([27, 38, 55, 58, 71, 73, 75]);
export const shuliLuck = (n: number): '吉' | '半吉' | '凶' => {
  const k = ((n - 1) % 80) + 1;
  return JI.has(k) ? '吉' : BANJI.has(k) ? '半吉' : '凶';
};
/** 熊崎氏 81 数理名目（民国以来通行说法，各家对个别数的吉凶略有出入） */
const SHULI_TITLE = ('太极之数 两仪之数 三才之数 四象之数 五行之数 六爻之数 七政之数 八卦之数 大成之数 终结之数 旱苗逢雨 掘井无泉 春日牡丹 破兆之数 福寿之数 厚重之数 刚强之数 铁镜重磨 多难之数 屋下藏金 '
  + '明月中天 秋草逢霜 壮丽之数 掘藏得金 荣俊之数 变怪之数 增长之数 阔水浮萍 智谋之数 非运之数 春日花开 宝马金鞍 旭日升天 破家之数 高楼望月 波澜重叠 猛虎出林 磨铁成针 富贵荣华 退安之数 '
  + '有德之数 寒蝉在柳 散财之数 烦闷之数 顺风之数 浪里淘金 点石成金 古松立鹤 转变之数 小舟入海 沉浮之数 达眼之数 曲卷难星 石上栽花 善恶之数 浪里行舟 日照春松 晚行遇月 寒蝉悲风 无谋之数 '
  + '牡丹芙蓉 衰败之数 舟出平海 非命之数 巨流归海 岩头步马 顺风通达 顺风吹帆 非业之数 残菊逢霜 石上金花 劳苦之数 无勇之数 残菊经霜 退守之数 离散之数 半吉之数 晚苦之数 云头望月 遁吉之数 万物回春').split(' ');
export const shuliInfo = (n: number) => { const k = ((n - 1) % 80) + 1; return { n, k, luck: shuliLuck(n), title: SHULI_TITLE[n === 81 ? 80 : k - 1] }; };
/** 数理五行：尾数 1、2 木，3、4 火，5、6 土，7、8 金，9、0 水 */
export const shuliElement = strokeElement;

// ---------------- 字 ----------------
export interface NameChar {
  char: string; trad: string;
  /** 康熙笔画（五格用） */
  kangxi: number;
  /** 规范字笔画（书写难度） */
  strokes: number;
  pinyin: string; tone: number; mark: string; readings: string[];
  element: Element; elementMethod: '字义' | '部首' | '字音' | '导入';
  elementAlt: { radical?: Element; sound: Element; stroke: Element };
  meaning?: string; gender?: 'm' | 'f' | 'n';
  common: boolean; polyphonic: boolean;
  /** 笔画来源：自动（Unihan 部首还原）、导入、手填 */
  strokeSource: '自动' | '导入' | '手填' | '精选';
}

export function nameChar(c: string, opt: { reading?: string; strokes?: number } = {}): NameChar | undefined {
  const h = hanzi(c), cur = CHAR_MAP.get(c);
  if (!h && !cur) return undefined;
  const custom = CUSTOM_CHARS.has(c);
  const kangxi = opt.strokes ?? (custom && cur ? cur.strokes : h ? h.kangxi : cur!.strokes);
  const reading = opt.reading || (cur ? `${cur.pinyin}${cur.tone}` : h!.readings[0] || '');
  const sound = soundElement(reading);
  const radical = h ? radicalElement(h.radical) : undefined;
  const element: Element = cur ? cur.element : radical || sound;
  const syl = new Set((h?.readings || []).map(syllableOf));
  return {
    char: c, trad: h?.trad || cur?.trad || c, kangxi, strokes: h?.strokes ?? kangxi,
    pinyin: syllableOf(reading), tone: toneOf(reading), mark: pinyinMark(reading), readings: h?.readings || [reading],
    element, elementMethod: custom ? '导入' : cur ? '字义' : radical ? '部首' : '字音',
    elementAlt: { radical, sound, stroke: strokeElement(kangxi) },
    meaning: cur?.meaning, gender: cur?.gender, common: h ? h.common : true, polyphonic: syl.size > 1,
    strokeSource: opt.strokes !== undefined ? '手填' : custom ? '导入' : h ? '自动' : '精选',
  };
}

/** 拆分姓与名：给了姓就按给的姓；否则识别复姓（含两字姓），名至少一个字 */
export function splitName(full: string, surname?: string) {
  const s = [...full.replace(/\s+/g, '')];
  if (surname) {
    const sur = [...surname.replace(/\s+/g, '')];
    if (s.slice(0, sur.length).join('') === sur.join('')) return { surname: sur.join(''), given: s.slice(sur.length).join('') };
    return { surname: sur.join(''), given: s.join('') };
  }
  const two = s.slice(0, 2).join('');
  const n = s.length >= 3 && COMPOUND_SURNAMES.includes(two) ? 2 : s.length >= 5 && COMPOUND_SURNAMES.includes(s.slice(0, 4).join('')) ? 4 : 1;
  return { surname: s.slice(0, n).join(''), given: s.slice(n).join('') };
}

// ---------------- 五格、三才 ----------------
export interface WugeResult {
  tian: number; ren: number; di: number; wai: number; zong: number;
  luck: Record<'tian' | 'ren' | 'di' | 'wai' | 'zong', string>;
  info: Record<'tian' | 'ren' | 'di' | 'wai' | 'zong', { title: string; luck: string }>;
  sancai: { elements: Element[]; text: string; luck: '吉' | '平' | '凶'; chenggong: string; jichu: string; shejiao: string };
}
type Rel = '生' | '同' | '受生' | '克' | '被克';
const relOf = (a: Element, b: Element): Rel => (generates(a) === b ? '生' : a === b ? '同' : generates(b) === a ? '受生' : controls(a) === b ? '克' : '被克');
const REL_SCORE: Record<Rel, number> = { 生: 1, 同: 0.8, 受生: 0.7, 克: 0.25, 被克: 0 };
const phrase = (a: string, r: Rel, b: string) => (r === '生' ? `${a}生${b}` : r === '同' ? `${a}与${b}比和` : r === '受生' ? `${a}受${b}所生` : r === '克' ? `${a}克${b}` : `${a}受${b}所克`);
/**
 * 五格（熊崎式）：天格 = 单姓 + 1 / 复姓两字和；人格 = 姓末字 + 名首字；地格 = 单名 + 1 / 名各字和；
 * 总格 = 全名笔画和；外格 = 天格 + 地格 − 人格（单姓单名为 2）。
 */
export function wuge(surname: number[], given: number[]): WugeResult {
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const tian = surname.length >= 2 ? sum(surname) : surname[0] + 1;
  const ren = surname[surname.length - 1] + given[0];
  const di = given.length >= 2 ? sum(given) : given[0] + 1;
  const zong = sum(surname) + sum(given);
  const wai = Math.max(2, tian + di - ren);
  const el = [strokeElement(tian), strokeElement(ren), strokeElement(di)];
  const elWai = strokeElement(wai);
  const r1 = relOf(el[0], el[1]), r2 = relOf(el[1], el[2]), r3 = relOf(elWai, el[1]);
  const v = (REL_SCORE[r1] + REL_SCORE[r2]) / 2;
  const luck = v >= 0.7 ? '吉' : v >= 0.45 ? '平' : '凶';
  const keys = ['tian', 'ren', 'di', 'wai', 'zong'] as const;
  const nums = { tian, ren, di, wai, zong };
  return {
    tian, ren, di, wai, zong,
    luck: Object.fromEntries(keys.map((k) => [k, shuliLuck(nums[k])])) as any,
    info: Object.fromEntries(keys.map((k) => [k, { title: shuliInfo(nums[k]).title, luck: shuliLuck(nums[k]) }])) as any,
    sancai: {
      elements: el, luck,
      text: `${phrase(`天${el[0]}`, r1, `人${el[1]}`)}，${phrase(`人${el[1]}`, r2, `地${el[2]}`)}`,
      chenggong: `成功运：${phrase(`天格${el[0]}`, r1, `人格${el[1]}`)}${r1 === '生' || r1 === '同' ? '，上有助力，努力易见成果' : r1 === '受生' ? '，付出多于所得' : '，进取多受阻'}`,
      jichu: `基础运：${phrase(`人格${el[1]}`, r2, `地格${el[2]}`)}${r2 === '生' || r2 === '同' || r2 === '受生' ? '，根基较稳' : '，家庭与环境支撑弱，宜稳扎稳打'}`,
      shejiao: `社交运：${phrase(`外格${elWai}`, r3, `人格${el[1]}`)}${r3 === '生' || r3 === '同' ? '，人缘与外援较好' : r3 === '受生' ? '，常需照顾他人' : '，人际上易有摩擦'}`,
    },
  };
}

/** 某姓氏下，名字各字的吉祥笔画组合（人格、地格、总格、外格皆吉且三才不凶） */
export function luckyStrokeCombos(surname: number[], givenLen: 1 | 2 = 2, limit = 12) {
  const out: { strokes: number[]; score: number; sancai: string }[] = [];
  const range = Array.from({ length: 29 }, (_, i) => i + 2);
  const combos = givenLen === 1 ? range.map((a) => [a]) : range.flatMap((a) => range.map((b) => [a, b]));
  for (const g of combos) {
    const w = wuge(surname, g);
    if (![w.luck.ren, w.luck.di, w.luck.zong, w.luck.wai].every((l) => l === '吉') || w.sancai.luck === '凶') continue;
    out.push({ strokes: g, score: (w.sancai.luck === '吉' ? 2 : 1) + (w.luck.tian === '吉' ? 0.1 : 0) - g.reduce((a, b) => a + b, 0) / 200, sancai: w.sancai.text });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

// ---------------- 音律 ----------------
/** 常见不雅谐音（多字词，按拼音比对） */
const BAD_WORDS: [string, string][] = [
  ['饭桶', 'fan4 tong3'], ['阳痿', 'yang2 wei3'], ['卫生巾', 'wei4 sheng1 jin1'], ['禽兽', 'qin2 shou4'], ['狐狸精', 'hu2 li2 jing1'], ['神经病', 'shen2 jing1 bing4'],
  ['肚子疼', 'du4 zi5 teng2'], ['猪一群', 'zhu1 yi4 qun2'], ['屎真香', 'shi3 zhen1 xiang1'], ['笨蛋', 'ben4 dan4'], ['傻子', 'sha3 zi5'], ['骗子', 'pian4 zi5'], ['白痴', 'bai2 chi1'],
  ['王八', 'wang2 ba1'], ['混蛋', 'hun2 dan4'], ['死人', 'si3 ren2'], ['杀人', 'sha1 ren2'], ['坟墓', 'fen2 mu4'], ['棺材', 'guan1 cai2'], ['病毒', 'bing4 du2'], ['毒药', 'du2 yao4'],
  ['贱人', 'jian4 ren2'], ['犯贱', 'fan4 jian4'], ['下贱', 'xia4 jian4'], ['小三', 'xiao3 san1'], ['二百五', 'er4 bai3 wu3'], ['吊死', 'diao4 si3'], ['无耻', 'wu2 chi3'],
  ['无赖', 'wu2 lai4'], ['无德', 'wu2 de2'], ['无用', 'wu2 yong4'], ['假正经', 'jia3 zheng4 jing1'], ['肚脐眼', 'du4 qi2 yan3'], ['膀胱', 'pang2 guang1'], ['包皮', 'bao1 pi2'],
  ['没良心', 'mei2 liang2 xin1'], ['流产', 'liu2 chan3'], ['失败', 'shi1 bai4'], ['尿床', 'niao4 chuang2'], ['便秘', 'bian4 mi4'], ['放屁', 'fang4 pi4'], ['屁股', 'pi4 gu5'],
  ['痛经', 'tong4 jing1'], ['戴绿帽', 'dai4 lv4 mao4'], ['鸭子', 'ya1 zi5'], ['妓女', 'ji4 nv3'], ['乞丐', 'qi3 gai4'], ['短命', 'duan3 ming4'], ['早死', 'zao3 si3'], ['寡妇', 'gua3 fu5'],
  ['破产', 'po4 chan3'], ['倒霉', 'dao3 mei2'], ['霉运', 'mei2 yun4'], ['穷鬼', 'qiong2 gui3'], ['厕所', 'ce4 suo3'], ['马桶', 'ma3 tong3'], ['猪头', 'zhu1 tou2'], ['蠢猪', 'chun3 zhu1'],
];
const toneless = (p: string) => p.split(' ').map((x) => x.replace(/[1-5]$/, '')).join(' ');
const finalOf = (syl: string) => syl.replace(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/, '').replace(/^u(?=[aeiou])/, 'u').replace(/^i(?=[aeiou])/, 'i');
const initialOf = (syl: string) => /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/.exec(syl)?.[1] || '';

export interface Note { tone: 'good' | 'bad' | 'neutral'; text: string }
export function yinlv(chars: NameChar[]): { score: number; tones: number[]; pattern: string; notes: Note[]; homophones: string[] } {
  const notes: Note[] = [];
  let score = 14;
  const tones = chars.map((c) => c.tone);
  const pz = tones.map((t) => (t === 1 || t === 2 ? '平' : t === 5 ? '轻' : '仄'));
  if (new Set(tones).size === 1 && chars.length >= 3) { score -= 5; notes.push({ tone: 'bad', text: `全名${chars.length}个字同为${['', '一', '二', '三', '四', '轻'][tones[0]]}声，读来平板` }); }
  else if (new Set(pz).size === 1 && chars.length >= 3) { score -= 2; notes.push({ tone: 'bad', text: `全名都是${pz[0]}声，起伏小` }); }
  else { score += 2; notes.push({ tone: 'good', text: `平仄为「${pz.join('')}」，有起伏，读来顺口` }); }
  const last = tones[tones.length - 1];
  if (last === 1 || last === 2) { score += 2; notes.push({ tone: 'good', text: '末字为平声，收尾响亮' }); }
  else if (last === 3 && tones[tones.length - 2] === 3) { score -= 2; notes.push({ tone: 'bad', text: '最后两个字都是三声，连读会变调，听起来含混' }); }
  for (let i = 1; i < chars.length; i++) {
    const a = chars[i - 1], b = chars[i];
    if (a.pinyin === b.pinyin && a.char !== b.char) { score -= 4; notes.push({ tone: 'bad', text: `「${a.char}」「${b.char}」同音，连读难以分辨` }); continue; }
    const ia = initialOf(a.pinyin), ib = initialOf(b.pinyin);
    if (ia && ia === ib && a.char !== b.char) { score -= 2; notes.push({ tone: 'bad', text: `「${a.char}」「${b.char}」声母都是 ${ia}（双声），连读略拗口` }); }
    if (finalOf(a.pinyin) === finalOf(b.pinyin) && a.char !== b.char) { score -= 2; notes.push({ tone: 'bad', text: `「${a.char}」「${b.char}」韵母相同（叠韵），音色单调` }); }
  }
  // 谐音：全名中任意连续 2–3 个字与不雅词比对
  const homophones: string[] = [];
  const full = chars.map((c) => `${c.pinyin}${c.tone}`);
  for (const [w, py] of BAD_WORDS) {
    const n = py.split(' ').length;
    for (let i = 0; i + n <= full.length; i++) {
      const seg = full.slice(i, i + n).join(' ');
      const chs = chars.slice(i, i + n).map((c) => c.char).join('');
      if (chs === w) continue;
      if (seg === py) { score -= 10; homophones.push(w); notes.push({ tone: 'bad', text: `「${chs}」与「${w}」同音，易被取笑` }); }
      else if (toneless(seg) === toneless(py)) { score -= 4; homophones.push(w); notes.push({ tone: 'bad', text: `「${chs}」读音近「${w}」，留意是否会被拿来开玩笑` }); }
    }
  }
  return { score: Math.max(0, Math.min(20, score)), tones, pattern: pz.join(''), notes, homophones };
}

// ---------------- 字形字义 ----------------
export function xingyi(given: NameChar[], surname: NameChar[], gender?: 'male' | 'female'): { score: number; notes: Note[] } {
  const notes: Note[] = [];
  let score = 12;
  for (const c of given) {
    if (!c.common) { score -= 5; notes.push({ tone: 'bad', text: `「${c.char}」为生僻字（不在 GB2312 常用字内），部分户籍、银行系统和输入法可能打不出` }); }
    const syl = [...new Set(c.readings.map((r) => r.replace(/[1-5]$/, '')))];
    if (syl.length > 1) { score -= 1; notes.push({ tone: 'neutral', text: `「${c.char}」是多音字（${syl.slice(0, 3).join(' / ')}），他人可能读错` }); }
    if (c.strokes >= 20) { score -= 2; notes.push({ tone: 'bad', text: `「${c.char}」${c.strokes} 画，书写较繁` }); }
    if (c.meaning) { score += 1; notes.push({ tone: 'good', text: `「${c.char}」：${c.meaning}` }); }
    if (gender && c.gender && c.gender !== 'n' && c.gender !== (gender === 'male' ? 'm' : 'f')) { score -= 2; notes.push({ tone: 'neutral', text: `「${c.char}」多用于${c.gender === 'm' ? '男' : '女'}名` }); }
    if (surname.some((s) => s.char === c.char)) { score -= 3; notes.push({ tone: 'bad', text: `名中「${c.char}」与姓相同` }); }
  }
  const total = given.reduce((s, c) => s + c.strokes, 0);
  if (total > 32) { score -= 2; notes.push({ tone: 'bad', text: `名字共 ${total} 画（规范字），孩子学写名字较吃力` }); }
  if (given.length === 2 && given[0].char === given[1].char) notes.push({ tone: 'neutral', text: '叠字名，亲切好记，正式场合略显稚气' });
  if (!given.some((c) => c.meaning)) notes.push({ tone: 'neutral', text: '字义未收录在精选字库中，可点「问」让 AI 结合辞书解释' });
  return { score: Math.max(0, Math.min(15, score)), notes };
}

// ---------------- 八字补益 ----------------
export function baziFit(given: NameChar[], yong: Element[], xi: Element[] = [], ji: Element[] = []): { score: number; notes: Note[] } {
  const notes: Note[] = [];
  let raw = 0;
  for (const c of given) {
    const how = c.elementMethod === '字义' ? '' : `（按${c.elementMethod}）`;
    if (yong.includes(c.element)) { raw += 1; notes.push({ tone: 'good', text: `「${c.char}」属${c.element}${how}，为用神，补益八字` }); }
    else if (xi.includes(c.element)) { raw += 0.75; notes.push({ tone: 'good', text: `「${c.char}」属${c.element}${how}，为喜神` }); }
    else if (ji.includes(c.element)) { raw -= 0.6; notes.push({ tone: 'bad', text: `「${c.char}」属${c.element}${how}，为忌神，加重八字偏枯` }); }
    else { raw += 0.35; notes.push({ tone: 'neutral', text: `「${c.char}」属${c.element}${how}，对八字影响不大` }); }
  }
  const v = raw / Math.max(1, given.length);
  if (!given.some((c) => yong.includes(c.element) || xi.includes(c.element))) notes.push({ tone: 'bad', text: `名字中没有用神（${yong.join('')}）或喜神（${xi.join('') || '—'}）的字` });
  return { score: Math.max(0, Math.round(((v + 0.6) / 1.6) * 25)), notes };
}

// ---------------- 测评 ----------------
export interface NameEvalInput {
  surname?: string; given?: string; fullName?: string;
  surnameStrokes?: number[]; givenStrokes?: number[];
  yong?: Element[]; xi?: Element[]; ji?: Element[]; gender?: 'male' | 'female';
  /** 批量起名时跳过吉祥笔画组合的计算 */
  skipCombos?: boolean;
}
export function evaluateName(input: NameEvalInput | string, legacy: { surnameStrokes?: number[]; givenStrokes?: number[]; yong?: Element[]; surnameLength?: 1 | 2 } = {}) {
  const inp: NameEvalInput = typeof input === 'string' ? { fullName: input, ...legacy, surname: legacy.surnameLength ? input.slice(0, legacy.surnameLength) : undefined } : input;
  const sp = inp.given !== undefined && inp.surname ? { surname: inp.surname.trim(), given: inp.given.trim() } : splitName(inp.fullName || `${inp.surname || ''}${inp.given || ''}`, inp.surname?.trim() || undefined);
  const sChars = [...sp.surname], gChars = [...sp.given];
  if (!sChars.length) throw new Error('请填写姓');
  if (!gChars.length) throw new Error('请填写名（至少一个字）');
  if (gChars.length > 3 || sChars.length > 4) throw new Error('名最多三个字，姓最多四个字');
  if ([...sChars, ...gChars].some((c) => !/\p{Script=Han}/u.test(c))) throw new Error('姓名只能是汉字');
  const sr = SURNAME_READING[sp.surname] || sChars.map((c) => SURNAME_READING[c]?.[0]);
  const sur = sChars.map((c, i) => nameChar(c, { reading: sr[i], strokes: inp.surnameStrokes?.[i] ?? (hanzi(c) ? undefined : SURNAME_STROKES[c]?.[0]) }));
  const giv = gChars.map((c, i) => nameChar(c, { strokes: inp.givenStrokes?.[i] }));
  const missing = [...sChars.filter((_, i) => !sur[i]), ...gChars.filter((_, i) => !giv[i])];
  if (missing.length) throw new Error(`字库暂未收录「${missing.join('')}」，请手动填写它的康熙笔画`);
  const S = sur as NameChar[], G = giv as NameChar[];
  const wg = wuge(S.map((c) => c.kangxi), G.map((c) => c.kangxi));
  // 数理 30：人格 10、总格 9、地格 7、外格 4（天格为祖上所定，只作参考）
  const pts = (l: string, w: number) => (l === '吉' ? w : l === '半吉' ? w * 0.5 : 0);
  const shuli = Math.round(pts(wg.luck.ren, 10) + pts(wg.luck.di, 7) + pts(wg.luck.zong, 9) + pts(wg.luck.wai, 4));
  const sancai = Math.round(wg.sancai.luck === '吉' ? 15 : wg.sancai.luck === '平' ? 9 : 3);
  const yl0 = yinlv([...S, ...G]);
  const yl = { ...yl0, score: Math.round((yl0.score * 15) / 20) };
  const xy = xingyi(G, S, inp.gender);
  const bz = inp.yong?.length ? baziFit(G, inp.yong, inp.xi, inp.ji) : undefined;
  const parts = { bazi: bz ? bz.score : null, shuli, sancai, yinlv: yl.score, xingyi: xy.score };
  const max = (bz ? 25 : 0) + 30 + 15 + 15 + 15;
  const got = (bz?.score || 0) + shuli + sancai + yl.score + xy.score;
  const score = Math.round((got / max) * 100);
  // 人格、总格为凶时最高评「中」：主运不吉，其他项再好也难掩
  const grades = ['差', '中', '良', '优'] as const;
  let gi = score >= 85 ? 3 : score >= 72 ? 2 : score >= 60 ? 1 : 0;
  if ((wg.luck.ren === '凶' || wg.luck.zong === '凶') && gi > 1) gi = 1;
  if (yl.homophones.length && gi > 1) gi = 1;
  const grade = grades[gi];
  // 改进建议
  const combos = inp.skipCombos ? [] : luckyStrokeCombos(S.map((c) => c.kangxi), (G.length >= 2 ? 2 : 1) as 1 | 2, 10);
  const suggestions: string[] = [];
  if (wg.luck.ren !== '吉') suggestions.push(`人格 ${wg.ren}（${wg.info.ren.title}）为${wg.luck.ren}，人格是名字的主运${combos.length ? `；名首字改用 ${[...new Set(combos.map((c) => c.strokes[0]))].slice(0, 5).sort((a, b) => a - b).join('、')} 画的字可使人格为吉` : ''}`);
  if (wg.sancai.luck === '凶') suggestions.push(`三才「${wg.sancai.text}」相克，基础或成功运不顺；可按下方吉祥笔画组合调整名字笔画`);
  if (wg.luck.zong !== '吉') suggestions.push(`总格 ${wg.zong} 为${wg.luck.zong}，主中晚年；可参考下方吉祥笔画组合调整`);
  if (bz && bz.notes.some((n) => n.tone === 'bad')) suggestions.push(`宜选五行属${inp.yong!.join('、')}${inp.xi?.length ? `或${inp.xi.join('、')}` : ''}的字`);
  if (yl.homophones.length) suggestions.push(`避开与「${[...new Set(yl.homophones)].join('、')}」谐音`);
  if (!suggestions.length) suggestions.push('名字整体配置良好，无需改动');
  return {
    surname: sp.surname, given: sp.given, compound: sChars.length > 1,
    surnameChars: S, chars: G, elements: G.map((c) => c.element),
    wuge: wg, parts, max: { bazi: bz ? 25 : 0, shuli: 30, sancai: 15, yinlv: 15, xingyi: 15 },
    notes: { bazi: bz?.notes || [], yinlv: yl.notes, xingyi: xy.notes },
    tones: yl.pattern, score, grade, suggestions, strokeCombos: combos,
  };
}
export type NameReport = ReturnType<typeof evaluateName>;

// ---------------- 起名、改名 ----------------
export function surnameStrokes(surname: string, manual?: number[]): number[] {
  if (manual?.length) return manual;
  const chars = [...surname];
  const out = chars.map((c) => nameChar(c)?.kangxi ?? SURNAME_STROKES[c]?.[0]);
  if (out.every((x) => x !== undefined)) return out as number[];
  const s = SURNAME_STROKES[surname];
  if (s) return s;
  throw new Error(`字库暂未收录姓氏「${surname}」的康熙笔画，请手动填写笔画数`);
}

export interface NameCandidate {
  name: string; chars: (CharInfo & { mark: string; elementMethod: string; common: boolean })[]; score: number;
  breakdown: { wuxing: number; wuge: number; yinlv: number; meaning: number };
  wuge: WugeResult; reasons: string[]; report?: NameReport;
}
export interface NamingInput {
  surname: string; surnameStrokes?: number[]; gender: 'male' | 'female';
  /** 八字喜用神 */
  yong: Element[]; xi?: Element[]; ji?: Element[];
  length?: 1 | 2;
  /** 字辈：固定第一个或第二个字 */
  generationChar?: string; generationPos?: 1 | 2;
  preferChars?: string[]; avoidChars?: string[];
  limit?: number; seed?: number;
}
const asCharInfo = (n: NameChar) => ({ char: n.char, trad: n.trad, strokes: n.kangxi, element: n.element, pinyin: n.pinyin, tone: n.tone, gender: n.gender || 'n', meaning: n.meaning || '', mark: n.mark, elementMethod: n.elementMethod, common: n.common } as CharInfo & { mark: string; elementMethod: string; common: boolean });

export function generateNames(inp: NamingInput): NameCandidate[] {
  const sur = surnameStrokes(inp.surname, inp.surnameStrokes);
  const g = inp.gender === 'male' ? 'm' : 'f';
  const xi = inp.xi || [], ji = inp.ji || [];
  const avoid = new Set([...(inp.avoidChars || []), ...inp.surname]);
  const mk = (c: string) => nameChar(c);
  // 精选字（有字义、适合起名），偏好字与字辈可来自完整字库
  const pool: NameChar[] = CHAR_DICT.filter((c) => (c.gender === 'n' || c.gender === g) && !avoid.has(c.char) && !ji.includes(c.element)).map((c) => mk(c.char)!).filter(Boolean);
  for (const p of inp.preferChars || []) { const n = mk(p); if (n && !avoid.has(p) && !pool.some((x) => x.char === p)) pool.push(n); }
  const gen = inp.generationChar ? mk(inp.generationChar) : undefined;
  if (inp.generationChar && !gen) throw new Error(`字库暂未收录字辈「${inp.generationChar}」`);
  const len = inp.length || 2;
  // 先按五格快速筛选，再对入围组合做完整测评
  const surChars = [...inp.surname].map((c, i) => nameChar(c, { reading: (SURNAME_READING[inp.surname] || [])[i] || SURNAME_READING[c]?.[0], strokes: inp.surnameStrokes?.[i] })) as NameChar[];
  const quick: { chars: NameChar[]; q: number }[] = [];
  const firstPool = gen && inp.generationPos !== 2 ? [gen] : pool;
  const secondPool = gen && inp.generationPos === 2 ? [gen] : pool;
  const prefer = new Set(inp.preferChars || []);
  const elScore = (c: NameChar) => (inp.yong.includes(c.element) ? 1 : xi.includes(c.element) ? 0.75 : ji.includes(c.element) ? -0.6 : 0.35);
  const push = (chars: NameChar[]) => {
    const w = wuge(sur, chars.map((c) => c.kangxi));
    const q = (w.luck.ren === '吉' ? 3 : w.luck.ren === '半吉' ? 1.5 : 0) + (w.luck.di === '吉' ? 2 : 0) + (w.luck.zong === '吉' ? 2.5 : 0) + (w.luck.wai === '吉' ? 1 : 0)
      + (w.sancai.luck === '吉' ? 2 : w.sancai.luck === '平' ? 1 : 0) + chars.reduce((s, c) => s + elScore(c), 0) * 2 + (chars.some((c) => prefer.has(c.char)) ? 2 : 0);
    quick.push({ chars, q });
  };
  if (len === 1) for (const a of gen ? [gen] : pool) push([a]);
  else for (const a of firstPool) for (const b of secondPool) if (a.char !== b.char) push([a, b]);
  quick.sort((x, y) => y.q - x.q);
  const res: (NameCandidate & { tie: number })[] = [];
  for (const { chars } of quick.slice(0, 1500)) {
    const report = evaluateName({ surname: inp.surname, given: chars.map((c) => c.char).join(''), surnameStrokes: sur, yong: inp.yong, xi, ji, gender: inp.gender, skipCombos: true });
    if (report.notes.yinlv.some((n) => n.tone === 'bad' && n.text.includes('同音，易被取笑'))) continue;
    const reasons: string[] = [];
    if (chars.some((c) => inp.yong.includes(c.element))) reasons.push(`含用神${inp.yong.join('')}，补益八字`);
    if (report.wuge.luck.ren === '吉' && report.wuge.luck.zong === '吉') reasons.push(`人格${report.wuge.ren}（${report.wuge.info.ren.title}）、总格${report.wuge.zong}（${report.wuge.info.zong.title}）皆吉`);
    if (report.wuge.sancai.luck === '吉') reasons.push(`三才${report.wuge.sancai.text}`);
    if (chars.some((c) => prefer.has(c.char))) reasons.push('含偏好用字');
    // 同分时的细排：两字都为用神 > 用神 + 喜神；三才、地格外格皆吉；两字都有精选字义
    const tie = chars.reduce((s, c) => s + elScore(c), 0) + (report.wuge.sancai.luck === '吉' ? 0.5 : 0) + (report.wuge.luck.di === '吉' ? 0.3 : 0) + (report.wuge.luck.wai === '吉' ? 0.2 : 0) + chars.filter((c) => c.meaning).length * 0.3;
    res.push({
      tie, name: inp.surname + chars.map((c) => c.char).join(''), chars: chars.map(asCharInfo), score: report.score,
      breakdown: { wuxing: report.parts.bazi ?? 0, wuge: report.parts.shuli + report.parts.sancai, yinlv: report.parts.yinlv, meaning: report.parts.xingyi },
      wuge: report.wuge, reasons, report: { ...report, surnameChars: [], chars: [] } as any,
    });
  }
  res.sort((a: any, b: any) => b.score - a.score || b.tie - a.tie || a.name.localeCompare(b.name));
  // 打散：同一个字最多出现两次，避免前列都是同一个字
  const out: NameCandidate[] = [];
  const count = new Map<string, number>();
  for (const r of res) {
    const free = r.chars.filter((c) => !gen || c.char !== gen.char);
    if (free.some((c) => (count.get(c.char) || 0) >= 2)) continue;
    for (const c of free) count.set(c.char, (count.get(c.char) || 0) + 1);
    delete (r as any).tie;
    out.push(r);
    if (out.length >= (inp.limit || 30)) break;
  }
  return out;
}
