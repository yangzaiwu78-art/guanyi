// 紫微命盘排成可打印的 HTML（纯函数，不依赖界面库，手机端用来生成 PDF）
import { docHtml, esc, readingsHtml, type ReportReading } from './report';

const BR = '子丑寅卯辰巳午未申酉戌亥';

type T = (k: string, p?: Record<string, any>) => string;

export function ziweiHtml(z: any, year: number, t: T, sel?: number, extra: { who?: string; date?: string; readings?: ReportReading[] } = {}) {
  const selB = sel ?? BR.indexOf(z.mingBranch);
  const selP = z.palaces[selB];
  const hua = (h?: string, pre = '') => (h ? `<i class="h h${esc(h.slice(1))}">${esc(pre ? t(pre) : '')}${esc(h.slice(1))}</i>` : '');
  const cell = (b: string) => {
    const p = z.palaces.find((x: any) => BR[x.branch] === b);
    if (!p) return '<td></td>';
    const main = p.stars.filter((s: any) => s.type === '主星');
    const other = p.stars.filter((s: any) => s.type !== '主星');
    const cls = [p.name === '命宫' ? 'ming' : '', p.liunianYear ? 'ln' : '', selP?.sanfang?.includes(p.branch) ? 'sf' : ''].join(' ');
    return `<td class="${cls}">
      <div class="main">${main.length ? main.map((s: any) => `<b>${esc(s.name)}<sub>${esc(s.brightness ? t(s.brightness) : '')}</sub>${hua(s.hua)}${hua(s.dxHua, '限')}${hua(s.lnHua, '流')}</b>`).join('<br>') : `<span class="soft">${esc(t('空宫'))}</span>`}</div>
      <div class="aux">${other.map((s: any) => `<span class="${s.type === '煞星' ? 'sha' : ''}">${esc(s.name)}${hua(s.hua)}${hua(s.dxHua, '限')}${hua(s.lnHua, '流')}</span>`).join(' ')}</div>
      ${p.flowStars?.length ? `<div class="flow">${p.flowStars.map((f: string) => esc(t(f))).join(' ')}</div>` : ''}
      <div class="foot"><b>${esc(t(p.name))}${p.isShen ? '·' + esc(t('身')) : ''}</b><span>${p.daxian.from}–${p.daxian.to}</span><span>${esc(p.ganzhi)}</span></div>
    </td>`;
  };
  const center = `<td colspan="2" rowspan="2" class="center">
    <div class="ju">${esc(z.juName)}</div>
    <div>${esc(z.yearGanzhi)}${esc(t('年'))} · ${esc(t('属'))}${esc(z.zodiac)} · ${z.gender === 'male' ? esc(t('男')) : esc(t('女'))} · ${esc(z.hourBranch)}</div>
    <div class="soft">${esc(z.lunar)}</div>
    <div>${esc(t('命宫'))} ${esc(z.mingBranch)} · ${esc(t('身宫'))} ${esc(t(z.shenPalaceName))}</div>
    <div>${esc(t('命主'))} ${esc(z.mingZhu)} · ${esc(t('身主'))} ${esc(z.shenZhu)}</div>
    <div>${esc(t('生年四化'))}：${z.sihua.map((s: any) => esc(s.star + s.hua.slice(1))).join(' ')}</div>
    <div class="soft">${esc(t('当前大限'))}：${esc(z.currentDaxian || '—')}</div>
    <div class="soft">${year}${esc(t('年流年命宫在'))} ${esc(z.liunianBranch)} · ${esc(t('小限在'))} ${esc(z.xiaoxianBranch)}</div>
  </td>`;
  const board = `<table class="board">
    <tr>${[...'巳午未申'].map(cell).join('')}</tr>
    <tr>${cell('辰')}${center}${cell('酉')}</tr>
    <tr>${cell('卯')}${cell('戌')}</tr>
    <tr>${[...'寅丑子亥'].map(cell).join('')}</tr>
  </table>`;
  const palaces = z.palaces.map((p: any) => `<div class="blk">
    <h3>${esc(t(p.name))}（${esc(p.ganzhi)}）<small>${esc(t('大限'))} ${p.daxian.from}–${p.daxian.to}</small></h3>
    <p>${esc(p.stars.map((s: any) => s.name + (s.hua || '')).join('、') || t('空宫'))}</p>
    ${p.reading ? `<p>${esc(p.reading)}</p>` : ''}
    <p class="soft">${esc(t('三方四正'))}：${p.sanfang.map((b: number) => esc(t(z.palaces[b].name))).join(' · ')} ｜ ${esc(t('宫干飞化'))}：${esc(p.fly.join('、'))}</p>
  </div>`).join('');
  const patterns = z.patterns?.length ? `<h2>${esc(t('格局'))}</h2>${z.patterns.map((p: any) => `<div class="blk"><h3>${esc(p.name)}</h3><p>${esc(p.text)}</p><p class="soft">${esc(t('成立条件'))}：${esc(p.basis)} · ${esc(p.source)}</p></div>`).join('')}` : '';
  const texts = z.texts ? `<h2>${esc(t('十三维解读'))}</h2>${z.texts.topics.map((tp: any) => `<div class="blk"><h3>${esc(t(tp.label))}<small>${esc(t(tp.palace))}</small></h3>${tp.sections.map((s: any) => `<h4>${esc(t(s.label))}</h4>${s.lines.map((l: string) => `<p>${esc(l)}</p>`).join('')}`).join('')}</div>`).join('')}<p class="soft">${esc(z.texts.source)}</p>` : '';
  const sihua = [
    z.daxianSihua ? `${esc(t('大限四化'))}：${esc(z.daxianSihua.map((s: any) => s.star + s.hua).join('、'))}` : '',
    z.liunianSihua ? `${year}${esc(t('年流年四化'))}：${esc(z.liunianSihua.map((s: any) => s.star + s.hua).join('、'))}` : '',
  ].filter(Boolean).join('<br>');
  const css = `
    .board { width: 100%; border-collapse: collapse; table-layout: fixed; page-break-inside: avoid; }
    .board td { border: 1px solid #d3dadb; vertical-align: top; padding: 4px; height: 120px; font-size: 9pt; position: relative; }
    .board td.ming { outline: 2px solid #b5302a; outline-offset: -2px; } .board td.ln { background: #e6eef0; } .board td.sf { background: #f2f4f3; }
    .main b { font-size: 11pt; } .main sub { font-size: 7pt; color: #b8921f; font-weight: 400; }
    .aux { margin-top: 3px; color: #5d6873; } .aux .sha { color: #b5302a; } .flow { color: #2e5e6e; font-size: 8pt; }
    .foot { position: absolute; left: 4px; right: 4px; bottom: 3px; display: flex; justify-content: space-between; font-size: 8pt; } .foot b { color: #b5302a; }
    .center { text-align: center; vertical-align: middle !important; font-size: 10pt !important; } .center .ju { font-size: 16pt; font-weight: 700; margin-bottom: 4px; }
    i.h { font-style: normal; color: #fff; font-size: 7pt; padding: 0 2px; margin-left: 1px; background: #b5302a; }
    i.h禄 { background: #4e7d5b; } i.h权 { background: #b8921f; } i.h科 { background: #2e5e6e; }
`;
  const sub = [extra.who ? `<b>${esc(extra.who)}</b>` : '', extra.date ? `${esc(t('生成日期'))} ${esc(extra.date)}` : ''].filter(Boolean).join(' · ');
  return docHtml({ title: t('紫微斗数命盘'), sub, css, t, body: `
    ${board}
    <p class="soft" style="margin-top:6px">${sihua}</p>
    <p class="soft">${esc((z.notes || []).join('；'))}</p>
    <h2>${esc(t('十二宫'))}</h2>${palaces}
    ${patterns}
    ${texts}
    ${readingsHtml(extra.readings, t)}` });
}
