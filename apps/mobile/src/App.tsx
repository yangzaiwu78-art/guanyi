import React from 'react';
import { Text, View } from 'react-native';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { BookScreen, BooksScreen, ReaderScreen } from './screens/books';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, Icon, Loading, PageGuard, SERIF, TopInset, navRef, useApp } from './core';
import { HaomaScreen } from './screens/haoma';
import { YinzhaiScreen } from './screens/yinzhai';
import { AlmanacScreen, BaziScreen, DivineResultScreen, DivineScreen, HomeScreen } from './screens/main';
import { CompassScreen } from './screens/compass';
import { ShishiScreen } from './screens/shishi';
import { XuetangScreen } from './screens/xuetang';
import { ZiweiScreen, FengshuiScreen, HehunScreen, MeScreen, NamingScreen, ProfilesScreen, RecordScreen, RecordsScreen, ToolsScreen, XiangScreen } from './screens/tools';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
/** 标签页没有导航栏：告诉页面让出状态栏（刘海 / 灵动岛）的高度 */
const withTopInset = (C: React.ComponentType<any>) => function TabPage(p: any) { return <TopInset.Provider value><PageGuard><C {...p} /></PageGuard></TopInset.Provider>; };
const guard = (C: React.ComponentType<any>) => function StackPage(p: any) { return <PageGuard><C {...p} /></PageGuard>; };
const PAGES: [string, React.ComponentType<any>, string][] = ([
  ['DivineResult', DivineResultScreen, '卦象'],
  ['Hehun', HehunScreen, '合婚 · 配对'],
  ['Ziwei', ZiweiScreen, '紫微斗数'],
  ['Naming', NamingScreen, '起名'],
  ['Compass', CompassScreen, '风水罗盘'],
  ['Shishi', ShishiScreen, '奇门 · 六壬'],
  ['Xuetang', XuetangScreen, '易学学堂'],
  ['Fengshui', FengshuiScreen, '阳宅风水'],
  ['Yinzhai', YinzhaiScreen, '阴宅风水'],
  ['Haoma', HaomaScreen, '号码吉凶'],
  ['Xiang', XiangScreen, '相学'],
  ['Profiles', ProfilesScreen, '档案'],
  ['Records', RecordsScreen, '记录'],
  ['Record', RecordScreen, '记录'],
  ['Books', BooksScreen, '典籍书房'],
  ['Book', BookScreen, '典籍'],
  ['Reader', ReaderScreen, '原文'],
] as [string, React.ComponentType<any>, string][]).map(([n, C, l]) => [n, guard(C), l]);
const TABS: [string, React.ComponentType<any>, string, string][] = ([
  ['Home', HomeScreen, 'today', '今日'], ['Bazi', BaziScreen, 'bazi', '命盘'], ['Divine', DivineScreen, 'divine', '占卜'], ['Almanac', AlmanacScreen, 'almanac', '黄历'], ['Tools', ToolsScreen, 'tools', '工具'], ['Me', MeScreen, 'me', '我的'],
] as [string, React.ComponentType<any>, string, string][]).map(([n, C, g, l]) => [n, withTopInset(C), g, l]);

function Tabs() {
  const { c, t } = useApp();
  return (
    <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: c.red, tabBarInactiveTintColor: c.soft, tabBarStyle: { backgroundColor: c.paper, borderTopColor: c.line } }}>
      {TABS.map(([name, comp, glyph, label]) => (
        <Tab.Screen key={name} name={name} component={comp} options={{ tabBarLabel: t(label), tabBarIcon: ({ color }) => <Icon name={glyph} size={22} color={color} /> }} />
      ))}
    </Tab.Navigator>
  );
}

function Root() {
  const { ready, c, t } = useApp();
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}><StatusBar style={c.bg === '#161b21' ? 'light' : 'dark'} translucent backgroundColor="transparent" /><Loading /></View>;
  const base = c.bg === '#161b21' ? DarkTheme : DefaultTheme;
  return (
    <NavigationContainer ref={navRef} theme={{ ...base, colors: { ...base.colors, background: c.bg, card: c.paper, text: c.ink, border: c.line, primary: c.red } }}>
      <StatusBar style={c.bg === '#161b21' ? 'light' : 'dark'} translucent backgroundColor="transparent" />
      <Stack.Navigator screenOptions={{ headerTintColor: c.ink, headerStyle: { backgroundColor: c.paper }, headerTitleStyle: { fontFamily: SERIF } }}>
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        {PAGES.map(([name, comp, title]) => <Stack.Screen key={name} name={name} component={comp} options={{ title: t(title) }} />)}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return <SafeAreaProvider><AppProvider><Root /></AppProvider></SafeAreaProvider>;
}
