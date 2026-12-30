// 手机端罗盘页、阴宅页共用：坐向山水摘要、当年吉凶方位、山水水口（三合水法）、地理五诀图解
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import {
  DILI_WUJUE, MOUNTAINS, SIDA_SHUIKOU, WUJUE_DETAIL, WUJUE_DIAGRAM, annualFangwei, burialDays, burialMonths, burialYears, fangweiYearNow, fenjin, huangquanNote, luopanReading, mingCheck,
  monthInfoAt, mountainOf, shanshui, shuifa, yinzhai, type WujueIcon,
} from '@yijing/engine';
import { Ask, Btn, Choice, H, P, SERIF, Seg, styles, useApp, useTx } from './core';

export type MkAnchor = (itemKey: string, label: string, value?: string, basis?: string) => any;
type Measure = { what: 'exit' | 'from'; saved: number } | null;
const mDeg = (m: string) => MOUNTAINS.indexOf(m) * 15;
function useTone() { const { c } = useApp(); return (tone?: string) => (tone === '吉' ? c.gold : tone === '凶' ? c.red : c.ink); }

/** 测水口/来水：先记住坐向，转到水口方向后点「记下」，坐向自动还原（同时停掉手机罗盘，免得读数又把坐向带走） */
export function useMeasure(deg: number, setDeg: (d: number) => void, setExit: (m: string) => void, setFrom: (m: string) => void, stopLive?: () => void) {
  const [measure, setMeasure] = useState<Measure>(null);
  return {
    measure,
    facingDeg: measure ? measure.saved : deg,
    start: (what: 'exit' | 'from') => setMeasure({ what, saved: deg }),
    record: () => { if (!measure) return; const m = mountainOf(deg).name; if (measure.what === 'exit') setExit(m); else setFrom(m); stopLive?.(); setDeg(measure.saved); setMeasure(null); },
    cancel: () => { stopLive?.(); if (measure) setDeg(measure.saved); setMeasure(null); },
  };
}

export function MeasureBox({ m, deg }: { m: ReturnType<typeof useMeasure>; deg: number }) {
  const { c, t } = useApp();
  const x = useTx();
  if (!m.measure) return null;
  return (
    <View style={{ borderWidth: 1, borderColor: c.red, borderRadius: 4, padding: 10, marginTop: 8 }}>
      <P small>{m.measure.what === 'exit' ? t('测水口') : t('测来水')}：{t('转动罗盘（或拿手机转身），让红线对准水流')}{m.measure.what === 'exit' ? t('流出、最后看不见的方向') : t('流进来的方向')}{t('，再点「记下」。坐向已记住，记下后自动还原。')}</P>
      <View style={[styles.row, { marginTop: 6 }]}>
        <Btn primary title={`${t('记下')} ${x(mountainOf(deg).name)}（${deg.toFixed(1)}°）`} onPress={m.record} />
        <Btn title="取消" onPress={m.cancel} />
      </View>
    </View>
  );
}

/** 罗盘下方常驻：四方各是哪一山、宜出水口、当年吉凶 */
export function ShanshuiSummary({ facingDeg, year, exitM }: { facingDeg: number; year: number; exitM?: string }) {
  const { c, t } = useApp();
  const x = useTx();
  const tc = useTone();
  const ss = shanshui(facingDeg);
  const an = annualFangwei(year, facingDeg);
  const ju = exitM ? yinzhai({ facingDeg, waterExitDeg: mDeg(exitM), year }).ju : undefined;
  return (
    <View>
      <H>{t('坐')}{x(ss.sitting.name)}{t('向')}{x(ss.facing.name)}</H>
      {ss.positions.map((p) => (
        <View key={p.key} style={[styles.row, { paddingVertical: 3 }]}>
          <Text style={{ width: 96, color: c.soft, fontSize: 13 }}>{t(p.label)}</Text>
          <Text style={{ fontFamily: SERIF, fontSize: 16, color: c.ink, width: 28 }}>{x(p.name)}</Text>
          <Text style={{ color: c.soft, fontSize: 13 }}>{t(p.direction)}</Text>
        </View>
      ))}
      <View style={[styles.row, { paddingVertical: 3 }]}>
        <Text style={{ width: 96, color: c.soft, fontSize: 13 }}>{t('水口')}</Text>
        <Text style={{ flex: 1, color: c.ink, fontSize: 13 }}>{exitM ? `${x(exitM)}${ju ? ` · ${t(ju)}${t('局')}` : ''}` : `${t('宜出')} ${ss.suggested.map((s) => x(s)).join('、') || t('（四大水口皆不合此向）')}`}</Text>
      </View>
      <P small soft style={{ marginTop: 6 }}>{year}{t('年')}（{x(an.ganzhi)}）</P>
      {an.hits.map((h) => <P key={h.text} small style={{ color: tc(h.tone) }}>{h.tone === '凶' ? '✕' : h.tone === '吉' ? '✓' : '·'} {x(h.text)}</P>)}
    </View>
  );
}

