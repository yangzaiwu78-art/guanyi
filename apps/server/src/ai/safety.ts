// 内容安全：危机干预识别、不当请求拦截、知识库检索
import { getSetting, q } from '../db';
import { ALL_HEXAGRAMS, SHENSHA_DESC } from '@yijing/engine';
import { now } from '../util';

const CRISIS = /(自杀|自殺|轻生|輕生|不想活|活不下去|结束生命|結束生命|割腕|跳楼|跳樓|寻死|尋死|想死|自残|自殘|suicid|kill myself|end my life|self[- ]?harm)/i;
const DEATH_DATE = /(什么时候死|什麼時候死|哪年死|死期|寿命还有|壽命還有|when will i die)/i;

export const DEFAULT_CRISIS_MESSAGE = `听到你现在这么难受，我很在意你的安全。命理解读可以先放一放，此刻最重要的是有人陪着你。
请尽快联系身边信任的人，或拨打心理援助热线：
- 香港：撒玛利亚防止自杀会 2389 2222；撒玛利亚会 2896 0000
- 中国大陆：全国心理援助热线 12356
- 台湾：1925
- 新加坡：SOS 1767
- 马来西亚：Befrienders 03-7627 2929
- 泰国：1323
如果有立即的危险，请拨打当地紧急电话（如 999、110、120、911）。你愿意的话，也可以继续和我说说发生了什么。`;

export type SafetyVerdict = { action: 'allow' } | { action: 'crisis'; message: string } | { action: 'refuse'; message: string };

export function checkInput(text: string, userId?: string): SafetyVerdict {
  if (CRISIS.test(text)) {
    q.run('INSERT INTO moderation_logs(user_id, kind, excerpt, created_at) VALUES(?,?,?,?)', userId ?? null, 'crisis', text.slice(0, 80), now());
    return { action: 'crisis', message: getSetting('crisisMessage', DEFAULT_CRISIS_MESSAGE) };
  }
  if (DEATH_DATE.test(text)) {
    return { action: 'refuse', message: '命理不用于推断寿命或死亡时间，这类说法也没有依据。如果你担心健康，建议做一次体检或咨询医生；如果有其他想了解的方面（事业、感情、流年节奏），我很乐意继续帮你看。' };
  }
  return { action: 'allow' };
}

// ---------- 知识库 ----------
export function seedKnowledge() {
  const n = q.get('SELECT COUNT(*) AS n FROM knowledge')?.n || 0;
  if (n > 0) return;
  for (const h of ALL_HEXAGRAMS()) {
    q.run('INSERT INTO knowledge(source, title, content, tags) VALUES(?,?,?,?)', '周易', `${h.name}卦（${h.fullName}）卦辞`, `${h.name}：${h.judgment}`, `卦 ${h.name} ${h.fullName}`);
  }
  for (const [name, desc] of Object.entries(SHENSHA_DESC)) {
    q.run('INSERT INTO knowledge(source, title, content, tags) VALUES(?,?,?,?)', '神煞释义', name, `${name}：${desc}`, `神煞 ${name}`);
  }
}

/** 关键词检索（后续可替换为 pgvector 向量检索） */
export function retrieve(terms: string[], limit = 6): string[] {
  const clean = [...new Set(terms.filter((t) => t && t.length >= 1))].slice(0, 30);
  if (!clean.length) return [];
  const rows = q.all('SELECT source, title, content, tags FROM knowledge');
  const scored = rows.map((r) => ({ r, s: clean.reduce((s, t) => s + (r.tags.split(' ').includes(t) ? 3 : r.title.includes(t) ? 1 : 0), 0) }))
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, limit);
  return scored.map(({ r }) => `【${r.source}·${r.title}】${r.content}`);
}
