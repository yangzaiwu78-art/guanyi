// 罗盘页、阴宅页共用：坐向山水摘要、当年吉凶方位、山水水口（三合水法）、地理五诀图解
import React, { useMemo, useState } from 'react';
import {
  DILI_WUJUE, MOUNTAINS, SIDA_SHUIKOU, WUJUE_DETAIL, WUJUE_DIAGRAM, annualFangwei, burialDays, burialMonths, burialYears, fangweiYearNow, fenjin, huangquanNote, luopanReading, mingCheck,
  monthInfoAt, mountainOf, shanshui, shuifa, yinzhai, type WujueIcon,
} from '@yijing/engine';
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
      <p className="small muted" style={{ marginTop: 0 }}>{t('按立春换年')}：{an.range.start} ~ {an.range.end}。{t('上方为南。格内为当年飞到该方的紫白星；标签为太岁、岁破、三煞等。点格子看该方宜忌与化解。')}{t(yearHint)}</p>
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
      <div className="small fw-detail">
        <b>{t(p.direction)}（{x(p.palace)}{t('宫')}{p.mountains.length ? ` ${x(p.mountains.join(''))}` : ''}）</b> {x(p.starName)}：{x(p.text)}{p.tags.length ? `；${t('又逢')}${p.tags.map((g) => t(g)).join('、')}` : ''}
        <Ask anchor={A(`liunian:${p.palace}`, `${year}年${p.direction}`, `${p.starName}${p.tags.length ? `，${p.tags.join('、')}` : ''}`, p.text)} />
        {p.palace !== '中' && <div className={p.dongtu ? 'good' : 'bad'}>{p.dongtu ? t('当年此方可动土、修造') : t('当年此方忌动土、修造')}</div>}
        <div className="muted">{t('宜忌与化解')}：{x(p.advice)}</div>
        {p.detail.some((d) => d.tags.length) && <div>{p.detail.map((d) => <span key={d.mountain} className="fw-mt"><b>{x(d.mountain)}</b> {d.tags.length ? d.tags.map((g) => t(g)).join('、') : t('无')}</span>)}</div>}
      </div>
      <table className="plain small fw-rows" style={{ marginTop: '.5rem' }}>
        <tbody>
          {an.sha.map((s) => (
            <tr key={s.name}><th className={toneCls(s.tone)}>{t(s.name)}</th><td style={{ fontFamily: 'var(--serif)' }}>{x(s.mountains.join(' '))}</td><td>{x(s.text)}<div className="muted">{x(s.rule)}</div><div>{t('宜忌与化解')}：{x(s.advice)}</div></td>
              <td><Ask anchor={A(`liunian:${s.name}`, `${year}年${s.name}`, s.mountains.join(''), `${s.text}。${s.advice}`)} /></td></tr>
          ))}
          <tr><th className="good">{t('吉方')}</th><td colSpan={3}>{an.good.map((g) => x(g)).join('、')}</td></tr>
          <tr><th className="good">{t('可动土')}</th><td colSpan={3}>{an.dongtu.ok.map((g) => t(g)).join('、') || t('无')}</td></tr>
          <tr><th className="bad">{t('忌动土')}</th><td colSpan={3}>{an.dongtu.no.map((g) => x(g)).join('、')}</td></tr>
        </tbody>
      </table>
      <MonthlyBlock year={year} facingDeg={facingDeg} A={A} />
      <h4>{t('此坐向当年')}（{t('坐')}{x(ss.sitting.name)}{t('向')}{x(ss.facing.name)}）</h4>
      <ul className="small">{an.hits.map((h) => <li key={h.text} className={toneCls(h.tone)}>{x(h.text)}</li>)}</ul>
      <p className="small muted">{x(an.note)}</p>
    </>
  );
}

