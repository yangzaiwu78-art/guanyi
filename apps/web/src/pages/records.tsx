import React, { useState } from 'react';
import { ErrorText, Markdown, Page, Spinner, api, useApp, useLoad } from '../lib';

const KIND: Record<string, [string, string]> = {
  liuyao: ['六爻', '/divine/'], meihua: ['梅花易数', '/divine/'], hehun: ['合婚 · 配对', '/hehun/'], naming: ['起名', '/naming/'], fengshui: ['阳宅风水', '/fengshui/'], yinzhai: ['阴宅风水', '/yinzhai/'], haoma: ['号码吉凶', '/haoma/'], xiangxue: ['相学', '/xiang/'], qimen: ['奇门遁甲', '/shishi/'], liuren: ['大六壬', '/shishi/'],
};

export function RecordsPage() {
  const { t } = useApp();
  const [tab, setTab] = useState<'records' | 'notes'>('records');
  const [kind, setKind] = useState('');
  const [kw, setKw] = useState('');
  const recs = useLoad(() => api.get(`/api/records${kind ? `?kind=${kind}` : ''}`), [kind]);
  const notes = useLoad(() => (tab === 'notes' ? api.get('/api/notes') : Promise.resolve([])), [tab]);
  const del = async (id: string) => { if (confirm(t('删除这条记录？'))) { await api.del(`/api/records/${id}`); recs.reload(); } };
  return (
    <Page title="记录" sub="卦例 · 报告 · 批注">
      <div className="row" style={{ marginBottom: '1rem' }}>
        <div className="seg"><button aria-pressed={tab === 'records'} onClick={() => setTab('records')}>{t('我的记录')}</button><button aria-pressed={tab === 'notes'} onClick={() => setTab('notes')}>{t('我的批注')}</button></div>
        {tab === 'records' && <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t('类型')}><option value="">{t('全部')}</option>{Object.entries(KIND).map(([k, [l]]) => <option key={k} value={k}>{t(l)}</option>)}</select>}
        {tab === 'records' && <input type="search" value={kw} onChange={(e) => setKw(e.target.value)} placeholder={t('搜索标题或所问之事')} aria-label={t('搜索')} style={{ minWidth: 200 }} />}
      </div>
      {tab === 'records' && recs.data && (() => {
        const div = recs.data.filter((r: any) => ['liuyao', 'meihua'].includes(r.kind));
        const fb = div.filter((r: any) => r.feedback);
        const n = (v: string) => fb.filter((r: any) => r.feedback === v).length;
        return div.length > 0 ? <p className="small muted">{t('卦例')} {div.length} {t('条，已回看')} {fb.length} {t('条')}{fb.length ? `：${t('应验')} ${n('应验')}、${t('部分应验')} ${n('部分应验')}、${t('未应验')} ${n('未应验')}（${t('应验率')} ${Math.round(((n('应验') + n('部分应验') * 0.5) / fb.length) * 100)}%）` : ''}</p> : null;
      })()}
      {tab === 'records' && (
        <>
          {recs.loading && <Spinner />}
          <ErrorText msg={recs.error} />
          {recs.data && !recs.data.length && <div className="empty">{t('还没有记录。起卦、合婚、起名、风水和相学的结果都会保存在这里。')}</div>}
          {recs.data && recs.data.length > 0 && (
            <table className="plain">
              <tbody>{recs.data.filter((r: any) => !kw || r.title.includes(kw)).map((r: any) => (
                <tr key={r.id}>
                  <td className="muted small" style={{ whiteSpace: 'nowrap' }}>{new Date(r.createdAt).toLocaleDateString()}</td>
                  <td><span className="chip">{t(KIND[r.kind]?.[0] || r.kind)}</span></td>
                  <td><a href={`#${KIND[r.kind]?.[1] || '/records/'}${r.id}`}>{r.title}</a>{r.feedback && <span className="small muted"> · {r.feedback}</span>}</td>
                  <td><button className="quiet" onClick={() => del(r.id)}>{t('删除')}</button></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </>
      )}
      {tab === 'notes' && (
        <>
          {notes.loading && <Spinner />}
          {notes.data && !notes.data.length && <div className="empty">{t('追问时点「收藏为批注」，有价值的回答会保存在这里。')}</div>}
          {(notes.data || []).map((n: any) => (
            <section key={n.id} className="panel">
              <h3 style={{ marginTop: 0 }}>{n.anchor.label}</h3>
              <div className="reading small"><Markdown text={n.content} /></div>
            </section>
          ))}
        </>
      )}
    </Page>
  );
}
