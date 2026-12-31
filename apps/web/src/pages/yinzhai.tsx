// 阴宅风水（墓地）：测坐向、标水口与来水、核对形峦（龙穴砂水向）、年家吉凶 → 推演与补救方案
import React, { useState } from 'react';
import { fangweiYearNow, MOUNTAINS, mountainOf } from '@yijing/engine';
import { Luopan } from '../luopan';
import { Ask, ErrorText, Page, ProfilePicker, Reading, Spinner, api, go, useApp, useLoad, useRoute, useTx } from '../lib';
import { InsightView } from '../insight';
import { PlainSummary } from '../plain';
import { YinPhotoWall, YinPhotos, type YinPhoto, type YinVision } from './yinphotos';
import { FangweiTabs, MeasureBanner, ShanshuiSummary, useMeasure } from '../fangwei';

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
  const [year, setYear] = useState(String(fangweiYearNow()));
  const [name, setName] = useState('');
  const [deadYear, setDeadYear] = useState('');
  const [kids, setKids] = useState('');
  const [pid, setPid] = useState('');
  const [f, setF] = useState<Record<string, boolean | undefined>>({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [degTouched, setDegTouched] = useState(false);
  const [photos, setPhotos] = useState<YinPhoto[]>([]);
  const [vision, setVision] = useState<(YinVision & { list: YinPhoto[] }) | null>(null);
  const [aiKeys, setAiKeys] = useState<string[]>([]);
  const [shaOn, setShaOn] = useState<boolean[]>([]);
  const [hint, setHint] = useState('');
  const fm = mountainOf(deg);
  const yr = Number(year) >= 1901 && Number(year) <= 2099 ? Number(year) : fangweiYearNow();
  const kidYears = (kids.match(/\d{4}/g) || []).map(Number).filter((y) => y >= 1900 && y <= 2100).slice(0, 6);
  const ms = useMeasure(deg, setDeg, setExit, setFrom);
  const facingDeg = ms.facingDeg;
  const AC = (itemKey: string, label: string, value?: string, basis?: string) => ({ kind: 'compass', refId: `deg:${facingDeg}`, itemKey, label, value, basis });
  const onDeg = (slot: string, d: number) => {
    const m = MOUNTAINS[Math.round(d / 15) % 24];
    if (slot === 'front' && !degTouched) { setDeg(d); setHint(t('已用「前方」照片的方位作为向首，可在上方罗盘复核。')); }
    if (slot === 'waterExit' && !exit) setExit(m);
    if (slot === 'waterFrom' && !from) setFrom(m);
  };
  const onVision = (v: YinVision, list: YinPhoto[]) => {
    const applied = Object.keys(v.forms).filter((k) => f[k] === undefined);
    setF((cur) => ({ ...cur, ...Object.fromEntries(applied.map((k) => [k, v.forms[k]])) }));
    setAiKeys(applied);
    setVision({ ...v, list: list.slice(0, 8) });
    setShaOn(v.sha.map(() => true));
  };
  const submit = async () => {
    setBusy(true); setErr('');
    try {
      const photoSha = (vision?.sha || []).filter((_, i) => shaOn[i]).map((x) => { const p = x.photo ? vision!.list[x.photo - 1] : undefined; return { type: x.type, detail: x.detail, slot: p?.slot, deg: p?.deg }; });
      const body = {
        facingDeg, waterExitDeg: exit ? MDEG(exit) : undefined, waterFromDeg: from ? MDEG(from) : undefined, year: Number(year) || undefined, deceasedBirthYear: deadYear ? Number(deadYear) : undefined, descendantYears: kidYears, profileId: pid || undefined,
        forms: Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)), name, notes,
        photos: photos.map((p) => ({ slot: p.slot, deg: p.deg, thumb: p.thumb, observations: p.observations, takenAt: p.takenAt })), photoSha,
      };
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
        <Luopan deg={deg} onChange={(d) => { setDeg(d); setDegTouched(true); }} />
        {hint && <p className="small muted">{hint}</p>}
        <p className="small">{t('当前')}：{t('坐')}{mountainOf(facingDeg + 180).name}{t('向')}{mountainOf(facingDeg).name}（{mountainOf(facingDeg).yuan}{t('龙')}）{!ms.measure && fm.kongwangWarning && <span className="error"> · {t(fm.kongwangWarning)}</span>}</p>
        <MeasureBanner m={ms} deg={deg} />
        <ShanshuiSummary facingDeg={facingDeg} year={yr} exitM={exit} />
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('山水水口 · 当年方位 · 地理五诀')}</h3>
        <p className="small muted">{t('不用拍照，转好罗盘就能看。在这里测到或选好的水口、来水，会一起填进下面「3. 水口与来水」；当年方位按第 5 步的安葬或修坟年份。')}</p>
        <FangweiTabs facingDeg={facingDeg} year={yr} A={AC} exitM={exit} fromM={from} setExitM={setExit} setFromM={setFrom} onMeasure={(w) => { ms.start(w); window.scrollTo({ top: 0, behavior: 'smooth' }); }} measuring={!!ms.measure} yearHint="年份在第 5 步「安葬或修坟年份」里改。" yin={{ deceased: deadYear ? Number(deadYear) : undefined, descendants: kidYears }} />
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('2. 实景照片（可选）')}</h3>
        <p className="small muted">{t('站在墓前，按下面八个位置各拍一张：实景罗盘会把每张照片的方位记下来，水口、来水的方位也会自动填好。识别后，形峦核对会按照片预先勾选，你再逐项确认。')}</p>
        <YinPhotos facing={deg} photos={photos} setPhotos={setPhotos} onVision={onVision} onDeg={onDeg} />
        {vision && (
          <div className="yin-vision">
            <p className="small">{t('识别结果')}{vision.model ? `（${vision.model}）` : ''}：{aiKeys.length ? t('已按照片预填 {n} 项形峦（标「照片」），请在下方确认。', { n: aiKeys.length }) : t('照片里没有能确定的形峦项，请在下方手动核对。')}</p>
            {vision.sha.length > 0 && (
              <div>
                <p className="small"><b>{t('照片中发现的形煞')}</b>（{t('取消勾选即不计入')}）</p>
                {vision.sha.map((x, i) => (
                  <label key={i} className="check small"><input type="checkbox" checked={!!shaOn[i]} onChange={(e) => setShaOn(shaOn.map((v, j) => (j === i ? e.target.checked : v)))} /> {x.type}{x.detail ? `：${x.detail}` : ''}{x.photo ? `（${t('第 {n} 张', { n: x.photo })}）` : ''}</label>
                ))}
              </div>
            )}
            {vision.notes && <p className="small muted">{vision.notes}</p>}
          </div>
        )}
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('3. 水口与来水')}</h3>
        <div className="grid2">
          <MountainSelect label="水口（去水方）" value={exit} onChange={setExit} hint="水流出明堂、最后看不见的方位。用于定局：出乙辰为水局，辛戌火局，癸丑金局，丁未木局。" />
          <MountainSelect label="来水方" value={from} onChange={setFrom} hint="水从哪个方位流入明堂（溪流、沟渠、路面雨水）。" />
        </div>
      </section>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('4. 形峦核对（五诀）')}</h3>
        {!forms.data ? <Spinner /> : GROUPS.map((g) => (
          <div key={g} className="yin-forms">
            <strong className="yin-group">{t(g)}</strong>
            {forms.data.filter((x) => x.group === g).map((x) => (
              <div key={x.key} className="yin-form-row">
                <span>{t(x.label)}{aiKeys.includes(x.key) && <span className="chip small" title={t('按照片识别预填，请确认')}>{t('照片')}</span>}</span>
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
        <h3 style={{ marginTop: 0 }}>{t('5. 年份与亡者')}</h3>
        <div className="row">
          <label className="field">{t('安葬或修坟年份')}<input type="number" min={1901} max={2099} value={year} onChange={(e) => setYear(e.target.value)} style={{ width: 120 }} /></label>
          <label className="field">{t('亡者出生年（看冲克，可选）')}<input type="number" min={1850} max={2100} value={deadYear} onChange={(e) => setDeadYear(e.target.value)} style={{ width: 160 }} /></label>
          <label className="field">{t('主要后人出生年（可选，可填多个）')}<input value={kids} onChange={(e) => setKids(e.target.value)} placeholder={t('如：1968 1972')} style={{ width: 200 }} /></label>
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
      <PlainSummary kind="yinzhai" result={r} insight={data.insight} title="阴宅风水" anchor={A('free', '阴宅风水')} />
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
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('山水水口 · 当年方位 · 地理五诀')}</h3>
        <FangweiTabs facingDeg={r.facingDeg} year={r.year} A={A} exitM={r.waterExit || ''} fromM={r.waterFrom || ''} yearHint="" yin={{ deceased: r.deceasedBirthYear, descendants: r.descendantYears || [] }} />
      </section>
      <YinPhotoWall photos={r.photos} />
      <InsightView insight={data.insight} mk={(k, label, value, basis) => A(k, label, value, basis)} />
      {r.notes && <p className="small muted">{t('补充说明')}：{x(r.notes)}</p>}
      <Reading kind="yinzhai" refId={id} label="阴宅解读" />
    </Page>
  );
}