/** 流月紫白：选月份看九宫，并标出月破、月三煞、五黄二黑与此坐向 */
function MonthlyBlock({ year, facingDeg, A }: { year: number; facingDeg: number; A: MkAnchor }) {
  const { t } = useApp();
  const x = useTx();
  const an = annualFangwei(year, facingDeg);
  const ss = shanshui(facingDeg);
  const curIdx = year === fangweiYearNow() ? monthInfoAt(Date.now()).monthIndex : 0;
  const [mi, setMi] = useState(curIdx);
  const m = an.months[mi];
  const order = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'];
  const PM: Record<string, string[]> = { 坎: ['壬', '子', '癸'], 艮: ['丑', '艮', '寅'], 震: ['甲', '卯', '乙'], 巽: ['辰', '巽', '巳'], 离: ['丙', '午', '丁'], 坤: ['未', '坤', '申'], 兑: ['庚', '酉', '辛'], 乾: ['戌', '乾', '亥'], 中: [] };
  const DIR: Record<string, string> = { 坎: '北', 艮: '东北', 震: '东', 巽: '东南', 离: '南', 坤: '西南', 兑: '西', 乾: '西北', 中: '中宫' };
  const tagsOf = (p: string) => [
    ...(PM[p].includes(m.yuepo) ? ['月破'] : []),
    ...(PM[p].some((q) => m.sansha.mountains.includes(q)) ? ['月三煞'] : []),
  ];
  const hits: { tone: string; text: string }[] = [];
  if (m.wuhuang === ss.sitting.palace) hits.push({ tone: '凶', text: '五黄到坐方，本月坐方忌动土' });
  if (m.wuhuang === ss.facing.palace) hits.push({ tone: '凶', text: '五黄到向方，本月向方（门口）宜静' });
  if (m.erhei === ss.facing.palace || m.erhei === ss.sitting.palace) hits.push({ tone: '凶', text: `二黑到${m.erhei === ss.facing.palace ? '向' : '坐'}方，留意健康` });
  if (m.yuepo === ss.sitting.name || m.sansha.mountains.includes(ss.sitting.name)) hits.push({ tone: '凶', text: `坐${ss.sitting.name}逢${m.yuepo === ss.sitting.name ? '月破' : '月三煞'}，本月忌安葬、修坟` });
  if (!hits.length) hits.push({ tone: '吉', text: '本月坐向未逢月破、月三煞、五黄' });
  return (
    <>
      <h4>{t('流月飞星')}<span className="small muted">　{t('每月以节气换月')}</span></h4>
      <div className="seg fw-months" role="group">
        {an.months.map((q, i) => <button key={q.index} type="button" aria-pressed={mi === i} onClick={() => setMi(i)}>{t(q.name.split('（')[0])}</button>)}
      </div>
      <p className="small" style={{ margin: '.4rem 0' }}><b>{x(m.name)}</b> {m.start} {t(m.startTerm)}{t('起')} · {x(m.centerName)}{t('入中')} · {t('月破')} {x(m.yuepo)} · {t('月三煞')} {t(m.sansha.dir)}（{x(m.sansha.mountains.join(''))}）
        <Ask anchor={A(`liuyue:${m.index}`, `${year}年${m.name}`, `${m.centerName}入中，五黄到${DIR[m.wuhuang]}，月破${m.yuepo}，月三煞在${m.sansha.dir}`, '流月紫白飞星')} /></p>
      <div className="luoshu cmp-grid fw-mgrid">
        {order.map((p) => { const n = m.stars[p]; const tg = tagsOf(p); return (
          <div key={p} className={n === 5 || tg.length ? 'bad' : [1, 6, 8, 9].includes(n) ? 'good' : ''}>
            <div className="bz-star">{n}</div>
            {tg.length > 0 && <div className="small lp-warn">{tg.map((g) => t(g)).join(' ')}</div>}
            <span className="pname">{t(DIR[p])}</span>
          </div>
        ); })}
      </div>
      <ul className="small">{hits.map((h) => <li key={h.text} className={toneCls(h.tone)}>{x(h.text)}</li>)}</ul>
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
          <tr key={o.exit} className={exitM && o.mountains.includes(exitM) ? 'sel' : ''}>
            <td>{t(o.ju)}{t('局')}</td><td style={{ fontFamily: 'var(--serif)' }}>{x(o.exit)} <span className="muted">{t(o.exitDirection)}</span></td>
            <td className={o.good ? 'good' : 'bad'}>{o.good ? t(o.xiangName) : t(o.stage)}{o.good ? ` · ${t('合')}` : ` · ${t('不合')}`}</td><td style={{ fontFamily: 'var(--serif)' }}>{x(o.comeFrom.join(' '))}</td>
            <td><Ask anchor={A(`shuikou:${o.exit}`, `水出${o.exit}（${o.ju}局）`, `${ss.facing.name}向在${o.stage}位`, ss.basis)} /></td>
          </tr>
        ))}</tbody>
      </table>
      <p className="small muted">{x(ss.basis)}</p>
      <p className="small">{t('八煞')}：{t('坐')}{x(reading.sitting.palace)}{t('宫')}，{t('忌')}<b className="lp-warn">{x(reading.basha)}</b>{t('方来龙、来水、开门')}　{t('黄泉')}：{reading.huangquan ? <b className="lp-warn">{x(huangquanNote(reading.facing.name) || `忌${reading.huangquan}方来水、去水`)}</b> : <span className="muted">{t('地支向不论四路黄泉')}</span>}</p>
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
      <ShuifaBlock facingDeg={facingDeg} exitM={exitM} fromM={fromM} A={A} />
      {footer && <p className="small muted">{t('看墓地的完整分析（形峦、年家、照片）请用')} <a href="#/yinzhai">{t('阴宅风水')}</a>，{t('看住宅请用')} <a href="#/fengshui">{t('阳宅风水')}</a>。</p>}
    </>
  );
}

