import React, { useEffect, useState } from 'react';
import { MOUNTAINS, flyingStars, toTraditional } from '@yijing/engine';
import { ArCompass, prepareSensors } from '../arcompass';
import { Luopan } from '../luopan';

/** 繁体模式下服务端返回的宫名已转换，比较时两边统一转换 */
const same = (a: string, b: string) => a === b || toTraditional(a) === toTraditional(b);
import { Ask, ErrorText, Page, ProfilePicker, Reading, Spinner, TxNote, api, fileToDataUrl, go, useApp, useLoad, useRoute, useTx } from '../lib';
import { InsightView } from '../insight';
import { PlainSummary } from '../plain';

const PALACES = ['坎', '艮', '震', '巽', '离', '坤', '兑', '乾', '中'];
const PALACE_DIR: Record<string, string> = { 坎: '北', 艮: '东北', 震: '东', 巽: '东南', 离: '南', 坤: '西南', 兑: '西', 乾: '西北', 中: '中宫' };

export function FengshuiPage() {
  const { path } = useRoute();
  const id = path.split('/')[2];
  return id ? <FengshuiResult id={id} /> : <FengshuiNew />;
}

function FengshuiNew() {
  const { t } = useApp();
  const kind = 'yang' as const;
  const [deg, setDeg] = useState(() => { const m = /[?&]deg=([\d.]+)/.exec(location.hash); return m ? Number(m[1]) % 360 : 180; });
  const [profileId, setProfileId] = useState('');
  const [builtYear, setBuiltYear] = useState('');
  const [rooms, setRooms] = useState<{ name: string; palace: string }[]>([]);
  const [shaQi, setShaQi] = useState<{ type: string; detail: string }[]>([]);
  const [observations, setObs] = useState<string[]>([]);
  const [assetIds, setAssetIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [arSite, setArSite] = useState(false);
  const upload = async (file: File | string, purpose: 'floorplan' | 'site' | 'grave', dir?: number) => {
    setErr(''); setBusy(t('正在上传并识别图片…'));
    try {
      const dataUrl = typeof file === 'string' ? file : await fileToDataUrl(file);
      const a = await api.post('/api/assets', { purpose, dataUrl });
      setAssetIds((x) => [...x, a.id]);
      const where = dir !== undefined ? `${MOUNTAINS[Math.round(dir / 15) % 24]}方（${Math.round(dir)}°）` : '';
      const v = await api.post('/api/ai/vision', { kind: purpose === 'floorplan' ? 'floorplan' : 'site', assetId: a.id, hint: where ? `照片朝${where}拍摄` : undefined });
      if (purpose === 'floorplan') setRooms(v.rooms || []);
      else { setObs((o) => [...o, ...(v.observations || []).map((x: string) => (where ? `${where}：${x}` : x))]); setShaQi((s) => [...s, ...(v.shaQi || []).map((x: any) => (where ? { ...x, detail: `${x.detail || ''}（位于${where}）` } : x))]); }
    } catch (e) { setErr((e as Error).message); }
    setBusy('');
  };
  const submit = async () => {
    setErr(''); setBusy(t('正在排盘…'));
    try {
      const r = await api.post('/api/fengshui', { kind, facingDeg: deg, profileId: profileId || undefined, builtYear: builtYear || undefined, year: new Date().getFullYear(), rooms, shaQi, observations, assetIds, notes });
      go(`/fengshui/${r.id}`);
    } catch (e) { setErr((e as Error).message); setBusy(''); }
  };
  return (
    <Page title="阳宅风水" sub="住宅 · 办公 · 店铺">
      <p className="small muted">{t('看墓地请用')} <a href="#/yinzhai">{t('阴宅风水')}</a>{t('：按坐向、水口、形峦与年家吉凶分析。')}</p>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('1. 测量坐向')}</h3>
        <Luopan deg={deg} onChange={setDeg} />
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('2. 上传图片（可选）')}</h3>
        {kind === 'yang' ? (
          <div className="row">
            <label className="btn">{t('上传户型图')}<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], 'floorplan')} /></label>
            <label className="btn">{t('上传室内外实景')}<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], 'site')} /></label>
            <button type="button" onClick={async () => { await prepareSensors(); setArSite(true); }}>{t('实景罗盘拍外景')}</button>
            {arSite && <ArCompass slot={{ key: 'site', label: '室外环境与形煞', tip: '对准路冲、尖角、高压线等，照片会记下方位' }} facingRef={deg} initial={deg} onCapture={(s) => upload(s.dataUrl, 'site', s.deg)} onClose={() => setArSite(false)} />}
          </div>
        ) : (
          <>
            <p className="small" style={{ color: 'var(--zhusha)' }}>{t('上传前请遮挡墓碑上的姓名与照片，保护逝者与家属隐私。')}</p>
            <label className="btn">{t('上传墓地及周边照片')}<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], 'grave')} /></label>
          </>
        )}
        {busy && <p className="small"><Spinner /> {busy}</p>}
        {kind === 'yang' && (
          <>
            <h3>{t('房间方位')}</h3>
            <p className="small muted">{t('AI 识别的结果请逐项核对；也可以手动添加。方位以房屋中心为准。')}</p>
            {rooms.map((r, i) => (
              <div className="row" key={i} style={{ marginBottom: '.35rem' }}>
                <input value={r.name} onChange={(e) => setRooms((x) => x.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} aria-label={t('房间名')} />
                <select value={r.palace} onChange={(e) => setRooms((x) => x.map((y, j) => (j === i ? { ...y, palace: e.target.value } : y)))} aria-label={t('方位')}>
                  {PALACES.map((p) => <option key={p} value={p}>{t(PALACE_DIR[p])}（{p}）</option>)}
                </select>
                <button className="quiet" onClick={() => setRooms((x) => x.filter((_, j) => j !== i))}>{t('删除')}</button>
              </div>
            ))}
            <button onClick={() => setRooms((x) => [...x, { name: '', palace: '中' }])}>{t('添加房间')}</button>
          </>
        )}
        {(observations.length > 0 || shaQi.length > 0) && (
          <>
            <h3>{t('识别到的环境')}</h3>
            <ul className="small">{observations.map((o, i) => <li key={`o${i}`}>{o}</li>)}{shaQi.map((s, i) => <li key={`s${i}`}><strong>{s.type}</strong> {s.detail} <button className="quiet" onClick={() => setShaQi((x) => x.filter((_, j) => j !== i))}>{t('不对，删除')}</button></li>)}</ul>
          </>
        )}
        <label className="field" style={{ marginTop: '.75rem' }}>{t('补充说明')}<textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder={kind === 'yang' ? t('如：大门正对电梯，主卧在西北角') : t('如：背后有山，左侧有小溪自西向东流')} /></label>
      </section>
      <section className="panel row">
        <ProfilePicker value={profileId} onChange={setProfileId} label={kind === 'yang' ? '宅主（算命卦）' : '主要后人（可选）'} />
        {kind === 'yang' && <label className="field">{t('入住或建成年份（定元运）')}<input type="number" min={1864} max={2099} value={builtYear} onChange={(e) => setBuiltYear(e.target.value)} placeholder={String(new Date().getFullYear())} style={{ width: 140 }} /></label>}
        <button className="primary" onClick={submit} disabled={!!busy}>{t('开始分析')}</button>
      </section>
      <ErrorText msg={err} />
    </Page>
  );
}

