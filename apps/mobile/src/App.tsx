import React from 'react';
import { Text, View } from 'react-native';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { BookScreen, BooksScreen, ReaderScreen } from './screens/books';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, Icon, Loading, SERIF, TopInset, navRef, useApp } from './core';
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
const withTopInset = (C: React.ComponentType<any>) => function TabPage(p: any) { return <TopInset.Provider value><C {...p} /></TopInset.Provider>; };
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
        <Stack.Screen name="DivineResult" component={DivineResultScreen} options={{ title: t('卦象') }} />
        <Stack.Screen name="Hehun" component={HehunScreen} options={{ title: t('合婚 · 配对') }} />
        <Stack.Screen name="Ziwei" component={ZiweiScreen} options={{ title: t('紫微斗数') }} />
        <Stack.Screen name="Naming" component={NamingScreen} options={{ title: t('起名') }} />
        <Stack.Screen name="Compass" component={CompassScreen} options={{ title: t('风水罗盘') }} />
        <Stack.Screen name="Shishi" component={ShishiScreen} options={{ title: t('奇门 · 六壬') }} />
        <Stack.Screen name="Xuetang" component={XuetangScreen} options={{ title: t('易学学堂') }} />
        <Stack.Screen name="Fengshui" component={FengshuiScreen} options={{ title: t('阳宅风水') }} />
        <Stack.Screen name="Yinzhai" component={YinzhaiScreen} options={{ title: t('阴宅风水') }} />
        <Stack.Screen name="Haoma" component={HaomaScreen} options={{ title: t('号码吉凶') }} />
        <Stack.Screen name="Xiang" component={XiangScreen} options={{ title: t('相学') }} />
        <Stack.Screen name="Profiles" component={ProfilesScreen} options={{ title: t('档案') }} />
        <Stack.Screen name="Records" component={RecordsScreen} options={{ title: t('记录') }} />
        <Stack.Screen name="Record" component={RecordScreen} options={{ title: t('记录') }} />
        <Stack.Screen name="Books" component={BooksScreen} options={{ title: t('典籍书房') }} />
        <Stack.Screen name="Book" component={BookScreen} options={{ title: t('典籍') }} />
        <Stack.Screen name="Reader" component={ReaderScreen} options={{ title: t('原文') }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return <SafeAreaProvider><AppProvider><Root /></AppProvider></SafeAreaProvider>;
}
