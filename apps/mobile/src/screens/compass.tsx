// 手机端风水罗盘：实时读取手机罗盘，即时显示坐向、八宅、玄空飞星、二十四山、当年方位、山水水口、地理五诀
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { annualFangwei, fangweiYearNow, MOUNTAINS, MOUNTAIN_ELEMENT, STAR_NAMES, bazhai, flyingStars, luopanReading, guaYearOf, jdnFromLunar, lifeGua, mountainOf, periodOf, ymdFromJdn } from '@yijing/engine';
import { Btn, Card, Choice, Err, Field, P, PdfBar, PlainSummary, SERIF, Screen, Seg, TxNote, elColor, styles, useApp, useTx } from '../core';
import { LuopanView } from '../luopan';
import { sensorLine, useLiveCompass } from '../heading';
import { ArCompassModal } from '../arcompass';
import { LiunianBlock, MeasureBox, ShanshuiBlock, ShanshuiSummary, WujueBlock, useMeasure } from '../fangwei';

const GRID = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'];
type Tab = 'bazhai' | 'xuankong' | 'liunian' | 'shanshui' | 'wujue' | 'shan';

export function CompassScreen() {
  const { c, t, profiles } = useApp();
  const x = useTx();
  const now = fangweiYearNow();
  const [deg, setDeg] = useState(180);
  const [live, setLive] = useState(false);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('bazhai');
  const [yr, setYr] = useState(String(now));
  const year = Number(yr) >= 1901 && Number(yr) <= 2099 ? Number(yr) : now;
  const [exitM, setExitM] = useState('');
  const [fromM, setFromM] = useState('');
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
  const ms = useMeasure(deg, setDeg, setExitM, setFromM, () => setLive(false));
  const facingDeg = ms.facingDeg;
  const A = (itemKey: string, label: string, value?: string, basis?: string) => ({ kind: 'compass', refId: `deg:${facingDeg}`, itemKey, label, value, basis });
  const an = useMemo(() => annualFangwei(year, facingDeg), [year, facingDeg]);
  const plainIn = useMemo(() => ({ match: bz.match, directions: bz.directions, year, hits: an.hits, palaces: an.palaces }), [an, year, person?.gua]);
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
        <MeasureBox m={ms} deg={deg} />
      </Card>
      {!live && !ms.measure && <PlainSummary kind="compass" result={plainIn} title="风水罗盘" anchor={A('free', '这个朝向')} />}
      <Card><ShanshuiSummary facingDeg={facingDeg} year={year} exitM={exitM} /></Card>
      <PdfBar report={{ kind: 'compass', year, result: { facingDeg, exitM, fromM, gua: person?.gua, period: periodOf(Number(built) || now), replacement: useTi } }} />
      <Card>
        <TxNote /><P>{x(bz.houseGua)} · {t(bz.houseGroup)} · {x(fs.periodName)} · {t(fs.pattern)}{fs.patterns?.length ? ` · ${fs.patterns.map((p: any) => t(p.name)).join('、')}` : ''}</P>
        <Choice label="宅主（可选，用于命卦配宅）" value={pid} options={[{ v: '', l: t('不选') }, ...profiles.map((p) => ({ v: p.id, l: p.name }))]} onChange={setPid} />
        {person && <P small style={{ color: bz.match === '宅命相配' ? c.gold : c.red }}>{person.name}：{person.gua}{t('命')}（{t(person.group)}）· {t(bz.match || '')}</P>}
        <Field label="建成或入住年份" keyboardType="number-pad" placeholder={String(now)} value={built} onChangeText={setBuilt} />
      </Card>
      <Choice label="查看" value={tab} options={([['bazhai', '八宅'], ['xuankong', '玄空飞星'], ['liunian', '当年方位'], ['shanshui', '山水水口'], ['wujue', '地理五诀'], ['shan', '二十四山']] as [Tab, string][]).map(([v, l]) => ({ v, l: t(l) }))} onChange={setTab} />
      {tab === 'liunian' && (
        <Card>
          <Field label="流年" keyboardType="number-pad" value={yr} onChangeText={setYr} />
          <LiunianBlock facingDeg={facingDeg} year={year} A={A} />
        </Card>
      )}
      {tab === 'shanshui' && <Card><ShanshuiBlock facingDeg={facingDeg} year={year} A={A} exitM={exitM} fromM={fromM} setExitM={setExitM} setFromM={setFromM} onMeasure={ms.start} measuring={!!ms.measure} /></Card>}
      {tab === 'wujue' && <Card><WujueBlock facingDeg={facingDeg} A={A} exitM={exitM} fromM={fromM} /></Card>}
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
