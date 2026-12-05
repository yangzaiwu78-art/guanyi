// 简繁转换（常用字表 + 词组优先）与英文术语表。上线前繁体文案需按香港用词人工校对；可替换为 OpenCC。
const PAIRS = `万萬与與专專业業丛叢东東丝絲丢丟两兩严嚴丧喪个個丰豐临臨为為丽麗举舉么麼义義乌烏乐樂乔喬习習乡鄉书書买買乱亂争爭亏虧亚亞产產亲親亿億仅僅从從仑侖仓倉仪儀们們价價众眾优優会會伞傘伟偉传傳伤傷伦倫伪偽体體佣傭侠俠侣侶侦偵侧側侨僑俭儉债債倾傾偿償储儲儿兒党黨兰蘭关關兴興养養兽獸内內冈岡册冊写寫军軍农農冯馮冲沖决決况況冻凍净淨凉涼减減凑湊凤鳳凭憑凯凱击擊划劃刘劉则則刚剛创創删刪别別剂劑剑劍剧劇劝勸办辦务務动動励勵劲勁劳勞势勢勋勳匀勻华華协協单單卖賣卢盧卫衛却卻厂廠厅廳厉厲压壓厌厭厕廁厢廂厦廈县縣参參双雙发發变變叙敘叶葉号號叹嘆吓嚇吕呂吗嗎吨噸听聽启啟吴吳员員呗唄响響哑啞哗嘩唤喚啸嘯喷噴嘱囑团團园園围圍国國图圖圆圓圣聖场場坏壞块塊坚堅坛壇坟墳坠墜垄壟垒壘垦墾执執堕墮墙牆壮壯声聲壳殼壶壺处處备備复復够夠头頭夸誇夹夾夺奪奋奮奖獎妆妝妇婦妈媽娄婁娱娛婴嬰孙孫学學宁寧宝寶实實宠寵审審宪憲宫宮宽寬宾賓对對寻尋导導寿壽将將尔爾尘塵尝嘗层層属屬屡屢岁歲岂豈岗崗岛島岳嶽岭嶺岚嵐峡峽币幣师師帐帳带帶帮幫广廣庄莊庆慶库庫应應庙廟庞龐废廢开開异異弃棄张張弥彌弯彎弹彈强強归歸当當录錄彦彥彻徹径徑忆憶忧憂怀懷态態怜憐总總恋戀恒恆恶惡恳懇恺愷悦悅悬懸惊驚惧懼惨慘惩懲惯慣愤憤愿願懒懶戏戲战戰户戶扑撲扩擴扫掃扬揚扰擾抚撫抛拋抢搶护護报報担擔拟擬拥擁择擇挂掛挡擋挣掙挤擠挥揮捞撈损損换換据據掷擲摄攝摆擺摇搖撑撐敌敵数數斋齋断斷无無旧舊时時旷曠显顯晋晉晓曉晕暈暂暫术術机機杀殺杂雜权權条條来來杨楊极極构構枪槍枣棗柜櫃标標栋棟栏欄树樹样樣桥橋桦樺梦夢检檢楼樓欢歡欧歐残殘毕畢气氣汇匯汉漢汤湯沟溝没沒沪滬泪淚泽澤洁潔浅淺浊濁测測济濟浓濃涂塗涛濤润潤涨漲渊淵渐漸温溫湾灣滚滾满滿滤濾滥濫潇瀟灭滅灯燈灵靈灾災灿燦炉爐点點炼煉烁爍烛燭烟煙烦煩烧燒热熱焕煥爱愛爷爺牵牽犹猶独獨狮獅猎獵献獻环環现現琐瑣瑶瑤电電画畫畅暢疗療疮瘡盖蓋盘盤着著睁睜矫矯码碼础礎硕碩确確礼禮祸禍禅禪离離种種积積称稱稳穩穷窮窃竊竞競笔筆签簽简簡类類粮糧紧緊纠糾红紅约約级級纪紀纬緯纯純纱紗纲綱纳納纵縱纷紛纸紙线線练練组組细細终終绍紹经經结結绕繞绘繪给給络絡绝絕统統继繼绩績续續绳繩维維绵綿综綜绿綠缓緩编編缘緣缩縮网網罗羅罚罰罢罷职職联聯聪聰肃肅肠腸肤膚肾腎胆膽胜勝脉脈脏臟脑腦脸臉腾騰舆輿艰艱艺藝节節芦蘆苏蘇荐薦荡蕩荣榮药藥获獲莹瑩营營萧蕭蓝藍虑慮虚虛虽雖蚀蝕补補衬襯袭襲装裝观觀规規视視览覽觉覺誉譽计計订訂认認讨討让讓训訓议議讯訊记記讲講许許论論设設访訪证證评評识識诉訴词詞译譯试試诗詩诚誠话話询詢该該详詳语語误誤说說请請诸諸读讀课課谁誰调調谈談谋謀谢謝谨謹谱譜贝貝负負贡貢财財责責贤賢败敗货貨质質贩販贪貪贫貧购購贯貫贴貼贵貴贷貸费費贺賀资資赋賦赏賞赔賠赖賴赚賺赛賽赞贊赠贈赵趙赶趕跃躍践踐踪蹤车車轨軌转轉轮輪软軟轻輕载載较較辅輔辈輩辉輝输輸辞辭边邊辽遼达達迁遷过過运運还還这這进進远遠违違连連迟遲选選递遞逻邏遗遺邓鄧邮郵邻鄰郑鄭释釋鉴鑒针針钟鐘钢鋼钱錢钦欽钧鈞钰鈺铁鐵铭銘铮錚银銀锁鎖锋鋒锐銳错錯锦錦键鍵镇鎮长長门門闪閃闭閉问問闲閒间間闻聞阀閥阅閱队隊阳陽阴陰阵陣阶階际際陆陸陈陳险險随隨隐隱难難雾霧静靜韦韋韩韓页頁顶頂项項顺順须須顾顧顿頓预預领領频頻题題颜顏额額风風飞飛饭飯饮飲饰飾饱飽馆館马馬驰馳驱驅驻駐驾駕验驗骑騎鱼魚鲁魯鸟鳥鸡雞鸣鳴鸿鴻鹏鵬鹤鶴麦麥黄黃齐齊龙龍龟龜驿驛鸾鸞禄祿医醫兑兌闰閏档檔账帳铜銅颗顆迹跡绪緒纹紋颧顴颌頜阔闊厨廚卧臥灶竈镜鏡并並准準尽盡适適赐賜筑築筹籌鲜鮮闹鬧骗騙恼惱链鏈诀訣窍竅隶隸骤驟几幾后後历歷涡渦挡擋龚龔邹鄒钻鑽称稱拨撥滨濱粤粵`;
const MAP = new Map<string, string>();
for (let i = 0; i + 1 < PAIRS.length; i += 2) MAP.set(PAIRS[i], PAIRS[i + 1]);
const PHRASES: [string, string][] = [
  ['黄历', '黃曆'], ['农历', '農曆'], ['公历', '公曆'], ['阳历', '陽曆'], ['阴历', '陰曆'], ['万年历', '萬年曆'], ['历法', '曆法'], ['日历', '日曆'],
  ['注册', '註冊'], ['批注', '批註'], ['后台', '後台'], ['皇后', '皇后'], ['头发', '頭髮'], ['理发', '理髮'], ['干支', '干支'], ['天干', '天干'],
  ['紫微斗数', '紫微斗數'], ['范围', '範圍'], ['里面', '裡面'], ['周易', '周易'],
];

