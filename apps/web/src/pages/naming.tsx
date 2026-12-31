import React, { useState } from 'react';
import { Ask, El, ErrorText, Page, ProfilePicker, Reading, Spinner, api, go, useApp, useLoad, useRoute } from '../lib';
import { PlainSummary } from '../plain';
import { CharPeek, NameReportView } from './namereport';

const COMPOUND = ['欧阳', '司马', '上官', '诸葛', '东方', '皇甫', '尉迟', '公孙', '慕容', '长孙', '宇文', '司徒', '夏侯', '轩辕', '令狐', '钟离', '端木', '独孤', '南宫', '西门', '百里', '呼延', '澹台', '濮阳', '淳于', '单于', '赫连', '拓跋', '万俟', '司空', '歐陽', '司馬', '諸葛', '東方', '尉遲', '公孫', '長孫', '軒轅'];

export function NamingPage() {
  const { t } = useApp();
  const { path, query } = useRoute() as any;
  const id = path.split('/')[2];
  const [tab, setTab] = useState<'gen' | 'rename' | 'eval' | 'brand' | 'english'>(query?.get?.('tab') || 'gen');
  const [f, setF] = useState({ surname: '', currentName: '', profileId: '', length: 2, generationChar: '', generationPos: 1, preferChars: '', avoidChars: '', surnameStrokes: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [ev, setEv] = useState({ surname: '', given: '', profileId: '', gender: '', surnameStrokes: '', givenStrokes: '' });
  const [evr, setEvr] = useState<any>(null);
  const rec = useLoad(() => (id ? api.get(`/api/records/${id}`) : Promise.resolve(null)), [id]);
  const [compare, setCompare] = useState<string[]>([]);
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const gen = async () => {
    setErr(''); setBusy(true);
    try {
      const r = await api.post('/api/naming', { ...f, currentName: tab === 'rename' ? f.currentName : undefined, surnameStrokes: f.surnameStrokes || undefined });
      go(`/naming/${r.id}`);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  // 姓栏里填了整个姓名时自动拆开
  const onEvSurname = (v: string) => {
    const s = v.replace(/\s+/g, '');
    if ([...s].length >= 3 || ([...s].length === 2 && !COMPOUND.includes(s) && !ev.given)) {
      const n = [...s].length >= 3 && COMPOUND.includes([...s].slice(0, 2).join('')) ? 2 : 1;
      setEv({ ...ev, surname: [...s].slice(0, n).join(''), given: [...s].slice(n).join('') });
    } else setEv({ ...ev, surname: s });
  };
  const evaluate = async () => {
    setErr(''); setEvr(null); setBusy(true);
    try { setEvr(await api.post('/api/naming/evaluate', { surname: ev.surname, given: ev.given, profileId: ev.profileId || undefined, gender: ev.gender || undefined, surnameStrokes: ev.surnameStrokes || undefined, givenStrokes: ev.givenStrokes || undefined })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const r = rec.data?.result;
  const A = (k: string, label: string, value?: string, basis?: string) => ({ kind: 'naming', refId: id, itemKey: k, label, value, basis });
  const LuckChip = ({ l }: { l: string }) => <span className={`chip ${l === '吉' ? 'good' : l === '凶' ? 'bad' : ''}`}>{l}</span>;
  const genForm = (rename: boolean) => (
    <section className="panel">
      <div className="row">
        <label className="field">{t('姓')}<input value={f.surname} onChange={(e) => set('surname', e.target.value.trim())} maxLength={4} style={{ width: 90 }} placeholder={t('如：欧阳')} /></label>
        {rename && <label className="field">{t('现在的名字（全名）')}<input value={f.currentName} onChange={(e) => { const v = e.target.value.trim(); set('currentName', v); if (!f.surname && v) set('surname', COMPOUND.includes([...v].slice(0, 2).join('')) && [...v].length >= 3 ? [...v].slice(0, 2).join('') : [...v][0]); }} style={{ width: 140 }} /></label>}
        <ProfilePicker value={f.profileId} onChange={(v) => set('profileId', v)} label={rename ? '改名人的档案' : '按谁的八字起名'} />
        <label className="field">{t('字数')}<select value={f.length} onChange={(e) => set('length', Number(e.target.value))}><option value={2}>{t('双名')}</option><option value={1}>{t('单名')}</option></select></label>
      </div>
      {f.surname && <p className="small" style={{ margin: '.35rem 0 0' }}><CharPeek text={f.surname} surname={f.surname} /></p>}
      <div className="row" style={{ marginTop: '.75rem' }}>
        <label className="field">{t('字辈（可选）')}<input value={f.generationChar} onChange={(e) => set('generationChar', e.target.value.trim().slice(0, 1))} style={{ width: 80 }} /></label>
        {f.generationChar && <label className="field">{t('字辈位置')}<select value={f.generationPos} onChange={(e) => set('generationPos', Number(e.target.value))}><option value={1}>{t('第一个字')}</option><option value={2}>{t('第二个字')}</option></select></label>}
        <label className="field">{t('偏好用字')}<input value={f.preferChars} onChange={(e) => set('preferChars', e.target.value)} placeholder={t('如：宇 安')} /></label>
        <label className="field">{t('避开的字')}<input value={f.avoidChars} onChange={(e) => set('avoidChars', e.target.value)} placeholder={t('如长辈名字用字')} /></label>
      </div>
      <details className="small" style={{ marginTop: '.5rem' }}><summary>{t('笔画不对？手动指定姓的康熙笔画')}</summary>
        <label className="field">{t('姓各字康熙笔画，用逗号分开')}<input value={f.surnameStrokes} onChange={(e) => set('surnameStrokes', e.target.value)} style={{ width: 120 }} placeholder="11" /></label>
      </details>
      <button className="primary" style={{ marginTop: '1rem' }} onClick={gen} disabled={busy || !f.surname || !f.profileId || (rename && !f.currentName)}>{rename ? t('测评现名并推荐新名') : t('生成名字')}</button>
      {busy && <Spinner />}
      <p className="small muted">{rename ? t('先按八字、五格、音律测评现在的名字，再保留姓氏推荐新名，并逐个对比改善了哪些方面。') : t('先为宝宝建一份档案（出生后填出生时间），按八字喜用神选字，再用三才五格、音律和字义打分。')}</p>
    </section>
  );
  return (
    <Page title="起名" sub="八字 · 五格 · 音律">
      <div className="seg" style={{ marginBottom: '1rem' }}>
        <button aria-pressed={tab === 'gen'} onClick={() => setTab('gen')}>{t('宝宝起名')}</button>
        <button aria-pressed={tab === 'rename'} onClick={() => setTab('rename')}>{t('改名')}</button>
        <button aria-pressed={tab === 'eval'} onClick={() => setTab('eval')}>{t('姓名测评')}</button>
        <button aria-pressed={tab === 'brand'} onClick={() => setTab('brand')}>{t('公司 / 店铺起名')}</button>
        <button aria-pressed={tab === 'english'} onClick={() => setTab('english')}>{t('英文名')}</button>
      </div>
      {tab === 'brand' ? <BrandTab /> : tab === 'english' ? <EnglishTab /> : tab === 'gen' || tab === 'rename' ? genForm(tab === 'rename') : (
        <section className="panel">
          <div className="row">
            <label className="field">{t('姓')}<input value={ev.surname} onChange={(e) => onEvSurname(e.target.value)} style={{ width: 90 }} placeholder={t('如：张、欧阳')} /></label>
            <label className="field">{t('名')}<input value={ev.given} onChange={(e) => setEv({ ...ev, given: e.target.value.replace(/\s+/g, '') })} style={{ width: 110 }} placeholder={t('如：子涵')} /></label>
            <ProfilePicker value={ev.profileId} onChange={(v) => setEv({ ...ev, profileId: v })} label="对应档案（可选，用于八字补益）" />
            {!ev.profileId && <label className="field">{t('性别')}<select value={ev.gender} onChange={(e) => setEv({ ...ev, gender: e.target.value })}><option value="">{t('不限')}</option><option value="male">{t('男')}</option><option value="female">{t('女')}</option></select></label>}
            <button className="primary" onClick={evaluate} disabled={!ev.surname || !ev.given || busy}>{t('测评')}</button>
          </div>
          {(ev.surname || ev.given) && <p className="small" style={{ margin: '.35rem 0 0' }}><CharPeek text={ev.surname + ev.given} surname={ev.surname} /></p>}
          <details className="small" style={{ marginTop: '.5rem' }}><summary>{t('笔画不对？手动指定康熙笔画')}</summary>
            <div className="row">
              <label className="field">{t('姓各字')}<input value={ev.surnameStrokes} onChange={(e) => setEv({ ...ev, surnameStrokes: e.target.value })} placeholder="11" style={{ width: 90 }} /></label>
              <label className="field">{t('名各字')}<input value={ev.givenStrokes} onChange={(e) => setEv({ ...ev, givenStrokes: e.target.value })} placeholder="3,12" style={{ width: 110 }} /></label>
            </div>
          </details>
          <p className="small muted">{t('姓与名分开填：复姓（欧阳、司马等）或两家合姓都填在「姓」里。只填姓栏时会自动拆分。')}</p>
          {busy && <Spinner />}
          {evr && <div style={{ marginTop: '1rem' }}><PlainSummary kind="evaluate" result={evr} title="姓名打分" /><NameReportView r={evr} anchorBase={{ kind: 'naming', refId: '' }} /></div>}
        </section>
      )}
      <ErrorText msg={err} />
      {r && (tab === 'gen' || tab === 'rename') && (
        <>
          <h2>{rec.data.title}</h2>
          <PlainSummary kind="naming" result={r} insight={rec.data.insight} title="起名" anchor={{ kind: 'naming', refId: id, itemKey: 'free', label: '起名' }} />
          <p className="small muted">{r.yongshen.summary}</p>
          {r.current && (
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{t('现名测评')}</h3>
              <NameReportView r={{ ...r.current, yongshen: r.yongshen }} anchorBase={{ kind: 'naming', refId: id }} />
            </section>
          )}
          {r.combos?.length > 0 && <p className="small">{t('此姓的吉祥笔画组合')}：{r.combos.map((c: any) => <span key={c.strokes.join('+')} className="chip" title={c.sancai}>{c.strokes.join(' + ')}</span>)}</p>}
          {compare.length >= 2 && (
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{t('并排对比')}</h3>
              <table className="plain small">
                <thead><tr><th /> {compare.map((n) => <th key={n}>{n}</th>)}</tr></thead>
                <tbody>
                  {(['score', 'wuxing', 'wuge', 'yinlv', 'meaning'] as const).map((k) => (
                    <tr key={k}><td>{t({ score: '总分', wuxing: '八字补益', wuge: '五格三才', yinlv: '音律', meaning: '字形字义' }[k])}</td>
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
                  <span>{n.score}<span className="small muted">{t('分')}</span>{n.report?.grade && <LuckChip l={n.report.grade} />}
                    {r.current && <span className={`chip ${n.score > r.current.score ? 'good' : ''}`}>{n.score > r.current.score ? '+' : ''}{n.score - r.current.score}</span>}
                    <Ask anchor={A(`name:${n.name}`, n.name, `${n.score}分：八字${n.breakdown.wuxing}，五格三才${n.breakdown.wuge}，音律${n.breakdown.yinlv}，字形字义${n.breakdown.meaning}`, n.reasons.join('；'))} /></span>
                </div>
                <p className="small" style={{ margin: '.25rem 0' }}>{n.chars.map((c: any) => <span key={c.char} style={{ marginRight: '.75rem' }}>{c.char}<span className="muted">（{c.mark || `${c.pinyin}${c.tone}`} · <El e={c.element} /> · {c.strokes}{t('画')}）</span></span>)}</p>
                <p className="small muted" style={{ margin: 0 }}>{n.chars.map((c: any) => c.meaning).filter(Boolean).join('；')}</p>
                <Wuge w={n.wuge} Luck={LuckChip} />
                {n.report?.notes?.yinlv?.some((x: any) => x.tone === 'bad') && <p className="small error" style={{ margin: 0 }}>{n.report.notes.yinlv.filter((x: any) => x.tone === 'bad').map((x: any) => x.text).join('；')}</p>}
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
      {t('天格')}{w.tian}<Luck l={w.luck.tian} /> {t('人格')}{w.ren}{w.info ? `·${w.info.ren.title}` : ''}<Luck l={w.luck.ren} /> {t('地格')}{w.di}<Luck l={w.luck.di} /> {t('外格')}{w.wai}<Luck l={w.luck.wai} /> {t('总格')}{w.zong}{w.info ? `·${w.info.zong.title}` : ''}<Luck l={w.luck.zong} />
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
