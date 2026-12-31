// 移动端核心：主题、API 客户端、全局状态、通用组件（与网页端共用引擎与客户端包）
import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState as RNAppState, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View, useColorScheme,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Localization from 'expo-localization';
import Constants from 'expo-constants';
import Svg, { Path as SvgPath, Rect, Text as SvgText } from 'react-native-svg';
import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Asset } from 'expo-asset';
import { createNavigationContainerRef, useFocusEffect } from '@react-navigation/native';
import { BUNDLED_BOOKS } from './books.generated';
import { isIOS, printPdf, sharePdf } from './pdf';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createLocalBackend, setHttpTransport, xhrTransport, type BookStore, type KV } from '@yijing/core';
import { CLICKABLE_RE, ICONS, PAGE_PLAIN, PLAIN_ASK, createClient, makeT, onTx, setTxPoster, plainFor, plainResult, plainResultText, plainShareText, plainTerm, reportFileName, reportHtml, suggestQuestions, tx, txPeek, txState, ziweiHtml, type Anchor, type Lang, type PlainEntry, type ReportInput, type ReportReading, type T } from '@yijing/client';

// ---------- 主题（与网页端同一套新中式色板） ----------
export const palettes = {
  light: { bg: '#eef1f0', paper: '#fbfbf8', ink: '#2b3440', soft: '#5d6873', line: '#d3dadb', blue: '#2e5e6e', red: '#b5302a', gold: '#b8921f', mu: '#4e7d5b', huo: '#b5302a', tu: '#9a6b3e', jin: '#8a7d3c', shui: '#2b4a6b' },
  dark: { bg: '#161b21', paper: '#1d232a', ink: '#e4e7e4', soft: '#9aa4ab', line: '#333c45', blue: '#7fb3c2', red: '#d4544b', gold: '#d9b54a', mu: '#7fb08b', huo: '#e0675e', tu: '#c99a6c', jin: '#c7b56a', shui: '#7c9fc7' },
};
export type Palette = typeof palettes.light;
export const SERIF = Platform.select({ ios: 'Songti SC', android: 'serif', default: 'serif' });
export const elColor = (c: Palette, e: string) => ({ 木: c.mu, 火: c.huo, 土: c.tu, 金: c.jin, 水: c.shui } as Record<string, string>)[e] || c.ink;

// ---------- 客户端 ----------
// 运行模式：local（默认，本机模式：不需要服务器、不需要登录，手机直接连模型服务商）或 server（连接自建服务器，可登录同步）
// 切换方法：app.json → expo.extra.mode 改为 "server" 并填写 apiBase，重新打包即可。
const extra = (Constants.expoConfig?.extra || {}) as { mode?: string; apiBase?: string; region?: 'global' | 'cn' };
export const MODE: 'local' | 'server' = extra.mode === 'server' && extra.apiBase ? 'server' : 'local';
let token: string | null = null;
let lang: Lang = 'zh-Hans';
/** API Key 存在系统钥匙串（SecureStore 单条有大小限制，只存模型设置） */
const secureKV = {
  getItem: (k: string) => SecureStore.getItemAsync(k.replace(/[^\w.-]/g, '_')),
  setItem: (k: string, v: string) => SecureStore.setItemAsync(k.replace(/[^\w.-]/g, '_'), v),
  removeItem: (k: string) => SecureStore.deleteItemAsync(k.replace(/[^\w.-]/g, '_')),
};
/**
 * 本机数据存文件（App 文档目录）：不受 AsyncStorage 在安卓上约 6MB 的总量限制，
 * 写入时先写临时文件再改名，避免写到一半被杀进程导致数据损坏。
 */
const DATA_DIR = (FileSystem.documentDirectory || '') + 'guanyi/';
const fileName = (k: string) => DATA_DIR + k.replace(/[^\w.-]/g, '_') + '.json';
let dirReady: Promise<void> | null = null;
const ensureDir = () => (dirReady ??= FileSystem.makeDirectoryAsync(DATA_DIR, { intermediates: true }).catch(() => undefined));
const fileKV: KV = {
  async getItem(k) {
    await ensureDir();
    const f = fileName(k);
    if ((await FileSystem.getInfoAsync(f)).exists) return FileSystem.readAsStringAsync(f);
    // 早期版本存在 AsyncStorage：读出后搬到文件
    const old = await AsyncStorage.getItem(k).catch(() => null);
    if (old) { await fileKV.setItem(k, old); AsyncStorage.removeItem(k).catch(() => undefined); }
    return old;
  },
  async setItem(k, v) { await ensureDir(); const f = fileName(k); await FileSystem.writeAsStringAsync(f + '.tmp', v); await FileSystem.moveAsync({ from: f + '.tmp', to: f }); },
  async removeItem(k) { await FileSystem.deleteAsync(fileName(k), { idempotent: true }); },
};

/** 书房：App 内置的书（资源文件，用到时才读）+ 本机导入的书（文档目录） */
const BOOK_DIR = (FileSystem.documentDirectory || '') + 'books/';
const readAsset = async (mod: number) => { const a = Asset.fromModule(mod); await a.downloadAsync(); return FileSystem.readAsStringAsync(a.localUri || a.uri); };
const mobileBooks: BookStore = {
  async listPacks() {
    const packs = await Promise.all(BUNDLED_BOOKS.map((b) => readAsset(b.pack).then(JSON.parse).catch(() => null)));
    const mine: any[] = [];
    try {
      for (const f of await FileSystem.readDirectoryAsync(BOOK_DIR)) if (f.endsWith('.pack.json')) mine.push(JSON.parse(await FileSystem.readAsStringAsync(BOOK_DIR + f)));
    } catch { /* 还没有导入过 */ }
    return [...packs.filter(Boolean), ...mine];
  },
  async loadChapters(id) {
    const f = BOOK_DIR + id + '.text.json';
    if ((await FileSystem.getInfoAsync(f)).exists) return JSON.parse(await FileSystem.readAsStringAsync(f));
    const b = BUNDLED_BOOKS.find((x) => x.id === id);
    if (!b) throw new Error('正文文件缺失');
    return JSON.parse(await readAsset(b.text));
  },
  async save(book) {
    if (BUNDLED_BOOKS.some((b) => b.id === book.meta.id)) throw new Error('App 已内置同名的书');
    await FileSystem.makeDirectoryAsync(BOOK_DIR, { intermediates: true }).catch(() => undefined);
    const { chapters, ...pack } = book;
    await FileSystem.writeAsStringAsync(BOOK_DIR + book.meta.id + '.text.json', JSON.stringify(chapters));
    await FileSystem.writeAsStringAsync(BOOK_DIR + book.meta.id + '.pack.json', JSON.stringify(pack));
  },
  async remove(id) {
    if (BUNDLED_BOOKS.some((b) => b.id === id)) throw new Error('App 内置的书不能删除');
    await FileSystem.deleteAsync(BOOK_DIR + id + '.text.json', { idempotent: true });
    await FileSystem.deleteAsync(BOOK_DIR + id + '.pack.json', { idempotent: true });
  },
};

