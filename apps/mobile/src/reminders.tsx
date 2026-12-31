// 手机本地提醒：每日运势、二十四节气、本年需留意的月份（全部在本机排程，不需要推送服务器）
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { solarTermsOfYear } from '@yijing/engine';
import { parseClock } from '@yijing/client';
import { Btn, Card, Field, H, P, api, styles, useApp } from './core';

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: false, shouldSetBadge: false }) });

async function ensurePermission() {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}
const at = (date: string, h: number) => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`);
/** iOS 最多保留 64 条待发提醒；每类提醒用固定前缀，重复点「开启」只会更新，不会越积越多 */
const LIMIT = 60;
const pending = () => Notifications.getAllScheduledNotificationsAsync();
async function clearKind(prefix: string) {
  for (const n of await pending()) if (n.identifier.startsWith(prefix)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
}
const DATE = (date: Date) => ({ type: Notifications.SchedulableTriggerInputTypes.DATE, date } as const);
/** 择日用：吉日前一天早上 9 点提醒 */
export async function remindOn(date: string, title: string, body: string, t: (k: string, p?: Record<string, string | number>) => string) {
  if (!(await ensurePermission())) throw new Error(t('没有通知权限，请在系统设置里允许观易发送通知。'));
  const d = at(date, 9); d.setDate(d.getDate() - 1);
  if (d.getTime() <= Date.now()) throw new Error(t('这一天太近了，来不及提前一天提醒'));
  if ((await pending()).length >= LIMIT) throw new Error(t('提醒太多了，请先到「我的」里取消一些'));
  await Notifications.scheduleNotificationAsync({ identifier: `zeri:${date}`, content: { title, body }, trigger: DATE(d) });
  return t('好的，{d} 早上 9 点提醒你', { d: `${d.getMonth() + 1}-${d.getDate()}` });
}

export function ReminderCard() {
  const { t, profiles, c } = useApp();
  const [time, setTime] = useState('08:00');
  const [msg, setMsg] = useState('');
  const [on, setOn] = useState<string[]>([]);
  const refresh = useCallback(async () => { try { setOn((await pending()).map((n) => n.identifier)); } catch { /* 读不到就不显示状态 */ } }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const count = (p: string) => on.filter((x) => x.startsWith(p)).length;
  const run = async (fn: () => Promise<string>) => {
    setMsg('');
    try { if (!(await ensurePermission())) { setMsg(t('没有通知权限，请在系统设置里允许观易发送通知。')); return; } setMsg(await fn()); } catch (e) { setMsg((e as Error).message); }
    await refresh();
  };
  const daily = () => run(async () => {
    const hm = parseClock(time);
    if (!hm) return t('时间写法不对，例如 08:00');
    const [hour, minute] = hm;
    // 旧版本设置的每日提醒没有编号，重复点会叠加，这里一并清掉
    for (const n of await pending()) if (n.identifier.startsWith('daily') || (n.trigger as any)?.type === 'daily' || ((n.trigger as any)?.type === 'calendar' && (n.trigger as any)?.repeats)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
    await Notifications.scheduleNotificationAsync({ identifier: 'daily', content: { title: t('今日运势'), body: t('看看今天的宜忌、幸运色与需要留意的事') }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute } });
    return t('已设置每天 {t} 提醒', { t: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` });
  });
  const jieqi = () => run(async () => {
    const y = new Date().getFullYear();
    const now = Date.now();
    const list = [...solarTermsOfYear(y), ...solarTermsOfYear(y + 1)].filter((x) => x.utcMs > now).sort((a, b) => a.utcMs - b.utcMs).slice(0, 24);
    await clearKind('jieqi:');
    for (const x of list) await Notifications.scheduleNotificationAsync({ identifier: `jieqi:${x.utcMs}`, content: { title: t(x.name), body: t('今天交{n}，留意节气变化对运势与养生的影响', { n: t(x.name) }) }, trigger: DATE(new Date(x.utcMs)) });
    return t('已设置接下来 {n} 个节气提醒', { n: list.length });
  });
  const careful = () => run(async () => {
    const me = profiles.find((p) => p.relation === '本人') || profiles[0];
    if (!me) return t('请先建立本人档案');
    const y = new Date().getFullYear();
    const r = await api.get(`/api/profiles/${me.id}/bazi?year=${y}`);
    const months = (r.liuyue || []).filter((m: any) => (m.overall < 58 || m.tags.length) && at(m.startDate, 9).getTime() > Date.now());
    await clearKind('month:');
    for (const m of months) await Notifications.scheduleNotificationAsync({ identifier: `month:${m.startDate}`, content: { title: `${m.label}（${m.ganzhi}）${t('需留意')}`, body: [...m.tags, ...m.notes].join('；').slice(0, 120) }, trigger: DATE(at(m.startDate, 9)) });
    return t('已为 {n} 个需留意的月份设置提醒', { n: months.length });
  });
  const clear = () => run(async () => { await Notifications.cancelAllScheduledNotificationsAsync(); return t('已取消全部提醒'); });
  return (
    <Card>
      <H>{t('提醒')}</H>
      <P small soft>{t('提醒在手机本地排程，不需要联网推送。')}</P>
      {on.length > 0 && <P small style={{ marginVertical: 4 }}>{t('已开启')}：{[count('daily') ? t('每日运势') : '', count('jieqi:') ? `${t('节气')} ${count('jieqi:')}` : '', count('month:') ? `${t('需留意的月份')} ${count('month:')}` : '', count('zeri:') ? `${t('吉日')} ${count('zeri:')}` : ''].filter(Boolean).join(' · ') || `${on.length}`}</P>}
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
