// 手机端罗盘页、阴宅页共用：坐向山水摘要、当年吉凶方位、山水水口（三合水法）、地理五诀图解
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { G, Path, Text as SvgText } from 'react-native-svg';
import { DILI_WUJUE, MOUNTAINS, SIDA_SHUIKOU, WUJUE_DIAGRAM, annualFangwei, luopanReading, mountainOf, shanshui, yinzhai } from '@yijing/engine';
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
      <P small soft>{t('上方为南。点格子看说明。')}</P>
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
      {an.sha.map((s) => (
        <View key={s.name} style={[styles.row, { marginTop: 8, alignItems: 'flex-start' }]}>
          <View style={{ flex: 1 }}>
            <P small><Text style={{ fontWeight: '700', color: tc(s.tone) }}>{t(s.name)} {x(s.mountains.join(''))}　</Text>{x(s.text)}</P>
            <P small soft>{x(s.rule)}</P>
          </View>
          <Ask small anchor={A(`liunian:${s.name}`, `${year}年${s.name}`, s.mountains.join(''), s.text)} />
        </View>
      ))}
      <P small style={{ marginTop: 8, color: c.gold }}>{t('吉方')}：{an.good.map((g) => x(g)).join('、')}</P>
      <H style={{ marginTop: 10, fontSize: 15 }}>{t('此坐向当年')}（{t('坐')}{x(ss.sitting.name)}{t('向')}{x(ss.facing.name)}）</H>
      {an.hits.map((h) => <P key={h.text} small style={{ color: tc(h.tone) }}>· {x(h.text)}</P>)}
      <P small soft style={{ marginTop: 6 }}>{x(an.note)}</P>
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
        <View key={o.ju} style={[styles.row, { paddingVertical: 5, borderBottomWidth: 0.5, borderColor: c.line, alignItems: 'flex-start', backgroundColor: exitM && o.mountains.includes(exitM) ? c.bg : undefined }]}>
          <View style={{ flex: 1 }}>
            <P small><Text style={{ fontWeight: '700' }}>{t(o.ju)}{t('局')} · {t('水出')}{x(o.exit)}（{t(o.exitDirection)}）　</Text><Text style={{ color: o.good ? c.gold : c.red }}>{t('此向在')}{t(o.stage)} · {o.good ? t('合') : t('不合')}</Text></P>
            <P small soft>{t('宜来水')}：{x(o.comeFrom.join(' '))}</P>
          </View>
          <Ask small anchor={A(`shuikou:${o.ju}`, `水出${o.exit}（${o.ju}局）`, `${ss.facing.name}向在${o.stage}位`, ss.basis)} />
        </View>
      ))}
      <P small soft style={{ marginTop: 6 }}>{x(ss.basis)}</P>
      <P small style={{ marginTop: 6 }}>{t('八煞')}：{t('坐')}{x(reading.sitting.palace)}{t('宫')}，{t('忌')}<Text style={{ color: c.red, fontWeight: '700' }}>{x(reading.basha)}</Text>{t('方来龙、来水、开门')}</P>
      <P small>{t('黄泉')}：{reading.huangquan ? <>{t('忌')}<Text style={{ color: c.red, fontWeight: '700' }}>{x(reading.huangquan)}</Text>{t('方来水、去水')}</> : t('地支向不论四路黄泉')}</P>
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
    </View>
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
  const { t } = useApp();
  const x = useTx();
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

/** 三个板块合成一张带切换的卡片内容（阴宅页用） */
export function FangweiTabs(props: Parameters<typeof ShanshuiBlock>[0]) {
  const { t } = useApp();
  const [tab, setTab] = useState<'shanshui' | 'liunian' | 'wujue'>('shanshui');
  return (
    <View>
      <Seg value={tab} options={[['shanshui', '山水水口'], ['liunian', '当年方位'], ['wujue', '地理五诀']]} onChange={setTab} />
      {tab === 'shanshui' && <ShanshuiBlock {...props} />}
      {tab === 'liunian' && <LiunianBlock facingDeg={props.facingDeg} year={props.year} A={props.A} />}
      {tab === 'wujue' && <WujueBlock facingDeg={props.facingDeg} A={props.A} exitM={props.exitM} fromM={props.fromM} />}
    </View>
  );
}
