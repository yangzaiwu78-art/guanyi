import { toTraditional } from '@yijing/engine';
import type { Lang } from './api';
import { EN } from './en';

/** 界面文案以简体中文书写；繁体自动转换，英文查表（缺失时保留中文） */
export function makeT(lang: Lang) {
  return (s: string, vars?: Record<string, string | number>): string => {
    let out = lang === 'en' ? EN[s] ?? s : lang === 'zh-Hant' ? toTraditional(s) : s;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
    return out;
  };
}
export type T = ReturnType<typeof makeT>;
export const LANG_LABEL: Record<Lang, string> = { 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', en: 'English' };
