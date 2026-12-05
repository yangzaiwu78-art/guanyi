// 手机本地提醒：每日运势、二十四节气、本年需留意的月份（全部在本机排程，不需要推送服务器）
import React, { useState } from 'react';
import { View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { solarTermsOfYear } from '@yijing/engine';
import { Btn, Card, Field, H, P, api, styles, useApp } from './core';

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: false, shouldSetBadge: false }) });

async function ensurePermission() {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}
const at = (date: string, h: number) => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`);

export function ReminderCard() {
  const { t, profiles, c } = useApp();
  const [time, setTime] = useState('08:00');
  const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<string>) => {
    setMsg('');
    try { if (!(await ensurePermission())) { setMsg(t('没有通知权限，请在系统设置里允许观易发送通知。')); return; } setMsg(await fn()); } catch (e) { setMsg((e as Error).message); }
  };
  const daily = () => run(async () => {
    const [hour, minute] = time.split(':').map(Number);
    await Notifications.scheduleNotificationAsync({ content: { title: t('今日运势'), body: t('看看今天的宜忌、幸运色与需要留意的事') }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: hour || 8, minute: minute || 0 } });
    return t('已设置每天 {t} 提醒', { t: time });
  });
  const jieqi = () => run(async () => {
    const y = new Date().getFullYear();
    const now = Date.now();
    const list = [...solarTermsOfYear(y), ...solarTermsOfYear(y + 1)].filter((x) => x.utcMs > now).sort((a, b) => a.utcMs - b.utcMs).slice(0, 24);
    for (const x of list) await Notifications.scheduleNotificationAsync({ content: { title: t(x.name), body: t('今天交{n}，留意节气变化对运势与养生的影响', { n: t(x.name) }) }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(x.utcMs) } });
    return t('已设置接下来 {n} 个节气提醒', { n: list.length });
  });
  const careful = () => run(async () => {
    const me = profiles.find((p) => p.relation === '本人') || profiles[0];
    if (!me) return t('请先建立本人档案');
    const y = new Date().getFullYear();
    const r = await api.get(`/api/profiles/${me.id}/bazi?year=${y}`);
    const months = (r.liuyue || []).filter((m: any) => (m.overall < 58 || m.tags.length) && at(m.startDate, 9).getTime() > Date.now());
    for (const m of months) await Notifications.scheduleNotificationAsync({ content: { title: `${m.label}（${m.ganzhi}）${t('需留意')}`, body: [...m.tags, ...m.notes].join('；').slice(0, 120) }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at(m.startDate, 9) } });
    return t('已为 {n} 个需留意的月份设置提醒', { n: months.length });
  });
  const clear = () => run(async () => { await Notifications.cancelAllScheduledNotificationsAsync(); return t('已取消全部提醒'); });
  return (
    <Card>
      <H>{t('提醒')}</H>
      <P small soft>{t('提醒在手机本地排程，不需要联网推送。')}</P>
      <Field label="每日运势提醒时间" value={time} onChangeText={setTime} placeholder="08:00" />
      <View style={[styles.row, { gap: 6 }]}>
        <Btn title="开启每日运势提醒" onPress={daily} />
        <Btn title="节气提醒" onPress={jieqi} />
        <Btn title="本年需留意的月份" onPress={careful} />
        <Btn title="取消全部提醒" onPress={clear} />
      </View>
      {!!msg && <P small style={{ color: c.gold, marginTop: 6 }}>{msg}</P>}
    </Card>
  );
}
