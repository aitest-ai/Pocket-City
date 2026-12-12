/* zones/kit.js — 擁有者：engine
 * 各艙共用的小工具（App.kit）：取得／建立目前的遊戲、存檔（含縮圖與作品倉庫）、嵌入式試玩畫面。
 * 各艙不要自己複製這些邏輯；需要新功能請回報給 engine 擁有者。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;

  // 存檔：更新時間、縮圖（IndexedDB）、作品倉庫
  var thumbTimers = {};
  function saveGame(game, opts) {
    opts = opts || {};
    App.games.put(game);
    if (!App.state.currentGame) App.games.setCurrent(game.id);
    App.works.add({ kind: 'game', ref: game.id, title: game.title || '我的遊戲' });
    clearTimeout(thumbTimers[game.id]);
    thumbTimers[game.id] = setTimeout(function () {
      Engine.voxel.gameThumb(game, 240).then(function (url) { App.blobs.put('thumb:' + game.id, url); });
    }, opts.now ? 0 : 800);
    return game;
  }

  function saveModel(model) {
    App.models.put(model);
    App.works.add({ kind: 'model', ref: model.id, title: model.name || '模型' });
    Engine.voxel.thumb(model, 200).then(function (url) { App.blobs.put('thumb:' + model.id, url); });
    return model;
  }

  // 目前的遊戲。沒有的話：有範本就建一個，沒有就回傳 null（由各艙顯示引導）。
  function currentGame(fallbackTemplate) {
    var g = App.games.current();
    if (g) return g;
    var list = App.games.list();
    if (list.length) { App.games.setCurrent(list[0].id); return list[0]; }
    if (!fallbackTemplate) return null;
    g = Engine.game.blank(fallbackTemplate);
    saveGame(g, { now: true });
    App.games.setCurrent(g.id);
    return g;
  }

  // 沒有遊戲時的引導畫面
  function needGame(container, text) {
    container.appendChild(el('div', { class: 'kit-need' }, ui.empty({
      icon: 'rocket', title: '先做出你的第一個遊戲',
      text: text || '到登艦艙改造示範遊戲，就會有一個屬於你的遊戲。',
      action: { label: '去登艦艙', icon: 'rocket', kind: 'primary', onClick: function () { App.go('zone:boarding'); } }
    })));
  }

  /* 嵌入式試玩：舞台 + HUD + 工具列（開始／重來／探測） */
  function gameView(container, game, o) {
    o = o || {};
    var view = el('div', { class: 'game-view kit-view' });
    container.appendChild(view);
    var st = App.stage.create(view, { clear: '#141a3a' });
    var rt = Engine.run(st, game, { hud: view, title: !!o.title, mode: o.mode || 'play', onEvent: o.onEvent, keysAlways: o.keysAlways });
    var bar = el('div', { class: 'kit-bar' });
    var playBtn = ui.button({ label: '開始', icon: 'play', kind: 'primary', size: 'sm', onClick: function () { api.play(); } });
    var resetBtn = ui.button({ label: '重來', icon: 'reset', size: 'sm', onClick: function () { api.restart(); } });
    bar.appendChild(playBtn); bar.appendChild(resetBtn);
    if (o.tools) o.tools.forEach(function (t) { bar.appendChild(t); });
    if (o.bar !== false) view.appendChild(bar);
    var focusHint = el('div', { class: 'kit-focus', text: '點一下畫面，鍵盤就能控制遊戲' });
    view.appendChild(focusHint);
    function syncFocus() { focusHint.classList.toggle('is-on', document.activeElement !== st.canvas && rt.state.status === 'playing'); }
    st.canvas.addEventListener('focus', syncFocus);
    st.canvas.addEventListener('blur', syncFocus);

    var api = {
      el: view, stage: st, rt: rt, bar: bar,
      play: function () {
        if (rt.state.status === 'won' || rt.state.status === 'lost' || rt.state.status === 'paused') rt.reset();
        rt.play(); syncFocus();
      },
      restart: function () { rt.reset(); rt.play(); syncFocus(); },
      // 遊戲資料改過了：重新載入（不自動開始，除非 autoplay）
      reload: function (g, autoplay) { game = g; rt.reload(g, autoplay); syncFocus(); },
      setMode: function (m) { rt.setMode(m); },
      // 釋放 runtime 與舞台（都可重複呼叫）
      dispose: function () { rt.dispose(); st.dispose(); }
    };
    rt.on('start', syncFocus);
    rt.start();
    if (o.autoplay === false && rt.state.status === 'playing') { /* 已經在玩 */ }
    syncFocus();
    return api;
  }

  App.kit = {
    saveGame: saveGame,
    saveModel: saveModel,
    currentGame: currentGame,
    needGame: needGame,
    gameView: gameView,
    // 數字格式：1.5 格
    cells: function (n) { return (Math.round(n * 10) / 10) + ' 格'; }
  };
})();
