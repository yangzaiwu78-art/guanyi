// 阴宅风水（墓地）：测坐向、标水口与来水、核对形峦（龙穴砂水向）、年家吉凶 → 推演与补救方案
import React, { useState } from 'react';
import { MOUNTAINS, mountainOf } from '@yijing/engine';
import { Luopan } from '../luopan';
import { Ask, ErrorText, Page, ProfilePicker, Reading, Spinner, api, go, useApp, useLoad, useRoute, useTx } from '../lib';
import { InsightView } from '../insight';

const MDEG = (m: string) => MOUNTAINS.indexOf(m) * 15;
const GROUPS = ['龙', '穴', '砂', '水', '向'] as const;

export function YinzhaiPage() {
  const { path } = useRoute();
  const id = path.split('/')[2];
  return id ? <YinzhaiResult id={id} /> : <YinzhaiNew />;
}

function MountainSelect({ value, onChange, label, hint }: { value: string; onChange: (v: string) => void; label: string; hint?: string }) {
  const { t } = useApp();
  return (
    <label className="field">{t(label)}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('未知 / 不填')}</option>
        {MOUNTAINS.map((m) => <option key={m} value={m}>{m}（{MDEG(m)}°）</option>)}
      </select>
      {hint && <span className="small muted">{t(hint)}</span>}
    </label>
  );
}

