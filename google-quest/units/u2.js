/* 第 2 單元：搜尋高手（關卡 id 要和 api/_lib/catalog.js 一樣） */
(function(){
const isS=ev=>ev&&ev.type==='search';
const LONGQ='我想要知道東新動物園星期六早上是幾點開門呢';
const TIMEW=/開放|開門|時間|幾點|休園|休館/;
GQ.defineUnit('u2',{levels:[
{id:'l1',title:'關鍵字瘦身',kind:'op',sim:'search',
 intro:'小安用<b>一整句話</b>搜尋，結果跑出一堆不相關的東西。幫他改成 2～3 個<b>關鍵字</b>！',
 setup:c=>{c.sim.search(LONGQ)},
 steps:[
  {t:'把搜尋框裡的句子改短：只留 2～3 個關鍵字，詞和詞中間空一格，再搜尋',hint:['先想：最重要的詞是什麼？→「動物園」和「開放時間」','把框框裡的字全部刪掉（按框框右邊的 ✕）','打「動物園 開放時間」，按 Enter'],
   ok:(c,ev)=>isS(ev)&&!ev.long&&ev.parsed.terms.length>=2&&ev.parsed.terms.length<=4&&/動物園/.test(ev.q)&&TIMEW.test(ev.q),
   wrong:ev=>{if(!isS(ev))return null;if(ev.long)return '還是一整句話喔。只留下最重要的詞，詞和詞中間空一格。';if(!/動物園/.test(ev.q))return '關鍵字裡要有「動物園」，不然會找到別的東西。';if(!TIMEW.test(ev.q))return '還要加上你想知道的事，例如「開放時間」。';if(ev.parsed.terms.length<2)return '詞和詞中間要空一格，例如「動物園 開放時間」。';return null}},
  {t:'點開<b>動物園官方網站</b>的結果',hint:['官方網站是動物園自己的網站','網址裡有 zoo.dongxin.gov.tw','小心：最上面標「贊助」的是賣票的廣告'],
   ok:(c,ev)=>ev&&ev.type==='open'&&ev.id==='zoo-official',
   wrong:ev=>ev.type==='open'&&ev.id!=='zoo-official'?(ev.id==='zoo-ad'?'這是賣票網站的<b>廣告</b>，不是動物園自己的網站。':'這不是動物園自己的網站喔，看看網址。'):null}],
 quiz:[{key:'開門時間',q:'星期六早上，動物園幾點開門？',choices:[{t:'09:00',fb:'答對了！'},{t:'10:00',ok:false,fb:'再看一次官網寫的開放時間。'},{t:'07:00',ok:false,fb:'再看一次官網寫的開放時間。'}]}],
 outro:'關鍵字瘦身成功！搜尋只要打最重要的詞，不用打一整句話。'},

{id:'l2',title:'引號抓整句',kind:'op',sim:'search',
 intro:'老師問：「春眠不覺曉」出自哪一首詩？直接搜尋會跑出床墊廣告……試試用<b>引號</b>把整句框起來！',
 steps:[
  {t:'先直接搜尋「春眠不覺曉」（不加引號），看看結果',hint:['在搜尋框打「春眠不覺曉」','按 Enter'],
   ok:(c,ev)=>isS(ev)&&/春眠不覺曉/.test(ev.q)&&!ev.parsed.quoteLike,good:'結果裡有床墊、有睡覺、有字典……詩反而排在後面！'},
  {t:'在整句的前後加上引號，搜尋 <b>"春眠不覺曉"</b>',hint:['把游標移到「春」的前面，打一個 "','再移到「曉」的後面，打一個 "','引號在 Enter 左邊的鍵：英文模式按 Shift + 那個鍵'],
   ok:(c,ev)=>isS(ev)&&ev.parsed.phrases.includes('春眠不覺曉'),
   wrong:ev=>isS(ev)&&!ev.parsed.phrases.includes('春眠不覺曉')?(ev.parsed.quoteLike?'引號要前後各一個，把「春眠不覺曉」整句包起來。':'要在句子的<b>前面和後面</b>都加上引號 " "。'):null},
  {t:'點開唐詩的網站',hint:['只剩一則結果了','點它的藍色標題'],ok:(c,ev)=>ev&&ev.type==='open'&&ev.id==='poem-chunxiao'}],
 quiz:[
  {key:'哪首詩',q:'「春眠不覺曉」出自哪一首詩？',choices:[{t:'〈春曉〉孟浩然',fb:'答對了！'},{t:'〈靜夜思〉李白',ok:false,fb:'〈靜夜思〉是「床前明月光」那首喔。'},{t:'〈登鸛雀樓〉王之渙',ok:false,fb:'〈登鸛雀樓〉是「白日依山盡」那首喔。'}]},
  {key:'何時用引號',q:'什麼時候適合用引號搜尋？',choices:[{t:'要找「一字不差」的一整句話時',fb:'對！例如詩句、歌詞、名言。'},{t:'每次搜尋都要加',ok:false,fb:'不用喔，加了引號找到的結果會變很少。'},{t:'想找圖片的時候',ok:false,fb:'找圖片要切到「圖片」分頁。引號是用來找整句話的。'}]}],
 outro:'引號就像框框：框起來的字，要一字不差地出現。'},

{id:'l3',title:'減號排除',kind:'op',sim:'search',
 intro:'你想查動物「美洲豹」，可是結果都是<b>汽車</b>！用<b>減號</b>把汽車排除掉。',
 steps:[
  {t:'先搜尋「美洲豹」',hint:['在搜尋框打「美洲豹」，按 Enter'],ok:(c,ev)=>isS(ev)&&/美洲豹/.test(ev.q)&&!ev.parsed.ex.length,good:'前面幾則都是汽車……'},
  {t:'在後面加上「 -汽車」再搜尋（減號和汽車中間<b>不要</b>空格）',hint:['在「美洲豹」後面先按一下空白鍵','打減號「-」（在數字 0 的右邊）','緊接著打「汽車」，變成「美洲豹 -汽車」，按 Enter'],
   ok:(c,ev)=>isS(ev)&&/美洲豹/.test(ev.q)&&ev.parsed.ex.includes('汽車'),
   wrong:ev=>{if(!isS(ev))return null;if(ev.parsed.minusSpace)return '減號和「汽車」中間不要空格，要寫成「-汽車」。';if(!ev.parsed.ex.length)return '要加上「-汽車」，把汽車的結果排除。';return null}},
  {t:'點開一則介紹<b>動物</b>美洲豹的結果',hint:['現在結果裡沒有汽車了','點任一則的藍色標題'],ok:(c,ev)=>ev&&ev.type==='open'&&ev.entry&&ev.entry.animal,
   wrong:ev=>ev.type==='open'&&ev.entry&&!ev.entry.animal?'這是汽車的網站喔。':null}],
 quiz:[{key:'美洲豹斑點',q:'網站上說，美洲豹身上的斑點是什麼形狀？',choices:[{t:'梅花形，中間還有小黑點',fb:'答對了！'},{t:'一條一條的條紋',ok:false,fb:'條紋是老虎喔，再看一次網站。'},{t:'沒有斑點',ok:false,fb:'再看一次網站上的介紹。'}]}],
 outro:'減號可以把不要的東西踢出去。記得：減號後面不要空格！'},

{id:'l4',title:'圖片搜尋',kind:'op',sim:'search',
 intro:'自然課要做石虎小報告，需要一張<b>真的石虎</b>照片。小心，圖片裡有長得很像的！',
 steps:[
  {t:'搜尋「石虎」',hint:['在搜尋框打「石虎」，按 Enter'],ok:(c,ev)=>isS(ev)&&/石虎/.test(ev.q)},
  {t:'切換到「圖片」分頁',hint:['搜尋框下面有「全部、圖片、新聞」','點「圖片」'],ok:(c,ev)=>ev&&((ev.type==='tab'&&ev.tab==='image')||(isS(ev)&&ev.tab==='image'))&&/石虎/.test(c.sim.state.q)},
  {t:'點開一張<b>真的石虎</b>照片（石虎耳朵後面有白斑，身上是圓點）',hint:['仔細看圖片下面的說明文字','玩偶、家貓都不是真的石虎'],
   ok:(c,ev)=>ev&&ev.type==='imgopen'&&ev.entry.ok,wrong:ev=>ev.type==='imgopen'&&ev.entry.trap?ev.entry.trap:null},
  {t:'按「造訪網站」，看看照片是哪個網站的',hint:['右邊的預覽框下面有「造訪網站」按鈕'],ok:(c,ev)=>ev&&ev.type==='imgsite'&&ev.entry.ok,
   wrong:ev=>ev.type==='imgsite'&&!ev.entry.ok?'這張不是真的石虎照片喔，先選一張真的石虎。':null}],
 quiz:[{key:'看圖片來源',q:'為什麼用圖片前，要看它來自哪個網站？',choices:[
   {t:'確認照片可信、知道是誰拍的，用的時候也要寫出來源',fb:'對！報告裡的圖片要註明出處。'},
   {t:'因為網站比較好看',ok:false,fb:'不是喔，重點是確認照片可不可信、是誰的作品。'},
   {t:'不用看，網路上的圖片都可以隨便用',ok:false,fb:'網路上的圖片大多是別人的作品，要確認來源、註明出處。'}]}],
 outro:'圖片搜尋完成！記得：看清楚是不是真的、再看來源網站。'},

{id:'l5',title:'找最新的消息',kind:'op',sim:'search',
 intro:'聽說東新動物園的<b>石虎寶寶</b>最近有新消息！找出<b>最新</b>的那一則。',
 steps:[
  {t:'搜尋「石虎寶寶」',hint:['在搜尋框打「石虎寶寶」，按 Enter'],ok:(c,ev)=>isS(ev)&&/石虎/.test(ev.q)&&/寶寶/.test(ev.q)},
  {t:'切換到「新聞」分頁',hint:['搜尋框下面有「全部、圖片、新聞」','點「新聞」'],ok:(c,ev)=>ev&&(ev.type==='tab'||isS(ev))&&ev.tab==='news'},
  {t:'按「工具」，把時間改成「過去一週」',hint:['「新聞」右邊有「工具」，點它','出現「時間」選單，選「過去一週」'],
   ok:(c,ev)=>ev&&ev.type==='time'&&ev.time==='week',wrong:ev=>ev.type==='time'&&ev.time!=='week'?'要選「過去一週」，才會只留下最近的新聞。':null},
  {t:'點開留下來的那則最新新聞',hint:['只剩一則了，點它的藍色標題'],ok:(c,ev)=>ev&&ev.type==='open'&&ev.id==='cat-news1',
   wrong:ev=>ev.type==='open'&&ev.id!=='cat-news1'?'這則是比較舊的消息，看看它的日期。':null}],
 quiz:[{key:'石虎寶寶消息',q:'最新消息說，石虎寶寶什麼時候開始和遊客見面？',choices:[{t:'本週六起',fb:'答對了！'},{t:'已經野放回山上了',ok:false,fb:'那是「去年」出生的寶寶，是比較舊的新聞喔。'},{t:'還沒出生',ok:false,fb:'再看一次最新那則新聞。'}]}],
 outro:'要找最新消息：切到「新聞」，再用「工具」限定時間。'},

{id:'l6',title:'深度任務：校外教學查開放時間',kind:'deep',sim:'search',
 intro:'老師說：「我們班想<b>下星期一</b>去東新動物園校外教學，請幫忙查查那天能不能去。」',
 steps:[
  {t:'用 2～3 個關鍵字，搜尋動物園的開放時間',hint:['例如「動物園 開放時間」或「東新動物園 星期一」'],
   ok:(c,ev)=>isS(ev)&&!ev.long&&/動物園/.test(ev.q),wrong:ev=>isS(ev)&&ev.long?'句子太長了，只留下關鍵字。':isS(ev)&&!/動物園/.test(ev.q)?'關鍵字裡要有「動物園」。':null},
  {t:'先打開<b>「快樂媽咪的部落格」</b>那則看看',hint:['找網站名稱是「快樂媽咪的部落格」的結果'],ok:(c,ev)=>ev&&ev.type==='open'&&ev.id==='zoo-blog',good:'部落格說：星期一也有開！真的嗎？'},
  {t:'再打開動物園的<b>官方網站</b>比對看看',hint:['先按「上一頁」回到搜尋結果','網址有 zoo.dongxin.gov.tw 的就是官方網站'],ok:(c,ev)=>ev&&ev.type==='open'&&ev.id==='zoo-official',good:'咦？官方網站說的不一樣！'}],
 quiz:[
  {key:'相信哪個',q:'部落格說「星期一也有開」，官方網站說「<b>每週一休園</b>」。說法不一樣，你比較相信哪一個？',choices:[
   {t:'動物園的官方網站',fb:'很好的判斷！'},
   {t:'快樂媽咪的部落格',ok:false,fb:'部落格是 3 年前寫的，規定可能改了，而且不是動物園自己寫的。'},
   {t:'小Q知識問答的網友',ok:false,fb:'那位網友自己也說「不太確定」喔。'}]},
  {key:'理由',q:'你相信官方網站，<b>最重要</b>的理由是？',choices:[
   {t:'是動物園自己發布的，而且更新日期最近',fb:'對！「是誰寫的」和「什麼時候寫的」是判斷的兩大重點。'},
   {t:'部落格的照片和按讚數比較多',ok:false,fb:'按讚多、照片多，不代表資料正確或是最新的。'},
   {t:'它排在搜尋結果比較前面',ok:false,fb:'排前面不代表比較正確喔，要看來源和日期。'}]},
  {key:'回報老師',q:'所以，你要怎麼回報老師？',choices:[
   {t:'「動物園星期一休園，建議改別天。資料來源：動物園官方網站」',fb:'完美！有結論，也有資料來源。'},
   {t:'「星期一可以去，部落格說人很少」',ok:false,fb:'部落格是 3 年前的資料，官方網站說星期一休園喔。'},
   {t:'「不知道，網路上說法不一樣」',ok:false,fb:'說法不一樣時，找最可信的來源來判斷，不要直接放棄。'}]},
  {key:'檢查習慣',q:'下次遇到網路上的說法<b>互相矛盾</b>，你會先檢查什麼？（選一個你最想記住的）',choices:[
   {t:'是誰寫的（來源）',fb:'記住了！'},{t:'什麼時候寫的（日期）',fb:'記住了！'},{t:'再找一個可信的網站比對',fb:'記住了！'}]}],
 outro:'你是搜尋高手了！遇到矛盾的資料，看「誰寫的」「什麼時候寫的」，再比對。'}
]});
})();
