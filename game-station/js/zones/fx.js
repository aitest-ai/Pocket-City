/* zones/fx.js — 擁有者：zone-fx（第 7 艙）
 * 聲光艙：幫遊戲的事件配音效與特效、換天空、做標題畫面、選背景音樂。
 * 左邊是試玩畫面，右邊每改一樣就存檔並重新載入，讓孩子馬上看到、聽到差別。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;
  var Z = 'fx';

  // 事件順序照「玩的時候最常發生」排列，孩子先看到最有感的。
  var SOUND_EVENTS = [
    { id: 'gem', label: '撿到寶物', icon: 'gem' },
    { id: 'jump', label: '跳起來', icon: 'chevron-up' },
    { id: 'land', label: '落地', icon: 'chevron-down' },
    { id: 'spring', label: '踩到彈簧', icon: 'bolt' },
    { id: 'hurt', label: '受傷', icon: 'heart' },
    { id: 'win', label: '過關', icon: 'flag' },
    { id: 'lose', label: '遊戲結束', icon: 'clock' }
  ];
  var FX_EVENTS = [
    { id: 'gem', label: '撿到寶物', icon: 'gem' },
    { id: 'jump', label: '跳起來', icon: 'chevron-up' },
    { id: 'land', label: '落地', icon: 'chevron-down' },
    { id: 'spring', label: '踩到彈簧', icon: 'bolt' },
    { id: 'win', label: '過關', icon: 'flag' }
  ];
  var TITLE_COLORS = ['#ffc93c', '#ffffff', '#ff7a59', '#3ecfa4', '#4db5ff', '#9b7bff', '#ff6fa3', '#9fe3ff'];

  function soundOn() { return App.state.settings.sound !== false; }
  function soundOffHint() {
    ui.toast('聲音關著，可以在任務中心設定打開', { kind: 'think', icon: 'mute', ms: 3600 });
  }

  App.registerZone(Z, {
    open: function (root, ctx) {
      var shell = ui.zoneShell(root, { zone: Z, onExit: ctx.exit });
      var game = App.kit.currentGame();
      if (!game) {
        App.kit.needGame(shell.main);
        shell.side.appendChild(ui.panel({ title: '聲光艙', icon: 'sparkle', body: el('p', { class: 'ctl__hint', text: '有了遊戲之後，就可以在這裡幫它加上聲音、光效和標題畫面。' }) }));
        return function () { shell.dispose(); };
      }
      var look = game.look;
      look.sfx = look.sfx || {};
      look.particles = look.particles || {};
      look.title = look.title || { text: '', sub: '', color: '#ffc93c' };
      // 進艙時的樣子：步驟要「換成跟原本不同的」才算數
      var orig = JSON.parse(JSON.stringify(look));
      var musicPlaying = false;

      var view = App.kit.gameView(shell.main, game, { title: true });
      shell.setStatus('改了就會自動存檔');

      var saveSoon = App.util.debounce(function () { App.kit.saveGame(game); }, 400);
      function commit(autoplay) {
        saveSoon();
        stopMusic();
        view.reload(game, autoplay);
        updateCount();
      }

      /* ── 提醒：效果不要太多 ── */
      var countText = el('span');
      var countBox = el('div', { class: 'fx-count', attrs: { 'aria-live': 'polite' } }, ui.icon('bulb', 18), countText);
      function updateCount() {
        var n = Object.keys(look.sfx).filter(function (k) { return look.sfx[k]; }).length +
          Object.keys(look.particles).filter(function (k) { return look.particles[k]; }).length;
        var many = Object.keys(look.particles).filter(function (k) { return look.particles[k]; }).length > 3;
        countBox.classList.toggle('is-many', many);
        countText.textContent = many
          ? '特效有點多了，畫面可能會眼花。挑最重要的兩三個就好。'
          : '現在有 ' + n + ' 個聲光效果。效果太多會眼花，挑最重要的兩三個。';
      }
      shell.side.appendChild(countBox);

      /* ── 音效 ── */
      var soundOpts = [{ id: '', label: '不要聲音' }].concat(Object.keys(Engine.sfx.SOUNDS).map(function (k) {
        return { id: k, label: Engine.sfx.SOUNDS[k].name };
      }));
      var soundRows = SOUND_EVENTS.map(function (ev) {
        var sel = ui.select({ options: soundOpts, value: look.sfx[ev.id] || '', onChange: function (v) {
          if (v) look.sfx[ev.id] = v; else delete look.sfx[ev.id];
          App.track('fx.sound');
          if (v && v !== (orig.sfx[ev.id] || '')) App.markStep(Z, 'sound');
          if (v && soundOn()) Engine.sfx.play(v);
          commit();
        } });
        sel.input.setAttribute('aria-label', ev.label + '的音效');
        var listen = ui.iconButton({ icon: 'sound', label: '試聽「' + ev.label + '」的音效', size: 'sm', kind: 'soft', onClick: function () {
          var v = sel.get();
          if (!v) { ui.toast('這個事件現在沒有聲音', { icon: 'mute' }); return; }
          if (!soundOn()) { soundOffHint(); return; }
          Engine.sfx.play(v);
        } });
        return el('div', { class: 'fx-row' },
          el('span', { class: 'fx-row__ev' }, ui.icon(ev.icon, 18), el('span', { text: ev.label })),
          sel.el, listen);
      });
      shell.side.appendChild(ui.panel({ title: '音效', icon: 'sound', collapsible: true, body: [
        el('p', { class: 'ctl__hint', text: '幫每個事件選一個聲音。按喇叭可以先聽聽看。' }),
        el('div', { class: 'fx-rows' }, soundRows)
      ] }));

      /* ── 特效 ── */
      var fxOpts = [{ id: '', label: '不要特效' }].concat(Object.keys(Engine.EFFECTS).map(function (k) {
        return { id: k, label: Engine.EFFECTS[k].name };
      }));
      function showBurst(name) {
        var h = view.rt.hero && view.rt.hero();
        if (!h) return;
        view.rt.burst(name, h.x, h.y + 1, h.z);
      }
      var fxRows = FX_EVENTS.map(function (ev) {
        var sel = ui.select({ options: fxOpts, value: look.particles[ev.id] || '', onChange: function (v) {
          if (v) look.particles[ev.id] = v; else delete look.particles[ev.id];
          App.track('fx.particles');
          if (v && v !== (orig.particles[ev.id] || '')) App.markStep(Z, 'particles');
          commit();
          if (v) setTimeout(function () { showBurst(v); }, 60);
        } });
        sel.input.setAttribute('aria-label', ev.label + '的特效');
        var look1 = ui.iconButton({ icon: 'eye', label: '看看「' + ev.label + '」的特效', size: 'sm', kind: 'soft', onClick: function () {
          var v = sel.get();
          if (!v) { ui.toast('這個事件現在沒有特效'); return; }
          showBurst(v);
        } });
        return el('div', { class: 'fx-row' },
          el('span', { class: 'fx-row__ev' }, ui.icon(ev.icon, 18), el('span', { text: ev.label })),
          sel.el, look1);
      });
      shell.side.appendChild(ui.panel({ title: '特效', icon: 'sparkle', collapsible: true, body: [
        el('p', { class: 'ctl__hint', text: '按眼睛，特效會出現在主角身上。' }),
        el('div', { class: 'fx-rows' }, fxRows)
      ] }));

      /* ── 天空 ── */
      var skyBtns = {};
      var skyGrid = el('div', { class: 'fx-skies', attrs: { role: 'radiogroup', 'aria-label': '天空' } });
      function setSkyOn(id) {
        Object.keys(skyBtns).forEach(function (k) {
          skyBtns[k].classList.toggle('is-on', k === id);
          skyBtns[k].setAttribute('aria-checked', String(k === id));
        });
      }
      Object.keys(Engine.SKIES).forEach(function (k) {
        var s = Engine.SKIES[k];
        var b = el('button', { type: 'button', class: 'fx-sky', attrs: { role: 'radio', 'aria-label': '天空：' + s.name } },
          el('span', { class: 'fx-sky__swatch', style: { background: 'linear-gradient(180deg,' + s.c[0] + ' 0%,' + s.c[1] + ' 55%,' + s.c[2] + ' 100%)' } }),
          el('span', { class: 'fx-sky__name', text: s.name }));
        b.addEventListener('click', function () {
          ui.sfx('tap');
          look.sky = k;
          setSkyOn(k);
          App.track('fx.sky');
          if (k !== orig.sky) App.markStep(Z, 'sky');
          commit();
        });
        skyBtns[k] = b;
        skyGrid.appendChild(b);
      });
      setSkyOn(look.sky);
      shell.side.appendChild(ui.panel({ title: '天空', icon: 'sun', collapsible: true, body: [
        el('p', { class: 'ctl__hint', text: '選一個配合遊戲心情的天空。' }), skyGrid
      ] }));

      /* ── 標題畫面 ── */
      var titleSoon = App.util.debounce(function () {
        App.track('fx.title');
        if ((look.title.text || '').trim()) App.markStep(Z, 'title');
        commit();
      }, 600);
      var tText = ui.field({ label: '遊戲名字（大字）', value: look.title.text, maxLength: 30, placeholder: game.title || '例如：火山星星大冒險',
        // 這一欄就是「遊戲名字」：跟登艦艙、星球建造艙的取名一樣，同步到 game.title（展覽廳、證書、作品倉庫用它）
        onInput: function (v) { look.title.text = v.trim(); if (look.title.text) game.title = look.title.text; titleSoon(); } });
      var tSub = ui.field({ label: '一句介紹（小字）', value: look.title.sub, maxLength: 60, placeholder: '例如：收集五顆星星，小心熔岩',
        onInput: function (v) { look.title.sub = v.trim(); titleSoon(); } });
      var tColor = ui.swatches({ label: '標題顏色', colors: TITLE_COLORS, value: look.title.color, onChange: function (c) {
        look.title.color = c;
        titleSoon();
      } });
      shell.side.appendChild(ui.panel({ title: '標題畫面', icon: 'star', collapsible: true, body: [
        el('p', { class: 'ctl__hint', text: '遊戲開始前會先出現標題畫面。寫好名字和一句介紹，左邊馬上看得到。' }),
        tText.el, tSub.el, tColor.el
      ] }));

      /* ── 背景音樂 ── */
      var musicOpts = Object.keys(Engine.sfx.MUSIC).map(function (k) { return { id: k, label: Engine.sfx.MUSIC[k].name }; });
      var listenBtn = ui.button({ label: '試聽', icon: 'play', size: 'sm', onClick: function () {
        if (musicPlaying) { stopMusic(); return; }
        var m = look.music || 'none';
        if (m === 'none') { ui.toast('選的是「安靜」，沒有音樂'); return; }
        if (!soundOn()) { soundOffHint(); return; }
        view.rt.pause();
        Engine.sfx.music(m);
        musicPlaying = true;
        syncListen();
      } });
      function syncListen() {
        listenBtn.querySelector('span').textContent = musicPlaying ? '停止' : '試聽';
        listenBtn.replaceChild(ui.icon(musicPlaying ? 'stop' : 'play', 16), listenBtn.querySelector('svg'));
      }
      function stopMusic() {
        if (!musicPlaying) return;
        Engine.sfx.music(null);
        musicPlaying = false;
        syncListen();
      }
      var musicSel = ui.select({ label: '音樂', options: musicOpts, value: look.music || 'none', onChange: function (v) {
        look.music = v;
        App.track('fx.music');
        App.markStep(Z, 'music');
        commit();
      } });
      shell.side.appendChild(ui.panel({ title: '背景音樂', icon: 'music', collapsible: true, body: [
        el('p', { class: 'ctl__hint', text: '音樂會在遊戲開始後播放。也可以選「安靜」。' }),
        el('div', { class: 'fx-music' }, musicSel.el, listenBtn)
      ] }));

      updateCount();
      // 從任務中心改了聲音設定：立刻停掉試聽
      var offSettings = App.on('settings', function () { if (!soundOn()) stopMusic(); });

      return function () {
        offSettings();
        titleSoon.cancel();
        saveSoon.cancel();
        stopMusic();
        Engine.sfx.music(null);
        App.kit.saveGame(game, { now: true });
        view.dispose();
        shell.dispose();
      };
    }
  });
})();