/** 逐山水法：左右水、杨公向名、收水出煞、黄泉八煞，以及二十四山作来水、去水的吉凶 */
function ShuifaBlock({ facingDeg, exitM, fromM, A }: { facingDeg: number; exitM?: string; fromM?: string; A: MkAnchor }) {
  const { t } = useApp();
  const x = useTx();
  const sf = shuifa(facingDeg, exitM || undefined, fromM || undefined);
  const mark = (tone: string) => (tone === '吉' ? '✓' : tone === '凶' ? '✕' : '·');
  return (
    <>
      <h4>{t('逐山水法')}（{t(sf.ju)}{t('局')}）<Ask anchor={A('shuifa:all', '逐山水法', `${sf.basedOn}；${sf.flow.name}；${sf.xiang.name}；${sf.conclusion}`, '三合十二长生水法')} /></h4>
      <p className="small muted" style={{ marginTop: 0 }}>{x(sf.basedOn)}</p>
      <ul className="small">
        <li className={toneCls(sf.flow.tone)}><b>{x(sf.flow.name)}</b>：{x(sf.flow.text)}</li>
        <li className={toneCls(sf.xiang.tone)}><b>{x(sf.xiang.name)}</b>：{x(sf.xiang.text)}</li>
        {sf.checks.map((c) => <li key={c.label} className={toneCls(c.tone)}><b>{t(c.label)}</b>：{x(c.text)}</li>)}
        <li className={toneCls(sf.conclusionTone)}><b>{t('收水出煞')}</b>：{x(sf.conclusion)}</li>
      </ul>
      <details className="fw-details">
        <summary className="small">{t('展开二十四山逐山表（每一山作来水、去水的吉凶）')}</summary>
        <div className="fw-scroll">
          <table className="plain small fw-rows">
            <thead><tr><th>{t('山')}</th><th>{t('方位')}</th><th>{t('长生位')}</th><th>{t('作来水')}</th><th>{t('作去水')}</th><th /></tr></thead>
            <tbody>{sf.rows.map((r) => (
              <tr key={r.mountain} className={r.flags.length ? 'sel' : ''}>
                <td style={{ fontFamily: 'var(--serif)' }}><b>{x(r.mountain)}</b> <span className="muted">{r.deg}°</span></td>
                <td>{t(r.side)}</td>
                <td>{t(r.stage)}</td>
                <td className={toneCls(r.come)}>{mark(r.come)} {x(r.comeText)}</td>
                <td className={toneCls(r.go)}>{mark(r.go)} {x(r.goText)}</td>
                <td>{r.flags.map((f) => <span key={f} className={`chip small ${['黄泉', '八煞'].includes(f) ? 'lp-warn' : ''}`}>{t(f)}</span>)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </details>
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

function WujueIconSvg({ icon }: { icon: WujueIcon }) {
  return (
    <svg viewBox="0 0 80 48" className="fw-icon" aria-hidden="true">
      {icon.water && <path d={icon.water} fill={/Z$/.test(icon.water) ? 'color-mix(in srgb, var(--shui) 35%, transparent)' : 'none'} stroke="var(--shui)" strokeWidth={4} strokeLinecap="round" opacity={0.75} />}
      {icon.hill && <path d={icon.hill} fill="color-mix(in srgb, var(--mu) 25%, transparent)" stroke="var(--mu)" strokeWidth={1.5} strokeLinejoin="round" />}
      {icon.line && <path d={icon.line} fill="none" stroke="var(--tu)" strokeWidth={3} strokeLinecap="round" />}
      {icon.xue && <circle cx={icon.xue[0]} cy={icon.xue[1]} r={3.5} fill="var(--zhusha)" />}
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
      {WUJUE_DETAIL[w.key].map((sec) => (
        <div key={sec.title} className="fw-sec">
          <h4>{t(sec.title)}</h4>
          {sec.note && <p className="small muted" style={{ marginTop: 0 }}>{x(sec.note)}</p>}
          <div className="fw-kinds">
            {sec.kinds.map((k) => (
              <div key={k.name} className={`fw-kind ${toneCls(k.tone)}`}>
                {k.icon && <WujueIconSvg icon={k.icon} />}
                <div><b>{t(k.name)}</b> <span className={`chip small ${toneCls(k.tone)}`}>{t(k.tone)}</span>
                  <Ask anchor={A(`wujue:${w.key}:${k.name}`, `${w.title}·${k.name}`, k.tone, k.text)} />
                  <div className="small">{x(k.text)}</div></div>
              </div>
            ))}
          </div>
        </div>
      ))}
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

export type YinPeople = { deceased?: number; descendants: number[] };

/** 阴宅专项：一百二十分金、冲合、宜安葬年份与月份、安葬择日 */
export function AnzangPanel({ facingDeg, year, A, people }: { facingDeg: number; year: number; A: MkAnchor; people: YinPeople }) {
  const { t } = useApp();
  const x = useTx();
  const fj = fenjin(facingDeg, people.deceased);
  const mc = mingCheck(facingDeg, year, people.deceased, people.descendants);
  const years = burialYears(facingDeg, fangweiYearNow(), 8, people.deceased);
  const months = useMemo(() => burialMonths(facingDeg), [facingDeg]);
  const [range, setRange] = useState(120);
  const key = `${facingDeg}|${people.deceased}|${people.descendants.join(',')}|${range}`;
  const days = useMemo(() => { const d = new Date(); return burialDays(facingDeg, { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }, range, [...(people.deceased ? [people.deceased] : []), ...people.descendants]); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <h4 style={{ marginTop: 0 }}>{t('一百二十分金')}（{t('坐')}{x(fj.sitting)}）<Ask anchor={A('fenjin', `坐${fj.sitting}分金`, fj.recommend ? `宜用${fj.recommend.ganzhi}分金（${fj.recommend.nayin}）` : '', fj.note)} /></h4>
      <p className="small muted" style={{ marginTop: 0 }}>{x(fj.note)}{fj.ming ? ` ${t('亡命')}：${x(fj.ming.ganzhi)}（${x(fj.ming.nayin)}）` : ` ${t('填亡者出生年后，会按纳音生克排出最合的分金。')}`}</p>
      <div className="fw-scroll">
        <table className="plain small fw-rows fw-fenjin">
          <thead><tr><th>{t('分金')}</th><th>{t('纳音 · 类别')}</th><th>{t('坐度 / 向度')}</th>{fj.ming && <th>{t('与亡命')}</th>}</tr></thead>
          <tbody>{fj.slots.map((s, i) => (
            <tr key={s.ganzhi} className={i === fj.current ? 'sel' : ''}>
              <td style={{ fontFamily: 'var(--serif)' }}><b>{x(s.ganzhi)}</b>{i === fj.current && <span className="chip small">{t('当前')}</span>}{fj.recommend?.ganzhi === s.ganzhi && <span className="chip small good">{t('推荐')}</span>}</td>
              <td>{x(s.nayin)}<div className={s.good ? 'good' : 'bad'}>{t(s.kind)}</div></td><td>{t('坐')} {s.from}°~{s.to}°<div className="muted">{t('向')} {s.facingFrom}°~{s.facingTo}°</div></td>
              {fj.ming && <td className={toneCls(s.rel?.tone)}>{x(s.rel?.text || '')}</td>}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <h4>{t('坐山与生年冲合')}（{t('坐')}{x(mc.sitting)}，{t('属')}{x(mc.sittingBranch)}）</h4>
      {mc.people.length ? (
        <ul className="small">{mc.people.map((p) => (
          <li key={p.who + p.year}><b>{t(p.who)}</b> {p.year}（{t('属')}{t(p.zodiac)}）：{p.items.map((it) => <span key={it.text} className={`fw-mt ${toneCls(it.tone)}`}>{x(it.text)}</span>)}
            <Ask anchor={A(`ming:${p.who}`, `${p.who}${p.year}年生与坐山`, p.items.map((i) => i.text).join('；'), '坐山与生年冲合')} /></li>
        ))}</ul>
      ) : <p className="small muted">{t('填写亡者出生年、主要后人生年后，可看坐山与各人的冲合。')}</p>}
      <h4>{t('宜安葬、修坟的年份')}</h4>
      <div className="fw-years">
        {years.map((y) => (
          <div key={y.year} className={`fw-year ${y.ok ? 'good' : 'bad'}`}><b>{y.year}</b> {x(y.ganzhi)}<div className="small">{y.ok ? (y.good.length ? x(y.good.join('、')) : t('可用')) : x(y.bad.join('、'))}</div></div>
        ))}
      </div>
      <h4>{t('未来十二个月')}</h4>
      <div className="fw-years">
        {months.map((m) => (
          <div key={m.label} className={`fw-year ${m.ok ? 'good' : 'bad'}`}><b>{x(m.label.replace(/^\d+年/, ''))}</b><div className="small muted">{m.start}{t('起')}</div><div className="small">{m.ok ? t('可用') : x(m.bad.join('、'))}</div></div>
        ))}
      </div>
      <h4>{t('安葬择日参考')}
        <select value={range} onChange={(e) => setRange(Number(e.target.value))} style={{ marginLeft: '.5rem', fontSize: '.85em' }}>
          {[60, 120, 180, 365].map((n) => <option key={n} value={n}>{t('未来 {n} 天', { n })}</option>)}
        </select>
      </h4>
      <p className="small muted" style={{ marginTop: 0 }}>{x(days.note)}{days.skipped.length ? ` ${t('已跳过')}：${x(days.skipped.join('；'))}。` : ''}</p>
      {days.days.length ? (
        <div className="fw-scroll">
          <table className="plain small fw-rows fw-zeri">
            <thead><tr><th>{t('日期')}</th><th>{t('干支')}</th><th>{t('理由')}</th><th>{t('吉时')}</th><th /></tr></thead>
            <tbody>{days.days.map((d) => (
              <tr key={d.date}><td><b>{d.date}</b><div className="muted">{x(d.lunar)}</div></td><td style={{ fontFamily: 'var(--serif)' }}>{x(d.dayGz)}<div className="muted">{x(d.jianchu)}</div></td>
                <td>{[...d.reasons, ...d.extra].map((r) => <div key={r} className={/注意|黑道|忌神/.test(r) ? 'bad' : ''}>{x(r)}</div>)}</td>
                <td>{d.hours.slice(0, 3).map((h) => <div key={h}>{x(h)}</div>)}</td>
                <td><Ask anchor={A(`zeri:${d.date}`, `${d.date}安葬`, `${d.dayGz} ${d.jianchu}`, [...d.reasons, ...d.extra].join('；'))} /></td></tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="small">{t('这段时间没有合适的日子，可把范围放宽到更久，或参考上面的宜用年份。')}</p>}
      <p className="small muted">{t('择日为通用参考，正式安葬请结合亡者、主事后人八字由专业人士定日课。')} <a href="#/almanac?event=安葬">{t('到黄历看每天详情')}</a></p>
    </>
  );
}

/** 三个板块合在一张带标签的面板里（阴宅页用）；给了 yin 时多一个「分金择日」 */
export function FangweiTabs({ facingDeg, year, A, exitM, fromM, setExitM, setFromM, onMeasure, measuring, yearHint, yin }: Parameters<typeof ShanshuiPanel>[0] & { yearHint?: string; yin?: YinPeople }) {
  const { t } = useApp();
  const [tab, setTab] = useState<'shanshui' | 'liunian' | 'wujue' | 'anzang'>('shanshui');
  const tabs: [typeof tab, string][] = [['shanshui', '山水水口'], ['liunian', '当年方位'], ['wujue', '地理五诀'], ...(yin ? [['anzang', '分金择日'] as [typeof tab, string]] : [])];
  return (
    <>
      <div className="seg" role="tablist" style={{ marginBottom: '.75rem', flexWrap: 'wrap' }}>
        {tabs.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t(l)}</button>
        ))}
      </div>
      {tab === 'shanshui' && <ShanshuiPanel facingDeg={facingDeg} year={year} A={A} exitM={exitM} fromM={fromM} setExitM={setExitM} setFromM={setFromM} onMeasure={onMeasure} measuring={measuring} footer={false} />}
      {tab === 'liunian' && <LiunianPanel facingDeg={facingDeg} year={year} A={A} yearHint={yearHint} />}
      {tab === 'wujue' && <WujuePanel facingDeg={facingDeg} A={A} exitM={exitM} fromM={fromM} />}
      {tab === 'anzang' && yin && <AnzangPanel facingDeg={facingDeg} year={year} A={A} people={yin} />}
    </>
  );
}