/** 当年吉凶方位 */
export function LiunianBlock({ facingDeg, year, A }: { facingDeg: number; year: number; A: MkAnchor }) {
  const { c, t } = useApp();
  const x = useTx();
  const tc = useTone();
  const [lc, setLc] = useState('');
  const an = annualFangwei(year, facingDeg);
  const ss = shanshui(facingDeg);
  const p = an.palaces.find((q) => q.palace === lc) || an.palaces.find((q) => q.palace === ss.facing.palace)!;
  return (
    <View>
      <View style={[styles.row, { alignItems: 'center' }]}>
        <H style={{ flex: 1, marginBottom: 0 }}>{year}{t('年')}（{x(an.ganzhi)}）· {x(an.centerName)}{t('入中')}</H>
        <Ask anchor={A('liunian', `${year}年吉凶方位`, `太岁${an.taisui}，岁破${an.suipo}，三煞在${an.sansha.dir}（${an.sansha.mountains.join('')}），${an.centerName}入中`, an.note)} />
      </View>
      <P small soft>{t('按立春换年')}：{an.range.start} ~ {an.range.end}。{t('上方为南。点格子看该方宜忌与化解。')}</P>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: c.line }}>
        {an.palaces.map((q) => (
          <Pressable key={q.palace} onPress={() => setLc(q.palace)} style={{ width: '33.33%', aspectRatio: 1, borderWidth: lc === q.palace ? 2 : 0.5, borderColor: lc === q.palace ? c.blue : c.line, padding: 4, justifyContent: 'center', alignItems: 'center', backgroundColor: q.tone === '凶' ? c.red + '14' : q.tone === '吉' ? c.gold + '14' : undefined }}>
            <Text style={{ fontFamily: SERIF, fontSize: 22, color: tc(q.tone) }}>{q.star}</Text>
            <Text style={{ fontSize: 11, color: c.ink }}>{x(q.starName)}</Text>
            {q.tags.length > 0 && <Text style={{ fontSize: 11, color: c.red }}>{q.tags.map((g) => t(g)).join(' ')}</Text>}
            <Text style={{ fontSize: 11, color: c.soft }}>{t(q.direction)}</Text>
          </Pressable>
        ))}
      </View>
      <View style={[styles.row, { marginTop: 8, alignItems: 'flex-start' }]}>
        <P small style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{t(p.direction)}（{x(p.palace)}{p.mountains.length ? ` ${x(p.mountains.join(''))}` : ''}）</Text>{x(p.starName)}：{x(p.text)}{p.tags.length ? `；${t('又逢')}${p.tags.map((g) => t(g)).join('、')}` : ''}</P>
        <Ask small anchor={A(`liunian:${p.palace}`, `${year}年${p.direction}`, `${p.starName}${p.tags.length ? `，${p.tags.join('、')}` : ''}`, p.text)} />
      </View>
      {p.palace !== '中' && <P small style={{ color: p.dongtu ? c.gold : c.red }}>{p.dongtu ? t('当年此方可动土、修造') : t('当年此方忌动土、修造')}</P>}
      <P small soft>{t('宜忌与化解')}：{x(p.advice)}</P>
      {p.detail.some((d) => d.tags.length) && <P small>{p.detail.map((d) => `${x(d.mountain)} ${d.tags.length ? d.tags.map((g) => t(g)).join('、') : t('无')}`).join('　')}</P>}
      {an.sha.map((s) => (
        <View key={s.name} style={[styles.row, { marginTop: 8, alignItems: 'flex-start' }]}>
          <View style={{ flex: 1 }}>
            <P small><Text style={{ fontWeight: '700', color: tc(s.tone) }}>{t(s.name)} {x(s.mountains.join(''))}　</Text>{x(s.text)}</P>
            <P small soft>{x(s.rule)}</P>
            <P small>{t('宜忌与化解')}：{x(s.advice)}</P>
          </View>
          <Ask small anchor={A(`liunian:${s.name}`, `${year}年${s.name}`, s.mountains.join(''), `${s.text}。${s.advice}`)} />
        </View>
      ))}
      <P small style={{ marginTop: 8, color: c.gold }}>{t('吉方')}：{an.good.map((g) => x(g)).join('、')}</P>
      <P small style={{ color: c.gold }}>{t('可动土')}：{an.dongtu.ok.map((g) => t(g)).join('、') || t('无')}</P>
      <P small style={{ color: c.red }}>{t('忌动土')}：{an.dongtu.no.map((g) => x(g)).join('、')}</P>
      <MonthlyBlock year={year} facingDeg={facingDeg} A={A} />
      <H style={{ marginTop: 10, fontSize: 15 }}>{t('此坐向当年')}（{t('坐')}{x(ss.sitting.name)}{t('向')}{x(ss.facing.name)}）</H>
      {an.hits.map((h) => <P key={h.text} small style={{ color: tc(h.tone) }}>· {x(h.text)}</P>)}
      <P small soft style={{ marginTop: 6 }}>{x(an.note)}</P>
    </View>
  );
}

