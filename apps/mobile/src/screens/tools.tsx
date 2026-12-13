// 工具：档案、合婚、起名、风水（手机罗盘）、相学（拍照）、记录、我的
import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Location from 'expo-location';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ArCompassModal, type MShot } from '../arcompass';
import { YinPhotoWallM } from '../yinphotos';
import { CharPeekM, NameReportM } from '../namereport';
import * as DocumentPicker from 'expo-document-picker';
import Constants from 'expo-constants';
import Svg, { Line as SvgLine, Polygon as SvgPolygon } from 'react-native-svg';
import { MOUNTAINS, SHICHEN_OPTIONS } from '@yijing/engine';
import { LuopanView } from '../luopan';
import { sensorLine, useLiveCompass } from '../heading';
import { LANG_LABEL, TIMEZONE_OPTIONS, findPlace, searchPlaces, type Lang, type Place } from '@yijing/client';
import { Ask, Btn, Card, Choice, Err, Field, H, Loading, P, ProfileSelect, Reading, SERIF, Screen, Seg, api, styles, useApp, useLoad, MODE, localBackend, Icon } from '../core';
import { InsightCards } from '../insight';
import { printZiwei } from '../ziwei-print';
import { ReminderCard } from '../reminders';

export function ToolsScreen({ navigation }: any) {
  const items: [string, string, string, string][] = [
    ['Ziwei', '紫微斗数', '十二宫、主星、四化与大限', 'ziwei'], ['Hehun', '合婚 · 配对', '两人的五行与夫妻宫', 'hehun'], ['Naming', '起名改名', '按喜用神与五格起名', 'naming'],
    ['Haoma', '号码吉凶', '手机号、车牌号，按八字选号', 'haoma'], ['Compass', '风水罗盘', '二十四山、八宅、玄空飞星', 'luopan'], ['Fengshui', '阳宅风水', '住宅、办公、店铺：户型与方位', 'yangzhai'],
    ['Yinzhai', '阴宅风水', '墓地：坐向、水口、形峦与年家吉凶', 'yinzhai'], ['Shishi', '奇门 · 六壬', '择方位、择时', 'shishi'], ['Xiang', '手相面相', '拍照识别后逐项确认', 'xiang'], ['Xuetang', '易学学堂', '六十四卦与八卦', 'xuetang'],
    ['Books', '典籍书房', '古籍原文，可搜索、可问 AI', 'books'], ['Profiles', '命主档案', '命主信息', 'profiles'], ['Records', '我的记录', '卦例、报告与批注', 'records'],
  ];
  const { c, t } = useApp();
  return (
    <Screen title="工具">
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        {items.map(([r, l, d, icon]) => (
          <Pressable key={r} onPress={() => navigation.navigate(r)} accessibilityRole="button" accessibilityLabel={t(l)}
            style={({ pressed }) => ({ width: '48.5%', backgroundColor: c.paper, borderWidth: 1, borderColor: c.line, borderRadius: 4, padding: 12, marginBottom: 10, opacity: pressed ? 0.8 : 1 })}>
            <View style={{ width: 38, height: 38, borderRadius: 4, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, marginBottom: 8 }}><Icon name={icon} size={22} /></View>
            <Text style={{ fontFamily: SERIF, fontSize: 16, fontWeight: '600', color: c.ink }}>{t(l)}</Text>
            <Text style={{ fontSize: 12, color: c.soft, marginTop: 2 }} numberOfLines={2}>{t(d)}</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

/** 出生地：可直接输入任何地名；常用城市自动带出经度与时区，列表外的地方手动填经度，或用手机定位 */
function BirthPlace({ f, setF }: { f: any; setF: (x: any) => void }) {
  const { c, t } = useApp();
  const [focus, setFocus] = useState(false);
  const [msg, setMsg] = useState('');
  const sugg = focus && f.city ? searchPlaces(f.city, 6).filter((p) => p.name !== f.city) : [];
  const pick = (p: Place) => { setF({ ...f, city: p.name, lon: String(p.lon), tz: p.tz }); setFocus(false); };
  const tzs = TIMEZONE_OPTIONS.some(([v]) => v === f.tz) ? TIMEZONE_OPTIONS : [[f.tz, f.tz] as [string, string], ...TIMEZONE_OPTIONS];
  const locate = async () => {
    setMsg('');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) { setMsg(t('没有定位权限，请手动填写经度')); return; }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || f.tz;
      setF({ ...f, lon: String(Math.round(pos.coords.longitude * 100) / 100), tz });
      setMsg(t('已按当前位置填写经度（适用于在本地出生的情况）'));
    } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <View>
      <Field label="出生地" value={f.city} placeholder={t('输入城市或地名，如：潮州、槟城、Vancouver')} maxLength={60}
        onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 200)}
        onChangeText={(v) => { const p = findPlace(v); setF({ ...f, city: v, ...(p ? { lon: String(p.lon), tz: p.tz } : {}) }); }} />
      {sugg.length > 0 && (
        <View style={[styles.row, { marginTop: -4, marginBottom: 6 }]}>
          {sugg.map((p) => (
            <Pressable key={p.name} onPress={() => pick(p)} style={{ borderWidth: 1, borderColor: c.line, borderRadius: 3, paddingHorizontal: 8, paddingVertical: 4, marginRight: 6, marginBottom: 6 }}>
              <Text style={{ color: c.blue }}>{t(p.name)}<Text style={{ color: c.soft, fontSize: 12 }}>{p.en ? ` ${p.en}` : ''} {p.lon > 0 ? 'E' : 'W'}{Math.abs(p.lon)}°</Text></Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={[styles.row, { alignItems: 'flex-end' }]}>
        <View style={{ flex: 1, marginRight: 6 }}><Field label="经度（东经为正，西经为负）" keyboardType="numbers-and-punctuation" value={f.lon} onChangeText={(v) => setF({ ...f, lon: v })} placeholder={t('如 113.26')} /></View>
        <Btn small title="用手机定位" onPress={locate} />
      </View>
      <Choice label="时区" value={f.tz} options={tzs.map(([v, l]) => ({ v, l: t(l) }))} onChange={(v) => setF({ ...f, tz: v })} />
      <P small soft>{t('经度用于真太阳时校正（每差 1° 约差 4 分钟）。列表里没有的地方，直接输入地名并填写经度即可；不填经度则按时区标准时间排盘。')}</P>
      {!!msg && <P small soft>{msg}</P>}
    </View>
  );
}

export function ProfilesScreen({ route }: any) {
  const { t, profiles, refreshProfiles } = useApp();
  const [editing, setEditing] = useState<any>(route?.params?.create ? {} : null);
  const [f, setF] = useState<any>({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!editing) return;
    const b = editing.birth || {};
    setF({ name: editing.name || '', relation: editing.relation || '本人', gender: editing.gender || 'male', calendar: b.calendar || 'solar', y: String(b.year || ''), m: String(b.month || ''), d: String(b.day || ''), time: b.hour !== undefined && !b.hourUnknown ? `${b.hour}:${String(b.minute || 0).padStart(2, '0')}` : '', timeMode: typeof b.shichen === 'number' ? 'shichen' : b.hourUnknown ? 'unknown' : 'exact', shichen: typeof b.shichen === 'number' ? String(b.shichen) : '', city: b.placeName || '', lon: b.longitude === undefined || b.longitude === null ? '' : String(b.longitude), tz: b.timezone || 'Asia/Shanghai', leap: !!b.leap, consent: !!editing.id });
  }, [editing]);
  const save = async () => {
    setErr('');
    if (f.relation !== '本人' && !f.consent) { setErr(t('为他人建档前，请确认已获得对方同意')); return; }
    const lon = String(f.lon ?? '').trim() === '' ? undefined : Number(f.lon);
    if (lon !== undefined && !(lon >= -180 && lon <= 180)) { setErr(t('经度应在 -180 到 180 之间')); return; }
    const [hh, mm] = f.timeMode === 'exact' && f.time ? f.time.split(':').map(Number) : [undefined, undefined];
    const body = { name: f.name, relation: f.relation, gender: f.gender, birth: { calendar: f.calendar, year: Number(f.y), month: Number(f.m), day: Number(f.d), leap: f.leap, hour: hh, minute: mm, hourUnknown: f.timeMode === 'unknown' || (f.timeMode === 'exact' && !f.time), shichen: f.timeMode === 'shichen' && f.shichen !== '' ? Number(f.shichen) : undefined, timezone: f.tz || 'Asia/Shanghai', longitude: lon, placeName: String(f.city || '').trim() || undefined } };
    try { if (editing.id) await api.put(`/api/profiles/${editing.id}`, body); else await api.post('/api/profiles', body); await refreshProfiles(); setEditing(null); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Screen title="档案" sub="命主信息">
      {editing ? (
        <Card>
          <Field label="称呼" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={30} />
          <Choice label="关系" value={f.relation} options={['本人', '伴侣', '子女', '父母', '亲友', '客户'].map((x) => ({ v: x, l: t(x) }))} onChange={(v) => setF({ ...f, relation: v })} />
          <Seg value={f.gender || 'male'} options={[['male', '男'], ['female', '女']]} onChange={(v) => setF({ ...f, gender: v })} />
          <Seg value={f.calendar || 'solar'} options={[['solar', '公历'], ['lunar', '农历']]} onChange={(v) => setF({ ...f, calendar: v })} />
          <View style={{ flexDirection: 'row' }}>
            {[['y', '年份'], ['m', '月份'], ['d', '日期']].map(([k, l]) => <View key={k} style={{ flex: 1, marginRight: 6 }}><Field label={l} keyboardType="number-pad" value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} /></View>)}
          </View>
          {f.calendar === 'lunar' && <Choice label="闰月" value={f.leap ? '1' : '0'} options={[{ v: '0', l: t('否') }, { v: '1', l: t('是') }]} onChange={(v) => setF({ ...f, leap: v === '1' })} />}
          <Seg value={f.timeMode || 'exact'} options={[['exact', '精确时间'], ['shichen', '选择时段'], ['unknown', '时辰不详']]} onChange={(v) => setF({ ...f, timeMode: v })} />
          {(f.timeMode || 'exact') === 'exact' && <Field label="出生时间" placeholder="HH:MM" value={f.time} onChangeText={(v) => setF({ ...f, time: v })} />}
          {f.timeMode === 'shichen' && <Choice label="时段" value={f.shichen} options={SHICHEN_OPTIONS.map((o, i) => ({ v: String(i), l: t(o) }))} onChange={(v) => setF({ ...f, shichen: v })} />}
          <BirthPlace f={f} setF={setF} />
          {f.relation !== '本人' && <Choice label="我已获得对方同意保存其出生信息" value={f.consent ? '1' : '0'} options={[{ v: '1', l: t('是') }, { v: '0', l: t('否') }]} onChange={(v) => setF({ ...f, consent: v === '1' })} />}
          <Err msg={err} />
          <View style={styles.row}><Btn primary title={editing.id ? '保存档案' : '创建档案'} onPress={save} /><Btn title="取消" onPress={() => setEditing(null)} /></View>
        </Card>
      ) : <Btn primary title="新建档案" onPress={() => setEditing({})} />}
      {profiles.map((p) => (
        <Card key={p.id}>
          <H>{p.name} <Text style={{ fontSize: 13 }}>{t(p.relation)}</Text></H>
          <P small soft>{p.birth.calendar === 'lunar' ? t('农历') : t('公历')} {p.birth.year}-{p.birth.month}-{p.birth.day} {typeof p.birth.shichen === 'number' ? t(SHICHEN_OPTIONS[p.birth.shichen]) : p.birth.hourUnknown ? t('时辰不详') : `${p.birth.hour}:${String(p.birth.minute || 0).padStart(2, '0')}`} {p.birth.placeName || ''}</P>
          <View style={styles.row}><Btn small title="编辑" onPress={() => setEditing(p)} /><Btn small title="删除" onPress={() => Alert.alert(t('删除'), p.name, [{ text: t('取消') }, { text: t('删除'), style: 'destructive', onPress: async () => { await api.del(`/api/profiles/${p.id}`); refreshProfiles(); } }])} /></View>
        </Card>
      ))}
    </Screen>
  );
}

export function HehunScreen() {
  const { c, t } = useApp();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [mode, setMode] = useState<'auto' | 'couple' | 'partner'>('auto');
  const [rec, setRec] = useState<any>(null);
  const [err, setErr] = useState('');
  const run = async () => { setErr(''); try { setRec(await api.post('/api/hehun', { profileA: a, profileB: b, mode: mode === 'auto' ? undefined : mode })); } catch (e) { setErr((e as Error).message); } };
  const r = rec?.result;
  return (
    <Screen title="合婚" sub="合婚 · 配对">
      <Seg value={mode} options={[['auto', '自动'], ['couple', '伴侣配对'], ['partner', '合作配对']]} onChange={setMode} />
      <ProfileSelect label="一方" value={a} onChange={setA} />
      <ProfileSelect label="另一方" value={b} onChange={setB} filter={(p) => p.id !== a} />
      <Btn primary title="开始配对" onPress={run} disabled={!a || !b} />
      <Err msg={err} />
      {r && <>
        <Card>
          <View style={styles.row}><Text style={{ fontFamily: SERIF, fontSize: 28 }}>{r.total}</Text><P soft> / 100 · {r.level}</P><Ask anchor={{ kind: 'hehun', refId: rec.id, itemKey: 'total', label: '合婚总评', value: `${r.total}分，${r.level}` }} /></View>
          {r.items.map((i: any) => <View key={i.key} style={[styles.row, { marginTop: 6 }]}><P small style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{i.title} {i.score}/{i.max}　</Text>{i.detail}{i.basis ? <Text style={{ color: c.soft }}>{`\n${t('依据')}：${i.basis}`}</Text> : null}</P><Ask anchor={{ kind: 'hehun', refId: rec.id, itemKey: i.key, label: i.title, value: i.detail, basis: i.basis }} /></View>)}
          {r.advice.map((x: string) => <P key={x} small soft>· {x}</P>)}
        </Card>
        {r.years && (r.years.good.length > 0 || r.years.avoid.length > 0) && (
          <Card>
            <H>{r.mode === 'partner' ? t('宜启动合作的年份') : t('宜成婚的年份')}</H>
            {r.years.good.map((y: any) => <P key={y.year} small><Text style={{ color: c.gold, fontWeight: '700' }}>{y.year} {y.ganzhi} {t('宜')}　</Text>{y.reasons.filter((x: string) => !/冲/.test(x)).join('；')}</P>)}
            {r.years.avoid.map((y: any) => <P key={y.year} small><Text style={{ color: c.red, fontWeight: '700' }}>{y.year} {y.ganzhi} {t('避')}　</Text>{y.reasons.filter((x: string) => /冲/.test(x)).join('；')}</P>)}
            <P small soft>{t('以流年红鸾天喜星动、合夫妻宫、配偶星透出为宜，冲夫妻宫、冲太岁为忌。确定年份后，可到黄历「择日」按两人八字挑选具体日子。')}</P>
          </Card>
        )}
        <InsightCards insight={rec.insight} mk={(itemKey, label, value, basis) => ({ kind: 'hehun', refId: rec.id, itemKey, label, value, basis })} title="相处吉凶" />
        <Reading kind="hehun" refId={rec.id} label="合婚报告" />
      </>}
    </Screen>
  );
}

const COMPOUND_M = ['欧阳', '司马', '上官', '诸葛', '东方', '皇甫', '尉迟', '公孙', '慕容', '长孙', '宇文', '司徒', '夏侯', '轩辕', '令狐', '钟离', '端木', '独孤', '南宫', '西门', '百里', '呼延', '澹台', '濮阳', '淳于', '单于', '赫连', '拓跋', '万俟', '司空'];
const splitM = (v: string) => { const a = [...v]; const n = a.length >= 3 && COMPOUND_M.includes(a.slice(0, 2).join('')) ? 2 : 1; return { surname: a.slice(0, n).join(''), given: a.slice(n).join('') }; };
export function NamingScreen() {
  const { c, t } = useApp();
  const [surname, setSurname] = useState('');
  const [current, setCurrent] = useState('');
  const [pid, setPid] = useState('');
  const [len, setLen] = useState<'1' | '2'>('2');
  const [gen, setGen] = useState('');
  const [genPos, setGenPos] = useState<'1' | '2'>('1');
  const [prefer, setPrefer] = useState('');
  const [avoid, setAvoid] = useState('');
  const [rec, setRec] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'baby' | 'rename' | 'eval' | 'brand' | 'english'>('baby');
  const [ev, setEv] = useState({ surname: '', given: '', pid: '', strokes: '' });
  const [evr, setEvr] = useState<any>(null);
  const run = async () => {
    setErr(''); setBusy(true);
    try { setRec(await api.post('/api/naming', { surname, profileId: pid, length: Number(len), currentName: mode === 'rename' ? current : undefined, generationChar: gen || undefined, generationPos: Number(genPos), preferChars: prefer || undefined, avoidChars: avoid || undefined })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const evaluate = async () => {
    setErr(''); setBusy(true); setEvr(null);
    try { setEvr(await api.post('/api/naming/evaluate', { surname: ev.surname, given: ev.given, profileId: ev.pid || undefined, givenStrokes: ev.strokes || undefined })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const seg = <Seg value={mode} options={[['baby', '起名'], ['rename', '改名'], ['eval', '测名'], ['brand', '店铺'], ['english', '英文名']]} onChange={(m) => { setMode(m); setErr(''); }} />;
  if (mode === 'brand' || mode === 'english') return <Screen title="起名" sub="八字 · 五格 · 音律">{seg}{mode === 'brand' ? <BrandNaming /> : <EnglishNaming />}</Screen>;
  if (mode === 'eval') return (
    <Screen title="起名" sub="八字 · 五格 · 音律">
      {seg}
      <Card>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ width: 110, marginRight: 8 }}><Field label="姓" value={ev.surname} onChangeText={(v) => { const s = v.replace(/\s+/g, ''); if ([...s].length >= 3) { const x = splitM(s); setEv({ ...ev, ...x }); } else setEv({ ...ev, surname: s }); }} placeholder={t('如：张、欧阳')} /></View>
          <View style={{ flex: 1 }}><Field label="名" value={ev.given} onChangeText={(v) => setEv({ ...ev, given: v.replace(/\s+/g, '') })} placeholder={t('如：子涵')} /></View>
        </View>
        <CharPeekM text={ev.surname + ev.given} surname={ev.surname} />
        <ProfileSelect label="对应档案（可选，用于八字补益）" value={ev.pid} onChange={(v) => setEv({ ...ev, pid: v })} />
        <Field label="名各字康熙笔画（可选，字库不对时填）" value={ev.strokes} onChangeText={(v) => setEv({ ...ev, strokes: v })} placeholder="3,12" />
        <Btn primary title={busy ? '测评中…' : '测评'} onPress={evaluate} disabled={!ev.surname || !ev.given || busy} />
        <P small soft>{t('姓与名分开填：复姓（欧阳、司马等）或两家合姓都填在「姓」里。只填姓栏时会自动拆分。')}</P>
      </Card>
      <Err msg={err} />
      {evr && <NameReportM r={evr} refId="" />}
    </Screen>
  );
  const rename = mode === 'rename';
  return (
    <Screen title="起名" sub="八字 · 五格 · 音律">
      {seg}
      <Card>
        {rename && <Field label="现在的名字（全名）" value={current} onChangeText={(v) => { const x = v.trim(); setCurrent(x); if (!surname && x) setSurname(splitM(x).surname); }} />}
        <Field label="姓" value={surname} onChangeText={(v) => setSurname(v.trim())} maxLength={4} placeholder={t('如：欧阳')} />
        <CharPeekM text={surname} surname={surname} />
        <ProfileSelect label={rename ? '改名人的档案' : '按谁的八字起名'} value={pid} onChange={setPid} />
        <Seg value={len} options={[['2', '双名'], ['1', '单名']]} onChange={setLen} />
        <View style={{ flexDirection: 'row' }}>
          <View style={{ width: 90, marginRight: 8 }}><Field label="字辈" value={gen} onChangeText={(v) => setGen(v.trim().slice(0, 1))} /></View>
          {!!gen && <View style={{ flex: 1 }}><Seg value={genPos} options={[['1', '第一个字'], ['2', '第二个字']]} onChange={setGenPos} /></View>}
        </View>
        <Field label="偏好用字" value={prefer} onChangeText={setPrefer} placeholder={t('如：宇 安')} />
        <Field label="避开的字" value={avoid} onChangeText={setAvoid} placeholder={t('如长辈名字用字')} />
        <Btn primary title={busy ? '生成中…' : rename ? '测评现名并推荐新名' : '生成名字'} onPress={run} disabled={busy || !surname || !pid || (rename && !current)} />
      </Card>
      <Err msg={err} />
      {rec && <>
        <P small soft>{rec.result.yongshen.summary}</P>
        {rec.result.current && <><H>{t('现名测评')}</H><NameReportM r={rec.result.current} refId={rec.id} /></>}
        {rec.result.combos?.length > 0 && <P small soft>{t('此姓的吉祥笔画组合')}：{rec.result.combos.map((x: any) => x.strokes.join('+')).join('、')}</P>}
        {rec.result.names.map((n: any) => (
          <Card key={n.name}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text style={{ fontFamily: SERIF, fontSize: 24, fontWeight: '700', color: c.ink }}>{n.name}</Text>
              <View style={styles.row}>
                <P>{n.score}{n.report?.grade ? ` ${n.report.grade}` : ''}</P>
                {rec.result.current && <Text style={{ color: n.score > rec.result.current.score ? c.gold : c.soft, marginLeft: 6 }}>{n.score > rec.result.current.score ? '+' : ''}{n.score - rec.result.current.score}</Text>}
                <Ask anchor={{ kind: 'naming', refId: rec.id, itemKey: `name:${n.name}`, label: n.name, value: `${n.score}分`, basis: n.reasons.join('；') }} />
              </View>
            </View>
            <P small soft>{n.chars.map((ch: any) => `${ch.char}（${ch.mark || `${ch.pinyin}${ch.tone}`}·${ch.element}·${ch.strokes}${t('画')}）${ch.meaning || ''}`).join('\n')}</P>
            <P small>{t('人格')}{n.wuge.ren}{n.wuge.info ? `·${n.wuge.info.ren.title}` : ''}{n.wuge.luck.ren} · {t('总格')}{n.wuge.zong}{n.wuge.luck.zong} · {t('三才')}{n.wuge.sancai.luck}</P>
            {n.report?.notes?.yinlv?.filter((x: any) => x.tone === 'bad').map((x: any, i: number) => <P key={i} small style={{ color: c.red }}>{x.text}</P>)}
          </Card>
        ))}
        <Reading kind="naming" refId={rec.id} label="名字点评" />
      </>}
    </Screen>
  );
}

async function pickImage(fromCamera: boolean, front = false) {
  const perm = fromCamera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('没有相机或相册权限，请在系统设置中开启');
  const r = fromCamera
    ? await ImagePicker.launchCameraAsync({ quality: 0.8, cameraType: front ? ImagePicker.CameraType.front : ImagePicker.CameraType.back })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (r.canceled) return null;
  const m = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 1280 } }], { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return { uri: m.uri, dataUrl: `data:image/jpeg;base64,${m.base64}` };
}

export function FengshuiScreen() {
  const { c, t } = useApp();
  const [deg, setDeg] = useState(180);
  const [live, setLive] = useState(false);
  const [pid, setPid] = useState('');
  const [rooms, setRooms] = useState<{ name: string; palace: string }[]>([]);
  const [rec, setRec] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ar, setAr] = useState<'' | 'facing' | 'site'>('');
  const [obs, setObs] = useState<string[]>([]);
  const [shaQi, setShaQi] = useState<{ type: string; detail: string }[]>([]);
  const site = async (s: MShot) => {
    setErr(''); setBusy(true);
    try {
      const where = `${MOUNTAINS[Math.round(s.deg / 15) % 24]}方（${Math.round(s.deg)}°）`;
      const a = await api.post('/api/assets', { purpose: 'site', dataUrl: s.dataUrl });
      const v = await api.post('/api/ai/vision', { kind: 'site', assetId: a.id, hint: `照片朝${where}拍摄` });
      setObs((o) => [...o, ...(v.observations || []).map((x: string) => `${where}：${x}`)]);
      setShaQi((q) => [...q, ...(v.shaQi || []).map((x: any) => ({ type: x.type, detail: `${x.detail || ''}（位于${where}）` }))]);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  // 手机罗盘：系统罗盘 + 陀螺仪融合
  const hd = useLiveCompass(live, setDeg, (m) => { setErr(t(m)); setLive(false); });
  const upload = async (camera: boolean) => {
    setErr(''); setBusy(true);
    try {
      const img = await pickImage(camera);
      if (img) {
        const a = await api.post('/api/assets', { purpose: 'floorplan', dataUrl: img.dataUrl });
        const v = await api.post('/api/ai/vision', { kind: 'floorplan', assetId: a.id });
        setRooms(v.rooms || []);
      }
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const run = async () => { setErr(''); try { setLive(false); setRec(await api.post('/api/fengshui', { facingDeg: deg, profileId: pid || undefined, rooms, shaQi, observations: obs, year: new Date().getFullYear() })); } catch (e) { setErr((e as Error).message); } };
  const r = rec?.result;
  return (
    <Screen title="阳宅风水" sub="住宅 · 办公 · 店铺">
      <Card>
        <LuopanView deg={deg} onChange={setDeg} />
        <P small soft style={{ textAlign: 'center', marginVertical: 6 }}>{t('手机平放、远离金属和电器，站在屋内面向大门（或主要采光面）方向。读数以磁北为准，与传统罗盘一致。')}</P>
        <View style={[styles.row, { justifyContent: 'center' }]}>
          <Btn primary={!live} title={live ? '停止读取罗盘' : '使用手机罗盘'} onPress={() => setLive(!live)} />
          <Btn title="实景罗盘" onPress={() => { setLive(false); setAr('facing'); }} />
        </View>
        {live && <P small soft style={{ textAlign: 'center' }}>{sensorLine(hd, t)}</P>}
        <Field label="朝向（度，0 为正北）" keyboardType="decimal-pad" value={String(deg)} onChangeText={(v) => setDeg(Number(v) || 0)} />
      </Card>
      <ArCompassModal visible={!!ar} initial={deg} facingRef={ar === 'site' ? deg : undefined} slot={ar === 'site' ? { key: 'site', label: '室外环境与形煞', tip: '对准路冲、尖角、高压线等，照片会记下方位' } : undefined}
        onUse={ar === 'facing' ? setDeg : undefined} onCapture={ar === 'site' ? site : undefined} onClose={() => setAr('')} />
      <View style={styles.row}><Btn title="上传户型图" onPress={() => upload(false)} /><Btn title="拍户型图" onPress={() => upload(true)} /><Btn title="实景罗盘拍外景" onPress={() => setAr('site')} /></View>
      {(obs.length > 0 || shaQi.length > 0) && (
        <Card>
          <H>{t('识别到的环境')}</H>
          {obs.map((o, i) => <P key={`o${i}`} small>· {o}</P>)}
          {shaQi.map((q, i) => <View key={`s${i}`} style={styles.row}><P small style={{ flex: 1, color: c.red }}>{q.type} {q.detail}</P><Btn small title="不对，删除" onPress={() => setShaQi(shaQi.filter((_, j) => j !== i))} /></View>)}
        </Card>
      )}
      {busy && <Loading />}
      {rooms.map((rm, i) => <View key={i} style={styles.row}><P small>{rm.name}：{rm.palace}</P><Btn small title="删除" onPress={() => setRooms(rooms.filter((_, j) => j !== i))} /></View>)}
      <ProfileSelect label="宅主（算命卦）" value={pid} onChange={setPid} />
      <Btn primary title="开始分析" onPress={run} />
      <Err msg={err} />
      {r && <>
        <Card>
          <H>{r.bazhai.houseGua} · {r.flyingStars.periodName} · {r.flyingStars.pattern}</H>
          {r.flyingStars.patterns?.map((p: any) => <P key={p.name} small style={{ color: p.tone === 'good' ? c.gold : c.red }}>{p.name}：{p.text}</P>)}
          {r.bazhai.match && <P small>{r.bazhai.match}</P>}
          {r.bazhai.directions.map((d: any) => <View key={d.palace} style={styles.row}><P small style={{ flex: 1, color: d.luck.includes('吉') ? c.gold : c.ink }}>{t(d.direction)} {d.star}（{d.luck}）{d.personalStar ? ` / ${d.personalStar}` : ''}</P><Ask anchor={{ kind: 'fengshui', refId: rec.id, itemKey: `bazhai:${d.palace}`, label: `${d.direction}${d.star}`, value: d.desc }} /></View>)}
          {r.flyingStars.annualAlerts?.length > 0 && <View style={{ marginVertical: 6 }}><Text style={{ fontWeight: '700', color: c.red }}>{t('今年需留意')}</Text>{r.flyingStars.annualAlerts.map((x: string) => <P key={x} small>· {x}</P>)}</View>}
          {r.flyingStars.chart.map((p: any) => (
            <View key={p.palace} style={{ marginTop: 6 }}>
              <P small><Text style={{ fontWeight: '700', color: p.advice?.level === '注意' ? c.red : c.ink }}>{t(p.direction)}{p.advice ? ` · ${t(p.advice.level)}` : ''}</Text>　{t('运星')}{p.yun} {t('山星')}{p.shan} {t('向星')}{p.xiang}{p.annual ? ` ${t('年星')}${p.annual}` : ''}</P>
              {p.advice?.tips.map((x: string) => <P key={x} small soft>· {x}</P>)}
            </View>
          ))}
        </Card>
        <InsightCards insight={rec.insight} mk={(itemKey, label, value, basis) => ({ kind: 'fengshui', refId: rec.id, itemKey, label, value, basis })} />
        <Reading kind="fengshui" refId={rec.id} label="风水分析与布局建议" />
      </>}
    </Screen>
  );
}

export function XiangScreen() {
  const { c, t, config } = useApp();
  const [kind, setKind] = useState<'palm' | 'face'>('palm');
  const [consent, setConsent] = useState(false);
  const [features, setFeatures] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState('');
  const [rec, setRec] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const defs: any[] = (kind === 'palm' ? config?.palmFeatures : config?.faceFeatures) || [];
  const shoot = async (camera: boolean) => {
    setErr(''); setBusy(true);
    try {
      const img = await pickImage(camera, kind === 'face');
      if (img) {
        setPreview(img.uri);
        const a = await api.post('/api/assets', { purpose: kind, dataUrl: img.dataUrl, consent: true });
        const v = await api.post('/api/ai/vision', { kind, assetId: a.id });
        setFeatures(v.features || {});
      }
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const run = async () => { setErr(''); try { setRec(await api.post('/api/xiangxue', { kind, features })); } catch (e) { setErr((e as Error).message); } };
  return (
    <Screen title="相学" sub="手相 · 面相">
      <Seg value={kind} options={[['palm', '手相'], ['face', '面相']]} onChange={(k) => { setKind(k); setFeatures({}); setRec(null); }} />
      <Card>
        <P small soft>{kind === 'palm' ? t('手掌自然张开、掌心朝向镜头，光线均匀，掌纹清晰可见。') : t('正脸、素颜或淡妆、光线均匀，不戴帽子和眼镜。')}</P>
        <Pressable onPress={() => setConsent(!consent)} style={[styles.row, { marginVertical: 8 }]} accessibilityRole="checkbox" accessibilityState={{ checked: consent }}>
          <Text style={{ color: c.blue, marginRight: 6 }}>{consent ? '☑' : '☐'}</Text>
          <Text style={{ flex: 1, color: c.ink, fontSize: 13 }}>{t('我同意上传本人（或已获同意者）的{x}照片用于特征识别；照片分析后立即删除，不用于模型训练，也不做身份识别。', { x: kind === 'palm' ? t('手掌') : t('面部') })}</Text>
        </Pressable>
        <View style={styles.row}><Btn title="拍照" disabled={!consent} onPress={() => shoot(true)} /><Btn title="从相册选择" disabled={!consent} onPress={() => shoot(false)} /></View>
        {!!preview && <Image source={{ uri: preview }} style={{ width: 120, height: 120, borderRadius: 4 }} />}
        {busy && <Loading />}
      </Card>
      {defs.map((d) => <Choice key={d.key} label={d.label} value={features[d.key] || ''} options={[{ v: '', l: t('不确定 / 跳过') }, ...d.options.map((o: any) => ({ v: o.value, l: o.label }))]} onChange={(v) => setFeatures({ ...features, [d.key]: v })} />)}
      <Btn primary title="生成解读" onPress={run} disabled={!Object.values(features).some(Boolean)} />
      <Err msg={err} />
      {rec && <>
        <Card>{rec.result.items.map((i: any) => <View key={i.key} style={[styles.row, { marginBottom: 6 }]}><P small style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{i.label}（{i.value}）</Text>{i.reading}</P><Ask anchor={{ kind: 'xiangxue', refId: rec.id, itemKey: i.key, label: `${i.label}：${i.value}`, value: i.reading }} /></View>)}<P small soft>{rec.result.disclaimer}</P></Card>
        <InsightCards insight={rec.insight} mk={(itemKey, label, value, basis) => ({ kind: 'xiangxue', refId: rec.id, itemKey, label, value, basis })} title="优势与需留意" />
        <Reading kind="xiangxue" refId={rec.id} label={kind === 'palm' ? '手相解读' : '面相解读'} />
      </>}
    </Screen>
  );
}

const KIND_LABEL: Record<string, string> = { liuyao: '六爻', meihua: '梅花易数', hehun: '合婚', naming: '起名', fengshui: '阳宅风水', yinzhai: '阴宅风水', haoma: '号码吉凶', xiangxue: '相学', qimen: '奇门遁甲', liuren: '大六壬' };

export function RecordsScreen({ navigation }: any) {
  const { t } = useApp();
  const { data, loading, reload } = useLoad(() => api.get('/api/records'), []);
  return (
    <Screen title="记录" sub="卦例 · 报告 · 批注">
      {loading && <Loading />}
      {data && !data.length && <P soft>{t('还没有记录。起卦、合婚、起名、风水和相学的结果都会保存在这里。')}</P>}
      {(data || []).map((r: any) => (
        <Pressable key={r.id} onPress={() => navigation.navigate(['liuyao', 'meihua'].includes(r.kind) ? 'DivineResult' : 'Record', { id: r.id })}
          onLongPress={() => Alert.alert(t('删除'), r.title, [{ text: t('取消') }, { text: t('删除'), style: 'destructive', onPress: async () => { await api.del(`/api/records/${r.id}`); reload(); } }])}>
          <Card><P>{r.title}</P><P small soft>{new Date(r.createdAt).toLocaleString()} · {t(KIND_LABEL[r.kind] || r.kind)}{r.feedback ? ` · ${r.feedback}` : ''}</P></Card>
        </Pressable>
      ))}
      {!!data?.length && <P small soft>{t('长按一条记录可以删除。')}</P>}
    </Screen>
  );
}

/** 记录详情（通用）：吉凶一览、推演过程、规避方案与 AI 解读 */
export function RecordScreen({ route }: any) {
  const { t } = useApp();
  const id = route.params.id;
  const { data, error, loading } = useLoad(() => api.get(`/api/records/${id}`), [id]);
  if (loading) return <Screen title="记录"><Loading /></Screen>;
  if (error || !data) return <Screen title="记录"><Err msg={error} /></Screen>;
  return (
    <Screen title={KIND_LABEL[data.kind] || '记录'} sub={data.title}>
      {!!data.input?.question && <P soft>{t('所问')}：{data.input.question}</P>}
      {data.kind === 'yinzhai' && data.result?.photos?.length > 0 && <Card><H>{t('实景照片')}</H><YinPhotoWallM photos={data.result.photos} /></Card>}
      {data.insight && <InsightCards insight={data.insight} mk={(itemKey, label, value, basis) => ({ kind: data.kind, refId: id, itemKey, label, value, basis })} />}
      <Reading kind={data.kind} refId={id} label="AI 解读" />
    </Screen>
  );
}

/** 「我的」里显示的版本号，取自 app.json，用来确认手机上装的是不是新包 */
const APP_VERSION = `v${Constants.expoConfig?.version || '?'}`;

export function MeScreen() {
  const { t, lang, setLang, user, refreshUser, refreshProfiles } = useApp();
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const submit = async () => {
    setErr('');
    try { if (mode === 'login') await api.login(email, pw); else await api.register(email, pw); await refreshUser(); await refreshProfiles(); } catch (e) { setErr((e as Error).message); }
  };
  if (MODE === 'local') return (
    <Screen title="我的" sub="本机模式 · 设置">
      <Card>
        <H>{t('语言')}</H>
        <Seg value={lang} options={(Object.keys(LANG_LABEL) as Lang[]).map((l) => [l, LANG_LABEL[l]] as [Lang, string])} onChange={setLang} />
        <P small soft style={{ marginTop: 6 }}>{t('版本')} {APP_VERSION}</P>
      </Card>
      <MyModelCard />
      <ReminderCard />
      <LocalDataCard />
    </Screen>
  );
  return (
    <Screen title="我的" sub="账户 · 设置">
      <Card>
        <H>{t('语言')}</H>
        <Seg value={lang} options={(Object.keys(LANG_LABEL) as Lang[]).map((l) => [l, LANG_LABEL[l]] as [Lang, string])} onChange={setLang} />
        <P small soft style={{ marginTop: 6 }}>{t('版本')} {APP_VERSION}</P>
      </Card>
      <Card>
        <H>{t('账户')}</H>
        {user && !user.isGuest ? <>
          <P>{user.email}</P>
          <Btn title="退出登录" onPress={async () => { await api.logout(); await refreshUser(); await refreshProfiles(); }} />
        </> : <>
          <P small soft>{t('当前为游客身份，数据只保存在这台设备对应的游客账号里。注册后可在手机和网页间同步，AI 次数也更多。')}</P>
          <Seg value={mode} options={[['register', '注册'], ['login', '登录']]} onChange={setMode} />
          <Field label="邮箱" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <Field label="密码" secureTextEntry value={pw} onChangeText={setPw} />
          <Btn primary title={mode === 'login' ? '登录' : '注册'} onPress={submit} />
          <Err msg={err} />
        </>}
      </Card>
      <MyModelCard />
      <ReminderCard />
      <Card>
        <H>{t('隐私与数据')}</H>
        <P small>{t('出生信息加密保存；手相面相照片分析后立即删除；其他图片默认保留 30 天后自动删除。')}</P>
        <Btn title="注销账号并删除全部数据" onPress={() => Alert.alert(t('注销账号并删除全部数据'), t('注销账号会永久删除全部档案、记录、对话和图片，且无法恢复。确定注销？'), [{ text: t('取消') }, { text: t('删除'), style: 'destructive', onPress: async () => { await api.del('/api/me'); await api.logout().catch(() => {}); await refreshUser(); await refreshProfiles(); } }])} />
      </Card>
    </Screen>
  );
}

/** 本机模式：数据只在这台手机上，提供备份、恢复与清空 */
function LocalDataCard() {
  const { t, refreshProfiles, refreshUser } = useApp();
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const run = (fn: () => Promise<void>) => async () => { setMsg(''); setErr(''); try { await fn(); } catch (e) { setErr((e as Error).message); } };
  const exportData = run(async () => {
    const json = await localBackend!.exportData();
    const file = `${FileSystem.cacheDirectory}guanyi-backup-${new Date().toISOString().slice(0, 10)}.json`;
    await FileSystem.writeAsStringAsync(file, json);
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file, { mimeType: 'application/json', dialogTitle: t('导出备份') });
    setMsg(t('备份已导出。可存到「文件」、网盘或发给自己。'));
  });
  const importData = run(async () => {
    const pick = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (pick.canceled || !pick.assets?.[0]) return;
    const text = await FileSystem.readAsStringAsync(pick.assets[0].uri);
    await new Promise<void>((resolve, reject) => Alert.alert(t('从备份恢复'), t('恢复会覆盖这台手机上现有的档案和记录，确定继续？'), [{ text: t('取消'), onPress: () => reject(new Error(t('已取消'))) }, { text: t('恢复'), style: 'destructive', onPress: () => resolve() }]));
    const r = await localBackend!.importData(text);
    await refreshProfiles();
    setMsg(`${t('已恢复')}：${r.profiles} ${t('份档案')}，${r.records} ${t('条记录')}`);
  });
  const clear = () => Alert.alert(t('清空本机数据'), t('会删除这台手机上的全部档案、记录、对话和模型设置，且无法恢复。建议先导出备份。确定清空？'), [{ text: t('取消') }, { text: t('删除'), style: 'destructive', onPress: run(async () => { await api.del('/api/me'); await refreshUser(); await refreshProfiles(); setMsg(t('已清空')); }) }]);
  return (
    <Card>
      <H>{t('本机数据')}</H>
      <P small soft>{t('当前为本机模式：不需要登录，也不经过任何服务器。档案、记录和对话只保存在这台手机上；API Key 保存在系统钥匙串；AI 解读由手机直接连接你设置的模型服务商。没有设置模型时使用离线模板。换手机前请先导出备份。')}</P>
      <View style={styles.row}>
        <Btn title="导出备份" onPress={exportData} />
        <Btn title="从备份恢复" onPress={importData} />
        <Btn title="清空本机数据" onPress={clear} />
      </View>
      {!!msg && <P small soft>{msg}</P>}
      <Err msg={err} />
    </Card>
  );
}

export function ZiweiScreen() {
  const { c, t, profiles, ask } = useApp();
  const [pid, setPid] = useState('');
  useEffect(() => { if (!pid && profiles.length) setPid((profiles.find((p) => p.relation === '本人') || profiles[0]).id); }, [profiles, pid]);
  const year = new Date().getFullYear();
  const { data: z, error, loading } = useLoad(() => (pid ? api.get(`/api/profiles/${pid}/ziwei?year=${year}`) : Promise.resolve(null)), [pid]);
  const [topic, setTopic] = useState('overview');
  const [sel, setSel] = useState<number | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0, top: 0, bot: 0 });
  useEffect(() => setSel(null), [pid]);
  const BR = '子丑寅卯辰巳午未申酉戌亥';
  const huaColor = (h: string) => (h.endsWith('禄') ? c.mu : h.endsWith('权') ? c.gold : h.endsWith('科') ? c.blue : c.red);
  const Hua = ({ h, pre }: { h: string; pre?: string }) => <Text style={{ fontSize: 9, color: '#fff', backgroundColor: huaColor(h) }}>{pre ? t(pre) : ''}{h.slice(1)}</Text>;
  // 十二宫方盘：外圈 12 宫，中间 2×2 为命盘信息
  const board = (() => {
    if (!z) return null;
    const selB = sel ?? BR.indexOf(z.mingBranch);
    const selP = z.palaces[selB];
    const cell = (b: string) => {
      const p = z.palaces.find((x: any) => BR[x.branch] === b);
      if (!p) return <View key={b} style={{ flex: 1 }} />;
      const main = p.stars.filter((s: any) => s.type === '主星');
      const other = p.stars.filter((s: any) => s.type !== '主星');
      const isSel = selP?.branch === p.branch;
      const inSf = selP?.sanfang?.includes(p.branch);
      return (
        <Pressable key={b} accessibilityRole="button" accessibilityLabel={`${t(p.name)} ${p.ganzhi}`} accessibilityState={{ selected: isSel }}
          onPress={() => { setSel(p.branch); const tp = z.texts?.topics.find((x: any) => x.palace === p.name); if (tp) setTopic(tp.key); }}
          style={{ flex: 1, minHeight: 112, padding: 3, backgroundColor: isSel ? c.line : p.liunianYear ? c.blue + '2a' : inSf ? c.bg : c.paper, borderWidth: p.name === '命宫' ? 2 : isSel ? 1.5 : 0, borderColor: p.name === '命宫' ? c.red : c.blue, margin: 0.5 }}>
          <View style={{ flex: 1 }}>
            <View style={{ paddingRight: 18 }}>{main.length ? main.map((s: any) => (
              <Text key={s.name} style={{ fontFamily: SERIF, fontSize: 13, fontWeight: '700', color: c.ink }}>
                {s.name}{!!s.brightness && <Text style={{ fontSize: 8, fontWeight: '400', color: c.gold }}>{t(s.brightness)}</Text>}
                {!!s.hua && <Hua h={s.hua} />}{!!s.dxHua && <Hua h={s.dxHua} pre="限" />}{!!s.lnHua && <Hua h={s.lnHua} pre="流" />}
              </Text>
            )) : <Text style={{ fontSize: 11, color: c.soft }}>{t('空宫')}</Text>}</View>
            <Text style={{ fontSize: 10, lineHeight: 13, marginTop: 2 }}>
              {other.map((s: any) => (
                <Text key={s.name} style={{ color: s.type === '煞星' ? c.red : s.type === '吉星' ? c.ink : c.soft }}>
                  {s.name}{!!s.hua && <Hua h={s.hua} />}{!!s.dxHua && <Hua h={s.dxHua} pre="限" />}{!!s.lnHua && <Hua h={s.lnHua} pre="流" />}{' '}
                </Text>
              ))}
            </Text>
            {p.flowStars?.length > 0 && <Text style={{ fontSize: 9, color: c.blue }}>{p.flowStars.map((f: string) => t(f)).join(' ')}</Text>}
          </View>
          <Text style={{ fontSize: 10, color: c.red, fontWeight: '700' }} numberOfLines={1}>
            {t(p.name)}{p.isShen ? `·${t('身')}` : ''}{p.isDaxian ? <Text style={{ color: c.soft, fontWeight: '400' }}> {t('限')}</Text> : null}{p.isXiaoxian ? <Text style={{ color: c.soft, fontWeight: '400' }}> {t('小')}</Text> : null}
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 9, color: c.soft }}>{p.daxian.from}–{p.daxian.to}</Text>
            <Text style={{ fontSize: 9, color: p.liunianYear ? c.blue : c.soft, fontWeight: p.liunianYear ? '700' : '400' }}>{p.ganzhi}</Text>
          </View>
          <Ask small style={{ position: 'absolute', top: 3, right: 3 }} anchor={{ kind: 'ziwei', refId: pid, itemKey: `palace:${p.name}`, label: `${p.name}（${p.ganzhi}）`, value: p.stars.map((s: any) => s.name + (s.hua || '')).join('、') || '空宫', basis: `大限${p.daxian.from}–${p.daxian.to}岁${p.isShen ? '，身宫所在' : ''}${p.liunianYear ? `，${p.liunianYear}年流年命宫` : ''}`, year }} />
        </Pressable>
      );
    };
    const row = (bs: string) => <View style={{ flexDirection: 'row' }}>{[...bs].map(cell)}</View>;
    // 三方四正连线：端点贴着中宫边框（4×4 坐标）；本宫—财帛位—官禄位成三角，本宫—对宫虚线
    const PT: Record<string, [number, number]> = { 巳: [1, 1], 午: [1.5, 1], 未: [2.5, 1], 申: [3, 1], 辰: [1, 1.5], 酉: [3, 1.5], 卯: [1, 2.5], 戌: [3, 2.5], 寅: [1, 3], 丑: [1.5, 3], 子: [2.5, 3], 亥: [3, 3] };
    // 中宫的上下边界按实际行高算（外圈各行高度不一定相等）
    const xs = [0, box.w / 4, box.w / 2, (box.w * 3) / 4, box.w];
    const ys = [0, box.top, (box.top + box.bot) / 2, box.bot, box.h];
    const at = (v: number, arr: number[]) => { const i = Math.floor(v); return i >= 4 ? arr[4] : arr[i] + (v - i) * (arr[i + 1] - arr[i]); };
    const pt = (k: number) => { const [x, y] = PT[BR[(selP.branch + k) % 12]]; return [at(x, xs), at(y, ys)]; };
    const [a, w, g, d] = [pt(0), pt(4), pt(8), pt(6)];
    return (
      <View onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox((b) => ({ ...b, w: width - 2, h: height - 2 })); }}
        style={{ backgroundColor: c.line, borderWidth: 1, borderColor: c.line, marginBottom: 10, position: 'relative' }}>
        {row('巳午未申')}
        <View style={{ flexDirection: 'row' }} onLayout={(e) => { const { y, height } = e.nativeEvent.layout; setBox((b) => ({ ...b, top: y - 1, bot: y - 1 + height })); }}>
          <View style={{ flex: 1 }}>{cell('辰')}{cell('卯')}</View>
          <View style={{ flex: 2, margin: 0.5, backgroundColor: c.paper, padding: 6, justifyContent: 'center', alignItems: 'center' }}>
            <Text style={{ fontFamily: SERIF, fontSize: 18, fontWeight: '700', color: c.ink }}>{z.juName}</Text>
            <Text style={{ fontSize: 11, color: c.ink, textAlign: 'center', marginTop: 2 }}>{z.yearGanzhi}{t('年')} · {t('属')}{z.zodiac} · {z.gender === 'male' ? t('男') : t('女')} · {z.hourBranch}</Text>
            <Text style={{ fontSize: 10, color: c.soft, textAlign: 'center' }}>{z.lunar}</Text>
            <Text style={{ fontSize: 11, color: c.ink, textAlign: 'center', marginTop: 2 }}>{t('命宫')} {z.mingBranch} · {t('身宫')} {t(z.shenPalaceName)}</Text>
            <Text style={{ fontSize: 11, color: c.ink, textAlign: 'center' }}>{t('命主')} {z.mingZhu} · {t('身主')} {z.shenZhu}</Text>
            <Text style={{ fontSize: 11, color: c.ink, textAlign: 'center', marginTop: 2 }}>{t('生年四化')}：{z.sihua.map((s: any) => `${s.star}${s.hua.slice(1)}`).join(' ')}</Text>
            <Ask small style={{ marginVertical: 3 }} anchor={{ kind: 'ziwei', refId: pid, itemKey: 'sihua', label: '生年四化', value: z.sihua.map((s: any) => s.star + s.hua).join('、'), year }} />
            <Text style={{ fontSize: 10, color: c.soft, textAlign: 'center', marginTop: 2 }}>{t('当前大限')}：{z.currentDaxian || '—'}</Text>
            <Text style={{ fontSize: 10, color: c.soft, textAlign: 'center' }}>{year}{t('年流年命宫在')} {z.liunianBranch} · {t('小限在')} {z.xiaoxianBranch}</Text>
          </View>
          <View style={{ flex: 1 }}>{cell('酉')}{cell('戌')}</View>
        </View>
        {row('寅丑子亥')}
        {/* 连线层放最后、外包一层不接收触摸的 View：iOS 上 Svg 自身的 pointerEvents 不可靠，会挡住宫位点击 */}
        {box.w > 0 && box.bot > 0 && (
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: box.w, height: box.h }}>
            <Svg width={box.w} height={box.h}>
              <SvgPolygon points={`${a.join(',')} ${w.join(',')} ${g.join(',')}`} fill="none" stroke={c.blue} strokeWidth={1.5} strokeOpacity={0.75} />
              <SvgLine x1={a[0]} y1={a[1]} x2={d[0]} y2={d[1]} stroke={c.blue} strokeWidth={1.5} strokeOpacity={0.75} strokeDasharray="5 4" />
            </Svg>
          </View>
        )}
      </View>
    );
  })();
  const selPalace = z ? z.palaces[sel ?? BR.indexOf(z.mingBranch)] : null;
  return (
    <Screen title="紫微" sub="紫微斗数">
      <ProfileSelect value={pid} onChange={setPid} />
      {loading && <Loading />}
      <Err msg={error} />
      {z && <>
        {board}
        <View style={{ marginBottom: 8 }}>
          <Btn primary title="就这张命盘自由提问" onPress={() => ask({ kind: 'ziwei', refId: pid, itemKey: 'free', label: '整张紫微盘', value: `${z.juName}，命宫${z.mingBranch}，${z.currentDaxian || ''}`, basis: z.mingSummary, year })} />
          <Btn title="打印 / 存为 PDF" onPress={() => printZiwei(z, year, t, sel ?? undefined).catch((e) => Alert.alert(t('打印 / 存为 PDF'), (e as Error).message))} />
        </View>
        <P small soft style={{ marginBottom: 8 }}>{t('红色边框为命宫，蓝色底为当年流年命宫。点击任一宫位查看释义，浅色底为该宫的三方四正。「限」为大限四化，「流」为流年四化。')}</P>
        {[selPalace].filter(Boolean).map((p: any) => (
          <Card key={p.branch} style={p.name === '命宫' ? { borderColor: c.red } : undefined}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text style={{ fontFamily: SERIF, fontWeight: '700', color: c.red }}>{t(p.name)}{p.isShen ? ` · ${t('身')}` : ''} <Text style={{ color: c.soft, fontWeight: '400' }}>{p.ganzhi} · {p.daxian.from}–{p.daxian.to}</Text></Text>
              <Ask anchor={{ kind: 'ziwei', refId: pid, itemKey: `palace:${p.name}`, label: `${p.name}（${p.ganzhi}）`, value: p.stars.map((s: any) => s.name + (s.hua || '')).join('、') || '空宫', year }} />
            </View>
            <Text style={{ fontFamily: SERIF, fontSize: 17, color: c.ink }}>{p.stars.filter((s: any) => s.type === '主星').map((s: any) => s.name + (s.brightness ? `·${t(s.brightness)}` : '') + (s.hua ? `（${s.hua}）` : '')).join(' ') || t('空宫')}</Text>
            <P small soft>{p.stars.filter((s: any) => s.type !== '主星').map((s: any) => s.name + (s.hua ? `（${s.hua}）` : '')).join(' ')}</P>
            {(p.stars.some((s: any) => s.dxHua || s.lnHua)) && <P small soft>{p.stars.filter((s: any) => s.dxHua || s.lnHua).map((s: any) => `${s.name}${s.dxHua ? ' ' + t('限') + s.dxHua.slice(1) : ''}${s.lnHua ? ' ' + t('流') + s.lnHua.slice(1) : ''}`).join(' · ')}</P>}
            {p.flowStars?.length > 0 && <P small style={{ color: c.blue }}>{p.flowStars.map((f: string) => t(f)).join(' ')}</P>}
            {!!p.reading && <P small style={{ marginTop: 4 }}>{p.reading}</P>}
            {p.minor.length > 0 && <P small soft>{t('杂曜')}：{p.minor.join(' ')}</P>}
            <P small soft>{t('十二神')}：{[p.shen.changsheng, p.shen.boshi, p.shen.jiangqian, p.shen.suiqian].join(' ')}</P>
            <P small soft>{t('宫干飞化')}：{p.fly.join('、')}{p.selfHua.length > 0 ? ` · ${t('自化')}：${p.selfHua.join('、')}` : ''}</P>
            <P small soft>{t('三方四正')}：{p.sanfang.map((b: number) => t(z.palaces[b].name)).join(' · ')}</P>
          </Card>
        ))}
        <Card>
          {z.daxianSihua && <P small>{t('大限四化')}：{z.daxianSihua.map((s: any) => s.star + s.hua).join('、')}</P>}
          {z.liunianSihua && <P small>{year}{t('年流年四化')}：{z.liunianSihua.map((s: any) => s.star + s.hua).join('、')} · {t('小限')} {z.xiaoxianBranch}</P>}
        </Card>
        <Card>
          <H>{t('格局')}</H>
          {!z.patterns.length && <P small soft>{t('未见所收古格，以各宫星曜与四化为主。')}</P>}
          {z.patterns.map((p: any) => (
            <View key={p.name} style={{ marginTop: 8 }}>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                <Text style={{ fontFamily: SERIF, fontWeight: '700', color: p.tone === 'bad' ? c.red : c.ink }}>{p.name}</Text>
                <Ask anchor={{ kind: 'ziwei', refId: pid, itemKey: `pattern:${p.name}`, label: `格局·${p.name}`, value: p.text, basis: `${p.basis}（${p.source}）`, year }} />
              </View>
              <P small>{p.text}</P>
              <P small soft>{t('成立条件')}：{p.basis} · {p.source}{p.disputed ? ` · ${t('古注有歧义，按通行读法')}` : ''}</P>
              {p.plus.length > 0 && <P small soft>{t('加分')}：{p.plus.join('；')}</P>}
              {p.minus.length > 0 && <P small soft>{t('减力')}：{p.minus.join('；')}</P>}
              {!!p.actions && <P small>{t('应对')}：{p.actions.join('；')}</P>}
            </View>
          ))}
        </Card>
        <Card>
          <H>{`${year}${t('年流月')}`}</H>
          {z.months.map((m: any) => <P small key={m.month}>{t(m.label)} {m.ganzhi} · {t('流月命宫')} {t(m.palace)} · {t('化禄入')} {t(m.lu)} · {t('化忌入')} {t(m.ji)}</P>)}
        </Card>
        {z.texts && (() => { const tp = z.texts.topics.find((x: any) => x.key === topic) || z.texts.topics[0]; return (
          <Card>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <H>{t('十三维解读')}</H>
              <Ask anchor={{ kind: 'ziwei', refId: pid, itemKey: `texts:${tp.key}`, label: `${tp.label}（${tp.palace}）`, value: tp.sections.find((s: any) => s.key === '定调')?.lines.join('') || '', year }} />
            </View>
            <View style={[styles.row, { flexWrap: 'wrap', marginVertical: 6 }]}>
              {z.texts.topics.map((x: any) => (
                <Pressable key={x.key} onPress={() => setTopic(x.key)} accessibilityRole="button" accessibilityState={{ selected: x.key === tp.key }} style={{ borderWidth: 1, borderColor: x.key === tp.key ? c.red : c.line, borderRadius: 3, paddingHorizontal: 8, paddingVertical: 4, marginRight: 6, marginBottom: 6 }}>
                  <Text style={{ color: x.key === tp.key ? c.red : c.ink }}>{t(x.label)}</Text>
                </Pressable>
              ))}
            </View>
            <P small soft>{t('所看宫位')}：{t(tp.palace)}</P>
            {tp.sections.map((s: any) => (
              <View key={s.key} style={{ marginTop: 8 }}>
                <Text style={{ fontFamily: SERIF, fontWeight: '700', color: c.soft }}>{t(s.label)}</Text>
                {s.lines.map((l: string, i: number) => <P small key={i} style={{ marginTop: 4 }}>{l}</P>)}
              </View>
            ))}
            <P small soft style={{ marginTop: 8 }}>{z.texts.source}。{t('断语为传统命理的文本演绎，仅供参考，不构成预测或医疗、投资建议。')}</P>
          </Card>
        ); })()}
        <InsightCards insight={z.insight} mk={(itemKey, label, value, basis) => ({ kind: 'ziwei', refId: pid, itemKey, label, value, basis, year })} />
        <Reading kind="ziwei" refId={pid} extra={{ year }} label="紫微命盘解读" />
      </>}
    </Screen>
  );
}

/** 手机端「模型设置」：填自己的 Key、获取模型、选择、测试 */
function MyModelCard() {
  const { c, t, user } = useApp();
  const d = useLoad(() => api.get('/api/me/model'), [user?.id]);
  const [preset, setPreset] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [visionModel, setVisionModel] = useState('');
  const [models, setModels] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  React.useEffect(() => {
    const cfg = d.data?.config;
    if (!d.data) return;
    setPreset(cfg?.preset || d.data.presets[0]?.key || ''); setBaseUrl(cfg?.baseUrl || ''); setModel(cfg?.model || ''); setVisionModel(cfg?.visionModel || ''); setModels(cfg?.models || []);
  }, [d.data]);
  if (!d.data) return <Card><H>{t('模型设置')}</H><Loading /></Card>;
  const cfg = d.data.config;
  const p = d.data.presets.find((x: any) => x.key === preset);
  const act = async (fn: () => Promise<void>) => { setErr(''); setMsg(''); try { await fn(); } catch (e) { setErr((e as Error).message); } };
  const put = (extra: any = {}) => api.put('/api/me/model', { preset, baseUrl: baseUrl || undefined, apiKey: apiKey || undefined, model, ...(d.data.local ? { visionModel } : {}), ...extra });
  return (
    <Card>
      <H>{t('模型设置')}</H>
      <P small soft>{cfg?.enabled && cfg?.model ? `${t('正在使用我的模型')}：${cfg.name} / ${cfg.model}` : t('填写自己的 API Key 并选择模型，解读和追问会优先使用你的模型（只供本人使用）。')}</P>
      {!d.data.allowed ? <P small>{t('管理员已关闭个人模型设置。')}</P> : <>
        {d.data.local && <P small soft>{t('本机模式：API Key 保存在这台手机的系统钥匙串里，手机直接连接模型服务商，不经过任何服务器。')}</P>}
        {d.data.guest && <P small soft>{t('未登录也可以设置：Key 保存在这台设备的游客账号里（加密保存）。注册后会自动保留；如果清除浏览器数据或换设备，需要重新填写。')}</P>}
        <Choice label="供应商" value={preset} options={d.data.presets.map((x: any) => ({ v: x.key, l: x.name }))} onChange={(v) => { setPreset(v); setModels([]); setModel(''); setBaseUrl(''); }} />
        {p?.kind === 'openai' && <Field label="接口地址" autoCapitalize="none" placeholder={p.baseUrl} value={baseUrl} onChangeText={setBaseUrl} />}
        <Field label="API Key" autoCapitalize="none" secureTextEntry placeholder={cfg?.preset === preset && cfg?.keyMasked ? cfg.keyMasked : ''} value={apiKey} onChangeText={setApiKey} />
        <Btn title="获取模型列表" onPress={() => act(async () => { await put(); const m = await api.post('/api/me/model/models', {}); setModels(m); setApiKey(''); setMsg(`${m.length} ${t('个模型')}`); })} />
        {models.length > 0 && <Choice label="解读与追问用的模型" value={model} options={models.map((m: any) => ({ v: m.id, l: m.label || m.id }))} onChange={setModel} />}
        {d.data.local && models.length > 0 && <Choice label="看图识别用的模型（可选）" value={visionModel} options={[{ v: '', l: t('不使用') }, ...models.filter((m: any) => m.vision !== false).map((m: any) => ({ v: m.id, l: m.label || m.id }))]} onChange={setVisionModel} />}
        <View style={[styles.row, { marginTop: 6 }]}>
          <Btn primary title="保存" onPress={() => act(async () => { await put({ enabled: true }); setApiKey(''); setMsg(t('已保存')); d.reload(); })} />
          <Btn title="测试连接" onPress={() => act(async () => { const r = await api.post('/api/me/model/test', { model }); r.ok ? setMsg(`${t('连接成功')}：${r.sample}`) : setErr(r.error); })} />
          {cfg && <Btn title="删除我的模型" onPress={() => act(async () => { await api.del('/api/me/model'); setModels([]); setModel(''); d.reload(); })} />}
        </View>
      </>}
      {!!msg && <P small style={{ color: c.gold }}>{msg}</P>}
      <Err msg={err} />
    </Card>
  );
}

function BrandNaming() {
  const { t } = useApp();
  const inds = useLoad(() => api.get('/api/naming/industries'), []);
  const [industry, setIndustry] = useState('');
  const [suffix, setSuffix] = useState('有限公司');
  const [pid, setPid] = useState('');
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState('');
  return (
    <>
      <Choice label="行业" value={industry} options={(inds.data || []).map((x: any) => ({ v: x.name, l: `${t(x.name)}（${x.element}）` }))} onChange={setIndustry} />
      <Field label="后缀" value={suffix} onChangeText={setSuffix} />
      <ProfileSelect label="负责人（可选，按其喜用神选字）" value={pid} onChange={setPid} />
      <Btn primary title="生成字号" onPress={async () => { setErr(''); try { setR(await api.post('/api/naming/brand', { industry, suffix, profileId: pid || undefined })); } catch (e) { setErr((e as Error).message); } }} />
      <Err msg={err} />
      {r?.candidates.map((c: any) => <Card key={c.full}><H>{c.full}</H><P small soft>{c.strokes}{t('画')}（{c.shuli}） · {c.score}</P><P small>{c.reasons.join('；')}</P></Card>)}
    </>
  );
}
function EnglishNaming() {
  const [name, setName] = useState('');
  const [gender, setGender] = useState<'female' | 'male'>('female');
  const [pid, setPid] = useState('');
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState('');
  return (
    <>
      <Field label="中文名（名字部分）或拼音" value={name} onChangeText={setName} />
      <Seg value={gender} options={[['female', '女'], ['male', '男']]} onChange={setGender} />
      <ProfileSelect label="档案（可选，按喜用五行挑意象）" value={pid} onChange={setPid} />
      <Btn primary title="推荐英文名" onPress={async () => { setErr(''); try { const isPy = /^[a-z\s]+$/i.test(name); setR(await api.post('/api/naming/english', { chineseName: isPy ? '' : name, pinyin: isPy ? name : '', gender, profileId: pid || undefined })); } catch (e) { setErr((e as Error).message); } }} />
      <Err msg={err} />
      {r?.candidates.map((c: any) => <Card key={c.name}><H>{c.name}</H><P small soft>{c.origin}</P><P small>{c.reasons.join('；')}</P></Card>)}
    </>
  );
}
