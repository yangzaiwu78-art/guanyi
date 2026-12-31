// 奇门遁甲 · 大六壬
import React, { useState } from 'react';
import { Ask, ErrorText, Page, Reading, Spinner, TxNote, api, go, useApp, useLoad, useRoute, useTx } from '../lib';
import { InsightView } from '../insight';
import { PlainSummary } from '../plain';

const GRID = [4, 9, 2, 3, 5, 7, 8, 1, 6]; // 上南下北：巽离坤 / 震中兑 / 艮坎乾
const nowLocal = () => { const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };

export function ShishiPage() {
  const { t } = useApp();
  const { path } = useRoute();
  const id = path.split('/')[2];
  const [tab, setTab] = useState<'qimen' | 'liuren'>('qimen');
  const topics = useLoad(() => api.get('/api/qimen/topics'), []);
  const [f, setF] = useState({ question: '', topic: '事业', time: nowLocal() });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (id) return <ShishiResult id={id} />;
  const run = async () => {
    setErr(''); setBusy(true);
    try {
      const timeMs = new Date(f.time).getTime();
      const r = await api.post(tab === 'qimen' ? '/api/qimen' : '/api/liuren', { question: f.question, topic: f.topic, timeMs, tzOffset: -new Date().getTimezoneOffset() });
      go(`/shishi/${r.id}`);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <Page title="三式" sub="奇门遁甲 · 大六壬">
      <div className="seg" role="tablist" style={{ marginBottom: '1rem' }}>
        <button role="tab" aria-pressed={tab === 'qimen'} aria-selected={tab === 'qimen'} onClick={() => setTab('qimen')}>{t('奇门遁甲')}</button>
        <button role="tab" aria-pressed={tab === 'liuren'} aria-selected={tab === 'liuren'} onClick={() => setTab('liuren')}>{t('大六壬')}</button>
      </div>
      <section className="panel">
        <label className="field">{t('所问之事')}<textarea value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} maxLength={200} placeholder={t('一事一问，写清楚想知道什么')} /></label>
        <div className="row" style={{ marginTop: '.5rem' }}>
          {tab === 'qimen' && <label className="field">{t('事项类别')}<select value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })}>{(topics.data || []).map((x: any) => <option key={x.key} value={x.key}>{t(x.key)}</option>)}</select></label>}
          <label className="field">{t('起局时间')}<input type="datetime-local" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
          <button className="primary" onClick={run} disabled={busy}>{tab === 'qimen' ? t('起奇门局') : t('起六壬课')}</button>
        </div>
        <p className="small muted">{tab === 'qimen' ? t('时家奇门（转盘、拆补法定局），默认以现在时刻起局；一局只管一个时辰，适合择方位、择时与决策。') : t('大六壬以月将加占时起课，看四课三传与十二天将，适合问一件事的来龙去脉。')}</p>
        <ErrorText msg={err} />
        {busy && <Spinner />}
      </section>
    </Page>
  );
}