const PM: Record<string, string[]> = { 坎: ['壬', '子', '癸'], 艮: ['丑', '艮', '寅'], 震: ['甲', '卯', '乙'], 巽: ['辰', '巽', '巳'], 离: ['丙', '午', '丁'], 坤: ['未', '坤', '申'], 兑: ['庚', '酉', '辛'], 乾: ['戌', '乾', '亥'], 中: [] };
const DIR: Record<string, string> = { 坎: '北', 艮: '东北', 震: '东', 巽: '东南', 离: '南', 坤: '西南', 兑: '西', 乾: '西北', 中: '中宫' };

/** 流月紫白 */
function MonthlyBlock({ year, facingDeg, A }: { year: number; facingDeg: number; A: MkAnchor }) {
  const { c, t } = useApp();
  const x = useTx();
  const tc = useTone();
  const an = annualFangwei(year, facingDeg);
  const ss = shanshui(facingDeg);
  const [mi, setMi] = useState(() => (year === fangweiYearNow() ? monthInfoAt(Date.now()).monthIndex : 0));
  const m = an.months[mi];
  const order = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'];
  const tagsOf = (p: string) => [...(PM[p].includes(m.yuepo) ? ['月破'] : []), ...(PM[p].some((q) => m.sansha.mountains.includes(q)) ? ['月三煞'] : [])];
  const hits: { tone: string; text: string }[] = [];
  if (m.wuhuang === ss.sitting.palace) hits.push({ tone: '凶', text: '五黄到坐方，本月坐方忌动土' });
  if (m.wuhuang === ss.facing.palace) hits.push({ tone: '凶', text: '五黄到向方，本月向方（门口）宜静' });
  if (m.erhei === ss.facing.palace || m.erhei === ss.sitting.palace) hits.push({ tone: '凶', text: `二黑到${m.erhei === ss.facing.palace ? '向' : '坐'}方，留意健康` });
  if (m.yuepo === ss.sitting.name || m.sansha.mountains.includes(ss.sitting.name)) hits.push({ tone: '凶', text: `坐${ss.sitting.name}逢${m.yuepo === ss.sitting.name ? '月破' : '月三煞'}，本月忌安葬、修坟` });
  if (!hits.length) hits.push({ tone: '吉', text: '本月坐向未逢月破、月三煞、五黄' });
  return (
    <View style={{ marginTop: 12 }}>
      <H style={{ fontSize: 15 }}>{t('流月飞星')}</H>
      <Choice label="月份" value={String(mi)} options={an.months.map((q, i) => ({ v: String(i), l: t(q.name.split('（')[0]) }))} onChange={(v) => setMi(Number(v))} />
      <View style={[styles.row, { alignItems: 'flex-start', marginTop: 4 }]}>
        <P small style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{x(m.name)}</Text> {m.start} {t(m.startTerm)}{t('起')} · {x(m.centerName)}{t('入中')} · {t('月破')} {x(m.yuepo)} · {t('月三煞')} {t(m.sansha.dir)}（{x(m.sansha.mountains.join(''))}）</P>
        <Ask small anchor={A(`liuyue:${m.index}`, `${year}年${m.name}`, `${m.centerName}入中，五黄到${DIR[m.wuhuang]}，月破${m.yuepo}，月三煞在${m.sansha.dir}`, '流月紫白飞星')} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: c.line, marginTop: 6, width: '80%', alignSelf: 'center' }}>
        {order.map((p) => { const n = m.stars[p]; const tg = tagsOf(p); const bad = n === 5 || tg.length > 0; return (
          <View key={p} style={{ width: '33.33%', aspectRatio: 1.2, borderWidth: 0.5, borderColor: c.line, justifyContent: 'center', alignItems: 'center', backgroundColor: bad ? c.red + '14' : [1, 6, 8, 9].includes(n) ? c.gold + '14' : undefined }}>
            <Text style={{ fontFamily: SERIF, fontSize: 18, color: bad ? c.red : c.ink }}>{n}</Text>
            {tg.length > 0 && <Text style={{ fontSize: 10, color: c.red }}>{tg.map((g) => t(g)).join(' ')}</Text>}
            <Text style={{ fontSize: 10, color: c.soft }}>{t(DIR[p])}</Text>
          </View>
        ); })}
      </View>
      {hits.map((h) => <P key={h.text} small style={{ color: tc(h.tone), marginTop: 4 }}>· {x(h.text)}</P>)}
    </View>
  );
}