export function toTraditional(s: string): string {
  if (!s) return s;
  let out = s;
  const placeholders: string[] = [];
  for (const [a, b] of PHRASES) {
    if (out.includes(a)) {
      out = out.split(a).join(`\u0000${placeholders.length}\u0000`);
      placeholders.push(b);
    }
  }
  out = [...out].map((c) => MAP.get(c) ?? c).join('');
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => placeholders[Number(i)]);
}

/** 深度转换对象中的所有字符串 */
export function deepTraditional<T>(v: T): T {
  if (typeof v === 'string') return toTraditional(v) as unknown as T;
  if (Array.isArray(v)) return v.map(deepTraditional) as unknown as T;
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = deepTraditional(x);
    return o as T;
  }
  return v;
}

export const EN_GLOSSARY: Record<string, string> = {
  木: 'Wood', 火: 'Fire', 土: 'Earth', 金: 'Metal', 水: 'Water',
  比肩: 'Friend', 劫财: 'Rob Wealth', 食神: 'Eating God', 伤官: 'Hurting Officer', 偏财: 'Indirect Wealth', 正财: 'Direct Wealth',
  七杀: 'Seven Killings', 正官: 'Direct Officer', 偏印: 'Indirect Resource', 正印: 'Direct Resource', 日主: 'Day Master',
  年柱: 'Year Pillar', 月柱: 'Month Pillar', 日柱: 'Day Pillar', 时柱: 'Hour Pillar',
  身强: 'Strong', 身弱: 'Weak', 中和: 'Balanced', 从强: 'Follow-Strong', 从弱: 'Follow-Weak',
  用神: 'Useful God', 喜神: 'Favorable', 忌神: 'Unfavorable', 大运: 'Luck Pillar', 流年: 'Annual Pillar',
  兄弟: 'Siblings', 子孙: 'Offspring', 妻财: 'Wealth', 官鬼: 'Officer/Ghost', 父母: 'Parents',
  生气: 'Sheng Qi', 天医: 'Tian Yi', 延年: 'Yan Nian', 伏位: 'Fu Wei', 绝命: 'Jue Ming', 五鬼: 'Wu Gui', 六煞: 'Liu Sha', 祸害: 'Huo Hai',
};
export const enTerm = (zh: string) => (EN_GLOSSARY[zh] ? `${EN_GLOSSARY[zh]} (${zh})` : zh);