function ShishiResult({ id }: { id: string }) {
  const { t } = useApp();
  const x = useTx();
  const { data, error, loading } = useLoad(() => api.get(`/api/records/${id}`), [id]);
  if (loading) return <Page title="三式"><Spinner /></Page>;
  if (error || !data) return <Page title="三式"><ErrorText msg={error} /></Page>;
  const r = data.result;
  const A = (itemKey: string, label: string, value?: string, basis?: string) => ({ kind: data.kind, refId: id, itemKey, label, value, basis });
  return (
    <Page title="三式" sub={data.kind === 'qimen' ? t('奇门遁甲') : t('大六壬')}>
      <p className="lead">{r.question ? `${t('所问')}：${r.question}` : t('未填写所问之事')}</p>
      <TxNote />
      <PlainSummary kind={data.kind} result={r} insight={data.insight} title={data.kind === 'qimen' ? '奇门遁甲' : '大六壬'} anchor={A('free', data.kind === 'qimen' ? '奇门遁甲' : '大六壬')} />
      {data.kind === 'qimen' ? (
        <>
          <p className="small muted">{r.time} · {r.ganzhi.day}{t('日')} {r.ganzhi.hour}{t('时')} · {x(r.juName)} · {t('旬首')} {r.xunShou} · {t('值符')} {r.zhiFu} · {t('值使')} {r.zhiShi} · {t('旬空')} {r.kongwang.join('')} · {t('马星')} {r.horse}</p>
          <div className="qm-grid">
            {GRID.map((pn) => {
              const p = r.palaces.find((q: any) => q.palace === pn);
              return (
                <div key={pn} className={`qm-cell ${p.luck === '吉' ? 'good' : p.luck === '凶' ? 'bad' : ''} ${r.advice?.usePalaces?.some((u: any) => u.palace === pn) ? 'use' : ''}`}>
                  {pn === 5 ? <div className="qm-center"><strong>{x(r.juName)}</strong><div className="small">{t('地盘')} {p.earth}</div></div> : <>
                    <div className="qm-god">{t(p.god)}</div>
                    <div className="qm-row"><span>{t(p.star)}</span><span className="qm-stem">{p.heaven}{p.heavenExtra ? <small>{p.heavenExtra}</small> : null}</span></div>
                    <div className="qm-row"><span className="qm-gate">{t(p.gate)}</span><span className="qm-stem earth">{p.earth}</span></div>
                    <div className="qm-foot">{t(p.direction)} · {p.name}{p.kong && <em> {t('空')}</em>}{p.horse && <em> {t('马')}</em>}</div>
                    <span className="qm-ask"><Ask anchor={A(`palace:${pn}`, `${p.direction}（${p.name}宫）`, `${p.god}·${p.star}·${p.gate}，天盘${p.heaven}，地盘${p.earth}`, p.notes.join('、'))} /></span>
                  </>}
                </div>
              );
            })}
          </div>
          <p className="small muted">{t('上方为南。每宫：上为八神，中为九星与天盘干，下为八门与地盘干；金框为用神所在宫。')}</p>
          {r.advice && <p className="notice small">{t('用神')}：{x(r.advice.note)}　{t('吉方')}：{r.advice.goodDirections.map((d: string) => t(d)).join('、') || '—'}　{t('凶方')}：{r.advice.badDirections.map((d: string) => t(d)).join('、') || '—'}</p>}
        </>
      ) : (
        <>
          <p className="small muted">{r.time} · {r.dayGz}{t('日')} {r.hourGz}{t('时')} · {t('月将')} {r.yueJiang.branch}（{r.yueJiang.name}）{t('加')}{r.zhanShi} · {t('旬空')} {r.kongwang.join('')}</p>
          <div className="grid2">
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{t('四课')}</h3>
              <div className="lr-ke">{[...r.ke].reverse().map((k: any) => (
                <div key={k.index} className="lr-k"><div className="up">{k.upperName}<small>{t(r.jiangOf[k.upperName])}</small></div><div className="down">{k.lowerLabel}</div><div className="small muted">{t(k.relation) || '—'}</div></div>
              ))}</div>
              <h3>{t('三传')} · {t(r.method)}<Ask anchor={A('sanchuan', '三传', r.sanchuan.map((s: any) => `${s.pos}${s.branch}${s.liuqin}${s.jiang}`).join('，'), r.methodNote)} /></h3>
              <table className="plain">{/* 初中末 */}<tbody>{r.sanchuan.map((s: any) => (
                <tr key={s.pos}><td>{t(s.pos)}</td><td style={{ fontFamily: 'var(--serif)', fontSize: '1.2rem' }}>{s.branch}</td><td>{t(s.liuqin)}</td><td>{t(s.jiang)}</td><td>{s.kong ? <span className="chip bad">{t('空')}</span> : ''}</td></tr>
              ))}</tbody></table>
              <p className="small muted">{x(r.methodNote)}</p>
            </section>
            <section className="panel scroll-x">
              <h3 style={{ marginTop: 0 }}>{t('天地盘')}</h3>
              <table className="plain small lr-pan"><tbody>
                <tr><th>{t('天将')}</th>{r.tianpan.map((b: string, i: number) => <td key={i}>{t(r.jiangOf[b])}</td>)}</tr>
                <tr><th>{t('天盘')}</th>{r.tianpan.map((b: string, i: number) => <td key={i} style={{ fontFamily: 'var(--serif)' }}>{b}</td>)}</tr>
                <tr><th>{t('地盘')}</th>{'子丑寅卯辰巳午未申酉戌亥'.split('').map((b) => <td key={b} className="muted">{b}</td>)}</tr>
              </tbody></table>
              <p className="small muted">{t('贵人')} {r.guiren.branch}（{r.guiren.day ? t('昼') : t('夜')}，{r.guiren.forward ? t('顺行') : t('逆行')}）</p>
            </section>
          </div>
        </>
      )}
      <InsightView insight={data.insight} mk={A} />
      <Reading kind={data.kind} refId={id} label={data.kind === 'qimen' ? '奇门解读' : '六壬解读'} />
    </Page>
  );
}
