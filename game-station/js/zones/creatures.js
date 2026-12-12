/* zones/creatures.js — 擁有者：zones-code（第 6 艙）
 * 生物艙：建立生物種類（game.kinds）、在俯視地圖上放進關卡、用積木寫生物的行為。
 * 主角程式也能在這裡改（第 6 艙的積木：重複、偵測）。版面用 App.codeLab（在 motion.js）。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;
  var Z = 'creatures';
  var L = App.codeLab;
  var MAX_KINDS = 12, MAX_CREATURES = 30;
  var BUILTIN = [{ id: 'builtin:slime', name: '果凍怪' }, { id: 'builtin:robot', name: '機器人' }, { id: 'builtin:bird', name: '小鳥' }];
  var ROLE = { enemy: { name: '對手', color: '#ff7a59' }, friend: { name: '朋友', color: '#3ecfa4' } };

  /* 模型縮圖（同一次使用中快取） */
  var thumbs = {};
  function modelChoices() {
    var list = BUILTIN.slice();
    App.models.list().forEach(function (m) { if (m.kind === 'creature') list.push({ id: m.id, name: m.name || '我的生物' }); });
    return list;
  }
  function thumbImg(id) {
    var img = el('img', { class: 'cr-thumb', alt: '' });
    if (thumbs[id]) { img.src = thumbs[id]; return img; }
    var p = id.indexOf('builtin:') === 0 ? Promise.resolve(null) : App.blobs.get('thumb:' + id);
    p.then(function (url) { return url || Engine.voxel.thumb(Engine.voxel.resolve(id, 'slime'), 96); })
      .then(function (url) { thumbs[id] = url; img.src = url; });
    return img;
  }
  function creatures(game) { return game.level.things.filter(function (t) { return t.type === 'creature'; }); }

  /* 步驟 */
  function check(lab) {
    var g = lab.game;
    var ks = lab.kindScripts();
    if (ks.length) App.markStep(Z, 'make');
    if (creatures(g).length) App.markStep(Z, 'place');
    var patrol = ks.some(function (k) {
      return L.someStmt(k.scripts, function (s) {
        if (s.op !== 'forever') return false;
        var w = false, t = false;
        L.walk(s.body, function (x) { if (x.op === 'walk') w = true; if (x.op === 'turn') t = true; });
        return w && t;
      });
    });
    if (patrol) App.markStep(Z, 'patrol');
    var react = ks.some(function (k) {
      return L.someStmt(k.scripts, function (s) {
        if (s.op === 'chase' || s.op === 'flee' || s.op === 'face_hero') return true;
        return !!s.cond && L.condHas(s.cond, function (c) { return c.op === 'near'; });
      });
    });
    if (react) App.markStep(Z, 'react');
    var friend = ks.some(function (k) { return k.kind.role === 'friend' && L.someStmt(k.scripts, function (s) { return s.op === 'say'; }); });
    if (friend) App.markStep(Z, 'friend');
  }
  // 試玩過（關卡裡有生物）之後，又改了速度、數量或程式 → 調整難度
  function tuned(lab) {
    if (lab.playedWithCreatures) App.markStep(Z, 'balance');
  }

  /* 新增／修改生物的對話框 */
  function kindDialog(lab, id) {
    var g = lab.game;
    var old = id ? g.kinds[id] : null;
    var data = old ? { name: old.name, role: old.role, model: old.model, speed: old.speed }
      : { name: '', role: 'enemy', model: 'builtin:slime', speed: 2 };
    var name = ui.field({ label: '名字', value: data.name, placeholder: '例如：果凍怪', maxLength: 12 });
    var role = ui.segmented({ label: '牠是', value: data.role, options: [{ id: 'enemy', label: '對手', icon: 'alien' }, { id: 'friend', label: '朋友', icon: 'heart' }], onChange: function (v) { data.role = v; } });
    var models = el('div', { class: 'cr-models', attrs: { role: 'radiogroup', 'aria-label': '模型' } });
    var btns = {};
    modelChoices().forEach(function (m) {
      var b = el('button', { type: 'button', class: 'cr-model', attrs: { role: 'radio', 'aria-checked': String(m.id === data.model), 'aria-label': m.name } },
        thumbImg(m.id), el('span', { text: m.name }));
      b.addEventListener('click', function () {
        data.model = m.id;
        Object.keys(btns).forEach(function (k) { btns[k].setAttribute('aria-checked', String(k === m.id)); });
        ui.sfx('tap');
      });
      btns[m.id] = b;
      models.appendChild(b);
    });
    var speed = ui.slider({ label: '速度', min: 0.5, max: 10, step: 0.5, value: data.speed, unit: ' 格/秒', onInput: function (v) { data.speed = v; } });
    lab.modals.push(ui.modal({
      title: old ? '修改生物' : '新生物', icon: 'alien', wide: true,
      body: [el('div', { class: 'cr-form' },
        el('div', { class: 'cr-form__col' }, name.el, role.el, speed.el,
          el('p', { class: 'ctl__hint', text: '對手碰到主角會有危險；朋友可以說話給主角提示。' })),
        el('div', { class: 'cr-form__col' }, el('div', { class: 'ctl__label', text: '模型' }), models,
          el('p', { class: 'ctl__hint', text: '想要自己的造型？到造型工坊做一個「生物」模型。' })))],
      actions: [
        { label: '先不要', kind: 'ghost' },
        { label: old ? '改好了' : '建立', kind: 'primary', onClick: function (close) {
          var n = name.get().trim() || (data.role === 'friend' ? '小幫手' : '小怪獸');
          if (old) {
            var speedChanged = old.speed !== data.speed;
            old.name = n; old.role = data.role; old.model = data.model; old.speed = data.speed;
            if (speedChanged) tuned(lab);
          } else {
            var k = App.util.uid('k');
            g.kinds[k] = { name: n, role: data.role, model: data.model, speed: data.speed, program: null };
            lab.selKind = k;
            App.track('creature.kind');
          }
          close();
          lab.changed();
          lab.renderKinds();
          if (!old) ui.toast('做好「' + n + '」了。到「放生物」地圖把牠放進關卡吧', { kind: 'good', ms: 3600 });
        } }
      ]
    }));
  }

  function removeKind(lab, id) {
    var g = lab.game, kd = g.kinds[id];
    if (!kd) return;
    var n = creatures(g).filter(function (t) { return t.kind === id; }).length;
    ui.confirm({ title: '刪掉「' + kd.name + '」？', text: n ? '關卡裡的 ' + n + ' 隻也會一起拿掉，牠的程式也會不見。' : '牠的程式也會一起不見。', yes: '刪掉', no: '留著', danger: true }).then(function (ok) {
      if (!ok) return;
      delete g.kinds[id];
      g.level.things = g.level.things.filter(function (t) { return !(t.type === 'creature' && t.kind === id); });
      if (lab.selKind === id) lab.selKind = null;
      if (lab.target === id) lab.setTarget('hero');
      lab.changed();
      lab.renderKinds();
      tuned(lab);
    });
  }

  /* 俯視地圖：依每一格最高的方塊上色，點一下放生物，再點一下拿掉 */
  function mapView(lab) {
    var g = lab.game;
    var canvas = el('canvas', { class: 'cr-map__canvas', attrs: { 'aria-label': '關卡俯視地圖：點一下格子放生物' } });
    var chips = el('div', { class: 'cr-chips', attrs: { role: 'radiogroup', 'aria-label': '要放哪一種生物' } });
    var note = el('p', { class: 'cr-map__note', attrs: { 'aria-live': 'polite' } });
    var box = el('div', { class: 'cr-map' },
      el('div', { class: 'cr-map__top' }, el('strong', { text: '要放：' }), chips),
      el('div', { class: 'cr-map__body' }, canvas),
      el('div', { class: 'cr-legend' },
        el('span', null, el('i', { class: 'cr-dot cr-dot--spawn' }), '起點'),
        el('span', null, el('i', { class: 'cr-dot cr-dot--goal' }), '終點'),
        el('span', null, el('i', { class: 'cr-dot cr-dot--gem' }), '寶物'),
        el('span', null, el('i', { class: 'cr-dot cr-dot--enemy' }), '對手'),
        el('span', null, el('i', { class: 'cr-dot cr-dot--friend' }), '朋友'),
        el('span', { class: 'cr-legend__hint', text: '顏色越亮的地方越高' })),
      note);
    var cell = 20, grid = null;

    function renderChips() {
      chips.textContent = '';
      var ids = Object.keys(g.kinds);
      if (lab.selKind && !g.kinds[lab.selKind]) lab.selKind = null;
      if (!lab.selKind && ids.length) lab.selKind = ids[0];
      if (!ids.length) chips.appendChild(el('span', { class: 'ctl__hint', text: '先在右邊按「新生物」做一種生物。' }));
      ids.forEach(function (k) {
        var kd = g.kinds[k];
        var b = el('button', { type: 'button', class: 'cr-chip', style: { '--c': ROLE[kd.role].color }, attrs: { role: 'radio', 'aria-checked': String(k === lab.selKind) } },
          thumbImg(kd.model), el('span', { text: kd.name }));
        b.addEventListener('click', function () { lab.selKind = k; ui.sfx('tap'); renderChips(); });
        chips.appendChild(b);
      });
      note.textContent = ids.length ? '點一下格子放下「' + (g.kinds[lab.selKind] || {}).name + '」，點已經放好的生物就會拿掉。' : '';
    }

    function draw() {
      grid = Engine.level.decode(g);
      var W = grid.W, D = grid.D;
      var body = canvas.parentNode;
      var avail = Math.max(120, Math.min(body.clientWidth - 8, body.clientHeight - 8));
      cell = Math.max(8, Math.floor(avail / Math.max(W, D)));
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * cell * dpr; canvas.height = D * cell * dpr;
      canvas.style.width = (W * cell) + 'px'; canvas.style.height = (D * cell) + 'px';
      var c = canvas.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = '#1d2551'; c.fillRect(0, 0, W * cell, D * cell);
      var B = Engine.game.BLOCKS;
      for (var z = 0; z < D; z++) for (var x = 0; x < W; x++) {
        var top = grid.top(x, z);
        if (top < 0) continue;
        var b = B[grid.get(x, top - 1, z)] || B[3];
        c.fillStyle = b.color;
        c.fillRect(x * cell, z * cell, cell, cell);
        // 越高越亮、越低越暗，看得出高低
        var k = (top - 1) / Math.max(1, grid.H - 1);
        c.fillStyle = k > 0.15 ? 'rgba(255,255,255,' + Math.min(0.45, (k - 0.15) * 0.9).toFixed(2) + ')' : 'rgba(20,26,58,' + (0.25 - k).toFixed(2) + ')';
        c.fillRect(x * cell, z * cell, cell, cell);
      }
      c.strokeStyle = 'rgba(27,32,64,.18)'; c.lineWidth = 1;
      for (var i = 0; i <= W; i++) { c.beginPath(); c.moveTo(i * cell + 0.5, 0); c.lineTo(i * cell + 0.5, D * cell); c.stroke(); }
      for (var j = 0; j <= D; j++) { c.beginPath(); c.moveTo(0, j * cell + 0.5); c.lineTo(W * cell, j * cell + 0.5); c.stroke(); }
      function dot(x, z, color, r, label) {
        var cx = x * cell + cell / 2, cz = z * cell + cell / 2;
        c.beginPath(); c.arc(cx, cz, cell * r, 0, Math.PI * 2);
        c.fillStyle = color; c.fill();
        c.lineWidth = 2; c.strokeStyle = '#1b2040'; c.stroke();
        if (label && cell >= 16) {
          c.fillStyle = '#1b2040'; c.font = Math.round(cell * 0.5) + 'px Huninn, sans-serif';
          c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, cx, cz + 1);
        }
      }
      function diamond(x, z, color) {
        var cx = x * cell + cell / 2, cz = z * cell + cell / 2, r = cell * 0.32;
        c.beginPath(); c.moveTo(cx, cz - r); c.lineTo(cx + r, cz); c.lineTo(cx, cz + r); c.lineTo(cx - r, cz); c.closePath();
        c.fillStyle = color; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#1b2040'; c.stroke();
      }
      g.level.things.forEach(function (t) {
        if (t.type === 'gem') diamond(t.pos[0], t.pos[2], '#ffc93c');
        else if (t.type === 'goal') dot(t.pos[0], t.pos[2], '#3ecfa4', 0.4, '終');
      });
      dot(g.level.spawn[0], g.level.spawn[2], '#ff7a59', 0.4, '起');
      creatures(g).forEach(function (t) {
        var kd = g.kinds[t.kind];
        if (kd) dot(t.pos[0], t.pos[2], ROLE[kd.role].color, 0.36, kd.name.slice(0, 1));
      });
    }

    canvas.addEventListener('click', function (e) {
      if (!grid) return;
      var r = canvas.getBoundingClientRect();
      var x = Math.floor((e.clientX - r.left) / cell), z = Math.floor((e.clientY - r.top) / cell);
      if (x < 0 || z < 0 || x >= grid.W || z >= grid.D) return;
      var here = creatures(g).filter(function (t) { return t.pos[0] === x && t.pos[2] === z; });
      if (here.length) {
        g.level.things = g.level.things.filter(function (t) { return here.indexOf(t) < 0; });
        ui.sfx('pop');
        note.textContent = '拿掉了一隻。';
      } else {
        if (!lab.selKind || !g.kinds[lab.selKind]) { ui.toast('先做一種生物，才能放進關卡', { kind: 'think' }); return; }
        var top = grid.top(x, z);
        if (top < 0 || top >= grid.H) { ui.toast('這裡沒有地面可以站', { kind: 'think' }); return; }
        var under = Engine.game.BLOCKS[grid.get(x, top - 1, z)];
        if (under && under.hazard) { ui.toast('熔岩上面站不住，換一個地方', { kind: 'think' }); return; }
        var sp = g.level.spawn;
        if (x === sp[0] && z === sp[2]) { ui.toast('起點要留給主角', { kind: 'think' }); return; }
        if (creatures(g).length >= MAX_CREATURES) { ui.toast('關卡裡的生物已經很多了', { kind: 'think' }); return; }
        g.level.things.push(Engine.game.thing('creature', x, top, z, { kind: lab.selKind }));
        ui.sfx('good');
        App.track('creature.place');
        note.textContent = '放好了。按「試玩」看看牠會怎麼動。';
      }
      draw();
      lab.changed();
      lab.renderKinds();
      tuned(lab);
    });

    var ro = new ResizeObserver(function () { if (box.isConnected && box.offsetParent) draw(); });
    ro.observe(box);
    return { el: box, draw: draw, renderChips: renderChips, dispose: function () { ro.disconnect(); } };
  }

  App.registerZone(Z, {
    open: function (root, ctx) {
      var map = null;
      return L.open(root, ctx, {
        zone: Z, unlock: 6,
        side: function (lab) {
          var g = lab.game;
          var side = lab.shell.side;

          /* 編輯對象：主角或某一種生物 */
          var who = el('div', { class: 'cr-who', attrs: { role: 'tablist', 'aria-label': '要寫誰的程式' } });
          lab.codeHead.appendChild(el('span', { class: 'cl-head__title' }, ui.icon('blocks', 20), el('span', { text: '程式：' })));
          lab.codeHead.appendChild(who);
          function renderWho() {
            who.textContent = '';
            [{ id: 'hero', name: '主角' }].concat(Object.keys(g.kinds).map(function (k) { return { id: k, name: g.kinds[k].name, kind: g.kinds[k] }; })).forEach(function (o) {
              var on = lab.target === o.id;
              var b = el('button', { type: 'button', class: ['cr-tab', on && 'is-on'], attrs: { role: 'tab', 'aria-selected': String(on) },
                style: o.kind ? { '--c': ROLE[o.kind.role].color } : null },
              o.kind ? thumbImg(o.kind.model) : ui.icon('astronaut', 18), el('span', { text: o.name }));
              b.addEventListener('click', function () { if (lab.target !== o.id) { ui.sfx('tap'); lab.setTarget(o.id); renderWho(); } });
              who.appendChild(b);
            });
          }

          /* 試玩／放生物 切換 */
          map = mapView(lab);
          map.el.hidden = true;
          lab.stageBox.appendChild(map.el);
          var mode = ui.segmented({ value: 'play', options: [{ id: 'play', label: '遊戲', icon: 'gamepad' }, { id: 'map', label: '放生物', icon: 'map' }], onChange: function (v) { setMode(v); } });
          mode.el.classList.add('cr-mode');
          mode.el.setAttribute('aria-label', '右邊要顯示什麼');
          lab.playHead.insertBefore(mode.el, lab.playTools);
          lab.playPane.classList.add('has-mode');
          function setMode(v) {
            var isMap = v === 'map';
            mode.set(v);
            map.el.hidden = !isMap;
            lab.playPane.classList.toggle('is-map', isMap);
            if (isMap) {
              lab.view.rt.pause();
              map.renderChips(); map.draw();
              // 窄螢幕時「跟著做」浮在地圖上，先收起來；孩子隨時可以再打開
              if (!window.matchMedia('(min-width: 1100px)').matches) lab.shell.guide.open(false);
            }
          }
          lab.showMap = function () { setMode('map'); };
          var basePlay = lab.play;
          lab.play = function () { setMode('play'); basePlay(); };

          /* 生物清單 */
          var list = el('div', { class: 'cr-kinds' });
          var addBtn = ui.button({ label: '新生物', icon: 'plus', kind: 'primary', size: 'sm', onClick: function () {
            if (Object.keys(g.kinds).length >= MAX_KINDS) { ui.toast('生物種類已經很多了，先刪掉一種再做新的', { kind: 'think' }); return; }
            kindDialog(lab, null);
          } });
          lab.renderKinds = function () {
            list.textContent = '';
            var ids = Object.keys(g.kinds);
            if (!ids.length) list.appendChild(el('p', { class: 'ctl__hint', text: '還沒有生物。按「新生物」做第一種。' }));
            ids.forEach(function (k) {
              var kd = g.kinds[k];
              var n = creatures(g).filter(function (t) { return t.kind === k; }).length;
              list.appendChild(el('div', { class: 'cr-kind', style: { '--c': ROLE[kd.role].color } },
                thumbImg(kd.model),
                el('div', { class: 'cr-kind__body' },
                  el('strong', { text: kd.name }),
                  el('span', { class: 'cr-kind__meta', text: ROLE[kd.role].name + '・速度 ' + kd.speed + '・關卡裡 ' + n + ' 隻' })),
                el('div', { class: 'cr-kind__tools' },
                  ui.iconButton({ icon: 'blocks', label: '寫「' + kd.name + '」的程式', size: 'sm', onClick: function () { lab.setTarget(k); renderWho(); } }),
                  ui.iconButton({ icon: 'edit', label: '修改「' + kd.name + '」', size: 'sm', onClick: function () { kindDialog(lab, k); } }),
                  ui.iconButton({ icon: 'trash', label: '刪掉「' + kd.name + '」', size: 'sm', onClick: function () { removeKind(lab, k); } }))));
            });
            renderWho();
            map.renderChips();
            if (!map.el.hidden) map.draw();
          };
          side.appendChild(ui.panel({ title: '生物艙', icon: 'alien', body: [
            el('p', { class: 'cl-lead', text: '生物會照自己的程式行動。用「重複執行」讓牠一直巡邏，用「離主角小於」讓牠對主角有反應。' }),
            el('p', { class: 'cl-note' }, ui.icon('bulb', 18), el('span', { text: g.settings.rules === 'blocks'
              ? '你的遊戲用積木規則：對手碰到主角不會自動扣命，要在主角程式寫「當主角碰到 生物」。'
              : '現在是自動規則：對手碰到主角會自動少一條命。到規則控制室可以改成自己寫規則。' }))
          ] }));
          side.appendChild(ui.panel({ title: '我的生物', icon: 'alien', body: [list, el('div', { class: 'cc-row' }, addBtn,
            ui.button({ label: '放進關卡', icon: 'map', size: 'sm', onClick: function () { lab.showMap(); } }))] }));
          side.appendChild(ui.panel({ title: '積木小抄', icon: 'blocks', body: [L.cheatList([
            { lines: [{ cat: 'event', hat: true, text: '當遊戲開始' }, { cat: 'loop', d: 1, text: '重複執行' }, { cat: 'action', d: 2, text: '往前走 3 格' }, { cat: 'action', d: 2, text: '向後轉' }], text: '來回巡邏：走一段、轉身，一直重複。' },
            { lines: [{ cat: 'rule', text: '如果 離主角小於 3 格 那麼' }, { cat: 'action', d: 1, text: '追主角 2 秒' }], text: '主角靠近就追過去（也可以用「逃離主角」）。' },
            { lines: [{ cat: 'rule', text: '如果 前面是牆或懸崖 那麼' }, { cat: 'action', d: 1, text: '右轉' }], text: '碰到牆或懸崖就轉彎，不會掉下去。' },
            { lines: [{ cat: 'event', hat: true, text: '當碰到主角' }, { cat: 'action', d: 1, text: '說 小心熔岩！' }], text: '朋友可以說話給主角提示。' }
          ])] }));
          lab.renderKinds();
        },
        starter: function (lab) {
          if (lab.target === 'hero') return Engine.blocks.build([{ hat: 'sg_start', body: [{ type: 'sg_say', fields: { TEXT: '出發！' } }] }]);
          return Engine.blocks.build([{ hat: 'sg_start', body: [{ type: 'sg_forever', inputs: { DO: { type: 'sg_walk', fields: { N: 3 } } } }] }]);
        },
        startHint: function (lab) {
          return lab.target === 'hero' ? '放好了。試玩時主角會說「出發！」。' : '放好了。牠會一直往前走。想一想：走到底之後，要怎樣才會走回來？';
        },
        check: check,
        onProgram: function (lab, t) { if (t !== 'hero') tuned(lab); },
        onEvent: function (evt, data, lab) {
          if (evt === 'start' && creatures(lab.game).length) lab.playedWithCreatures = true;
        },
        analysis: function (it) { return /^(unused-|idle-|no-danger|orphans|no-move|no-win)/.test(it.id); },
        cleanup: function () { if (map) map.dispose(); }
      });
    }
  });
})();
