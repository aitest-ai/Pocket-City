/* zones/boarding.js — 擁有者：engine（第 1 艙，也是其他艙的參考寫法）
 * 登艦艙：玩示範遊戲 → 認識四個零件 → 改數字 → 取名字 → 比較。
 * 產出：孩子的第一個改造版（template 'demo' 的遊戲），設為目前的遊戲。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;
  var Z = 'boarding';

  var PARTS = [
    { id: 'hero', name: '角色', icon: 'astronaut', color: '#ff7a59',
      text: '玩家控制的主角。它多快、跳多高，決定了玩起來的手感。',
      ask: '剛剛玩的時候，主角跑得太快、太慢，還是剛剛好？' },
    { id: 'level', name: '關卡', icon: 'planet', color: '#3ecfa4',
      text: '主角冒險的地方：地形、平台、寶物放在哪裡。關卡決定了難不難。',
      ask: '哪一顆星星最難拿？為什麼？' },
    { id: 'rules', name: '規則', icon: 'flag', color: '#9b7bff',
      text: '怎樣算贏、怎樣算輸。這個遊戲的規則是：收集五顆星星就過關，碰到熔岩會少一條命。',
      ask: '如果改成「要在 30 秒內收集完」，會變得怎樣？' },
    { id: 'feedback', name: '回饋', icon: 'sparkle', color: '#ffc93c',
      text: '遊戲回應你的方式：撿到星星時的「叮」聲和閃光、分數變多。好的回饋讓人想一直玩。',
      ask: '撿到星星的時候，你怎麼知道自己撿到了？' }
  ];

  var TWEAKS = [
    { key: 'speed', label: '跑多快', min: 1, max: 10, step: 0.5, get: function (g) { return g.hero.speed; }, set: function (g, v) { g.hero.speed = v; } },
    { key: 'jump', label: '跳多高', min: 4, max: 16, step: 0.5, get: function (g) { return g.hero.jump; }, set: function (g, v) { g.hero.jump = v; } },
    { key: 'gravity', label: '重力', min: 8, max: 40, step: 1, get: function (g) { return g.settings.gravity; }, set: function (g, v) { g.settings.gravity = v; } },
    { key: 'lives', label: '生命', min: 1, max: 9, step: 1, get: function (g) { return g.settings.lives; }, set: function (g, v) { g.settings.lives = v; } }
  ];

  // 孩子的改造版：第一款用示範範本做的遊戲。沒有就建一個。
  function myRemix() {
    var g = App.games.list().filter(function (x) { return x.template === 'demo'; })[0];
    if (g) return g;
    g = Engine.game.blank('demo');
    g.title = '';
    App.kit.saveGame(g, { now: true });
    if (!App.games.current() || App.games.current().id === g.id) App.games.setCurrent(g.id);
    return g;
  }

  App.registerZone(Z, {
    open: function (root, ctx) {
      var shell = ui.zoneShell(root, { zone: Z, onExit: ctx.exit });
      var game = myRemix();
      var original = Engine.game.blank('demo');
      var seen = {};

      /* 試玩畫面 */
      var view = App.kit.gameView(shell.main, game, {
        title: true,
        onEvent: function (evt) {
          if (evt === 'win' || evt === 'lose') App.markStep(Z, 'play');
          if (evt === 'win' && tweaked) App.markStep(Z, 'tweak');
        }
      });
      // 玩超過 40 秒也算玩過一次（有些孩子會一直探索，不急著過關）
      var playTimer = setInterval(function () { if (view.rt.stats.playTime > 40) App.markStep(Z, 'play'); }, 2000);

      /* 操作方式 */
      shell.side.appendChild(ui.panel({ title: '怎麼玩', icon: 'keyboard', body: [
        el('div', { class: 'bd-keys' }, ui.keys(['↑', '↓', '←', '→']), el('span', { text: '或' }), ui.keys(['W', 'A', 'S', 'D']), el('span', { text: '移動' })),
        el('div', { class: 'bd-keys' }, ui.keys(['空白鍵']), el('span', { text: '跳' })),
        el('p', { class: 'ctl__hint', text: '把五顆星星都收集起來就過關。小心橘色的熔岩！' })
      ] }));

      /* 四個零件 */
      var partsGrid = el('div', { class: 'bd-parts' });
      PARTS.forEach(function (p) {
        var b = el('button', { type: 'button', class: 'bd-part', style: { '--c': p.color }, attrs: { 'aria-label': '零件：' + p.name } },
          el('span', { class: 'bd-part__icon' }, ui.icon(p.icon, 26)), el('span', { text: p.name }));
        b.addEventListener('click', function () {
          ui.sfx('tap');
          ui.modal({ title: '零件：' + p.name, icon: p.icon, body: [
            el('p', { text: p.text }),
            el('p', { class: 'bd-ask' }, ui.icon('bulb', 18), el('span', { text: p.ask }))
          ], actions: [{ label: '懂了' }], onClose: function () {
            seen[p.id] = 1;
            b.classList.add('is-seen');
            if (Object.keys(seen).length === PARTS.length) App.markStep(Z, 'parts');
          } });
        });
        if (App.stepDone(Z, 'parts')) b.classList.add('is-seen');
        partsGrid.appendChild(b);
      });
      shell.side.appendChild(ui.panel({ title: '遊戲的四個零件', icon: 'layers', body: [
        el('p', { class: 'ctl__hint', text: '每個遊戲都有這四個零件。點點看。' }), partsGrid
      ] }));

      /* 改數字 */
      var tweaked = false;
      var phys = el('p', { class: 'bd-phys', attrs: { 'aria-live': 'polite' } });
      function showPhys() {
        var p = Engine.physicsParams(game);
        phys.textContent = '現在一次可以跳 ' + App.kit.cells(p.jumpHeight) + '高、' + App.kit.cells(p.jumpDistance) + '遠。';
      }
      var saveSoon = App.util.debounce(function () { App.kit.saveGame(game); }, 400);
      var sliders = TWEAKS.map(function (t) {
        return ui.slider({
          label: t.label, min: t.min, max: t.max, step: t.step, value: t.get(game),
          onInput: function (v) { t.set(game, v); showPhys(); },
          onChange: function (v) {
            t.set(game, v);
            tweaked = true;
            App.track('tweak.' + t.key);
            if (t.get(game) !== t.get(original)) App.markStep(Z, 'tweak');
            saveSoon();
            view.reload(game, true);
            showPhys();
          }
        });
      });
      showPhys();
      shell.side.appendChild(ui.panel({ title: '改一個數字', icon: 'wand', body: [
        el('p', { class: 'ctl__hint', text: '拉動後遊戲會重新開始，馬上就能試玩。' }),
        sliders.map(function (s) { return s.el; }), phys,
        ui.button({ label: '改回原來的數字', icon: 'undo', size: 'sm', onClick: function () {
          TWEAKS.forEach(function (t, i) { t.set(game, t.get(original)); sliders[i].set(t.get(original)); });
          App.kit.saveGame(game); view.reload(game, true); showPhys();
          ui.toast('改回原來的樣子了');
        } })
      ] }));

      /* 取名字、我發現了 */
      var titleText = el('strong', { class: 'bd-title', text: game.title || '還沒有名字' });
      shell.side.appendChild(ui.panel({ title: '我的改造版', icon: 'rocket', body: [
        titleText,
        el('div', { class: 'cc-row' },
          ui.button({ label: '取名字', icon: 'edit', kind: 'primary', size: 'sm', onClick: function () {
            ui.prompt({ title: '幫你的遊戲取名字', label: '遊戲名字', value: game.title, maxLength: 16, placeholder: '例如：火山星星大冒險' }).then(function (v) {
              if (!v) return;
              game.title = v;
              game.look.title.text = v;
              titleText.textContent = v;
              App.kit.saveGame(game);
              view.reload(game);
              App.markStep(Z, 'name');
            });
          } }),
          ui.button({ label: '我發現了', icon: 'bulb', size: 'sm', onClick: function () {
            ui.prompt({ title: '改了之後，有什麼不一樣？', label: '寫一句你的發現（變好玩了？變太難了？）', maxLength: 120, multiline: true }).then(function (v) {
              if (!v) return;
              game.notes.push({ ts: Date.now(), text: v });
              App.kit.saveGame(game);
              App.markStep(Z, 'compare');
              ui.toast('記下來了，之後在作品倉庫看得到', { kind: 'good' });
            });
          } }))
      ] }));

      shell.setStatus('');
      return function () {
        clearInterval(playTimer);
        saveSoon.cancel();
        App.kit.saveGame(game, { now: true });
        shell.dispose();
      };
    }
  });
})();
