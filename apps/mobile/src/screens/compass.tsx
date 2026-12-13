// 手机端风水罗盘：实时读取手机罗盘，即时显示坐向、八宅、玄空飞星、二十四山
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Location from 'expo-location';
import Svg, { G, Path, Text as SvgText } from 'react-native-svg';
import {
  DILI_WUJUE, MOUNTAINS, MOUNTAIN_ELEMENT, SIDA_SHUIKOU, STAR_NAMES, WUJUE_DIAGRAM, annualFangwei, bazhai, flyingStars, luopanReading, guaYearOf, jdnFromLunar, lifeGua,
  mountainOf, periodOf, shanshui, yinzhai, ymdFromJdn,
} from '@yijing/engine';
import { Ask, Btn, Card, Choice, Err, Field, H, P, SERIF, Screen, Seg, TxNote, elColor, styles, useApp, useTx } from '../core';
import { LuopanView } from '../luopan';
import { sensorLine, useLiveCompass } from '../heading';
import { ArCompassModal } from '../arcompass';

const GRID = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'];
type Tab = 'bazhai' | 'xuankong' | 'liunian' | 'shanshui' | 'wujue' | 'shan';

/** 地理五诀示意图：上为向，下为坐 */
function WujueDiagram({ sel, onSel, names }: { sel: string; onSel: (k: string) => void; names: Record<string, string> }) {
  const { c, t } = useApp();
  const x = useTx();
  const [w, setW] = useState(0);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ backgroundColor: c.bg, borderRadius: 4 }}>
    {w > 0 && <Svg viewBox="0 0 360 300" width={w} height={(w * 300) / 360}>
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
    </Svg>}
    </View>
  );
}

