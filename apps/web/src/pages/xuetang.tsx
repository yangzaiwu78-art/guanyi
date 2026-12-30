import React, { useMemo, useState } from 'react';
import { Ask, ErrorText, Page, Spinner, api, useApp, useLoad, useRoute, go } from '../lib';
import { PlainDict } from '../plain';
import { Hexagram } from './divine';

export function XuetangPage() {
  const { t } = useApp();
  const { path } = useRoute();
  const num = Number(path.split('/')[2]) || 0;
  const hx = useLoad(() => api.get('/api/xuetang/hexagrams'), []);
  const tg = useLoad(() => api.get('/api/xuetang/trigrams'), []);
  const [q, setQ] = useState('');
  const list = useMemo(() => (hx.data || []).filter((h: any) => !q || h.name.includes(q) || h.fullName.includes(q) || String(h.number) === q), [hx.data, q]);
  const cur = (hx.data || []).find((h: any) => h.number === num);
  const dict = path.split('/')[2] === 'plain';
  const tabs = <div className="row" style={{ marginBottom: '1rem' }}><button className={dict ? '' : 'primary'} onClick={() => go('/xuetang')}>{t('六十四卦')}</button><button className={dict ? 'primary' : ''} onClick={() => go('/xuetang/plain')}>{t('大白话词典')}</button></div>;
  if (dict) return <Page title="学堂" sub="大白话词典">{tabs}<PlainDict /></Page>;
  return (
    <Page title="学堂" sub="六十四卦 · 八卦">
      {!cur && tabs}
      <p className="lead">{t('按文王卦序浏览六十四卦：卦辞、上下卦、八宫世应。点「问」可以请 AI 讲解卦义与现代理解。')}</p>
      {(hx.loading || tg.loading) && <Spinner />}
      <ErrorText msg={hx.error || tg.error} />
      {cur && (
        <section className="panel">
          <div className="row" style={{ alignItems: 'flex-start', gap: '1.5rem' }}>
            <Hexagram lines={cur.lines} size={130} />
            <div style={{ flex: 1, minWidth: 220 }}>
              <h2 style={{ marginTop: 0 }}>{t('第{n}卦', { n: cur.number })} · {cur.fullName}<Ask anchor={{ kind: 'xuetang', refId: String(cur.number), itemKey: `hex:${cur.number}`, label: `${cur.name}卦（${cur.fullName}）`, value: cur.judgment, basis: `上${cur.upper}下${cur.lower}，${cur.palace}${cur.palaceOrder}` }} /></h2>
              <p style={{ fontFamily: 'var(--serif)', fontSize: '1.2rem' }}>{cur.name}：{cur.judgment}</p>
              <p className="small muted">{t('上卦')} {cur.upper} · {t('下卦')} {cur.lower} · {cur.palace}{cur.palaceOrder} · {t('世')}{cur.shi} {t('应')}{cur.ying}</p>
              <div className="row">
                {cur.number > 1 && <button onClick={() => go(`/xuetang/${cur.number - 1}`)}>‹ {t('上一卦')}</button>}
                {cur.number < 64 && <button onClick={() => go(`/xuetang/${cur.number + 1}`)}>{t('下一卦')} ›</button>}
                <button onClick={() => go('/xuetang')}>{t('返回列表')}</button>
              </div>
            </div>
          </div>
        </section>
      )}
      {!cur && tg.data && (
        <>
          <h2>{t('八卦')}</h2>
          <div className="scroll-x">
            <table className="plain">
              <thead><tr><th>{t('卦')}</th><th>{t('象')}</th><th>{t('性')}</th><th>{t('五行')}</th><th>{t('方位')}</th><th>{t('家人')}</th><th>{t('身体')}</th><th>{t('先天数')}</th><th /></tr></thead>
              <tbody>{tg.data.map((g: any) => (
                <tr key={g.name}><td style={{ fontFamily: 'var(--serif)', fontSize: '1.1rem' }}>{g.name}</td><td>{g.image}</td><td>{g.nature}</td><td className={`el-${g.element}`}>{g.element}</td><td>{g.direction}</td><td>{g.family}</td><td>{g.body}</td><td>{g.xiantian}</td>
                  <td><Ask anchor={{ kind: 'xuetang', refId: g.name, itemKey: `trigram:${g.name}`, label: `${g.name}卦`, value: `象${g.image}，性${g.nature}，五行${g.element}，${g.direction}，${g.family}` }} /></td></tr>
              ))}</tbody>
            </table>
          </div>
          <h2>{t('六十四卦')}</h2>
          <input placeholder={t('搜索卦名或序号')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('搜索卦名或序号')} style={{ marginBottom: '1rem' }} />
          <div className="hex-grid">
            {list.map((h: any) => (
              <a key={h.number} href={`#/xuetang/${h.number}`} className="hex-tile">
                <Hexagram lines={h.lines} size={56} />
                <span className="small muted">{h.number}</span>
                <span style={{ fontFamily: 'var(--serif)' }}>{h.name}</span>
              </a>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
