import React, { useEffect, useMemo, useState } from 'react';
import { Ask, El, ErrorText, TxNote, downloadIcs, useTx, NeedProfile, Page, ProfilePicker, Reading, Scores, Spinner, api, go, shareCard, useApp, useLoad, useRoute } from '../lib';
import { InsightView } from '../insight';
import { PlainSummary } from '../plain';
import { BirthCheck, RemedyPanel } from '../precision';

export function BaziPage() {
  const { t, profiles } = useApp();
  const { path } = useRoute();
  const id = path.split('/')[2] || '';
  useEffect(() => { if (!id && profiles.length) go(`/bazi/${(profiles.find((p) => p.relation === '本人') || profiles[0]).id}`); }, [id, profiles]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [pro, setPro] = useState(() => localStorage.getItem('baziMode') !== 'simple');
  useEffect(() => { localStorage.setItem('baziMode', pro ? 'pro' : 'simple'); }, [pro]);
  const { data, error, loading } = useLoad(() => (id ? api.get(`/api/profiles/${id}/bazi?year=${year}`) : Promise.resolve(null)), [id, year]);
  const profile = profiles.find((p) => p.id === id);
  if (!profiles.length) return <Page title="命盘" sub="八字四柱"><NeedProfile /></Page>;
  return (
    <Page title="命盘" sub={profile ? profile.name : '八字四柱'}>
      <div className="row" style={{ marginBottom: '1rem' }}>
        <ProfilePicker value={id} onChange={(v) => go(`/bazi/${v}`)} />
        <div className="field"><span>{t('显示')}</span><div className="seg" role="group">
          <button aria-pressed={pro} onClick={() => setPro(true)}>{t('专业盘')}</button>
          <button aria-pressed={!pro} onClick={() => setPro(false)}>{t('通俗版')}</button>
        </div></div>
      </div>
      {loading && <Spinner />}
      <ErrorText msg={error} />
      {data && <Chart data={data} id={id} pro={pro} year={year} setYear={setYear} />}
    </Page>
  );
}

const ROWS = ['十神', '天干', '地支', '藏干', '纳音', '星运', '自坐', '神煞'];

const TOPICS: [string, string][] = [['career', '事业'], ['wealth', '财运'], ['love', '婚恋感情'], ['health', '健康养生']];
function Topics({ id }: { id: string }) {
  const { t } = useApp();
  const [k, setK] = useState('career');
  return (
    <>
      <h2>{t('专题报告')}</h2>
      <div className="seg" role="group" style={{ marginBottom: '.75rem' }}>{TOPICS.map(([v, l]) => <button key={v} aria-pressed={k === v} onClick={() => setK(v)}>{t(l)}</button>)}</div>
      <Reading kind={k} refId={id} label={`${TOPICS.find((x) => x[0] === k)![1]}专题`} />
      {k === 'wealth' && <p className="small muted">{t('财运专题依传统命理推断财星强弱、求财方式与年份节奏，不构成任何投资建议。')}</p>}
      {k === 'health' && <p className="small muted">{t('健康专题基于传统五行理论，仅供参考，不构成医疗诊断，身体不适请就医。')}</p>}
    </>
  );
}

function Chart({ data, id, pro, year, setYear }: { data: any; id: string; pro: boolean; year: number; setYear: (y: number) => void }) {
  const { t, config, ask } = useApp();
  const x = useTx();
  const { chart: c, analysis: an, liunian: ln, liuyue, curve } = data;
  const A = (itemKey: string, label: string, value?: string, basis?: string, y?: number) => ({ kind: y ? 'liunian' : 'bazi', refId: id, itemKey, label, value, basis, year: y });
  const birthYear = Number(c.solar.text.slice(0, 4));
  const [dySel, setDySel] = useState<number>(() => Math.max(0, c.dayun.findIndex((d: any) => year >= d.startYear && year <= d.endYear)));
  const dy = c.dayun[dySel];
  const dyS = an.dayunScores?.[dySel];
  const pillars = c.pillars;
  const rows = pro ? ROWS : ['十神', '天干', '地支', '纳音'];
  const cell = (p: any, r: string) => {
    switch (r) {
      case '十神': return <span>{p.stemTenGod === '日主' ? <strong className="dm">{t('日主')}</strong> : p.stemTenGod}</span>;
      case '天干': return <span className={`big el-${p.stemElement}`}>{p.stemName}</span>;
      case '地支': return <span className={`big el-${p.branchElement}`}>{p.branchName}</span>;
      case '藏干': return <span>{p.hidden.map((h: any) => <div key={h.name}><span className={`el-${h.element}`}>{h.name}</span> <span className="muted small">{h.tenGod}</span></div>)}</span>;
      case '纳音': return p.nayin;
      case '星运': return p.stage;
      case '自坐': return <>{p.selfStage}{p.kongwang && <div className="small" style={{ color: 'var(--zhusha)' }}>{t('空亡')}</div>}</>;
      case '神煞': return <span>{p.shensha.map((s: string) => <div key={s} className="small">{s}<Ask anchor={A(`shensha:${p.key}:${s}`, s, `${p.label}${p.name}`)} /></div>)}{!p.shensha.length && <span className="muted">—</span>}</span>;
      default: return null;
    }
  };
  const wx = an.elements;
  const maxP = Math.max(...wx.map((e: any) => e.percent), 1);
  const dyYears = useMemo(() => (dy ? curve.filter((y: any) => y.year >= dy.startYear && y.year <= dy.endYear) : []), [dy, curve]);

  return (
    <>
      <PlainSummary kind="bazi" result={data} insight={data.insight} year={year} title="八字命盘" anchor={A('free', '整张命盘')} />
      <section className="panel small">
        <p style={{ margin: 0 }}>
          {t('公历')} {c.solar.text}{c.trueSolar && <> · {t('真太阳时')} {c.trueSolar.text}<span className="muted">（{t('经度差')} {c.trueSolar.longitudeCorrection} {t('分')}，{t('均时差')} {c.trueSolar.equationOfTime} {t('分')}）</span></>}
        </p>
        <p style={{ margin: 0 }}>{t('农历')} {c.lunar.text} · {t('生肖')}{c.zodiac} · {c.gender === 'male' ? t('乾造') : t('坤造')}{!c.hourKnown && ` · ${t('时辰不详，按三柱排盘')}`}{c.shichenLabel && ` · ${t('按时段排盘')}：${c.shichenLabel}`}</p>
        <p style={{ margin: 0 }} className="muted">{t('出生于')} {c.jieqi.prev.name}（{c.jieqi.prev.time}）{t('之后')}，{c.jieqi.next.name}（{c.jieqi.next.time}）{t('之前')}</p>
      </section>

      <div className="scroll-x">
        <div className="chart" role="table" aria-label={t('八字命盘')}>
          <div className="rh" role="columnheader" />
          {pillars.map((p: any) => <div key={p.key} role="columnheader"><strong>{t(p.label)}</strong><Ask anchor={A(`pillar:${p.key}`, p.label, `${p.name}，${p.stemTenGod}，${p.nayin}`, `藏干${p.hidden.map((h: any) => h.name + h.tenGod).join('、')}；星运${p.stage}；神煞${p.shensha.join('、') || '无'}`)} /></div>)}
          {!c.hourKnown && null}
          {rows.map((r, ri) => (
            <React.Fragment key={r}>
              <div className={`rh ${ri === rows.length - 1 ? 'last' : ''}`} role="rowheader">{t(r)}</div>
              {pillars.map((p: any) => <div key={p.key} className={`${ri === rows.length - 1 ? 'last' : ''} ${r === '天干' || r === '地支' ? 'bigcell' : ''}`} role="cell">{cell(p, r)}</div>)}
            </React.Fragment>
          ))}
        </div>
      </div>

      {pro && (
        <p className="small" style={{ marginTop: '.75rem' }}>
          {t('胎元')} {c.taiyuan.name}<span className="muted">（{c.taiyuan.nayin}）</span><Ask anchor={A('taiyuan', '胎元', c.taiyuan.name)} /> ·
          {' '}{t('命宫')} {c.minggong.name}<span className="muted">（{c.minggong.nayin}）</span><Ask anchor={A('minggong', '命宫', c.minggong.name)} /> ·
          {' '}{t('身宫')} {c.shengong.name}<Ask anchor={A('shengong', '身宫', c.shengong.name)} /> ·
          {' '}{t('空亡')} {c.kongwang.day.join('')}<Ask anchor={A('kongwang', '空亡', `日空${c.kongwang.day.join('')}，年空${c.kongwang.year.join('')}`)} />
        </p>
      )}

      <div className="row no-print" style={{ margin: '.75rem 0' }}>
        <button className="primary" onClick={() => ask({ kind: 'bazi', refId: id, itemKey: 'free', label: '整张命盘', value: `${c.pillars.map((p: any) => p.name).join(' ')}，日主${c.dayMaster.name}${c.dayMaster.element}，${an.strength.level}，${an.geju.name}`, basis: an.yongshen.summary, year })}>{t('就这张命盘自由提问')}</button>
        <button onClick={() => window.print()}>{t('打印 / 存为 PDF')}</button>
      </div>
      <TxNote />
      <h2>{t('命局分析')}</h2>
      <div className="grid2">
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>{t('五行力量')}<Ask anchor={A('elements', '五行力量分布', wx.map((e: any) => `${e.element}${e.percent}%`).join('，'), an.missing.length ? `缺${an.missing.join('')}` : '')} /></h3>
          {wx.map((e: any) => (
            <div className="score-row" key={e.element}><El e={e.element} /><div className="bar"><span style={{ width: `${(e.percent / maxP) * 100}%`, background: `var(--${{ 木: 'mu', 火: 'huo', 土: 'tu', 金: 'jin', 水: 'shui' }[e.element as '木']})` }} /></div><span>{e.percent}%</span></div>
          ))}
          <p className="small muted">{pro && wx.map((e: any) => `${e.element}=${e.tenGodGroup}`).join(' · ')}{an.missing.length ? ` · ${t('缺')}${an.missing.join('')}` : ''}</p>
          <h3>{t('日主旺衰')}：{an.strength.level}<Ask anchor={A('strength', `日主旺衰：${an.strength.level}`, an.strength.level, an.strength.basis.join('；'))} /></h3>
          {pro && <ul className="small">{an.strength.basis.map((b: string) => <li key={b}>{x(b)}</li>)}</ul>}
          <h3>{t('格局')}：{an.geju.name}<Ask anchor={A('geju', an.geju.name, an.geju.name, an.geju.basis)} /></h3>
          {pro && <p className="small muted">{x(an.geju.basis)}</p>}
        </section>
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>{t('喜用神')}<Ask anchor={A('yongshen', '喜用神', an.yongshen.summary, an.yongshen.methods.map((m: any) => `${m.method}：${m.basis}`).join('；'))} /></h3>
          <p>
            {t('用神')} {an.yongshen.yong.map((e: string) => <span key={e} className="chip good"><El e={e} /></span>)}
            {t('喜神')} {an.yongshen.xi.map((e: string) => <span key={e} className="chip"><El e={e} /></span>)}
            {t('忌神')} {an.yongshen.ji.map((e: string) => <span key={e} className="chip bad">{e}</span>)}
          </p>
          <p className="small muted">{x(an.yongshen.summary)}</p>
          {an.yongshen.methods.map((m: any) => (
            <div key={m.method} className="small" style={{ borderTop: '1px solid var(--line)', padding: '.5rem 0' }}>
              <strong>{t(m.method)}</strong>{m.method === an.yongshen.chosen && <span className="chip good" style={{ marginLeft: '.5rem' }}>{t('采用')}</span>}
              <Ask anchor={A(`yongshen:${m.method}`, `${m.method}法取用神`, m.applicable ? `用${m.yong.join('')}，喜${m.xi.join('')}，忌${m.ji.join('')}` : '不适用', m.basis)} />
              <div className="muted">{x(m.basis)}</div>
            </div>
          ))}
        </section>
      </div>

      <h2>{t('性格')}<Ask anchor={A('personality', '性格', an.personality.text, (an.personality.items || []).map((i: any) => `${i.title}：${i.text}`).join(''))} /></h2>
      <section className="panel persona">
        <p className="persona-kw">{an.personality.keywords.map((k: string) => <span key={k} className="chip">{x(k)}</span>)}</p>
        {an.personality.strengths && (
          <div className="persona-sum">
            <div><strong>{t('长处')}</strong>{an.personality.strengths.map((k: string) => <span key={k} className="chip good">{x(k)}</span>)}</div>
            <div><strong>{t('需留意')}</strong>{an.personality.cautions.map((k: string) => <span key={k} className="chip bad">{x(k)}</span>)}</div>
          </div>
        )}
        {(an.personality.items || []).map((it: any) => (
          <div key={it.key} className="persona-item">
            <h4>{t(it.title)}<Ask anchor={A(`personality:${it.key}`, `性格·${it.title}`, it.text, it.basis)} /></h4>
            <p>{x(it.text)}</p>
            {pro && <p className="small muted">{t('依据')}：{x(it.basis)}</p>}
          </div>
        ))}
        {!an.personality.items && <p>{x(an.personality.text)}</p>}
        <p className="small muted">{t('性格分析基于命局五行十神的倾向，人的性格还受成长环境与个人修养影响，仅供自我了解参考。')}</p>
      </section>
      {an.liuqin && (
        <>
          <h2>{t('六亲')}<Ask anchor={A('liuqin', '六亲关系', an.liuqin.map((x: any) => `${x.title}：${x.star}`).join('；'))} /></h2>
          <div className="grid2 liuqin">
            {an.liuqin.map((q: any) => (
              <section key={q.key} className="panel">
                <h3 style={{ marginTop: 0 }}>{t(q.title)} <span className={`chip ${q.favorable === '喜' ? 'good' : q.favorable === '忌' ? 'bad' : ''}`}>{t(q.favorable === '平' ? '平' : q.favorable === '喜' ? '为喜用' : '为忌神')}</span><Ask anchor={A(`liuqin:${q.key}`, `六亲·${q.title}`, q.text, `${q.star}；${q.palace}；${q.basis}`)} /></h3>
                <p className="small muted">{x(q.star)} · {x(q.palace)}</p>
                <p>{x(q.text)}</p>
                {pro && <p className="small muted">{t('依据')}：{x(q.basis)}</p>}
              </section>
            ))}
          </div>
        </>
      )}
      {an.health && (
        <>
          <h2>{t('五行与健康')}<Ask anchor={A('health', '五行与健康', an.health.summary, an.health.all.map((h: any) => `${h.element}${h.level}`).join('，'))} /></h2>
          <section className="panel">
            <p>{x(an.health.summary + an.health.seasons)}</p>
            <div className="health-grid">
              {an.health.all.map((h: any) => (
                <div key={h.element} className={`health-cell ${h.level !== '平衡' ? 'focus' : ''}`}>
                  <strong><El e={h.element} /> {x(h.organs.split('、').slice(0, 2).join('、'))}</strong>
                  <span className={`chip ${h.level === '平衡' ? '' : 'bad'}`}>{t(h.level)}</span>
                  {h.level !== '平衡' && <><p className="small">{x(h.text)}</p><p className="small muted">{t('养护')}：{x(h.care)}</p></>}
                </div>
              ))}
            </div>
            <p className="small muted">{t(an.health.disclaimer)}</p>
          </section>
        </>
      )}
      {pro && an.relations.length > 0 && (
        <p className="small">{t('干支关系')}：{an.relations.map((r: any, i: number) => <span key={i} className="chip">{r.a}–{r.b} {r.type}</span>)}</p>
      )}

      <h2>{t('大运')}</h2>
      <p className="small muted">{c.qiyun.text}{t('，交运日约')} {c.qiyun.startDate}</p>
      <div className="dayun" role="group" aria-label={t('大运')}>
        {c.dayun.map((d: any, i: number) => (
          <button key={d.name + i} aria-pressed={i === dySel} onClick={() => setDySel(i)}>
            <span className="small muted">{d.startAge}{t('岁')}</span>
            <span className="gz">{d.name}</span>
            <span className="small muted">{d.startYear}</span>
            {an.dayunScores?.[i] && <span className={`dy-phase ${an.dayunScores[i].phase === '顺遂期' ? 'good' : an.dayunScores[i].phase === '谨慎期' ? 'bad' : ''}`}>{t(an.dayunScores[i].phase)} {an.dayunScores[i].overall}</span>}
          </button>
        ))}
      </div>
      {dy && (
        <section className="panel" style={{ marginTop: '.75rem' }}>
          <h3 style={{ marginTop: 0 }}>{dy.name}{t('运')}（{dy.startYear}–{dy.endYear}）<Ask anchor={A(`dayun:${dy.name}`, `${dy.name}大运`, `${dy.startAge}–${dy.endAge}岁，天干${dy.stemTenGod}，地支${dy.branchTenGod}，${dy.nayin}`)} /></h3>
          <p className="small muted">{t('天干')}{dy.stemTenGod} · {t('地支')}{dy.branchTenGod} · {dy.nayin}</p>
          {dyS && (
            <>
              <p><span className={`chip ${dyS.phase === '顺遂期' ? 'good' : dyS.phase === '谨慎期' ? 'bad' : ''}`}>{t(dyS.phase)}</span> {t('天干')} {dyS.stemFavor} · {t('地支')} {dyS.branchFavor}</p>
              <Scores s={dyS} />
              <ul className="small">{dyS.notes.map((n: string) => <li key={n}>{x(n)}</li>)}</ul>
            </>
          )}
          <div className="scroll-x">
            <table className="plain">
              <thead><tr><th>{t('年份')}</th><th>{t('干支')}</th><th>{t('年龄')}</th><th>{t('综合')}</th><th className="hide-mobile">{t('事业')}</th><th className="hide-mobile">{t('财运')}</th><th className="hide-mobile">{t('感情')}</th><th className="hide-mobile">{t('健康')}</th><th /></tr></thead>
              <tbody>{dyYears.map((y: any) => (
                <tr key={y.year}><td>{y.year}</td><td>{y.ganzhi}</td><td>{y.age}</td><td>{y.overall}</td><td className="hide-mobile">{y.career}</td><td className="hide-mobile">{y.wealth}</td><td className="hide-mobile">{y.love}</td><td className="hide-mobile">{y.health}</td>
                  <td><button className="quiet" onClick={() => setYear(y.year)}>{t('看流年')}</button></td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      <h2>{t('流年')}</h2>
      <div className="row" style={{ alignItems: 'center', marginBottom: '.75rem' }}>
        <button onClick={() => setYear(year - 1)} aria-label={t('上一年')}>‹</button>
        <label className="field" style={{ minWidth: 0 }}><span className="sr-only" style={{ position: 'absolute', left: -9999 }}>{t('年份')}</span>
          <input type="number" value={year} min={birthYear} max={2099} onChange={(e) => setYear(Number(e.target.value) || year)} style={{ width: 100 }} />
        </label>
        <button onClick={() => setYear(year + 1)} aria-label={t('下一年')}>›</button>
      </div>
      <div className="grid2">
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>{ln.year}{t('年')} {ln.ganzhi}（{ln.age}{t('岁')}，{t('大运')}{ln.dayun || '—'}）<Ask anchor={A(`liunian:${ln.year}`, `${ln.year}年运势`, `${ln.ganzhi}，综合${ln.overall}`, ln.notes.join('；'), ln.year)} /></h3>
          <Scores s={ln} />
          {ln.tags.length > 0 && <p>{ln.tags.map((x: string) => <span key={x} className="chip">{x}</span>)}</p>}
          <ul className="small">{ln.notes.map((n: string) => <li key={n}>{x(n)}</li>)}</ul>
        </section>
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>{t('流月')} <button className="quiet no-print" onClick={() => downloadIcs(liuyue.map((m: any) => ({ date: m.startDate, title: `${ln.year}${t('年')}${m.label}（${m.ganzhi}）${t('综合')}${m.overall}${m.overall < 58 || m.tags.length ? ' · ' + t('留意') : ''}`, description: [...m.tags, ...m.notes].join('；'), remindDaysBefore: 2 })), `liuyue-${ln.year}.ics`, t('流月'))}>{t('导出到日历')}</button></h3>
          <table className="plain small">
            <thead><tr><th>{t('月份')}</th><th>{t('起')}</th><th>{t('综合')}</th><th>{t('提示')}</th><th /></tr></thead>
            <tbody>{liuyue.map((m: any) => (
              <tr key={m.month}><td>{m.ganzhi}</td><td>{m.startDate.slice(5)}</td><td>{m.overall}</td><td>{m.tags.join(' ')}</td>
                <td><Ask anchor={A(`liuyue:${ln.year}:${m.month}`, `${ln.year}年${m.label}（${m.ganzhi}）`, `综合${m.overall}，事业${m.career}，财运${m.wealth}，感情${m.love}，健康${m.health}`, m.notes.join('；'), ln.year)} /></td></tr>
            ))}</tbody>
          </table>
        </section>
      </div>

      <InsightView insight={data.insight} mk={(k, label, value, basis) => A(k, label, value, basis, year)} title={`${year}年吉凶一览`} />
      <RemedyPanel r={data.remedy} pid={id} />
      <BirthCheck pid={id} />

      <h2>{t('人生运势曲线')}</h2>
      <Curve curve={curve} year={year} onPick={setYear} />

      <Reading kind="bazi" refId={id} label="综合命书" />
      <Reading kind="liunian" refId={id} extra={{ year }} label={`${year}年运势详批`} />
      <Topics id={id} />
      <div className="row" style={{ marginTop: '.5rem' }}>
        <a className="btn" href={`#/ziwei/${id}`}>{t('看紫微斗数命盘')}</a>
        <button onClick={() => shareCard({
          brand: config?.branding?.appName || '观易', title: `${c.dayMaster.name}${c.dayMaster.element}日主 · ${an.strength.level}`, subtitle: `${an.geju.name} · ${t('生肖')}${c.zodiac}`,
          lines: [`${t('喜用神')}：${an.yongshen.yong.join('、')}${an.yongshen.xi.length ? ' / ' + an.yongshen.xi.join('、') : ''}`, an.personality.keywords.join(' · '), an.personality.text, `${ln.year}${t('年')} ${ln.ganzhi}：${t('综合')} ${ln.overall}`],
        })}>{t('生成分享图')}</button>
      </div>
      <p className="small muted">{t('分享图不含出生日期和时间。')}</p>
    </>
  );
}

function Curve({ curve, year, onPick }: { curve: any[]; year: number; onPick: (y: number) => void }) {
  const { t } = useApp();
  const W = 720, H = 180, P = 28;
  const x = (i: number) => P + (i / (curve.length - 1)) * (W - 2 * P);
  const y = (v: number) => H - P - ((v - 20) / 80) * (H - 2 * P);
  const pts = curve.map((c, i) => `${x(i)},${y(c.overall)}`).join(' ');
  const cur = curve.findIndex((c) => c.year === year);
  return (
    <figure className="panel" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="curve" role="img" aria-label={t('每年综合运势评分曲线')}>
        {[40, 60, 80].map((v) => <g key={v}><line x1={P} x2={W - P} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={4} y={y(v) + 4} fontSize="10" fill="var(--dai-soft)">{v}</text></g>)}
        <polyline points={pts} fill="none" stroke="var(--shiqing)" strokeWidth="1.5" />
        {cur >= 0 && <><line x1={x(cur)} x2={x(cur)} y1={P / 2} y2={H - P} stroke="var(--zhusha)" strokeDasharray="3 3" /><circle cx={x(cur)} cy={y(curve[cur].overall)} r="4" fill="var(--zhusha)" /></>}
        {curve.filter((_, i) => i % 10 === 0).map((c) => <text key={c.year} x={x(curve.indexOf(c))} y={H - 8} fontSize="10" textAnchor="middle" fill="var(--dai-soft)">{c.age}{t('岁')}</text>)}
        {curve.map((c, i) => <rect key={c.year} x={x(i) - 3} y={0} width={6} height={H} fill="transparent" onClick={() => onPick(c.year)}><title>{`${c.year} ${c.ganzhi}：${c.overall}`}</title></rect>)}
      </svg>
      <figcaption className="small muted">{t('点击曲线可切换流年。评分为命理规则计算的相对倾向，不代表确定的结果。')}</figcaption>
    </figure>
  );
}
