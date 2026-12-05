// 业务服务：档案、排盘计算、记录读写、AI 上下文构建
import { type BirthInput } from '@yijing/engine';
import { buildReadingContext, insightOf, normalizeProfile, type Dal } from '@yijing/core';
import { q } from './db';
import { HttpError, decrypt, encrypt, newId, now, type User } from './util';

export interface ProfileInput { name: string; relation?: string; gender: 'male' | 'female'; birth: Omit<BirthInput, 'gender'> }
export { validateBirth, fullBazi, baziReport, slimChart, insightOf, ziweiWithInsight, PROFILE_KINDS, type FullBazi } from '@yijing/core';

export function profileRow(user: User, id: string) {
  const r = q.get('SELECT * FROM profiles WHERE id = ? AND user_id = ?', id, user.id);
  if (!r) throw new HttpError(404, '档案不存在');
  return r;
}
export function profileOut(r: any) {
  return { id: r.id, name: r.name, relation: r.relation, gender: r.gender, birth: JSON.parse(decrypt(r.birth_enc)), createdAt: r.created_at };
}
export function createProfile(user: User, body: any) {
  const { name, relation, gender, birth } = normalizeProfile(body);
  const count = q.get('SELECT COUNT(*) AS n FROM profiles WHERE user_id = ?', user.id)?.n || 0;
  if (count >= 50) throw new HttpError(400, '最多保存 50 份档案');
  const id = newId('pf_');
  q.run('INSERT INTO profiles(id, user_id, name, relation, gender, birth_enc, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?)', id, user.id, name, relation, gender, encrypt(JSON.stringify(birth)), now(), now());
  return profileOut(profileRow(user, id));
}
export function updateProfile(user: User, id: string, body: any) {
  const old = profileOut(profileRow(user, id));
  const { name, relation, gender, birth } = normalizeProfile(body, old);
  q.run('UPDATE profiles SET name = ?, relation = ?, gender = ?, birth_enc = ?, updated_at = ? WHERE id = ?', name, relation, gender, encrypt(JSON.stringify(birth)), now(), id);
  return profileOut(profileRow(user, id));
}

export function birthOfProfile(user: User, id: string): BirthInput {
  const p = profileOut(profileRow(user, id));
  return { ...p.birth, gender: p.gender };
}

export function saveRecord(user: User, kind: string, title: string, input: unknown, result: unknown, profileId?: string) {
  const id = newId('rc_');
  q.run('INSERT INTO records(id, user_id, kind, profile_id, title, input_json, result_json, created_at) VALUES(?,?,?,?,?,?,?,?)', id, user.id, kind, profileId ?? null, title.slice(0, 80), JSON.stringify(input), JSON.stringify(result), now());
  return id;
}
export function getRecord(user: User, id: string) {
  const r = q.get('SELECT * FROM records WHERE id = ? AND user_id = ?', id, user.id);
  if (!r) throw new HttpError(404, '记录不存在');
  const result = JSON.parse(r.result_json);
  return { id: r.id, kind: r.kind, title: r.title, profileId: r.profile_id, input: JSON.parse(r.input_json), result, insight: insightOf(r.kind, result), feedback: r.feedback, createdAt: r.created_at };
}
/** 服务器的数据访问：按用户隔离 */
export function dalOf(user: User): Dal {
  return {
    birthOf: (pid) => birthOfProfile(user, pid),
    profileName: (pid) => profileRow(user, pid).name,
    getRecord: (id) => getRecord(user, id),
  };
}
/** 为 AI 构建上下文（逻辑在 @yijing/core） */
export function readingContext(user: User, kind: string, ref: { recordId?: string; profileId?: string; year?: number; date?: string }) {
  return buildReadingContext(dalOf(user), kind, ref);
}
