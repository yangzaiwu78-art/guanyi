import React, { useState } from 'react';
import { ErrorText, Page, Spinner, api, downloadIcs, todayStr, useApp, useLoad } from '../lib';

const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function CalendarTools() {
  const { t } = useApp();
  const [cal, setCal] = useState<'solar' | 'lunar'>('solar');
  const [f, setF] = useState({ y: String(new Date().getFullYear()), m: String(new Date().getMonth() + 1), d: String(new Date().getDate()), leap: false });
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState('');
  const [jy, setJy] = useState(new Date().getFullYear());
  const jq = useLoad(() => api.get(`/api/calendar/jieqi?year=${jy}`), [jy]);
  const convert = async () => {
    setErr(''); setRes(null);
    try { setRes(await api.get(`/api/calendar/convert?calendar=${cal}&year=${f.y}&month=${f.m}&day=${f.d}${f.leap ? '&leap=1' : ''}`)); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <div className="grid2">
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('公历农历转换')}</h3>
        <div className="seg" style={{ marginBottom: '.5rem' }}><button aria-pressed={cal === 'solar'} onClick={() => setCal('solar')}>{t('公历转农历')}</button><button aria-pressed={cal === 'lunar'} onClick={() => setCal('lunar')}>{t('农历转公历')}</button></div>
        <div className="row">
          <label className="field">{t('年份')}<input type="number" min={1901} max={2099} value={f.y} onChange={(e) => setF({ ...f, y: e.target.value })} style={{ width: 90 }} /></label>
          <label className="field">{t('月份')}<input type="number" min={1} max={12} value={f.m} onChange={(e) => setF({ ...f, m: e.target.value })} style={{ width: 70 }} /></label>
          <label className="field">{t('日期')}<input type="number" min={1} max={31} value={f.d} onChange={(e) => setF({ ...f, d: e.target.value })} style={{ width: 70 }} /></label>
          {cal === 'lunar' && <label className="check"><input type="checkbox" checked={f.leap} onChange={(e) => setF({ ...f, leap: e.target.checked })} />{t('闰月')}</label>}
          <button className="primary" onClick={convert}>{t('转换')}</button>
        </div>
        <ErrorText msg={err} />
        {res && <p style={{ fontFamily: 'var(--serif)', fontSize: '1.1rem' }}>{t('公历')} {res.solar.year}-{String(res.solar.month).padStart(2, '0')}-{String(res.solar.day).padStart(2, '0')} = {t('农历')} {res.lunar.text}{t('（属')}{res.lunar.zodiac}{t('）')}</p>}
      </section>
      <section className="panel">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>{jy}{t('年二十四节气')}</h3>
          <div className="row"><button onClick={() => setJy(jy - 1)} aria-label={t('上一年')}>‹</button><button onClick={() => setJy(jy + 1)} aria-label={t('下一年')}>›</button>
            {jq.data && <button onClick={() => downloadIcs(jq.data.map((x: any) => ({ date: String(x.time).slice(0, 10), title: t(x.name), description: `${t(x.name)} ${x.time}`, remindDaysBefore: 1 })), `jieqi-${jy}.ics`, t('二十四节气'))}>{t('导出到日历')}</button>}</div>
        </div>
        {jq.data && <table className="plain small"><tbody>{Array.from({ length: 12 }, (_, i) => (
          <tr key={i}>{[jq.data[i * 2], jq.data[i * 2 + 1]].map((x: any) => <React.Fragment key={x.name}><td>{x.name}</td><td className="muted">{x.time}</td></React.Fragment>)}</tr>
        ))}</tbody></table>}
      </section>
    </div>
  );
}

