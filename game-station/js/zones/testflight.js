/* zones/testflight.js — 擁有者：zone-testflight（第 8 艙）
 * 試飛場：看試飛報告 → 交給同學玩 → 收回饋卡 → 根據回饋修改 → 存成定版；加分：用分享碼玩同學的遊戲。
 * 回饋卡與定版只是「紀錄」，存檔時不更新遊戲的 updatedAt，這樣「之後有沒有改過遊戲」才判斷得準。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;
  var Z = 'testflight';

  // 可以回去修改的艙（只列出已開放的）
  var FIX_ZONES = [
    { id: 'planet', what: '地形、寶物、終點' },
    { id: 'motion', what: '主角怎麼動' },
    { id: 'rules', what: '分數、生命、過關' },
    { id: 'creatures', what: '敵人和朋友' },
    { id: 'fx', what: '聲音、特效、標題' }
  ];

  function fmtTime(ts) {
    return new Date(ts).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  // core 的錯誤訊息大多已是中文；萬一是瀏覽器的英文訊息，換成孩子看得懂的話。
  function friendlyError(e) {
    var m = (e && e.message) || '';
    if (!/[一-鿿]/.test(m)) return '這段分享碼讀不出來。請確認有從 SGSG1: 開始，整段複製到最後一個字。';
    // core 的訊息是給整份存檔用的，這裡換成「分享碼」的說法
    return m.replace(/製造站的存檔/g, '製造站的分享碼').replace(/存檔文字/g, '分享碼');
  }

  // 把分享碼存成自己倉庫裡的一款遊戲（不改變目前正在做的遊戲）。gallery 也用同樣的規則。
  function importShared(text) {
    var t = String(text || '').replace(/\s+/g, '');
    if (t.indexOf(App.backup.PREFIX) === 0) {
      return Promise.reject(new Error('這是整份存檔，不是遊戲的分享碼。請到星系展覽廳產生 SGSG1: 開頭的分享碼。'));
    }
    return App.backup.gameFromText(text).then(function (pack) {
      Object.keys(pack.models).forEach(function (k) { App.models.put(pack.models[k]); });
      var g = pack.game;
      var me = App.state.profile.nick;
      if (g.author && g.author !== me && (g.title || '').indexOf('（來自') < 0) {
        g.title = ((g.title || '同學的遊戲') + '（來自 ' + g.author + '）').slice(0, 30);
      }
      g.launchedAt = 0;   // 別人的星球在自己的星系裡先停在發射台
      // 同一段分享碼再貼一次：更新原本那一份，不要多出一份
      var same = App.games.list().filter(function (o) {
        return o.author && o.author === g.author && o.createdAt === g.createdAt && o.author !== me;
      })[0];
      if (same) { g.id = same.id; g.feedback = same.feedback || g.feedback; g.launchedAt = same.launchedAt || 0; }
      var cur = App.state.currentGame;
      App.kit.saveGame(g, { now: true });
      if (cur) App.state.currentGame = cur;
      return g;
    });
  }

  App.registerZone(Z, {
    open: function (root, ctx) {
      var shell = ui.zoneShell(root, { zone: Z, onExit: ctx.exit });
      var game = App.kit.currentGame();
      if (!game) {
        App.kit.needGame(shell.main);
        shell.side.appendChild(ui.panel({ title: '試飛場', icon: 'target', body: el('p', { class: 'ctl__hint', text: '有了遊戲之後，就可以請同學來試飛。' }) }));
        return function () { shell.dispose(); };
      }

      var mode = 'edit';           // edit：自己試玩；friend：同學在玩；swap：玩同學的遊戲
      var shown = game;            // 目前試玩畫面裡的遊戲
      var lastRun = null;          // 上一次試玩的數據
      var view = null;
      var banner = el('div', { class: 'tf-banner', hidden: true });

      function snapshot() {
        if (!view) return;
        var s = view.rt.stats, st = view.rt.state;
        if (!s || !(s.playTime > 0.5)) return;
        lastRun = {
          time: s.playTime, jumps: s.jumps, falls: s.falls, hurts: s.hurts, gems: s.gems,
          gemsTotal: st.gemsTotal, goal: s.reachedGoal, status: st.status, hasGoal: !!Engine.game.goal(shown)
        };
      }
      function onEvent(evt) {
        if (evt === 'win' || evt === 'lose') {
          if (mode !== 'swap') snapshot();
          if (mode === 'friend') setTimeout(function () { endFriend(true); }, 900);
          else if (mode === 'edit') renderRun();
        }
      }
      function mountView(g) {
        if (view) { view.dispose(); view.stage.dispose(); view.el.remove(); }
        shown = g;
        view = App.kit.gameView(shell.main, g, { title: true, onEvent: onEvent });
        shell.main.appendChild(banner);
      }
      mountView(game);

      /* ───────── 試飛報告 ───────── */
      var reportBox = el('div', { class: 'tf-report' });
      var runBox = el('div', { class: 'tf-run' });
      function renderReport() {
        reportBox.textContent = '';
        var a = Engine.analyze(game);
        reportBox.appendChild(ui.analysis(a.items));
      }
      function stat(icon, label, value, note) {
        return el('div', { class: ['tf-stat', note && 'has-note'] },
          el('span', { class: 'tf-stat__icon' }, ui.icon(icon, 18)),
          el('span', { class: 'tf-stat__label', text: label }),
          el('strong', { class: 'tf-stat__value', text: value }),
          note ? el('p', { class: 'tf-stat__note', text: note }) : null);
      }
      function renderRun() {
        runBox.textContent = '';
        if (!lastRun && view) snapshot();
        var r = lastRun;
        if (!r) {
          runBox.appendChild(el('p', { class: 'ctl__hint', text: '先在左邊玩一次，這裡會出現你這一局的數據。' }));
          return;
        }
        runBox.appendChild(el('h4', { class: 'tf-h', text: '上一次試玩' }));
        var grid = el('div', { class: 'tf-stats' });
        grid.appendChild(stat('clock', '玩了', Math.round(r.time) + ' 秒',
          r.time < 15 && r.status === 'won' ? '很快就過關了。要不要讓它再難一點點？' : null));
        grid.appendChild(stat('chevron-up', '跳了', r.jumps + ' 次', null));
        grid.appendChild(stat('chevron-down', '掉下去', r.falls + ' 次',
          r.falls >= 3 ? '掉下去 ' + r.falls + ' 次：是不是有一段跳太遠？' : r.falls === 0 ? '一次都沒掉下去。' : null));
        grid.appendChild(stat('heart', '受傷', r.hurts + ' 次',
          r.hurts >= 3 ? '受傷 ' + r.hurts + ' 次：危險的東西是不是太多，或太難躲？' : null));
        grid.appendChild(stat('gem', '寶物', r.gems + (r.gemsTotal ? ' / ' + r.gemsTotal : '') + ' 個',
          r.gemsTotal && r.gems < r.gemsTotal ? '還有寶物沒拿到。是放太遠，還是太難找？' : null));
        if (r.hasGoal) grid.appendChild(stat('flag', '終點', r.goal ? '到了' : '還沒到',
          r.goal ? null : '這一次沒走到終點。路是不是太長或太難？'));
        runBox.appendChild(grid);
      }
      var reportPanel = ui.panel({ title: '試飛報告', icon: 'chart', body: [
        el('p', { class: 'ctl__hint', text: '先自己玩一次，再看報告：嗶波會幫你檢查關卡，也會整理你這一局的數據。' }),
        ui.button({ label: '看試飛報告', icon: 'chart', kind: 'primary', size: 'sm', onClick: function () {
          renderReport(); renderRun();
          App.track('testflight.report');
          App.markStep(Z, 'check');
        } }),
        reportBox, runBox
      ] });
      shell.side.appendChild(reportPanel);
      if (App.stepDone(Z, 'check')) { renderReport(); renderRun(); }

      /* ───────── 交給同學玩 ───────── */
      function startFriend() {
        if (mode === 'swap') backToMine();
        mode = 'friend';
        shell.el.classList.add('tf-friend');
        banner.hidden = false;
        banner.textContent = '';
        banner.appendChild(el('div', { class: 'tf-banner__text' },
          ui.icon('hand', 22),
          el('span', { text: '請同學玩，你在旁邊看，先不要說話。' })));
        banner.appendChild(ui.button({ label: '玩完了', icon: 'check', kind: 'primary', onClick: function () { endFriend(false); } }));
        view.reload(game);
        setTimeout(function () { view.rt.focus(); }, 50);
      }
      function endFriend(fromGame) {
        if (mode !== 'friend') return;
        if (!fromGame) snapshot();
        mode = 'edit';
        shell.el.classList.remove('tf-friend');
        banner.hidden = true;
        App.markStep(Z, 'friend');
        renderRun();
        feedbackForm(game, function () { App.markStep(Z, 'feedback'); });
      }
      shell.side.appendChild(ui.panel({ title: '交給同學玩', icon: 'gamepad', body: [
        el('p', { class: 'ctl__hint', text: '畫面會變大，編輯的東西先收起來。同學玩完，請他填一張回饋卡。' }),
        ui.button({ label: '交給同學玩', icon: 'play', kind: 'primary', onClick: startFriend })
      ] }));

      /* ───────── 回饋卡 ───────── */
      function feedbackForm(target, after) {
        var from = ui.field({ label: '同學的暱稱（可以不寫）', maxLength: 16, placeholder: '寫暱稱就好，不要寫真名' });
        var like = ui.field({ label: '我喜歡……', multiline: true, rows: 3, maxLength: 200, placeholder: '例如：我喜歡撿到星星時的聲音' });
        var wish = ui.field({ label: '如果……會更好', multiline: true, rows: 3, maxLength: 200, placeholder: '例如：如果第二段不要跳那麼遠會更好' });
        var msg = el('p', { class: 'ctl__hint tf-msg', attrs: { 'aria-live': 'polite' } });
        ui.modal({
          title: '回饋卡：' + (target.title || '這款遊戲'), icon: 'thumb', wide: false,
          body: [el('p', { class: 'tf-note', text: '請玩的人寫。說說喜歡的地方，也說說可以更好的地方。' }), from.el, like.el, wish.el, msg],
          actions: [
            { label: '先不要', kind: 'soft' },
            { label: '送出回饋卡', icon: 'check', kind: 'primary', onClick: function (close) {
              var l = like.get().trim(), w = wish.get().trim();
              if (!l && !w) { msg.textContent = '寫一句「我喜歡」或「會更好」再送出。'; like.focus(); return; }
              target.feedback = target.feedback || [];
              target.feedback.push({ ts: Date.now(), from: from.get().trim(), like: l, wish: w });
              if (target.feedback.length > 50) target.feedback.shift();
              App.save();   // 只是紀錄，不算修改遊戲
              App.track('testflight.feedback');
              close();
              ui.toast('收到一張回饋卡', { kind: 'good', icon: 'thumb' });
              if (after) after();
              renderFeedback();
            } }
          ]
        });
      }
      var fbList = el('div', { class: 'tf-fb-list' });
      function renderFeedback() {
        fbList.textContent = '';
        var list = (game.feedback || []).slice().reverse();
        if (!list.length) { fbList.appendChild(el('p', { class: 'ctl__hint', text: '還沒有回饋卡。請同學玩完後填一張。' })); return; }
        list.forEach(function (f) {
          fbList.appendChild(el('div', { class: 'tf-fb' },
            el('div', { class: 'tf-fb__head' }, el('strong', { text: f.from || '一位同學' }), el('span', { class: 'ctl__hint', text: fmtTime(f.ts) })),
            f.like ? el('p', { class: 'tf-fb__like' }, el('span', { class: 'tf-fb__tag', text: '我喜歡' }), el('span', { text: f.like })) : null,
            f.wish ? el('p', { class: 'tf-fb__wish' }, el('span', { class: 'tf-fb__tag', text: '會更好' }), el('span', { text: f.wish })) : null));
        });
      }
      renderFeedback();
      shell.side.appendChild(ui.panel({ title: '回饋卡', icon: 'thumb', collapsible: true, body: [
        ui.button({ label: '填一張回饋卡', icon: 'edit', size: 'sm', onClick: function () {
          feedbackForm(game, function () { App.markStep(Z, 'feedback'); });
        } }),
        fbList
      ] }));

      /* ───────── 根據回饋改一個地方 ───────── */
      function lastFeedbackTs() {
        var f = game.feedback || [];
        return f.length ? f[f.length - 1].ts : 0;
      }
      function checkFix() {
        var ts = lastFeedbackTs();
        if (ts && game.updatedAt > ts + 1000) App.markStep(Z, 'fix');
      }
      var fixBtns = el('div', { class: 'tf-fix' });
      FIX_ZONES.forEach(function (fz) {
        var z = DATA.zone(fz.id);
        if (!z || !App.zoneOpen(fz.id)) return;
        var b = el('button', { type: 'button', class: 'tf-fix__btn', style: { '--c': z.color }, attrs: { 'aria-label': '去' + z.name + '改' + fz.what } },
          el('span', { class: 'tf-fix__icon' }, ui.icon(z.icon, 20)),
          el('span', { class: 'tf-fix__text' }, el('strong', { text: z.name }), el('span', { text: fz.what })));
        b.addEventListener('click', function () { ui.sfx('tap'); App.go('zone:' + fz.id); });
        fixBtns.appendChild(b);
      });
      shell.side.appendChild(ui.panel({ title: '根據回饋改一個地方', icon: 'wand', collapsible: true, body: [
        el('p', { class: 'ctl__hint', text: '選一個你也同意的建議，去那一艙動手改。改完再回來試飛。' }),
        fixBtns.children.length ? fixBtns : el('p', { class: 'ctl__hint', text: '其他的艙還沒開放。' })
      ] }));
      checkFix();
      var offState = App.on('state', checkFix);

      /* ───────── 存成定版 ───────── */
      var verList = el('ol', { class: 'tf-versions' });
      function renderVersions() {
        verList.textContent = '';
        var v = game.versions || [];
        if (!v.length) { verList.appendChild(el('li', { class: 'ctl__hint', text: '還沒有定版。' })); return; }
        v.slice().reverse().forEach(function (x, i) {
          verList.appendChild(el('li', { class: 'tf-ver' },
            el('span', { class: 'tf-ver__n', text: '第 ' + (v.length - i) + ' 版' }),
            el('span', { class: 'tf-ver__note', text: x.note }),
            el('span', { class: 'ctl__hint', text: fmtTime(x.ts) })));
        });
      }
      renderVersions();
      shell.side.appendChild(ui.panel({ title: '存成定版', icon: 'save', collapsible: true, body: [
        el('p', { class: 'ctl__hint', text: '改好了，就存成一個版本，記下這一版改了什麼。' }),
        ui.button({ label: '存成定版', icon: 'save', kind: 'primary', size: 'sm', onClick: function () {
          ui.prompt({ title: '存成定版', label: '這一版你改了什麼？', maxLength: 100, multiline: true, placeholder: '例如：把第二段平台改近了，比較好跳' }).then(function (note) {
            if (!note) return;
            game.versions = game.versions || [];
            game.versions.push({ ts: Date.now(), note: note });
            if (game.versions.length > 20) game.versions.shift();
            App.save();   // 紀錄，不算修改遊戲
            App.track('testflight.version');
            App.markStep(Z, 'version');
            renderVersions();
          });
        } }),
        verList
      ] }));

      /* ───────── 玩同學的遊戲 ───────── */
      function backToMine() {
        mode = 'edit';
        banner.hidden = true;
        shell.el.classList.remove('tf-swap');
        mountView(game);
      }
      function playSwap(g) {
        if (mode === 'friend') endFriend(false);
        mode = 'swap';
        mountView(g);
        shell.el.classList.add('tf-swap');
        banner.hidden = false;
        banner.textContent = '';
        banner.appendChild(el('div', { class: 'tf-banner__text' }, ui.icon('gamepad', 22),
          el('span', { text: '正在玩：' + (g.title || '同學的遊戲') })));
        banner.appendChild(el('div', { class: 'tf-banner__btns' },
          ui.button({ label: '給回饋', icon: 'thumb', kind: 'primary', size: 'sm', onClick: function () {
            feedbackForm(g, function () { App.markStep(Z, 'swap'); });
          } }),
          ui.button({ label: '回到我的遊戲', icon: 'back', size: 'sm', onClick: backToMine })));
      }
      function pasteCode() {
        var box = ui.field({ label: '把同學的分享碼貼在這裡', multiline: true, rows: 5, maxLength: 2000000, placeholder: 'SGSG1:…' });
        var msg = el('p', { class: 'ctl__hint tf-msg', attrs: { 'aria-live': 'polite' } });
        ui.modal({ title: '玩同學的遊戲', icon: 'paste', wide: true, body: [
          el('p', { class: 'tf-note', text: '分享碼要整段複製，從 SGSG1: 開始到最後一個字。載入後會放進你的作品倉庫，不會蓋掉你的遊戲。' }),
          box.el, msg
        ], actions: [
          { label: '取消', kind: 'soft' },
          { label: '載入來玩', icon: 'play', kind: 'primary', onClick: function (close) {
            var text = box.get().trim();
            if (!text) { msg.textContent = '先把分享碼貼進來。'; box.focus(); return; }
            msg.textContent = '讀取中……';
            importShared(text).then(function (g) {
              close();
              ui.toast('載入好了：' + (g.title || '同學的遊戲'), { kind: 'good' });
              playSwap(g);
            }, function (e) { msg.textContent = friendlyError(e); });
          } }
        ] });
      }
      shell.side.appendChild(ui.panel({ title: '玩同學的遊戲', icon: 'share', collapsible: true, open: false, body: [
        el('p', { class: 'ctl__hint', text: '貼上同學的分享碼，玩完給他一張回饋卡。' }),
        ui.button({ label: '貼上分享碼', icon: 'paste', size: 'sm', onClick: pasteCode })
      ] }));

      return function () {
        offState();
        if (view) view.dispose();
        shell.dispose();
      };
    }
  });

  // 星系展覽廳的「登陸別人的星球」用同一套匯入規則。
  App.testflight = { importShared: importShared, friendlyError: friendlyError };
})();
