/* data.js — 擁有者：core
 * 艙區、步驟、場次預設、探索點、徽章與共用文案。SPEC.md §5。
 * 這是步驟 id 的唯一來源：區域程式用 App.markStep(zone, step) 時，step 必須是這裡定義過的。
 * 老師可以直接改這裡的文字；改 id 會讓舊存檔的打勾對不上，請只改 text / hint。 */
(function () {
  'use strict';

  var zones = [
    {
      n: 1, id: 'boarding', name: '登艦艙', icon: 'rocket', color: '#ff7a59',
      tagline: '遊戲是怎麼組成的？先玩再拆開看',
      concept: '遊戲的組成', makes: '第一個改造版',
      steps: [
        { id: 'play', text: '玩一次示範遊戲', hint: '用方向鍵或 WASD 移動，空白鍵跳。把星星收集完就過關。' },
        { id: 'parts', text: '認識遊戲的四個零件', hint: '點畫面上的四個零件卡：角色、關卡、規則、回饋。' },
        { id: 'tweak', text: '改一個數字，看看有什麼不同', hint: '在右邊把「跳多高」或「跑多快」拉大或拉小，再玩一次。' },
        { id: 'name', text: '幫你的遊戲取名字', hint: '按「取名字」。名字之後還能改。' },
        { id: 'compare', text: '比較改之前和改之後', hint: '想一想：變好玩了，還是變太難了？按「我發現了」寫一句。', optional: true }
      ],
      stuckTips: ['先按「重新開始」，從頭玩一次。', '找不到怎麼移動？看看畫面下方的按鍵提示。', '數字可以隨時拉回原來的樣子，不用怕改壞。']
    },
    {
      n: 2, id: 'modeler', name: '造型工坊', icon: 'cube', color: '#ffc93c',
      tagline: '用方塊捏出你的主角和道具',
      concept: '3D 空間與座標', makes: '方塊模型',
      steps: [
        { id: 'place', text: '放下第一個方塊', hint: '在格子上點一下就會放一個方塊。' },
        { id: 'color', text: '換一個顏色', hint: '在右邊的顏色盤挑一個顏色，再放方塊。' },
        { id: 'rotate', text: '轉動鏡頭從背面看', hint: '按住滑鼠右鍵拖曳，或按畫面上的旋轉按鈕。' },
        { id: 'erase', text: '用橡皮擦拿掉一個方塊', hint: '選橡皮擦，再點你想拿掉的方塊。' },
        { id: 'hero', text: '完成主角並存檔', hint: '主角至少要有 8 個方塊。做好後按「存成主角」。' },
        { id: 'prop', text: '再做一個道具或生物', hint: '按「新模型」，選「道具」或「生物」。', optional: true },
        { id: 'mirror', text: '用鏡像工具做出左右對稱', hint: '打開鏡像，放一邊另一邊會自動出現。', optional: true }
      ],
      stuckTips: ['放錯了沒關係，按復原就回去了。', '看不清楚？用滾輪拉近拉遠。', '先做一個簡單的形狀，像一個小方塊人，之後再加細節。']
    },
    {
      n: 3, id: 'planet', name: '星球建造艙', icon: 'planet', color: '#3ecfa4',
      tagline: '蓋出一顆可以冒險的星球',
      concept: '關卡設計與難度', makes: '關卡',
      steps: [
        { id: 'template', text: '選一種遊戲類型', hint: '收集、平台跳躍、躲避、迷宮，選一個你想做的。' },
        { id: 'ground', text: '蓋出地形', hint: '選地面方塊，在格子上拖曳就能一次蓋一排。' },
        { id: 'start', text: '放下起點', hint: '主角會從起點出發。' },
        { id: 'goal', text: '放下終點', hint: '終點是過關的地方，放在要走一段路才到得了的位置。' },
        { id: 'gems', text: '放三顆以上的寶物', hint: '寶物放在需要一點技巧才拿得到的地方，會更有趣。' },
        { id: 'scout', text: '用探測模式走一遍', hint: '按「探測」，親自走走看到得了終點嗎。' },
        { id: 'report', text: '看建造報告', hint: '報告會告訴你哪裡到不了、哪裡可能太難。', optional: true }
      ],
      stuckTips: ['不知道蓋什麼？先蓋一條從起點到終點的路。', '主角跳不上去？平台高度不要超過兩格。', '看看建造報告，它會告訴你哪裡到不了。']
    },
    {
      n: 4, id: 'motion', name: '動力實驗室', icon: 'bolt', color: '#4db5ff',
      tagline: '用積木讓主角動起來',
      concept: '事件與順序', makes: '會動的主角',
      steps: [
        { id: 'event', text: '拉出一個「當按下按鍵」積木', hint: '在左邊「事件」裡找到它，拖到工作區。' },
        { id: 'move', text: '讓主角往一個方向移動', hint: '把「移動」積木接在事件積木的下面。' },
        { id: 'four', text: '四個方向都能移動', hint: '複製事件積木，改成另外三個方向鍵。' },
        { id: 'jump', text: '按空白鍵跳起來', hint: '用「跳起來」積木。' },
        { id: 'test', text: '按「試玩」測試你的程式', hint: '試玩時程式會發亮，看看是哪一塊在動。' },
        { id: 'tune', text: '調整速度或跳躍力', hint: '改積木上的數字，找到最順手的感覺。', optional: true }
      ],
      stuckTips: ['積木沒有作用？確定它有接在「當…」積木的下面。', '主角動太快？把數字改小一點。', '按試玩之前，先點一下遊戲畫面，鍵盤才會控制到遊戲。']
    },
    {
      n: 5, id: 'rules', name: '規則控制室', icon: 'flag', color: '#9b7bff',
      tagline: '加入分數和生命，讓遊戲可以贏',
      concept: '條件與變數', makes: '可以贏的遊戲',
      steps: [
        { id: 'score', text: '碰到寶物時加分', hint: '用「當碰到寶物」加上「分數 加 1」。' },
        { id: 'win', text: '設定過關條件', hint: '例如：「如果 分數 ≥ 3」就「過關」。' },
        { id: 'lives', text: '加入生命', hint: '碰到危險的東西時，生命減 1。' },
        { id: 'lose', text: '設定沒有生命時重新開始', hint: '「如果 生命 = 0」就「這一局結束」。' },
        { id: 'play', text: '從頭玩到過關一次', hint: '自己的遊戲，自己破關。' },
        { id: 'timer', text: '加入計時器', hint: '用「每 1 秒」積木讓時間變化。', optional: true }
      ],
      stuckTips: ['分數沒變？檢查寶物是不是真的有放在關卡裡。', '一開始就過關了？看看過關條件的數字是不是太小。', '可以先用「說」積木把分數顯示出來，看看它有沒有在變。']
    },
    {
      n: 6, id: 'creatures', name: '生物艙', icon: 'alien', color: '#ff6fa3',
      tagline: '設計會自己行動的生物',
      concept: '迴圈與行為', makes: '有對手的遊戲',
      steps: [
        { id: 'make', text: '建立一種生物', hint: '按「新生物」，選一個模型，決定它是朋友還是對手。' },
        { id: 'place', text: '把生物放進關卡', hint: '在關卡地圖上點一下放下牠。' },
        { id: 'patrol', text: '用「重複」讓牠來回巡邏', hint: '「重複執行」裡面放「往前走」和「轉身」。' },
        { id: 'react', text: '讓牠對主角有反應', hint: '用「如果 離主角 < 3」讓牠追過來或逃開。' },
        { id: 'balance', text: '試玩並調整難度', hint: '太難就讓牠走慢一點，太簡單就多放一隻。' },
        { id: 'friend', text: '做一個會說話的友善生物', hint: '用「說」積木給主角提示。', optional: true }
      ],
      stuckTips: ['生物不動？確定牠的程式有「當遊戲開始」。', '生物走出地圖了？讓牠碰到牆時轉身。', '太難了？先只放一隻，慢慢加。']
    },
    {
      n: 7, id: 'fx', name: '聲光艙', icon: 'sparkle', color: '#ffb347',
      tagline: '加上聲音、光效和標題畫面',
      concept: '回饋與手感', makes: '完整遊戲',
      steps: [
        { id: 'sound', text: '幫一個事件配上音效', hint: '例如：撿到寶物時「叮」一聲。' },
        { id: 'particles', text: '加一個粒子效果', hint: '過關時放煙火，或跳躍時揚起星塵。' },
        { id: 'sky', text: '換一個天空', hint: '星雲、日落、極光……選一個配合你遊戲的心情。' },
        { id: 'title', text: '做標題畫面', hint: '寫上遊戲名字和一句介紹。' },
        { id: 'music', text: '選背景音樂', hint: '也可以選「安靜」。', optional: true }
      ],
      stuckTips: ['聽不到聲音？看看右上角的聲音開關，還有電腦的音量。', '效果太多會眼花，挑最重要的兩三個就好。']
    },
    {
      n: 8, id: 'testflight', name: '試飛場', icon: 'target', color: '#2ec4d6',
      tagline: '請別人來玩，聽聽他們怎麼說',
      concept: '除錯與迭代', makes: '定版',
      steps: [
        { id: 'check', text: '看試飛報告', hint: '報告會檢查到不到得了終點、寶物拿不拿得到。' },
        { id: 'friend', text: '請一位同學試玩', hint: '按「交給同學玩」，在旁邊看，先不要說話。' },
        { id: 'feedback', text: '收一張回饋卡', hint: '請同學寫「我喜歡……」和「如果……會更好」。' },
        { id: 'fix', text: '根據回饋改一個地方', hint: '選一個你也同意的建議，動手改。' },
        { id: 'version', text: '存成定版', hint: '按「存成定版」，記下你改了什麼。' },
        { id: 'swap', text: '玩一款同學的遊戲並給回饋', hint: '用分享碼載入同學的遊戲。', optional: true }
      ],
      stuckTips: ['同學說太難？想想看哪一段最常卡住。', '回饋不一定全部都要改，選你覺得對的就好。']
    },
    {
      n: 9, id: 'gallery', name: '星系展覽廳', icon: 'galaxy', color: '#7c8cff',
      tagline: '發射你的遊戲星球，當館長介紹它',
      concept: '表達與分享', makes: '遊戲星球與證書',
      steps: [
        { id: 'launch', text: '發射你的遊戲星球', hint: '選一款遊戲，按「發射」。' },
        { id: 'tour', text: '寫一段導覽詞', hint: '三句話：這是什麼遊戲、怎麼玩、你最得意的地方。' },
        { id: 'share', text: '產生分享碼', hint: '把分享碼給老師或同學，他們就能玩你的遊戲。' },
        { id: 'visit', text: '登陸一顆別人的星球', hint: '貼上同學的分享碼。', optional: true },
        { id: 'certificate', text: '領取遊戲工程師證書', hint: '在展覽廳的櫃台領取。' }
      ],
      stuckTips: ['分享碼要整段複製，從 SGSG1: 開始到最後一個字。', '導覽詞不用寫很長，三句話就夠。']
    }
  ];

  var byId = {};
  zones.forEach(function (z) { byId[z.id] = z; });

  window.DATA = {
    zones: zones,
    zone: function (id) { return byId[id] || null; },

    plans: {
      '8': [
        { id: 's1', title: '第 1 堂：登艦', zones: ['boarding'] },
        { id: 's2', title: '第 2 堂：捏出主角', zones: ['modeler'] },
        { id: 's3', title: '第 3 堂：蓋星球', zones: ['planet'] },
        { id: 's4', title: '第 4 堂：動起來', zones: ['motion'] },
        { id: 's5', title: '第 5 堂：遊戲規則', zones: ['rules'] },
        { id: 's6', title: '第 6 堂：生物', zones: ['creatures'] },
        { id: 's7', title: '第 7 堂：聲光與試飛', zones: ['fx', 'testflight'] },
        { id: 's8', title: '第 8 堂：星系展覽', zones: ['gallery'] }
      ],
      '4': [
        { id: 's1', title: '第 1 堂：登艦與造型', zones: ['boarding', 'modeler'] },
        { id: 's2', title: '第 2 堂：星球與動力', zones: ['planet', 'motion'] },
        { id: 's3', title: '第 3 堂：規則與生物', zones: ['rules', 'creatures'] },
        { id: 's4', title: '第 4 堂：聲光、試飛、展覽', zones: ['fx', 'testflight', 'gallery'] }
      ]
    },
    planNames: { '8': '8 堂課（每堂約 80 分鐘）', '4': '4 堂營隊（每堂約半天）' },

    explore: [
      { id: 'window', title: '觀景窗', icon: 'planet', text: '窗外那顆藍色星球，是你的遊戲有一天會去的地方。' },
      { id: 'lab-notes', title: '工程師筆記', icon: 'book', text: '「好玩的遊戲，常常是：目標清楚、操作簡單、越玩越難。」' },
      { id: 'bot-dock', title: '嗶波的充電座', icon: 'robot', text: '嗶波在這裡充電。它說：做遊戲最重要的是一直試玩。' },
      { id: 'star-chart', title: '星圖', icon: 'map', text: '每一顆亮起來的星星，都是一位工程師發射的遊戲。' },
      { id: 'garden', title: '太空菜園', icon: 'sun', text: '太空站上的植物要一點一點照顧，遊戲也是一點一點改好的。' },
      { id: 'airlock', title: '氣閘門', icon: 'door', text: '出艙前要檢查三次。測試遊戲也一樣：多玩幾次才會發現問題。' }
    ],

    badges: [
      { id: 'first-game', name: '第一個改造版', icon: 'rocket', text: '在登艦艙改造了示範遊戲。', test: function (A) { return A.zoneProgress('boarding').complete; } },
      { id: 'maker', name: '方塊工匠', icon: 'cube', text: '捏出了自己的主角。', test: function (A) { return A.zoneProgress('modeler').complete; } },
      { id: 'builder', name: '星球建築師', icon: 'planet', text: '蓋出了一個到得了終點的關卡。', test: function (A) { return A.zoneProgress('planet').complete; } },
      { id: 'coder', name: '動力工程師', icon: 'bolt', text: '用積木讓主角動起來。', test: function (A) { return A.zoneProgress('motion').complete; } },
      { id: 'rules', name: '規則設計師', icon: 'flag', text: '做出一款可以贏的遊戲。', test: function (A) { return A.zoneProgress('rules').complete; } },
      { id: 'creatures', name: '生物學家', icon: 'alien', text: '設計了會自己行動的生物。', test: function (A) { return A.zoneProgress('creatures').complete; } },
      { id: 'fx', name: '聲光魔法師', icon: 'sparkle', text: '幫遊戲加上聲音和光效。', test: function (A) { return A.zoneProgress('fx').complete; } },
      { id: 'tester', name: '試飛員', icon: 'target', text: '聽了別人的回饋並改進遊戲。', test: function (A) { return A.zoneProgress('testflight').complete; } },
      { id: 'curator', name: '星系館長', icon: 'galaxy', text: '發射了自己的遊戲星球。', test: function (A) { return A.zoneProgress('gallery').complete; } },
      { id: 'explorer', name: '太空站探險家', icon: 'map', text: '找到太空站上所有的探索點。', test: function (A) { return Object.keys(A.state.progress.explore).length >= DATA.explore.length; } }
    ],

    suits: ['#ff7a59', '#ffc93c', '#3ecfa4', '#4db5ff', '#9b7bff', '#ff6fa3', '#f4f1e8', '#5d648c'],

    copy: {
      welcome: '歡迎登上星際遊戲製造站。我是小幫手嗶波。這裡每一個艙都是一間工作室，我們會一起做出一款屬於你的遊戲。',
      privacy: '請用暱稱，不要用真實姓名。',
      stuck: '卡住是做東西的一部分。先試試這個方法：',
      stuckMore: '還是不行的話，舉手請老師或旁邊的同學一起看看。',
      locked: '這一艙還在準備，之後的課就會開放。',
      building: '這一艙的工作室還在施工。先去其他已經開放的艙看看吧。'
    }
  };
})();
