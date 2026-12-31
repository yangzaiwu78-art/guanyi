import React, { useState } from 'react';
import { Ask, ErrorText, NeedProfile, Page, ProfilePicker, Reading, Spinner, api, go, useApp, useLoad, useRoute } from '../lib';
import { InsightView } from '../insight';
import { PlainSummary } from '../plain';

const MODES: [string, string, string][] = [
  ['auto', '自动', '一男一女按合婚，其余按伴侣配对'],
  ['couple', '伴侣配对', '不限性别的恋人或伴侣'],
  ['partner', '合作配对', '朋友、合伙人、同事'],
];

export function HehunPage() {
  const { t, profiles } = useApp();
  const { path } = useRoute();
  const id = path.split('/')[2];
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [mode, setMode] = useState('auto');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const rec = useLoad(() => (id ? api.get(`/api/records/${id}`) : Promise.resolve(null)), [id]);
  const run = async () => {
    setErr(''); setBusy(true);
    try { const r = await api.post('/api/hehun', { profileA: a, profileB: b, mode: mode === 'auto' ? undefined : mode }); go(`/hehun/${r.id}`); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  if (profiles.length < 2 && !id) return <Page title="合婚" sub="合婚 · 配对"><p className="lead">{t('配对需要两份档案。')}</p>{profiles.length ? <a className="btn" href="#/profiles?new=1">{t('再建一份档案')}</a> : <NeedProfile />}</Page>;
  const r = rec.data?.result;
  const A = (k: string, label: string, value?: string, basis?: string) => ({ kind: 'hehun', refId: id, itemKey: k, label, value, basis });
  const modeLabel = r?.mode === 'partner' ? '合作配对' : r?.mode === 'couple' ? '伴侣配对' : '合婚';
  return (
    <Page title="合婚" sub="合婚 · 配对">
      <section className="panel">
        <div className="seg" role="group" style={{ marginBottom: '.75rem' }}>
          {MODES.map(([v, l]) => <button key={v} aria-pressed={mode === v} onClick={() => setMode(v)}>{t(l)}</button>)}
        </div>
        <p className="small muted" style={{ marginTop: 0 }}>{t(MODES.find((m) => m[0] === mode)![2])}</p>
        <div className="row">
          <ProfilePicker value={a} onChange={setA} label="一方" />
          <ProfilePicker value={b} onChange={setB} label="另一方" filter={(p) => p.id !== a} />
          <button className="primary" onClick={run} disabled={!a || !b || busy}>{t('开始配对')}</button>
        </div>
      </section>
      <ErrorText msg={err} />
      {rec.loading && id && <Spinner />}
      {r && (
        <>
          <h2>{rec.data.title}</h2>
          <PlainSummary kind="hehun" result={r} insight={rec.data.insight} title="合婚" anchor={A('free', '合婚')} />
          <section className="panel">
            <p style={{ fontFamily: 'var(--serif)', fontSize: '1.5rem', margin: 0 }}>{r.total}<span className="small muted"> / 100 · {r.level}</span><Ask anchor={A('total', `${modeLabel}总评`, `${r.total}分，${r.level}`)} /></p>
            {r.persons && <p className="small muted">{r.persons.map((p: any) => `${p.name} ${p.pillars.join(' ')}`).join(' · ')}</p>}
            <ul className="score-list">{r.items.map((i: any) => (
              <li key={i.key}>
                <div className="score-head"><strong>{t(i.title)}</strong><div className="bar"><span style={{ width: `${(i.score / i.max) * 100}%` }} /></div><span>{i.score}/{i.max}</span><Ask anchor={A(i.key, i.title, `${i.score}/${i.max}：${i.detail}`, i.basis)} /></div>
                <p className="small">{i.detail}</p>
                {i.basis && <p className="small muted">{t('依据')}：{i.basis}</p>}
              </li>
            ))}</ul>
            <ul className="small">{r.advice.map((x: string) => <li key={x}>{x}</li>)}</ul>
          </section>
          {r.years && (r.years.good.length > 0 || r.years.avoid.length > 0) && (
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{r.mode === 'partner' ? t('宜启动合作的年份') : t('宜成婚的年份')}<Ask anchor={A('years', r.mode === 'partner' ? '宜启动合作的年份' : '宜成婚的年份', r.years.good.map((y: any) => `${y.year}${y.ganzhi}`).join('、'), r.years.good.map((y: any) => `${y.year}：${y.reasons.join('，')}`).join('；'))} /></h3>
              <table className="plain small">
                <tbody>
                  {r.years.good.map((y: any) => <tr key={y.year}><td>{y.year} {y.ganzhi}</td><td><span className="chip good">{t('宜')}</span></td><td>{y.reasons.filter((x: string) => !/冲/.test(x)).join('；')}</td></tr>)}
                  {r.years.avoid.map((y: any) => <tr key={y.year}><td>{y.year} {y.ganzhi}</td><td><span className="chip bad">{t('避')}</span></td><td>{y.reasons.filter((x: string) => /冲/.test(x)).join('；')}</td></tr>)}
                </tbody>
              </table>
              <p className="small muted">{t('以流年红鸾天喜星动、合夫妻宫、配偶星透出为宜，冲夫妻宫、冲太岁为忌。确定年份后，可到黄历「择日」按两人八字挑选具体日子。')}</p>
              <button onClick={() => go(`/almanac?event=${encodeURIComponent(r.mode === 'partner' ? '签约' : '嫁娶')}`)}>{r.mode === 'partner' ? t('去挑签约吉日') : t('去挑结婚吉日')}</button>
            </section>
          )}
          <InsightView insight={rec.data.insight} mk={A} title="相处吉凶" />
          <Reading kind="hehun" refId={id} label={`${modeLabel}报告`} />
        </>
      )}
    </Page>
  );
}
