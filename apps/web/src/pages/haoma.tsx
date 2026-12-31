// 号码吉凶：手机号、车牌号测算，结合命主八字喜用神选号
import React, { useEffect, useState } from 'react';
import { ErrorText, Icon, Page, ProfilePicker, Reading, Spinner, api, go, useApp, useLoad, useRoute } from '../lib';
import { InsightView } from '../insight';
import { PlainSummary } from '../plain';

export function HaomaPage() {
  const { path } = useRoute();
  const id = path.split('/')[2];
  return id ? <HaomaResult id={id} /> : <HaomaNew />;
}

function HaomaNew() {
  const { t, profiles } = useApp();
  const [tab, setTab] = useState<'phone' | 'plate' | 'pick'>('phone');
  const [kind, setKind] = useState<'phone' | 'plate'>('phone');
  const [pid, setPid] = useState('');
  const [number, setNumber] = useState('');
  const [cands, setCands] = useState('');
  const [prefix, setPrefix] = useState('');
  const [len, setLen] = useState('4');
  const [avoid4, setAvoid4] = useState(true);
  const [pick, setPick] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (!pid && profiles.length) setPid((profiles.find((p) => p.relation === '本人') || profiles[0]).id); }, [profiles, pid]);
  useEffect(() => { if (tab !== 'pick') setKind(tab); }, [tab]);
  const analyze = async () => {
    setBusy(true); setErr('');
    try { const r = await api.post('/api/haoma', { kind: tab, number, profileId: pid || undefined }); go(`/haoma/${r.id}`); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const doPick = async () => {
    setBusy(true); setErr('');
    try { setPick(await api.post('/api/haoma/pick', { kind, profileId: pid || undefined, candidates: cands, prefix, tailLength: Number(len), avoid4 })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <Page title="号码吉凶" sub="手机号 · 车牌号 · 选号">
      <div className="seg" style={{ marginBottom: '1rem' }} role="tablist">
        <button aria-pressed={tab === 'phone'} onClick={() => setTab('phone')}><Icon name="haoma" size={16} />{t('手机号')}</button>
        <button aria-pressed={tab === 'plate'} onClick={() => setTab('plate')}><Icon name="plate" size={16} />{t('车牌号')}</button>
        <button aria-pressed={tab === 'pick'} onClick={() => setTab('pick')}>{t('按八字选号')}</button>
      </div>
      <section className="panel">
        <ProfilePicker value={pid} onChange={setPid} label="命主（结合八字喜用神）" />
        {tab !== 'pick' ? (
          <>
            <div className="row" style={{ marginTop: '.75rem' }}>
              <label className="field" style={{ flex: 1 }}>{t(tab === 'phone' ? '手机号码' : '车牌号')}
                <input value={number} onChange={(e) => setNumber(e.target.value)} maxLength={30} inputMode={tab === 'phone' ? 'tel' : 'text'} placeholder={tab === 'phone' ? t('如：138 1368 6831，海外号码可带 +852 等区号') : t('如：粤B·3H819')} onKeyDown={(e) => e.key === 'Enter' && analyze()} />
              </label>
              <button className="primary" onClick={analyze} disabled={busy || !number.trim()}>{busy ? t('测算中…') : t('测算')}</button>
            </div>
            <p className="small muted">{t('看三方面：数字磁场（两两相邻数字定生气、天医、延年、伏位、绝命、五鬼、六煞、祸害，尾部最重）、数字五行与命主喜用神是否相合、尾四位 81 数理。')}</p>
          </>
        ) : (
          <>
            <div className="row" style={{ marginTop: '.75rem' }}>
              <div className="seg"><button aria-pressed={kind === 'phone'} onClick={() => setKind('phone')}>{t('手机号')}</button><button aria-pressed={kind === 'plate'} onClick={() => setKind('plate')}>{t('车牌号')}</button></div>
              <label className="field">{t('已确定的前几位（可选）')}<input value={prefix} onChange={(e) => setPrefix(e.target.value)} maxLength={20} placeholder={kind === 'phone' ? t('如号段 1381234') : t('如 粤B')} /></label>
              <label className="field">{t('推荐几位尾号')}<select value={len} onChange={(e) => setLen(e.target.value)}>{[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
              <label className="check"><input type="checkbox" checked={avoid4} onChange={(e) => setAvoid4(e.target.checked)} />{t('避开数字 4')}</label>
            </div>
            <label className="field" style={{ marginTop: '.75rem' }}>{t('候选号码（可选，空格、逗号或换行分隔，最多 50 个）')}
              <textarea value={cands} onChange={(e) => setCands(e.target.value)} placeholder={t('营业厅或选号页面给的几个号码，粘贴进来一起比较')} />
            </label>
            <button className="primary" onClick={doPick} disabled={busy} style={{ marginTop: '.75rem' }}>{busy ? t('计算中…') : t('比较并推荐')}</button>
          </>
        )}
        <ErrorText msg={err} />
      </section>
      {tab === 'pick' && pick && (
        <>
          {pick.owner && <p className="notice small">{pick.owner.name}：{pick.owner.summary}　{t('喜用数字')} <b>{pick.owner.lucky.join(' ')}</b>　{t('尾数宜避开')} {pick.owner.unlucky.join(' ') || t('无')}</p>}
          {pick.ranked.length > 0 && (
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{t('候选号码排名')}</h3>
              <table className="small"><thead><tr><th>{t('号码')}</th><th>{t('评分')}</th><th>{t('评价')}</th><th>{t('尾部磁场')}</th><th>{t('磁场')}</th></tr></thead>
                <tbody>{pick.ranked.map((r: any, i: number) => (
                  <tr key={i}><td><b>{r.number}</b></td><td>{r.error ? '—' : r.score}</td><td>{r.error ? r.error : t(r.level)}</td><td>{t(r.tail || '')}</td><td>{(r.stars || []).map((s: string) => t(s)).join(' ')}</td></tr>
                ))}</tbody>
              </table>
            </section>
          )}
          <section className="panel">
            <h3 style={{ marginTop: 0 }}>{t('推荐尾号')}</h3>
            <p className="small muted">{t('只选全是吉星磁场、尾数为喜用五行的组合；已考虑与前一位数字相接处的磁场。')}</p>
            <div className="tail-list">{pick.tails.map((x: any) => (
              <div key={x.tail} className="tail-item"><div className="tail">{prefix ? <span className="muted">…</span> : null}{x.tail}</div><div className="small muted">{x.stars.map((s: string) => t(s)).join('·')}</div><div className="small muted">{t('五行')} {x.elements}</div></div>
            ))}</div>
          </section>
        </>
      )}
      <p className="small muted">{t('号码吉凶为民间与现代「数字能量学」说法，仅供参考，命运更多取决于自身的选择与行动。')}</p>
    </Page>
  );
}

function HaomaResult({ id }: { id: string }) {
  const { t } = useApp();
  const { data, error, loading } = useLoad(() => api.get(`/api/records/${id}`), [id]);
  if (loading) return <Page title="号码吉凶"><Spinner /></Page>;
  if (error) return <Page title="号码吉凶"><ErrorText msg={error} /></Page>;
  const r = data.result;
  const A = (k: string, label: string, value?: string, basis?: string) => ({ kind: 'haoma', refId: id, itemKey: k, label, value, basis });
  const max = Math.max(1, ...r.elements.map((e: any) => e.count));
  return (
    <Page title="号码吉凶" sub={r.kind === 'phone' ? '手机号' : '车牌号'}>
      <p><a href="#/haoma">← {t('再测一个')}</a></p>
      <PlainSummary kind="haoma" result={r} insight={data.insight} title="号码吉凶" anchor={A('free', '号码吉凶')} />
      <section className="panel">
        <div className="row" style={{ gap: '2rem', alignItems: 'center' }}>
          <div><div className="small muted">{t(r.kind === 'phone' ? '手机号码' : '车牌号')}</div><div className="big-serif" style={{ letterSpacing: '.06em' }}>{r.raw}</div></div>
          <div><div className="small muted">{t('综合评分')}</div><div className="score-big">{r.score}<span className="small muted"> / 100</span></div></div>
          <div><div className="small muted">{t('评价')}</div><div className="big-serif">{t(r.level)}</div></div>
          {r.owner && <div className="small"><div className="muted">{t('命主')}：{r.owner.name}</div>{t('喜用数字')} <b>{r.owner.lucky.join(' ')}</b> · {t('忌')} {r.owner.unlucky.join(' ') || t('无')}</div>}
        </div>
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('数字磁场')}</h3>
        <div className="num-pairs">{r.pairs.map((p: any, i: number) => (
          <span key={i} className={`num-pair ${p.luck === '吉' ? 'good' : 'bad'}`}>{p.pair}<b>{t(p.star)}</b>{p.hidden ? <span className="muted">（{t('隐')}）</span> : p.shown ? <span className="muted">（{t('显')}）</span> : null}</span>
        ))}</div>
        <p className="small">{t(r.tail.text)}</p>
        <h3>{t('数字五行')}</h3>
        <div style={{ display: 'grid', gap: '.3rem', maxWidth: 360 }}>{r.elements.map((e: any) => (
          <div key={e.element} className="score-row"><span className={`el-${e.element}`}>{t(e.element)}</span><div className="bar" aria-hidden><span style={{ width: `${(e.count / max) * 100}%` }} /></div><span>{e.count}</span></div>
        ))}</div>
        <p className="small muted">{t('尾四位数理')}：{t('余')} {r.shuli.value}，{t(r.shuli.luck)}</p>
      </section>
      <InsightView insight={data.insight} mk={(k, label, value, basis) => A(k, label, value, basis)} />
      <Reading kind="haoma" refId={id} label="号码解读" />
    </Page>
  );
}
