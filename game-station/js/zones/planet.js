/* zones/planet.js — 擁有者：planet（第 3 艙）
 * 星球建造艙：關卡編輯器。選類型 → 蓋地形 → 放起點、終點、寶物 → 探測 → 建造報告。
 * 產出：一個非 demo 範本的遊戲（關卡），設為目前的遊戲；第 1 艙的改造版留在作品倉庫。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;
  var Z = 'planet';

  var UNDO_MAX = 100;
  var TYPES = ['collect', 'platform', 'dodge', 'maze'];
  var TYPE_COLOR = { collect: '#ffc93c', platform: '#4db5ff', dodge: '#ff7a59', maze: '#9b7bff' };
  var TYPE_LAND = { collect: '起手：一座草地島', platform: '起手：一小塊高台', dodge: '起手：一大片月球岩地', maze: '起手：有圍牆的空地' };
  var WIN_TEXT = { gems: '收集所有寶物', goal: '走到終點', any: '兩個都可以' };
  var CAM_TEXT = { follow: '跟隨', top: '俯視', side: '側面' };
  var PROPS = ['crate', 'tree', 'crystal', 'flower'];
  var THING_TOOLS = [
    { id: 'spawn', name: '起點', icon: 'astronaut', color: '#ff7a59', note: '只有一個' },
    { id: 'goal', name: '終點', icon: 'flag', color: '#3ecfa4', note: '只有一個' },
    { id: 'gem', name: '寶物', icon: 'gem', color: '#ffc93c' },
    { id: 'spring', name: '彈簧', icon: 'chevron-up', color: '#ff6fa3', note: '彈很高' },
    { id: 'checkpoint', name: '檢查點', icon: 'pin', color: '#4db5ff', note: '掉下去從這裡出發' },
    { id: 'prop', name: '裝飾', icon: 'cube', color: '#c98b4f' }
  ];
  var BLOCK_NOTE = { lava: '會受傷', ice: '很滑' };

  function samePos(a, b) { return !!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }

  // 改造版（第 1 艙的 demo 遊戲）：新關卡的主角從這裡帶過來。
  function remixSource() {
    var cur = App.games.current();
    if (cur && cur.template === 'demo') return cur;
    return App.games.list().filter(function (g) { return g.template === 'demo'; })[0] || null;
  }

  function newGame(t, heroFrom) {
    var g = Engine.game.blank(t);
    g.title = Engine.game.TEMPLATES[t].name + '星球';
    g.look.title.text = g.title;
    if (heroFrom && heroFrom.hero) {
      g.hero.model = heroFrom.hero.model;
      g.hero.speed = heroFrom.hero.speed;
      g.hero.jump = heroFrom.hero.jump;
    }
    App.kit.saveGame(g, { now: true });
    App.games.setCurrent(g.id);
    return g;
  }

  /* ───────── 物件外觀（跟 runtime.js 的 makeThingMesh 一致的簡化版） ───────── */
  function lambert(color, emissive) {
    var p = { color: App.gfx.color(color) };
    if (emissive) p.emissive = App.gfx.color(emissive);
    return new THREE.MeshLambertMaterial(p);
  }
  function thingMesh(t, game) {
    var g = new THREE.Group();
    switch (t.type) {
      case 'gem':
        var gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), lambert('#ffc93c', '#7a4a00'));
        gem.position.y = 0.55; gem.rotation.y = 0.5;
        g.add(gem);
        break;
      case 'goal':
        var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6), lambert('#f4f1e8'));
        pole.position.set(-0.3, 0.9, 0);
        var flag = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.38, 0.05), lambert('#3ecfa4'));
        flag.position.set(0.02, 1.58, 0);
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.09, 8, 24), lambert('#3ecfa4', '#0f6b52'));
        ring.rotation.x = Math.PI / 2; ring.position.y = 0.06;
        g.add(pole, flag, ring);
        break;
      case 'spring':
        var base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.25, 12), lambert('#ff6fa3'));
        base.position.y = 0.12;
        var coilGeo = new THREE.TorusGeometry(0.28, 0.05, 6, 16), coilMat = lambert('#f4f1e8');
        var c1 = new THREE.Mesh(coilGeo, coilMat); c1.rotation.x = Math.PI / 2; c1.position.y = 0.3;
        var c2 = new THREE.Mesh(coilGeo, coilMat); c2.rotation.x = Math.PI / 2; c2.position.y = 0.42;
        g.add(base, c1, c2);
        break;
      case 'checkpoint':
        var bc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.5, 8), lambert('#4db5ff', '#0d3d66'));
        bc.position.y = 0.25;
        g.add(bc);
        break;
      case 'prop':
        g.add(Engine.voxel.mesh(Engine.voxel.resolve(t.model, 'crate'), { height: 1 }));
        break;
      case 'creature':
        var kind = (game.kinds && game.kinds[t.kind]) || {};
        g.add(Engine.voxel.mesh(Engine.voxel.resolve(kind.model, 'slime'), { height: 0.9 }));
        break;
    }
    g.position.set(t.pos[0] + 0.5, t.pos[1], t.pos[2] + 0.5);
    g.rotation.y = (t.rot || 0) * Math.PI / 2;
    return g;
  }
  // 起點：直接站一個主角，孩子一眼就知道「主角從這裡出發」。
  function spawnMesh(game) {
    var g = new THREE.Group();
    var model = Engine.voxel.resolve(game.hero.model, 'astronaut');
    var recolor = model.id === 'builtin:astronaut' ? { 1: App.state.profile.suit || '#ff7a59' } : null;
    g.add(Engine.voxel.mesh(model, { height: 1.5, recolor: recolor }));
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.07, 8, 24), lambert('#ff7a59', '#6b2414'));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.05;
    g.add(ring);
    var p = game.level.spawn;
    g.position.set(p[0] + 0.5, p[1], p[2] + 0.5);
    return g;
  }

  App.registerZone(Z, {
    open: function (root, ctx) {
      var shell = ui.zoneShell(root, { zone: Z, onExit: ctx.exit });
      shell.el.classList.add('pl');
      // 測試用的唯讀小把手（lab 與自動測試把格子換成螢幕座標），孩子的操作不會用到。
      shell.main.plTest = {
        project: function (x, y, z) { return ed ? ed.project(x, y, z) : null; },
        rt: function () { return view ? view.rt : null; },
        game: function () { return game; },
        mode: function () { return mode; }
      };
      var T = Engine.game.TEMPLATES;
      var B = Engine.game.BLOCKS;

      var game = null, grid = null;
      var mode = '';                 // 'pick' | 'edit' | 'scout'
      var ed = null;                 // 編輯舞台 { st, ctl, ... }
      var edToken = 0;               // orbit 載入中途切換模式時，用來丟掉過期的建立
      var view = null, scoutTimer = 0;
      var undo = [], redo = [];
      var tool = { kind: 'block', block: 1, thing: 'gem', model: 'builtin:crate' };
      var placed = 0;                // 這一次孩子自己放下的方塊數
      var closed = false;
      var lastReport = null, reportOpen = false;

      var saveSoon = App.util.debounce(function () { if (game) App.kit.saveGame(game); }, 500);
      var reportSoon = App.util.debounce(function () { refreshReport(); }, 350);

      /* ───────── 上方工具列 ───────── */
      function setBtn(btn, icon, label) {
        btn.textContent = '';
        btn.appendChild(ui.icon(icon, 16));
        btn.appendChild(el('span', { text: label }));
        btn.title = label;
      }
      var undoBtn = ui.button({ icon: 'undo', label: '復原', size: 'sm', title: '復原（Ctrl+Z）', onClick: function () { doUndo(); } });
      var redoBtn = ui.button({ icon: 'redo', label: '重做', size: 'sm', title: '重做（Ctrl+Y）', onClick: function () { doRedo(); } });
      var scoutBtn = ui.button({ icon: 'play', label: '探測', kind: 'primary', size: 'sm', title: '探測：自己走走看', onClick: function () {
        if (mode === 'scout') stopScout(); else startScout();
      } });
      shell.addTool(undoBtn); shell.addTool(redoBtn); shell.addTool(scoutBtn);
      function syncTop() {
        var editing = mode === 'edit';
        undoBtn.disabled = !editing || !undo.length;
        redoBtn.disabled = !editing || !redo.length;
        scoutBtn.disabled = mode === 'pick' || !game;
        if (mode === 'scout') setBtn(scoutBtn, 'brush', '回到建造'); else setBtn(scoutBtn, 'play', '探測');
      }

      function status() {
        if (mode === 'pick') { shell.setStatus('選一種遊戲類型'); return; }
        if (mode === 'scout') { shell.setStatus('探測中'); return; }
        var name = '';
        if (tool.kind === 'block') name = B[tool.block].name;
        else if (tool.kind === 'erase') name = '擦掉方塊';
        else if (tool.kind === 'unthing') name = '拿走物件';
        else name = THING_TOOLS.filter(function (x) { return x.id === tool.thing; })[0].name;
        shell.setStatus('正在用：' + name);
      }

      // 窄螢幕時側欄是抽屜；換畫面時收起來，免得蓋住中間的內容。
      function closeDrawer() {
        if (!shell.el.classList.contains('is-side-open')) return;
        shell.el.classList.remove('is-side-open');
        var tg = shell.el.querySelector('.zs-side-toggle');
        if (tg) tg.setAttribute('aria-label', '打開工具欄');
      }

      /* ───────── 選類型 ───────── */
      function showPicker(changing) {
        disposeEditor(); disposeView();
        mode = 'pick';
        closeDrawer();
        shell.main.textContent = '';
        shell.side.textContent = '';
        var cards = el('div', { class: 'pl-pick__grid' });
        TYPES.forEach(function (t) {
          var info = T[t];
          cards.appendChild(ui.card({
            title: info.name, text: info.text, icon: info.icon, color: TYPE_COLOR[t],
            meta: [ui.badge('過關：' + WIN_TEXT[info.win], 'tip'), ui.badge(TYPE_LAND[t])],
            onClick: function () { choose(t, changing); }
          }));
        });
        var box = el('div', { class: 'pl-pick sheet' },
          el('div', { class: 'pl-pick__head' },
            el('span', { class: 'pl-pick__bot' }, ui.icon('planet', 30)),
            el('div', null,
              el('h2', { class: 'pl-pick__title', text: changing ? '換成哪一種遊戲？' : '你想做哪一種遊戲？' }),
              el('p', { class: 'pl-pick__text', text: changing ? '會開一個新的關卡，原本的關卡還在作品倉庫。' : '選一種，就會有一塊起手的地。之後想怎麼蓋都可以。' }))),
          cards,
          changing ? el('div', { class: 'pl-pick__foot' }, ui.button({ label: '回到我的關卡', icon: 'back', onClick: function () { enterEdit(); } })) : null);
        shell.main.appendChild(el('div', { class: 'pl-pick-wrap' }, box));

        var src = changing ? game : remixSource();
        shell.side.appendChild(ui.panel({ title: '主角會跟著來', icon: 'astronaut', body: [
          el('p', { class: 'pl-hint', text: src
            ? '你在' + (changing ? '目前關卡' : '登艦艙') + '調好的主角（跑多快、跳多高）會帶到新的關卡。'
            : '新的關卡會用標準的太空人當主角。' }),
          src ? el('p', { class: 'pl-phys', text: physText(src) }) : null
        ] }));
        shell.side.appendChild(ui.panel({ title: '四種遊戲', icon: 'gamepad', body: [
          el('ul', { class: 'pl-types' }, TYPES.map(function (t) {
            return el('li', null, el('span', { class: 'pl-types__ic', style: { '--c': TYPE_COLOR[t] } }, ui.icon(T[t].icon, 16)),
              el('span', null, el('strong', { text: T[t].name }), el('span', { text: '：' + T[t].text })));
          }))
        ] }));
        syncTop(); status();
        var first = cards.querySelector('button');
        if (first && changing) first.focus();
      }

      function choose(t, changing) {
        var src = changing ? game : remixSource();
        if (game && grid) { Engine.level.encode(game, grid); saveSoon.cancel(); App.kit.saveGame(game, { now: true }); }
        game = newGame(t, src);
        App.markStep(Z, 'template');
        ui.toast('開了一個新的' + T[t].name + '關卡', { kind: 'good', icon: T[t].icon });
        grid = null;
        enterEdit();
      }

      /* ───────── 編輯模式 ───────── */
      function enterEdit() {
        grid = Engine.level.decode(game);
        undo = []; redo = [];
        placed = 0;
        buildSide();
        startEditor();
        checkSteps();
        refreshReport();
      }

      /* 側欄 */
      var toolButtons = [];   // { el, match() }
      var propRow = null, propRowWrap = null;
      var reportBox, physLine, countLine, reportBtn;
      var titleEl;
      function regTool(btn, match) { toolButtons.push({ el: btn, match: match }); return btn; }
      function syncTools() {
        toolButtons.forEach(function (b) {
          var on = b.match();
          b.el.classList.toggle('is-on', on);
          b.el.setAttribute('aria-pressed', String(on));
        });
        if (propRowWrap) propRowWrap.hidden = !(tool.kind === 'thing' && tool.thing === 'prop');
        if (propRow) Array.prototype.forEach.call(propRow.children, function (b) {
          var on = b.dataset.model === tool.model;
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-pressed', String(on));
        });
        status();
        if (ed) { ed.hoverHide(); }
      }
      function setTool(patch) {
        Object.keys(patch).forEach(function (k) { tool[k] = patch[k]; });
        syncTools();
      }

      function buildSide() {
        shell.side.textContent = '';
        toolButtons = [];

        /* 我的關卡 */
        var info = T[game.template] || T.collect;
        titleEl = el('strong', { class: 'pl-title', text: game.title || '還沒有名字' });
        shell.side.appendChild(ui.panel({ title: '我的關卡', icon: 'planet', body: [
          el('div', { class: 'pl-kind' },
            el('span', { class: 'pl-kind__ic', style: { '--c': TYPE_COLOR[game.template] || '#4db5ff' } }, ui.icon(info.icon, 22)),
            el('div', null, titleEl, el('span', { class: 'pl-kind__sub', text: '類型：' + info.name }))),
          el('div', { class: 'pl-row' },
            ui.button({ label: '改名字', icon: 'edit', size: 'sm', onClick: function () {
              ui.prompt({ title: '幫你的關卡取名字', label: '關卡名字', value: game.title, maxLength: 16, placeholder: '例如：糖果迷宮' }).then(function (v) {
                if (!v) return;
                game.title = v; game.look.title.text = v;
                titleEl.textContent = v;
                App.kit.saveGame(game);
              });
            } }),
            ui.button({ label: '換一種類型', icon: 'reset', size: 'sm', onClick: function () {
              ui.confirm({ title: '換一種類型？', text: '會開一個新的關卡。現在這個關卡會留在作品倉庫，不會不見。', yes: '換一種', no: '先不要' }).then(function (ok) {
                if (ok) showPicker(true);
              });
            } }))
        ] }));

        /* 方塊 */
        var pal = el('div', { class: 'pl-blocks', attrs: { role: 'group', 'aria-label': '方塊' } });
        B.forEach(function (b) {
          if (!b) return;
          var note = BLOCK_NOTE[b.key];
          var btn = el('button', { type: 'button', class: 'pl-blk', title: b.name + (note ? '（' + note + '）' : ''), attrs: { 'aria-label': '方塊：' + b.name + (note ? '，' + note : '') } },
            el('span', { class: 'pl-blk__sw', style: { '--top': b.color, '--side': b.side || b.color } }),
            el('span', { class: 'pl-blk__name', text: b.name }),
            note ? el('span', { class: 'pl-blk__note pl-blk__note--' + b.key, text: note }) : null);
          btn.addEventListener('click', function () { ui.sfx('tap'); setTool({ kind: 'block', block: b.id }); });
          pal.appendChild(regTool(btn, function () { return tool.kind === 'block' && tool.block === b.id; }));
        });
        var eraser = el('button', { type: 'button', class: 'pl-wide', attrs: { 'aria-label': '橡皮擦：擦掉方塊' } },
          ui.icon('eraser', 20), el('span', { text: '橡皮擦' }), el('span', { class: 'pl-wide__note', text: '也可以拖曳' }));
        eraser.addEventListener('click', function () { ui.sfx('tap'); setTool({ kind: 'erase' }); });
        regTool(eraser, function () { return tool.kind === 'erase'; });
        shell.side.appendChild(ui.panel({ title: '方塊', icon: 'cube', body: [
          el('p', { class: 'pl-hint', text: '點一下放一塊。按住拖曳，可以一次蓋一排或一大片。' }),
          pal, eraser
        ] }));

        /* 物件 */
        var things = el('div', { class: 'pl-things', attrs: { role: 'group', 'aria-label': '物件' } });
        THING_TOOLS.forEach(function (t) {
          var btn = el('button', { type: 'button', class: 'pl-thing', style: { '--c': t.color }, attrs: { 'aria-label': '物件：' + t.name + (t.note ? '，' + t.note : '') } },
            el('span', { class: 'pl-thing__ic' }, ui.icon(t.icon, 20)),
            el('span', { class: 'pl-thing__text' }, el('span', { text: t.name }), t.note ? el('span', { class: 'pl-thing__note', text: t.note }) : null));
          btn.addEventListener('click', function () { ui.sfx('tap'); setTool({ kind: 'thing', thing: t.id }); });
          things.appendChild(regTool(btn, function () { return tool.kind === 'thing' && tool.thing === t.id; }));
        });
        propRow = el('div', { class: 'pl-props' });
        var models = PROPS.map(function (n) { return Engine.voxel.builtin(n); })
          .concat(App.models.list().filter(function (m) { return m.kind === 'prop'; }));
        models.forEach(function (m) {
          var img = el('img', { alt: '' });
          Engine.voxel.thumb(m, 64).then(function (url) { img.src = url; });
          var b = el('button', { type: 'button', class: 'pl-prop', dataset: { model: m.id }, title: m.name || '模型', attrs: { 'aria-label': '裝飾：' + (m.name || '模型') } },
            img, el('span', { text: m.name || '模型' }));
          b.addEventListener('click', function () { ui.sfx('tap'); setTool({ kind: 'thing', thing: 'prop', model: m.id }); });
          propRow.appendChild(b);
        });
        if (!models.some(function (m) { return m.id === tool.model; })) tool.model = 'builtin:crate';
        propRowWrap = el('div', { class: 'pl-props-wrap' }, el('p', { class: 'pl-hint', text: '選一個裝飾。在同一格再點一次，會轉方向。' }), propRow);
        var unthing = el('button', { type: 'button', class: 'pl-wide', attrs: { 'aria-label': '拿走物件' } },
          ui.icon('hand', 20), el('span', { text: '拿走物件' }));
        unthing.addEventListener('click', function () { ui.sfx('tap'); setTool({ kind: 'unthing' }); });
        regTool(unthing, function () { return tool.kind === 'unthing'; });
        shell.side.appendChild(ui.panel({ title: '物件', icon: 'gem', body: [
          el('p', { class: 'pl-hint', text: '點一個方塊，物件會放在它的上面。' }),
          things, propRowWrap, unthing
        ] }));

        /* 過關與鏡頭 */
        var timeHint = el('span', { class: 'ctl__hint' });
        function showTime(v) { timeHint.textContent = v ? '要在 ' + v + ' 秒內過關' : '0 秒＝不限時'; }
        var timeSl = ui.slider({ label: '限時', min: 0, max: 300, step: 10, unit: ' 秒', value: game.settings.timeLimit,
          onInput: function (v) { showTime(v); },
          onChange: function (v) { game.settings.timeLimit = v; showTime(v); settingsChanged(); } });
        showTime(game.settings.timeLimit);
        shell.side.appendChild(ui.panel({ title: '過關與鏡頭', icon: 'flag', body: [
          ui.select({ label: '怎樣算過關', value: game.settings.win,
            options: ['gems', 'goal', 'any'].map(function (k) { return { id: k, label: WIN_TEXT[k] }; }),
            onChange: function (v) { game.settings.win = v; settingsChanged(); } }).el,
          ui.segmented({ label: '遊戲鏡頭', value: game.settings.camera,
            options: ['follow', 'top', 'side'].map(function (k) { return { id: k, label: CAM_TEXT[k] }; }),
            onChange: function (v) { game.settings.camera = v; settingsChanged(); } }).el,
          el('div', { class: 'ctl' }, timeSl.el, timeHint)
        ] }));

        /* 建造報告 */
        physLine = el('p', { class: 'pl-phys', attrs: { 'aria-live': 'polite' } });
        countLine = el('ul', { class: 'pl-counts' });
        reportBox = el('div', { class: 'pl-report' });
        reportBtn = ui.button({ label: '看建造報告', icon: 'chart', kind: 'soft', block: true, onClick: function () {
          reportOpen = !reportOpen;
          if (reportOpen) App.markStep(Z, 'report');
          refreshReport();
        } });
        shell.side.appendChild(ui.panel({ title: '建造報告', icon: 'chart', body: [physLine, countLine, reportBtn, reportBox] }));

        syncTools();
      }

      function settingsChanged() {
        App.track('level.setting');
        saveSoon();
        reportSoon();
        if (view) view.reload(game, true);
      }

      function physText(g) {
        var p = Engine.physicsParams(g);
        return '主角一次最高跳 ' + App.kit.cells(p.jumpHeight) + '、最遠跳 ' + App.kit.cells(p.jumpDistance) + '。';
      }

      function refreshReport() {
        if (!game || !physLine || !physLine.isConnected) return;
        lastReport = Engine.analyze(game);
        var p = lastReport.params;
        physLine.textContent = physText(game);
        countLine.textContent = '';
        var goal = Engine.game.goal(game);
        countLine.appendChild(el('li', null, ui.icon('cube', 16), el('span', { text: '方塊 ' + p.blocks + ' 個' })));
        countLine.appendChild(el('li', null, ui.icon('gem', 16), el('span', { text: '寶物 ' + p.gemsTotal + ' 個' + (p.gemsTotal ? '（拿得到 ' + p.gemsReachable + ' 個）' : '') })));
        countLine.appendChild(el('li', null, ui.icon('flag', 16), el('span', { text: !goal ? '終點：還沒放' : p.reachGoal ? '終點：到得了' : '終點：好像到不了' })));
        reportBox.textContent = '';
        reportBox.hidden = !reportOpen;
        setBtn(reportBtn, 'chart', reportOpen ? '收起報告' : '看建造報告');
        if (reportOpen) {
          reportBox.appendChild(ui.analysis(lastReport.items));
          reportBox.appendChild(el('p', { class: 'ctl__hint', text: '改了關卡，報告會自己更新。' }));
        }
      }

      /* ───────── 步驟 ───────── */
      function checkSteps() {
        if (!game) return;
        if (game.template !== 'demo') App.markStep(Z, 'template');
        if (placed >= 20) App.markStep(Z, 'ground');
        if (Engine.game.goal(game)) App.markStep(Z, 'goal');
        if (Engine.game.gems(game) >= 3) App.markStep(Z, 'gems');
      }

      /* ───────── 改動、復原、重做 ───────── */
      function snap() {
        return { data: grid.data.slice(), things: JSON.stringify(game.level.things), spawn: game.level.spawn.slice() };
      }
      function restore(s) {
        grid.data.set(s.data);
        game.level.things = JSON.parse(s.things);
        game.level.spawn = s.spawn.slice();
      }
      // fn 回傳 true 才算有改動，才記一步復原。
      function edit(fn) {
        var before = snap();
        if (!fn()) return false;
        undo.push(before);
        if (undo.length > UNDO_MAX) undo.shift();
        redo = [];
        changed();
        return true;
      }
      function changed() {
        Engine.level.encode(game, grid);
        if (ed) { ed.rebuildLevel(); ed.rebuildThings(); }
        saveSoon();
        reportSoon();
        checkSteps();
        syncTop();
      }
      function doUndo() {
        if (mode !== 'edit' || !undo.length) return;
        redo.push(snap());
        restore(undo.pop());
        changed();
        ui.toast('復原了一步', { icon: 'undo', ms: 1200 });
      }
      function doRedo() {
        if (mode !== 'edit' || !redo.length) return;
        undo.push(snap());
        restore(redo.pop());
        changed();
        ui.toast('重做了一步', { icon: 'redo', ms: 1200 });
      }

      function thingAt(p) {
        return game.level.things.filter(function (t) { return samePos(t.pos, p); })[0] || null;
      }
      function occupied(x, y, z) {
        var p = [x, y, z];
        return samePos(game.level.spawn, p) || !!thingAt(p);
      }

      function fillRect(d) {
        var id = d.kind === 'block' ? tool.block : 0;
        var x0 = Math.min(d.a[0], d.b[0]), x1 = Math.max(d.a[0], d.b[0]);
        var z0 = Math.min(d.a[1], d.b[1]), z1 = Math.max(d.a[1], d.b[1]);
        var n = 0, skipped = 0;
        edit(function () {
          for (var z = z0; z <= z1; z++) for (var x = x0; x <= x1; x++) {
            if (!grid.inside(x, d.y, z)) continue;
            if (id && occupied(x, d.y, z)) { skipped++; continue; }
            if (grid.get(x, d.y, z) !== id) { grid.set(x, d.y, z, id); n++; }
          }
          return n > 0;
        });
        if (n) {
          App.track('level.block', n);
          if (id) { placed += n; checkSteps(); }
        }
        if (skipped && id) ui.toast('有物件的格子先空著，方塊不會蓋住物件', { kind: 'think', ms: 2000 });
      }

      // 物件放在被點的方塊上方那一格（往上找第一個空氣格）
      function abovePos(cell) {
        var p = [cell[0], cell[1] + 1, cell[2]];
        while (p[1] < grid.H && grid.solid(p[0], p[1], p[2])) p[1]++;
        return p[1] < grid.H ? p : null;
      }

      function placeThing(h) {
        if (h.type === 'floor') { ui.toast('物件要放在方塊上面。先在這裡蓋一塊地吧', { kind: 'think' }); return; }
        if (h.type !== 'block') return;
        var p = abovePos(h.cell);
        if (!p) { ui.toast('這裡太高了，換低一點的地方', { kind: 'think' }); return; }
        var t = tool.thing;
        var L = game.level;
        if (t === 'spawn') {
          if (samePos(L.spawn, p)) return;
          var hadThing = thingAt(p);
          edit(function () {
            if (hadThing) L.things = L.things.filter(function (x) { return x !== hadThing; });
            L.spawn = p;
            return true;
          });
          App.track('level.thing');
          App.markStep(Z, 'start');
          return;
        }
        if (samePos(L.spawn, p)) { ui.toast('起點在這裡，換一格放吧', { kind: 'think' }); return; }
        var cur = thingAt(p);
        var ok = edit(function () {
          if (t === 'goal') {
            var g = Engine.game.goal(game);
            if (g && samePos(g.pos, p)) return false;
            if (cur) L.things = L.things.filter(function (x) { return x !== cur; });
            if (g) g.pos = p; else L.things.push(Engine.game.thing('goal', p[0], p[1], p[2]));
            return true;
          }
          if (cur && cur.type === t && (t !== 'prop' || cur.model === tool.model)) {
            if (t !== 'prop') return false;
            cur.rot = ((cur.rot || 0) + 1) % 4;   // 同一個裝飾再點一次：轉方向
            return true;
          }
          if (!cur && L.things.length >= 200) { ui.toast('物件已經放很多了，先拿走一些吧', { kind: 'think' }); return false; }
          if (cur) L.things = L.things.filter(function (x) { return x !== cur; });
          L.things.push(Engine.game.thing(t, p[0], p[1], p[2], t === 'prop' ? { model: tool.model } : null));
          return true;
        });
        if (ok) App.track('level.thing');
      }

      function removeThing(h) {
        var target = null;
        if (h.type === 'thing') target = h.thing;
        else if (h.type === 'spawn') { ui.toast('起點不能拿走，可以用「起點」搬到別的地方', { kind: 'think' }); return; }
        else if (h.type === 'block') {
          var p = abovePos(h.cell);
          if (p && samePos(game.level.spawn, p)) { ui.toast('起點不能拿走，可以用「起點」搬到別的地方', { kind: 'think' }); return; }
          target = p && thingAt(p);
        }
        if (!target) return;
        edit(function () {
          game.level.things = game.level.things.filter(function (x) { return x.id !== target.id; });
          return true;
        });
        App.track('level.thing');
      }

      /* ───────── 3D 編輯舞台 ───────── */
      function startEditor() {
        disposeEditor(); disposeView();
        mode = 'edit';
        shell.el.classList.remove('is-scouting');
        shell.main.textContent = '';
        var wrap = el('div', { class: 'pl-stage game-view' });
        shell.main.appendChild(wrap);
        var token = ++edToken;
        syncTop(); status();
        App.need('orbit').then(function () {
          if (closed || token !== edToken || mode !== 'edit') return;
          ed = buildEditor(wrap);
        }).catch(function () {
          wrap.appendChild(el('p', { class: 'stage-fail', text: '3D 工具沒有載入成功。重新整理一次試試看。' }));
        });
      }
      function disposeEditor() {
        edToken++;
        if (ed) { ed.dispose(); ed = null; }
      }
      function scoutCheck() {
        if (!view) return;
        var s = view.rt.stats;
        if (s.playTime >= 10 || s.reachedGoal) App.markStep(Z, 'scout');
      }
      function disposeView() {
        clearInterval(scoutTimer);
        scoutCheck();
        if (view) { view.stage.dispose(); view = null; }
      }

      function buildEditor(wrap) {
        var W = grid.W, H = grid.H, D = grid.D;
        var st = App.stage.create(wrap, { clear: '#1d2551', fov: 45 });
        var scene = st.scene, cam = st.camera;
        var canvas = st.canvas;
        canvas.classList.add('pl-canvas');

        // 背景：跟遊戲一樣的漸層夜空（貼圖設好 sRGB，顏色才不會變暗）
        var sky = document.createElement('canvas');
        sky.width = 4; sky.height = 256;
        var sctx = sky.getContext('2d');
        var grad = sctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, '#141a3a'); grad.addColorStop(0.6, '#2a3470'); grad.addColorStop(1, '#4a3f8f');
        sctx.fillStyle = grad; sctx.fillRect(0, 0, 4, 256);
        scene.background = App.gfx.canvasTexture(sky);
        st.track(scene.background);
        scene.add(new THREE.HemisphereLight(App.gfx.color('#ffffff'), App.gfx.color('#5d648c'), 0.8));
        var sun = new THREE.DirectionalLight(App.gfx.color('#fff4e0'), 0.7);
        sun.position.set(W * 0.5 + 8, 24, D * 0.5 + 12);
        sun.target.position.set(W / 2, 0, D / 2);
        scene.add(sun, sun.target);

        /* 地板與格線：標出關卡範圍 */
        var floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D),
          new THREE.MeshBasicMaterial({ color: App.gfx.color('#2a3470'), transparent: true, opacity: 0.9 }));
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(W / 2, -0.01, D / 2);
        scene.add(floor);
        var lp = [];
        for (var x = 0; x <= W; x++) lp.push(x, 0.005, 0, x, 0.005, D);
        for (var z = 0; z <= D; z++) lp.push(0, 0.005, z, W, 0.005, z);
        var lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
        scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: App.gfx.color('#5b68b8') })));
        var bp = [0, 0.02, 0, W, 0.02, 0, W, 0.02, D, 0, 0.02, D];
        var bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
        scene.add(new THREE.LineLoop(bg, new THREE.LineBasicMaterial({ color: App.gfx.color('#3ecfa4') })));
        // 前方（-z）的小箭頭，讓孩子知道哪邊是「前」
        var arrow = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 3), new THREE.MeshBasicMaterial({ color: App.gfx.color('#3ecfa4') }));
        arrow.rotation.x = -Math.PI / 2;
        arrow.position.set(W / 2, 0.02, -1.2);
        scene.add(arrow);

        /* 關卡與物件 */
        var level = null, thingsGroup = null;
        function rebuildLevel() {
          if (level) { scene.remove(level); App.gfx.disposeTree(level); }
          level = Engine.level.buildMesh(grid, { shadows: false });
          scene.add(level);
          render();
        }
        function rebuildThings() {
          if (thingsGroup) { scene.remove(thingsGroup); App.gfx.disposeTree(thingsGroup); }
          thingsGroup = new THREE.Group();
          game.level.things.forEach(function (t) {
            var m = thingMesh(t, game);
            m.userData.thing = t;
            thingsGroup.add(m);
          });
          var sp = spawnMesh(game);
          sp.userData.spawn = true;
          thingsGroup.add(sp);
          scene.add(thingsGroup);
          render();
        }

        /* 預覽 */
        var boxGeo = new THREE.BoxGeometry(1, 1, 1);
        boxGeo.translate(0.5, 0.5, 0.5);
        var ghostMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false });
        var ghost = new THREE.Mesh(boxGeo, ghostMat);
        var edges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), new THREE.LineBasicMaterial({ color: 0xffffff }));
        ghost.add(edges);
        ghost.visible = false;
        ghost.renderOrder = 2;
        scene.add(ghost);
        function showGhost(x0, y, z0, w, d, color, opacity) {
          ghost.visible = true;
          ghost.position.set(x0 - 0.01, y - 0.01, z0 - 0.01);
          ghost.scale.set(w + 0.02, 1.02, d + 0.02);
          ghostMat.color.copy(App.gfx.color(color));
          ghostMat.opacity = opacity;
          render();
        }
        function hideGhost() { if (ghost.visible) { ghost.visible = false; render(); } coord.textContent = ''; coord.hidden = true; }

        /* 鏡頭 */
        var ctl = new THREE.OrbitControls(cam, canvas);
        ctl.mouseButtons = { LEFT: -1, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
        ctl.minDistance = 5; ctl.maxDistance = 70;
        ctl.maxPolarAngle = Math.PI * 0.48;
        ctl.addEventListener('change', render);
        st.track(ctl);
        function resetCam() {
          // 稍微偏左看：左下角有「跟著做」面板，關卡放在右邊空出來的地方比較好點。
          var M = Math.max(W, D), cx = W / 2 - M * 0.1;
          ctl.target.set(cx, 0, D / 2 + M * 0.05);
          cam.position.set(cx, M * 1.0, D / 2 + M * 0.95);
          ctl.update();
        }
        function orbitBy(angle) {
          var off = cam.position.clone().sub(ctl.target);
          off.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
          cam.position.copy(ctl.target).add(off);
          ctl.update();
        }
        function zoomBy(k) {
          var off = cam.position.clone().sub(ctl.target);
          var len = App.util.clamp(off.length() * k, ctl.minDistance, ctl.maxDistance);
          off.setLength(len);
          cam.position.copy(ctl.target).add(off);
          ctl.update();
        }

        /* 畫面上的提示與按鈕 */
        function flip(b) { b.classList.add('pl-flip'); return b; }
        var coord = el('div', { class: 'pl-coord', attrs: { 'aria-live': 'off' } });
        coord.hidden = true;
        var tips = el('div', { class: 'pl-tips' },
          el('span', null, el('b', { text: '左鍵' }), '蓋／放'),
          el('span', null, el('b', { text: '右鍵拖曳' }), '轉動'),
          el('span', null, el('b', { text: '滾輪' }), '遠近'),
          el('span', null, el('b', { text: '中鍵' }), '平移'));
        var camBar = el('div', { class: 'pl-cam' },
          flip(ui.iconButton({ icon: 'rotate', label: '往左轉', kind: 'soft', size: 'sm', onClick: function () { orbitBy(-Math.PI / 4); } })),
          ui.iconButton({ icon: 'rotate', label: '往右轉', kind: 'soft', size: 'sm', onClick: function () { orbitBy(Math.PI / 4); } }),
          ui.iconButton({ icon: 'zoom-in', label: '拉近', kind: 'soft', size: 'sm', onClick: function () { zoomBy(0.8); } }),
          ui.iconButton({ icon: 'zoom-out', label: '拉遠', kind: 'soft', size: 'sm', onClick: function () { zoomBy(1.25); } }),
          ui.iconButton({ icon: 'target', label: '回正', kind: 'soft', size: 'sm', onClick: resetCam }));
        wrap.appendChild(tips); wrap.appendChild(coord); wrap.appendChild(camBar);

        /* 點選 */
        var ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3();
        function setRay(e) {
          var r = canvas.getBoundingClientRect();
          ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
          ray.setFromCamera(ndc, cam);
        }
        function pick(e, withThings) {
          setRay(e);
          var targets = level ? level.children.slice() : [];
          targets.push(floor);
          if (withThings && thingsGroup) targets.push(thingsGroup);
          var hits = ray.intersectObjects(targets, true);
          for (var i = 0; i < hits.length; i++) {
            var h = hits[i], o = h.object;
            if (withThings && thingsGroup) {
              var a = o;
              while (a && a !== thingsGroup && !a.userData.thing && !a.userData.spawn) a = a.parent;
              if (a && a.userData.thing) return { type: 'thing', thing: a.userData.thing };
              if (a && a.userData.spawn) return { type: 'spawn' };
              if (a === thingsGroup) continue;
            }
            var p = h.point;
            if (o === floor) {
              var fx = Math.floor(p.x), fz = Math.floor(p.z);
              if (fx < 0 || fz < 0 || fx >= W || fz >= D) continue;
              return { type: 'floor', out: [fx, 0, fz] };
            }
            if (!h.face) continue;
            var n = h.face.normal;
            var c = [Math.floor(p.x - n.x * 0.5), Math.floor(p.y - n.y * 0.5), Math.floor(p.z - n.z * 0.5)];
            return { type: 'block', cell: c, out: [c[0] + Math.round(n.x), c[1] + Math.round(n.y), c[2] + Math.round(n.z)] };
          }
          return null;
        }
        function planeCell(e, y) {
          setRay(e);
          var pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
          if (!ray.ray.intersectPlane(pl, tmp)) return null;
          return [App.util.clamp(Math.floor(tmp.x), 0, W - 1), App.util.clamp(Math.floor(tmp.z), 0, D - 1)];
        }

        var drag = null;
        function showCoord(text) { coord.hidden = false; coord.textContent = text; }
        function rectGhost(d) {
          var x0 = Math.min(d.a[0], d.b[0]), x1 = Math.max(d.a[0], d.b[0]);
          var z0 = Math.min(d.a[1], d.b[1]), z1 = Math.max(d.a[1], d.b[1]);
          var w = x1 - x0 + 1, dd = z1 - z0 + 1;
          if (d.kind === 'block') showGhost(x0, d.y, z0, w, dd, B[tool.block].color, 0.5);
          else showGhost(x0, d.y, z0, w, dd, '#ff7a59', 0.4);
          showCoord(w * dd > 1 ? w + ' × ' + dd + ' ＝ ' + (w * dd) + ' 格（高度 ' + d.y + '）' : 'x ' + x0 + '・y ' + d.y + '・z ' + z0);
        }
        function hover(e) {
          if (drag) return;
          var h = pick(e, tool.kind === 'unthing');
          if (!h) { hideGhost(); return; }
          if (tool.kind === 'block') {
            var c = h.out;
            if (!c || !grid.inside(c[0], c[1], c[2])) { hideGhost(); return; }
            showGhost(c[0], c[1], c[2], 1, 1, B[tool.block].color, 0.5);
            showCoord('x ' + c[0] + '・y ' + c[1] + '・z ' + c[2]);
          } else if (tool.kind === 'erase') {
            if (h.type !== 'block') { hideGhost(); return; }
            showGhost(h.cell[0], h.cell[1], h.cell[2], 1, 1, '#ff7a59', 0.4);
            showCoord('擦掉 x ' + h.cell[0] + '・y ' + h.cell[1] + '・z ' + h.cell[2]);
          } else if (tool.kind === 'thing') {
            if (h.type !== 'block') { hideGhost(); if (h.type === 'floor') showCoord('物件要放在方塊上面'); return; }
            var p = abovePos(h.cell);
            if (!p) { hideGhost(); return; }
            var col = THING_TOOLS.filter(function (x) { return x.id === tool.thing; })[0].color;
            showGhost(p[0], p[1], p[2], 1, 1, col, 0.4);
            showCoord('x ' + p[0] + '・y ' + p[1] + '・z ' + p[2]);
          } else if (tool.kind === 'unthing') {
            var t = h.type === 'thing' ? h.thing : null;
            if (!t && h.type === 'block') { var q = abovePos(h.cell); t = q && thingAt(q); }
            if (!t) { hideGhost(); return; }
            showGhost(t.pos[0], t.pos[1], t.pos[2], 1, 1, '#ff7a59', 0.35);
            showCoord('拿走' + Engine.game.THINGS[t.type].name);
          }
        }
        function onDown(e) {
          if (e.button !== 0) return;
          canvas.focus({ preventScroll: true });
          var h = pick(e, tool.kind === 'unthing');
          if (!h) return;
          if (tool.kind === 'block') {
            var c = h.out;
            if (!grid.inside(c[0], c[1], c[2])) {
              if (c[1] >= grid.H) ui.toast('已經到最高了，不能再往上蓋', { kind: 'think' });
              return;
            }
            drag = { kind: 'block', y: c[1], a: [c[0], c[2]], b: [c[0], c[2]], planeY: c[1] };
          } else if (tool.kind === 'erase') {
            if (h.type !== 'block') return;
            drag = { kind: 'erase', y: h.cell[1], a: [h.cell[0], h.cell[2]], b: [h.cell[0], h.cell[2]], planeY: h.cell[1] + 1 };
          } else if (tool.kind === 'thing') {
            placeThing(h); hover(e);
            return;
          } else if (tool.kind === 'unthing') {
            removeThing(h); hover(e);
            return;
          }
          if (drag) {
            try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 沒有捕捉也能用 */ }
            rectGhost(drag);
          }
        }
        function onMove(e) {
          if (!drag) { if (e.buttons === 0) hover(e); return; }
          var c = planeCell(e, drag.planeY);
          if (c && (c[0] !== drag.b[0] || c[1] !== drag.b[1])) { drag.b = c; rectGhost(drag); }
        }
        function onUp(e) {
          if (!drag || e.button !== 0) return;
          var d = drag;
          drag = null;
          fillRect(d);
          hover(e);
        }
        function onCancel() { drag = null; hideGhost(); }
        canvas.addEventListener('pointerdown', onDown);
        canvas.addEventListener('pointermove', onMove);
        canvas.addEventListener('pointerup', onUp);
        canvas.addEventListener('pointercancel', onCancel);
        canvas.addEventListener('pointerleave', function () { if (!drag) hideGhost(); });

        // 只在畫面有變的時候畫，軟體繪圖或舊電腦也不會一直忙。
        var rq = 0;
        function render() {
          if (rq) return;
          rq = requestAnimationFrame(function () { rq = 0; st.render(); });
        }
        st.onResize(function () { render(); });

        rebuildLevel();
        rebuildThings();
        resetCam();
        return {
          st: st, ctl: ctl,
          rebuildLevel: rebuildLevel, rebuildThings: rebuildThings,
          hoverHide: hideGhost,
          project: function (x, y, z) {
            var v = new THREE.Vector3(x, y, z).project(cam), r = canvas.getBoundingClientRect();
            return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
          },
          cancelDrag: onCancel,
          dispose: function () {
            cancelAnimationFrame(rq); rq = 0;
            boxGeo.dispose();
            st.dispose();
          }
        };
      }

      /* ───────── 探測模式 ───────── */
      function startScout() {
        if (mode !== 'edit' || !game) return;
        Engine.level.encode(game, grid);
        saveSoon.cancel();
        App.kit.saveGame(game);
        disposeEditor();
        mode = 'scout';
        shell.el.classList.add('is-scouting');
        shell.main.textContent = '';
        var bar = el('div', { class: 'pl-scout' },
          el('span', { class: 'pl-scout__ic' }, ui.icon('eye', 20)),
          el('span', { class: 'pl-scout__text' }, '探測中：按 ', el('kbd', { text: 'Esc' }), ' 或「回到建造」回來'),
          ui.button({ label: '回到建造', icon: 'brush', size: 'sm', onClick: function () { stopScout(); } }));
        var host = el('div', { class: 'pl-scout-view' });
        shell.main.appendChild(el('div', { class: 'pl-scout-wrap' }, bar, host));
        view = App.kit.gameView(host, game, { mode: 'scout', onEvent: function (evt) {
          if (evt === 'win') App.markStep(Z, 'scout');
        } });
        // 走了 10 秒以上或碰到終點，就算探測過了
        scoutTimer = setInterval(scoutCheck, 400);
        App.track('level.scout');
        syncTop(); status();
      }
      function stopScout() {
        if (mode !== 'scout') return;
        disposeView();
        startEditor();
      }

      /* ───────── 鍵盤 ───────── */
      function onKey(e) {
        var ae = document.activeElement;
        if (ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
        if (ae && ae.isContentEditable) return;
        if (ui.openModals && ui.openModals()) return;
        if (mode === 'scout' && e.key === 'Escape') { e.preventDefault(); stopScout(); return; }
        if (mode !== 'edit') return;
        if (e.key === 'Escape' && ed) { ed.cancelDrag(); return; }
        if (!(e.ctrlKey || e.metaKey)) return;
        var k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); }
        else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); doRedo(); }
      }
      window.addEventListener('keydown', onKey);

      /* ───────── 進場 ───────── */
      var cur = App.kit.currentGame();
      if (cur && cur.template !== 'demo') {
        game = cur;
        App.markStep(Z, 'template');
        enterEdit();
      } else {
        showPicker(false);
      }

      return function () {
        closed = true;
        window.removeEventListener('keydown', onKey);
        saveSoon.cancel();
        reportSoon.cancel();
        if (game && grid) {
          Engine.level.encode(game, grid);
          App.kit.saveGame(game, { now: true });
        }
        disposeEditor();
        disposeView();
        shell.dispose();
      };
    }
  });
})();