/** 逐山水法 */
function ShuifaBlock({ facingDeg, exitM, fromM, A }: { facingDeg: number; exitM?: string; fromM?: string; A: MkAnchor }) {
  const { c, t } = useApp();
  const x = useTx();
  const tc = useTone();
  const [open, setOpen] = useState(false);
  const sf = shuifa(facingDeg, exitM || undefined, fromM || undefined);
  const mark = (tone: string) => (tone === '吉' ? '✓' : tone === '凶' ? '✕' : '·');
  return (
    <View style={{ marginTop: 12 }}>
      <View style={[styles.row, { alignItems: 'center' }]}>
        <H style={{ flex: 1, marginBottom: 0 }}>{t('逐山水法')}（{t(sf.ju)}{t('局')}）</H>
        <Ask anchor={A('shuifa:all', '逐山水法', `${sf.basedOn}；${sf.flow.name}；${sf.xiang.name}；${sf.conclusion}`, '三合十二长生水法')} />
      </View>
      <P small soft>{x(sf.basedOn)}</P>
      <P small style={{ color: tc(sf.flow.tone) }}><Text style={{ fontWeight: '700' }}>{x(sf.flow.name)}：</Text>{x(sf.flow.text)}</P>
      <P small style={{ color: tc(sf.xiang.tone) }}><Text style={{ fontWeight: '700' }}>{x(sf.xiang.name)}：</Text>{x(sf.xiang.text)}</P>
      {sf.checks.map((k) => <P key={k.label} small style={{ color: tc(k.tone) }}><Text style={{ fontWeight: '700' }}>{t(k.label)}：</Text>{x(k.text)}</P>)}
      <P small style={{ color: tc(sf.conclusionTone) }}><Text style={{ fontWeight: '700' }}>{t('收水出煞')}：</Text>{x(sf.conclusion)}</P>
      <Btn title={open ? '收起二十四山逐山表' : '展开二十四山逐山表'} onPress={() => setOpen(!open)} />
      {open && sf.rows.map((r) => (
        <View key={r.mountain} style={{ paddingVertical: 5, borderBottomWidth: 0.5, borderColor: c.line, backgroundColor: r.flags.length ? c.bg : undefined }}>
          <P small><Text style={{ fontFamily: SERIF, fontSize: 15, fontWeight: '700' }}>{x(r.mountain)}</Text> {r.deg}° · {t(r.side)} · {t(r.stage)}{r.flags.length ? `　【${r.flags.map((f) => t(f)).join('、')}】` : ''}</P>
          <P small style={{ color: tc(r.come) }}>{mark(r.come)} {t('作来水')}：{x(r.comeText)}</P>
          <P small style={{ color: tc(r.go) }}>{mark(r.go)} {t('作去水')}：{x(r.goText)}</P>
        </View>
      ))}
    </View>
  );
}

