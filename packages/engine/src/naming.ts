// 起名改名：八字喜用补益 + 三才五格（81 数理）+ 音律 + 字义
import { CHAR_DICT, CHAR_MAP, SURNAME_STROKES, type CharInfo } from './chardict';
import { controls, generates, type Element } from './constants';

const JI = new Set([1, 3, 5, 6, 7, 8, 11, 13, 15, 16, 17, 18, 21, 23, 24, 25, 29, 31, 32, 33, 35, 37, 39, 41, 45, 47, 48, 52, 57, 61, 63, 65, 67, 68, 81]);
const BANJI = new Set([27, 38, 55, 58, 71, 73, 75]);
export const shuliLuck = (n: number): '吉' | '半吉' | '凶' => {
  const k = ((n - 1) % 80) + 1;
  return JI.has(k) ? '吉' : BANJI.has(k) ? '半吉' : '凶';
};
/** 数理五行：尾数 1、2 木，3、4 火，5、6 土，7、8 金，9、0 水 */
export const shuliElement = (n: number): Element => (['水', '木', '木', '火', '火', '土', '土', '金', '金', '水'] as Element[])[n % 10];

export interface WugeResult {
  tian: number; ren: number; di: number; wai: number; zong: number;
  luck: Record<'tian' | 'ren' | 'di' | 'wai' | 'zong', string>;
  sancai: { elements: Element[]; text: string; luck: '吉' | '平' | '凶' };
}
/** 五格：复姓、单名按通行规则补一 */
export function wuge(surname: number[], given: number[]): WugeResult {
  const s1 = surname[0], s2 = surname[1];
  const g1 = given[0], g2 = given[1];
  const tian = s2 !== undefined ? s1 + s2 : s1 + 1;
  const ren = (s2 ?? s1) + g1;
  const di = g2 !== undefined ? g1 + g2 : g1 + 1;
  const zong = surname.reduce((a, b) => a + b, 0) + given.reduce((a, b) => a + b, 0);
  let wai = zong - ren + 1;
  if (s2 !== undefined && g2 !== undefined) wai = s1 + g2;
  else if (s2 !== undefined) wai = s1 + 1;
  else if (g2 === undefined) wai = 2;
  const el = [shuliElement(tian), shuliElement(ren), shuliElement(di)];
  const rel = (a: Element, b: Element) => (generates(a) === b ? '生' : a === b ? '同' : controls(a) === b ? '克' : generates(b) === a ? '泄' : '被克');
  const r1 = rel(el[0], el[1]), r2 = rel(el[1], el[2]);
  const bad = [r1, r2].filter((r) => r === '克' || r === '被克').length;
  const good = [r1, r2].filter((r) => r === '生' || r === '同').length;
  const luck = bad === 0 && good >= 1 ? '吉' : bad >= 2 ? '凶' : '平';
  return {
    tian, ren, di, wai, zong,
    luck: { tian: shuliLuck(tian), ren: shuliLuck(ren), di: shuliLuck(di), wai: shuliLuck(wai), zong: shuliLuck(zong) },
    sancai: { elements: el, text: `天${el[0]}${r1 === '生' ? '生' : r1 === '同' ? '同' : r1 === '泄' ? '受生于' : '克'}人${el[1]}，人${el[1]}${r2 === '生' ? '生' : r2 === '同' ? '同' : r2 === '泄' ? '受生于' : '克'}地${el[2]}`, luck },
  };
}

export function surnameStrokes(surname: string, manual?: number[]): number[] {
  if (manual?.length) return manual;
  const s = SURNAME_STROKES[surname];
  if (s) return s;
  throw new Error(`字库暂未收录姓氏「${surname}」的康熙笔画，请手动填写笔画数`);
}

