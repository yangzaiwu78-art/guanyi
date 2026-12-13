// 风水罗盘：转动罗盘即时看坐向、二十四山、八卦、八宅、玄空飞星（全部在本机计算）
import React, { useMemo, useState } from 'react';
import {
  DILI_WUJUE, MOUNTAINS, MOUNTAIN_ELEMENT, SIDA_SHUIKOU, STAR_NAMES, TRIGRAMS, WUJUE_DIAGRAM, annualFangwei, bazhai, flyingStars, guaYearOf, jdnFromLunar, lifeGua, luopanReading,
  mountainOf, periodOf, shanshui, yinzhai, ymdFromJdn,
} from '@yijing/engine';
import { Luopan } from '../luopan';
import { Ask, El, Page, ProfilePicker, TxNote, go, useApp, useTx } from '../lib';

// 九宫显示顺序（上南下北）
const GRID = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'];
const PALACE_OF_TRIGRAM: Record<string, string> = { 乾: '乾', 兑: '兑', 离: '离', 震: '震', 巽: '巽', 坎: '坎', 艮: '艮', 坤: '坤' };
const PALACE_MOUNTAINS: Record<string, string[]> = { 坎: ['壬', '子', '癸'], 艮: ['丑', '艮', '寅'], 震: ['甲', '卯', '乙'], 巽: ['辰', '巽', '巳'], 离: ['丙', '午', '丁'], 坤: ['未', '坤', '申'], 兑: ['庚', '酉', '辛'], 乾: ['戌', '乾', '亥'] };
type Tab = 'bazhai' | 'xuankong' | 'liunian' | 'shanshui' | 'wujue' | 'shan' | 'gua';
const toneCls = (tone?: string) => (tone === '吉' ? 'good' : tone === '凶' ? 'bad' : '');