function YinzhaiNew() {
  const { t } = useApp();
  const forms = useLoad(() => api.get<any[]>('/api/yinzhai/forms'), []);
  const [deg, setDeg] = useState(180);
  const [exit, setExit] = useState('');
  const [from, setFrom] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [name, setName] = useState('');
  const [deadYear, setDeadYear] = useState('');
  const [pid, setPid] = useState('');
  const [f, setF] = useState<Record<string, boolean | undefined>>({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fm = mountainOf(deg);
  const submit = async () => {
    setBusy(true); setErr('');
    try {
      const body = { facingDeg: deg, waterExitDeg: exit ? MDEG(exit) : undefined, waterFromDeg: from ? MDEG(from) : undefined, year: Number(year) || undefined, deceasedBirthYear: deadYear ? Number(deadYear) : undefined, profileId: pid || undefined, forms: Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)), name, notes };
      const r = await api.post('/api/yinzhai', body);
      go(`/yinzhai/${r.id}`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Page title="阴宅风水" sub="坐向 · 水口 · 形峦 · 年家">
      <p className="small muted">{t('看住宅、办公室请用')} <a href="#/fengshui">{t('阳宅风水')}</a>。{t('阴宅以三合派为主：以水口定局、十二长生论来去水，并参看玄空飞星与形峦五诀（龙、穴、砂、水、向）。')}</p>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('1. 测量坐向')}</h3>
        <p className="small muted">{t('站在墓碑前，背对墓碑、面朝前方测量「向」。罗盘读数即向首度数。')}</p>
        <Luopan deg={deg} onChange={setDeg} />
        <p className="small">{t('当前')}：{t('坐')}{mountainOf(deg + 180).name}{t('向')}{fm.name}（{fm.yuan}{t('龙')}）{fm.kongwangWarning && <span className="error"> · {t(fm.kongwangWarning)}</span>}</p>
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('2. 水口与来水')}</h3>
        <div className="grid2">
          <MountainSelect label="水口（去水方）" value={exit} onChange={setExit} hint="水流出明堂、最后看不见的方位。用于定局：出乙辰为水局，辛戌火局，癸丑金局，丁未木局。" />
          <MountainSelect label="来水方" value={from} onChange={setFrom} hint="水从哪个方位流入明堂（溪流、沟渠、路面雨水）。" />
        </div>
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('3. 形峦核对（五诀）')}</h3>
        {!forms.data ? <Spinner /> : GROUPS.map((g) => (
          <div key={g} className="yin-forms">
            <strong className="yin-group">{t(g)}</strong>
            {forms.data.filter((x) => x.group === g).map((x) => (
              <div key={x.key} className="yin-form-row">
                <span>{t(x.label)}</span>
                <div className="seg">
                  {([[true, '是'], [false, '否'], [undefined, '未看']] as const).map(([v, l]) => (
                    <button key={l} type="button" aria-pressed={f[x.key] === v} onClick={() => setF({ ...f, [x.key]: v })}>{t(l)}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('4. 年份与亡者')}</h3>
        <div className="row">
          <label className="field">{t('安葬或修坟年份')}<input type="number" min={1901} max={2099} value={year} onChange={(e) => setYear(e.target.value)} style={{ width: 120 }} /></label>
          <label className="field">{t('亡者出生年（看冲克，可选）')}<input type="number" min={1850} max={2100} value={deadYear} onChange={(e) => setDeadYear(e.target.value)} style={{ width: 160 }} /></label>
          <label className="field">{t('名称（可选）')}<input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder={t('如：祖父墓')} /></label>
        </div>
        <ProfilePicker value={pid} onChange={setPid} label="亡者档案（可选，代替出生年）" />
        <label className="field" style={{ marginTop: '.75rem' }}>{t('补充说明')}<textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder={t('如：背后有山，左侧有小溪自西向东流')} /></label>
      </section>
      <ErrorText msg={err} />
      <button className="primary" onClick={submit} disabled={busy}>{busy ? t('分析中…') : t('开始分析')}</button>
    </Page>
  );
}

function YinzhaiResult({ id }: { id: string }) {
  const { t } = useApp();
  const x = useTx();
  const { data, error, loading } = useLoad(() => api.get(`/api/records/${id}`), [id]);
  if (loading) return <Page title="阴宅风水"><Spinner /></Page>;
  if (error) return <Page title="阴宅风水"><ErrorText msg={error} /></Page>;
  const r = data.result;
  const A = (k: string, label: string, value?: string, basis?: string) => ({ kind: 'yinzhai', refId: id, itemKey: k, label, value, basis });
  const fs = r.flyingStars;
  const order = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'];
  return (
    <Page title="阴宅风水" sub={`${t('坐')}${r.sitting.name}${t('向')}${r.facing.name}`}>
      <p><a href="#/yinzhai">← {t('重新测一处')}</a> · <a href={`#/almanac?event=${encodeURIComponent('安葬')}`}>{t('选安葬吉日')}</a></p>
      <section className="panel">
        <div className="row" style={{ gap: '2rem', alignItems: 'baseline' }}>
          <div><div className="small muted">{t('坐向')}</div><div className="big-serif">{t('坐')}{r.sitting.name}{t('向')}{r.facing.name}<Ask anchor={A('facing', `坐${r.sitting.name}向${r.facing.name}`, r.steps[0]?.basis)} /></div></div>
          <div><div className="small muted">{t('局')}</div><div className="big-serif">{r.ju ? `${t(r.ju)}${t('局')}` : t('未定（未填水口）')}</div></div>
          <div><div className="small muted">{t('玄空')}</div><div className="big-serif">{fs.periodName} · {t(fs.pattern)}</div></div>
          <div><div className="small muted">{t('年份')}</div><div className="big-serif">{r.year}</div></div>
        </div>
      </section>
      {r.ring && (
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>{t('十二长生水法')}（{t(r.ju)}{t('局')}）</h3>
          <div className="ring-grid">
            {r.mountains.map((m: string) => (
              <div key={m} className={`ring-cell ${m === r.facing.name ? 'is-facing' : ''} ${m === r.waterExit ? 'is-exit' : ''} ${['长生', '临官', '帝旺', '冠带'].includes(r.ring[m]) ? 'st-good' : ['病', '死', '绝'].includes(r.ring[m]) ? 'st-bad' : ''}`}>
                <span className="ring-m">{m}</span><span className="ring-s">{t(r.ring[m])}</span>
              </div>
            ))}
          </div>
          <p className="small muted">{t('红框为向，蓝框为水口。来水宜自长生、冠带、临官、帝旺方，去水宜出衰、病、死、墓、绝方。')}</p>
        </section>
      )}
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('玄空飞星')}<span className="small muted">　{t('山星主丁，向星主财')}</span></h3>
        <div className="fs-grid small">
          {order.map((p) => { const c = fs.chart.find((z: any) => z.palace === p); return (
            <div key={p} className="fs-cell"><div className="muted">{t(c.direction)}</div><div><b>{c.shan}</b> <span className="muted">{c.yun}</span> <b className="xiang">{c.xiang}</b></div>{c.annual && <div className="muted">{t('年')}{c.annual}</div>}</div>
          ); })}
        </div>
      </section>
      <InsightView insight={data.insight} mk={(k, label, value, basis) => A(k, label, value, basis)} />
      {r.notes && <p className="small muted">{t('补充说明')}：{x(r.notes)}</p>}
      <Reading kind="yinzhai" refId={id} label="阴宅解读" />
    </Page>
  );
}
