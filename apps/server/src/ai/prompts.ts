// 提示词版本管理（数据库）；提示词正文与拼装函数在 @yijing/core
import { BASE_RULES, DEFAULT_PROMPTS, composeSystem } from '@yijing/core';
import { q } from '../db';
import { newId, now } from '../util';

export { BASE_RULES, DEFAULT_PROMPTS };

export function activePrompt(task: string): { content: string; version: number } {
  const r = q.get('SELECT content, version FROM prompts WHERE task = ? AND active = 1 ORDER BY version DESC LIMIT 1', task);
  if (r) return { content: r.content, version: r.version };
  return { content: DEFAULT_PROMPTS[task] || '', version: 0 };
}

export function savePrompt(task: string, content: string, note = '', activate = true) {
  const v = (q.get('SELECT MAX(version) AS v FROM prompts WHERE task = ?', task)?.v || 0) + 1;
  if (activate) q.run('UPDATE prompts SET active = 0 WHERE task = ?', task);
  q.run('INSERT INTO prompts(id, task, version, content, active, note, created_at) VALUES(?,?,?,?,?,?,?)', newId('pr_'), task, v, content, activate ? 1 : 0, note, now());
  return v;
}

export function buildSystem(task: string, lang: string, context: unknown, knowledge: string[]): { system: string; version: number } {
  const p = activePrompt(task);
  return { system: composeSystem(task, lang, context, knowledge, p.content), version: p.version };
}
