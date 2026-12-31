// 风水罗盘：转动罗盘即时看坐向、二十四山、八卦、八宅、玄空飞星（全部在本机计算）
import React, { useMemo, useState } from 'react';
import {
  annualFangwei, fangweiYearNow, MOUNTAINS, MOUNTAIN_ELEMENT, STAR_NAMES, TRIGRAMS, bazhai, flyingStars, guaYearOf, jdnFromLunar, lifeGua, luopanReading, mountainOf, periodOf, ymdFromJdn,
} from '@yijing/engine';
import { Luopan } from '../luopan';
import { PlainSummary } from '../plain';
import { Ask, El, Page, ProfilePicker, TxNote, go, useApp, useTx } from '../lib';
import { LiunianPanel, MeasureBanner, ShanshuiPanel, ShanshuiSummary, WujuePanel, useMeasure } from '../fangwei';

// 九宫显示顺序（上南下北）
const GRID = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'];
const PALACE_OF_TRIGRAM: Record<string, string> = { 乾: '乾', 兑: '兑', 离: '离', 震: '震', 巽: '巽', 坎: '坎', 艮: '艮', 坤: '坤' };
const PALACE_MOUNTAINS: Record<string, string[]> = { 坎: ['壬', '子', '癸'], 艮: ['丑', '艮', '寅'], 震: ['甲', '卯', '乙'], 巽: ['辰', '巽', '巳'], 离: ['丙', '午', '丁'], 坤: ['未', '坤', '申'], 兑: ['庚', '酉', '辛'], 乾: ['戌', '乾', '亥'] };
type Tab = 'bazhai' | 'xuankong' | 'liunian' | 'shanshui' | 'wujue' | 'shan' | 'gua';

export function CompassPage() {
  const { t, profiles } = useApp();
  const x = useTx();
  const now = fangweiYearNow();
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
  const ms = useMeasure(deg, setDeg, setExitM, setFromM);
  const facingDeg = ms.facingDeg;
  // 大白话总结：正在读手机罗盘或测水口时先收起，免得边转边跳
  const [live, setLive] = useState(false);
  const plainIn = useMemo(() => {
    const an = annualFangwei(year, facingDeg);
    return { match: bz.match, directions: bz.directions, year, hits: an.hits, palaces: an.palaces };
  }, [year, facingDeg, person?.gua]);
  const luckCls = (l?: string) => (l === '大吉' || l === '吉' ? 'good' : l === '凶' || l === '大凶' ? 'bad' : '');

  return (
    <Page title="罗盘" sub="风水罗盘 · 二十四山 · 八卦 · 八宅 · 玄空飞星">
      <div className="row" style={{ alignItems: 'flex-end', marginBottom: '.75rem' }}>
        <ProfilePicker value={pid} onChange={setPid} label="宅主（可选，用于命卦配宅）" />
        <label className="field">{t('建成或入住年份')}<input type="number" min={1864} max={2100} placeholder={String(now)} value={built} onChange={(e) => setBuilt(e.target.value ? Number(e.target.value) : '')} style={{ width: 120 }} /></label>
        <label className="field">{t('流年')}<input type="number" min={1901} max={2099} value={year} onChange={(e) => setYear(Number(e.target.value) || now)} style={{ width: 100 }} /></label>
      </div>
      <div className="compass-layout">
        <div><Luopan deg={deg} onChange={setDeg} onLive={setLive} /></div>
        <div>
          {!live && !ms.measure && <PlainSummary kind="compass" result={plainIn} title="风水罗盘" anchor={A('free', '这个朝向')} />}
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
            <MeasureBanner m={ms} deg={deg} />
            <ShanshuiSummary facingDeg={facingDeg} year={year} exitM={exitM} />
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

          {tab === 'liunian' && <section className="panel"><LiunianPanel facingDeg={facingDeg} year={year} A={A} /></section>}
          {tab === 'shanshui' && (
            <section className="panel">
              <ShanshuiPanel facingDeg={facingDeg} year={year} A={A} exitM={exitM} fromM={fromM} setExitM={setExitM} setFromM={setFromM} onMeasure={ms.start} measuring={!!ms.measure} />
            </section>
          )}
          {tab === 'wujue' && (
            <section className="panel">
              <WujuePanel facingDeg={facingDeg} A={A} exitM={exitM} fromM={fromM} />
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
