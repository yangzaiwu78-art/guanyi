// 准确性相关：出生时间临界提醒、过往事件校验（推定时辰）、本年趋吉避凶要点
import React, { useState } from 'react';
import { Ask, ErrorText, Spinner, api, useApp, useLoad } from './lib';

/** 出生时间校验：临界提醒 + 用往事比较候选时辰 */
export function BirthCheck({ pid, onChanged }: { pid: string; onChanged?: () => void }) {
  const { t, profiles, refreshProfiles } = useApp();
  const s = useLoad(() => api.get<any>(`/api/profiles/${pid}/sensitivity`), [pid]);
  const types = useLoad(() => api.get<any[]>('/api/rectify/events'), []);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<{ year: string; type: string }[]>([{ year: '', type: 'marriage' }, { year: '', type: 'promotion' }, { year: '', type: 'move' }]);
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!s.data) return s.loading ? <Spinner /> : null;
  const d = s.data;
  const high = d.items.some((x: any) => x.level === '高') || d.mode !== 'exact';
  const run = async () => {
    setBusy(true); setErr('');
    try { setRes(await api.post(`/api/profiles/${pid}/rectify`, { events: rows.filter((r) => r.year).map((r) => ({ year: Number(r.year), type: r.type })) })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const apply = async (c: any) => {
    const p: any = profiles.find((x) => x.id === pid);
    if (!p || !confirm(t('改用「{x}」排盘？原来填写的具体时间会被替换为该时段。', { x: c.label.split('（')[0] }))) return;
    const birth = { ...p.birth, shichen: c.shichen, hour: undefined, minute: undefined, hourUnknown: false };
    await api.put(`/api/profiles/${pid}`, { birth });
    await refreshProfiles(); onChanged?.();
  };
  return (
    <section className={`panel ${high ? 'notice-panel' : ''}`}>
      <h2 style={{ marginTop: 0 }}>{t('出生时间校验')}</h2>
      {d.items.map((x: any) => <p key={x.key} className={x.level === '高' ? 'error small' : 'small'}>⚠ {x.text}</p>)}
      {!d.items.length && d.mode === 'exact' && <p className="small">{t('出生时刻离各柱的交界都较远，四柱排定可靠。')}</p>}
      {d.notes.map((n: string, i: number) => <p key={i} className="small muted">{n}</p>)}
      <button className="quiet" onClick={() => setOpen(!open)}>{open ? t('收起') : t('用过往事件校验出生时辰')}</button>
      {open && (
        <div style={{ marginTop: '.5rem' }}>
          <p className="small muted">{t('填 2–12 件确实发生过的事（年份与类型），系统按每个时辰排盘，比较哪一种最能解释你的经历。')}</p>
          {rows.map((r, i) => (
            <div key={i} className="row" style={{ marginBottom: '.35rem' }}>
              <input type="number" min={1901} max={2100} placeholder={t('年份')} value={r.year} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, year: e.target.value } : x)))} style={{ width: 100 }} />
              <select value={r.type} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}>{(types.data || []).map((o) => <option key={o.key} value={o.key}>{t(o.label)}</option>)}</select>
              <button className="quiet" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={t('删除')}>✕</button>
            </div>
          ))}
          <div className="row">
            {rows.length < 12 && <button onClick={() => setRows([...rows, { year: '', type: 'gain' }])}>{t('再加一件')}</button>}
            <button className="primary" onClick={run} disabled={busy}>{busy ? t('比较中…') : t('开始校验')}</button>
          </div>
          <ErrorText msg={err} />
          {res && (
            <div style={{ marginTop: '.75rem' }}>
              <p className={res.confident ? '' : 'muted'}>{res.conclusion}</p>
              <table className="small">
                <thead><tr><th>{t('时辰')}</th><th>{t('四柱')}</th><th>{t('吻合')}</th><th>{t('得分')}</th><th /></tr></thead>
                <tbody>{res.candidates.slice(0, 6).map((c: any) => {
                  const cur = c.pillars.join() === res.current.pillars.join();
                  return (
                    <tr key={c.shichen} className={cur ? 'sel' : ''}>
                      <td>{t(c.label.split('（')[0])}{cur ? `（${t('现有')}）` : ''}</td><td>{c.pillars.join(' ')}</td><td>{c.hit}/{res.events}</td><td>{c.score}</td>
                      <td>{!cur && res.confident && <button className="quiet" onClick={() => apply(c)}>{t('改用此时辰')}</button>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
              <details className="small"><summary>{t('逐件比对（现有排法）')}</summary>
                <ul>{res.current.detail.map((x: any, i: number) => <li key={i}>{x.year} {x.ganzhi}年 · {t(x.type)}：{t(x.fit)}{x.tags.length ? `（${x.tags.join('、')}）` : ''}</li>)}</ul>
              </details>
              <p className="small muted">{res.note}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** 本年趋吉避凶要点：月份、日期、方位、贵人、颜色数字 */
export function RemedyPanel({ r, pid }: { r: any; pid: string }) {
  const { t } = useApp();
  if (!r) return null;
  const A = (k: string, label: string, value: string) => ({ kind: 'bazi', refId: pid, itemKey: `remedy:${k}`, label, value, year: r.year });
  return (
    <section className="panel remedy">
      <h2 style={{ marginTop: 0 }}>{r.rolling ? t('未来 12 个月趋吉避凶要点') : `${r.year}${t('年趋吉避凶要点')}`}<Ask anchor={A('all', r.rolling ? `未来12个月趋吉避凶要点（${r.range.from}～${r.range.to}）` : `${r.year}年趋吉避凶要点`, `较顺月份：${r.goodMonths.map((m: any) => m.name).join('、')}；谨慎月份：${r.cautionMonths.map((m: any) => m.name).join('、')}`)} /></h2>
      <p className="small muted">{r.range.from} ～ {r.range.to} · {t('宜用五行')}：{r.use.elements.join('、')}{r.avoid.elements.length ? ` · ${t('忌')}：${r.avoid.elements.join('、')}` : ''}</p>
      {r.clash && <p className="error small">{r.clash}</p>}
      <div className="grid2">
        <div>
          <h3>{t('较顺的月份')}</h3>
          <ul className="small">{r.goodMonths.map((m: any) => <li key={m.from}><b>{m.name}</b> {m.from}～{m.to} · {m.score}{t('分')}{m.note ? ` · ${m.note}` : ''}</li>)}</ul>
          <h3>{t('需谨慎的月份')}</h3>
          <ul className="small">{r.cautionMonths.map((m: any) => <li key={m.from}><b>{m.name}</b> {m.from}～{m.to} · {m.score}{t('分')}{m.tags.length ? ` · ${m.tags.join('、')}` : ''}{m.note ? ` · ${m.note}` : ''}</li>)}</ul>
          <h3>{t('近期吉日')}</h3>
          <p className="small">{t('签约')}：{r.days.sign.join('、') || '—'}<br />{t('出行')}：{r.days.travel.join('、') || '—'}<br />{t('祈福')}：{r.days.pray.join('、') || '—'}</p>
        </div>
        <div>
          <h3>{t('宜用')}</h3>
          <p className="small">{t('方位')}：{r.use.directions.join('、')}<br />{t('颜色')}：{r.use.colors.join('、')}<br />{t('数字')}：{r.use.numbers.join('、')}<br />{t('时辰')}：{r.use.hours.join('、')}</p>
          <p className="small">{t('贵人生肖')}：{r.guiren.join('、')}</p>
          <p className="small">{t('有利行业')}：{r.use.industries.join('；')}</p>
          <h3>{t('宜避')}</h3>
          <p className="small">{t('方位')}：{r.avoid.directions.join('、')}；{t('颜色')}：{r.avoid.colors.join('、')}</p>
          <h3>{t('当年风水方位')}</h3>
          {(r.fengshui.byYear?.length > 1 ? r.fengshui.byYear : [{ ...r.fengshui, year: 0 }]).map((y: any) => (
            <p key={y.year} className="small">{y.year ? <><b>{y.year}{t('年')}</b>（{y.from}～{y.to}，{y.center}{t('入中')}）<br /></> : null}{t('吉方')}：{y.lucky.join('、')}<br />{t('凶方')}：{y.bad.join('、')}</p>
          ))}
          <p className="small muted">{r.fengshui.note}</p>
        </div>
      </div>
    </section>
  );
}