if (MODE === 'local') setHttpTransport(xhrTransport); // React Native 的 fetch 不支持流式读取，改用 XHR 逐段接收
export const localBackend = MODE === 'local' ? createLocalBackend({ storage: fileKV, secure: secureKV, region: extra.region, getLang: () => lang, books: mobileBooks }) : null;
// 切到后台或被系统回收前，把还没写盘的修改写进去
if (localBackend) RNAppState.addEventListener('change', (st) => { if (st !== 'active') localBackend.flush(); });
/** 导航（追问弹窗在导航容器之外，跳到原文时用它） */
export const navRef = createNavigationContainerRef<any>();
export const api: Pick<ReturnType<typeof createClient>, 'request' | 'stream' | 'ensureToken' | 'get' | 'post' | 'put' | 'del' | 'login' | 'register' | 'logout'> = localBackend || createClient({
  baseUrl: extra.apiBase || 'http://localhost:8787',
  getToken: () => token,
  setToken: (t) => { token = t; if (t) SecureStore.setItemAsync('token', t); else SecureStore.deleteItemAsync('token'); },
  getLang: () => lang,
});
setTxPoster((p, b) => api.post(p, b));

export type FontScale = '1' | '1.15' | '1.3';
export type Theme = 'auto' | 'light' | 'dark';
export interface Profile { id: string; name: string; relation: string; gender: 'male' | 'female'; birth: any }
interface AppState {
  ready: boolean; c: Palette; t: T; lang: Lang; setLang: (l: Lang) => void;
  /** 字号倍数后的大小；外观：跟随系统 / 浅色 / 深色 */
  fs: (n: number) => number; fontScale: FontScale; setFontScale: (v: FontScale) => void; theme: Theme; setTheme: (v: Theme) => void;
  user: any; refreshUser: () => Promise<void>; config: any; profiles: Profile[]; refreshProfiles: () => Promise<void>; ask: (a: Anchor) => void;
}
const Ctx = createContext<AppState>(null as any);
/** 页面没有导航栏时（底部标签页），内容需要让出状态栏、刘海和灵动岛的位置 */
export const TopInset = createContext(false);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  const [theme, setThemeS] = useState<Theme>('auto');
  const [fontScale, setFontScaleS] = useState<FontScale>('1');
  const c = (theme === 'auto' ? scheme === 'dark' : theme === 'dark') ? palettes.dark : palettes.light;
  const fs = useCallback((n: number) => Math.round(n * Number(fontScale)), [fontScale]);
  const setTheme = (v: Theme) => { setThemeS(v); SecureStore.setItemAsync('theme', v).catch(() => {}); };
  const setFontScale = (v: FontScale) => { setFontScaleS(v); SecureStore.setItemAsync('fontScale', v).catch(() => {}); };
  const [ready, setReady] = useState(false);
  const [langS, setLangS] = useState<Lang>('zh-Hans');
  const [user, setUser] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const t = useMemo(() => makeT(langS), [langS]);
  const refreshUser = useCallback(async () => setUser(await api.get('/api/me')), []);
  const refreshProfiles = useCallback(async () => setProfiles(await api.get('/api/profiles')), []);
  useEffect(() => {
    (async () => {
      if (MODE === 'server') token = await SecureStore.getItemAsync('token');
      const saved = (await SecureStore.getItemAsync('lang')) as Lang | null;
      const [th, fsz] = await Promise.all([SecureStore.getItemAsync('theme'), SecureStore.getItemAsync('fontScale')]).catch(() => [null, null]);
      if (th === 'light' || th === 'dark') setThemeS(th);
      if (fsz === '1.15' || fsz === '1.3') setFontScaleS(fsz);
      const loc = Localization.getLocales()[0];
      lang = saved || (loc?.languageCode === 'zh' ? (['TW', 'HK', 'MO'].includes(loc.regionCode || '') ? 'zh-Hant' : 'zh-Hans') : 'en');
      setLangS(lang);
      try { setConfig(await api.get('/api/public/config')); await refreshUser(); await refreshProfiles(); } catch { /* 离线时稍后重试 */ }
      setReady(true);
    })();
  }, [refreshUser, refreshProfiles]);
  const setLang = (l: Lang) => {
    lang = l; setLangS(l); SecureStore.setItemAsync('lang', l);
    api.put('/api/me', { lang: l }).catch(() => {});
    api.get('/api/public/config').then(setConfig).catch(() => {});
    refreshProfiles().catch(() => {});
  };
  return (
    <Ctx.Provider value={{ ready, c, t, lang: langS, setLang, fs, fontScale, setFontScale, theme, setTheme, user, refreshUser, config, profiles, refreshProfiles, ask: setAnchor }}>
      {children}
      <ChatModal anchor={anchor} onClose={() => setAnchor(null)} onAsk={setAnchor} />
    </Ctx.Provider>
  );
}