/** 地理五诀示意图：上为向，下为坐；标签附上当前坐向对应的山 */
function WujueDiagram({ sel, onSel, names }: { sel: string; onSel: (k: string) => void; names: Record<string, string> }) {
  const { t } = useApp();
  const x = useTx();
  return (
    <svg viewBox="0 0 360 300" className="wujue-svg" role="img" aria-label={t('地理五诀示意图')}>
      <defs><marker id="wj-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--zhusha)" /></marker></defs>
      {WUJUE_DIAGRAM.map((s, i) => {
        const on = !sel || sel === s.group;
        const st: React.SVGProps<SVGPathElement> = s.kind === 'hill' ? { fill: 'color-mix(in srgb, var(--mu) 22%, transparent)', stroke: 'var(--mu)', strokeWidth: 1.2 }
          : s.kind === 'water' ? { fill: 'none', stroke: 'var(--shui)', strokeWidth: 7, strokeLinecap: 'round', opacity: 0.55 }
          : s.kind === 'tang' ? { fill: 'color-mix(in srgb, var(--shui) 12%, transparent)', stroke: 'var(--shui)', strokeDasharray: '3 3' }
          : s.kind === 'xue' ? { fill: 'var(--zhusha)' }
          : s.group === '向' ? { fill: 'none', stroke: 'var(--zhusha)', strokeWidth: 1.5, strokeDasharray: '5 4', markerEnd: 'url(#wj-arrow)' }
          : { fill: 'none', stroke: 'var(--tu)', strokeWidth: 3, strokeLinecap: 'round' };
        return (
          <g key={i} onClick={() => onSel(s.group)} style={{ cursor: 'pointer', opacity: on ? 1 : 0.35 }}>
            <path d={s.d} {...st} />
            {s.label && <text x={s.label.x} y={s.label.y} textAnchor="middle" fontSize={13} fontFamily="var(--serif)" fill="var(--dai)" fontWeight={sel === s.group ? 700 : 400}>{t(s.label.text)}{names[s.label.text] ? ` ${x(names[s.label.text])}` : ''}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function CompassPage() {
  const { t, profiles } = useApp();
  const x = useTx();
  const now = new Date().getFullYear();
  const [deg, setDeg] = useState(180);
  const [tab, setTab] = useState<Tab>('bazhai');
  const [pid, setPid] = useState('');
  const [built, setBuilt] = useState<number | ''>('');
  const [year, setYear] = useState(now);
  const [cell, setCell] = useState<string>('');
  const [tiMode, setTiMode] = useState<'auto' | 'xia' | 'ti'>('auto');

  const sittingDeg = (deg + 180) % 360;
  const reading = luopanReading(deg);
  const person = useMemo(() => {
    const p = profiles.find((x) => x.id === pid) as any;
    if (!p?.birth) return undefined;
    const b = p.birth;
    const solar = b.calendar === 'lunar' ? ymdFromJdn(jdnFromLunar(b.year, b.month, b.day, !!b.leap)) : { year: b.year, month: b.month, day: b.day };
    return { name: p.name, ...lifeGua(guaYearOf(solar.year, solar.month, solar.day), p.gender) };
  }, [pid, profiles]);
  const bz = bazhai(sittingDeg, person ? { gua: person.gua } : undefined);
  const period = periodOf(built || now);
  const jian = Math.abs(reading.facing.offset) > 4.5;
  const useTi = tiMode === 'ti' || (tiMode === 'auto' && jian);
  const fs = flyingStars(sittingDeg, period, year, useTi);
  const A = (itemKey: string, label: string, value?: string, basis?: string) => ({ kind: 'compass', refId: `deg:${deg}`, itemKey, label, value, basis });
  // 山水方位：可用罗盘测水口、来水（先记住坐向，转到水口方向后点「记下」，坐向自动还原）
  const [exitM, setExitM] = useState('');
  const [fromM, setFromM] = useState('');
  const [measure, setMeasure] = useState<{ what: 'exit' | 'from'; saved: number } | null>(null);
  const [wj, setWj] = useState<string>('龙');
  const facingDeg = measure ? measure.saved : deg;
  const ss = shanshui(facingDeg);
  const an = annualFangwei(year, facingDeg);
  const mDeg = (m: string) => MOUNTAINS.indexOf(m) * 15;
  const yz = exitM ? yinzhai({ facingDeg, waterExitDeg: mDeg(exitM), waterFromDeg: fromM ? mDeg(fromM) : undefined, year }) : undefined;
  const startMeasure = (what: 'exit' | 'from') => setMeasure({ what, saved: deg });
  const recordMeasure = () => {
    if (!measure) return;
    const m = mountainOf(deg).name;
    if (measure.what === 'exit') setExitM(m); else setFromM(m);
    setDeg(measure.saved); setMeasure(null);
  };
  const names: Record<string, string> = { 向: ss.facing.name, 靠山: ss.sitting.name, 青龙: ss.positions[2].name, 白虎: ss.positions[3].name, ...(exitM ? { 水口: exitM } : {}), ...(fromM ? { 来水: fromM } : {}) };
  const luckCls = (l?: string) => (l === '大吉' || l === '吉' ? 'good' : l === '凶' || l === '大凶' ? 'bad' : '');

  return (
    <Page title="罗盘" sub="风水罗盘 · 二十四山 · 八卦 · 八宅 · 玄空飞星">
      <div className="row" style={{ alignItems: 'flex-end', marginBottom: '.75rem' }}>
        <ProfilePicker value={pid} onChange={setPid} label="宅主（可选，用于命卦配宅）" />
        <label className="field">{t('建成或入住年份')}<input type="number" min={1864} max={2100} placeholder={String(now)} value={built} onChange={(e) => setBuilt(e.target.value ? Number(e.target.value) : '')} style={{ width: 120 }} /></label>
        <label className="field">{t('流年')}<input type="number" min={1901} max={2099} value={year} onChange={(e) => setYear(Number(e.target.value) || now)} style={{ width: 100 }} /></label>
      </div>
      <div className="compass-layout">
        <div><Luopan deg={deg} onChange={setDeg} /></div>
        <div>
          <section className="panel compass-sum">
            <p className="cs-title">{x(reading.text)}</p>
            <p className="small">
              {t('坐')} {x(bz.sitting.name)}（{x(bz.sitting.palace)}{t('宫')} · {t(bz.sitting.yuan)}{t('龙')} · {bz.sitting.yang ? t('阳') : t('阴')}）　{t('向')} {x(bz.facing.name)}（{x(bz.facing.palace)}{t('宫')}）
            </p>
            <p>
              <span className="chip">{x(bz.houseGua)} · {t(bz.houseGroup)}</span>
              <span className="chip">{x(fs.periodName)} · {t(fs.pattern)}</span>
              {fs.patterns?.map((p: any) => <span key={p.name} className={`chip ${p.tone}`} title={p.text}>{t(p.name)}</span>)}
              {fs.annualCenter && <span className="chip">{year}{t('年')} {x(fs.annualCenter)}{t('入中')}</span>}
              {person && <span className={`chip ${bz.match === '宅命相配' ? 'good' : 'bad'}`}>{person.name}：{x(person.gua)}{t('命')}（{t(person.group)}）· {t(bz.match || '')}</span>}
            </p>
            {reading.warning && <p className="lp-warn small">{t(reading.warning)}</p>}
            {measure && (
              <div className="notice small">
                <strong>{measure.what === 'exit' ? t('测水口') : t('测来水')}</strong>：{t('转动罗盘（或拿手机转身），让红线对准水流')}{measure.what === 'exit' ? t('流出、最后看不见的方向') : t('流进来的方向')}{t('，再点「记下」。坐向已记住，记下后自动还原。')}
                <div className="row" style={{ marginTop: '.4rem' }}>
                  <button type="button" className="primary" onClick={recordMeasure}>{t('记下')} {x(mountainOf(deg).name)}（{deg.toFixed(1)}°）</button>
                  <button type="button" className="quiet" onClick={() => { setDeg(measure.saved); setMeasure(null); }}>{t('取消')}</button>
                </div>
              </div>
            )}
            <table className="plain small cs-shanshui">
              <tbody>
                {ss.positions.map((p) => <tr key={p.key}><th>{t(p.label)}</th><td><b style={{ fontFamily: 'var(--serif)' }}>{x(p.name)}</b> <span className="muted">{t(p.direction)}</span></td></tr>)}
                <tr><th>{t('水口')}</th><td>{exitM ? <><b style={{ fontFamily: 'var(--serif)' }}>{x(exitM)}</b>{yz?.ju && <span className="muted"> · {t(yz.ju)}{t('局')}</span>}</> : <span className="muted">{t('宜出')} {ss.suggested.map((s) => x(s)).join('、') || t('（四大水口皆不合此向）')}</span>}</td></tr>
                <tr><th>{year}{t('年')}</th><td>{an.hits.map((h) => <div key={h.text} className={`cs-hit ${toneCls(h.tone)}`}>{h.tone === '凶' ? '✕' : h.tone === '吉' ? '✓' : '·'} {x(h.text)}</div>)}</td></tr>
              </tbody>
            </table>
            <div className="row no-print">
              <button className="primary" onClick={() => go(`/fengshui?deg=${deg}`)}>{t('用此坐向做完整风水分析')}</button>
              <span className="small muted">{t('可标注房间、上传户型图与实景照片，生成吉凶一览与布局方案。')}</span>
            </div>
          </section>
          <div className="seg" role="tablist" style={{ margin: '.75rem 0' }}>
            {([['bazhai', '八宅'], ['xuankong', '玄空飞星'], ['liunian', '当年方位'], ['shanshui', '山水水口'], ['wujue', '地理五诀'], ['shan', '二十四山'], ['gua', '八卦']] as [Tab, string][]).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t(l)}</button>
            ))}
          </div>

          {tab === 'bazhai' && (
            <section className="panel">
              <p className="small muted" style={{ marginTop: 0 }}>{t('以坐山定宅卦，排游年八星。上方为南。')}{person ? t('格内第二行为宅主命卦的游年星。') : ''}</p>
              <div className="luoshu cmp-grid">
                {GRID.map((p) => {
                  if (p === '中') return <div key={p} className="center"><strong>{x(bz.houseGua)}</strong><div className="small muted">{t(bz.houseGroup)}</div>{person && <div className="small">{x(person.gua)}{t('命')}</div>}</div>;
                  const d = bz.directions.find((x: any) => x.palace === p)!;
                  return (
                    <div key={p} className={`${luckCls(d.luck)} ${cell === p ? 'sel' : ''}`} onClick={() => setCell(p)}>
                      <div className="bz-star">{t(d.star)}</div>
                      <div className="small">{t(d.luck)}</div>
                      {d.personalStar && <div className="small muted">{t('命')}·{t(d.personalStar)}</div>}
                      <span className="pname">{t(d.direction)} {x(p)}</span>
                    </div>
                  );
                })}
              </div>
              <table className="plain small" style={{ marginTop: '.75rem' }}>
                <tbody>{bz.directions.map((d: any) => (
                  <tr key={d.palace} className={cell === d.palace ? 'sel' : ''}>
                    <td>{t(d.direction)}</td><td className={luckCls(d.luck)}>{t(d.star)}（{t(d.luck)}）</td>{person && <td>{t(d.personalStar)}</td>}<td className="muted">{x(d.desc)}</td>
                    <td><Ask anchor={A(`bazhai:${d.palace}`, `${d.direction}${d.star}`, `${d.star}，${d.luck}`, d.desc)} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </section>
          )}

          {tab === 'xuankong' && (
            <section className="panel">
              <div className="row" style={{ alignItems: 'center', marginBottom: '.5rem' }}>
                <div className="seg">
                  {([['auto', '自动'], ['xia', '下卦'], ['ti', '替卦']] as const).map(([k, l]) => <button key={k} aria-pressed={tiMode === k} onClick={() => setTiMode(k)}>{t(l)}</button>)}
                </div>
                <span className="small">{useTi ? <span className="chip bad">{t('替卦盘')}</span> : <span className="chip">{t('下卦盘')}</span>}{jian ? t('当前兼向（偏离中线超过 4.5°），宜用替卦') : t('当前未兼向，一般用下卦')}</span>
              </div>
              <p className="small muted" style={{ marginTop: 0 }}>{t('每格左上为山星、右上为向星（红），中间为运星，下方为流年星；颜色表示布局吉凶。点格子看建议。')}{useTi && ` ${t('替卦起星')}：${t('山')} ${fs.starts.shanOriginal}→${fs.starts.shan}，${t('向')} ${fs.starts.xiangOriginal}→${fs.starts.xiang}`}</p>
              <div className="luoshu cmp-grid">
                {GRID.map((p) => {
                  const c = fs.chart.find((x: any) => x.palace === p)!;
                  return (
                    <div key={p} className={`${c.advice.level === '吉' ? 'good' : c.advice.level === '注意' ? 'bad' : ''} ${cell === p ? 'sel' : ''}`} onClick={() => setCell(p)}>
                      <div className="stars"><span title={t('山星')}>{c.shan}</span><span title={t('向星')} style={{ color: 'var(--zhusha)' }}>{c.xiang}</span></div>
                      <div className="yun">{c.yun}</div>
                      {c.annual && <div className="small muted" style={{ textAlign: 'center' }}>{c.annual}</div>}
                      <span className="pname">{t(c.direction)}</span>
                    </div>
                  );
                })}
              </div>
              {(() => {
                const c = fs.chart.find((x: any) => x.palace === (cell || fs.facing.palace))!;
                return (
                  <div style={{ marginTop: '.75rem' }}>
                    <h3 style={{ margin: 0 }}>{t(c.direction)}（{x(c.palace)}{t('宫')}）<span className={`chip ${c.advice.level === '吉' ? 'good' : c.advice.level === '注意' ? 'bad' : ''}`}>{t(c.advice.level)}</span>
                      <Ask anchor={A(`palace:${c.palace}`, `${c.direction}（${c.palace}宫）`, `运星${c.yun}，山星${c.shan}（${c.advice.shanStatus}），向星${c.xiang}（${c.advice.xiangStatus}）${c.annual ? `，流年${STAR_NAMES[c.annual]}` : ''}`, c.advice.tips.join(''))} /></h3>
                    <p className="small muted">{t('山星')} {x(STAR_NAMES[c.shan])}（{t(c.advice.shanStatus)}）· {t('向星')} {x(STAR_NAMES[c.xiang])}（{t(c.advice.xiangStatus)}）</p>
                    <ul className="small">{c.advice.tips.map((y: string) => <li key={y}>{x(y)}</li>)}</ul>
                  </div>
                );
              })()}
              {fs.annualAlerts.length > 0 && <div className="notice small"><strong>{year}{t('年需留意')}</strong><ul style={{ margin: '.3rem 0 0' }}>{fs.annualAlerts.map((y: string) => <li key={y}>{x(y)}</li>)}</ul></div>}
              <TxNote /><p className="small muted">{x(fs.note)}</p>
            </section>
          )}

          {tab === 'liunian' && (
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{year}{t('年')}（{x(an.ganzhi)}{t('年')}）· {x(an.centerName)}{t('入中')}
                <Ask anchor={A('liunian', `${year}年吉凶方位`, `太岁${an.taisui}，岁破${an.suipo}，三煞在${an.sansha.dir}（${an.sansha.mountains.join('')}），${an.centerName}入中`, an.note)} /></h3>
              <p className="small muted" style={{ marginTop: 0 }}>{t('上方为南。格内为当年飞到该方的紫白星；标签为太岁、岁破、三煞等。可在页面顶部改「流年」看别的年份。')}</p>
              <div className="luoshu cmp-grid">
                {an.palaces.map((p) => (
                  <div key={p.palace} className={`${toneCls(p.tone)} ${cell === p.palace ? 'sel' : ''}`} onClick={() => setCell(p.palace)}>
                    <div className="bz-star">{p.star}</div>
                    <div className="small">{x(p.starName)}</div>
                    {p.tags.length > 0 && <div className="small lp-warn">{p.tags.map((g) => t(g)).join(' ')}</div>}
                    <span className="pname">{t(p.direction)}</span>
                  </div>
                ))}
              </div>
              {(() => {
                const p = an.palaces.find((q) => q.palace === cell) || an.palaces.find((q) => q.palace === ss.facing.palace)!;
                return (
                  <p className="small" style={{ marginTop: '.6rem' }}>
                    <b>{t(p.direction)}（{x(p.palace)}{t('宫')}{p.mountains.length ? ` ${x(p.mountains.join(''))}` : ''}）</b> {x(p.starName)}：{x(p.text)}{p.tags.length ? `；${t('又逢')}${p.tags.map((g) => t(g)).join('、')}` : ''}
                    <Ask anchor={A(`liunian:${p.palace}`, `${year}年${p.direction}`, `${p.starName}${p.tags.length ? `，${p.tags.join('、')}` : ''}`, p.text)} />
                  </p>
                );
              })()}
              <table className="plain small" style={{ marginTop: '.5rem' }}>
                <tbody>
                  {an.sha.map((s) => (
                    <tr key={s.name}><th className={toneCls(s.tone)}>{t(s.name)}</th><td style={{ fontFamily: 'var(--serif)' }}>{x(s.mountains.join(' '))}</td><td>{x(s.text)}<div className="muted">{x(s.rule)}</div></td>
                      <td><Ask anchor={A(`liunian:${s.name}`, `${year}年${s.name}`, s.mountains.join(''), s.text)} /></td></tr>
                  ))}
                  <tr><th className="good">{t('吉方')}</th><td colSpan={3}>{an.good.map((g) => x(g)).join('、')}</td></tr>
                </tbody>
              </table>
              <h4>{t('此坐向当年')}（{t('坐')}{x(ss.sitting.name)}{t('向')}{x(ss.facing.name)}）</h4>
              <ul className="small">{an.hits.map((h) => <li key={h.text} className={toneCls(h.tone)}>{x(h.text)}</li>)}</ul>
              <p className="small muted">{x(an.note)}</p>
            </section>
          )}

          {tab === 'shanshui' && (
            <section className="panel">
              <p className="small muted" style={{ marginTop: 0 }}>{t('不用拍照：按当前坐向直接列出四周各是哪一山，以及三合水法里此向宜出哪个水口。有实地水口、来水时，用下面的「用罗盘测」记下来，会按十二长生判断。')}</p>
              <table className="plain small">
                <tbody>{ss.positions.map((p) => (
                  <tr key={p.key}><th>{t(p.label)}</th><td style={{ fontFamily: 'var(--serif)', fontSize: '1.1em' }}>{x(p.name)}</td><td>{t(p.direction)} · {p.deg}°</td><td className="muted">{x(p.note)}</td>
                    <td><Ask anchor={A(`shanshui:${p.key}`, p.label, `${p.name}山，${p.direction}`, p.note)} /></td></tr>
                ))}</tbody>
              </table>
              <h4>{t('四大水口')}（{t('向属')}{x(ss.shuangshan)}{t(ss.facingElement)}）</h4>
              <table className="plain small">
                <thead><tr><th>{t('局')}</th><th>{t('水口')}</th><th>{t('此向在')}</th><th>{t('宜来水')}</th><th /></tr></thead>
                <tbody>{ss.options.map((o) => (
                  <tr key={o.ju} className={exitM && o.mountains.includes(exitM) ? 'sel' : ''}>
                    <td>{t(o.ju)}{t('局')}</td><td style={{ fontFamily: 'var(--serif)' }}>{x(o.exit)} <span className="muted">{t(o.exitDirection)}</span></td>
                    <td className={o.good ? 'good' : 'bad'}>{t(o.stage)}{o.good ? ` · ${t('合')}` : ` · ${t('不合')}`}</td><td style={{ fontFamily: 'var(--serif)' }}>{x(o.comeFrom.join(' '))}</td>
                    <td><Ask anchor={A(`shuikou:${o.ju}`, `水出${o.exit}（${o.ju}局）`, `${ss.facing.name}向在${o.stage}位`, ss.basis)} /></td>
                  </tr>
                ))}</tbody>
              </table>
              <p className="small muted">{x(ss.basis)}</p>
              <p className="small">{t('八煞')}：{t('坐')}{x(reading.sitting.palace)}{t('宫')}，{t('忌')}<b className="lp-warn">{x(reading.basha)}</b>{t('方来龙、来水、开门')}　{t('黄泉')}：{reading.huangquan ? <>{t('忌')}<b className="lp-warn">{x(reading.huangquan)}</b>{t('方来水、去水')}</> : <span className="muted">{t('地支向不论四路黄泉')}</span>}</p>
              <h4>{t('实地水口与来水')}</h4>
              <div className="row" style={{ alignItems: 'flex-end' }}>
                <label className="field">{t('水口（去水方）')}<select value={exitM} onChange={(e) => setExitM(e.target.value)}><option value="">{t('未填')}</option>{MOUNTAINS.map((m) => <option key={m} value={m}>{x(m)}</option>)}</select></label>
                <button type="button" onClick={() => startMeasure('exit')} disabled={!!measure}>{t('用罗盘测水口')}</button>
                <label className="field">{t('来水方')}<select value={fromM} onChange={(e) => setFromM(e.target.value)}><option value="">{t('未填')}</option>{MOUNTAINS.map((m) => <option key={m} value={m}>{x(m)}</option>)}</select></label>
                <button type="button" onClick={() => startMeasure('from')} disabled={!!measure}>{t('用罗盘测来水')}</button>
              </div>
              {yz && yz.ring && (
                <>
                  <p><b>{yz.ju ? `${t(yz.ju)}${t('局')}` : ''}</b> · {t('坐')}{x(yz.sitting.name)}{t('向')}{x(yz.facing.name)}</p>
                  <div className="ring-grid">
                    {yz.mountains.map((m: string) => (
                      <div key={m} className={`ring-cell ${m === yz.facing.name ? 'is-facing' : ''} ${m === yz.waterExit ? 'is-exit' : ''} ${['长生', '临官', '帝旺', '冠带'].includes(yz.ring![m]) ? 'st-good' : ['病', '死', '绝'].includes(yz.ring![m]) ? 'st-bad' : ''}`}>
                        <span className="ring-m">{x(m)}</span><span className="ring-s">{t(yz.ring![m])}</span>
                      </div>
                    ))}
                  </div>
                  <p className="small muted">{t('红框为向，蓝框为水口。来水宜自长生、冠带、临官、帝旺方，去水宜出衰、病、死、墓、绝方。')}</p>
                  <ul className="small">{yz.findings.filter((f) => ['水口', '向与局', '去水', '来水', '黄泉'].includes(f.aspect)).map((f) => (
                    <li key={f.text} className={toneCls(f.tone)}><b>{t(f.aspect)}</b>：{x(f.text)} <Ask anchor={A(`shuifa:${f.aspect}`, f.aspect, f.text, f.basis)} /></li>
                  ))}</ul>
                </>
              )}
              <p className="small muted">{t('看墓地的完整分析（形峦、年家、照片）请用')} <a href="#/yinzhai">{t('阴宅风水')}</a>，{t('看住宅请用')} <a href="#/fengshui">{t('阳宅风水')}</a>。</p>
            </section>
          )}

          {tab === 'wujue' && (
            <section className="panel">
              <p className="small muted" style={{ marginTop: 0 }}>{t('《地理五诀》：龙要真、穴要的、砂要秀、水要抱、向要吉。图上方为向、下方为坐，标签旁是当前坐向下对应的山。点图中各部分看说明。')}</p>
              <div className="wujue-wrap">
                <WujueDiagram sel={wj} onSel={setWj} names={names} />
                <div>
                  <div className="seg" role="group">
                    {DILI_WUJUE.map((w) => <button key={w.key} type="button" aria-pressed={wj === w.key} onClick={() => setWj(w.key)}>{t(w.key)}</button>)}
                  </div>
                  {(() => {
                    const w = DILI_WUJUE.find((q) => q.key === wj) || DILI_WUJUE[0];
                    return (
                      <div style={{ marginTop: '.6rem' }}>
                        <h3 style={{ margin: 0 }}>{t(w.title)} · {t(w.motto)} <Ask anchor={A(`wujue:${w.key}`, `地理五诀·${w.title}`, w.motto, w.text)} /></h3>
                        <p className="small">{x(w.text)}</p>
                        <ul className="small">{w.points.map((p) => <li key={p}>{x(p)}</li>)}</ul>
                      </div>
                    );
                  })()}
                </div>
              </div>
              <h4>{t('四大水局')}</h4>
              <table className="plain small">
                <thead><tr><th>{t('局')}</th><th>{t('水口（墓库）')}</th><th>{t('长生')}</th><th /></tr></thead>
                <tbody>{SIDA_SHUIKOU.map((s) => (
                  <tr key={s.ju}><td>{t(s.ju)}{t('局')}</td><td style={{ fontFamily: 'var(--serif)' }}>{x(s.exit)}</td><td style={{ fontFamily: 'var(--serif)' }}>{x(s.changsheng)}</td>
                    <td><Ask anchor={A(`sidaju:${s.ju}`, `${s.ju}局`, `水出${s.exit}，长生在${s.changsheng}`, '三合四大水口')} /></td></tr>
                ))}</tbody>
              </table>
              <p className="small muted">{t('当前坐向在四局中的位置，见「山水水口」。')}</p>
            </section>
          )}

          {tab === 'shan' && (
            <section className="panel scroll-x">
              <table className="plain small shan-table">
                <thead><tr><th>{t('山')}</th><th>{t('度数')}</th><th>{t('卦宫')}</th><th>{t('五行')}</th><th>{t('阴阳')}</th><th>{t('三元龙')}</th><th /></tr></thead>
                <tbody>{MOUNTAINS.map((m: string, i: number) => {
                  const mo = mountainOf(i * 15);
                  const from = (i * 15 - 7.5 + 360) % 360, to = i * 15 + 7.5;
                  const role = m === bz.sitting.name ? '坐' : m === bz.facing.name ? '向' : '';
                  return (
                    <tr key={m} className={role ? 'sel' : ''} onClick={() => setDeg(i * 15)} style={{ cursor: 'pointer' }}>
                      <td><strong style={{ fontFamily: 'var(--serif)' }}>{x(m)}</strong>{role && <span className="chip">{t(role)}</span>}</td>
                      <td>{from}°–{to}°</td><td>{x(mo.palace)}</td><td><El e={MOUNTAIN_ELEMENT[m]} /></td><td>{mo.yang ? t('阳') : t('阴')}</td><td>{t(mo.yuan)}</td>
                      <td className="muted">{t('点击把向首转到此山')}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </section>
          )}

          {tab === 'gua' && (
            <section className="panel scroll-x">
              <table className="plain small">
                <thead><tr><th>{t('卦')}</th><th>{t('后天方位')}</th><th>{t('五行')}</th><th>{t('先天数')}</th><th>{t('洛书数')}</th><th>{t('家人')}</th><th>{t('宫内三山')}</th><th>{t('本宅游年星')}</th></tr></thead>
                <tbody>{TRIGRAMS.map((g: any) => {
                  const p = PALACE_OF_TRIGRAM[g.name];
                  const d = bz.directions.find((x: any) => x.palace === p);
                  return (
                    <tr key={g.name} className={p === bz.sitting.palace || p === bz.facing.palace ? 'sel' : ''}>
                      <td><strong style={{ fontFamily: 'var(--serif)' }}>{x(g.name)}</strong> {x(g.image)}</td><td>{t(g.direction)}</td><td><El e={g.element} /></td><td>{g.xiantian}</td><td>{g.houtian}</td><td>{t(g.family)}</td>
                      <td>{x(PALACE_MOUNTAINS[p].join(' '))}</td><td className={luckCls(d?.luck)}>{d ? `${t(d.star)}（${t(d.luck)}）` : ''}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </section>
          )}
        </div>
      </div>
    </Page>
  );
}