export interface NameCandidate {
  name: string; chars: CharInfo[]; score: number;
  breakdown: { wuxing: number; wuge: number; yinlv: number; meaning: number };
  wuge: WugeResult; reasons: string[];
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

export function generateNames(inp: NamingInput): NameCandidate[] {
  const sur = surnameStrokes(inp.surname, inp.surnameStrokes);
  const surTone = 0;
  const g = inp.gender === 'male' ? 'm' : 'f';
  const xi = inp.xi || [];
  const ji = inp.ji || [];
  const pool = CHAR_DICT.filter((c) => (c.gender === 'n' || c.gender === g) && !inp.avoidChars?.includes(c.char) && !inp.surname.includes(c.char) && !ji.includes(c.element));
  const len = inp.length || 2;
  const res: NameCandidate[] = [];
  const gen = inp.generationChar ? CHAR_MAP.get(inp.generationChar) : undefined;
  if (inp.generationChar && !gen) throw new Error(`字库暂未收录字辈「${inp.generationChar}」`);
  const combos: CharInfo[][] = [];
  if (len === 1) for (const c of pool) combos.push([c]);
  else for (const a of pool) for (const b of pool) {
    if (a.char === b.char) continue;
    if (gen && inp.generationPos !== 2 && a.char !== gen.char) continue;
    if (gen && inp.generationPos === 2 && b.char !== gen.char) continue;
    combos.push([a, b]);
  }
  for (const chars of combos) {
    const reasons: string[] = [];
    // 五行补益（30）
    let wx = 0;
    for (const c of chars) wx += inp.yong.includes(c.element) ? 15 : xi.includes(c.element) ? 10 : 4;
    wx = Math.min(30, wx);
    const els = chars.map((c) => c.element);
    if (els.some((e) => inp.yong.includes(e))) reasons.push(`含用神${inp.yong.join('')}，补益八字`);
    // 五格（30）
    const wg = wuge(sur, chars.map((c) => c.strokes));
    let wgScore = 0;
    for (const k of ['ren', 'di', 'zong'] as const) wgScore += wg.luck[k] === '吉' ? 8 : wg.luck[k] === '半吉' ? 4 : 0;
    wgScore += wg.sancai.luck === '吉' ? 6 : wg.sancai.luck === '平' ? 3 : 0;
    if (wg.luck.ren === '吉' && wg.luck.zong === '吉') reasons.push(`人格${wg.ren}、总格${wg.zong}皆吉`);
    // 音律（20）
    const tones = chars.map((c) => c.tone);
    let yl = 10;
    if (new Set(tones).size === tones.length) yl += 4;
    if ([1, 2].includes(tones[tones.length - 1])) yl += 4; else yl -= 2;
    if (chars.length === 2 && chars[0].pinyin.slice(-2) === chars[1].pinyin.slice(-2)) yl -= 4; // 同韵连读
    if (surTone) yl += 0;
    yl = Math.max(0, Math.min(20, yl));
    // 字义（20）
    let mn = 14;
    if (inp.preferChars?.some((p) => chars.some((c) => c.char === p))) { mn += 6; reasons.push('含偏好用字'); }
    const totalStrokes = chars.reduce((s, c) => s + c.strokes, 0);
    if (totalStrokes > 36) mn -= 4; // 笔画过繁不利书写
    const score = Math.round(wx + wgScore + yl + mn);
    res.push({ name: inp.surname + chars.map((c) => c.char).join(''), chars, score, breakdown: { wuxing: wx, wuge: wgScore, yinlv: yl, meaning: mn }, wuge: wg, reasons });
  }
  res.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  // 简单打散：避免前列全是同一首字
  const out: NameCandidate[] = [];
  const firstCount = new Map<string, number>();
  for (const r of res) {
    const f = r.chars[0].char;
    if ((firstCount.get(f) || 0) >= 2 && !gen) continue;
    firstCount.set(f, (firstCount.get(f) || 0) + 1);
    out.push(r);
    if (out.length >= (inp.limit || 30)) break;
  }
  return out;
}

/** 姓名测评 */
export function evaluateName(fullName: string, opts: { surnameLength?: 1 | 2; surnameStrokes?: number[]; givenStrokes?: number[]; yong?: Element[] } = {}) {
  const sl = opts.surnameLength || (SURNAME_STROKES[fullName.slice(0, 2)] && fullName.length >= 3 ? 2 : 1);
  const surname = fullName.slice(0, sl), given = fullName.slice(sl);
  const sur = surnameStrokes(surname, opts.surnameStrokes);
  const chars = [...given].map((c) => CHAR_MAP.get(c));
  const missing = [...given].filter((_, i) => !chars[i]);
  if (missing.length && !opts.givenStrokes) throw new Error(`字库暂未收录「${missing.join('')}」，请手动填写名字各字的康熙笔画`);
  const strokes = opts.givenStrokes || chars.map((c) => c!.strokes);
  const wg = wuge(sur, strokes);
  const els = chars.map((c) => c?.element).filter(Boolean) as Element[];
  const score = Math.round(
    (['ren', 'di', 'zong', 'wai', 'tian'] as const).reduce((s, k) => s + (wg.luck[k] === '吉' ? 12 : wg.luck[k] === '半吉' ? 7 : 2), 0) +
      (wg.sancai.luck === '吉' ? 20 : wg.sancai.luck === '平' ? 12 : 4) +
      (opts.yong ? (els.some((e) => opts.yong!.includes(e)) ? 20 : 8) : 14),
  );
  return { surname, given, chars: chars.map((c, i) => c || { char: given[i], strokes: strokes[i] }), wuge: wg, elements: els, score: Math.min(100, score) };
}
