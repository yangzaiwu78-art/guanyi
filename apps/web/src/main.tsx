import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { AppProvider, Icon, Spinner, useApp, useRoute } from './lib';
import { HomePage } from './pages/home';

// 各页面按需加载：首页只下载首页需要的代码，其余页面第一次打开时再下载
const ProfilesPage = React.lazy(() => import('./pages/profiles').then((x) => ({ default: x.ProfilesPage })));
const BaziPage = React.lazy(() => import('./pages/bazi').then((x) => ({ default: x.BaziPage })));
const DivinePage = React.lazy(() => import('./pages/divine').then((x) => ({ default: x.DivinePage })));
const AlmanacPage = React.lazy(() => import('./pages/almanac').then((x) => ({ default: x.AlmanacPage })));
const HehunPage = React.lazy(() => import('./pages/hehun').then((x) => ({ default: x.HehunPage })));
const NamingPage = React.lazy(() => import('./pages/naming').then((x) => ({ default: x.NamingPage })));
const FengshuiPage = React.lazy(() => import('./pages/fengshui').then((x) => ({ default: x.FengshuiPage })));
const XiangPage = React.lazy(() => import('./pages/xiang').then((x) => ({ default: x.XiangPage })));
const RecordsPage = React.lazy(() => import('./pages/records').then((x) => ({ default: x.RecordsPage })));
const AdminPage = React.lazy(() => import('./pages/admin').then((x) => ({ default: x.AdminPage })));
const CompassPage = React.lazy(() => import('./pages/compass').then((x) => ({ default: x.CompassPage })));
const ShishiPage = React.lazy(() => import('./pages/shishi').then((x) => ({ default: x.ShishiPage })));
const ZiweiPage = React.lazy(() => import('./pages/ziwei').then((x) => ({ default: x.ZiweiPage })));
const XuetangPage = React.lazy(() => import('./pages/xuetang').then((x) => ({ default: x.XuetangPage })));
const YinzhaiPage = React.lazy(() => import('./pages/yinzhai').then((x) => ({ default: x.YinzhaiPage })));
const HaomaPage = React.lazy(() => import('./pages/haoma').then((x) => ({ default: x.HaomaPage })));
const BooksPage = React.lazy(() => import('./books').then((x) => ({ default: x.BooksPage })));
const MePage = React.lazy(() => import('./pages/me').then((x) => ({ default: x.MePage })));
const ResetPage = React.lazy(() => import('./pages/me').then((x) => ({ default: x.ResetPage })));

const NAV: { group: string; items: [string, string, string][] }[] = [
  { group: '', items: [['/', '今日', 'today']] },
  { group: '命理', items: [['/bazi', '八字命盘', 'bazi'], ['/ziwei', '紫微斗数', 'ziwei'], ['/hehun', '合婚 · 配对', 'hehun'], ['/naming', '起名改名', 'naming'], ['/haoma', '号码吉凶', 'haoma']] },
  { group: '易经', items: [['/divine', '六爻 · 梅花', 'divine'], ['/shishi', '奇门 · 六壬', 'shishi'], ['/xuetang', '易学学堂', 'xuetang'], ['/books', '典籍书房', 'books']] },
  { group: '堪舆与相学', items: [['/luopan', '风水罗盘', 'luopan'], ['/fengshui', '阳宅风水', 'yangzhai'], ['/yinzhai', '阴宅风水', 'yinzhai'], ['/xiang', '手相面相', 'xiang']] },
  { group: '工具', items: [['/almanac', '黄历择日', 'almanac'], ['/profiles', '命主档案', 'profiles'], ['/records', '我的记录', 'records']] },
];
const TABS: [string, string, string][] = [['/', 'today', '今日'], ['/bazi', 'bazi', '命盘'], ['/divine', 'divine', '占卜'], ['/almanac', 'almanac', '黄历'], ['/me', 'me', '我的']];

function Shell() {
  const { path } = useRoute();
  const { t, config, user } = useApp();
  const top = '/' + (path.split('/')[1] || '');
  const brand = config?.branding;
  const page = (() => {
    switch (top) {
      case '/': return <HomePage />;
      case '/profiles': return <ProfilesPage />;
      case '/bazi': return <BaziPage />;
      case '/divine': return <DivinePage />;
      case '/almanac': return <AlmanacPage />;
      case '/hehun': return <HehunPage />;
      case '/naming': return <NamingPage />;
      case '/fengshui': return <FengshuiPage />;
      case '/luopan': return <CompassPage />;
      case '/shishi': return <ShishiPage />;
      case '/xiang': return <XiangPage />;
      case '/records': return <RecordsPage />;
      case '/me': return <MePage />;
      case '/reset': return <ResetPage />;
      case '/admin': return <AdminPage />;
      case '/ziwei': return <ZiweiPage />;
      case '/xuetang': return <XuetangPage />;
      case '/books': return <BooksPage />;
      case '/yinzhai': return <YinzhaiPage />;
      case '/haoma': return <HaomaPage />;
      default: return <p>{t('页面不存在')}</p>;
    }
  })();
  const sealChar = (brand?.appName || '观易').slice(0, 2);
  return (
    <div className="app">
      <aside className="rail">
        <a className="brand" href="#/">
          <span className={`seal ${brand?.logoLight ? '' : 'filled'}`}>{brand?.logoLight ? <img src="/api/public/branding/logo" alt="" /> : sealChar}</span>
          <span className="brand-name">{brand?.appName || '观易'}</span>
        </a>
        <nav aria-label={t('主导航')}>
          {NAV.map((g) => (
            <React.Fragment key={g.group}>
              {g.group && <div className="group">{t(g.group)}</div>}
              {g.items.map(([href, label, icon]) => <a key={href} href={`#${href}`} aria-current={top === href ? 'page' : undefined}><Icon name={icon} size={17} />{t(label)}</a>)}
            </React.Fragment>
          ))}
          <div className="group">{t('账户')}</div>
          <a href="#/me" aria-current={top === '/me' ? 'page' : undefined}>{user && !user.isGuest ? user.displayName || user.email : t('登录 / 设置')}</a>
          <a href="#/me?model">{t('模型设置')}</a>
          {user?.role === 'admin' && <a href="#/admin" aria-current={top === '/admin' ? 'page' : undefined}>{t('管理后台')}</a>}
        </nav>
      </aside>
      <main>
        <React.Suspense fallback={<Spinner />}>{page}</React.Suspense>
        <p className="disclaimer">{config?.disclaimer ? t(config.disclaimer) : ''}{config?.modelDisclosure ? ` ${config.modelDisclosure}` : ''}</p>
      </main>
      <nav className="tabbar" aria-label={t('底部导航')}>
        {TABS.map(([href, g, label]) => <a key={href} href={`#${href}`} aria-current={top === href ? 'page' : undefined}><Icon name={g} size={22} className="glyph" />{t(label)}</a>)}
      </nav>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<AppProvider><Shell /></AppProvider>);
