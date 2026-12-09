// 紫微十三维断语：按本盘星曜、庙陷、四化、性别、辅煞取出对应段落
// 文字提炼自「紫微斗数开源解读数据集 v4.0」（CC BY 4.0，作者 王多鱼AI，https://github.com/Renhuai123/ziwei-doushu）
// 已去掉数据集中引用的倪海厦原话（不在该数据集授权范围内）；生成脚本见 scripts/build-ziwei-texts.mts
import DATA from './ziwei-texts.data';

export const ZIWEI_TEXT_SOURCE = '本项目使用了 紫微斗数开源解读数据集 v4.0（674,976 张命盘 × 13 维） 来源：https://github.com/Renhuai123/ziwei-doushu 作者：王多鱼AI（CC BY 4.0；已删去其中引用的倪海厦原话）';

/** 十三个主题与所看的宫位 */
export const ZIWEI_TOPICS: { key: string; label: string; palace: string }[] = [
  { key: 'overview', label: '命格总览', palace: '命宫' }, { key: 'personality', label: '性格', palace: '命宫' },
  { key: 'love', label: '感情婚姻', palace: '夫妻' }, { key: 'career', label: '事业', palace: '官禄' }, { key: 'wealth', label: '财运', palace: '财帛' },
  { key: 'health', label: '健康', palace: '疾厄' }, { key: 'family', label: '兄弟合伙', palace: '兄弟' }, { key: 'children', label: '子女', palace: '子女' },
  { key: 'move', label: '迁移外出', palace: '迁移' }, { key: 'friends', label: '人际', palace: '交友' }, { key: 'home', label: '田宅', palace: '田宅' },
  { key: 'spirit', label: '福德', palace: '福德' }, { key: 'parents', label: '父母', palace: '父母' },
];
/** 段落栏目，按显示顺序 */
export const ZIWEI_SECTIONS = ['总览', '定调', '论断', '双星', '依据', '四化', '辅曜', '细看', '提醒', '出处'] as const;
export const ZIWEI_SECTION_LABEL: Record<string, string> = { 总览: '总览', 定调: '一句话定调', 论断: '核心论断', 双星: '双星同宫', 依据: '命盘依据', 四化: '四化', 辅曜: '辅星煞星', 细看: '针对本盘', 提醒: '风险提醒', 出处: '经典出处' };

const SHA = ['擎羊', '陀罗', '火星', '铃星', '地空', '地劫'];
const TOPIC_RISK: Record<string, string> = { overview: '命格总览', personality: '性格特质', love: '感情婚姻', career: '事业职业', wealth: '财富运势', health: '健康状况', family: '兄弟合伙', children: '子女缘分', move: '迁移外出', friends: '人际贵人', home: '田宅不动产', spirit: '精神福德', parents: '父母长辈' };

/** 取段所用的键：主星组合（空宫借对宫，记 *）、地支、四化、性别 */
export function textKeys(z: any, topic: string) {
  const T = ZIWEI_TOPICS.find((t) => t.key === topic)!;
  const p = z.palaces.find((x: any) => x.name === T.palace);
  const opp = z.palaces[(p.branch + 6) % 12];
  let m = p.stars.filter((x: any) => x.type === '主星');
  const e = m.length ? '' : '*';
  if (e) m = opp.stars.filter((x: any) => x.type === '主星');
  const S = m.map((x: any) => x.name).join('+') + e, H = m.map((x: any) => x.hua || '').join(','), B = String(p.branch), G = z.gender[0];
  return { p, e, F: m[0]?.name || '', keys: { '-': '', F: m[0]?.name || '', S, SG: S + G, SB: S + B, SH: S + H, SBG: S + B + G, SHG: S + H + G, SBH: S + B + H, SBHG: S + B + H + G } as Record<string, string> };
}

