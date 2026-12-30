// 把各类测算结果排成可打印的 HTML（纯函数，不依赖界面库）：手机端用它生成 PDF，也便于在电脑上测试。
import { annualFangwei, bazhai, burialYears, fangweiYearNow, fenjin, flyingStars, mountainOf, periodOf, shanshui, shuifa } from '@yijing/engine';
import { PAGE_PLAIN } from './plain';

type Tr = (k: string, p?: Record<string, any>) => string;
export type ReportReading = { label: string; text: string; model?: string };
export type ReportInput = {
  /** bazi / ziwei / liuyao / meihua / qimen / liuren / hehun / naming / evaluate / fengshui / yinzhai / compass / haoma / xiangxue / zeri / reading */
  kind: string;
  result?: any; insight?: any; input?: any;
  /** 副标题，如档案名 */
  who?: string;
  year?: number;
  /** 已生成的 AI 解读 */
  readings?: ReportReading[];
  /** 生成日期 YYYY-MM-DD */
  date: string;
};
/** t：界面文案；x：正文（繁体转换、英文取已有译文） */
export type ReportCtx = { t: Tr; x: (s: string) => string };

export const esc = (s: any) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));

export const REPORT_TITLE: Record<string, string> = {
  bazi: '八字命盘', ziwei: '紫微斗数命盘', liuyao: '六爻卦象', meihua: '梅花易数', qimen: '奇门遁甲', liuren: '大六壬', hehun: '合婚报告', naming: '起名报告', evaluate: '姓名测评',
  fengshui: '阳宅风水', yinzhai: '阴宅风水', compass: '风水罗盘', haoma: '号码吉凶', xiangxue: '相学', zeri: '择日结果', reading: 'AI 解读',
};
const PLAIN_KEY: Record<string, string> = { bazi: '命盘', ziwei: '紫微', liuyao: '卦象', meihua: '卦象', qimen: '三式', liuren: '三式', compass: '罗盘', evaluate: '起名', naming: '起名', hehun: '合婚', xiangxue: '相学' };

