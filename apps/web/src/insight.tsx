// 吉凶一览 · 推演过程 · 趋吉避凶方案（各模块通用）
import React from 'react';
import { Ask, TxNote, useApp, useTx } from './lib';
import { BookRefs, useBookRefs } from './books';

type Mk = (itemKey: string, label: string, value?: string, basis?: string) => any;

export function InsightView({ insight, mk, title }: { insight: any; mk: Mk; title?: string }) {
  const { t } = useApp();
  const x = useTx();
  // 每一条找出书中讲到它的原文（一次请求；钩子须在提前返回之前）
  const a0 = mk('_', '_');
  const from = { kind: a0.kind, ref: a0.refId };
  const ins = insight || { good: [], bad: [], derivation: [], plan: [] };
  const items = [...ins.good.map((g: any) => g.text), ...ins.bad.map((b: any) => b.text), ...ins.derivation.map((d: any) => `${d.step}：${d.result}。${d.basis || ''}`), ...ins.plan.map((p: any) => `${p.risk}。${p.why}`)];
  const refs = useBookRefs(a0.kind, items);
  if (!insight) return null;
  const { good, bad, derivation, plan, general, summary } = insight;
  const nG = good.length, nB = bad.length, nD = derivation.length;
  const r = (i: number) => <BookRefs hits={refs?.[i]?.slice(0, 1)} from={from} />;
  return (
    <div className="insight">
      <h2>{t(title || '吉凶一览')}<Ask anchor={mk('insight:summary', '吉凶一览', summary, [...good.map((g: any) => '有利：' + g.text), ...bad.map((b: any) => '不利：' + b.text)].join('；'))} /></h2>
      <TxNote /><p className="small muted">{x(summary)}{t('好的与不好的都如实列出；不利之处见下方「趋吉避凶方案」。')}</p>
      <div className="grid2 gb">
        <section className="panel good-list">
          <h3 style={{ marginTop: 0 }}>{t('有利')}（{good.length}）</h3>
          {good.length ? <ul>{good.map((g: any, i: number) => <li key={i}><span className="chip good">{t(g.aspect)}</span>{x(g.text)}{r(i)}</li>)}</ul> : <p className="small muted">{t('暂无明显有利因素。')}</p>}
        </section>
        <section className="panel bad-list">
          <h3 style={{ marginTop: 0 }}>{t('不利')}（{bad.length}）</h3>
          {bad.length ? <ul>{bad.map((b: any, i: number) => <li key={i}><span className="chip bad">{t(b.aspect)}</span>{x(b.text)}{r(nG + i)}</li>)}</ul> : <p className="small muted">{t('暂无明显不利因素。')}</p>}
        </section>
      </div>

      <details className="panel derive" open>
        <summary><strong>{t('推演过程')}</strong> <span className="small muted">{t('从排盘到结论的每一步与依据')}</span></summary>
        <ol>
          {derivation.map((s: any, i: number) => (
            <li key={i}>
              <span className="d-step">{t(s.step)}</span>
              <span className="d-res">{x(s.result)}</span>
              <Ask anchor={mk(`derive:${s.step}`, `推演·${s.step}`, s.result, s.basis)} />
              {s.basis && <div className="small muted">{x(s.basis)}</div>}
              {r(nG + nB + i)}
            </li>
          ))}
        </ol>
      </details>

      <h2>{t('趋吉避凶方案')}<Ask anchor={mk('plan', '趋吉避凶方案', plan.map((p: any) => p.risk).join('；'))} /></h2>
      {plan.length === 0 && <p className="small muted">{t('没有需要特别规避的风险点。')}</p>}
      <div className="plan-list">
        {plan.map((p: any) => (
          <section key={p.key} className={`panel plan sev-${p.severity}`}>
            <h3 style={{ marginTop: 0 }}>
              <span className={`chip ${p.severity === '高' ? 'bad' : ''}`}>{t('风险')}{t(p.severity)}</span> {x(p.risk)}
              <Ask anchor={mk(`plan:${p.key}`, `规避方案：${p.risk}`, p.actions.join('；'), `${p.why}${p.timing ? '；时间：' + p.timing : ''}${p.avoid?.length ? '；避免：' + p.avoid.join('、') : ''}`)} />
            </h3>
            <p className="small muted">{t('原因')}：{x(p.why)}{r(nG + nB + nD + plan.indexOf(p))}</p>
            <ol className="plan-actions">{p.actions.map((a: string, i: number) => <li key={i}>{x(a)}</li>)}</ol>
            {p.timing && <p className="small"><strong>{t('时间')}</strong>　{x(p.timing)}</p>}
            {p.avoid?.length > 0 && <p className="small"><strong>{t('避免')}</strong>　{x(p.avoid.join('；'))}</p>}
          </section>
        ))}
      </div>
      {general?.length > 0 && (
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>{t('日常调和')}</h3>
          <ul className="small">{general.map((g: string, i: number) => <li key={i}>{x(g)}</li>)}</ul>
        </section>
      )}
      <p className="small muted">{t('方案依传统命理推断，旨在提醒风险、帮助做好准备；命理只反映倾向，实际结果取决于个人的选择与行动。每一项都可以点「问」继续追问具体做法。')}</p>
    </div>
  );
}