/** 本盘可用的条件（某星在某宫、辅煞组合、夹宫、禄马等） */
export function textAtoms(z: any, topic: string) {
  const { p, e, F } = textKeys(z, topic); const g = z.gender[0];
  const A: string[] = [];
  for (const q of z.palaces) {
    for (const s of q.stars) { A.push(`${s.name}@${q.name}`); if (s.hua) A.push(s.name + s.hua + '@' + q.name); }
    if (q.isShen) { A.push('身@' + q.name); for (const s of q.stars) A.push('身+' + s.name); }
  }
  const has = (q: any, n: string) => q.stars.some((s: any) => s.name === n);
  const sf = p.sanfang.map((b: number) => z.palaces[b]);
  for (const q of z.palaces) for (const s of q.stars) if (s.hua) A.push(s.name + s.hua);
  const mains = p.stars.filter((s: any) => s.type === '主星').map((s: any) => s.name);
  for (const s of p.stars) {
    A.push(`F${F}+${s.name}`, `${s.name}${g}`);
    if (s.hua) A.push(s.hua, s.hua + g);
    if (s.type === '主星') A.push(`M${s.name}`); else for (const m of mains) A.push(`${m}+${s.name}`);
  }
  if (e) A.push('空宫', '空宫' + g);
  if (has(p, '文昌') || has(p, '文曲')) A.push('昌曲');
  if (has(p, '天魁') || has(p, '天钺')) A.push('魁钺');
  if (has(p, '左辅') !== has(p, '右弼')) A.push('辅弼单');
  if (has(p, '左辅') && has(p, '右弼')) A.push('辅弼双');
  const sh = SHA.filter((x) => has(p, x));
  if (sh.length === 1) A.push('独煞' + sh[0]);
  if (sh.length) A.push('煞' + sh.join(''));
  const inSf = (fn: (s: any) => boolean) => sf.some((q: any) => q.stars.some(fn));
  const lu = inSf((s) => s.hua === '化禄'), lc = inSf((s) => s.name === '禄存'), ma = inSf((s) => s.name === '天马');
  if (lu && lc) A.push('双禄会'); if (lc && ma) A.push('禄存马会'); if ((lu || lc) && ma) A.push('禄马会');
  const mp = z.palaces.find((q: any) => has(q, '天马'));
  if (mp) {
    const k = [...['地空', '地劫'].filter((x) => has(mp, x)), ...['旬空', '截空'].filter((x) => mp.minor.includes(x))];
    if (k.length) A.push('马空' + k.join(''));
    if (has(mp, '禄存') || mp.stars.some((s: any) => s.hua === '化禄')) A.push('禄马同');
  }
  const L = z.palaces[(p.branch + 11) % 12], R = z.palaces[(p.branch + 1) % 12];
  for (const [a, b] of [['天魁', '天钺'], ['火星', '铃星'], ['左辅', '右弼'], ['文昌', '文曲'], ['地空', '地劫']]) if ((has(L, a) && has(R, b)) || (has(L, b) && has(R, a))) A.push(`夹${a}${b}`);
  for (const a of ['火星', '铃星']) {
    const q = z.palaces.find((x: any) => has(x, a));
    if (q && has(q, '贪狼')) A.push('贪同' + a);
    if (has(p, '贪狼') && inSf((s) => s.name === a)) A.push('贪会' + a);
  }
  return A;
}

/** 煞星聚集的提醒（按本盘计数生成，与数据集写法一致） */
function riskLines(z: any, topic: string, p: any) {
  const name = TOPIC_RISK[topic]; const out: string[] = [];
  const own = p.stars.filter((s: any) => SHA.includes(s.name)).map((s: any) => s.name);
  if (own.length >= 2) out.push(`本宫见多颗煞星【${own.join('、')}】聚集，${name}波折较大，宜防极端事件。`);
  const n = p.sanfang.reduce((a: number, b: number) => a + z.palaces[b].stars.filter((s: any) => SHA.includes(s.name)).length, 0);
  if (n >= 4) out.push(`三方四正煞星累计 ${n} 颗，整体阻力偏大，${name}进展宜慢宜稳，不可强求速成。`);
  return out;
}

export interface ZiweiTopicText { key: string; label: string; palace: string; sections: { key: string; label: string; lines: string[] }[] }

/** 按命盘取出十三维断语 */
export function ziweiTexts(z: any): { topics: ZiweiTopicText[]; source: string } {
  const { texts, rules } = DATA as { texts: string[]; rules: Record<string, [string, number, string, string][]> };
  const topics = ZIWEI_TOPICS.map((T) => {
    const { keys, p } = textKeys(z, T.key);
    const A = new Set(textAtoms(z, T.key));
    const by: Record<string, string[]> = {};
    const seen = new Set<string>();
    for (const [sec, ti, kt, v] of rules[T.key] || []) {
      const hit = kt === '@' ? A.has(v) : v.split('|').includes(keys[kt]);
      if (!hit || seen.has(texts[ti])) continue;
      seen.add(texts[ti]); (by[sec] ||= []).push(texts[ti]);
    }
    const risk = riskLines(z, T.key, p);
    if (risk.length) (by['提醒'] ||= []).push(...risk);
    return { key: T.key, label: T.label, palace: T.palace, sections: ZIWEI_SECTIONS.filter((s) => by[s]?.length).map((s) => ({ key: s, label: ZIWEI_SECTION_LABEL[s], lines: by[s] })) };
  });
  return { topics, source: ZIWEI_TEXT_SOURCE };
}

/** 给 AI 的精简版：每个主题只取定调与总览 */
export function ziweiTextBrief(z: any) {
  return ziweiTexts(z).topics.map((t) => ({ topic: t.label, palace: t.palace, gist: [...(t.sections.find((s) => s.key === '定调')?.lines || []), ...(t.sections.find((s) => s.key === '总览')?.lines || [])].join('') }));
}