/** 文件名：去掉手机文件系统不认的符号 */
export const reportFileName = (kind: string, date: string, who = '') => ['观易', REPORT_TITLE[kind] || '报告', who.replace(/[\s\\/:*?"'<>|.,%#&()]+/g, '').slice(0, 12), date].filter(Boolean).join('_') + '.pdf';

const CSS = `
  @page { margin: 14mm 12mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", serif; color: #2b3440; font-size: 11pt; margin: 0; overflow-wrap: anywhere; }
  h1 { font-size: 19pt; margin: 0 0 4px; } h2 { font-size: 14pt; margin: 18px 0 6px; padding-bottom: 3px; border-bottom: 1px solid #d3dadb; page-break-after: avoid; }
  h3 { font-size: 12pt; margin: 9px 0 2px; page-break-after: avoid; } h3 small { font-weight: 400; color: #5d6873; margin-left: 8px; font-size: 9pt; }
  h4 { font-size: 10pt; margin: 6px 0 2px; color: #5d6873; page-break-after: avoid; } p { margin: 3px 0; line-height: 1.55; } ul, ol { margin: 3px 0; padding-left: 28px; } li { line-height: 1.55; }
  .soft { color: #5d6873; font-size: 9pt; } .blk { page-break-inside: avoid; } .good { color: #86680f; } .bad { color: #b5302a; }
  .plain { background: #f2f4f3; border-left: 3px solid #2e5e6e; padding: 7px 10px; margin: 8px 0; page-break-inside: avoid; }
  table.t { width: 100%; border-collapse: collapse; margin: 6px 0; font-size: 10pt; } .t th, .t td { border: 1px solid #d3dadb; padding: 4px 6px; text-align: left; vertical-align: top; } .t th { background: #f2f4f3; font-weight: 600; } .t tr { page-break-inside: avoid; }
  table.t:not(.c) td:first-child { white-space: nowrap; } .nw { white-space: nowrap; }
  table.c { table-layout: fixed; page-break-inside: avoid; } .c td, .c th { text-align: center; } .big { font-size: 20pt; font-weight: 700; line-height: 1.2; }
  .nine td { width: 33.33%; height: 74px; text-align: center; vertical-align: middle; } .nine b { font-size: 13pt; }
  .el木 { color: #4e7d5b; } .el火 { color: #b5302a; } .el土 { color: #9a6b3e; } .el金 { color: #8a7d3c; } .el水 { color: #2b4a6b; }
  .gua { display: inline-block; text-align: center; margin: 4px 26px 4px 0; vertical-align: top; } .ph { display: inline-block; width: 31%; margin: 0 1.5% 10px 0; vertical-align: top; page-break-inside: avoid; } .ph img { width: 100%; }
  .foot0 { margin-top: 16px; padding-top: 6px; border-top: 1px solid #d3dadb; }
`;

export function docHtml(o: { title: string; sub?: string; body: string; css?: string; t: Tr }) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(o.title)}</title><style>${CSS}${o.css || ''}</style></head><body>
<h1>${esc(o.title)}</h1>${o.sub ? `<p class="soft">${o.sub}</p>` : ''}
${o.body}
<p class="soft foot0">${esc(o.t('断语为传统命理的文本演绎，仅供参考，不构成预测或医疗、投资建议。'))}</p>
</body></html>`;
}

/** AI 解读正文（Markdown 子集）转 HTML */
export function mdHtml(text: string) {
  const inline = (s: string) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((s) => {
    const h = s.match(/^(#{1,6})\s+(.*)$/);
    if (h) return h[1].length <= 2 ? `<h3>${inline(h[2])}</h3>` : `<h4>${inline(h[2])}</h4>`;
    if (/^([-*_])\1{2,}$/.test(s)) return '';
    if (s.startsWith('> ')) return `<p class="soft">${inline(s.slice(2))}</p>`;
    if (/^[-*] /.test(s)) return `<p>· ${inline(s.slice(2))}</p>`;
    return `<p>${inline(s)}</p>`;
  }).join('');
}

export function readingsHtml(rs: ReportReading[] | undefined, t: Tr) {
  return (rs || []).filter((r) => r.text.trim()).map((r) => `<h2>${esc(t(r.label))}</h2>${mdHtml(r.text)}<p class="soft">${esc(t('AI 生成'))}${r.model ? ` · ${esc(r.model)}` : ''}</p>`).join('');
}

export function reportHtml(r: ReportInput, ctx: ReportCtx): string {
  const { t, x } = ctx;
  const T = (s: any) => esc(t(String(s ?? '')));
  const X = (s: any) => esc(x(String(s ?? '')));
  const p = (h: string, cls = '') => (h ? `<p${cls ? ` class="${cls}"` : ''}>${h}</p>` : '');
  const h2 = (s: string) => `<h2>${T(s)}</h2>`;
  const ul = (a?: any[]) => (a?.length ? `<ul>${a.map((s) => `<li>${X(s)}</li>`).join('')}</ul>` : '');
  const tone = (l?: string) => (/^(大?吉|优|良|good)$/.test(l || '') ? 'good' : /^(大?凶|差|注意|bad)$/.test(l || '') ? 'bad' : '');
  const table = (head: string[], rows: string[][], cls = '') => (rows.length ? `<table class="t ${cls}">${head.length ? `<thead><tr>${head.map((s) => `<th>${T(s)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map((c) => `<tr>${c.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '');
  const nine = (cell: (palace: string) => string) => `<table class="t c nine">${[['巽', '离', '坤'], ['震', '中', '兑'], ['艮', '坎', '乾']].map((row) => `<tr>${row.map((q) => `<td>${cell(q)}</td>`).join('')}</tr>`).join('')}</table>`;
  const sc = (s: any) => table(['综合', '事业', '财运', '感情', '健康'], [[s.overall, s.career, s.wealth, s.love, s.health].map(esc)], 'c');

  const insight = (ins: any, title = '吉凶一览') => {
    if (!ins) return '';
    const list = (a: any[], cls: string) => (a?.length ? `<ul>${a.map((g) => `<li><b class="${cls}">${T(g.aspect)}</b>　${X(g.text)}</li>`).join('')}</ul>` : p(T('暂无明显不利因素。'), 'soft'));
    return `${h2(title)}${p(X(ins.summary))}
      ${ins.good?.length ? `<h3 class="good">${T('有利')}（${ins.good.length}）</h3>${list(ins.good, 'good')}` : ''}
      <h3 class="bad">${T('不利')}（${ins.bad?.length || 0}）</h3>${list(ins.bad || [], 'bad')}
      ${ins.plan?.length ? h2('趋吉避凶方案') + ins.plan.map((q: any) => `<div class="blk"><h3>${X(q.risk)}<small>${T('风险')}${T(q.severity)}</small></h3>${p(`${T('原因')}：${X(q.why)}`, 'soft')}<ol>${q.actions.map((a: string) => `<li>${X(a)}</li>`).join('')}</ol>${q.timing ? p(`<b>${T('时间')}</b>　${X(q.timing)}`) : ''}${q.avoid?.length ? p(`<b>${T('避免')}</b>　${X(q.avoid.join('；'))}`) : ''}</div>`).join('') : ''}
      ${ins.general?.length ? `<h3>${T('日常调和')}</h3>${ul(ins.general)}` : ''}
      ${ins.derivation?.length ? h2('推演过程') + table(['步骤', '结果', '依据'], ins.derivation.map((d: any) => [T(d.step), X(d.result), `<span class="soft">${X(d.basis)}</span>`])) : ''}`;
  };

  // ---- 飞星、八宅、山水、当年方位（阳宅 / 阴宅 / 罗盘共用） ----
  const stars = (fs: any) => `<h2>${X(fs.periodName)} · ${T(fs.pattern)}</h2>
    ${(fs.patterns || []).map((q: any) => p(`<b class="${tone(q.tone)}">${T(q.name)}</b>　${X(q.text)}`)).join('')}
    ${p(T('每格左上为山星，右上为向星，中间大字为运星，下面是当年飞星。上方为南。'), 'soft')}
    ${nine((q) => { const f = fs.chart.find((c: any) => c.palace === q); return f ? `<div style="display:flex;justify-content:space-between"><span>${f.shan}</span><span class="bad">${f.xiang}</span></div><b class="${tone(f.advice?.level)}">${f.yun}</b><div class="soft">${T(f.direction)}${f.annual ? ` · ${f.annual}` : ''}</div>` : ''; })}
    ${fs.annualAlerts?.length ? `<h3 class="bad">${T('今年需留意')}</h3>${ul(fs.annualAlerts)}` : ''}
    ${fs.chart.filter((f: any) => f.advice?.tips?.length).map((f: any) => `<div class="blk"><h3>${T(f.direction)}<small class="${tone(f.advice.level)}">${T(f.advice.level)}</small></h3>${ul(f.advice.tips)}</div>`).join('')}`;
  const house = (bz: any) => `<h2>${X(bz.houseGua)} · ${T(bz.houseGroup)}</h2>${bz.match ? p(X(bz.match)) : ''}
    ${table(['方位', '游年星', '吉凶', '说明'], bz.directions.map((d: any) => [T(d.direction), `${T(d.star)}${d.personalStar ? ` / ${T(d.personalStar)}` : ''}`, `<span class="${tone(d.luck)}">${T(d.luck)}</span>`, X(d.desc)]))}`;
  const land = (deg: number, year: number, exitM?: string, fromM?: string) => {
    const s: any = shanshui(deg), w: any = exitM ? shuifa(deg, exitM, fromM || undefined) : null, a: any = annualFangwei(year, deg);
    return `${h2('山水水口')}
      ${table(['位置', '山', '方位', '怎么看'], s.positions.map((q: any) => [T(q.label), X(q.name), T(q.direction), X(q.note)]))}
      ${w ? p(`<b>${T('水口')} ${X(exitM)}${fromM ? ` · ${T('来水')} ${X(fromM)}` : ''} · ${T(w.ju)}${T('局')}</b>　<span class="${tone(w.conclusionTone)}">${X(w.conclusion)}</span>`)
        + (w.xiang ? p(`<b class="${tone(w.xiang.tone)}">${X(w.xiang.name)}</b>　${X(w.xiang.text)}`) : '')
        + w.checks.map((c: any) => p(`<b class="${tone(c.tone)}">${T(c.label)}</b>　${X(c.text)}`)).join('')
        : `${p(`${T('适合此向的水口')}：${X(s.suggested.join('、') || '—')}`)}${p(T('还没有测水口；测出水口后，这里会给出收水、出煞的结论。'), 'soft')}`}
      ${p(X(s.basis), 'soft')}
      <h2>${year} ${X(a.ganzhi)} ${T('当年吉凶方位')}</h2>
      ${p(`${T('太岁')} ${X(a.taisui)} · ${T('岁破')} ${X(a.suipo)} · ${T('三煞')} ${T(a.sansha.dir)}（${X(a.sansha.mountains.join(''))}） · ${T('灸退')} ${X(a.jiutui)}`)}
      ${table(['方位', '飞星', '吉凶', '动土', '建议'], a.palaces.map((q: any) => [`${T(q.direction)}${q.tags.length ? `<br><span class="soft">${q.tags.map(T).join(' ')}</span>` : ''}`, T(q.starName), `<span class="${tone(q.tone)}">${T(q.tone)}</span>`, T(q.dongtu ? '可' : '忌'), X(q.advice)]))}`;
  };

  const HEXA = (h: any, moving: number[] = []) => {
    const rows = h.lines.map((l: number, i: number) => {
      const y = 78 - i * 14;
      return `${l ? `<rect x="0" y="${y}" width="86" height="7"/>` : `<rect x="0" y="${y}" width="37" height="7"/><rect x="49" y="${y}" width="37" height="7"/>`}${moving.includes(i + 1) ? `<text x="92" y="${y + 9}" font-size="13" fill="#b5302a">${l ? '○' : '×'}</text>` : ''}`;
    }).join('');
    return `<svg width="108" height="88" viewBox="0 0 108 88" fill="#2b3440">${rows}</svg>`;
  };
  const guas = (o: any, moving: number[]) => `<div class="blk">${([['本卦', o.main, moving], ['互卦', o.hu, []], ['变卦', o.changed, []]] as [string, any, number[]][]).filter(([, h]) => h).map(([l, h, m]) => `<div class="gua">${HEXA(h, m)}<div><b>${X(h.fullName)}</b></div><div class="soft">${T(l)}</div></div>`).join('')}</div>
    ${p(`<b>${X(o.main.name)}</b>：${X(o.main.judgment)}`)}${o.changed ? p(`<b>${X(o.changed.name)}</b>：${X(o.changed.judgment)}`) : ''}`;

  const nameEval = (o: any) => {
    const all = [...(o.surnameChars || []), ...(o.chars || [])];
    const PART: [string, string][] = [['bazi', '八字补益'], ['shuli', '五格数理'], ['sancai', '三才配置'], ['yinlv', '音律'], ['xingyi', '字形字义']];
    const GE: [string, string][] = [['tian', '天格'], ['ren', '人格'], ['di', '地格'], ['wai', '外格'], ['zong', '总格']];
    const notes = (l: string, a: any[]) => (a?.length ? `<h3>${T(l)}</h3>${a.map((n) => p(`<span class="${tone(n.tone)}">${n.tone === 'good' ? '✓' : n.tone === 'bad' ? '✗' : '·'}</span> ${X(n.text)}`)).join('')}` : '');
    return `<p><span class="big">${esc(o.surname + o.given)}</span>　${o.score} ${T('分')} · <span class="${tone(o.grade)}">${T(o.grade)}</span></p>
      ${table(PART.map((q) => q[1]), [PART.map(([k]) => (o.parts[k] === null ? '—' : `${o.parts[k]}/${o.max[k]}`))], 'c')}
      ${table(['字', '读音', '笔画', '五行', '字义'], all.map((c: any) => [`<b>${esc(c.char)}</b>${c.trad !== c.char ? `（${esc(c.trad)}）` : ''}`, esc(c.mark), esc(c.kangxi), T(c.element), X(c.meaning)]))}
      ${table(['五格', '数', '数理', '吉凶'], GE.map(([k, l]) => [T(l), esc(o.wuge[k]), X(o.wuge.info[k].title), `<span class="${tone(o.wuge.luck[k])}">${T(o.wuge.luck[k])}</span>`]))}
      ${p(`${T('三才')} ${X(o.wuge.sancai.text)}（<span class="${tone(o.wuge.sancai.luck)}">${T(o.wuge.sancai.luck)}</span>）`)}
      ${notes('八字补益', o.notes.bazi)}${notes('音律', o.notes.yinlv)}${notes('字形与字义', o.notes.xingyi)}
      ${o.suggestions?.length ? `<h3>${T('建议')}</h3>${ul(o.suggestions)}` : ''}`;
  };

  const o = r.result;
  const B: Record<string, () => string> = {
    bazi: () => {
      const c = o.chart, an = o.analysis, ln = o.liunian, rm = o.remedy;
      const row = (l: string, f: (q: any) => string) => [T(l), ...c.pillars.map(f)];
      return `${p(`${T('公历')} ${esc(c.solar.text)}${c.trueSolar ? ` · ${T('真太阳时')} ${esc(c.trueSolar.text)}` : ''}<br>${T('农历')} ${X(c.lunar.text)} · ${T(c.gender === 'male' ? '乾造' : '坤造')}`, 'soft')}
        ${table(['', ...c.pillars.map((q: any) => q.label)], [
          row('十神', (q) => X(q.stemTenGod)), row('天干', (q) => `<span class="big el${q.stemElement}">${X(q.stemName)}</span>`), row('地支', (q) => `<span class="big el${q.branchElement}">${X(q.branchName)}</span>`),
          row('藏干', (q) => q.hidden.map((h: any) => `${X(h.name)} ${X(h.tenGod)}`).join('<br>')), row('纳音', (q) => X(q.nayin)), row('地势', (q) => X(q.stage)), row('神煞', (q) => q.shensha.map(X).join('<br>') || '—'),
        ], 'c')}
        <h2>${T('日主旺衰')}：${X(an.strength.level)}</h2>${ul(an.strength.basis)}
        ${p(`<b>${T('格局')}</b>：${X(an.geju.name)}　<span class="soft">${X(an.geju.basis)}</span>`)}
        <h3>${T('喜用神')}</h3>${p(X(an.yongshen.summary))}${an.yongshen.methods.map((m: any) => p(`<b>${T(m.method)}</b>　${X(m.basis)}`)).join('')}
        ${p(an.elements.map((e: any) => `${T(e.element)} ${e.percent}%`).join(' · '), 'soft')}
        ${h2('性格')}${p(X(an.personality.keywords.join(' · ')), 'soft')}
        ${an.personality.strengths ? p(`<b class="good">${T('长处')}</b>　${X(an.personality.strengths.join('；'))}`) : ''}${an.personality.cautions ? p(`<b class="bad">${T('需留意')}</b>　${X(an.personality.cautions.join('；'))}`) : ''}
        ${(an.personality.items || []).map((i: any) => `<div class="blk"><h3>${T(i.title)}</h3>${p(X(i.text))}</div>`).join('')}
        ${an.liuqin ? h2('六亲') + an.liuqin.map((q: any) => `<div class="blk"><h3>${T(q.title)}<small>${X(q.star)}</small></h3>${p(X(q.text))}</div>`).join('') : ''}
        ${an.health ? `${h2('五行与健康')}${p(X(an.health.summary + an.health.seasons))}${an.health.focus.map((h: any) => p(X(h.text)) + p(`${T('养护')}：${X(h.care)}`, 'soft')).join('')}${p(T(an.health.disclaimer), 'soft')}` : ''}
        ${h2('大运')}${p(X(c.qiyun.text), 'soft')}
        ${table(['岁数', '年份', '大运', '综合', '阶段'], c.dayun.map((d: any, i: number) => [`${d.startAge}–${d.endAge}`, `${d.startYear}–${d.endYear}`, `<b>${X(d.name)}</b>`, esc(an.dayunScores?.[i]?.overall ?? ''), T(an.dayunScores?.[i]?.phase || '')]))}
        <h2>${ln.year} ${X(ln.ganzhi)}（${ln.age}${T('岁')}）</h2>${sc(ln)}${ul(ln.notes)}
        ${o.liuyue?.length ? `<h3>${T('流月')}</h3>${table(['月份', '起', '综合', '提示'], o.liuyue.map((m: any) => [X(m.ganzhi), esc(m.startDate.slice(5)), esc(m.overall), m.tags.map(T).join(' ')]))}` : ''}
        ${rm ? `<h2>${rm.rolling ? T('未来 12 个月趋吉避凶要点') : `${rm.year}${T('年趋吉避凶要点')}`}</h2>
          ${rm.clash ? p(X(rm.clash), 'bad') : ''}
          ${p(`<b class="good">${T('较顺的月份')}</b>　${rm.goodMonths.map((m: any) => `${X(m.name)} ${esc(m.from.slice(2))}～${esc(m.to.slice(5))}`).join('；')}`)}
          ${p(`<b class="bad">${T('需谨慎的月份')}</b>　${rm.cautionMonths.map((m: any) => `${X(m.name)} ${esc(m.from.slice(2))}～${esc(m.to.slice(5))}`).join('；')}`)}
          ${p(`${T('宜用方位')}：${X(rm.use.directions.join('、'))}；${T('颜色')}：${X(rm.use.colors.join('、'))}；${T('数字')}：${esc(rm.use.numbers.join('、'))}`)}${p(`${T('贵人生肖')}：${X(rm.guiren.join('、'))}`)}` : ''}
        ${insight(r.insight, '吉凶一览')}`;
    },
    liuyao: () => `${p(`${X(o.time.yearGz)} ${X(o.time.monthGz)} ${X(o.time.dayGz)} ${X(o.time.hourGz)} · ${T('旬空')} ${X(o.kongwang.join(''))}`, 'soft')}${guas(o, o.movingPositions)}
      ${p(`<b>${T('用神')}</b>：${X(o.yongshen.note)}`)}
      ${table(['六神', '六亲', '爻', '世应', '变爻', '旺衰'], [...o.lines].reverse().map((l: any) => [X(l.liushen), X(l.liuqin + l.ganzhi), `<span class="${l.moving ? 'bad' : ''}">${l.yang ? '━━━' : '━　━'}${l.moving ? (l.yang ? ' ○' : ' ×') : ''}</span>`, l.shi ? T('世') : l.ying ? T('应') : '', l.changed ? `${X(l.changed.ganzhi)}（${X(l.changed.relation)}）` : '', `${X(l.strength)}${l.kong ? ` ${T('空')}` : ''}`]))}
      ${o.judgement ? `<h2>${T('断卦要点')} · ${T(o.judgement.verdict)}</h2>${p(X(o.judgement.summary))}${o.judgement.points.map((q: any) => p(`<b class="${tone(q.tone)}">${T(q.title)}</b>　${X(q.text)}`)).join('')}${p(`<b>${T('应期参考')}</b>　${X(o.judgement.yingqi)}`)}${o.judgement.yingqiDates?.length ? p(`${T('最近对应日期')}：${o.judgement.yingqiDates.map((d: any) => `${X(d.label)} ${esc(d.date)}`).join('、')}`, 'soft') : ''}` : ''}${insight(r.insight)}`,
    meihua: () => `${guas(o, [o.movingLine])}<h2>${T('体用')}：${X(o.relation)} · ${T(o.verdict)}</h2>${p(X(o.explanation))}${table(['阶段', '卦', '关系'], o.stages.map((s: any) => [T(s.stage), X(s.hexagram), X(s.relation)]))}${o.yingqi ? p(`<b>${T('应期参考')}</b>　${X(o.yingqi)}`) : ''}${o.xiang ? p(`${T('体卦')}${X(o.xiang.ti.trigram)}：${X(o.xiang.ti.people)}；${X(o.xiang.ti.body)}<br>${T('用卦')}${X(o.xiang.yong.trigram)}：${X(o.xiang.yong.people)}；${X(o.xiang.yong.things)}`, 'soft') : ''}${insight(r.insight)}`,
    qimen: () => {
      const NO: Record<string, number> = { 坎: 1, 坤: 2, 震: 3, 巽: 4, 中: 5, 乾: 6, 兑: 7, 艮: 8, 离: 9 };
      return `${p(`${X(o.ganzhi.day)}${T('日')} ${X(o.ganzhi.hour)}${T('时')} · ${X(o.juName)} · ${T('值符')}${X(o.zhiFu)} · ${T('值使')}${X(o.zhiShi)}`)}
        ${nine((k) => { const q = o.palaces.find((z: any) => z.palace === NO[k]); return !q ? '' : k === '中' ? `<b>${X(q.earth)}</b>` : `<div class="soft">${T(q.god)}</div><div class="${tone(q.luck)}">${T(q.star)} ${X(q.heaven)}</div><div class="${tone(q.luck)}">${T(q.gate)} ${X(q.earth)}</div><div class="soft">${T(q.direction)}${q.kong ? ` ${T('空')}` : ''}${q.horse ? ` ${T('马')}` : ''}</div>`; })}
        ${o.advice ? p(X(o.advice.note)) + p(`<b class="good">${T('吉方')}</b>：${o.advice.goodDirections.map(T).join('、') || '—'}　<b class="bad">${T('凶方')}</b>：${(o.advice.badDirections || []).map(T).join('、') || '—'}`) : ''}${insight(r.insight)}`;
    },
    liuren: () => `${p(`${X(o.dayGz)}${T('日')} ${X(o.hourGz)}${T('时')} · ${T('月将')}${X(o.yueJiang.branch)} · ${T(o.method)}`)}<h3>${T('四课')}</h3>${table([], [[...o.ke].reverse().map((k: any) => `<b>${X(k.upperName)}</b><br>${X(k.lowerLabel)}`)], 'c')}
      <h3>${T('三传')}</h3>${table(['', '支', '六亲', '天将'], o.sanchuan.map((s: any) => [T(s.pos), `${X(s.branch)}${s.kong ? ` ${T('空')}` : ''}`, T(s.liuqin), T(s.jiang)]))}${p(X(o.methodNote), 'soft')}${insight(r.insight)}`,
    hehun: () => `${o.persons?.length ? table(['', '四柱', '喜用神'], o.persons.map((q: any) => [`<b>${esc(q.name)}</b>`, X(q.pillars.join(' ')), X(q.yongshen)])) : ''}
      <p><span class="big">${o.total}</span> / 100 · ${T(o.level)}</p>${table(['项目', '得分', '说明'], o.items.map((i: any) => [T(i.title), `<span class="nw">${i.score}/${i.max}</span>`, `${X(i.detail)}${i.basis ? `<br><span class="soft">${X(i.basis)}</span>` : ''}`]))}${ul(o.advice)}
      ${o.years && (o.years.good.length || o.years.avoid.length) ? `<h2>${T(o.mode === 'partner' ? '宜启动合作的年份' : '宜成婚的年份')}</h2>${table(['年份', '', '原因'], [...o.years.good.map((y: any) => [`${y.year} ${X(y.ganzhi)}`, `<b class="good">${T('宜')}</b>`, X(y.reasons.filter((s: string) => !/冲/.test(s)).join('；'))]), ...o.years.avoid.map((y: any) => [`${y.year} ${X(y.ganzhi)}`, `<b class="bad">${T('避')}</b>`, X(y.reasons.filter((s: string) => /冲/.test(s)).join('；'))])])}` : ''}${insight(r.insight, '相处吉凶')}`,
    evaluate: () => nameEval(o),
    naming: () => `${o.yongshen ? p(X(o.yongshen.summary)) : ''}${o.current ? h2('现名测评') + nameEval(o.current) : ''}${h2('推荐的名字')}${o.names.map((n: any) => `<div class="blk"><h3>${esc(n.name)}<small>${n.score} ${T('分')}${n.report?.grade ? ` · ${T(n.report.grade)}` : ''}</small></h3>${n.chars.map((c: any) => p(`<b>${esc(c.char)}</b>（${esc(c.mark || `${c.pinyin}${c.tone}`)} · ${T(c.element)} · ${c.strokes}${T('画')}）${X(c.meaning)}`)).join('')}${p(X(n.reasons.join('；')), 'soft')}</div>`).join('')}${insight(r.insight)}`,
    fengshui: () => `${p(`${T('坐')}${X(o.bazhai.sitting.name)}${T('向')}${X(o.bazhai.facing.name)}（${Number(o.facingDeg).toFixed(1)}°）`)}${o.rooms?.length ? table(['房间', '方位'], o.rooms.map((q: any) => [esc(q.name), T(q.palace)])) : ''}${o.observations?.length || o.shaQi?.length ? `<h3>${T('识别到的环境')}</h3>${ul([...(o.observations || []), ...(o.shaQi || []).map((q: any) => `${q.type} ${q.detail || ''}`)])}` : ''}
      ${house(o.bazhai)}${stars(o.flyingStars)}${insight(r.insight)}${land(o.facingDeg, r.year || fangweiYearNow())}`,
    yinzhai: () => {
      const f: any = fenjin(o.facingDeg, o.deceasedBirthYear || undefined);
      const ph = (o.photos || []).filter((q: any) => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(q.thumb || ''));
      return `${p(`${T('坐')}${X(o.sitting.name)}${T('向')}${X(o.facing.name)}（${Number(o.facingDeg).toFixed(1)}°） · ${o.ju ? `${T(o.ju)}${T('局')}` : T('未定局')} · ${X(o.flyingStars.periodName)} ${T(o.flyingStars.pattern)}`)}
        ${insight(r.insight)}${land(o.facingDeg, o.year, o.waterExit, o.waterFrom)}
        ${h2('分金')}${table(['分金', '纳音', '向度', '类别', '与亡者'], f.slots.map((s: any) => [`<b class="${s.good ? 'good' : ''}">${X(s.ganzhi)}</b>`, X(s.nayin), `${s.facingFrom}°–${s.facingTo}°`, T(s.kind), s.rel ? X(s.rel.text) : '—']))}${p(X(f.note), 'soft')}
        <h3>${T('近年宜忌')}</h3>${table(['年份', '', '原因'], burialYears(o.facingDeg, o.year, 8, o.deceasedBirthYear || undefined).map((y: any) => [`${y.year} ${X(y.ganzhi)}`, `<b class="${y.ok ? 'good' : 'bad'}">${T(y.ok ? '可用' : '宜避')}</b>`, X([...y.bad, ...y.good].join('；') || '—')]))}
        ${stars(o.flyingStars)}
        ${ph.length ? h2('实景照片') + ph.map((q: any) => `<div class="ph"><img src="${q.thumb}"><div class="soft">${X(q.mountain || '')}${q.deg !== undefined ? ` ${Number(q.deg).toFixed(1)}°` : ''} ${(q.observations || []).map(X).join('；')}</div></div>`).join('') : ''}`;
    },
    compass: () => {
      const y = r.year || fangweiYearNow(), sit = (o.facingDeg + 180) % 360;
      return `${p(`${T('坐')}${X(mountainOf(sit).name)}${T('向')}${X(mountainOf(o.facingDeg).name)}（${Number(o.facingDeg).toFixed(1)}°）`)}${house(bazhai(sit, o.gua ? { gua: o.gua } : undefined))}${land(o.facingDeg, y, o.exitM, o.fromM)}${stars(flyingStars(sit, o.period || periodOf(y), y, !!o.replacement))}`;
    },
    haoma: () => `<p><span class="big">${esc(o.raw)}</span>　${o.score} ${T('分')} · ${T(o.level)}</p>${table(['数字', '磁场', '吉凶'], o.pairs.map((q: any) => [esc(q.pair), T(q.star), `<span class="${tone(q.luck)}">${T(q.luck)}</span>`]))}${p(T(o.tail.text))}${o.owner ? p(`${T('喜用数字')} ${esc(o.owner.lucky.join(' '))} · ${T('忌')} ${esc(o.owner.unlucky.join(' ')) || T('无')}`) : ''}${p(`${T('尾四位数理')}：${T('余')} ${o.shuli.value}，${T(o.shuli.luck)}`)}${insight(r.insight)}`,
    xiangxue: () => `${table(['部位', '特征', '解读'], o.items.map((i: any) => [T(i.label), T(i.value), X(i.reading)]))}${p(X(o.disclaimer), 'soft')}${insight(r.insight, '优势与需留意')}`,
    zeri: () => table(['日期', '农历', '日柱', '理由'], o.days.map((d: any) => [esc(d.date), X(d.lunar), X(d.dayGz), X(d.reasons.join('；'))])),
    reading: () => '',
  };
  const plain = PAGE_PLAIN[PLAIN_KEY[r.kind] || REPORT_TITLE[r.kind]];
  const body = (B[r.kind] || (() => insight(r.insight)))();
  const q = r.input?.question || o?.question;
  const sub = [r.who ? `<b>${esc(r.who)}</b>` : '', `${T('生成日期')} ${esc(r.date)}`].filter(Boolean).join(' · ');
  return docHtml({
    title: t(REPORT_TITLE[r.kind] || '报告') + (r.kind === 'zeri' && r.input?.event ? ` · ${t(r.input.event)}` : ''), sub, t,
    body: `${q ? p(`<b>${T('所问')}</b>：${esc(q)}`) : ''}${plain ? `<div class="plain"><b>${T('这页是看什么的')}</b>　${X(plain.what)}</div>` : ''}${body}${readingsHtml(r.readings, t)}`,
  });
}