function FengshuiResult({ id }: { id: string }) {
  const { t } = useApp();
  const x = useTx();
  const { data, error, loading } = useLoad(() => api.get(`/api/records/${id}`), [id]);
  const [ti, setTi] = useState<boolean | null>(null);
  if (loading) return <Page title="风水"><Spinner /></Page>;
  if (error) return <Page title="风水"><ErrorText msg={error} /></Page>;
  const r = data.result;
  const b = r.bazhai, f0 = r.flyingStars;
  const jian = Math.abs(((r.facingDeg - f0.facing.center + 540) % 360) - 180) > 4.5;
  const useTi = ti ?? jian;
  const f = useTi ? flyingStars((r.facingDeg + 180) % 360, f0.period, data.input?.year || new Date().getFullYear(), true) : f0;
  const A = (k: string, label: string, value?: string, basis?: string) => ({ kind: 'fengshui', refId: id, itemKey: k, label, value, basis });
  const order = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'];
  return (
    <Page title="风水" sub={data.title}>
      <p className="lead">{t('坐')}{b.sitting.name}{t('向')}{b.facing.name}（{r.facingDeg}°）· {b.houseGua} · {t(b.houseGroup)}{r.person ? ` · ${t('宅主')}${r.person.gua}${t('命')}（${t(r.person.group)}）` : ''}</p>
      <PlainSummary kind="fengshui" result={r} insight={data.insight} year={Number(data.input?.year) || undefined} title="阳宅风水" anchor={A('free', '阳宅风水')} />
      {b.match && <p className="notice">{t(b.match)}<Ask anchor={A('match', '宅命配合', b.match, `${b.houseGua}，宅主${r.person?.gua}命`)} /></p>}
      <div className="grid2">
        <section>
          <h2 style={{ marginTop: 0 }}>{t('玄空飞星')}（{f.periodName} · {t(f.pattern)}）<Ask anchor={A('pattern', f.pattern, `${f.periodName}，坐${f.sitting.name}向${f.facing.name}`, f.note)} /></h2>
          {f.patterns?.length > 0 && <p className="small">{f.patterns.map((p: any) => <span key={p.name} className={`chip ${p.tone}`} title={p.text}>{t(p.name)}</span>)}　<span className="muted">{f.patterns.map((p: any) => p.text).join('；')}</span></p>}
          <div className="seg" style={{ marginBottom: '.4rem' }}><button aria-pressed={!useTi} onClick={() => setTi(false)}>{t('下卦')}</button><button aria-pressed={useTi} onClick={() => setTi(true)}>{t('替卦')}</button></div>
          {jian && <p className="small">{t('当前兼向（偏离中线超过 4.5°），宜用替卦')}</p>}
          <p className="small muted">{t('上方为南。每格左为山星、右为向星，中间为运星，下方为流年星。')}{f.annualCenter && ` ${t('今年')}${f.annualCenter}${t('入中')}`}</p>
          <div className="luoshu">
            {order.map((p) => {
              const c = f.chart.find((x: any) => same(x.palace, p));
              return (
                <div key={p}>
                  <div className="stars"><span title={t('山星')}>{c.shan}</span><span title={t('向星')} style={{ color: 'var(--zhusha)' }}>{c.xiang}</span></div>
                  <div className="yun">{c.yun}</div>
                  {c.annual && <div className="small muted" style={{ textAlign: 'center' }}>{c.annual}</div>}
                  <span className="pname">{t(c.direction)}<Ask anchor={A(`palace:${p}`, `${c.direction}（${p}宫）`, `运星${c.yun}，山星${c.shan}，向星${c.xiang}${c.annual ? `，流年${c.annual}` : ''}`, (r.rooms || []).filter((x: any) => same(x.palace, p)).map((x: any) => x.name).join('、'))} /></span>
                </div>
              );
            })}
          </div>
        </section>
        <section>
          <h2 style={{ marginTop: 0 }}>{t('八宅方位')}</h2>
          <table className="plain small">
            <thead><tr><th>{t('方位')}</th><th>{t('宅星')}</th>{r.person && <th>{t('宅主')}</th>}<th>{t('房间')}</th><th /></tr></thead>
            <tbody>{b.directions.map((d: any) => (
              <tr key={d.palace}>
                <td>{t(d.direction)}</td>
                <td style={{ color: d.luck.includes('吉') ? 'var(--tenghuang)' : undefined }}>{d.star}（{d.luck}）</td>
                {r.person && <td>{d.personalStar}</td>}
                <td>{(r.rooms || []).filter((x: any) => same(x.palace, d.palace)).map((x: any) => x.name).join('、')}</td>
                <td><Ask anchor={A(`bazhai:${d.palace}`, `${d.direction}${d.star}`, `${d.star}，${d.luck}`, d.desc)} /></td>
              </tr>
            ))}</tbody>
          </table>
        </section>
      </div>
      {f.chart[0]?.advice && (
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>{t('各方位布局建议')}<Ask anchor={A('advice', '各方位布局建议', f.chart.map((c: any) => `${c.direction}${c.advice.level}`).join('，'))} /></h3>
          {f.annualAlerts?.length > 0 && <div className="notice small"><strong>{t('今年需留意')}</strong><ul style={{ margin: '.3rem 0 0' }}>{f.annualAlerts.map((y: string) => <li key={y}>{x(y)}</li>)}</ul></div>}
          <div className="fs-advice">
            {order.map((p) => {
              const c = f.chart.find((x: any) => same(x.palace, p));
              const rooms = (r.rooms || []).filter((x: any) => same(x.palace, p)).map((x: any) => x.name).join('、');
              return (
                <div key={p} className={`fs-cell ${c.advice.level === '吉' ? 'good' : c.advice.level === '注意' ? 'bad' : ''}`}>
                  <strong>{t(c.direction)}</strong> <span className="small muted">{p}{t('宫')}{rooms ? ` · ${rooms}` : ''}</span> <span className={`chip ${c.advice.level === '吉' ? 'good' : c.advice.level === '注意' ? 'bad' : ''}`}>{t(c.advice.level)}</span>
                  <ul className="small">{c.advice.tips.map((y: string) => <li key={y}>{x(y)}</li>)}</ul>
                </div>
              );
            })}
          </div>
          <p className="small muted">{t('建议依玄空飞星的旺衰与流年星推断，化解方法为传统做法，仅供参考。')}</p>
        </section>
      )}
      {(r.shaQi?.length > 0 || r.observations?.length > 0 || r.notes) && (
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>{t('环境与形煞')}</h3>
          <ul className="small">{(r.observations || []).map((o: string, i: number) => <li key={i}>{o}</li>)}{(r.shaQi || []).map((s: any, i: number) => <li key={`s${i}`}>{s.type}：{s.detail}<Ask anchor={A(`sha:${i}`, s.type, s.detail)} /></li>)}</ul>
          {r.notes && <p className="small">{r.notes}</p>}
        </section>
      )}
      <InsightView insight={data.insight} mk={A} />
      <Reading kind="fengshui" refId={id} label="风水分析与布局建议" />
    </Page>
  );
}