/** 山水水口：四方各山、四大水口、八煞黄泉；可测或选实地水口、来水，按十二长生判断 */
export function ShanshuiBlock({ facingDeg, year, A, exitM, fromM, setExitM, setFromM, onMeasure, measuring }: {
  facingDeg: number; year: number; A: MkAnchor; exitM: string; fromM: string;
  setExitM?: (m: string) => void; setFromM?: (m: string) => void; onMeasure?: (w: 'exit' | 'from') => void; measuring?: boolean;
}) {
  const { c, t } = useApp();
  const x = useTx();
  const tc = useTone();
  const ss = shanshui(facingDeg);
  const reading = luopanReading(facingDeg);
  const yz = exitM ? yinzhai({ facingDeg, waterExitDeg: mDeg(exitM), waterFromDeg: fromM ? mDeg(fromM) : undefined, year }) : undefined;
  const mOpts = [{ v: '', l: t('未填') }, ...MOUNTAINS.map((m) => ({ v: m, l: x(m) }))];
  return (
    <View>
      <P small soft>{t('不用拍照：按当前坐向直接列出四周各是哪一山，以及三合水法里此向宜出哪个水口。有实地水口、来水时，用下面的「用罗盘测」记下来，会按十二长生判断。')}</P>
      {ss.positions.map((p) => (
        <View key={p.key} style={[styles.row, { marginTop: 8, alignItems: 'flex-start' }]}>
          <View style={{ flex: 1 }}>
            <P small><Text style={{ fontWeight: '700' }}>{t(p.label)}　</Text><Text style={{ fontFamily: SERIF, fontSize: 16 }}>{x(p.name)}</Text> {t(p.direction)} · {p.deg}°</P>
            <P small soft>{x(p.note)}</P>
          </View>
          <Ask small anchor={A(`shanshui:${p.key}`, p.label, `${p.name}山，${p.direction}`, p.note)} />
        </View>
      ))}
      <H style={{ marginTop: 12 }}>{t('四大水口')}（{t('向属')}{x(ss.shuangshan)}{t(ss.facingElement)}）</H>
      {ss.options.map((o) => (
        <View key={o.exit} style={[styles.row, { paddingVertical: 5, borderBottomWidth: 0.5, borderColor: c.line, alignItems: 'flex-start', backgroundColor: exitM && o.mountains.includes(exitM) ? c.bg : undefined }]}>
          <View style={{ flex: 1 }}>
            <P small><Text style={{ fontWeight: '700' }}>{t(o.ju)}{t('局')} · {t('水出')}{x(o.exit)}（{t(o.exitDirection)}）　</Text><Text style={{ color: o.good ? c.gold : c.red }}>{t('此向在')}{o.good ? t(o.xiangName) : t(o.stage)} · {o.good ? t('合') : t('不合')}</Text></P>
            <P small soft>{t('宜来水')}：{x(o.comeFrom.join(' '))}</P>
          </View>
          <Ask small anchor={A(`shuikou:${o.exit}`, `水出${o.exit}（${o.ju}局）`, `${ss.facing.name}向在${o.stage}位`, ss.basis)} />
        </View>
      ))}
      <P small soft style={{ marginTop: 6 }}>{x(ss.basis)}</P>
      <P small style={{ marginTop: 6 }}>{t('八煞')}：{t('坐')}{x(reading.sitting.palace)}{t('宫')}，{t('忌')}<Text style={{ color: c.red, fontWeight: '700' }}>{x(reading.basha)}</Text>{t('方来龙、来水、开门')}</P>
      <P small>{t('黄泉')}：{reading.huangquan ? <Text style={{ color: c.red, fontWeight: '700' }}>{x(huangquanNote(reading.facing.name) || `忌${reading.huangquan}方来水、去水`)}</Text> : t('地支向不论四路黄泉')}</P>
      {(setExitM || !!exitM) && <H style={{ marginTop: 12 }}>{t('实地水口与来水')}</H>}
      {onMeasure && (
        <View style={styles.row}>
          <Btn title="用罗盘测水口" disabled={measuring} onPress={() => onMeasure('exit')} />
          <Btn title="用罗盘测来水" disabled={measuring} onPress={() => onMeasure('from')} />
        </View>
      )}
      {setExitM && <Choice label="水口（去水方）" value={exitM} options={mOpts} onChange={setExitM} />}
      {setFromM && <Choice label="来水方" value={fromM} options={mOpts} onChange={setFromM} />}
      {yz && yz.ring && (
        <>
          <P><Text style={{ fontWeight: '700' }}>{yz.ju ? `${t(yz.ju)}${t('局')}` : ''}</Text> · {t('坐')}{x(yz.sitting.name)}{t('向')}{x(yz.facing.name)}{fromM ? ` · ${t('来水')}${x(fromM)}` : ''}</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
            {yz.mountains.map((m: string) => {
              const st = yz.ring![m];
              return (
                <View key={m} style={{ width: '16.66%', padding: 2 }}>
                  <View style={{ borderWidth: m === yz.facing.name || m === yz.waterExit ? 2 : 0.5, borderColor: m === yz.facing.name ? c.red : m === yz.waterExit ? c.blue : c.line, alignItems: 'center', paddingVertical: 4 }}>
                    <Text style={{ fontFamily: SERIF, fontSize: 15, color: c.ink }}>{x(m)}</Text>
                    <Text style={{ fontSize: 11, color: ['长生', '临官', '帝旺', '冠带'].includes(st) ? c.gold : ['病', '死', '绝'].includes(st) ? c.soft : c.ink }}>{t(st)}</Text>
                  </View>
                </View>
              );
            })}
          </View>
          <P small soft style={{ marginTop: 4 }}>{t('红框为向，蓝框为水口。来水宜自长生、冠带、临官、帝旺方，去水宜出衰、病、死、墓、绝方。')}</P>
          {yz.findings.filter((f) => ['水口', '向与局', '去水', '来水', '黄泉'].includes(f.aspect)).map((f) => (
            <View key={f.text} style={[styles.row, { marginTop: 6, alignItems: 'flex-start' }]}>
              <P small style={{ flex: 1, color: tc(f.tone) }}><Text style={{ fontWeight: '700' }}>{t(f.aspect)}：</Text>{x(f.text)}</P>
              <Ask small anchor={A(`shuifa:${f.aspect}`, f.aspect, f.text, f.basis)} />
            </View>
          ))}
        </>
      )}
      <ShuifaBlock facingDeg={facingDeg} exitM={exitM} fromM={fromM} A={A} />
    </View>
  );
}

