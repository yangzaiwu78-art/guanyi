import React, { useEffect, useState } from 'react';
import { Ask, El, ErrorText, Page, Reading, Scores, Spinner, api, shareCard, todayStr, useApp, useLoad, useTx } from '../lib';
import { plainDaily } from '@yijing/client';
import { Icon } from '../lib';

const ENTRIES: [string, string, string, string][] = [
  ['#/bazi', '八字命盘', '四柱、大运、流年与命书', 'bazi'], ['#/ziwei', '紫微斗数', '十二宫、主星、四化与大限', 'ziwei'], ['#/hehun', '八字合婚', '两人的五行与夫妻宫', 'hehun'], ['#/naming', '起名改名', '按喜用神与五格起名', 'naming'],
  ['#/haoma', '号码吉凶', '手机号、车牌号，按八字选号', 'haoma'], ['#/divine', '六爻 · 梅花', '心中有事，起一卦', 'divine'], ['#/shishi', '奇门 · 六壬', '择方位、择时，看事情来龙去脉', 'shishi'], ['#/xuetang', '易学学堂', '六十四卦、八卦、大白话词典', 'xuetang'],
  ['#/books', '典籍书房', '古籍原文，可搜索、可问 AI', 'books'], ['#/luopan', '风水罗盘', '二十四山、八卦、八宅、玄空飞星', 'luopan'], ['#/fengshui', '阳宅风水', '住宅、办公、店铺：户型与方位', 'yangzhai'], ['#/yinzhai', '阴宅风水', '墓地：坐向、水口、形峦与年家吉凶', 'yinzhai'],
  ['#/xiang', '手相面相', '拍照识别后逐项确认', 'xiang'], ['#/almanac', '黄历择日', '宜忌、时辰与吉日', 'almanac'], ['#/records', '我的记录', '卦例、报告与批注', 'records'],
];

export function HomePage() {
  const { t, profiles, config } = useApp();
  const x = useTx();
  const [pid, setPid] = useState('');
  const date = todayStr();
  useEffect(() => { if (!pid && profiles.length) setPid((profiles.find((p) => p.relation === '本人') || profiles[0]).id); }, [profiles, pid]);
  const al = useLoad(() => api.get(`/api/almanac?date=${date}`), [date]);
  const rep = useLoad(() => (pid ? api.get(`/api/profiles/${pid}/bazi?date=${date}`) : Promise.resolve(null)), [pid, date]);
  const a = al.data;
  const d = rep.data?.daily;
  return (
    <Page title="今日" sub={a ? `${a.lunar}` : ''}>
      {config && !config.aiReady && <p className="notice small">{t('目前站点还没有接入大模型，AI 解读为离线模板（内容较简略）。')} {config.allowUserModels && <a href="#/me?model">{t('在「我的 → 模型设置」填写你自己的 API Key')}</a>}</p>}
      <div className="grid2">
        <section className="panel">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2 style={{ margin: 0 }}>{a ? `${a.date} ${t(a.weekday)}` : t('黄历')}</h2>
            {a && <span className="muted small">{a.yearGz}{t('年')} {a.monthGz}{t('月')} {a.dayGz}{t('日')}</span>}
          </div>
          {al.loading && <Spinner />}
          <ErrorText msg={al.error} />
          {a && (
            <>
              {(a.solarTerm || a.festivals.length > 0) && <p className="small" style={{ color: 'var(--zhusha)' }}>{[a.solarTerm, ...a.festivals].filter(Boolean).join(' ')}</p>}
              <p><strong>{t('宜')}</strong> {a.yi.join('、')}</p>
              <p><strong>{t('忌')}</strong> {a.ji.join('、')}</p>
              <p className="small muted">{a.jianchu} · {a.huangdao.god}{a.huangdao.good ? t('黄道') : t('黑道')} · {a.chong} {a.sha}</p>
              <a href="#/almanac" className="small">{t('查看时辰吉凶与择日')}</a>
            </>
          )}
        </section>
        <section className="panel">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0 }}>{t('今日运势')}</h2>
            {profiles.length > 1 && (
              <select value={pid} onChange={(e) => setPid(e.target.value)} aria-label={t('选择档案')}>
                {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
          </div>
          {!profiles.length && <p className="muted">{t('录入出生信息后，这里会按你的八字给出每天的运势。')} <a href="#/profiles?new=1">{t('创建档案')}</a></p>}
          {rep.loading && pid && <Spinner />}
          <ErrorText msg={rep.error} />
          {d && (
            <>
              <p className="small muted">{t('今日')} {d.ganzhi}{d.tags?.length ? ` · ${d.tags.join(' ')}` : ''}</p>
              <p className="daily-plain">{x(plainDaily(d))}</p>
              <Scores s={d} />
              <p className="small" style={{ marginTop: '.75rem' }}>
                {t('幸运色')} {d.lucky.colors.join('、')} · {t('吉方位')} {d.lucky.direction} · {t('幸运数字')} {d.lucky.numbers.join('、')} · {t('用神')} <El e={d.lucky.element} />
                <Ask anchor={{ kind: 'daily', refId: pid, itemKey: 'daily', label: t('今日运势'), value: (d.notes || []).join('；') }} />
              </p>
              {d.hours?.good?.length > 0 && (
                <p className="small" style={{ margin: '.25rem 0' }}>{t('你的吉时')}：{d.hours.good.map((h: any) => <span key={h.branch} className="chip good" title={h.why.join('、')}>{t(`${h.branch}时`)} {h.range}</span>)}
                  {d.hours.avoid?.length > 0 && <>　{t('宜避')}：{d.hours.avoid.map((h: any) => <span key={h.branch} className="chip bad" title={h.why.join('、')}>{t(`${h.branch}时`)} {h.range}</span>)}</>}</p>
              )}
              {d.notes?.length > 1 && <ul className="small muted" style={{ margin: '.25rem 0', paddingLeft: '1.1rem' }}>{d.notes.slice(1, 4).map((n: string) => <li key={n}>{n}</li>)}</ul>}
              <button className="quiet" onClick={() => shareCard({ brand: config?.branding?.appName || '观易', title: t('今日运势'), subtitle: `${a?.date || ''} ${a?.lunarMonthDay || ''}`,
                lines: [`${t('综合')} ${d.overall} · ${t('事业')} ${d.career} · ${t('财运')} ${d.wealth}`, `${t('感情')} ${d.love} · ${t('健康')} ${d.health}`, `${t('幸运色')} ${d.lucky.colors.join('、')} · ${t('吉方位')} ${d.lucky.direction}`, `${t('宜')} ${a?.yi.join('、') || ''}`] })}>{t('生成分享图')}</button>
            </>
          )}
        </section>
      </div>
      {d && <Reading kind="daily" refId={pid} extra={{ date }} label="今日解读" />}
      <h2>{t('全部功能')}</h2>
      <div className="grid3">
        {ENTRIES.map(([href, name, desc, icon]) => (
          <a key={href} href={href} className="panel entry" style={{ textDecoration: 'none', color: 'inherit', marginBottom: 0 }}>
            <span className="entry-icon"><Icon name={icon} size={22} /></span>
            <h3 style={{ margin: 0 }}>{t(name)}</h3>
            <p className="small muted" style={{ margin: 0 }}>{t(desc)}</p>
          </a>
        ))}
      </div>
      {config?.branding?.slogan && <p className="muted small" style={{ marginTop: '1.5rem', fontFamily: 'var(--serif)' }}>{t(config.branding.slogan)}</p>}
    </Page>
  );
}