export function AlmanacPage() {
  const { t, profiles, config } = useApp();
  const [sel, setSel] = useState(todayStr());
  const [ym, setYm] = useState(() => ({ y: Number(sel.slice(0, 4)), m: Number(sel.slice(5, 7)) }));
  const month = useLoad(() => api.get(`/api/almanac/month?year=${ym.y}&month=${ym.m}`), [ym.y, ym.m]);
  const day = useLoad(() => api.get(`/api/almanac?date=${sel}`), [sel]);
  const shift = (d: number) => setYm(({ y, m }) => { const n = new Date(y, m - 1 + d, 1); return { y: n.getFullYear(), m: n.getMonth() + 1 }; });
  const first = new Date(ym.y, ym.m - 1, 1).getDay();
  const a = day.data;

  const [ev, setEv] = useState(new URLSearchParams(location.hash.split('?')[1] || '').get('event') || '嫁娶');
  const [who, setWho] = useState<string[]>([]);
  const [zr, setZr] = useState<any>(null);
  const [zErr, setZErr] = useState('');
  const [zBusy, setZBusy] = useState(false);
  const zeri = async () => {
    setZErr(''); setZBusy(true);
    try { setZr(await api.post('/api/zeri', { event: ev, from: todayStr(), days: 90, profileIds: who })); } catch (e) { setZErr((e as Error).message); }
    setZBusy(false);
  };

  return (
    <Page title="黄历" sub="宜忌 · 择日">
      <div className="grid2">
        <section>
          <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between', marginBottom: '.5rem' }}>
            <button onClick={() => shift(-1)} aria-label={t('上个月')}>‹</button>
            <h2 style={{ margin: 0 }}>{ym.y}{t('年')}{ym.m}{t('月')}</h2>
            <button onClick={() => shift(1)} aria-label={t('下个月')}>›</button>
          </div>
          {month.loading && !month.data && <Spinner />}
          <ErrorText msg={month.error} />
          {month.data && (
            <div className="cal">
              {WD.map((w) => <div key={w} className="wd">{t(w)}</div>)}
              {Array.from({ length: first }, (_, i) => <div key={`e${i}`} />)}
              {month.data.map((d: any) => (
                <button key={d.date} aria-pressed={d.date === sel} onClick={() => setSel(d.date)} aria-label={`${d.date} ${d.lunarDay}`}>
                  <span className={`d ${d.huangdao ? 'hd' : ''}`}>{Number(d.date.slice(8))}</span>
                  <span className={d.festivals.length || d.solarTerm ? 'fest' : 'muted'}>{d.festivals[0] || d.solarTerm || (d.lunarDay.endsWith('初一') ? d.lunarDay.replace('初一', '') : d.lunarDay.replace(/^.+月/, ''))}</span>
                </button>
              ))}
            </div>
          )}
          <p className="small muted">{t('日期为黄色的是黄道吉日。')}</p>
        </section>
        <section className="panel">
          {day.loading && !a && <Spinner />}
          {a && (
            <>
              <h2 style={{ marginTop: 0 }}>{a.date} {t(a.weekday)}</h2>
              <p style={{ fontFamily: 'var(--serif)', fontSize: '1.15rem', margin: 0 }}>{a.lunar}</p>
              <p className="small muted">{a.yearGz}{t('年')} {a.monthGz}{t('月')} {a.dayGz}{t('日')} · {a.nayin} · {t('属')}{a.zodiac}</p>
              {(a.solarTerm || a.festivals.length > 0) && <p style={{ color: 'var(--zhusha)' }}>{[a.solarTerm, ...a.festivals].filter(Boolean).join(' ')}</p>}
              {a.level && <p><span className={`chip ${['大吉', '吉'].includes(a.level) ? 'good' : a.level === '不宜大事' ? 'bad' : ''}`}>{t(a.level)}</span></p>}
              {a.level === '不宜大事' && (
                <div className="notice small">
                  <strong>{t('今日不宜大事')}</strong>：{a.xiongsha.join('、')}。{t('结婚、搬家、开业、签约等大事建议改期，可选：')}
                  {(month.data || []).filter((d: any) => d.date > a.date && ['大吉', '吉'].includes(d.level)).slice(0, 4).map((d: any) => (
                    <button key={d.date} className="quiet" onClick={() => setSel(d.date)}>{d.date.slice(5)}（{t(d.level)}）</button>
                  ))}
                  {!(month.data || []).some((d: any) => d.date > a.date && ['大吉', '吉'].includes(d.level)) && <span>{t('本月剩余日子可切换到下个月查看，或用下方「择日」查找。')}</span>}
                  <div className="muted">{t('若当天必须办理，可选黄道吉时进行，并避开冲煞方位。')}</div>
                </div>
              )}
              <p><strong>{t('宜')}</strong> {a.yi.join('、')}</p>
              <p><strong>{t('忌')}</strong> {a.ji.join('、')}</p>
              <p className="small">{a.jianchu} · {a.huangdao.god}{a.huangdao.good ? t('黄道') : t('黑道')} · {a.chong} · {a.sha}</p>
              {a.xiu && (
                <table className="plain small alm-extra"><tbody>
                  <tr><th>{t('值日星宿')}</th><td>{a.xiu.full}（{a.xiu.group}，{t(a.xiu.luck)}）</td></tr>
                  <tr><th>{t('吉神方位')}</th><td>{t('喜神')} {a.directions.xishen} · {t('财神')} {a.directions.caishen} · {t('福神')} {a.directions.fushen}<br />{t('阳贵神')} {a.directions.yanggui} · {t('阴贵神')} {a.directions.yingui}</td></tr>
                  {a.jishen.length > 0 && <tr><th>{t('吉神宜趋')}</th><td>{a.jishen.join('、')}</td></tr>}
                  {a.xiongsha.length > 0 && <tr><th>{t('凶煞宜忌')}</th><td>{a.xiongsha.join('、')}</td></tr>}
                </tbody></table>
              )}
              <p className="small muted">{t('彭祖百忌')}：{a.pengzu.join('，')}</p>
              <h3>{t('时辰吉凶')}</h3>
              <table className="plain small">
                <tbody>{a.hours.map((h: any) => (
                  <tr key={h.branch}><td>{h.ganzhi}{t('时')}</td><td className="muted">{h.range}</td><td style={{ color: h.good ? 'var(--tenghuang)' : undefined }}>{h.god}{h.good ? t('（吉）') : ''}</td><td className="muted">{t('冲')}{h.chong}</td></tr>
                ))}</tbody>
              </table>
              <p className="small muted">{t(a.note)}</p>
            </>
          )}
        </section>
      </div>

      <h2>{t('历法工具')}</h2>
      <CalendarTools />
      <h2>{t('择日')}</h2>
      <section className="panel">
        <div className="row">
          <label className="field">{t('事项')}<select value={ev} onChange={(e) => setEv(e.target.value)}>{(config?.zeriEvents || []).map((x: string) => <option key={x} value={x}>{t(x)}</option>)}</select></label>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small muted">{t('当事人（排除相冲的日子，并按其喜用神打分）')}</legend>
            <div className="row">{profiles.map((p) => <label key={p.id} className="check"><input type="checkbox" checked={who.includes(p.id)} onChange={(e) => setWho((w) => (e.target.checked ? [...w, p.id] : w.filter((x) => x !== p.id)))} />{p.name}</label>)}</div>
          </fieldset>
          <button className="primary" onClick={zeri} disabled={zBusy}>{t('查找未来 90 天吉日')}</button>
        </div>
        <ErrorText msg={zErr} />
        {zr && (
          zr.days.length ? (
            <>
              {zr.persons?.length > 0 && <p className="small muted" style={{ marginTop: '1rem' }}>{t('已结合当事人喜用神打分')}：{zr.persons.map((p: any) => `${p.name}（${t('喜')}${p.fav.join('')}，${t('忌')}${p.ji.join('')}）`).join('；')}</p>}
              <div className="row no-print"><button onClick={() => downloadIcs(zr.days.slice(0, 10).map((d: any) => ({ date: d.date, title: `${t(zr.event)}${t('吉日')}（${d.dayGz}）`, description: `${d.reasons.join('；')}\n${t('吉时')}：${(d.hours || []).join('、')}`, remindDaysBefore: 3 })), `zeri-${zr.event}.ics`, t('择日'))}>{t('前 10 个吉日导出到日历（.ics）')}</button></div>
              <table className="plain" style={{ marginTop: '.5rem' }}>
                <thead><tr><th>{t('日期')}</th><th>{t('农历')}</th><th>{t('干支')}</th><th>{t('评分')}</th><th>{t('理由')}</th><th>{t('吉时')}</th></tr></thead>
                <tbody>{zr.days.map((d: any) => <tr key={d.date}><td><button className="quiet" onClick={() => { setSel(d.date); setYm({ y: Number(d.date.slice(0, 4)), m: Number(d.date.slice(5, 7)) }); scrollTo(0, 0); }}>{d.date}</button></td><td>{d.lunar}</td><td>{d.dayGz}</td><td>{d.score}</td><td className="small">{d.reasons.join('；')}</td><td className="small">{(d.hours || []).slice(0, 3).join('、')}</td></tr>)}</tbody>
              </table>
            </>
          ) : <p className="muted">{t('未来 90 天没有找到合适的日子，可以减少当事人或换一个事项。')}</p>
        )}
      </section>
    </Page>
  );
}
