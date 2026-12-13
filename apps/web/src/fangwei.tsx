// 罗盘页、阴宅页共用：坐向山水摘要、当年吉凶方位、山水水口（三合水法）、地理五诀图解
import React, { useState } from 'react';
import { DILI_WUJUE, MOUNTAINS, SIDA_SHUIKOU, WUJUE_DIAGRAM, annualFangwei, luopanReading, mountainOf, shanshui, yinzhai } from '@yijing/engine';
import { Ask, useApp, useTx } from './lib';

export type MkAnchor = (itemKey: string, label: string, value?: string, basis?: string) => any;
export type Measure = { what: 'exit' | 'from'; saved: number } | null;
const toneCls = (tone?: string) => (tone === '吉' ? 'good' : tone === '凶' ? 'bad' : '');
const mDeg = (m: string) => MOUNTAINS.indexOf(m) * 15;

/** 测水口/来水：先记住坐向，转到水口方向后点「记下」，坐向自动还原 */
export function useMeasure(deg: number, setDeg: (d: number) => void, setExit: (m: string) => void, setFrom: (m: string) => void) {
  const [measure, setMeasure] = useState<Measure>(null);
  return {
    measure,
    facingDeg: measure ? measure.saved : deg,
    start: (what: 'exit' | 'from') => setMeasure({ what, saved: deg }),
    record: () => { if (!measure) return; const m = mountainOf(deg).name; if (measure.what === 'exit') setExit(m); else setFrom(m); setDeg(measure.saved); setMeasure(null); },
    cancel: () => { if (measure) setDeg(measure.saved); setMeasure(null); },
  };
}

export function MeasureBanner({ m, deg }: { m: ReturnType<typeof useMeasure>; deg: number }) {
  const { t } = useApp();
  const x = useTx();
  if (!m.measure) return null;
  return (
    <div className="notice small">
      <strong>{m.measure.what === 'exit' ? t('测水口') : t('测来水')}</strong>：{t('转动罗盘（或拿手机转身），让红线对准水流')}{m.measure.what === 'exit' ? t('流出、最后看不见的方向') : t('流进来的方向')}{t('，再点「记下」。坐向已记住，记下后自动还原。')}
      <div className="row" style={{ marginTop: '.4rem' }}>
        <button type="button" className="primary" onClick={m.record}>{t('记下')} {x(mountainOf(deg).name)}（{deg.toFixed(1)}°）</button>
        <button type="button" className="quiet" onClick={m.cancel}>{t('取消')}</button>
      </div>
    </div>
  );
}

/** 罗盘下方常驻：四方各是哪一山、宜出水口、当年吉凶 */
export function ShanshuiSummary({ facingDeg, year, exitM }: { facingDeg: number; year: number; exitM?: string }) {
  const { t } = useApp();
  const x = useTx();
  const ss = shanshui(facingDeg);
  const an = annualFangwei(year, facingDeg);
  const ju = exitM ? yinzhai({ facingDeg, waterExitDeg: mDeg(exitM), year }).ju : undefined;
  return (
    <table className="plain small cs-shanshui">
      <tbody>
        {ss.positions.map((p) => <tr key={p.key}><th>{t(p.label)}</th><td><b style={{ fontFamily: 'var(--serif)' }}>{x(p.name)}</b> <span className="muted">{t(p.direction)}</span></td></tr>)}
        <tr><th>{t('水口')}</th><td>{exitM ? <><b style={{ fontFamily: 'var(--serif)' }}>{x(exitM)}</b>{ju && <span className="muted"> · {t(ju)}{t('局')}</span>}</> : <span className="muted">{t('宜出')} {ss.suggested.map((s) => x(s)).join('、') || t('（四大水口皆不合此向）')}</span>}</td></tr>
        <tr><th>{year}{t('年')}</th><td>{an.hits.map((h) => <div key={h.text} className={`cs-hit ${toneCls(h.tone)}`}>{h.tone === '凶' ? '✕' : h.tone === '吉' ? '✓' : '·'} {x(h.text)}</div>)}</td></tr>
      </tbody>
    </table>
  );
}