export function useLoad<R>(fn: () => Promise<R>, deps: unknown[]) {
  const [data, setData] = useState<R | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  // 连续切换档案或日期时，只采用最后一次请求的结果，避免先发的后到、把新内容盖掉
  const reload = useCallback(() => {
    const n = ++seq.current;
    setLoading(true); setError('');
    return fn().then((d) => { if (n === seq.current) setData(d); }).catch((e) => { if (n === seq.current) setError(e.message); }).finally(() => { if (n === seq.current) setLoading(false); });
    // eslint-disable-next-line
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

/** 回到这个页面时重新读取（首次进入由 useLoad 自己读，不重复） */
export function useReloadOnFocus(reload: () => unknown) {
  const first = useRef(true);
  useFocusEffect(useCallback(() => { if (first.current) { first.current = false; return; } reload(); }, [reload]));
}

/** 今天的日期：App 从后台回来或过了零点会更新 */
export function useToday() {
  const [d, setD] = useState(todayStr());
  useEffect(() => {
    const up = () => setD(todayStr());
    const sub = RNAppState.addEventListener('change', (st) => { if (st === 'active') up(); });
    const h = setInterval(up, 60000);
    return () => { sub.remove(); clearInterval(h); };
  }, []);
  return d;
}

/** 当前选中的档案：默认本人；档案删除后自动换一份；stamp 随出生信息变化，用来触发重新排盘 */
export function useCurrentProfile() {
  const { profiles } = useApp();
  const [pid, setPid] = useState('');
  const cur = profiles.find((p) => p.id === pid) || profiles.find((p) => p.relation === '本人') || profiles[0];
  return { pid: cur?.id || '', setPid, profile: cur, stamp: cur ? JSON.stringify([cur.birth, cur.gender]) : '' };
}

// ---------- 通用组件 ----------
export function Screen({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const { c, t } = useApp();
  const ins = useSafeAreaInsets();
  const top = useContext(TopInset);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: top ? ins.top : 0, paddingLeft: ins.left, paddingRight: ins.right }}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 48 + (top ? 0 : ins.bottom) }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode={isIOS ? 'interactive' : 'on-drag'}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', borderBottomWidth: 1, borderColor: c.line, paddingBottom: 8, marginBottom: 12 }}>
        <Text style={{ fontFamily: SERIF, fontSize: 26, fontWeight: '700', color: c.ink, letterSpacing: 2, flexShrink: 0 }}>{t(title)}</Text>
        {sub ? <Text style={{ marginLeft: 10, color: c.soft, fontSize: 14, flex: 1 }}>{t(sub)}</Text> : null}
      </View>
      <PageIntro title={title} />
      {children}
    </ScrollView>
    </View>
  );
}
/** 功能图标（与网页同一套线性图标） */
export function Icon({ name, size = 22, color }: { name: string; size?: number; color?: string }) {
  const { c } = useApp();
  const d = ICONS[name];
  if (!d) return null;
  return <Svg width={size} height={size} viewBox="0 0 24 24"><SvgPath d={d} fill="none" stroke={color || c.blue} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
}
export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useApp();
  return <View style={[{ backgroundColor: c.paper, borderColor: c.line, borderWidth: 1, borderRadius: 4, padding: 14, marginBottom: 12 }, style]}>{children}</View>;
}
export function H({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const { c, fs } = useApp();
  return <Text style={[{ fontFamily: SERIF, fontSize: fs(18), fontWeight: '600', color: c.ink, marginBottom: 6 }, style]}>{children}</Text>;
}
export function P({ children, soft, small, style }: { children: React.ReactNode; soft?: boolean; small?: boolean; style?: StyleProp<TextStyle> }) {
  const { c, fs } = useApp();
  return <Text style={[{ color: soft ? c.soft : c.ink, fontSize: fs(small ? 13 : 15), lineHeight: fs(small ? 20 : 24) }, style]}>{children}</Text>;
}
export function Btn({ title, onPress, primary, disabled, small }: { title: string; onPress: () => unknown; primary?: boolean; disabled?: boolean; small?: boolean }) {
  const { c, t, fs } = useApp();
  // 连点两下时，前一次还没做完就不再执行，免得同一件事存成两条记录
  const running = useRef('');
  const press = async () => {
    if (running.current === title) return;
    const r = onPress();
    if (!(r instanceof Promise)) return;
    running.current = title;
    try { await r; } finally { running.current = ''; }
  };
  return (
    <Pressable accessibilityRole="button" onPress={press} disabled={disabled}
      style={({ pressed }) => ({ backgroundColor: primary ? c.red : c.paper, borderColor: primary ? c.red : c.line, borderWidth: 1, borderRadius: 4, paddingVertical: small ? 6 : 10, paddingHorizontal: small ? 10 : 16, opacity: disabled ? 0.5 : pressed ? 0.8 : 1, alignItems: 'center', marginRight: 8, marginBottom: 8 })}>
      <Text style={{ color: primary ? '#fff' : c.ink, fontSize: fs(small ? 13 : 15) }}>{t(title)}</Text>
    </Pressable>
  );
}
export function Seg<V extends string>({ value, options, onChange }: { value: V; options: [V, string][]; onChange: (v: V) => void }) {
  const { c, t } = useApp();
  return (
    <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: c.line, borderRadius: 4, overflow: 'hidden', alignSelf: 'flex-start', maxWidth: '100%', flexWrap: 'wrap', marginBottom: 10 }}>
      {options.map(([v, l]) => (
        <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === value }} onPress={() => onChange(v)} style={{ paddingVertical: 8, paddingHorizontal: options.length > 3 ? 9 : 14, backgroundColor: v === value ? c.ink : c.paper }}>
          <Text style={{ color: v === value ? c.paper : c.ink }}>{t(l)}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export function Field({ label, ...rest }: { label: string } & React.ComponentProps<typeof TextInput>) {
  const { c, t, fs } = useApp();
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={{ color: c.soft, fontSize: fs(13), marginBottom: 4 }}>{t(label)}</Text>
      <TextInput placeholderTextColor={c.soft} {...rest} style={[{ borderWidth: 1, borderColor: c.line, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 8, color: c.ink, backgroundColor: c.paper, fontSize: fs(15) }, rest.style]} />
    </View>
  );
}
export function Choice<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { v: V; l: string }[]; onChange: (v: V) => void }) {
  const { c, t, fs } = useApp();
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={{ color: c.soft, fontSize: fs(13), marginBottom: 4 }}>{t(label)}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {options.map((o) => (
          <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityState={{ selected: o.v === value }}
            style={{ borderWidth: 1, borderColor: o.v === value ? c.blue : c.line, backgroundColor: o.v === value ? c.blue : c.paper, borderRadius: 3, paddingVertical: 6, paddingHorizontal: 10, marginRight: 6, marginBottom: 6 }}>
            <Text style={{ color: o.v === value ? c.paper : c.ink, fontSize: fs(14) }}>{o.l}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export const Loading = () => { const { c } = useApp(); return <ActivityIndicator color={c.blue} style={{ margin: 16 }} />; };
export const Err = ({ msg }: { msg?: string }) => { const { c } = useApp(); return msg ? <Text style={{ color: c.red, marginVertical: 6 }}>{msg}</Text> : null; };

/** small：放进紫微方盘宫格这类窄格子里用的小号按钮 */
/** 每一项旁边的入口：点开先是大白话解释，再往下可以追问。位置窄的地方（small / mini）只写「问」 */
export function Ask({ anchor, small, mini, style }: { anchor: Anchor; small?: boolean; mini?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c, ask, t, lang } = useApp();
  const s = small ? 18 : 24;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('大白话解释：{x}', { x: anchor.label })} onPress={() => ask(anchor)} hitSlop={small ? 6 : 8}
      style={[{ borderWidth: 1, borderColor: c.line, minWidth: s, height: s, paddingHorizontal: small || mini ? 0 : 5, alignItems: 'center', justifyContent: 'center', borderRadius: 2, marginLeft: small ? 0 : 6, backgroundColor: small ? c.paper : undefined }, style]}>
      <Text style={{ fontFamily: SERIF, fontSize: small ? 10 : 12, color: c.blue }}>{small || mini ? '问' : lang === 'en' ? 'Explain' : t('大白话')}</Text>
    </Pressable>
  );
}
export function Scores({ s }: { s: any }) {
  const { c, t } = useApp();
  return (
    <View>{([['综合', s.overall], ['事业', s.career], ['财运', s.wealth], ['感情', s.love], ['健康', s.health]] as [string, number][]).map(([k, v]) => (
      <View key={k} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
        <Text style={{ width: 56, color: c.ink }}>{t(k)}</Text>
        <View style={{ flex: 1, height: 6, backgroundColor: c.line, borderRadius: 3 }}><View style={{ width: `${v}%`, height: 6, backgroundColor: c.blue, borderRadius: 3 }} /></View>
        <Text style={{ width: 32, textAlign: 'right', color: c.ink }}>{v}</Text>
      </View>
    ))}</View>
  );
}
export function Hexagram({ lines, moving = [], size = 90 }: { lines: number[]; moving?: number[]; size?: number }) {
  const { c } = useApp();
  const w = size * 0.9, gap = size / 6, th = gap * 0.42;
  return (
    <Svg width={w + 20} height={size}>
      {lines.map((l, i) => {
        const y = size - (i + 1) * gap + gap * 0.3;
        return (
          <React.Fragment key={i}>
            {l ? <Rect x={0} y={y} width={w} height={th} fill={c.ink} /> : <><Rect x={0} y={y} width={w * 0.42} height={th} fill={c.ink} /><Rect x={w * 0.58} y={y} width={w * 0.42} height={th} fill={c.ink} /></>}
            {moving.includes(i + 1) && <SvgText x={w + 5} y={y + th} fontSize={th * 1.6} fill={c.red}>{l ? '○' : '×'}</SvgText>}
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

// ---------- Markdown（解读所需子集） ----------
export function Markdown({ text, onTerm, sectionAsk }: { text: string; onTerm?: (t: string) => void; sectionAsk?: (title: string, body: string) => Anchor }) {
  const { c, fs } = useApp();
  const lines = text.split('\n');
  const termRe = useMemo(() => new RegExp(CLICKABLE_RE.source, 'g'), []);
  const inline = (s: string, key: string) => {
    const parts = s.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((p, i) => {
      if (/^\*\*.+\*\*$/.test(p)) return <Text key={`${key}b${i}`} style={{ fontWeight: '700' }}>{p.slice(2, -2)}</Text>;
      if (!onTerm) return p;
      const segs = p.split(termRe);
      return segs.map((sg, j) => (j % 2 === 1 ? <Text key={`${key}t${i}${j}`} onPress={() => onTerm(sg)} style={{ color: c.blue, textDecorationLine: 'underline', textDecorationStyle: 'dotted' }}>{sg}</Text> : sg));
    });
  };
  return (
    <View>
      {lines.map((ln, k) => {
        const s = ln.trim();
        if (!s) return null;
        if (s.startsWith('## ')) {
          const title = s.slice(3);
          let body = '';
          for (let j = k + 1; j < lines.length && !lines[j].startsWith('## '); j++) body += lines[j] + '\n';
          return <View key={k} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14, marginBottom: 4 }}><Text style={{ fontFamily: SERIF, fontSize: fs(17), fontWeight: '600', color: c.ink }}>{title}</Text>{sectionAsk && <Ask anchor={sectionAsk(title, body.trim())} />}</View>;
        }
        if (s.startsWith('### ')) return <Text key={k} style={{ fontFamily: SERIF, fontSize: fs(16), fontWeight: '600', color: c.ink, marginTop: 10 }}>{s.slice(4)}</Text>;
        if (s.startsWith('> ')) return <Text key={k} style={{ color: c.soft, borderLeftWidth: 2, borderColor: c.line, paddingLeft: 10, marginVertical: 6, fontSize: fs(14) }}>{inline(s.slice(2), `${k}`)}</Text>;
        if (/^[-*] /.test(s)) return <Text key={k} style={{ color: c.ink, fontSize: fs(15), lineHeight: fs(24), paddingLeft: 8 }}>· {inline(s.slice(2), `${k}`)}</Text>;
        return <Text key={k} style={{ color: c.ink, fontSize: fs(15), lineHeight: fs(24), marginVertical: 3 }}>{inline(s, `${k}`)}</Text>;
      })}
    </View>
  );
}

/** 本次已生成的 AI 解读：存 PDF 时一起放进去 */
const doneReadings = new Map<string, ReportReading & { refId: string; kind: string; year?: number }>();

/** 「存为 PDF」按钮：放在每个结果的最上面。kinds / year 用来挑选要一并放入的 AI 解读 */
export function PdfBar({ refId, kinds, report, sel, compact }: { refId?: string; kinds?: string[]; report: Omit<ReportInput, 'date' | 'readings'> & { readings?: ReportReading[] }; sel?: number; compact?: boolean }) {
  const { t, lang } = useApp();
  const [busy, setBusy] = useState(false);
  const go = async (how: 'save' | 'other') => {
    if (busy) return;
    setBusy(true);
    try {
      const date = todayStr();
      const readings = report.readings || [...doneReadings].filter(([k, r]) => !!refId && r.refId === refId && k.endsWith(`|${lang}`) && (!kinds || kinds.includes(r.kind)) && (r.year === undefined || r.year === report.year)).map(([, r]) => r);
      const html = report.kind === 'ziwei' ? ziweiHtml(report.result, report.year!, t, sel, { who: report.who, date, readings }) : reportHtml({ ...report, date, readings }, { t, x: (s) => txPeek(lang, s) });
      const share = () => sharePdf(html, reportFileName(report.kind, date, report.who), t('存为 PDF'));
      // iOS：保存 = 系统面板；Android：保存 = 系统打印界面的「另存为 PDF」
      await ((how === 'save') === isIOS ? share() : printPdf(html));
    } catch (e) { Alert.alert(t('没能生成 PDF'), (e as Error).message); }
    setBusy(false);
  };
  if (compact) return <Btn small title={busy ? '生成中…' : '存为 PDF'} disabled={busy} onPress={() => go('save')} />;
  return (
    <View style={{ marginBottom: 8 }}>
      <View style={styles.row}>
        <Btn title={busy ? '生成中…' : '存为 PDF'} disabled={busy} onPress={() => go('save')} />
        <Btn title={isIOS ? '打印' : '分享 PDF'} disabled={busy} onPress={() => go('other')} />
      </View>
      <P small soft>{t(isIOS ? '点「存为 PDF」后，在弹出的面板里往下找「存储到“文件”」；也可以直接发给家人。' : '点「存为 PDF」后，打印机一栏选「另存为 PDF」，再点保存。')}{refId ? t('下面的 AI 解读先生成好，会一起放进 PDF。') : ''}</P>
    </View>
  );
}

export function Reading({ kind, refId, extra, label }: { kind: string; refId: string; extra?: Record<string, unknown>; label?: string }) {
  const { c, t, ask, lang } = useApp();
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [meta, setMeta] = useState<any>(null);
  const ab = useRef<{ abort?: () => void }>({});
  useEffect(() => { setText(''); setState('idle'); return () => { seq.current++; ab.current.abort?.(); }; }, [kind, refId, lang, JSON.stringify(extra)]);
  const seq = useRef(0);
  const stop = () => { seq.current++; ab.current.abort?.(); setState('idle'); };
  const key = `${refId}|${kind}|${JSON.stringify(extra || {})}|${lang}`;
  const run = async (force = false) => {
    let full = '';
    const n = ++seq.current;
    ab.current = {};
    setText(''); setErr(''); setState('loading');
    const body = { kind, ...(['bazi', 'liunian', 'daily', 'career', 'wealth', 'health', 'love', 'ziwei'].includes(kind) ? { profileId: refId } : { recordId: refId }), ...extra, force };
    try {
      await api.stream('/api/ai/reading', body, (e) => {
        if (n !== seq.current) return;
        if (e.type === 'delta') { full += e.text || ''; setText(full); }
        if (e.type === 'done') { setMeta(e); setState('done'); doneReadings.set(key, { refId, kind, year: extra?.year as number | undefined, label: label || 'AI 解读', text: full, model: e.model as string | undefined }); }
        if (e.type === 'error') { setErr(e.message || ''); setState('error'); }
      }, ab.current);
    } catch (e) { if (n === seq.current) { setErr((e as Error).message); setState('error'); } }
  };
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <H style={{ marginBottom: 0, flex: 1, marginRight: 8 }}>{t(label || 'AI 解读')}</H>
        {state === 'idle' && <Btn primary title="生成解读" onPress={() => { run(); }} />}
        {state === 'error' && <Btn small title="重试" onPress={() => { run(); }} />}
        {state === 'done' && <View style={{ flexDirection: 'row' }}><PdfBar compact report={{ kind: 'reading', readings: [{ label: label || 'AI 解读', text, model: meta?.model }] }} /><Btn small title="重新生成" onPress={() => { run(true); }} /></View>}
        {state === 'loading' && <View style={{ flexDirection: 'row', alignItems: 'center' }}><ActivityIndicator color={c.blue} style={{ marginRight: 10 }} /><Btn small title="停止" onPress={stop} /></View>}
      </View>
      <Err msg={err} />
      {!!text && <Markdown text={text} sectionAsk={state === 'done' ? (title, body) => ({ kind, refId, itemKey: `section:${title}`, label: title, value: body.slice(0, 1200), year: extra?.year as number }) : undefined} onTerm={state === 'done' ? (term) => ask({ kind, refId, itemKey: `term:${term}`, label: term }) : undefined} />}
      {state === 'done' && meta && (
        <View style={[styles.row, { justifyContent: 'space-between', marginTop: 8 }]}>
          <P small soft>{t('AI 生成')} · {meta.model}</P>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => shareText(`【${t(label || 'AI 解读')}】\n${text}`)}><Text style={{ color: c.blue }}>{t('分享文字')}</Text></Pressable>
        </View>
      )}
    </Card>
  );
}

function ChatModal({ anchor, onClose, onAsk }: { anchor: Anchor | null; onClose: () => void; onAsk: (a: Anchor) => void }) {
  const { c, t } = useApp();
  const [msgs, setMsgs] = useState<{ id?: string; role: string; content: string; saved?: boolean }[]>([]);
  const [conv, setConv] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [past, setPast] = useState<{ id: string; title: string; createdAt: number }[]>([]);
  const scroll = useRef<ScrollView>(null);
  const ab = useRef<{ abort?: () => void }>({});
  // 每开一个新问题就换号：旧回答若还在传，后面到的文字一律丢弃
  const seq = useRef(0);
  const ins = useSafeAreaInsets();
  useEffect(() => {
    seq.current++; ab.current.abort?.(); ab.current = {};
    setMsgs([]); setConv(null); setErr(''); setBusy(false); setInput(''); setPast([]);
    if (!anchor) return;
    let live = true;
    api.get<any[]>(`/api/conversations?refId=${encodeURIComponent(anchor.refId || '')}`)
      .then((l) => live && setPast(l.filter((x) => x.anchor?.kind === anchor.kind && x.anchor?.itemKey === anchor.itemKey && x.anchor?.year === anchor.year).slice(0, 3))).catch(() => {});
    return () => { live = false; };
  }, [anchor]);
  if (!anchor) return null;
  const send = async (q: string) => {
    if (!q.trim() || busy) return;
    const n = ++seq.current;
    ab.current = {};
    setInput(''); setBusy(true); setErr('');
    setMsgs((m) => [...m, { role: 'user', content: q }, { role: 'assistant', content: '' }]);
    try {
      await api.stream('/api/ai/chat', conv ? { conversationId: conv, message: q } : { anchor, message: q }, (e) => {
        if (n !== seq.current) return;
        if (e.type === 'start') setConv(e.conversationId as string);
        if (e.type === 'delta') setMsgs((m) => { const x = m.slice(); x[x.length - 1] = { ...x[x.length - 1], content: x[x.length - 1].content + e.text }; return x; });
        if (e.type === 'done') setMsgs((m) => { const x = m.slice(); x[x.length - 1] = { ...x[x.length - 1], id: e.messageId as string }; return x; });
        if (e.type === 'error') setErr(e.message || '');
      }, ab.current);
    } catch (e) { if (n === seq.current) setErr((e as Error).message); }
    if (n === seq.current) setBusy(false);
  };
  const stop = () => { seq.current++; ab.current.abort?.(); setBusy(false); };
  const openPast = async (id: string) => {
    const n = ++seq.current;
    try {
      const d = await api.get<any>(`/api/conversations/${id}`);
      if (n !== seq.current) return;
      setMsgs(d.messages.map((m: any) => ({ id: m.role === 'assistant' ? m.id : undefined, role: m.role, content: m.content, saved: !!m.saved_note }))); setConv(id);
    } catch (e) { if (n === seq.current) setErr((e as Error).message); }
  };
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flexDirection: 'row', padding: 16, paddingTop: Platform.OS === 'ios' ? 16 : 16 + ins.top, borderBottomWidth: 1, borderColor: c.line, alignItems: 'flex-start' }}>
          <View style={{ borderWidth: 2, borderColor: c.red, width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}><Text style={{ color: c.red, fontFamily: SERIF, fontWeight: '700' }}>问</Text></View>
          <View style={{ flex: 1 }}><H style={{ marginBottom: 2 }}>{anchor.label}</H>{anchor.value ? <P small soft>{String(anchor.value).slice(0, 120)}</P> : null}</View>
          <Pressable onPress={onClose} accessibilityLabel={t('关闭')} hitSlop={10}><Text style={{ fontSize: 20, color: c.soft }}>✕</Text></Pressable>
        </View>
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => { if (msgs.length) scroll.current?.scrollToEnd({ animated: true }); }}>
          <PlainCard anchor={anchor} />
          {anchor.kind !== 'book' && <BookPanel anchor={anchor} onOpen={onClose} />}
          {!msgs.length && past.length > 0 && (
            <View style={{ marginBottom: 8 }}>
              <P soft small>{t('以前问过这一项，点开接着看：')}</P>
              {past.map((p) => <Btn key={p.id} small title={`${new Date(p.createdAt).toLocaleDateString()} ${p.title || anchor.label}`.slice(0, 40)} onPress={() => openPast(p.id)} />)}
            </View>
          )}
          {!msgs.length && <View><P soft small>{t('可以直接选一个问题，或在下方输入你想问的：')}</P>{anchor.kind !== 'book' && <Btn title="用大白话讲讲我这个结果" onPress={() => send(t(PLAIN_ASK))} />}{suggestQuestions(anchor).map((q) => <Btn key={q} title={q} onPress={() => send(t(q))} />)}</View>}
          {msgs.map((m, i) => (
            <View key={i} style={{ marginBottom: 12, alignItems: m.role === 'user' ? 'flex-end' : 'stretch' }}>
              {m.role === 'user' ? <View style={{ backgroundColor: c.bg, borderRadius: 4, padding: 8, maxWidth: '85%' }}><P>{m.content}</P></View> : (
                <View>
                  <Markdown text={m.content || '…'} onTerm={!busy ? (term) => onAsk({ ...anchor, itemKey: `term:${term}`, label: term, value: undefined, basis: undefined }) : undefined} />
                  {m.id && !!m.content && (
                    <View style={[styles.row, { gap: 20, marginTop: 4 }]}>
                      <Pressable accessibilityRole="button" hitSlop={8} onPress={async () => { try { await api.post(`/api/messages/${m.id}/note`, { saved: !m.saved }); setMsgs((x) => x.map((y, j) => (j === i ? { ...y, saved: !y.saved } : y))); } catch (e) { setErr((e as Error).message); } }}><Text style={{ color: c.blue, paddingVertical: 4 }}>{m.saved ? t('已收藏为批注') : t('收藏为批注')}</Text></Pressable>
                      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => shareText(`【${anchor.label}】\n${m.content}`)}><Text style={{ color: c.blue, paddingVertical: 4 }}>{t('分享这段回答')}</Text></Pressable>
                    </View>
                  )}
                </View>
              )}
            </View>
          ))}
          <Err msg={err} />
        </ScrollView>
        <View style={{ flexDirection: 'row', padding: 12, paddingBottom: 12 + ins.bottom, borderTopWidth: 1, borderColor: c.line }}>
          <TextInput value={input} onChangeText={setInput} placeholder={t('继续追问…')} placeholderTextColor={c.soft} maxLength={1000} onSubmitEditing={() => send(input)}
            style={{ flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: 4, paddingHorizontal: 10, color: c.ink, marginRight: 8 }} />
          {busy ? <Btn title="停止" onPress={stop} /> : <Btn primary title="发送" onPress={() => send(input)} disabled={!input.trim()} />}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** 用系统面板分享（也可选「拷贝」）文字；去掉 Markdown 记号，微信里看着干净 */
export async function shareText(text: string) {
  const message = text.replace(/^#{1,6}\s+/gm, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/^> /gm, '');
  try { await Share.share({ message }); } catch { /* 用户取消 */ }
}

/** 大白话正文：是什么、好坏怎么看、该怎么做，可用系统分享面板发给别人 */
export function PlainBody({ e, label, value }: { e: PlainEntry; label?: string; value?: string }) {
  const { c, t, fs } = useApp();
  const x = useTx();
  const [withValue, setWithValue] = useState(false);
  useEffect(() => setWithValue(false), [e, value]);
  const share = async () => {
    const own = withValue && value;
    const message = plainShareText({ ...e, what: x(e.what), mean: x(e.mean), todo: x(e.todo) }, own ? { label, value } : {});
    try { await Share.share({ message, title: e.term }); } catch { /* 用户取消或系统不支持 */ }
  };
  return (
    <View>
      {([['这是什么', e.what], ['好坏怎么看', e.mean], ['该怎么做', e.todo]] as const).map(([k, v]) => (
        <View key={k} style={{ marginBottom: 8 }}>
          <Text style={{ color: c.soft, fontSize: fs(13) }}>{t(k)}</Text>
          <Text style={{ color: c.ink, fontSize: fs(16), lineHeight: fs(26) }}>{x(v)}</Text>
        </View>
      ))}
      <View style={[styles.row, { gap: 10 }]}>
        <Btn small title="分享这段解释" onPress={share} />
        {value ? (
          <Pressable onPress={() => setWithValue(!withValue)} accessibilityRole="checkbox" accessibilityState={{ checked: withValue }} hitSlop={8}>
            <Text style={{ color: c.soft, fontSize: fs(13) }}>{withValue ? '☑' : '☐'} {t('连同我的结果一起分享')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
/** 大白话词条的外框 */
export function PlainBox({ term, children }: { term: string; children: React.ReactNode }) {
  const { c, t } = useApp();
  return (
    <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 4, padding: 12, marginBottom: 12, backgroundColor: c.bg }}>
      <View style={[styles.row, { marginBottom: 8 }]}>
        <Text style={{ color: c.ink, borderWidth: 1, borderColor: c.ink, borderRadius: 4, fontSize: 12, paddingHorizontal: 5, marginRight: 8 }}>{t('大白话')}</Text>
        <Text style={{ color: c.ink, fontFamily: SERIF, fontSize: 18, fontWeight: '700' }}>{t(term)}</Text>
      </View>
      {children}
    </View>
  );
}
/** 追问弹窗顶部：先用大白话讲清楚这一项 */
function PlainCard({ anchor }: { anchor: Anchor }) {
  const { c, t } = useApp();
  const p = useMemo(() => plainFor(anchor), [anchor]);
  const [cur, setCur] = useState<string | null>(null);
  useEffect(() => setCur(null), [anchor]);
  if (!p) return null;
  const e = (cur && plainTerm(cur)) || p.main;
  const chips = [p.main.term, ...p.related].filter((k) => k !== e.term);
  return (
    <PlainBox term={e.term}>
      <PlainBody e={e} label={e === p.main ? anchor.label : undefined} value={e === p.main ? anchor.value : undefined} />
      {chips.length ? (
        <View style={[styles.row, { gap: 10, marginTop: 10 }]}>
          <Text style={{ color: c.soft, fontSize: 13 }}>{t('这里还提到')}</Text>
          {chips.map((k) => <Pressable key={k} onPress={() => setCur(k)} accessibilityRole="button" hitSlop={6}><Text style={{ color: c.blue, fontSize: 15, paddingVertical: 4 }}>{t(k)}</Text></Pressable>)}
        </View>
      ) : null}
    </PlainBox>
  );
}
/** 「大白话」小标签 */
function PlainTag() {
  const { c, t, fs } = useApp();
  return <Text style={{ color: c.paper, backgroundColor: c.red, borderRadius: 4, overflow: 'hidden', fontSize: fs(12), fontWeight: '700', paddingHorizontal: 6, paddingVertical: 2, marginRight: 8 }}>{t('大白话')}</Text>;
}
/** 生词：点一下，就在原地展开解释 */
function PlainTerms({ terms }: { terms: string[] }) {
  const { c, t, fs } = useApp();
  const [open, setOpen] = useState('');
  const list = terms.filter((k) => plainTerm(k));
  const e = open ? plainTerm(open) : undefined;
  if (!list.length) return null;
  return (
    <View style={{ marginTop: 10 }}>
      <Text style={{ color: c.soft, fontSize: fs(13), marginBottom: 6 }}>{t('看不懂的词，点一下就有解释：')}</Text>
      <View style={[styles.row, { gap: 8 }]}>
        {list.map((k) => (
          <Pressable key={k} onPress={() => setOpen(open === k ? '' : k)} accessibilityRole="button" accessibilityState={{ expanded: open === k }} hitSlop={4}
            style={{ borderWidth: 1, borderColor: open === k ? c.red : c.line, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Text style={{ color: open === k ? c.red : c.blue, fontSize: fs(14) }}>{t(k.replace('（占卜）', ''))}</Text>
          </Pressable>
        ))}
      </View>
      {e ? <View style={{ marginTop: 10 }}><PlainBox term={e.term.replace('（占卜）', '')}><PlainBody e={e} /></PlainBox></View> : null}
    </View>
  );
}
/** 页面开头：这页是看什么的，直接写出来；怎么用点开看 */
function PageIntro({ title }: { title: string }) {
  const { c, t, fs } = useApp();
  const x = useTx();
  const [open, setOpen] = useState(false);
  const p = PAGE_PLAIN[title] || PAGE_PLAIN[{ 奇门遁甲: '三式', 大六壬: '三式' }[title] || ''];
  if (!p) return null;
  return (
    <View style={{ marginBottom: 14, borderLeftWidth: 3, borderLeftColor: c.red, paddingLeft: 10 }}>
      <P>{x(t(p.what))}</P>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8}>
        <Text style={{ color: c.blue, fontSize: fs(14), paddingVertical: 4 }}>{t('第一次用？三步看懂')} {open ? '▾' : '▸'}</Text>
      </Pressable>
      {open ? p.steps.map((s, i) => <P key={s} soft>{`${i + 1}. ${x(t(s))}`}</P>) : null}
    </View>
  );
}
/** 结果页最上面：把这次的结果用大白话说清楚。全在手机上算，不联网、不用 AI */
export function PlainSummary({ kind, result, insight, year, title, anchor }: { kind: string; result: any; insight?: any; year?: number; title: string; anchor?: Anchor }) {
  const { c, t, fs, ask } = useApp();
  const x = useTx();
  const p0 = useMemo(() => plainResult(kind, result, t, { insight, year }), [kind, result, insight, year, t]);
  if (!p0) return null;
  // 固定句子已由 t 翻好；方案里的原文再按语言转一次
  const p = { ...p0, head: x(p0.head), good: p0.good.map(x), care: p0.care.map(x), todo: p0.todo.map(x) };
  const sec = (k: string, l: string[], col: string) => (l.length ? (
    <View style={{ marginTop: 10 }}>
      <Text style={{ color: col, fontSize: fs(14), fontWeight: '700', marginBottom: 2 }}>{t(k)}</Text>
      {l.map((s) => <Text key={s} style={{ color: c.ink, fontSize: fs(16), lineHeight: fs(26) }}>· {s}</Text>)}
    </View>
  ) : null);
  return (
    <Card style={{ borderColor: c.red, marginTop: 8 }}>
      <View style={[styles.row, { marginBottom: 8 }]}><PlainTag /><Text style={{ color: c.soft, fontSize: fs(14) }}>{t('这次的结果，说白了')}</Text></View>
      <Text style={{ color: c.ink, fontFamily: SERIF, fontSize: fs(19), lineHeight: fs(30), fontWeight: '700' }}>{p.head}</Text>
      {sec('好的地方', p.good, c.gold)}
      {sec('要留意', p.care, c.red)}
      {sec('可以这样做', p.todo, c.blue)}
      <PlainTerms terms={p.terms} />
      <View style={[styles.row, { marginTop: 12 }]}>
        <Btn small title="分享给家人" onPress={() => shareText(plainResultText(t(title), p, t))} />
        {anchor ? <Btn small title="继续追问" onPress={() => ask({ ...anchor, value: anchor.value || p.head })} /> : null}
      </View>
      <P small soft>{t('传统文化说法，仅供参考')}</P>
    </Card>
  );
}

/** 追问弹窗里：书上怎么说（点开跳到原文） */
function BookPanel({ anchor, onOpen }: { anchor: Anchor; onOpen: () => void }) {
  const { c, t } = useApp();
  const [hits, setHits] = useState<any[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    const text = [anchor.label, anchor.value, anchor.basis].filter(Boolean).join('。').slice(0, 800);
    api.get<any[]>(`/api/books/lookup?kind=${encodeURIComponent(anchor.kind)}&limit=5&text=${encodeURIComponent(text)}${anchor.itemKey?.startsWith('term:') ? `&terms=${encodeURIComponent(anchor.label)}` : ''}`)
      .then((h) => live && setHits(h)).catch(() => live && setHits([]));
    return () => { live = false; };
  }, [anchor]);
  if (!hits?.length) return null;
  return (
    <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 4, padding: 10, marginBottom: 12, backgroundColor: c.bg }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button"><Text style={{ fontFamily: SERIF, color: c.ink }}>{t('书上怎么说')}（{hits.length}） {open ? '▾' : '▸'}</Text></Pressable>
      {open && hits.map((h) => (
        <Pressable key={`${h.bookId}:${h.chapter}:${h.para}`} style={{ marginTop: 8 }} onPress={() => { onOpen(); navRef.isReady() && navRef.navigate('Reader', { id: h.bookId, n: h.chapter, p: h.para, t: h.term.includes(':') ? '' : h.term, fromKind: anchor.kind, fromRef: anchor.refId }); }}>
          <Text style={{ color: c.blue, fontFamily: SERIF }}>《{h.title}》{h.ocr ? t('（扫描本 OCR）') : h.chapterTitle}</Text>
          <Text style={{ color: c.soft, fontSize: 13 }}>{h.snippet}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ProfileSelect({ value, onChange, label = '选择档案', filter }: { value: string; onChange: (v: string) => void; label?: string; filter?: (p: Profile) => boolean }) {
  const { profiles, t } = useApp();
  const list = filter ? profiles.filter(filter) : profiles;
  if (!list.length) return (
    <View style={{ marginBottom: 10 }}>
      <P small soft style={{ marginBottom: 6 }}>{t(label)}：{t('还没有可选的档案')}</P>
      <Btn small title="新建档案" onPress={() => { if (navRef.isReady()) navRef.navigate('Profiles', { create: true }); }} />
    </View>
  );
  return <Choice label={label} value={value} options={list.map((p) => ({ v: p.id, l: p.name }))} onChange={onChange} />;
}
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' } });

/** 正文翻译：繁体本机转换，英文由模型翻译并缓存 */
export function useTx() {
  const { lang } = useApp();
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => onTx(bump), []);
  return useCallback((s?: string | null) => tx(lang as Lang, s), [lang]);
}
export function TxNote() {
  const { lang, t, c } = useApp();
  useTx();
  if (lang !== 'en' || !txState.unavailable) return null;
  return <Text style={{ color: c.soft, fontSize: 12, marginBottom: 6 }}>{t('Detailed text stays in Chinese until an AI model is connected (Me → Model settings, or ask the admin). Interface labels are already in English.')}</Text>;
}

/** 某一页出错时只在这一页提示，其他页面照常使用，不会整个闪退 */
export class PageGuard extends React.Component<{ children: React.ReactNode }, { err: string }> {
  state = { err: '' };
  static getDerivedStateFromError(e: unknown) { return { err: String((e as Error)?.message || e) }; }
  render() { return this.state.err ? <PageError msg={this.state.err} onRetry={() => this.setState({ err: '' })} /> : this.props.children; }
}
function PageError({ msg, onRetry }: { msg: string; onRetry: () => void }) {
  const { t } = useApp();
  return (
    <Screen title="这一页出错了">
      <P>{t('您的档案和记录都还在，没有丢失。可以点「重试」，或先去别的页面。')}</P>
      <P small soft style={{ marginVertical: 8 }}>{msg.slice(0, 200)}</P>
      <View style={styles.row}><Btn primary title="重试" onPress={onRetry} /></View>
    </Screen>
  );
}