export function CompassScreen() {
  const { c, t, profiles } = useApp();
  const x = useTx();
  const now = new Date().getFullYear();
  const [deg, setDeg] = useState(180);
  const [live, setLive] = useState(false);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('bazhai');
  const [yr, setYr] = useState(String(now));
  const year = Number(yr) >= 1901 && Number(yr) <= 2099 ? Number(yr) : now;
  const [exitM, setExitM] = useState('');
  const [fromM, setFromM] = useState('');
  const [measure, setMeasure] = useState<{ what: 'exit' | 'from'; saved: number } | null>(null);
  const [wj, setWj] = useState('龙');
  const [lc, setLc] = useState('');
  const [pid, setPid] = useState('');
  const [built, setBuilt] = useState('');
  const [cell, setCell] = useState('');
  const [ar, setAr] = useState(false);
  // 手机罗盘：系统罗盘 + 陀螺仪融合
  const hd = useLiveCompass(live, setDeg, (m) => { setErr(t(m)); setLive(false); });
  const sittingDeg = (deg + 180) % 360;
  const person = useMemo(() => {
    const p = profiles.find((x) => x.id === pid) as any;
    if (!p?.birth) return undefined;
    const b = p.birth;
    const s = b.calendar === 'lunar' ? ymdFromJdn(jdnFromLunar(b.year, b.month, b.day, !!b.leap)) : { year: b.year, month: b.month, day: b.day };
    return { name: p.name, ...lifeGua(guaYearOf(s.year, s.month, s.day), p.gender) };
  }, [pid, profiles]);
  const bz = bazhai(sittingDeg, person ? { gua: person.gua } : undefined);
  const [tiMode, setTiMode] = useState<'auto' | 'xia' | 'ti'>('auto');
  const jian = Math.abs(luopanReading(deg).facing.offset) > 4.5;
  const useTi = tiMode === 'ti' || (tiMode === 'auto' && jian);
  const fs = flyingStars(sittingDeg, periodOf(Number(built) || now), now, useTi);
  const col = (l?: string) => (l === '大吉' || l === '吉' ? c.gold : l === '凶' || l === '大凶' || l === '注意' ? c.red : c.ink);
  // 坐向的山水方位、当年吉凶方位；测水口/来水时先记住坐向，记下后还原
  const facingDeg = measure ? measure.saved : deg;
  const reading = luopanReading(facingDeg);
  const ss = shanshui(facingDeg);
  const an = annualFangwei(year, facingDeg);
  const mDeg = (m: string) => MOUNTAINS.indexOf(m) * 15;
  const yz = exitM ? yinzhai({ facingDeg, waterExitDeg: mDeg(exitM), waterFromDeg: fromM ? mDeg(fromM) : undefined, year }) : undefined;
  const recordMeasure = () => {
    if (!measure) return;
    const m = mountainOf(deg).name;
    if (measure.what === 'exit') setExitM(m); else setFromM(m);
    setLive(false); setDeg(measure.saved); setMeasure(null);
  };
  const A = (itemKey: string, label: string, value?: string, basis?: string) => ({ kind: 'compass', refId: `deg:${facingDeg}`, itemKey, label, value, basis });
  const names: Record<string, string> = { 向: ss.facing.name, 靠山: ss.sitting.name, 青龙: ss.positions[2].name, 白虎: ss.positions[3].name, ...(exitM ? { 水口: exitM } : {}), ...(fromM ? { 来水: fromM } : {}) };
  const tc = (tone?: string) => (tone === '吉' ? c.gold : tone === '凶' ? c.red : c.ink);
  const mOpts = [{ v: '', l: t('未填') }, ...MOUNTAINS.map((m) => ({ v: m, l: x(m) }))];
  return (
    <Screen title="罗盘" sub="二十四山 · 八宅 · 玄空飞星">
      <Card>
        <ArCompassModal visible={ar} initial={deg} onUse={setDeg} onClose={() => setAr(false)} />
        <LuopanView deg={deg} onChange={setDeg} />
        <View style={[styles.row, { justifyContent: 'center', marginTop: 6 }]}>
          <Btn primary={!live} title={live ? '停止读取罗盘' : '使用手机罗盘'} onPress={() => setLive(!live)} />
          <Btn title="实景罗盘" onPress={() => { setLive(false); setAr(true); }} />
        </View>
        {live && <P small soft style={{ textAlign: 'center' }}>{sensorLine(hd, t)}</P>}
        <P small soft style={{ textAlign: 'center' }}>{t('实景罗盘：手机竖直拿稳，摄像头对准门外（向首），可锁定读数、拍照留证。')}</P>
        <P small soft style={{ textAlign: 'center' }}>{t('手机平放、远离金属和电器，站在屋内面向大门（或主要采光面）方向。读数以磁北为准，与传统罗盘一致。')}</P>
        <Err msg={err} />
        {measure && (
          <View style={{ borderWidth: 1, borderColor: c.red, borderRadius: 4, padding: 10, marginTop: 8 }}>
            <P small>{measure.what === 'exit' ? t('测水口') : t('测来水')}：{t('转动罗盘（或拿手机转身），让红线对准水流')}{measure.what === 'exit' ? t('流出、最后看不见的方向') : t('流进来的方向')}{t('，再点「记下」。坐向已记住，记下后自动还原。')}</P>
            <View style={[styles.row, { marginTop: 6 }]}>
              <Btn primary title={`${t('记下')} ${x(mountainOf(deg).name)}（${deg.toFixed(1)}°）`} onPress={recordMeasure} />
              <Btn title="取消" onPress={() => { setLive(false); setDeg(measure.saved); setMeasure(null); }} />
            </View>
          </View>
        )}
      </Card>
      <Card>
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
          <Text style={{ flex: 1, color: c.ink, fontSize: 13 }}>{exitM ? `${x(exitM)}${yz?.ju ? ` · ${t(yz.ju)}${t('局')}` : ''}` : `${t('宜出')} ${ss.suggested.map((s) => x(s)).join('、') || t('（四大水口皆不合此向）')}`}</Text>
        </View>
        <P small soft style={{ marginTop: 6 }}>{year}{t('年')}（{x(an.ganzhi)}）</P>
        {an.hits.map((h) => <P key={h.text} small style={{ color: tc(h.tone) }}>{h.tone === '凶' ? '✕' : h.tone === '吉' ? '✓' : '·'} {x(h.text)}</P>)}
      </Card>
      <Card>
        <TxNote /><P>{x(bz.houseGua)} · {t(bz.houseGroup)} · {x(fs.periodName)} · {t(fs.pattern)}{fs.patterns?.length ? ` · ${fs.patterns.map((p: any) => t(p.name)).join('、')}` : ''}</P>
        <Choice label="宅主（可选，用于命卦配宅）" value={pid} options={[{ v: '', l: t('不选') }, ...profiles.map((p) => ({ v: p.id, l: p.name }))]} onChange={setPid} />
        {person && <P small style={{ color: bz.match === '宅命相配' ? c.gold : c.red }}>{person.name}：{person.gua}{t('命')}（{t(person.group)}）· {t(bz.match || '')}</P>}
        <Field label="建成或入住年份" keyboardType="number-pad" placeholder={String(now)} value={built} onChangeText={setBuilt} />
      </Card>
      <Choice label="查看" value={tab} options={([['bazhai', '八宅'], ['xuankong', '玄空飞星'], ['liunian', '当年方位'], ['shanshui', '山水水口'], ['wujue', '地理五诀'], ['shan', '二十四山']] as [Tab, string][]).map(([v, l]) => ({ v, l: t(l) }))} onChange={setTab} />
      {tab === 'liunian' && (
        <Card>
          <View style={[styles.row, { alignItems: 'center' }]}>
            <H style={{ flex: 1, marginBottom: 0 }}>{year}{t('年')}（{x(an.ganzhi)}）· {x(an.centerName)}{t('入中')}</H>
            <Ask anchor={A('liunian', `${year}年吉凶方位`, `太岁${an.taisui}，岁破${an.suipo}，三煞在${an.sansha.dir}（${an.sansha.mountains.join('')}），${an.centerName}入中`, an.note)} />
          </View>
          <Field label="流年" keyboardType="number-pad" value={yr} onChangeText={setYr} />
          <P small soft>{t('上方为南。点格子看说明。')}</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: c.line }}>
            {an.palaces.map((p) => (
              <Pressable key={p.palace} onPress={() => setLc(p.palace)} style={{ width: '33.33%', aspectRatio: 1, borderWidth: lc === p.palace ? 2 : 0.5, borderColor: lc === p.palace ? c.blue : c.line, padding: 4, justifyContent: 'center', alignItems: 'center', backgroundColor: p.tone === '凶' ? c.red + '14' : p.tone === '吉' ? c.gold + '14' : undefined }}>
                <Text style={{ fontFamily: SERIF, fontSize: 22, color: tc(p.tone) }}>{p.star}</Text>
                <Text style={{ fontSize: 11, color: c.ink }}>{x(p.starName)}</Text>
                {p.tags.length > 0 && <Text style={{ fontSize: 11, color: c.red }}>{p.tags.map((g) => t(g)).join(' ')}</Text>}
                <Text style={{ fontSize: 11, color: c.soft }}>{t(p.direction)}</Text>
              </Pressable>
            ))}
          </View>
          {(() => {
            const p = an.palaces.find((q) => q.palace === lc) || an.palaces.find((q) => q.palace === ss.facing.palace)!;
            return (
              <View style={[styles.row, { marginTop: 8, alignItems: 'flex-start' }]}>
                <P small style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{t(p.direction)}（{x(p.palace)}{p.mountains.length ? ` ${x(p.mountains.join(''))}` : ''}）</Text>{x(p.starName)}：{x(p.text)}{p.tags.length ? `；${t('又逢')}${p.tags.map((g) => t(g)).join('、')}` : ''}</P>
                <Ask small anchor={A(`liunian:${p.palace}`, `${year}年${p.direction}`, `${p.starName}${p.tags.length ? `，${p.tags.join('、')}` : ''}`, p.text)} />
              </View>
            );
          })()}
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
          <P small soft style={{ marginTop: 6 }}>{x(an.note)}</P>
        </Card>
      )}
      {tab === 'shanshui' && (
        <Card>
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
            <View key={o.ju} style={[styles.row, { paddingVertical: 5, borderBottomWidth: 0.5, borderColor: c.line, alignItems: 'flex-start' }]}>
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
          <H style={{ marginTop: 12 }}>{t('实地水口与来水')}</H>
          <View style={styles.row}>
            <Btn title="用罗盘测水口" disabled={!!measure} onPress={() => setMeasure({ what: 'exit', saved: deg })} />
            <Btn title="用罗盘测来水" disabled={!!measure} onPress={() => setMeasure({ what: 'from', saved: deg })} />
          </View>
          <Choice label="水口（去水方）" value={exitM} options={mOpts} onChange={setExitM} />
          <Choice label="来水方" value={fromM} options={mOpts} onChange={setFromM} />
          {yz && yz.ring && (
            <>
              <P><Text style={{ fontWeight: '700' }}>{yz.ju ? `${t(yz.ju)}${t('局')}` : ''}</Text> · {t('坐')}{x(yz.sitting.name)}{t('向')}{x(yz.facing.name)}</P>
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
        </Card>
      )}
      {tab === 'wujue' && (
        <Card>
          <P small soft>{t('《地理五诀》：龙要真、穴要的、砂要秀、水要抱、向要吉。图上方为向、下方为坐，标签旁是当前坐向下对应的山。点图中各部分看说明。')}</P>
          <WujueDiagram sel={wj} onSel={setWj} names={names} />
          <View style={{ marginTop: 10 }}>
            <Seg value={wj} options={DILI_WUJUE.map((w) => [w.key, w.key] as [string, string])} onChange={setWj} />
          </View>
          {(() => {
            const w = DILI_WUJUE.find((q) => q.key === wj) || DILI_WUJUE[0];
            return (
              <View>
                <View style={[styles.row, { alignItems: 'center' }]}>
                  <H style={{ flex: 1, marginBottom: 0 }}>{t(w.title)} · {t(w.motto)}</H>
                  <Ask anchor={A(`wujue:${w.key}`, `地理五诀·${w.title}`, w.motto, w.text)} />
                </View>
                <P small style={{ marginTop: 6 }}>{x(w.text)}</P>
                {w.points.map((p) => <P key={p} small soft>· {x(p)}</P>)}
              </View>
            );
          })()}
          <H style={{ marginTop: 12 }}>{t('四大水局')}</H>
          {SIDA_SHUIKOU.map((s) => (
            <View key={s.ju} style={[styles.row, { paddingVertical: 4, alignItems: 'center' }]}>
              <P small style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{t(s.ju)}{t('局')}　</Text>{t('水出')}{x(s.exit)} · {t('长生')}{x(s.changsheng)}</P>
              <Ask small anchor={A(`sidaju:${s.ju}`, `${s.ju}局`, `水出${s.exit}，长生在${s.changsheng}`, '三合四大水口')} />
            </View>
          ))}
        </Card>
      )}
      {(tab === 'bazhai' || tab === 'xuankong') && (
        <Card>
          {tab === 'xuankong' && <Seg value={tiMode} options={[['auto', '自动'], ['xia', '下卦'], ['ti', '替卦']]} onChange={setTiMode} />}
          {tab === 'xuankong' && <P small soft>{useTi ? t('替卦盘') : t('下卦盘')}{jian ? ` · ${t('当前兼向（偏离中线超过 4.5°），宜用替卦')}` : ''}</P>}
          <P small soft>{t('上方为南。点格子看说明。')}</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: c.line }}>
            {GRID.map((p) => {
              const d = bz.directions.find((x) => x.palace === p);
              const f = fs.chart.find((x) => x.palace === p)!;
              const lvl = tab === 'bazhai' ? d?.luck : f.advice.level;
              return (
                <Pressable key={p} onPress={() => setCell(p)} style={{ width: '33.33%', aspectRatio: 1, borderWidth: cell === p ? 2 : 0.5, borderColor: cell === p ? c.blue : c.line, padding: 4, justifyContent: 'center', alignItems: 'center' }}>
                  {tab === 'bazhai' ? (p === '中'
                    ? <Text style={{ fontFamily: SERIF, fontSize: 16, color: c.ink }}>{bz.houseGua}</Text>
                    : <><Text style={{ fontFamily: SERIF, fontSize: 18, color: col(lvl) }}>{t(d!.star)}</Text><Text style={{ fontSize: 11, color: c.soft }}>{t(d!.direction)}</Text>{d!.personalStar && <Text style={{ fontSize: 11, color: c.soft }}>{t('命')}·{t(d!.personalStar)}</Text>}</>)
                    : <>
                      <View style={{ flexDirection: 'row', width: '100%', justifyContent: 'space-between' }}><Text style={{ fontFamily: SERIF, color: c.ink }}>{f.shan}</Text><Text style={{ fontFamily: SERIF, color: c.red }}>{f.xiang}</Text></View>
                      <Text style={{ fontFamily: SERIF, fontSize: 22, color: col(lvl) }}>{f.yun}</Text>
                      <Text style={{ fontSize: 11, color: c.soft }}>{t(f.direction)}{f.annual ? ` · ${f.annual}` : ''}</Text>
                    </>}
                </Pressable>
              );
            })}
          </View>
          {!!cell && cell !== '中' && tab === 'bazhai' && (() => { const d = bz.directions.find((x) => x.palace === cell)!; return <P small style={{ marginTop: 8 }}><Text style={{ fontWeight: '700', color: col(d.luck) }}>{t(d.direction)} {t(d.star)}（{t(d.luck)}）　</Text>{x(d.desc)}</P>; })()}
          {!!cell && tab === 'xuankong' && (() => { const f = fs.chart.find((x) => x.palace === cell)!; return <View style={{ marginTop: 8 }}><P small><Text style={{ fontWeight: '700', color: col(f.advice.level) }}>{t(f.direction)} · {t(f.advice.level)}　</Text>{t('山星')}{x(STAR_NAMES[f.shan])} · {t('向星')}{x(STAR_NAMES[f.xiang])}</P>{f.advice.tips.map((y) => <P key={y} small soft>· {x(y)}</P>)}</View>; })()}
          {tab === 'xuankong' && fs.annualAlerts.map((y) => <P key={y} small style={{ color: c.red, marginTop: 4 }}>· {x(y)}</P>)}
        </Card>
      )}
      {tab === 'shan' && (
        <Card>
          {MOUNTAINS.map((m, i) => {
            const mo = mountainOf(i * 15);
            const role = m === bz.sitting.name ? t('坐') : m === bz.facing.name ? t('向') : '';
            return (
              <Pressable key={m} onPress={() => setDeg(i * 15)} style={[styles.row, { paddingVertical: 5, borderBottomWidth: 0.5, borderColor: c.line, backgroundColor: role ? c.bg : undefined }]}>
                <Text style={{ width: 40, fontFamily: SERIF, fontSize: 17, color: elColor(c, MOUNTAIN_ELEMENT[m]) }}>{x(m)}</Text>
                <Text style={{ width: 92, color: c.soft, fontSize: 12 }}>{(i * 15 - 7.5 + 360) % 360}°–{i * 15 + 7.5}°</Text>
                <Text style={{ flex: 1, color: c.ink, fontSize: 13 }}>{x(mo.palace)}{t('宫')} · {MOUNTAIN_ELEMENT[m]} · {mo.yang ? t('阳') : t('阴')} · {t(mo.yuan)}</Text>
                {!!role && <Text style={{ color: c.red, fontWeight: '700' }}>{role}</Text>}
              </Pressable>
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
