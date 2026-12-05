import React, { useState } from 'react';
import { Ask, El, ErrorText, Page, ProfilePicker, Reading, Spinner, api, go, useApp, useLoad, useRoute } from '../lib';

export function NamingPage() {
  const { t } = useApp();
  const { path } = useRoute();
  const id = path.split('/')[2];
  const [tab, setTab] = useState<'gen' | 'eval' | 'brand' | 'english'>('gen');
  const [f, setF] = useState({ surname: '', profileId: '', length: 2, generationChar: '', generationPos: 1, preferChars: '', avoidChars: '', surnameStrokes: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [ev, setEv] = useState({ fullName: '', profileId: '', givenStrokes: '' });
  const [evr, setEvr] = useState<any>(null);
  const rec = useLoad(() => (id ? api.get(`/api/records/${id}`) : Promise.resolve(null)), [id]);
  const [compare, setCompare] = useState<string[]>([]);
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const gen = async () => {
    setErr(''); setBusy(true);
    try {
      const r = await api.post('/api/naming', { ...f, surnameStrokes: f.surnameStrokes ? f.surnameStrokes.split(/[,，\s]+/).map(Number) : undefined });
      go(`/naming/${r.id}`);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const evaluate = async () => {
    setErr(''); setEvr(null);
    try { setEvr(await api.post('/api/naming/evaluate', { fullName: ev.fullName, profileId: ev.profileId || undefined, givenStrokes: ev.givenStrokes ? ev.givenStrokes.split(/[,，\s]+/).map(Number) : undefined })); } catch (e) { setErr((e as Error).message); }
  };
  const r = rec.data?.result;
  const A = (k: string, label: string, value?: string, basis?: string) => ({ kind: 'naming', refId: id, itemKey: k, label, value, basis });
  const LuckChip = ({ l }: { l: string }) => <span className={`chip ${l === '吉' ? 'good' : l === '凶' ? 'bad' : ''}`}>{l}</span>;
  return (
    <Page title="起名" sub="八字 · 五格 · 音律">
      <div className="seg" style={{ marginBottom: '1rem' }}>
        <button aria-pressed={tab === 'gen'} onClick={() => setTab('gen')}>{t('宝宝起名 / 改名')}</button>
        <button aria-pressed={tab === 'eval'} onClick={() => setTab('eval')}>{t('姓名测评')}</button>
        <button aria-pressed={tab === 'brand'} onClick={() => setTab('brand')}>{t('公司 / 店铺起名')}</button>
        <button aria-pressed={tab === 'english'} onClick={() => setTab('english')}>{t('英文名')}</button>
      </div>
      {tab === 'brand' ? <BrandTab /> : tab === 'english' ? <EnglishTab /> : tab === 'gen' ? (
        <section className="panel">
          <div className="row">
            <label className="field">{t('姓氏')}<input value={f.surname} onChange={(e) => set('surname', e.target.value.trim())} maxLength={2} style={{ width: 90 }} /></label>
            <ProfilePicker value={f.profileId} onChange={(v) => set('profileId', v)} label="按谁的八字起名" />
            <label className="field">{t('字数')}<select value={f.length} onChange={(e) => set('length', Number(e.target.value))}><option value={2}>{t('双名')}</option><option value={1}>{t('单名')}</option></select></label>
          </div>
          <div className="row" style={{ marginTop: '.75rem' }}>
            <label className="field">{t('字辈（可选）')}<input value={f.generationChar} onChange={(e) => set('generationChar', e.target.value.trim().slice(0, 1))} style={{ width: 80 }} /></label>
            {f.generationChar && <label className="field">{t('字辈位置')}<select value={f.generationPos} onChange={(e) => set('generationPos', Number(e.target.value))}><option value={1}>{t('第一个字')}</option><option value={2}>{t('第二个字')}</option></select></label>}
            <label className="field">{t('偏好用字')}<input value={f.preferChars} onChange={(e) => set('preferChars', e.target.value)} placeholder={t('如：宇 安')} /></label>
            <label className="field">{t('避开的字')}<input value={f.avoidChars} onChange={(e) => set('avoidChars', e.target.value)} placeholder={t('如长辈名字用字')} /></label>
            <label className="field">{t('姓氏康熙笔画（字库未收录时填）')}<input value={f.surnameStrokes} onChange={(e) => set('surnameStrokes', e.target.value)} style={{ width: 120 }} /></label>
          </div>
          <button className="primary" style={{ marginTop: '1rem' }} onClick={gen} disabled={busy || !f.surname || !f.profileId}>{t('生成名字')}</button>
          {busy && <Spinner />}
          <p className="small muted">{t('先为宝宝建一份档案（出生后填出生时间），按八字喜用神选字，再用三才五格、音律和字义打分。')}</p>
        </section>
      ) : (
        <section className="panel">
          <div className="row">
            <label className="field">{t('姓名')}<input value={ev.fullName} onChange={(e) => setEv({ ...ev, fullName: e.target.value.trim() })} /></label>
            <ProfilePicker value={ev.profileId} onChange={(v) => setEv({ ...ev, profileId: v })} label="对应档案（可选）" />
            <label className="field">{t('名字各字康熙笔画（可选）')}<input value={ev.givenStrokes} onChange={(e) => setEv({ ...ev, givenStrokes: e.target.value })} placeholder="9,12" /></label>
            <button className="primary" onClick={evaluate} disabled={!ev.fullName}>{t('测评')}</button>
          </div>
          {evr && (
            <div style={{ marginTop: '1rem' }}>
              <p style={{ fontFamily: 'var(--serif)', fontSize: '1.5rem', margin: 0 }}>{evr.surname}{evr.given} <span className="small muted">{evr.score}/100</span></p>
              <Wuge w={evr.wuge} Luck={LuckChip} />
              <p className="small">{evr.chars.map((c: any) => `${c.char}${c.element ? `（${c.element}，${c.meaning || ''}）` : `（${c.strokes}画）`}`).join(' ')}</p>
            </div>
          )}
        </section>
      )}
      <ErrorText msg={err} />
      {r && tab === 'gen' && (
        <>
          <h2>{rec.data.title}</h2>
          <p className="small muted">{r.yongshen.summary}</p>
          {compare.length >= 2 && (
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{t('并排对比')}</h3>
              <table className="plain small">
                <thead><tr><th /> {compare.map((n) => <th key={n}>{n}</th>)}</tr></thead>
                <tbody>
                  {(['score', 'wuxing', 'wuge', 'yinlv', 'meaning'] as const).map((k) => (
                    <tr key={k}><td>{t({ score: '总分', wuxing: '五行', wuge: '五格', yinlv: '音律', meaning: '字义' }[k])}</td>
                      {compare.map((n) => { const c = r.names.find((x: any) => x.name === n); return <td key={n}>{k === 'score' ? c.score : c.breakdown[k]}</td>; })}</tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <div className="grid2">
            {r.names.map((n: any) => (
              <section className="panel" key={n.name} style={{ marginBottom: 0 }}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontFamily: 'var(--serif)', fontSize: '1.6rem', fontWeight: 700 }}>{n.name}</span>
                  <span>{n.score}<span className="small muted">{t('分')}</span><Ask anchor={A(`name:${n.name}`, n.name, `${n.score}分：五行${n.breakdown.wuxing}/30，五格${n.breakdown.wuge}/30，音律${n.breakdown.yinlv}/20，字义${n.breakdown.meaning}/20`, n.reasons.join('；'))} /></span>
                </div>
                <p className="small" style={{ margin: '.25rem 0' }}>{n.chars.map((c: any) => <span key={c.char} style={{ marginRight: '.75rem' }}>{c.char}<span className="muted">（{c.pinyin}{c.tone} · <El e={c.element} /> · {c.strokes}{t('画')}）</span></span>)}</p>
                <p className="small muted" style={{ margin: 0 }}>{n.chars.map((c: any) => c.meaning).join('；')}</p>
                <Wuge w={n.wuge} Luck={LuckChip} />
                <label className="check small"><input type="checkbox" checked={compare.includes(n.name)} onChange={(e) => setCompare((x) => (e.target.checked ? [...x, n.name].slice(-3) : x.filter((y) => y !== n.name)))} />{t('加入对比')}</label>
              </section>
            ))}
          </div>
          <Reading kind="naming" refId={id} label="名字点评" />
        </>
      )}
    </Page>
  );
}

function Wuge({ w, Luck }: { w: any; Luck: React.FC<{ l: string }> }) {
  const { t } = useApp();
  return (
    <p className="small" style={{ margin: '.25rem 0' }}>
      {t('天格')}{w.tian}<Luck l={w.luck.tian} /> {t('人格')}{w.ren}<Luck l={w.luck.ren} /> {t('地格')}{w.di}<Luck l={w.luck.di} /> {t('外格')}{w.wai}<Luck l={w.luck.wai} /> {t('总格')}{w.zong}<Luck l={w.luck.zong} />
      <br /><span className="muted">{t('三才')} {w.sancai.text}（{w.sancai.luck}）</span>
    </p>
  );
}

function BrandTab() {
  const { t } = useApp();
  const inds = useLoad(() => api.get('/api/naming/industries'), []);
  const [f, setF] = useState({ industry: '', suffix: '有限公司', city: '', profileId: '', preferChars: '', avoidChars: '' });
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => { setErr(''); setBusy(true); try { setR(await api.post('/api/naming/brand', { ...f, profileId: f.profileId || undefined })); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  return (
    <section className="panel">
      <div className="row">
        <label className="field">{t('行业')}<select value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })}><option value="">{t('请选择')}</option>{(inds.data || []).map((x: any) => <option key={x.name} value={x.name}>{t(x.name)}（{x.element}）</option>)}</select></label>
        <label className="field">{t('地名（可选）')}<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} style={{ width: 100 }} /></label>
        <label className="field">{t('后缀')}<input value={f.suffix} onChange={(e) => setF({ ...f, suffix: e.target.value })} placeholder={t('如：有限公司、餐厅、工作室')} /></label>
        <ProfilePicker value={f.profileId} onChange={(v) => setF({ ...f, profileId: v })} label="负责人（可选，按其喜用神选字）" />
      </div>
      <div className="row" style={{ marginTop: '.5rem' }}>
        <label className="field">{t('偏好用字')}<input value={f.preferChars} onChange={(e) => setF({ ...f, preferChars: e.target.value })} /></label>
        <label className="field">{t('避开的字')}<input value={f.avoidChars} onChange={(e) => setF({ ...f, avoidChars: e.target.value })} /></label>
        <button className="primary" onClick={run} disabled={!f.industry || busy}>{t('生成字号')}</button>
      </div>
      <p className="small muted">{t('字号按行业五行相生、负责人喜用神、总笔画八十一数理与声调起伏打分。注册前请到当地市场监管部门核名，并查询商标。')}</p>
      <ErrorText msg={err} />
      {r && (
        <>
          <p className="small">{t('行业五行')}：<El e={r.industryElement} />{r.owner && ` · ${t('负责人')}：${r.owner}`}</p>
          <table className="plain">
            <thead><tr><th>{t('名称')}</th><th>{t('五行')}</th><th>{t('笔画')}</th><th>{t('评分')}</th><th>{t('理由')}</th><th /></tr></thead>
            <tbody>{r.candidates.map((c: any) => (
              <tr key={c.full}><td style={{ fontFamily: 'var(--serif)', fontSize: '1.1rem', whiteSpace: 'nowrap' }}>{c.full}</td><td>{c.chars.map((x: any) => <El key={x.char} e={x.element} />)}</td><td>{c.strokes}（{c.shuli}）</td><td>{c.score}</td><td className="small">{c.reasons.join('；')}<div className="muted">{c.meaning}</div></td>
                <td><Ask anchor={{ kind: 'naming', refId: '', itemKey: `brand:${c.name}`, label: `字号「${c.name}」`, value: c.full, basis: c.reasons.join('；') }} /></td></tr>
            ))}</tbody>
          </table>
        </>
      )}
    </section>
  );
}

function EnglishTab() {
  const { t } = useApp();
  const [f, setF] = useState({ chineseName: '', pinyin: '', profileId: '', gender: 'female' });
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState('');
  const run = async () => { setErr(''); try { setR(await api.post('/api/naming/english', { ...f, profileId: f.profileId || undefined })); } catch (e) { setErr((e as Error).message); } };
  return (
    <section className="panel">
      <div className="row">
        <label className="field">{t('中文名（名字部分）')}<input value={f.chineseName} onChange={(e) => setF({ ...f, chineseName: e.target.value.trim() })} placeholder={t('如：欣怡')} style={{ width: 120 }} /></label>
        <label className="field">{t('或拼音')}<input value={f.pinyin} onChange={(e) => setF({ ...f, pinyin: e.target.value })} placeholder="xin yi" style={{ width: 140 }} /></label>
        <label className="field">{t('性别')}<select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}><option value="female">{t('女')}</option><option value="male">{t('男')}</option></select></label>
        <ProfilePicker value={f.profileId} onChange={(v) => setF({ ...f, profileId: v })} label="档案（可选，按喜用五行挑意象）" />
        <button className="primary" onClick={run} disabled={!f.chineseName && !f.pinyin}>{t('推荐英文名')}</button>
      </div>
      <p className="small muted">{t('按中文名的发音（首音相近）、性别和喜用五行的意象推荐常见英文名，并附词源含义。')}</p>
      <ErrorText msg={err} />
      {r && (
        <table className="plain">
          <thead><tr><th>{t('英文名')}</th><th>{t('词源与含义')}</th><th>{t('推荐理由')}</th></tr></thead>
          <tbody>{r.candidates.map((c: any) => <tr key={c.name}><td style={{ fontFamily: 'var(--serif)', fontSize: '1.15rem' }}>{c.name}</td><td className="small">{c.origin}</td><td className="small">{c.reasons.join('；') || '—'}</td></tr>)}</tbody>
        </table>
      )}
    </section>
  );
}
