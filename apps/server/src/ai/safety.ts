// 内容安全与知识库（数据库部分）；规则与检索算法在 @yijing/core
import { DEFAULT_CRISIS_MESSAGE, classifyInput, defaultKnowledge, retrieveFrom, type KnowledgeRow, type SafetyVerdict } from '@yijing/core';
import { getSetting, q } from '../db';
import { now } from '../util';

export { DEFAULT_CRISIS_MESSAGE, type SafetyVerdict };

export function checkInput(text: string, userId?: string): SafetyVerdict {
  const v = classifyInput(text, getSetting('crisisMessage', DEFAULT_CRISIS_MESSAGE));
  if (v.action === 'crisis') q.run('INSERT INTO moderation_logs(user_id, kind, excerpt, created_at) VALUES(?,?,?,?)', userId ?? null, 'crisis', text.slice(0, 80), now());
  return v;
}

// ---------- 知识库 ----------
export function seedKnowledge() {
  const n = q.get('SELECT COUNT(*) AS n FROM knowledge')?.n || 0;
  if (n > 0) return;
  for (const k of defaultKnowledge()) q.run('INSERT INTO knowledge(source, title, content, tags) VALUES(?,?,?,?)', k.source, k.title, k.content, k.tags);
}

/** 关键词检索（后续可替换为向量检索） */
export function retrieve(terms: string[], limit = 6): string[] {
  return retrieveFrom(q.all('SELECT source, title, content, tags FROM knowledge') as unknown as KnowledgeRow[], terms, limit);
}