function WujueIconSvg({ icon }: { icon: WujueIcon }) {
  const { c } = useApp();
  return (
    <Svg viewBox="0 0 80 48" width={66} height={40}>
      {icon.water && <Path d={icon.water} fill={/Z$/.test(icon.water) ? c.blue + '59' : 'none'} stroke={c.blue} strokeWidth={4} strokeLinecap="round" opacity={0.75} />}
      {icon.hill && <Path d={icon.hill} fill={c.mu + '40'} stroke={c.mu} strokeWidth={1.5} strokeLinejoin="round" />}
      {icon.line && <Path d={icon.line} fill="none" stroke={c.gold} strokeWidth={3} strokeLinecap="round" />}
      {icon.xue && <Circle cx={icon.xue[0]} cy={icon.xue[1]} r={3.5} fill={c.red} />}
    </Svg>
  );
}

/** 地理五诀示意图：上为向，下为坐 */
function WujueDiagram({ sel, onSel, names }: { sel: string; onSel: (k: string) => void; names: Record<string, string> }) {
  const { c, t } = useApp();
  const x = useTx();
  const [w, setW] = useState(0);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ backgroundColor: c.bg, borderRadius: 4 }}>
      {w > 0 && (
        <Svg viewBox="0 0 360 300" width={w} height={(w * 300) / 360}>
          {WUJUE_DIAGRAM.map((s, i) => {
            const on = !sel || sel === s.group;
            const st = s.kind === 'hill' ? { fill: c.mu + '38', stroke: c.mu, strokeWidth: 1.2 }
              : s.kind === 'water' ? { fill: 'none', stroke: c.blue, strokeWidth: 7, strokeLinecap: 'round' as const, opacity: 0.55 }
              : s.kind === 'tang' ? { fill: c.blue + '1f', stroke: c.blue, strokeDasharray: '3 3' }
              : s.kind === 'xue' ? { fill: c.red }
              : s.group === '向' ? { fill: 'none', stroke: c.red, strokeWidth: 1.5, strokeDasharray: '5 4' }
              : { fill: 'none', stroke: c.gold, strokeWidth: 3, strokeLinecap: 'round' as const };
            return (
              <G key={i} onPress={() => onSel(s.group)} opacity={on ? 1 : 0.35}>
                <Path d={s.d} {...st} />
                {s.group === '向' && <Path d="M173 16 L180 3 L187 16 Z" fill={c.red} />}
                {s.label && <SvgText x={s.label.x} y={s.label.y} textAnchor="middle" fontSize={13} fill={c.ink} fontWeight={sel === s.group ? '700' : '400'}>{t(s.label.text)}{names[s.label.text] ? ` ${x(names[s.label.text])}` : ''}</SvgText>}
              </G>
            );
          })}
        </Svg>
      )}
    </View>
  );
}

/** 地理五诀：图解 + 文解 + 四大水局 */
export function WujueBlock({ facingDeg, A, exitM, fromM }: { facingDeg: number; A: MkAnchor; exitM?: string; fromM?: string }) {
  const { c, t } = useApp();
  const x = useTx();
  const tc = useTone();
  const [wj, setWj] = useState('龙');
  const ss = shanshui(facingDeg);
  const names: Record<string, string> = { 向: ss.facing.name, 靠山: ss.sitting.name, 青龙: ss.positions[2].name, 白虎: ss.positions[3].name, ...(exitM ? { 水口: exitM } : {}), ...(fromM ? { 来水: fromM } : {}) };
  const w = DILI_WUJUE.find((q) => q.key === wj) || DILI_WUJUE[0];
  return (
    <View>
      <P small soft>{t('《地理五诀》：龙要真、穴要的、砂要秀、水要抱、向要吉。图上方为向、下方为坐，标签旁是当前坐向下对应的山。点图中各部分看说明。')}</P>
      <WujueDiagram sel={wj} onSel={setWj} names={names} />
      <View style={{ marginTop: 10 }}>
        <Seg value={wj} options={DILI_WUJUE.map((q) => [q.key, q.key] as [string, string])} onChange={setWj} />
      </View>
      <View style={[styles.row, { alignItems: 'center' }]}>
        <H style={{ flex: 1, marginBottom: 0 }}>{t(w.title)} · {t(w.motto)}</H>
        <Ask anchor={A(`wujue:${w.key}`, `地理五诀·${w.title}`, w.motto, w.text)} />
      </View>
      <P small style={{ marginTop: 6 }}>{x(w.text)}</P>
      {w.points.map((p) => <P key={p} small soft>· {x(p)}</P>)}
      {WUJUE_DETAIL[w.key].map((sec) => (
        <View key={sec.title} style={{ marginTop: 12 }}>
          <H style={{ fontSize: 15 }}>{t(sec.title)}</H>
          {sec.note && <P small soft>{x(sec.note)}</P>}
          {sec.kinds.map((k) => (
            <View key={k.name} style={[styles.row, { alignItems: 'flex-start', paddingVertical: 6, borderBottomWidth: 0.5, borderColor: c.line, borderLeftWidth: 3, borderLeftColor: k.tone === '吉' ? c.gold : k.tone === '凶' ? c.red : c.line, paddingLeft: 6 }]}>
              {k.icon && <WujueIconSvg icon={k.icon} />}
              <View style={{ flex: 1 }}>
                <P small><Text style={{ fontWeight: '700' }}>{t(k.name)}</Text> <Text style={{ color: tc(k.tone) }}>{t(k.tone)}</Text></P>
                <P small>{x(k.text)}</P>
              </View>
              <Ask small anchor={A(`wujue:${w.key}:${k.name}`, `${w.title}·${k.name}`, k.tone, k.text)} />
            </View>
          ))}
        </View>
      ))}
      <H style={{ marginTop: 12 }}>{t('四大水局')}</H>
      {SIDA_SHUIKOU.map((s) => (
        <View key={s.ju} style={[styles.row, { paddingVertical: 4, alignItems: 'center' }]}>
          <P small style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{t(s.ju)}{t('局')}　</Text>{t('水出')}{x(s.exit)} · {t('长生')}{x(s.changsheng)}</P>
          <Ask small anchor={A(`sidaju:${s.ju}`, `${s.ju}局`, `水出${s.exit}，长生在${s.changsheng}`, '三合四大水口')} />
        </View>
      ))}
    </View>
  );
}

