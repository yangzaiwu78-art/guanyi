// 生成 iCalendar（.ics）文件内容：全天事件，可导入手机或电脑日历（含提前提醒）
export interface IcsEvent { date: string; title: string; description?: string; remindDaysBefore?: number }
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\;');
const fold = (line: string) => { const out: string[] = []; let s = line; while (s.length > 70) { out.push(s.slice(0, 70)); s = ' ' + s.slice(70); } out.push(s); return out.join('\r\n'); };
export function buildIcs(events: IcsEvent[], calName = '观易'): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//yijing//guanyi//ZH', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(calName)}`];
  events.forEach((e, i) => {
    const d = e.date.replace(/-/g, '');
    const next = new Date(Date.UTC(+e.date.slice(0, 4), +e.date.slice(5, 7) - 1, +e.date.slice(8, 10) + 1)).toISOString().slice(0, 10).replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${d}-${i}-${Math.random().toString(36).slice(2, 8)}@guanyi`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`, fold(`SUMMARY:${esc(e.title)}`));
    if (e.description) lines.push(fold(`DESCRIPTION:${esc(e.description)}`));
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc(e.title)}`), `TRIGGER:-P${e.remindDaysBefore ?? 1}D`, 'END:VALARM', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
