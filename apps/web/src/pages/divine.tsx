import { ALL_HEXAGRAMS } from '@yijing/engine';
import React, { useState } from 'react';
import { Ask, ErrorText, Page, Reading, Spinner, TxNote, api, go, useApp, useLoad, useRoute, useTx } from '../lib';
import { InsightView } from '../insight';
import { PlainSummary } from '../plain';

export function Hexagram({ lines, moving = [], size = 96 }: { lines: number[]; moving?: number[]; size?: number }) {
  const h = size, w = size * 0.9, gap = h / 6;
  return (
    <svg width={w + 20} height={h} viewBox={`0 0 ${w + 20} ${h}`} aria-hidden>
      {lines.map((l, i) => {
        const y = h - (i + 1) * gap + gap * 0.3;
        const th = gap * 0.42;
        const isMove = moving.includes(i + 1);
        const fill = 'var(--dai)';
        return (
          <g key={i}>
            {l ? <rect x={0} y={y} width={w} height={th} fill={fill} rx={1} /> : <><rect x={0} y={y} width={w * 0.42} height={th} fill={fill} rx={1} /><rect x={w * 0.58} y={y} width={w * 0.42} height={th} fill={fill} rx={1} /></>}
            {isMove && <text x={w + 6} y={y + th} fontSize={th * 1.6} fill="var(--zhusha)">{l ? '○' : '×'}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function DivinePage() {
  const { path } = useRoute();
  const id = path.split('/')[2];
  return id ? <DivineRecord id={id} /> : <DivineNew />;
}

const VALUE_LABEL: Record<number, string> = { 6: '老阴（动）', 7: '少阳', 8: '少阴', 9: '老阳（动）' };

function DivineNew() {
  const { t, config } = useApp();
  const [tab, setTab] = useState<'liuyao' | 'meihua'>('liuyao');
  const [question, setQuestion] = useState('');
  const [category, setCategory] = useState('其他');
  const [gender, setGender] = useState('male');
  const [method, setMethod] = useState<'coins' | 'manual'>('coins');
  const [values, setValues] = useState<number[]>([]);
  const [coins, setCoins] = useState<number[]>([3, 3, 3]);
  const [spinning, setSpinning] = useState(false);
  const [manual, setManual] = useState<number[]>([7, 7, 7, 7, 7, 7]);
  const [mhMethod, setMhMethod] = useState<'time' | 'numbers'>('time');
  const [nums, setNums] = useState({ a: '', b: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const toss = () => {
    if (values.length >= 6 || spinning) return;
    setSpinning(true);
    const buf = new Uint8Array(3);
    crypto.getRandomValues(buf);
    const c = [...buf].map((b) => (b & 1 ? 3 : 2));
    setTimeout(() => { setCoins(c); setValues((v) => [...v, c.reduce((s, x) => s + x, 0)]); setSpinning(false); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600);
  };
  const submitLiuyao = async (vals: number[]) => {
    setErr(''); setBusy(true);
    try {
      const r = await api.post('/api/liuyao', { question, category, gender, values: vals, method: method === 'manual' ? 'manual' : 'coins', tzOffset: -new Date().getTimezoneOffset() });
      go(`/divine/${r.id}`);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const submitMeihua = async () => {
    setErr(''); setBusy(true);
    try {
      const r = await api.post('/api/meihua', { method: mhMethod, a: Number(nums.a), b: Number(nums.b), question, tzOffset: -new Date().getTimezoneOffset() });
      go(`/divine/${r.id}`);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <Page title="占卜" sub="六爻 · 梅花易数">
      <p className="lead">{t('一事一占，心诚则灵。先把想问的事写清楚，再起卦。')}</p>
      <div className="seg" role="tablist" style={{ marginBottom: '1rem' }}>
        <button role="tab" aria-pressed={tab === 'liuyao'} aria-selected={tab === 'liuyao'} onClick={() => setTab('liuyao')}>{t('六爻')}</button>
        <button role="tab" aria-pressed={tab === 'meihua'} aria-selected={tab === 'meihua'} onClick={() => setTab('meihua')}>{t('梅花易数')}</button>
      </div>
      <section className="panel">
        <label className="field">{t('所问之事')}<textarea value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} placeholder={t('例如：今年下半年换工作是否顺利？')} /></label>
        {tab === 'liuyao' && (
          <div className="row" style={{ marginTop: '.75rem' }}>
            <label className="field">{t('问事类别')}<select value={category} onChange={(e) => setCategory(e.target.value)}>{(config?.questionCategories || ['其他']).map((c: string) => <option key={c} value={c}>{t(c)}</option>)}</select></label>
            <div className="field"><span>{t('问卦人')}</span><div className="seg">{[['male', '男'], ['female', '女']].map(([v, l]) => <button type="button" key={v} aria-pressed={gender === v} onClick={() => setGender(v)}>{t(l)}</button>)}</div></div>
            <div className="field"><span>{t('起卦方式')}</span><div className="seg">
              <button aria-pressed={method === 'coins'} onClick={() => { setMethod('coins'); setValues([]); }}>{t('铜钱摇卦')}</button>
              <button aria-pressed={method === 'manual'} onClick={() => setMethod('manual')}>{t('手动装卦')}</button>
            </div></div>
          </div>
        )}
      </section>

      {tab === 'liuyao' && method === 'coins' && (
        <section className="panel" style={{ textAlign: 'center' }}>
          <p className="muted small">{t('默念所问之事，点击摇卦，共六次，自下而上成卦。')}</p>
          <div className="coins" aria-live="polite">
            {coins.map((c, i) => <div key={i} className={`coin ${spinning ? 'spin' : ''}`} aria-label={c === 3 ? t('字面') : t('背面')}>{!spinning && (c === 3 ? '字' : '背')}</div>)}
          </div>
          <div className="row" style={{ justifyContent: 'center', alignItems: 'center' }}>
            <Hexagram lines={values.map((v) => (v === 7 || v === 9 ? 1 : 0))} moving={values.map((v, i) => (v === 6 || v === 9 ? i + 1 : 0)).filter(Boolean)} size={110} />
            <ol className="small" style={{ textAlign: 'left' }}>{values.map((v, i) => <li key={i}>{t('第{n}爻', { n: i + 1 })}：{t(VALUE_LABEL[v])}</li>)}</ol>
          </div>
          {values.length < 6 ? (
            <button className="primary" onClick={toss} disabled={spinning}>{t('摇卦（第 {n} 次）', { n: values.length + 1 })}</button>
          ) : (
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="primary" onClick={() => submitLiuyao(values)} disabled={busy}>{t('排卦')}</button>
              <button onClick={() => setValues([])}>{t('重新摇卦')}</button>
            </div>
          )}
        </section>
      )}
      {tab === 'liuyao' && method === 'manual' && (
        <section className="panel">
          <p className="muted small">{t('已用实物铜钱摇出卦象时，可在此自下而上录入每一爻。')}</p>
          {[5, 4, 3, 2, 1, 0].map((i) => (
            <label key={i} className="row" style={{ alignItems: 'center', marginBottom: '.35rem' }}>
              <span style={{ width: '4em' }}>{t('第{n}爻', { n: i + 1 })}</span>
              <select value={manual[i]} onChange={(e) => setManual((m) => m.map((x, j) => (j === i ? Number(e.target.value) : x)))}>
                {[7, 8, 9, 6].map((v) => <option key={v} value={v}>{t(VALUE_LABEL[v])}</option>)}
              </select>
            </label>
          ))}
          <button className="primary" onClick={() => submitLiuyao(manual)} disabled={busy}>{t('排卦')}</button>
        </section>
      )}
      {tab === 'meihua' && (
        <section className="panel">
          <div className="seg" style={{ marginBottom: '.75rem' }}>
            <button aria-pressed={mhMethod === 'time'} onClick={() => setMhMethod('time')}>{t('时间起卦')}</button>
            <button aria-pressed={mhMethod === 'numbers'} onClick={() => setMhMethod('numbers')}>{t('数字起卦')}</button>
          </div>
          {mhMethod === 'time' ? <p className="muted small">{t('以此刻的农历年、月、日、时起卦。')}</p> : (
            <div className="row">
              <label className="field">{t('第一个数')}<input type="number" min={1} value={nums.a} onChange={(e) => setNums({ ...nums, a: e.target.value })} /></label>
              <label className="field">{t('第二个数')}<input type="number" min={1} value={nums.b} onChange={(e) => setNums({ ...nums, b: e.target.value })} /></label>
            </div>
          )}
          <p className="muted small">{mhMethod === 'numbers' && t('凭直觉想到的两个数即可，第一个数定上卦，第二个数定下卦。')}</p>
          <button className="primary" onClick={submitMeihua} disabled={busy || (mhMethod === 'numbers' && (!nums.a || !nums.b))}>{t('起卦')}</button>
        </section>
      )}
      <ErrorText msg={err} />
      {busy && <Spinner />}
    </Page>
  );
}

function DivineRecord({ id }: { id: string }) {
  const { t } = useApp();
  const { data, error, loading, reload } = useLoad(() => api.get(`/api/records/${id}`), [id]);
  if (loading && !data) return <Page title="占卜"><Spinner /></Page>;
  if (error) return <Page title="占卜"><ErrorText msg={error} /></Page>;
  const r = data.result;
  const fb = async (v: string) => { await api.post(`/api/records/${id}/feedback`, { feedback: v }); reload(); };
  return (
    <Page title="卦象" sub={data.kind === 'liuyao' ? '六爻' : '梅花易数'}>
      <p className="lead">{data.input?.question ? `${t('所问')}：${data.input.question}` : t('未填写所问之事')}</p>
      <PlainSummary kind={data.kind} result={r} insight={data.insight} title={data.kind === 'liuyao' ? '六爻' : '梅花易数'} anchor={{ kind: data.kind, refId: id, itemKey: 'free', label: '整个卦' }} />
      {data.kind === 'liuyao' ? <LiuyaoView r={r} id={id} /> : <MeihuaView r={r} id={id} />}
      <InsightView insight={data.insight} mk={(itemKey, label, value, basis) => ({ kind: data.kind, refId: id, itemKey, label, value, basis })} />
      <section className="panel small">
        <span>{t('事后回看：这一卦')} </span>
        {['应验', '部分应验', '未应验'].map((v) => <button key={v} className={data.feedback === v ? 'primary' : ''} onClick={() => fb(v)} style={{ marginRight: '.5rem' }}>{t(v)}</button>)}
        <span className="muted">{t('记录应验情况，日后可回看自己的卦例。')}</span>
      </section>
      <Reading kind={data.kind} refId={id} label="解卦" />
      <p><a href="#/divine">{t('再起一卦')}</a></p>
    </Page>
  );
}

function LiuyaoView({ r, id }: { r: any; id: string }) {
  const { t } = useApp();
  const x = useTx();
  const A = (k: string, label: string, value?: string, basis?: string) => ({ kind: 'liuyao', refId: id, itemKey: k, label, value, basis });
  return (
    <>
      <p className="small muted">{r.time.solar} · {r.time.yearGz}{t('年')} {r.time.monthGz}{t('月')} {r.time.dayGz}{t('日')} {r.time.hourGz}{t('时')} · {t('旬空')} {r.kongwang.join('')}</p>
      <div className="gua panel">
        <figure><Hexagram lines={r.main.lines} moving={r.movingPositions} size={120} /><figcaption>{r.main.fullName}<Ask anchor={A('main', `本卦${r.main.fullName}`, r.main.judgment, `${r.main.palaceName}${r.main.palaceOrder}`)} /><ZhouyiLink h={r.main} from={`liuyao:${id}`} /></figcaption><div className="small muted">{r.main.palaceName} · {r.main.palaceOrder}</div></figure>
        {r.changed && <figure><Hexagram lines={r.changed.lines} size={120} /><figcaption>{r.changed.fullName}<Ask anchor={A('changed', `变卦${r.changed.fullName}`, r.changed.judgment)} /><ZhouyiLink h={r.changed} from={`liuyao:${id}`} /></figcaption><div className="small muted">{t('变卦')}</div></figure>}
        <figure><Hexagram lines={r.hu.lines} size={80} /><figcaption className="small">{r.hu.fullName}</figcaption><div className="small muted">{t('互卦')}</div></figure>
        <div style={{ flex: 1, minWidth: 220 }}>
          <p style={{ fontFamily: 'var(--serif)' }}>{r.main.name}：{r.main.judgment}</p>
          <p className="small">{t('用神')}：{x(r.yongshen.note)}<Ask anchor={A('yongshen', `用神${r.yongshen.liuqin}`, r.yongshen.note)} /></p>
        </div>
      </div>
      <div className="scroll-x">
        <table className="plain yao-table">
          <thead><tr><th>{t('六神')}</th><th className="hide-mobile">{t('伏神')}</th><th>{t('六亲')}</th><th>{t('干支')}</th><th>{t('爻象')}</th><th>{t('世应')}</th><th>{t('变爻')}</th><th className="hide-mobile">{t('月建 / 日辰')}</th><th /></tr></thead>
          <tbody>
            {[...r.lines].reverse().map((l: any) => (
              <tr key={l.position} className={r.yongshen.positions.includes(l.position) ? 'yong' : ''}>
                <td>{l.liushen}</td>
                <td className="hide-mobile muted">{l.fushen ? `${l.fushen.liuqin}${l.fushen.ganzhi}` : ''}</td>
                <td>{l.liuqin}{r.yongshen.positions.includes(l.position) && <span className="chip good" style={{ marginLeft: 4 }}>{t('用')}</span>}</td>
                <td><span className={`el-${l.element}`}>{l.ganzhi}{l.element}</span>{l.kong && <span className="small" style={{ color: 'var(--zhusha)' }}> {t('空')}</span>}</td>
                <td className={l.moving ? 'moving' : ''}>{l.yang ? '▅▅▅' : '▅ ▅'} {l.moving ? (l.yang ? '○' : '×') : ''}</td>
                <td>{l.shi ? t('世') : l.ying ? t('应') : ''}</td>
                <td className="small">{l.changed ? `${l.changed.liuqin}${l.changed.ganzhi}（${l.changed.relation}）` : ''}</td>
                <td className="hide-mobile small muted">{l.monthRelation} / {l.dayRelation} · {l.strength}</td>
                <td><Ask anchor={A(`line:${l.position}`, `第${l.position}爻 ${l.liuqin}${l.ganzhi}`, `${l.liushen}，${l.yang ? '阳' : '阴'}爻${l.moving ? '发动' : ''}${l.shi ? '，世爻' : l.ying ? '，应爻' : ''}${l.kong ? '，旬空' : ''}${l.changed ? `，变${l.changed.ganzhi}${l.changed.relation}` : ''}`, `月建${l.monthRelation}，日辰${l.dayRelation}，${l.strength}`)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.judgement && (
        <section className="panel judge">
          <h3 style={{ marginTop: 0 }}>{t('断卦要点')} <span className={`chip ${['吉', '小吉'].includes(r.judgement.verdict) ? 'good' : ['偏忧', '凶'].includes(r.judgement.verdict) ? 'bad' : ''}`}>{t('倾向')}：{t(r.judgement.verdict)}</span>
            <Ask anchor={A('judgement', '断卦要点', `${r.judgement.verdict}：${r.judgement.summary}`, r.judgement.points.map((p: any) => `${p.title}：${p.text}`).join(''))} /></h3>
          <TxNote /><p>{x(r.judgement.summary)}</p>
          <ol className="judge-list">
            {r.judgement.points.map((p: any) => (
              <li key={p.title} className={p.tone}><strong>{t(p.title)}</strong>　{x(p.text)}<Ask anchor={A(`judge:${p.title}`, p.title, p.text)} /></li>
            ))}
          </ol>
          <p className="small"><strong>{t('应期参考')}</strong>　{x(r.judgement.yingqi)}{r.judgement.yingqiDates?.length ? <><br /><span className="muted">{t('最近对应日期')}：{r.judgement.yingqiDates.map((d: any) => `${d.label} ${d.date.slice(5)}`).join('、')}</span></> : null}</p>
          <p className="small muted">{t('以上为按传统六爻规则自动推断的要点，同一卦在不同问题、不同断法下会有不同解读，仅供参考。')}</p>
        </section>
      )}
    </>
  );
}

function MeihuaView({ r, id }: { r: any; id: string }) {
  const { t } = useApp();
  const x = useTx();
  const A = (k: string, label: string, value?: string, basis?: string) => ({ kind: 'meihua', refId: id, itemKey: k, label, value, basis });
  return (
    <>
      <p className="small muted">{r.method} · {Object.entries(r.numbers).map(([k, v]) => `${k}${v}`).join('，')} · {t('动爻')} {r.movingLine}</p>
      <div className="gua panel">
        {([['本卦', r.main, [r.movingLine]], ['互卦', r.hu, []], ['变卦', r.changed, []]] as const).map(([k, h, mv]) => (
          <figure key={k}><Hexagram lines={h.lines} moving={mv as number[]} size={110} /><figcaption>{h.fullName}<Ask anchor={A(k, `${k}${h.fullName}`, h.judgment)} /><ZhouyiLink h={h} from={`meihua:${id}`} /></figcaption><div className="small muted">{t(k)}</div></figure>
        ))}
      </div>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('体用')}：{r.relation} · {r.verdict}<Ask anchor={A('tiyong', `体用：${r.relation}`, `体${r.ti.trigram}${r.ti.element}，用${r.yong.trigram}${r.yong.element}，${r.verdict}`, r.explanation)} /></h3>
        <p>{t('体卦')} {r.ti.trigram}（{r.ti.element}，{r.ti.position}） · {t('用卦')} {r.yong.trigram}（{r.yong.element}，{r.yong.position}）</p>
        <TxNote /><p className="small">{x(`${r.explanation}。${r.season.tiState}。`)}</p>
        <ul className="small">{r.stages.map((s: any) => <li key={s.stage}>{t(s.stage)}：{s.hexagram}（{x(s.relation)}）</li>)}</ul>
        {r.yingqi && <p className="small"><strong>{t('应期参考')}</strong>　{x(r.yingqi)}<Ask anchor={A('yingqi', '应期', r.yingqi)} /></p>}
      </section>
      {r.xiang && (
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>{t('万物类象')}<Ask anchor={A('xiang', '体用类象', `体${r.xiang.ti.trigram}：${r.xiang.ti.people}；用${r.xiang.yong.trigram}：${r.xiang.yong.people}`)} /></h3>
          <p className="small muted">{t('体卦代表自己，用卦代表所问之事或对方。类象可用来对应人物、身体、物品与方位。')}</p>
          <div className="scroll-x">
            <table className="plain small">
              <thead><tr><th /><th>{t('体卦')} {r.xiang.ti.trigram}</th><th>{t('用卦')} {r.xiang.yong.trigram}</th></tr></thead>
              <tbody>
                {([['人物', 'people'], ['身体', 'body'], ['事物', 'things'], ['动物', 'animal'], ['时令', 'season'], ['颜色', 'color'], ['方位', 'direction'], ['先天数', 'number']] as const).map(([k, f]) => (
                  <tr key={f}><th>{t(k)}</th><td>{x(String(r.xiang.ti[f]))}</td><td>{x(String(r.xiang.yong[f]))}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

/** 卦名旁：跳到《周易》该卦的卦辞爻辞 */
function ZhouyiLink({ h, from }: { h: any; from: string }) {
  const { t } = useApp();
  const n = h?.number || ALL_HEXAGRAMS().find((x) => x.fullName === h?.fullName)?.number;
  if (!n) return null;
  return <a className="book-ref" style={{ marginLeft: '.4rem' }} href={`#/books/zhouyi/${n}?from=${from}`} title={t('《周易》原文')}>周易</a>;
}