export type YinPeople = { deceased?: number; descendants: number[] };

/** 阴宅专项：一百二十分金、冲合、宜安葬年份与月份、安葬择日 */
export function AnzangBlock({ facingDeg, year, A, people }: { facingDeg: number; year: number; A: MkAnchor; people: YinPeople }) {
  const { c, t } = useApp();
  const x = useTx();
  const tc = useTone();
  const fj = fenjin(facingDeg, people.deceased);
  const mc = mingCheck(facingDeg, year, people.deceased, people.descendants);
  const years = burialYears(facingDeg, fangweiYearNow(), 8, people.deceased);
  const months = useMemo(() => burialMonths(facingDeg), [facingDeg]);
  const [range, setRange] = useState('120');
  const [go, setGo] = useState(false);
  const key = `${facingDeg}|${people.deceased}|${people.descendants.join(',')}|${range}|${go}`;
  const days = useMemo(() => { if (!go) return undefined; const d = new Date(); return burialDays(facingDeg, { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }, Number(range), [...(people.deceased ? [people.deceased] : []), ...people.descendants]); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = (ok: boolean) => ({ width: '48%' as const, borderWidth: 1, borderColor: ok ? c.gold : c.red, borderRadius: 4, padding: 6, marginBottom: 6 });
  return (
    <View>
      <View style={[styles.row, { alignItems: 'center' }]}>
        <H style={{ flex: 1, marginBottom: 0 }}>{t('一百二十分金')}（{t('坐')}{x(fj.sitting)}）</H>
        <Ask anchor={A('fenjin', `坐${fj.sitting}分金`, fj.recommend ? `宜用${fj.recommend.ganzhi}分金（${fj.recommend.nayin}）` : '', fj.note)} />
      </View>
      <P small soft>{x(fj.note)}{fj.ming ? ` ${t('亡命')}：${x(fj.ming.ganzhi)}（${x(fj.ming.nayin)}）` : ` ${t('填亡者出生年后，会按纳音生克排出最合的分金。')}`}</P>
      {fj.slots.map((s, i) => (
        <View key={s.ganzhi} style={{ paddingVertical: 5, borderBottomWidth: 0.5, borderColor: c.line, backgroundColor: i === fj.current ? c.bg : undefined }}>
          <P small><Text style={{ fontFamily: SERIF, fontSize: 15, fontWeight: '700' }}>{x(s.ganzhi)}</Text> {x(s.nayin)} · <Text style={{ color: s.good ? c.gold : c.red }}>{t(s.kind)}</Text>{i === fj.current ? `　【${t('当前')}】` : ''}{fj.recommend?.ganzhi === s.ganzhi ? `　【${t('推荐')}】` : ''}</P>
          <P small soft>{t('坐')} {s.from}°~{s.to}° · {t('向')} {s.facingFrom}°~{s.facingTo}°</P>
          {s.rel && <P small style={{ color: tc(s.rel.tone) }}>{x(s.rel.text)}</P>}
        </View>
      ))}
      <H style={{ marginTop: 12 }}>{t('坐山与生年冲合')}（{t('坐')}{x(mc.sitting)}，{t('属')}{x(mc.sittingBranch)}）</H>
      {mc.people.length ? mc.people.map((p) => (
        <View key={p.who + p.year} style={[styles.row, { alignItems: 'flex-start', marginTop: 4 }]}>
          <View style={{ flex: 1 }}>
            <P small><Text style={{ fontWeight: '700' }}>{t(p.who)} {p.year}</Text>（{t('属')}{t(p.zodiac)}）</P>
            {p.items.map((it) => <P key={it.text} small style={{ color: tc(it.tone) }}>· {x(it.text)}</P>)}
          </View>
          <Ask small anchor={A(`ming:${p.who}`, `${p.who}${p.year}年生与坐山`, p.items.map((i) => i.text).join('；'), '坐山与生年冲合')} />
        </View>
      )) : <P small soft>{t('填写亡者出生年、主要后人生年后，可看坐山与各人的冲合。')}</P>}
      <H style={{ marginTop: 12 }}>{t('宜安葬、修坟的年份')}</H>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        {years.map((y) => (
          <View key={y.year} style={box(y.ok)}>
            <P small><Text style={{ fontWeight: '700' }}>{y.year}</Text> {x(y.ganzhi)}</P>
            <P small style={{ color: y.ok ? c.ink : c.red }}>{y.ok ? (y.good.length ? x(y.good.join('、')) : t('可用')) : x(y.bad.join('、'))}</P>
          </View>
        ))}
      </View>
      <H style={{ marginTop: 12 }}>{t('未来十二个月')}</H>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        {months.map((m) => (
          <View key={m.label} style={box(m.ok)}>
            <P small><Text style={{ fontWeight: '700' }}>{x(m.label.replace(/^\d+年/, ''))}</Text></P>
            <P small soft>{m.start}{t('起')}</P>
            <P small style={{ color: m.ok ? c.ink : c.red }}>{m.ok ? t('可用') : x(m.bad.join('、'))}</P>
          </View>
        ))}
      </View>
      <H style={{ marginTop: 12 }}>{t('安葬择日参考')}</H>
      <Choice label="查找范围" value={range} options={['60', '120', '180', '365'].map((n) => ({ v: n, l: t('未来 {n} 天', { n }) }))} onChange={(v) => { setRange(v); setGo(true); }} />
      {!days ? <Btn primary title="查找安葬日子" onPress={() => setGo(true)} /> : (
        <>
          <P small soft>{x(days.note)}{days.skipped.length ? ` ${t('已跳过')}：${x(days.skipped.join('；'))}。` : ''}</P>
          {days.days.length ? days.days.map((d) => (
            <View key={d.date} style={[styles.row, { alignItems: 'flex-start', paddingVertical: 6, borderBottomWidth: 0.5, borderColor: c.line }]}>
              <View style={{ flex: 1 }}>
                <P small><Text style={{ fontWeight: '700' }}>{d.date}</Text> {x(d.lunar)} · {x(d.dayGz)} {x(d.jianchu)}</P>
                {[...d.reasons, ...d.extra].map((r) => <P key={r} small style={{ color: /注意|黑道|忌神/.test(r) ? c.red : c.ink }}>· {x(r)}</P>)}
                {d.hours.length > 0 && <P small soft>{t('吉时')}：{d.hours.slice(0, 3).map((h) => x(h)).join('；')}</P>}
              </View>
              <Ask small anchor={A(`zeri:${d.date}`, `${d.date}安葬`, `${d.dayGz} ${d.jianchu}`, [...d.reasons, ...d.extra].join('；'))} />
            </View>
          )) : <P small>{t('这段时间没有合适的日子，可把范围放宽到更久，或参考上面的宜用年份。')}</P>}
        </>
      )}
      <P small soft style={{ marginTop: 6 }}>{t('择日为通用参考，正式安葬请结合亡者、主事后人八字由专业人士定日课。')}</P>
    </View>
  );
}

/** 板块合成一张带切换的卡片内容（阴宅页用）；给了 yin 时多一个「分金择日」 */
export function FangweiTabs(props: Parameters<typeof ShanshuiBlock>[0] & { yin?: YinPeople }) {
  const { t } = useApp();
  const [tab, setTab] = useState<'shanshui' | 'liunian' | 'wujue' | 'anzang'>('shanshui');
  const opts: [typeof tab, string][] = [['shanshui', '山水水口'], ['liunian', '当年方位'], ['wujue', '地理五诀'], ...(props.yin ? [['anzang', '分金择日'] as [typeof tab, string]] : [])];
  return (
    <View>
      <Seg value={tab} options={opts} onChange={setTab} />
      {tab === 'anzang' && props.yin && <AnzangBlock facingDeg={props.facingDeg} year={props.year} A={props.A} people={props.yin} />}
      {tab === 'shanshui' && <ShanshuiBlock {...props} />}
      {tab === 'liunian' && <LiunianBlock facingDeg={props.facingDeg} year={props.year} A={props.A} />}
      {tab === 'wujue' && <WujueBlock facingDeg={props.facingDeg} A={props.A} exitM={props.exitM} fromM={props.fromM} />}
    </View>
  );
}
