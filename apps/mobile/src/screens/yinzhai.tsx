// 手机端：阴宅风水（墓地）—— 手机罗盘测向、水口与来水、形峦核对、年家吉凶
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { MOUNTAINS, mountainOf } from '@yijing/engine';
import { Btn, Card, Choice, Err, Field, H, Loading, P, ProfileSelect, Reading, SERIF, Screen, Seg, api, styles, useApp, useLoad } from '../core';
import { LuopanView, headingThrottle } from '../luopan';
import { InsightCards } from '../insight';
import { ArCompassModal } from '../arcompass';
import { YinPhotoWallM, YinPhotosM, type MPhoto, type MVision } from '../yinphotos';

const MDEG = (m: string) => MOUNTAINS.indexOf(m) * 15;
const MOPTS = [{ v: '', l: '未知 / 不填' }, ...MOUNTAINS.map((m) => ({ v: m, l: `${m}（${MDEG(m)}°）` }))];

export function YinzhaiScreen({ navigation }: any) {
  const { c, t } = useApp();
  const forms = useLoad(() => api.get<any[]>('/api/yinzhai/forms'), []);
  const [deg, setDeg] = useState(180);
  const [live, setLive] = useState(false);
  const [exit, setExit] = useState('');
  const [from, setFrom] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [deadYear, setDeadYear] = useState('');
  const [pid, setPid] = useState('');
  const [f, setF] = useState<Record<string, '1' | '0' | ''>>({});
  const [rec, setRec] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ar, setAr] = useState(false);
  const [degTouched, setDegTouched] = useState(false);
  const [photos, setPhotos] = useState<MPhoto[]>([]);
  const [vision, setVision] = useState<MVision | null>(null);
  const [aiKeys, setAiKeys] = useState<string[]>([]);
  const [shaOn, setShaOn] = useState<boolean[]>([]);
  const [hint, setHint] = useState('');
  const setFacing = (d: number) => { setDeg(d); setDegTouched(true); };
  const onDeg = (slot: string, d: number) => {
    const m = MOUNTAINS[Math.round(d / 15) % 24];
    if (slot === 'front' && !degTouched) { setDeg(d); setHint(t('已用「前方」照片的方位作为向首，可在上方罗盘复核。')); }
    if (slot === 'waterExit' && !exit) setExit(m);
    if (slot === 'waterFrom' && !from) setFrom(m);
  };
  const onVision = (v: MVision) => {
    const applied = Object.keys(v.forms).filter((k) => (f[k] ?? '') === '');
    setF((cur) => ({ ...cur, ...Object.fromEntries(applied.map((k) => [k, v.forms[k] ? '1' : '0'])) }));
    setAiKeys(applied); setVision(v); setShaOn(v.sha.map(() => true));
  };
  useEffect(() => {
    if (!live) return;
    let sub: { remove: () => void } | undefined;
    (async () => {
      const p = await Location.requestForegroundPermissionsAsync();
      if (!p.granted) { setErr(t('此设备或浏览器无法读取罗盘，请用手机 App 或实体罗盘测量后手动填写度数。')); setLive(false); return; }
      sub = await Location.watchHeadingAsync(headingThrottle(setDeg));
    })();
    return () => sub?.remove();
  }, [live, t]);
  const run = async () => {
    setBusy(true); setErr(''); setLive(false);
    try {
      const formsBody = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '').map(([k, v]) => [k, v === '1']));
      const photoSha = (vision?.sha || []).filter((_, i) => shaOn[i]).map((x) => { const p = x.photo ? vision!.list[x.photo - 1] : undefined; return { type: x.type, detail: x.detail, slot: p?.slot, deg: p?.deg }; });
      setRec(await api.post('/api/yinzhai', {
        facingDeg: deg, waterExitDeg: exit ? MDEG(exit) : undefined, waterFromDeg: from ? MDEG(from) : undefined, year: Number(year) || undefined, deceasedBirthYear: deadYear ? Number(deadYear) : undefined, profileId: pid || undefined, forms: formsBody,
        photos: photos.map((p) => ({ slot: p.slot, deg: p.deg, thumb: p.thumb, observations: p.observations, takenAt: p.takenAt })), photoSha,
      }));
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const r = rec?.result;
  const fm = mountainOf(deg);
  return (
    <Screen title="阴宅风水" sub="坐向 · 水口 · 形峦 · 年家">
      <Card>
        <P small soft>{t('站在墓碑前，背对墓碑、面朝前方测量「向」。手机平放，远离金属。')}</P>
        <ArCompassModal visible={ar} initial={deg} onUse={setFacing} onClose={() => setAr(false)} />
        <LuopanView deg={deg} onChange={setFacing} />
        <View style={[styles.row, { justifyContent: 'center' }]}>
          <Btn primary={!live} title={live ? '停止读取罗盘' : '使用手机罗盘'} onPress={() => { setLive(!live); setDegTouched(true); }} />
          <Btn title="实景罗盘" onPress={() => { setLive(false); setAr(true); }} />
        </View>
        {!!hint && <P small soft style={{ textAlign: 'center' }}>{hint}</P>}
        <P small style={{ textAlign: 'center' }}>{t('坐')}{mountainOf(deg + 180).name}{t('向')}{fm.name}（{fm.yuan}{t('龙')}）{fm.kongwangWarning ? ` · ${t(fm.kongwangWarning)}` : ''}</P>
      </Card>
      <Card>
        <H>{t('实景照片（可选）')}</H>
        <P small soft>{t('站在墓前，按下面八个位置各拍一张：实景罗盘会把每张照片的方位记下来，水口、来水的方位也会自动填好。识别后，形峦核对会按照片预先勾选，你再逐项确认。')}</P>
        <YinPhotosM facing={deg} photos={photos} setPhotos={setPhotos} onVision={onVision} onDeg={onDeg} />
        {vision && (
          <View style={{ marginTop: 8, padding: 8, borderLeftWidth: 3, borderColor: c.gold }}>
            <P small>{t('识别结果')}{vision.model ? `（${vision.model}）` : ''}：{aiKeys.length ? t('已按照片预填 {n} 项形峦（标「照片」），请在下方确认。', { n: aiKeys.length }) : t('照片里没有能确定的形峦项，请在下方手动核对。')}</P>
            {vision.sha.map((x, i) => (
              <Pressable key={i} onPress={() => setShaOn(shaOn.map((v, j) => (j === i ? !v : v)))} style={{ flexDirection: 'row', paddingVertical: 4 }}>
                <Text style={{ color: shaOn[i] ? c.red : c.soft, width: 22 }}>{shaOn[i] ? '☑' : '☐'}</Text>
                <Text style={{ color: c.ink, flex: 1, fontSize: 13 }}>{x.type}{x.detail ? `：${x.detail}` : ''}{x.photo ? `（${t('第 {n} 张', { n: x.photo })}）` : ''}</Text>
              </Pressable>
            ))}
            {!!vision.notes && <P small soft>{vision.notes}</P>}
          </View>
        )}
      </Card>
      <Card>
        <H>{t('水口与来水')}</H>
        <Choice label="水口（去水方）" value={exit} options={MOPTS.map((o) => ({ v: o.v, l: t(o.l) }))} onChange={setExit} />
        <P small soft>{t('水流出明堂、最后看不见的方位。出乙辰为水局，辛戌火局，癸丑金局，丁未木局。')}</P>
        <Choice label="来水方" value={from} options={MOPTS.map((o) => ({ v: o.v, l: t(o.l) }))} onChange={setFrom} />
      </Card>
      <Card>
        <H>{t('形峦核对（五诀）')}</H>
        {!forms.data ? <Loading /> : forms.data.map((x) => (
          <View key={x.key} style={{ paddingVertical: 6, borderBottomWidth: 1, borderColor: c.line }}>
            <Text style={{ color: c.ink, marginBottom: 4 }}><Text style={{ fontFamily: SERIF, color: c.blue }}>{t(x.group)}　</Text>{t(x.label)}{aiKeys.includes(x.key) ? <Text style={{ color: c.gold, fontSize: 12 }}>　〔{t('照片')}〕</Text> : null}</Text>
            <Seg value={f[x.key] ?? ''} options={[['1', '是'], ['0', '否'], ['', '未看']]} onChange={(v) => setF({ ...f, [x.key]: v })} />
          </View>
        ))}
      </Card>
      <Card>
        <H>{t('年份与亡者')}</H>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1, marginRight: 6 }}><Field label="安葬或修坟年份" keyboardType="number-pad" value={year} onChangeText={setYear} /></View>
          <View style={{ flex: 1 }}><Field label="亡者出生年（可选）" keyboardType="number-pad" value={deadYear} onChangeText={setDeadYear} /></View>
        </View>
        <ProfileSelect label="亡者档案（可选）" value={pid} onChange={setPid} />
      </Card>
      <Err msg={err} />
      <Btn primary title={busy ? '分析中…' : '开始分析'} onPress={run} disabled={busy} />
      {r && (
        <>
          <Card>
            <H>{t('坐')}{r.sitting.name}{t('向')}{r.facing.name} · {r.ju ? `${t(r.ju)}${t('局')}` : t('未定局')} · {r.flyingStars.periodName} {t(r.flyingStars.pattern)}</H>
            {r.ring && (
              <View style={[styles.row, { marginTop: 4 }]}>
                {r.mountains.map((m: string) => (
                  <View key={m} style={{ width: '16.66%', padding: 2 }}>
                    <View style={{ borderWidth: m === r.facing.name || m === r.waterExit ? 2 : 1, borderColor: m === r.facing.name ? c.red : m === r.waterExit ? c.blue : c.line, borderRadius: 3, alignItems: 'center', paddingVertical: 3 }}>
                      <Text style={{ fontFamily: SERIF, fontWeight: '700', color: c.ink }}>{m}</Text>
                      <Text style={{ fontSize: 11, color: ['长生', '临官', '帝旺', '冠带'].includes(r.ring[m]) ? c.gold : c.soft }}>{t(r.ring[m])}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
            {r.ring && <P small soft>{t('红框为向，蓝框为水口。来水宜自长生、冠带、临官、帝旺方，去水宜出衰、病、死、墓、绝方。')}</P>}
            <Pressable onPress={() => navigation.navigate('Almanac')}><Text style={{ color: c.blue, marginTop: 6 }}>{t('选安葬吉日')} →</Text></Pressable>
          </Card>
          {r.photos?.length > 0 && <Card><H>{t('实景照片')}</H><YinPhotoWallM photos={r.photos} /></Card>}
          <InsightCards insight={rec.insight} mk={(k, label, value, basis) => ({ kind: 'yinzhai', refId: rec.id, itemKey: k, label, value, basis })} />
          <Reading kind="yinzhai" refId={rec.id} label="阴宅解读" />
        </>
      )}
    </Screen>
  );
}
