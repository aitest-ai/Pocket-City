/* main.js — 擁有者：core
 * 開機、登艦報到、施工中替身、存檔失敗提醒。最後載入。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;

  /* ───────── 登艦報到 ───────── */
  App.registerScreen('checkin', {
    open: function (root, ctx) {
      root.classList.add('starfield', 'screen--scroll');
      var editing = !!ctx.params.edit;
      var p = App.state.profile;
      var suit = p.suit || DATA.suits[0];

      var nick = ui.field({ label: '你的太空暱稱', value: p.nick, placeholder: '例如：星星魚', maxLength: 12 });
      var avatar = el('div', { class: 'ck-avatar', style: { '--suit': suit } }, ui.icon('astronaut', 72));
      var sw = ui.swatches({ label: '太空衣顏色', colors: DATA.suits, value: suit, onChange: function (c) {
        suit = c; avatar.style.setProperty('--suit', c);
      } });
      var msg = el('p', { class: 'ck-msg', attrs: { 'aria-live': 'polite' } });

      function submit() {
        var name = nick.get().trim().replace(/\s+/g, ' ');
        if (!name) { msg.textContent = '先幫自己取一個暱稱。'; nick.focus(); return; }
        p.nick = name;
        p.suit = suit;
        p.createdAt = p.createdAt || Date.now();
        App.save(true);
        stamp.disabled = true;
        card.classList.add('is-stamped');
        ui.sfx('good');
        var next = ctx.params.next;
        setTimeout(function () {
          if (editing) App.go('command');
          else App.go(next && next.name !== 'checkin' ? next : 'hub');
        }, App.reduceMotion() ? 0 : 700);
      }
      nick.input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); }
      });

      var stamp = ui.button({ label: editing ? '更新登艦證' : '蓋章登艦', icon: 'check', kind: 'primary', size: 'lg', block: true, onClick: submit });
      var card = el('div', { class: 'ck-card sheet' },
        el('div', { class: 'ck-head' },
          el('span', { class: 'ck-logo' }, ui.icon('rocket', 26)),
          el('div', null, el('h1', { class: 'ck-title', text: '星際遊戲製造站' }), el('p', { class: 'ck-sub', text: '登艦證' }))),
        el('div', { class: 'ck-grid' },
          avatar,
          el('div', { class: 'ck-form' }, nick, el('p', { class: 'ck-note' }, ui.icon('shield', 16), el('span', { text: DATA.copy.privacy })), sw)),
        msg,
        stamp,
        editing ? ui.button({ label: '取消', kind: 'ghost', block: true, onClick: function () { App.go('command'); } }) : null,
        el('div', { class: 'ck-stamp', attrs: { 'aria-hidden': 'true' } }, ui.icon('star', 30), el('span', { text: '已登艦' })));

      root.appendChild(el('div', { class: 'ck-wrap' },
        editing ? null : el('div', { class: 'ck-bot' },
          el('span', { class: 'ck-bot__face' }, ui.icon('robot', 34)),
          el('p', { class: 'ck-bot__say', text: DATA.copy.welcome })),
        card));
      setTimeout(function () { nick.focus(); }, 50);
    }
  });

  /* ───────── 還沒做好的艙：施工中替身 ───────── */
  App.zoneStub = {
    open: function (root, ctx) {
      var shell = ui.zoneShell(root, { zone: ctx.zone, onExit: ctx.exit });
      shell.main.appendChild(el('div', { class: 'stub' }, ui.empty({
        icon: 'wand', title: ctx.data.name + '施工中',
        text: DATA.copy.building,
        action: { label: '回任務中心', icon: 'list', kind: 'primary', onClick: function () { App.go('command'); } }
      })));
      shell.side.appendChild(ui.panel({ title: '這一艙會學到', icon: 'bulb', body: [
        el('p', { text: ctx.data.concept }),
        el('p', { class: 'ctl__hint', text: '完成後會做出：' + ctx.data.makes })
      ] }));
      return shell.dispose;
    }
  };

  /* ───────── 存檔失敗提醒（只提醒一次） ───────── */
  App.on('storage-error', function () {
    ui.modal({
      title: '這台電腦沒辦法自動存檔', icon: 'save',
      body: '作品現在還在，但關掉網頁就會不見。請到任務中心的「設定」，用「複製存檔文字」把作品備份起來。',
      actions: [{ label: '我知道了' }]
    });
  });

  /* ───────── 開機 ───────── */
  function start() {
    App.boot();
    var splash = document.getElementById('splash');
    if (splash) {
      splash.classList.add('is-out');
      setTimeout(function () { splash.remove(); }, 400);
    }
  }
  if (document.fonts && document.fonts.load) {
    // 等字型最多 1.2 秒，避免標題閃一下系統字；字型載不到也照常開機。
    Promise.race([document.fonts.load('1rem Huninn'), new Promise(function (r) { setTimeout(r, 1200); })])
      .then(start, start);
  } else {
    start();
  }
})();
