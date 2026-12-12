/* command.js — 擁有者：shell
 * 任務中心：任務（依場次的艙區卡）、作品倉庫、太空護照（徽章）、設定與備份。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;

  function thumbFor(id, img) {
    App.blobs.get('thumb:' + id).then(function (url) { if (url) img.src = url; });
  }

  /* ───────── 任務 ───────── */
  function missions() {
    var wrap = el('div', { class: 'cc-missions' });
    var sessions = App.state.course.sessions;
    var nextZone = null;
    sessions.forEach(function (s, i) {
      var open = App.hasMission(i + 1);
      var cards = el('div', { class: 'cc-cards' });
      s.zones.forEach(function (zid) {
        var z = DATA.zone(zid);
        if (!z) return;
        var pr = App.zoneProgress(zid);
        var zOpen = App.zoneOpen(zid);
        if (zOpen && !pr.complete && !nextZone) nextZone = z;
        var b = pr.complete ? ui.badge('完成', 'good') : !zOpen ? ui.badge('尚未開放', 'lock')
          : !App.hasZone(zid) ? ui.badge('施工中', 'think') : null;
        var bar = ui.progress({ value: pr.done, max: pr.total, label: z.name + '進度' });
        cards.appendChild(ui.card({
          title: z.name, text: z.tagline, icon: z.icon, color: z.color, locked: !zOpen, badge: b,
          meta: zOpen ? bar.el : el('span', { class: 'ctl__hint', text: DATA.copy.locked }),
          onClick: function () { if (zOpen) App.go('zone:' + zid); else ui.toast(DATA.copy.locked, { kind: 'think', icon: 'lock' }); }
        }));
      });
      wrap.appendChild(el('section', { class: ['cc-session', !open && 'is-locked'] },
        el('h3', { class: 'cc-session__title' },
          el('span', { class: 'cc-session__n', text: String(i + 1) }),
          el('span', { text: s.title.replace(/^第\s*\d+\s*堂：?/, '') || s.title }),
          s.date ? el('span', { class: 'cc-session__date' }, ui.icon('calendar', 16), el('span', { text: s.date })) : null,
          !open ? ui.badge('之後開放', 'lock') : null),
        cards));
    });
    var hero = nextZone
      ? el('div', { class: 'cc-next', style: { '--zone': nextZone.color } },
        el('span', { class: 'cc-next__icon' }, ui.icon(nextZone.icon, 32)),
        el('div', { class: 'cc-next__text' },
          el('span', { class: 'ctl__hint', text: '下一站' }),
          el('strong', { text: nextZone.name }),
          el('span', { text: nextZone.tagline })),
        ui.button({ label: '前往', icon: 'rocket', kind: 'primary', size: 'lg', onClick: function () { App.go('zone:' + nextZone.id); } }))
      : el('div', { class: 'cc-next cc-next--done' },
        el('span', { class: 'cc-next__icon' }, ui.icon('star', 32)),
        el('div', { class: 'cc-next__text' },
          el('strong', { text: '目前開放的艙都完成了' }),
          el('span', { text: '可以回去把遊戲改得更好玩，或等下一堂課開放新的艙。' })));
    return el('div', null, hero, wrap);
  }

  /* ───────── 作品倉庫 ───────── */
  function works() {
    var games = App.games.list();
    var models = App.models.list();
    var wrap = el('div', { class: 'cc-works' });
    if (!games.length && !models.length) {
      wrap.appendChild(ui.empty({ icon: 'box', title: '倉庫還是空的', text: '在各艙做出的遊戲和模型，都會自動收進這裡。' }));
      return wrap;
    }
    function section(title, items, render) {
      if (!items.length) return;
      var grid = el('div', { class: 'cc-cards cc-cards--works' });
      items.forEach(function (it) { grid.appendChild(render(it)); });
      wrap.appendChild(el('h3', { class: 'cc-h', text: title }));
      wrap.appendChild(grid);
    }
    section('我的遊戲', games, function (g) {
      var img = el('img', { alt: '' });
      thumbFor(g.id, img);
      var cur = App.state.currentGame === g.id;
      return ui.card({
        title: g.title || '還沒取名的遊戲', thumb: img, color: '#4db5ff',
        badge: cur ? ui.badge('正在做', 'new') : null,
        text: '最後修改：' + new Date(g.updatedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
        meta: [
          cur ? null : ui.button({ label: '改做這個', size: 'sm', onClick: function () { App.games.setCurrent(g.id); ui.toast('接下來各艙都會用「' + (g.title || '這款遊戲') + '」', { kind: 'good' }); refresh(); } }),
          ui.button({ label: '分享碼', icon: 'share', size: 'sm', onClick: function () { shareGame(g); } }),
          ui.iconButton({ icon: 'trash', label: '刪除', size: 'sm', kind: 'soft', onClick: function () {
            ui.confirm({ title: '刪除這款遊戲？', text: '刪除後就找不回來了（除非你有備份）。', yes: '刪除', danger: true }).then(function (ok) {
              if (ok) { App.games.remove(g.id); refresh(); }
            });
          } })
        ]
      });
    });
    section('我的方塊模型', models, function (m) {
      var img = el('img', { alt: '' });
      thumbFor(m.id, img);
      return ui.card({
        title: m.name || '模型', thumb: img, color: '#ffc93c',
        text: { hero: '主角', creature: '生物', prop: '道具' }[m.kind] || '',
        meta: ui.iconButton({ icon: 'trash', label: '刪除', size: 'sm', kind: 'soft', onClick: function () {
          ui.confirm({ title: '刪除這個模型？', text: '用到它的遊戲會改回預設的太空人。', yes: '刪除', danger: true }).then(function (ok) {
            if (ok) { App.models.remove(m.id); refresh(); }
          });
        } })
      });
    });
    return wrap;
  }

  function shareGame(g) {
    var box = ui.field({ label: '分享碼（整段複製給別人）', multiline: true, rows: 5, maxLength: 2000000 });
    box.input.readOnly = true;
    App.backup.gameToText(g).then(function (t) { box.set(t); box.input.select(); });
    ui.modal({
      title: '分享「' + (g.title || '我的遊戲') + '」', icon: 'share', wide: true, body: box.el,
      actions: [
        { label: '關閉', kind: 'soft' },
        { label: '複製', icon: 'copy', kind: 'primary', onClick: function () { copyText(box.get()); } }
      ]
    });
  }

  function copyText(text) {
    var done = function () { ui.toast('複製好了', { kind: 'good', icon: 'copy' }); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = el('textarea', { style: { position: 'fixed', opacity: '0' } });
      ta.value = text; document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (ok) done(); else ui.toast('沒辦法自動複製，請在文字框裡按 Ctrl+A 再按 Ctrl+C。', { kind: 'think', ms: 5000 });
    }
  }
  App.copyText = copyText;

  /* ───────── 太空護照 ───────── */
  function passport() {
    var got = 0;
    var grid = el('div', { class: 'cc-badges' });
    DATA.badges.forEach(function (b) {
      var ok = false;
      try { ok = !!b.test(App); } catch (e) { ok = false; }
      if (ok) got += 1;
      grid.appendChild(el('div', { class: ['cc-badge', ok && 'is-on'] },
        el('span', { class: 'cc-badge__icon' }, ui.icon(ok ? b.icon : 'lock', 30)),
        el('strong', { text: b.name }),
        el('span', { class: 'ctl__hint', text: ok ? b.text : '還沒蓋章' })));
    });
    return el('div', null,
      el('div', { class: 'cc-pass sheet' },
        el('div', { class: 'cc-pass__avatar', style: { '--suit': App.state.profile.suit } }, ui.icon('astronaut', 54)),
        el('div', null,
          el('span', { class: 'ctl__hint', text: '遊戲工程師' }),
          el('h2', { text: App.state.profile.nick }),
          el('p', { text: '已蓋 ' + got + ' / ' + DATA.badges.length + ' 個章' })),
        ui.button({ label: '改暱稱或衣服', icon: 'edit', size: 'sm', onClick: function () { App.go('checkin', { edit: true }); } })),
      grid);
  }

  /* ───────── 設定與備份 ───────── */
  function settings() {
    var s = App.state.settings;
    var q = ui.segmented({
      label: '畫質', value: s.quality,
      options: [{ id: 'auto', label: '自動' }, { id: 'low', label: '省電' }, { id: 'med', label: '標準' }, { id: 'high', label: '精緻' }],
      onChange: function (v) { App.setSetting('quality', v); ui.toast('畫質會在下一個畫面生效'); }
    });
    var general = ui.panel({ title: '顯示與聲音', icon: 'gear', body: [
      q.el,
      el('p', { class: 'ctl__hint', text: '目前使用：' + { low: '省電', med: '標準', high: '精緻' }[App.quality] + '。畫面卡卡的話選「省電」。' }),
      ui.toggle({ label: '大字模式', value: s.bigText, onChange: function (v) { App.setSetting('bigText', v); } }).el,
      ui.toggle({ label: '減少動態', hint: '關掉畫面晃動和動畫', value: s.reduceMotion, onChange: function (v) { App.setSetting('reduceMotion', v); } }).el,
      ui.toggle({ label: '音效', value: s.sound, onChange: function (v) { App.setSetting('sound', v); } }).el
    ] });

    var backup = ui.panel({ title: '備份作品', icon: 'save', body: [
      el('p', { class: 'ctl__hint', text: '作品存在這台電腦的瀏覽器裡。換電腦、清除瀏覽紀錄之前，記得先備份。' }),
      el('div', { class: 'cc-row' },
        ui.button({ label: '複製存檔文字', icon: 'copy', kind: 'primary', onClick: copySave }),
        ui.button({ label: '貼上存檔文字還原', icon: 'paste', onClick: pasteSave })),
      el('div', { class: 'cc-row' },
        ui.button({ label: '下載存檔檔案', icon: 'download', size: 'sm', onClick: function () { App.backup.download(); } }),
        ui.button({ label: '讀取存檔檔案', icon: 'upload', size: 'sm', onClick: loadFile }))
    ] });

    var teacher = ui.panel({ title: '老師', icon: 'teacher', body: [
      el('p', { class: 'ctl__hint', text: '開放進度、上課紀錄、求助紀錄。需要老師的 PIN。' }),
      ui.button({ label: '老師入口', icon: 'lock', onClick: function () { App.go('admin'); } })
    ] });
    var about = el('p', { class: 'cc-about', text: '星際遊戲製造站 v' + App.version + '。字型：jf open 粉圓（SIL OFL）。3D：three.js。積木：Blockly。' });
    return el('div', { class: 'cc-settings' }, general, backup, teacher, about);
  }

  function copySave() {
    var box = ui.field({ label: '存檔文字（從 ' + App.backup.PREFIX + ' 開始，整段都要）', multiline: true, rows: 6, maxLength: 20000000 });
    box.input.readOnly = true;
    var m = ui.modal({ title: '複製存檔文字', icon: 'copy', wide: true, body: [
      el('p', { class: 'ctl__hint', text: '把這段文字貼到記事本、雲端硬碟或寄給自己。之後在「貼上存檔文字還原」貼回來，作品就會回來。' }),
      box.el
    ], actions: [
      { label: '關閉', kind: 'soft' },
      { label: '複製', icon: 'copy', kind: 'primary', onClick: function () { copyText(box.get()); } }
    ] });
    App.backup.toText().then(function (t) { box.set(t); box.input.focus(); box.input.select(); }, function () {
      m.close(); ui.toast('產生存檔文字時出了問題，請改用下載存檔檔案。', { kind: 'think' });
    });
  }

  function pasteSave() {
    var box = ui.field({ label: '把存檔文字貼在這裡', multiline: true, rows: 6, maxLength: 20000000, placeholder: App.backup.PREFIX + '…' });
    var msg = el('p', { class: 'ctl__hint', attrs: { 'aria-live': 'polite' } });
    ui.modal({ title: '還原存檔', icon: 'paste', wide: true, body: [
      el('p', { text: '還原會用存檔文字裡的作品，取代這台電腦上現在的作品。' }), box.el, msg
    ], actions: [
      { label: '取消', kind: 'soft' },
      { label: '還原', icon: 'check', kind: 'primary', onClick: function (close) {
        msg.textContent = '讀取中……';
        App.backup.fromText(box.get()).then(function () {
          close(); ui.toast('還原好了，歡迎回來 ' + App.state.profile.nick, { kind: 'good' });
          App.go('command', null, { force: true });
        }, function (e) { msg.textContent = e.message; });
      } }
    ] });
  }

  function loadFile() {
    var input = el('input', { type: 'file', attrs: { accept: '.json,application/json,.txt' } });
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) return;
      f.text().then(function (text) {
        return ui.confirm({ title: '讀取存檔？', text: '會用檔案裡的作品取代這台電腦上現在的作品。', yes: '讀取' }).then(function (ok) {
          if (!ok) return;
          text = text.trim();
          var p = text.indexOf(App.backup.PREFIX) === 0 ? App.backup.fromText(text) : Promise.resolve().then(function () { App.backup.fromJSON(text); });
          return p.then(function () { ui.toast('讀取好了', { kind: 'good' }); App.go('command', null, { force: true }); });
        });
      }).catch(function () { ui.toast('這個檔案讀不出來，確定是製造站的存檔嗎？', { kind: 'think', ms: 4000 }); });
    });
    input.click();
  }

  /* ───────── 畫面 ───────── */
  var refresh = function () {};
  App.registerScreen('command', {
    open: function (root, ctx) {
      root.classList.add('starfield');
      var tabId = ctx.params.tab || 'missions';
      var body = el('div', { class: 'cc-body' });
      var tabs = ui.tabs({
        value: tabId,
        tabs: [
          { id: 'missions', label: '任務', icon: 'list' },
          { id: 'works', label: '作品倉庫', icon: 'box' },
          { id: 'passport', label: '太空護照', icon: 'passport' },
          { id: 'settings', label: '設定', icon: 'gear' }
        ],
        onChange: function (id) { tabId = id; refresh(); }
      });
      refresh = function () {
        body.textContent = '';
        var f = { missions: missions, works: works, passport: passport, settings: settings }[tabId];
        body.appendChild(f());
        body.scrollTop = 0;
      };
      var head = el('header', { class: 'cc-top on-dark' },
        el('div', { class: 'cc-brand' }, el('span', { class: 'ck-logo' }, ui.icon('rocket', 22)), el('span', { text: '任務中心' })),
        tabs.el,
        el('div', { class: 'cc-me' },
          el('span', { class: 'cc-me__avatar', style: { '--suit': App.state.profile.suit } }, ui.icon('astronaut', 22)),
          el('span', { class: 'cc-me__nick', text: App.state.profile.nick })),
        App.hasScreen && App.hasScreen('hub')
          ? ui.button({ label: '進入太空站', icon: 'planet', kind: 'primary', onClick: function () { App.go('hub'); } }) : null);
      root.appendChild(el('div', { class: 'cc' }, head, el('div', { class: 'cc-scroll' }, body)));
      refresh();
      var offs = [App.on('unlock', refresh)];
      return function () { offs.forEach(function (f) { f(); }); refresh = function () {}; };
    }
  });
})();
