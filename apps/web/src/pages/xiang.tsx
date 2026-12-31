import React, { useState } from 'react';
import { Ask, ErrorText, Page, ProfilePicker, Reading, Spinner, api, fileToDataUrl, go, useApp, useLoad, useRoute } from '../lib';
import { InsightView } from '../insight';
import { PlainSummary } from '../plain';

export function XiangPage() {
  const { path } = useRoute();
  const id = path.split('/')[2];
  return id ? <XiangResult id={id} /> : <XiangNew />;
}

function XiangNew() {
  const { t, config } = useApp();
  const [kind, setKind] = useState<'palm' | 'face'>('palm');
  const [consent, setConsent] = useState(false);
  const [features, setFeatures] = useState<Record<string, string>>({});
  const [info, setInfo] = useState('');
  const [age, setAge] = useState('');
  const [profileId, setProfileId] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const defs: any[] = (kind === 'palm' ? config?.palmFeatures : config?.faceFeatures) || [];
  const upload = async (file: File) => {
    setErr(''); setBusy(true); setInfo('');
    try {
      const dataUrl = await fileToDataUrl(file, 1280);
      const a = await api.post('/api/assets', { purpose: kind, dataUrl, consent: true });
      const v = await api.post('/api/ai/vision', { kind, assetId: a.id });
      setFeatures(v.features || {});
      setInfo(`${v.notes || ''}${typeof v.confidence === 'number' ? `（${t('识别把握')} ${Math.round(v.confidence * 100)}%）` : ''}`);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const submit = async () => {
    setErr(''); setBusy(true);
    try {
      const r = await api.post('/api/xiangxue', { kind, features, age: age || undefined, profileId: profileId || undefined });
      go(`/xiang/${r.id}`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Page title="相学" sub="手相 · 面相">
      <div className="seg" style={{ marginBottom: '1rem' }}>
        <button aria-pressed={kind === 'palm'} onClick={() => { setKind('palm'); setFeatures({}); }}>{t('手相')}</button>
        <button aria-pressed={kind === 'face'} onClick={() => { setKind('face'); setFeatures({}); }}>{t('面相')}</button>
      </div>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('1. 拍照识别（可跳过，直接手动选择特征）')}</h3>
        <p className="small muted">{kind === 'palm' ? t('手掌自然张开、掌心朝向镜头，光线均匀，掌纹清晰可见。') : t('正脸、素颜或淡妆、光线均匀，不戴帽子和眼镜。')}</p>
        <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          {t('我同意上传本人（或已获同意者）的{x}照片用于特征识别；照片分析后立即删除，不用于模型训练，也不做身份识别。', { x: kind === 'palm' ? t('手掌') : t('面部') })}
        </label>
        <div style={{ marginTop: '.75rem' }}>
          <label className={`btn ${!consent ? 'disabled' : ''}`} aria-disabled={!consent} style={!consent ? { opacity: .5, pointerEvents: 'none' } : undefined}>
            {t('拍照或选择照片')}<input type="file" accept="image/*" capture={kind === 'face' ? 'user' : 'environment'} hidden disabled={!consent} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
          {busy && <Spinner />}
        </div>
        {info && <p className="notice small">{info}</p>}
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('2. 核对特征')}</h3>
        <p className="small muted">{t('识别结果可能有误，请对照实际情况逐项确认或修改。')}</p>
        <div className="grid2">
          {defs.map((d) => (
            <label key={d.key} className="field">{d.label}
              <select value={features[d.key] || ''} onChange={(e) => setFeatures((f) => ({ ...f, [d.key]: e.target.value }))}>
                <option value="">{t('不确定 / 跳过')}</option>
                {d.options.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          ))}
        </div>
        <div className="row" style={{ marginTop: '1rem' }}>
          {kind === 'face' && <label className="field">{t('年龄（看流年部位）')}<input type="number" min={18} max={100} value={age} onChange={(e) => setAge(e.target.value)} style={{ width: 120 }} /></label>}
          <ProfilePicker value={profileId} onChange={setProfileId} label="关联档案（可与八字对照）" />
          <button className="primary" onClick={submit} disabled={busy || !Object.values(features).some(Boolean)}>{t('生成解读')}</button>
        </div>
      </section>
      <ErrorText msg={err} />
      <p className="small muted">{t('相学内容基于传统文化，仅供参考；不评价颜值，不作健康诊断。为保护未成年人，不提供未成年人面相分析。')}</p>
    </Page>
  );
}

function XiangResult({ id }: { id: string }) {
  const { t } = useApp();
  const { data, error, loading } = useLoad(() => api.get(`/api/records/${id}`), [id]);
  if (loading) return <Page title="相学"><Spinner /></Page>;
  if (error) return <Page title="相学"><ErrorText msg={error} /></Page>;
  const r = data.result;
  return (
    <Page title="相学" sub={data.title}>
      <PlainSummary kind="xiangxue" result={r} insight={data.insight} title="相学" anchor={{ kind: 'xiangxue', refId: id, itemKey: 'free', label: '相学' }} />
      <section className="panel">
        <table className="plain">
          <tbody>{r.items.map((i: any) => (
            <tr key={i.key}><td style={{ whiteSpace: 'nowrap' }}><strong>{i.label}</strong></td><td>{i.value}</td><td className="small">{i.reading}</td><td><Ask anchor={{ kind: 'xiangxue', refId: id, itemKey: i.key, label: `${i.label}：${i.value}`, value: i.reading }} /></td></tr>
          ))}</tbody>
        </table>
        {r.liunian && <p className="notice">{r.liunian.note}<Ask anchor={{ kind: 'xiangxue', refId: id, itemKey: 'liunian', label: `面相流年：${r.liunian.position}`, value: r.liunian.note }} /></p>}
        <p className="small muted">{r.disclaimer}</p>
      </section>
      <InsightView insight={data.insight} mk={(itemKey, label, value, basis) => ({ kind: 'xiangxue', refId: id, itemKey, label, value, basis })} title="优势与需留意" />
      <Reading kind="xiangxue" refId={id} label={data.input.kind === 'palm' ? '手相解读' : '面相解读'} />
    </Page>
  );
}
