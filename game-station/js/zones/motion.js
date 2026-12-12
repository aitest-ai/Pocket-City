/* zones/motion.js — 擁有者：zones-code（第 4 艙；也放第 4～6 艙共用的「程式實驗室」App.codeLab）
 * 程式實驗室：左邊 Blockly、右邊試玩，中間可以拖曳調整比例；右側工具欄放說明、積木小抄、嗶波的建議。
 * 動力實驗室：主角改成聽積木移動（controls = 'blocks'），學「事件」與「順序」。
 * 步驟判斷一律用 Engine.compile 的腳本，不比對 Blockly 的 xml。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;

  /* ───────── 腳本工具（三艙共用） ───────── */
  function compile(json) { return json ? Engine.compile(json) : { scripts: [], orphans: 0, count: 0 }; }

  // 走過一串指令（含 如果／重複 裡面），fn(stmt, conds)；conds 是外層「如果」的條件清單。
  function walk(list, fn, conds) {
    conds = conds || [];
    (list || []).forEach(function (s) {
      fn(s, conds);
      if (s.body) walk(s.body, fn, s.cond ? conds.concat([s.cond]) : conds);
      if (s.els) walk(s.els, fn, s.cond ? conds.concat([s.cond]) : conds);
    });
  }
  // 條件式裡有沒有某種東西（例如 op 'near'，或比較 lives）
  function condHas(c, test) {
    if (!c) return false;
    if (test(c)) return true;
    return c.op === 'and' && (condHas(c.a, test) || condHas(c.b, test));
  }
  function someStmt(scripts, test) {
    var hit = false;
    scripts.forEach(function (sc) { walk(sc.body, function (s, conds) { if (!hit && test(s, conds, sc)) hit = true; }); });
    return hit;
  }
  function isKeyScript(sc) { return sc.event === 'hold' || sc.event === 'press'; }

  /* ───────── 積木的文字示意（小抄與食譜） ───────── */
  // lines: [{ cat, text, d: 縮排層數 }]；看起來像一小疊積木，但只是說明，不能拖。
  function snippet(lines) {
    var C = Engine.script.CATS;
    return el('div', { class: 'cl-snip', attrs: { role: 'img', 'aria-label': lines.map(function (l) { return l.text; }).join('，') } },
      lines.map(function (l) {
        return el('div', { class: ['cl-pill', 'cl-pill--' + l.cat, l.hat && 'is-hat'], style: { '--c': (C[l.cat] || C.action).colour, marginLeft: ((l.d || 0) * 16) + 'px' }, text: l.text });
      }));
  }
  function cheatList(items) {
    return el('div', { class: 'cl-cheat' }, items.map(function (it) {
      return el('div', { class: 'cl-cheat__item' }, snippet(it.lines), it.text ? el('p', { class: 'cl-cheat__text', text: it.text }) : null);
    }));
  }

  /* ───────── 程式實驗室 ───────── */
  var split = 0.5;   // 積木區佔的比例；三艙共用，同一次使用中記住

  // cfg: { zone, unlock, game, intro(lab), side(lab), starter(lab) → BlocklyJSON, startHint, check(lab),
  //        onEvent(evt, data, lab), onProgram(lab, target), analysis(item, lab) → bool, cleanup(lab) }
  function open(root, ctx, cfg) {
    var shell = ui.zoneShell(root, { zone: cfg.zone, onExit: ctx.exit });
    shell.el.classList.add('cl-shell');
    var game = App.kit.currentGame();
    if (!game) {
      App.kit.needGame(shell.main, '先到登艦艙做出你的遊戲，再來這裡寫程式。');
      return function () { shell.dispose(); };
    }

    var alive = true;
    var lab = {
      zone: cfg.zone, game: game, shell: shell, editor: null, target: 'hero', unlock: cfg.unlock,
      started: null, playedOnce: false,
      modals: []   // 這一艙開的對話框；離開時一起關掉，不留在下一個畫面
    };

    /* 版面 */
    var codeHead = el('div', { class: 'cl-head' });
    var blocksBox = el('div', { class: 'blocks-view' });
    var loading = el('div', { class: 'cl-loading', text: '積木正在搬進來……' });
    var codePane = el('section', { class: 'cl-code', attrs: { 'aria-label': '積木程式' } },
      codeHead, el('div', { class: 'cl-blocks' }, blocksBox, loading));
    var drag = el('div', { class: 'cl-drag', attrs: { role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': '拖曳調整積木區和試玩區的大小' } }, el('span'));
    var playHead = el('div', { class: 'cl-head cl-head--play' });
    var stageBox = el('div', { class: 'cl-stage' });
    var playPane = el('section', { class: 'cl-play', attrs: { 'aria-label': '試玩' } }, playHead, stageBox);
    var wrap = el('div', { class: 'cl' }, codePane, drag, playPane);
    shell.main.appendChild(wrap);
    lab.codeHead = codeHead; lab.playHead = playHead; lab.playPane = playPane; lab.stageBox = stageBox;

    function applySplit() { wrap.style.setProperty('--cl-l', (split * 100).toFixed(1) + '%'); }
    applySplit();
    (function () {
      var dragging = false;
      drag.addEventListener('pointerdown', function (e) { dragging = true; drag.setPointerCapture(e.pointerId); wrap.classList.add('is-dragging'); });
      drag.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var r = wrap.getBoundingClientRect();
        split = App.util.clamp((e.clientX - r.left) / r.width, 0.3, 0.72);
        applySplit();
      });
      function stop() { dragging = false; wrap.classList.remove('is-dragging'); }
      drag.addEventListener('pointerup', stop);
      drag.addEventListener('pointercancel', stop);
      drag.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        split = App.util.clamp(split + (e.key === 'ArrowLeft' ? -0.04 : 0.04), 0.3, 0.72);
        applySplit();
      });
    })();

    // 寬螢幕時把「跟著做」放進工具欄最上面，才不會蓋住積木區
    var mq = window.matchMedia('(min-width: 1100px)');
    function placeGuide() {
      if (mq.matches) shell.side.insertBefore(shell.guide.el, shell.side.firstChild);
      else shell.el.appendChild(shell.guide.el);
    }
    mq.addEventListener('change', placeGuide);

    /* 試玩 */
    var view = App.kit.gameView(stageBox, game, {
      title: true, bar: false,
      onEvent: function (evt, data) {
        if (evt === 'start') {
          var h = view && view.rt.hero();
          lab.started = h ? { x: h.x, z: h.z } : null;
          lab.playedOnce = true;
        }
        if (cfg.onEvent && evt !== 'var' && evt !== 'script') cfg.onEvent(evt, data, lab);
      }
    });
    lab.view = view;
    view.rt.on('script', function (id) { if (lab.editor) lab.editor.flash(id); });
    lab.play = function () {
      if (view.rt.state.status === 'playing') view.restart(); else view.play();
      view.rt.focus();
    };
    var playBtn = ui.button({ label: '試玩', icon: 'play', kind: 'primary', size: 'sm', onClick: function () { lab.play(); } });
    playBtn.classList.add('cl-playbtn');
    playHead.appendChild(el('div', { class: 'cl-head__title' }, ui.icon('gamepad', 20), el('span', { text: '試玩' })));
    playHead.appendChild(el('span', { class: 'cl-head__hint', text: '點一下畫面，再按鍵盤' }));
    lab.playTools = el('div', { class: 'cl-head__tools' },
      playBtn,
      ui.iconButton({ icon: 'reset', label: '重來', size: 'sm', onClick: function () { view.restart(); view.rt.focus(); } }));
    playHead.appendChild(lab.playTools);

    /* 程式的存取（主角或某一種生物） */
    lab.programOf = function (t) {
      if (t === 'hero' || !t) return game.program;
      return game.kinds[t] ? game.kinds[t].program : null;
    };
    lab.setProgram = function (t, json) {
      if (t === 'hero') game.program = json;
      else if (game.kinds[t]) game.kinds[t].program = json;
    };
    lab.scripts = function (t) { return compile(lab.programOf(t)).scripts; };
    lab.kindScripts = function () {
      return Object.keys(game.kinds).map(function (k) { return { id: k, kind: game.kinds[k], scripts: lab.scripts(k) }; });
    };

    var saveSoon = App.util.debounce(function () { if (alive) App.kit.saveGame(game); }, 400);
    lab.save = function (now) {
      if (now) { saveSoon.cancel(); App.kit.saveGame(game, { now: true }); } else saveSoon();
    };
    // 遊戲資料改了：存檔、重新載入試玩（不自動開始）、更新建議與步驟
    lab.changed = function () {
      lab.save();
      view.reload(game);
      lab.refresh();
    };

    var lastCompiled = {};
    function onBlocks(json) {
      if (!alive) return;
      var t = lab.target;
      lab.setProgram(t, json);
      lab.save();
      var c = JSON.stringify(Engine.compile(json).scripts);
      if (c !== lastCompiled[t]) {
        lastCompiled[t] = c;
        view.reload(game);
        if (cfg.onProgram) cfg.onProgram(lab, t);
      }
      lab.refresh();
    }

    function mount() {
      if (!alive) return;
      var t = lab.target;
      lab.editor = Engine.blocks.mount(blocksBox, {
        target: t === 'hero' ? 'hero' : 'creature', unlock: cfg.unlock,
        value: lab.programOf(t), onChange: onBlocks
      });
      lastCompiled[t] = JSON.stringify(compile(lab.programOf(t)).scripts);
      // 預設縮放偏小；國小生的手需要大一點的積木
      var ws = lab.editor.workspace;
      if (!App.state.settings.bigText) ws.setScale(0.8);
      // 縮放是以中心為準，原本的積木會被推到工具箱底下；捲回左上角
      if (ws.getTopBlocks(false).length) {
        var bb = ws.getBlocksBoundingBox();
        ws.scroll(24 - bb.left * ws.scale, 20 - bb.top * ws.scale);
      }
    }
    // 換編輯對象：先把目前的存起來，再整個重新掛一次（工具箱也會跟著換）
    lab.setTarget = function (t) {
      if (t !== 'hero' && !game.kinds[t]) t = 'hero';
      if (lab.editor) {
        lab.setProgram(lab.target, lab.editor.save());
        lab.editor.dispose();
        lab.editor = null;
      }
      lab.target = t;
      lab.save();
      if (window.Blockly && Engine.blocks) mount();
      lab.refresh();
    };

    App.need('blockly').then(function () {
      if (!alive) return;
      loading.remove();
      mount();
      lab.refresh();
    }).catch(function (e) {
      console.warn('[codeLab] 積木載入不了', e);
      loading.textContent = '積木暫時載入不了。重新整理一次試試看。';
    });

    /* 給我一個開頭 */
    shell.addTool(ui.button({ label: '給我一個開頭', icon: 'wand', kind: 'soft', onClick: function () {
      if (!lab.editor) return;
      ui.confirm({ title: '給你一個開頭', text: '要放入一小段範例積木嗎？它會放在你的積木旁邊，原本的積木都還在。', yes: '放進來', no: '先不要' }).then(function (ok) {
        if (!ok || !alive || !lab.editor || !cfg.starter) return;
        var json = cfg.starter(lab);
        var ws = lab.editor.workspace;
        var box = ws.getTopBlocks(false).length ? ws.getBlocksBoundingBox() : null;
        var x = box ? box.right + 40 : 30, y = box ? box.top : 30;
        var first = null;
        json.blocks.blocks.forEach(function (b, i) {
          b.x = x; b.y = y + i * 120;
          var made = Blockly.serialization.blocks.append(b, ws);
          if (!first) first = made;
        });
        if (first && ws.centerOnBlock) ws.centerOnBlock(first.id);
        App.track('codelab.starter');
        if (cfg.startHint) ui.toast(cfg.startHint(lab), { icon: 'bulb', ms: 4200 });
      });
    } }));

    /* 工具欄 */
    var analysisBody = el('div');
    lab.analysisPanel = ui.panel({ title: '嗶波的建議', icon: 'robot', body: analysisBody });
    var refreshSoon = App.util.debounce(function () {
      if (!alive) return;
      var items = Engine.analyze(game).items.filter(function (it) { return cfg.analysis ? cfg.analysis(it, lab) : true; });
      if (lab.target !== 'hero' && game.kinds[lab.target]) {
        var c = compile(lab.programOf(lab.target));
        if (c.orphans) items.push({ kind: 'tip', id: 'k-orphans', text: '有 ' + c.orphans + ' 塊積木沒有接在「當…」積木下面，它們不會執行。' });
        if (!c.scripts.length) items.unshift({ kind: 'think', id: 'k-empty', text: '「' + game.kinds[lab.target].name + '」還沒有程式。先拉一個「當遊戲開始」。' });
      }
      analysisBody.textContent = '';
      analysisBody.appendChild(ui.analysis(items));
    }, 300);
    lab.refresh = function () {
      if (!alive) return;
      refreshSoon();
      if (cfg.check) cfg.check(lab);
    };

    if (cfg.side) cfg.side(lab);
    shell.side.appendChild(lab.analysisPanel);
    placeGuide();

    // 定時檢查：有些步驟要看遊戲裡真的發生了什麼（例如主角真的走動了）
    var poll = setInterval(function () { if (alive && cfg.poll) cfg.poll(lab); }, 300);

    if (cfg.intro) cfg.intro(lab);
    lab.refresh();
    App.codeLab.active = lab;   // 給整合測試與老師除錯看現在的實驗室；離開時清掉
    shell.setStatus('');

    return function () {
      alive = false;
      if (App.codeLab.active === lab) App.codeLab.active = null;
      clearInterval(poll);
      mq.removeEventListener('change', placeGuide);
      if (lab.editor) {
        lab.setProgram(lab.target, lab.editor.save());
        lab.editor.dispose();
        lab.editor = null;
      }
      lab.modals.forEach(function (m) { m.close(); });
      refreshSoon.cancel();
      saveSoon.cancel();
      if (cfg.cleanup) cfg.cleanup(lab);
      App.kit.saveGame(game, { now: true });
      shell.dispose();
    };
  }

  // 說明卡（第一次進來切換模式用）：不是錯誤訊息，是「接下來要做什麼」。
  function introCard(o) {
    return ui.modal({
      title: o.title, icon: o.icon || 'robot', dismissable: false,
      body: [el('div', { class: 'cl-intro' },
        el('div', { class: 'cl-intro__bot' }, ui.icon('robot', 40)),
        el('div', null, o.lines.map(function (t) { return el('p', { text: t }); })))],
      actions: [{ label: o.yes || '好，我來寫', kind: 'primary', onClick: function (close) { close(); o.onYes(); } }]
    });
  }

  App.codeLab = {
    open: open, compile: compile, walk: walk, condHas: condHas, someStmt: someStmt, isKeyScript: isKeyScript,
    snippet: snippet, cheatList: cheatList, introCard: introCard
  };

  /* ───────── 第 4 艙：動力實驗室 ───────── */
  var Z = 'motion';
  var DIR_NAME = { f: '前', b: '後', l: '左', r: '右' };

  function check(lab) {
    var sc = lab.scripts('hero');
    var keys = sc.filter(isKeyScript);
    if (keys.length) App.markStep(Z, 'event');
    var dirs = {};
    var moved = false, jumped = false, tuned = false;
    keys.forEach(function (k) {
      walk(k.body, function (s) {
        if (s.op === 'move') { moved = true; dirs[s.dir] = 1; if (s.speed !== 4) tuned = true; }
        if (s.op === 'jump') { jumped = true; if (s.power !== 8) tuned = true; }
      });
    });
    if (moved) App.markStep(Z, 'move');
    if (dirs.f && dirs.b && dirs.l && dirs.r) App.markStep(Z, 'four');
    if (jumped) App.markStep(Z, 'jump');
    if (tuned) App.markStep(Z, 'tune');
    if (lab.dirsText) {
      lab.dirsText.textContent = moved
        ? '現在會走：' + ['f', 'b', 'l', 'r'].filter(function (d) { return dirs[d]; }).map(function (d) { return DIR_NAME[d]; }).join('、') + (jumped ? '，也會跳' : '')
        : (jumped ? '主角現在會跳，還不會走。' : '主角現在還不會動。');
    }
  }

  App.registerZone(Z, {
    open: function (root, ctx) {
      return open(root, ctx, {
        zone: Z, unlock: 4,
        intro: function (lab) {
          if (lab.game.settings.controls === 'blocks') return;
          lab.modals.push(introCard({
            title: '主角要聽你的話', icon: 'bolt',
            lines: ['從現在起，主角要聽你的積木才會動。', '用「當按住 → 鍵」接上「往右走」，主角就會往右走。四個方向和跳躍，都由你來寫。'],
            onYes: function () {
              lab.game.settings.controls = 'blocks';
              if (lab.ctlToggle) lab.ctlToggle.set(false);
              lab.changed();
              ui.toast('主角現在聽積木的了', { kind: 'good' });
            }
          }));
        },
        side: function (lab) {
          var g = lab.game;
          lab.dirsText = el('p', { class: 'cl-status', attrs: { 'aria-live': 'polite' } });
          lab.ctlToggle = ui.toggle({
            label: '先讓主角用原本的方式動（暫時）', value: g.settings.controls !== 'blocks',
            hint: '打開時，方向鍵直接控制主角，你的積木不管移動。寫好積木記得關掉。',
            onChange: function (v) {
              g.settings.controls = v ? 'auto' : 'blocks';
              lab.changed();
              ui.toast(v ? '暫時用方向鍵直接控制主角' : '主角回來聽你的積木了');
            }
          });
          lab.shell.side.appendChild(ui.panel({ title: '動力實驗室', icon: 'bolt', body: [
            el('p', { class: 'cl-lead', text: '遊戲裡發生一件事（按下按鍵），主角就做一個動作。這叫做「事件」。' }),
            lab.dirsText, lab.ctlToggle.el
          ] }));
          lab.shell.side.appendChild(ui.panel({ title: '積木小抄', icon: 'blocks', body: [cheatList([
            { lines: [{ cat: 'event', hat: true, text: '當按住 → 鍵' }, { cat: 'action', d: 1, text: '往 右 走，速度 4' }], text: '按著按鍵的時候，主角一直走。' },
            { lines: [{ cat: 'event', hat: true, text: '當按一下 空白鍵 鍵' }, { cat: 'action', d: 1, text: '跳起來，力量 8' }], text: '按一下跳一次。站在地上才跳得起來。' },
            { lines: [{ cat: 'event', hat: true, text: '當遊戲開始' }, { cat: 'action', d: 1, text: '說 你好！' }], text: '按下試玩時做一次：頭上出現對話框。' }
          ]), el('p', { class: 'ctl__hint', text: '數字越大，走得越快、跳得越高。點一下積木上的數字就能改。' })] }));
        },
        starter: function () {
          return Engine.blocks.build([{ hat: 'sg_key_hold', fields: { KEY: 'right' }, body: [{ type: 'sg_move', fields: { DIR: 'r', SPEED: 4 } }] }]);
        },
        startHint: function () { return '放好了。按住 → 鍵主角會往右走。另外三個方向，你來寫寫看。'; },
        check: check,
        poll: function (lab) {
          var rt = lab.view.rt;
          if (!lab.started || rt.state.status !== 'playing' || lab.game.settings.controls !== 'blocks') return;
          var h = rt.hero();
          if (Math.hypot(h.x - lab.started.x, h.z - lab.started.z) > 1) App.markStep(Z, 'test');
        },
        analysis: function (it) { return /^(no-move|four-dirs|dirs|no-jump|orphans)$/.test(it.id); }
      });
    }
  });
})();