/** 当年吉凶方位：九宫紫白、太岁、岁破、三煞、五黄、二黑、吉方，及此坐向当年 */
export function LiunianPanel({ facingDeg, year, A, yearHint = '可在页面顶部改「流年」看别的年份。' }: { facingDeg: number; year: number; A: MkAnchor; yearHint?: string }) {
  const { t } = useApp();
  const x = useTx();
  const [cell, setCell] = useState('');
  const an = annualFangwei(year, facingDeg);
  const ss = shanshui(facingDeg);
  const p = an.palaces.find((q) => q.palace === cell) || an.palaces.find((q) => q.palace === ss.facing.palace)!;
  return (
    <>
      <h3 style={{ marginTop: 0 }}>{year}{t('年')}（{x(an.ganzhi)}{t('年')}）· {x(an.centerName)}{t('入中')}
        <Ask anchor={A('liunian', `${year}年吉凶方位`, `太岁${an.taisui}，岁破${an.suipo}，三煞在${an.sansha.dir}（${an.sansha.mountains.join('')}），${an.centerName}入中`, an.note)} /></h3>
      <p className="small muted" style={{ marginTop: 0 }}>{t('上方为南。格内为当年飞到该方的紫白星；标签为太岁、岁破、三煞等。')}{t(yearHint)}</p>
      <div className="luoshu cmp-grid">
        {an.palaces.map((q) => (
          <div key={q.palace} className={`${toneCls(q.tone)} ${cell === q.palace ? 'sel' : ''}`} onClick={() => setCell(q.palace)}>
            <div className="bz-star">{q.star}</div>
            <div className="small">{x(q.starName)}</div>
            {q.tags.length > 0 && <div className="small lp-warn">{q.tags.map((g) => t(g)).join(' ')}</div>}
            <span className="pname">{t(q.direction)}</span>
          </div>
        ))}
      </div>
      <p className="small" style={{ marginTop: '.6rem' }}>
        <b>{t(p.direction)}（{x(p.palace)}{t('宫')}{p.mountains.length ? ` ${x(p.mountains.join(''))}` : ''}）</b> {x(p.starName)}：{x(p.text)}{p.tags.length ? `；${t('又逢')}${p.tags.map((g) => t(g)).join('、')}` : ''}
        <Ask anchor={A(`liunian:${p.palace}`, `${year}年${p.direction}`, `${p.starName}${p.tags.length ? `，${p.tags.join('、')}` : ''}`, p.text)} />
      </p>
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
    </>
  );
}

