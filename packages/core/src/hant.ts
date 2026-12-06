// 繁体输出：排盘与解读数据转繁体；用户自己输入的内容（称呼、问题、对话、备注等）保持原样
import { toTraditional } from '@yijing/engine';

const KEEP_KEYS = new Set(['question', 'content', 'email', 'displayName', 'notes', 'token', 'dataUrl', 'thumb', 'logoLight', 'logoDark', 'splash', 'id', 'raw', 'number', 'apiKey', 'baseUrl', 'model', 'visionModel']);
export function toHant(v: any, parent?: any, key?: string): any {
  if (typeof v === 'string') {
    if (key && KEEP_KEYS.has(key)) return v;
    if (parent && 'birth' in parent && (key === 'name' || key === 'relation')) return v;
    return toTraditional(v);
  }
  if (Array.isArray(v)) return v.map((x) => toHant(x, parent, key));
  if (v && typeof v === 'object') {
    const o: any = {};
    for (const [k, x] of Object.entries(v)) o[k] = toHant(x, v, k);
    return o;
  }
  return v;
}
