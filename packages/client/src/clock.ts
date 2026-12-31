/** 解析手写的钟点：8:30、08：30、0830、8点半、晚上8点、下午3:15。写错返回 null */
export function parseClock(v: string): [number, number] | null {
  let x = v.trim().replace(/\s+/g, '').replace(/[：.]/g, ':');
  const pm = /^(下午|晚上|晚|傍晚|pm)/i.test(x) || /pm$/i.test(x), noon = /^中午/.test(x), am = /^(凌晨|早上|早|上午|am)/i.test(x) || /am$/i.test(x);
  x = x.replace(/^(下午|晚上|晚|傍晚|中午|凌晨|早上|早|上午|am|pm)/i, '').replace(/(am|pm)$/i, '').replace(/[点點时時]半$/, ':30').replace(/[点點时時]/, ':').replace(/分$/, '');
  const m = x.match(/^(\d{1,2}):(\d{1,2})?$/) || x.match(/^(\d{1,2}?)(\d{2})?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const mi = Number(m[2] || 0);
  if (pm && h < 12) h += 12;
  if (noon && h < 3) h += 12;
  if (am && h === 12) h = 0;
  return h <= 23 && mi <= 59 ? [h, mi] : null;
}
/** 解析年月日三个数字；公历会检查这一天是否存在（如 2 月 30 日） */
export function validYmd(y: number, m: number, d: number, lunar = false): boolean {
  if (![y, m, d].every(Number.isInteger) || m < 1 || m > 12 || d < 1) return false;
  return d <= (lunar ? 30 : new Date(Date.UTC(y, m, 0)).getUTCDate());
}