/** 山水水口：四方各山、四大水口与此向、八煞黄泉；可测或选实地水口、来水，按十二长生判断 */
export function ShanshuiPanel({ facingDeg, year, A, exitM, fromM, setExitM, setFromM, onMeasure, measuring, footer = true }: {
  facingDeg: number; year: number; A: MkAnchor; exitM: string; fromM: string;
  setExitM?: (m: string) => void; setFromM?: (m: string) => void; onMeasure?: (w: 'exit' | 'from') => void; measuring?: boolean; footer?: boolean;
}) {
  const { t } = useApp();
  const x = useTx();
  const ss = shanshui(facingDeg);
  const reading = luopanReading(facingDeg);
  const yz = exitM ? yinzhai({ facingDeg, waterExitDeg: mDeg(exitM), waterFromDeg: fromM ? mDeg(fromM) : undefined, year }) : undefined;
  return (
    <>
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
      {(setExitM || exitM) && <h4>{t('实地水口与来水')}</h4>}
      {setExitM && setFromM && (
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <label className="field">{t('水口（去水方）')}<select value={exitM} onChange={(e) => setExitM(e.target.value)}><option value="">{t('未填')}</option>{MOUNTAINS.map((m) => <option key={m} value={m}>{x(m)}</option>)}</select></label>
          {onMeasure && <button type="button" onClick={() => onMeasure('exit')} disabled={measuring}>{t('用罗盘测水口')}</button>}
          <label className="field">{t('来水方')}<select value={fromM} onChange={(e) => setFromM(e.target.value)}><option value="">{t('未填')}</option>{MOUNTAINS.map((m) => <option key={m} value={m}>{x(m)}</option>)}</select></label>
          {onMeasure && <button type="button" onClick={() => onMeasure('from')} disabled={measuring}>{t('用罗盘测来水')}</button>}
        </div>
      )}
      {yz && yz.ring && (
        <>
          <p><b>{yz.ju ? `${t(yz.ju)}${t('局')}` : ''}</b> · {t('坐')}{x(yz.sitting.name)}{t('向')}{x(yz.facing.name)}{fromM ? ` · ${t('来水')}${x(fromM)}` : ''}</p>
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
      {footer && <p className="small muted">{t('看墓地的完整分析（形峦、年家、照片）请用')} <a href="#/yinzhai">{t('阴宅风水')}</a>，{t('看住宅请用')} <a href="#/fengshui">{t('阳宅风水')}</a>。</p>}
    </>
  );
}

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

/** 地理五诀：图解 + 文解 + 四大水局，每项可提问 */
export function WujuePanel({ facingDeg, A, exitM, fromM }: { facingDeg: number; A: MkAnchor; exitM?: string; fromM?: string }) {
  const { t } = useApp();
  const x = useTx();
  const [wj, setWj] = useState('龙');
  const ss = shanshui(facingDeg);
  const names: Record<string, string> = { 向: ss.facing.name, 靠山: ss.sitting.name, 青龙: ss.positions[2].name, 白虎: ss.positions[3].name, ...(exitM ? { 水口: exitM } : {}), ...(fromM ? { 来水: fromM } : {}) };
  const w = DILI_WUJUE.find((q) => q.key === wj) || DILI_WUJUE[0];
  return (
    <>
      <p className="small muted" style={{ marginTop: 0 }}>{t('《地理五诀》：龙要真、穴要的、砂要秀、水要抱、向要吉。图上方为向、下方为坐，标签旁是当前坐向下对应的山。点图中各部分看说明。')}</p>
      <div className="wujue-wrap">
        <WujueDiagram sel={wj} onSel={setWj} names={names} />
        <div>
          <div className="seg" role="group">
            {DILI_WUJUE.map((q) => <button key={q.key} type="button" aria-pressed={wj === q.key} onClick={() => setWj(q.key)}>{t(q.key)}</button>)}
          </div>
          <div style={{ marginTop: '.6rem' }}>
            <h3 style={{ margin: 0 }}>{t(w.title)} · {t(w.motto)} <Ask anchor={A(`wujue:${w.key}`, `地理五诀·${w.title}`, w.motto, w.text)} /></h3>
            <p className="small">{x(w.text)}</p>
            <ul className="small">{w.points.map((p) => <li key={p}>{x(p)}</li>)}</ul>
          </div>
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
    </>
  );
}

/** 三个板块合在一张带标签的面板里（阴宅页用） */
export function FangweiTabs({ facingDeg, year, A, exitM, fromM, setExitM, setFromM, onMeasure, measuring, yearHint }: Parameters<typeof ShanshuiPanel>[0] & { yearHint?: string }) {
  const { t } = useApp();
  const [tab, setTab] = useState<'shanshui' | 'liunian' | 'wujue'>('shanshui');
  return (
    <>
      <div className="seg" role="tablist" style={{ marginBottom: '.75rem', flexWrap: 'wrap' }}>
        {([['shanshui', '山水水口'], ['liunian', '当年方位'], ['wujue', '地理五诀']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t(l)}</button>
        ))}
      </div>
      {tab === 'shanshui' && <ShanshuiPanel facingDeg={facingDeg} year={year} A={A} exitM={exitM} fromM={fromM} setExitM={setExitM} setFromM={setFromM} onMeasure={onMeasure} measuring={measuring} footer={false} />}
      {tab === 'liunian' && <LiunianPanel facingDeg={facingDeg} year={year} A={A} yearHint={yearHint} />}
      {tab === 'wujue' && <WujuePanel facingDeg={facingDeg} A={A} exitM={exitM} fromM={fromM} />}
    </>
  );
}
