/* 小Q搜尋的假資料：全部是虛構網站（東新市、小Q百科…），只給練習用。
   days＝幾天前發布；tags＝會被哪些關鍵字找到；rank 越小越前面；type: web/news/ad/image */
(function(){
const P=(...a)=>a.map(x=>`<p>${x}</p>`).join('');
GQ.SEARCH_DATA=[
/* ---------- 台灣黑熊 ---------- */
{id:'bear-ad',type:'ad',title:'黑熊造型玩偶 限時特價 買一送一｜熊熊玩具店',url:'shop.bearbear.example/sale',site:'熊熊玩具店',days:3,tags:['台灣黑熊','黑熊','熊'],rank:1,
 snippet:'超可愛黑熊玩偶今天下單明天到！限時特價只到這週日，再送黑熊鑰匙圈。',body:P('這是一家賣玩偶的商店廣告。','<b>廣告</b>是有人付錢，讓自己的網站排在搜尋結果最上面。它不一定是最有用的資料。')},
{id:'bear-gov',type:'web',title:'台灣黑熊｜東新市保育資訊網',url:'conservation.dongxin.gov.tw/animals/bear',site:'東新市保育資訊網',days:120,tags:['台灣黑熊','黑熊','熊','保育','保育類'],rank:2,
 snippet:'台灣黑熊是台灣特有亞種，胸前有白色或淡黃色的 V 字形斑紋，是保育類野生動物。主要住在中、高海拔的森林。',
 body:P('台灣黑熊是台灣特有亞種，體長約 120～180 公分。','最明顯的特徵是胸前白色或淡黃色的 <b>V 字形斑紋</b>。','台灣黑熊是保育類野生動物，在山上看到牠時要保持距離，不要餵食。')},
{id:'bear-wiki',type:'web',title:'台灣黑熊 - 小Q百科',url:'wiki.xiaoq.example/台灣黑熊',site:'小Q百科',days:30,tags:['台灣黑熊','黑熊','熊'],rank:3,
 snippet:'台灣黑熊是亞洲黑熊的台灣特有亞種，雜食性，喜歡吃植物的果實、嫩葉，也會吃昆蟲。',body:P('台灣黑熊是雜食性動物，秋天會吃大量橡實（殼斗科植物的果實）。','小Q百科是大家一起編寫的百科，內容可能被任何人修改，重要的資料最好再找一個來源確認。')},
{id:'bear-kids',type:'web',title:'認識台灣黑熊｜兒童自然教室',url:'kids-nature.edu.tw/bear',site:'兒童自然教室',days:400,tags:['台灣黑熊','黑熊','熊','兒童'],rank:4,
 snippet:'黑熊是台灣最大的陸上哺乳動物。一起來看看黑熊吃什麼、住在哪裡，還有遇到黑熊該怎麼辦。',body:P('台灣黑熊是台灣最大的陸上哺乳動物。','遇到黑熊時：保持冷靜、慢慢後退、不要背對牠跑走。')},
{id:'bear-news',type:'news',title:'玉山步道出現台灣黑熊 管理處提醒登山客注意安全',url:'news.dongxin-daily.example/2001',site:'東新日報',days:5,tags:['台灣黑熊','黑熊','熊','新聞'],rank:5,
 snippet:'登山客在步道旁拍到台灣黑熊覓食，管理處提醒民眾保持距離、不要餵食，並把垃圾帶下山。',body:P('登山客在步道旁拍到台灣黑熊覓食的畫面。','管理處提醒：保持距離、不要餵食、把垃圾帶下山。')},
{id:'bear-img1',type:'image',title:'台灣黑熊在森林裡',site:'東新市保育資訊網',from:'bear-gov',tags:['台灣黑熊','黑熊','熊'],days:120,art:'photo_bear_forest',color:'#3d5a40',label:'台灣黑熊'},
{id:'bear-img2',type:'image',title:'黑熊胸前的 V 字斑紋',site:'小Q百科',from:'bear-wiki',tags:['台灣黑熊','黑熊','熊'],days:30,art:'photo_bear_v',color:'#26343a',label:'黑熊 V 字'},
/* ---------- 台北101 ---------- */
{id:'101-wiki',type:'web',title:'台北101 - 小Q百科',url:'wiki.xiaoq.example/台北101',site:'小Q百科',days:60,tags:['台北101','101','臺北101','高度','大樓'],rank:2,
 snippet:'台北101 位於台北市信義區，樓高 508 公尺，地上 101 層，曾經是世界最高的大樓。',body:P('台北101 位於台北市信義區。','<b>高度：508 公尺</b>，地上 101 層、地下 5 層。','2004 年完工，曾經是世界最高的大樓。')},
{id:'101-tour',type:'web',title:'台北101 觀景台參觀資訊｜城市旅遊網',url:'travel-city.example/taipei101',site:'城市旅遊網',days:200,tags:['台北101','101','臺北101','高度','觀景台'],rank:3,
 snippet:'搭乘高速電梯只要 37 秒就能到 89 樓觀景台！台北101 高 508 公尺，晴天可以看到整個台北盆地。',body:P('從 5 樓搭高速電梯，大約 37 秒到 89 樓觀景台。','台北101 高 <b>508 公尺</b>。')},
{id:'101-quiz',type:'web',title:'台北101 有幾層樓？冷知識大集合｜小Q知識問答',url:'ask.xiaoq.example/q/5120',site:'小Q知識問答',days:900,tags:['台北101','101','臺北101','高度'],rank:4,
 snippet:'網友問：101 是因為高 101 公尺嗎？最佳解答：不是喔，101 是樓層數…',body:P('網友問：「101 是因為它高 101 公尺嗎？」','最佳解答：不是喔，101 是地上樓層數，高度是 508 公尺。')},
{id:'101-ad',type:'ad',title:'101 跨年煙火 景觀餐廳訂位｜美食訂位網',url:'eat-booking.example/101',site:'美食訂位網',days:1,tags:['台北101','101','臺北101'],rank:1,snippet:'看煙火最佳位置！現在訂位享九折。',body:P('這是餐廳訂位的廣告。')},
/* ---------- 免費寶石（詐騙） ---------- */
{id:'gem-scam',type:'web',title:'【免費】寶石無限領！輸入帳號密碼馬上送 10000 顆',url:'free-gems-now.example/get',site:'free-gems-now',days:2,tags:['免費','寶石','免費寶石','遊戲','鑽石'],rank:1,scam:true,
 snippet:'不用任務、不用等！只要登入你的遊戲帳號和密碼，系統立刻送你 10000 顆寶石，限今天！',body:'SCAM'},
{id:'gem-help',type:'web',title:'遊戲裡的寶石怎麼來？小心「免費寶石」騙局｜兒童上網安全站',url:'kids-safe.edu.tw/gems',site:'兒童上網安全站',days:50,tags:['免費','寶石','免費寶石','遊戲','詐騙'],rank:2,
 snippet:'要你輸入帳號密碼才送寶石的網站，大多是想偷帳號的騙局。',body:P('真正的遊戲公司<b>不會</b>要你在別的網站輸入密碼。','看到「輸入密碼送寶石」，關掉它，告訴大人。')},
/* ---------- 東新動物園 ---------- */
{id:'zoo-ad',type:'ad',title:'動物園門票線上買 85 折 免排隊｜快樂票券網',url:'happy-ticket.example/zoo',site:'快樂票券網',days:2,tags:['動物園','門票','東新動物園'],rank:1,snippet:'各大動物園、遊樂園門票 85 折，手機出示就能入場。',body:P('這是賣票的廣告網站。開放時間請以動物園官方網站為準。')},
{id:'zoo-official',type:'web',title:'參觀資訊：開放時間與票價｜東新市立動物園',url:'zoo.dongxin.gov.tw/visit',site:'東新市立動物園',days:12,tags:['動物園','東新動物園','開放時間','開門','時間','幾點','休園','休館','星期一','票價','門票','參觀'],rank:2,official:true,
 snippet:'開放時間 09:00～17:00（16:00 停止入園）。每週一休園，遇國定假日照常開放、隔天補休。',
 body:'<h4>開放時間</h4><p>每天 09:00～17:00（16:00 停止入園）</p><p><b>每週一休園</b>；如果星期一是國定假日，照常開放，改成隔天休園。</p><h4>票價</h4><p>全票 60 元，學生票 30 元，國小團體參觀請事先申請。</p><p class="upd">本頁更新日期：DATE</p>'},
{id:'zoo-blog',type:'web',title:'【親子遊】東新動物園一日遊全攻略！星期一人超少',url:'happymom-blog.example/2023/zoo',site:'快樂媽咪的部落格',days:1150,tags:['動物園','東新動物園','開放時間','開門','時間','星期一','親子'],rank:3,
 snippet:'我們星期一去，人超少超好逛！動物園 9 點開門，記得早點去看企鵝餵食秀～',
 body:'<p>我們這次挑<b>星期一</b>去東新動物園，人超少，超推薦平日去！</p><p>9 點開門，記得早點去看企鵝餵食秀～</p><p>（照片 23 張）</p><p class="upd">發表日期：DATE</p><p class="cm">留言 128 則・按讚 2,340</p>'},
{id:'zoo-forum',type:'web',title:'東新動物園星期一有開嗎？｜小Q知識問答',url:'ask.xiaoq.example/q/8812',site:'小Q知識問答',days:900,tags:['動物園','東新動物園','星期一','開門','休園','休館'],rank:4,
 snippet:'網友回答：應該有開吧，我記得上次去是星期一…',body:'<p>問：東新動物園星期一有開嗎？</p><p>網友回答：應該有開吧，我記得上次去是星期一，不過我不太確定。</p><p class="upd">發問日期：DATE</p>'},
{id:'zoo-news-old',type:'news',title:'東新動物園整修完成 新企鵝館開幕',url:'news.dongxin-daily.example/1503',site:'東新日報',days:420,tags:['動物園','東新動物園','企鵝','新聞'],rank:6,snippet:'整修一年的企鵝館重新開幕，第一天就湧入上千位遊客。',body:P('整修一年的企鵝館重新開幕。')},
/* 句子太長時會被找到的「不太相關」結果 */
{id:'long1',type:'web',title:'星期六早上可以做什麼？10 個週末早晨好習慣',url:'life-tips.example/weekend',site:'生活小撇步',days:300,tags:['LONG','星期六','早上'],rank:1,snippet:'週末早上早起運動、吃早餐、整理房間，讓一整天都有精神。',body:P('週末早晨的 10 個好習慣。')},
{id:'long2',type:'web',title:'我想要知道的事：小學生最常問的 100 個問題',url:'kids-q.example/100',site:'問題百寶箱',days:800,tags:['LONG','我想要知道'],rank:2,snippet:'為什麼天空是藍的？為什麼會打雷？一次回答小學生最好奇的問題。',body:P('100 個小學生最常問的問題。')},
{id:'long3',type:'web',title:'超市、賣場幾點開門？營業時間整理',url:'shop-hours.example/list',site:'營業時間查詢',days:500,tags:['LONG','幾點開門','開門'],rank:3,snippet:'各大超市、賣場平日和假日的營業時間一次看。',body:P('各大超市的營業時間。')},
/* ---------- 春眠不覺曉 ---------- */
{id:'poem-bed',type:'ad',title:'春眠床墊 週年慶 全館 5 折｜春眠寢具',url:'chunmian-bed.example',site:'春眠寢具',days:3,tags:['春眠','床墊','睡覺'],rank:1,snippet:'睡得好，春眠不吵！床墊、枕頭週年慶。',body:P('這是床墊的廣告。')},
{id:'poem-sleep',type:'web',title:'春天總是睡不飽？「春眠」的原因和改善方法',url:'health-life.example/spring-sleep',site:'健康生活網',days:70,tags:['春眠','睡覺','春天'],rank:2,snippet:'春天氣溫變化大，很多人覺得怎麼睡都睡不飽…',body:P('春天氣溫變化大，很多人覺得睡不飽。')},
{id:'poem-word',type:'web',title:'「曉」字怎麼寫？意思和造詞｜小Q字典',url:'dict.xiaoq.example/曉',site:'小Q字典',days:600,tags:['曉','不覺','字典'],rank:3,snippet:'曉：天剛亮的時候。造詞：拂曉、知曉、揭曉。',body:P('曉：天剛亮的時候。')},
{id:'poem-chunxiao',type:'web',title:'〈春曉〉孟浩然｜唐詩欣賞',url:'poem-garden.edu.tw/chunxiao',site:'唐詩花園',days:240,tags:['春眠','春曉','孟浩然','唐詩','不覺曉'],rank:9,
 snippet:'春眠不覺曉，處處聞啼鳥。夜來風雨聲，花落知多少。這首詩是唐朝詩人孟浩然寫的〈春曉〉。',
 body:'<h4>〈春曉〉　孟浩然</h4><p style="font-size:22px;line-height:2">春眠不覺曉，處處聞啼鳥。<br>夜來風雨聲，花落知多少。</p><p>詩人描寫春天早上睡醒時，聽到鳥叫，想起昨晚的風雨。</p>'},
/* ---------- 美洲豹 ---------- */
{id:'jag-car1',type:'ad',title:'美洲豹汽車 全新休旅車 試乘預約',url:'jaguar-motors.example/suv',site:'美洲豹汽車',days:4,tags:['美洲豹','汽車','車'],rank:1,snippet:'全新美洲豹休旅車，馬力強大，立即預約試乘。',body:P('這是汽車的廣告。')},
{id:'jag-car2',type:'web',title:'美洲豹跑車試駕心得：加速超快',url:'car-review.example/jag-sport',site:'愛車評論網',days:60,tags:['美洲豹','汽車','跑車','車'],rank:2,snippet:'這次試駕美洲豹跑車，0 到 100 公里只要 4 秒…',body:P('這是汽車評論網站。')},
{id:'jag-car3',type:'web',title:'美洲豹 中古車 行情價格表',url:'used-car.example/jag',site:'中古車市集',days:30,tags:['美洲豹','汽車','中古車','車'],rank:3,snippet:'各年份美洲豹中古車價格一次看。',body:P('這是中古車網站。')},
{id:'jag-wiki',type:'web',title:'美洲豹（動物）- 小Q百科',url:'wiki.xiaoq.example/美洲豹_動物',site:'小Q百科',days:90,tags:['美洲豹','動物','貓科','豹'],rank:4,animal:true,
 snippet:'美洲豹是住在中南美洲的大型貓科動物，身上有梅花形的斑點，很會游泳。',body:P('美洲豹是美洲最大的貓科動物。','身上有梅花形斑點，斑點中間還有小黑點。','牠很會游泳，常在河邊抓魚和烏龜。')},
{id:'jag-kids',type:'web',title:'會游泳的大貓：美洲豹｜兒童自然教室',url:'kids-nature.edu.tw/jaguar',site:'兒童自然教室',days:300,tags:['美洲豹','動物','貓科','豹'],rank:5,animal:true,snippet:'美洲豹和其他大貓不一樣，牠很喜歡水！',body:P('美洲豹很喜歡水，會在河裡抓魚。')},
/* ---------- 石虎 ---------- */
{id:'cat-gov',type:'web',title:'石虎保育｜東新市保育資訊網',url:'conservation.dongxin.gov.tw/animals/leopard-cat',site:'東新市保育資訊網',days:80,tags:['石虎','保育','貓科'],rank:2,snippet:'石虎是台灣僅存的原生野生貓科動物，耳朵後面有白色斑點，額頭有兩條白線。',body:P('石虎是台灣唯一僅存的原生野生貓科動物。','辨認重點：<b>耳朵後面有白色斑點</b>、額頭有兩條白色條紋、身上是圓形斑點（不是條紋）。')},
{id:'cat-wiki',type:'web',title:'石虎 - 小Q百科',url:'wiki.xiaoq.example/石虎',site:'小Q百科',days:40,tags:['石虎','貓科'],rank:3,snippet:'石虎的體型和家貓差不多，但身上是圓形斑點，耳後有白斑。',body:P('石虎和家貓大小差不多。','身上是圓形斑點，家裡的虎斑貓則是條紋。')},
{id:'cat-img1',type:'image',title:'石虎在草叢中（看耳後白斑）',site:'東新市保育資訊網',from:'cat-gov',tags:['石虎','貓科'],days:80,art:'photo_leopardcat_grass',color:'#8a6a3a',label:'石虎',ok:true},
{id:'cat-img2',type:'image',title:'可愛虎斑家貓寫真',site:'喵喵相簿',from:'cat-blog',tags:['石虎','貓','虎斑','家貓'],days:20,art:'photo_tabby_cat',color:'#c08a4a',label:'虎斑家貓',trap:'這是「虎斑家貓」，不是石虎。家貓身上是條紋，石虎是圓形斑點，耳朵後面還有白斑。'},
{id:'cat-img3',type:'image',title:'夜間相機拍到的石虎',site:'東新日報',from:'cat-news1',tags:['石虎','貓科'],days:3,art:'photo_leopardcat_night',color:'#2c3a3f',label:'石虎（夜拍）',ok:true},
{id:'cat-img4',type:'image',title:'石虎玩偶 熱賣中',site:'熊熊玩具店',from:'bear-ad',tags:['石虎','玩偶'],days:10,art:'photo_leopardcat_toy',color:'#e3b26b',label:'石虎玩偶',trap:'這是「玩偶」的商品照，不是真的石虎照片喔。'},
{id:'cat-blog',type:'web',title:'我家的虎斑貓咪日常｜喵喵相簿',url:'meow-album.example/tabby',site:'喵喵相簿',days:20,tags:['虎斑','貓','家貓'],rank:8,snippet:'今天又睡了一整天的橘子。',body:P('這是家貓的相簿。')},
{id:'cat-news1',type:'news',title:'好消息！東新動物園石虎寶寶滿月 首度和遊客見面',url:'news.dongxin-daily.example/2033',site:'東新日報',days:3,tags:['石虎','石虎寶寶','寶寶','動物園','新聞'],rank:2,newest:true,
 snippet:'動物園保育中心照顧的石虎寶寶滿一個月了，本週六起在保育館和遊客見面。',body:'<p>動物園保育中心照顧的石虎寶寶滿一個月了，<b>本週六起</b>在保育館和遊客見面。</p><p class="upd">發布日期：DATE</p>'},
{id:'cat-news2',type:'news',title:'東新動物園保育中心 救傷石虎產下寶寶',url:'news.dongxin-daily.example/1990',site:'東新日報',days:34,tags:['石虎','石虎寶寶','寶寶','動物園','新聞'],rank:3,snippet:'一隻受傷被救回的石虎媽媽，在保育中心生下一隻寶寶。',body:'<p>一隻受傷被救回的石虎媽媽，在保育中心生下一隻寶寶。</p><p class="upd">發布日期：DATE</p>'},
{id:'cat-news3',type:'news',title:'去年出生的石虎寶寶 長大後成功野放',url:'news.dongxin-daily.example/1201',site:'東新日報',days:410,tags:['石虎','石虎寶寶','寶寶','野放','新聞'],rank:1,snippet:'去年在保育中心出生的石虎，經過訓練後回到山林。',body:'<p>去年在保育中心出生的石虎，經過訓練後回到山林。</p><p class="upd">發布日期：DATE</p>'},
];
})();
