import React, { useEffect, useState } from 'react';
import { Ask, ErrorText, NeedProfile, Page, ProfilePicker, Reading, Spinner, TxNote, api, go, useApp, useLoad, useRoute, useTx } from '../lib';
import { InsightView } from '../insight';

// 十二宫在方盘上的位置（行、列），中间 2×2 为命盘信息
const CELL: Record<string, [number, number]> = { 巳: [1, 1], 午: [1, 2], 未: [1, 3], 申: [1, 4], 辰: [2, 1], 酉: [2, 4], 卯: [3, 1], 戌: [3, 4], 寅: [4, 1], 丑: [4, 2], 子: [4, 3], 亥: [4, 4] };
const BR = '子丑寅卯辰巳午未申酉戌亥';

export function ZiweiPage() {
  const { t, profiles, ask } = useApp();
  const x = useTx();
  const { path } = useRoute();
  const id = path.split('/')[2] || '';
  const [year, setYear] = useState(new Date().getFullYear());
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => { if (!id && profiles.length) go(`/ziwei/${(profiles.find((p) => p.relation === '本人') || profiles[0]).id}`); }, [id, profiles]);
  const { data: z, error, loading } = useLoad(() => (id ? api.get(`/api/profiles/${id}/ziwei?year=${year}`) : Promise.resolve(null)), [id, year]);
  if (!profiles.length) return <Page title="紫微" sub="紫微斗数"><NeedProfile /></Page>;
  const A = (k: string, label: string, value?: string, basis?: string) => ({ kind: 'ziwei', refId: id, itemKey: k, label, value, basis, year });
  const selB = z ? (sel ?? BR.indexOf(z.mingBranch)) : 0;
  const starText = (p: any) => p.stars.map((s: any) => `${s.name}${s.hua || ''}`).join('、');
  return (
    <Page title="紫微" sub="紫微斗数">
      <div className="row" style={{ marginBottom: '1rem', alignItems: 'flex-end' }}>
        <ProfilePicker value={id} onChange={(v) => go(`/ziwei/${v}`)} />
        <label className="field">{t('流年')}<input type="number" min={1901} max={2099} value={year} onChange={(e) => setYear(Number(e.target.value) || year)} style={{ width: 100 }} /></label>
      </div>
      {loading && <Spinner />}
      <ErrorText msg={error} />
      {z && (
        <>
          <div className="zw-board" role="table" aria-label={t('紫微斗数命盘')}>
            {z.palaces.map((p: any) => {
              const selP = z.palaces[selB];
              const inSf = selP?.sanfang?.includes(p.branch);
              const [r, c] = CELL[BR[p.branch]];
              const main = p.stars.filter((s: any) => s.type === '主星');
              const other = p.stars.filter((s: any) => s.type !== '主星');
              return (
                <div key={p.branch} className={`zw-cell ${p.name === '命宫' ? 'ming' : ''} ${p.liunianYear ? 'ln' : ''} ${inSf ? 'sf' : ''} ${selP?.branch === p.branch ? 'sel' : ''}`} style={{ gridRow: r, gridColumn: c }} role="cell" onClick={() => setSel(p.branch)}>
                  <div className="zw-main">{main.length ? main.map((s: any) => <span key={s.name}>{s.name}{s.brightness && <sub className={`bright b-${s.brightness}`}>{t(s.brightness)}</sub>}{s.hua && <em className={`hua hua-${s.hua.slice(1)}`}>{s.hua.slice(1)}</em>}{s.dxHua && <em className="hua dx" title={t('大限四化')}>{t('限')}{s.dxHua.slice(1)}</em>}{s.lnHua && <em className="hua ln" title={t('流年四化')}>{t('流')}{s.lnHua.slice(1)}</em>}</span>) : <span className="muted small">{t('空宫')}</span>}</div>
                  <div className="zw-aux">{other.map((s: any) => <span key={s.name} className={s.type === '煞星' ? 'sha' : s.type === '吉星' ? 'ji' : ''}>{s.name}{s.hua && <em className="hua">{s.hua.slice(1)}</em>}{s.dxHua && <em className="hua dx">{t('限')}{s.dxHua.slice(1)}</em>}{s.lnHua && <em className="hua ln">{t('流')}{s.lnHua.slice(1)}</em>}</span>)}</div>
                  {p.flowStars?.length > 0 && <div className="zw-flow">{p.flowStars.map((f: string) => <span key={f}>{t(f)}</span>)}</div>}
                  <div className="zw-foot">
                    <span className="zw-name">{t(p.name)}{p.isShen && <small>·{t('身')}</small>}{p.isDaxian && <small className="tag">{t('限')}</small>}{p.isXiaoxian && <small className="tag">{t('小')}</small>}</span>
                    <span className="muted small">{p.daxian.from}–{p.daxian.to}</span>
                    <span className="zw-gz">{p.ganzhi}</span>
                  </div>
                  <span className="zw-ask"><Ask anchor={A(`palace:${p.name}`, `${p.name}（${p.ganzhi}）`, starText(p) || '空宫', `大限${p.daxian.from}–${p.daxian.to}岁${p.isShen ? '，身宫所在' : ''}${p.liunianYear ? `，${p.liunianYear}年流年命宫` : ''}`)} /></span>
                </div>
              );
            })}
            <div className="zw-center" style={{ gridRow: '2 / 4', gridColumn: '2 / 4' }}>
              <p className="zw-title">{z.juName}</p>
              <p className="small">{z.yearGanzhi}{t('年')} · {t('属')}{z.zodiac} · {z.gender === 'male' ? t('男') : t('女')} · {z.hourBranch}</p>
              <p className="small muted">{z.lunar}</p>
              <p className="small">{t('命宫')} {z.mingBranch} · {t('身宫')} {t(z.shenPalaceName)}<br />{t('命主')} {z.mingZhu} · {t('身主')} {z.shenZhu}</p>
              <p className="small">{t('生年四化')}：{z.sihua.map((s: any) => `${s.star}${s.hua.slice(1)}`).join(' ')}<Ask anchor={A('sihua', '生年四化', z.sihua.map((s: any) => s.star + s.hua).join('、'))} /></p>
              <p className="small">{t('当前大限')}：{z.currentDaxian || '—'}<br />{year}{t('年流年命宫在')} {z.liunianBranch} · {t('小限在')} {z.xiaoxianBranch}</p>
            </div>
          </div>
          <div className="row no-print" style={{ margin: '.75rem 0' }}>
            <button className="primary" onClick={() => ask(A('free', '整张紫微盘', `${z.juName}，命宫${z.mingBranch}，${z.currentDaxian || ''}`, z.mingSummary))}>{t('就这张命盘自由提问')}</button>
            <button onClick={() => window.print()}>{t('打印 / 存为 PDF')}</button>
          </div>
          <p className="small muted">{z.notes.join('；')}。{t('红色边框为命宫，蓝色底为当年流年命宫。点击任一宫位查看释义，浅色底为该宫的三方四正。「限」为大限四化，「流」为流年四化；主星右下小字为庙旺利陷，蓝色小字为流年流曜。')}</p>
          {(() => {
            const p = z.palaces[selB];
            const nm = (b: number) => z.palaces[b];
            return (
              <section className="panel zw-detail">
                <h3 style={{ marginTop: 0 }}>{t(p.name)}（{p.ganzhi}）<Ask anchor={A(`palace:${p.name}`, `${p.name}（${p.ganzhi}）`, starText(p) || '空宫', p.reading)} /></h3>
                <TxNote /><p>{x(p.reading)}</p>
                <p className="small muted">{t('三方四正')}：{p.sanfang.map((b: number) => `${t(nm(b).name)}${nm(b).stars.filter((x: any) => x.type === '主星').map((x: any) => x.name).join('') ? '（' + nm(b).stars.filter((x: any) => x.type === '主星').map((x: any) => x.name).join('、') + '）' : ''}`).join(' · ')}</p>
                <p className="small muted">{t('大限')} {p.daxian.from}–{p.daxian.to}{t('岁')}{p.isDaxian ? ` · ${t('当前大限')}` : ''}{p.isXiaoxian ? ` · ${year}${t('年小限')}` : ''}{p.liunianYear ? ` · ${year}${t('年流年命宫')}` : ''}</p>
              </section>
            );
          })()}
          <div className="grid2">
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{t('大限四化')}<Ask anchor={A('dxsihua', '大限四化', (z.daxianSihua || []).map((s: any) => s.star + s.hua).join('、'), z.currentDaxian)} /></h3>
              <p className="small">{z.currentDaxian}</p>
              <p>{(z.daxianSihua || []).map((s: any) => <span key={s.hua} className={`chip ${s.hua === '化忌' ? 'bad' : 'good'}`}>{s.star}{s.hua}</span>)}</p>
            </section>
            <section className="panel">
              <h3 style={{ marginTop: 0 }}>{year}{t('年流年四化')}<Ask anchor={A('lnsihua', `${year}年流年四化`, z.liunianSihua.map((s: any) => s.star + s.hua).join('、'))} /></h3>
              <p className="small">{t('流年命宫')} {z.liunianBranch} · {t('小限')} {z.xiaoxianBranch}</p>
              <p>{z.liunianSihua.map((s: any) => <span key={s.hua} className={`chip ${s.hua === '化忌' ? 'bad' : 'good'}`}>{s.star}{s.hua}</span>)}</p>
            </section>
          </div>
          <InsightView insight={z.insight} mk={A} />
          <Reading kind="ziwei" refId={id} extra={{ year }} label="紫微命盘解读" />
        </>
      )}
    </Page>
  );
}
