/* engine/runtime.js — 擁有者：engine
 * 遊戲執行期：Engine.run(stage, game, opts) → Runtime。
 * 方塊物理、主角、寶物與生物、自動規則或積木規則、HUD、粒子、鏡頭。
 * 編輯器與試玩共用同一套，孩子看到的就是別人玩到的。 */
(function () {
  'use strict';
  var Engine = window.Engine = window.Engine || {};

  var HERO_W = 0.35, HERO_H = 1.4;
  var CR_W = 0.32, CR_H = 0.85;
  var DIRV = { f: [0, -1], b: [0, 1], l: [-1, 0], r: [1, 0] };
  var KEYMAP = {
    up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], space: ['Space'],
    w: ['KeyW'], a: ['KeyA'], s: ['KeyS'], d: ['KeyD'], e: ['KeyE']
  };
  var CODE2KEY = {};
  Object.keys(KEYMAP).forEach(function (k) { KEYMAP[k].forEach(function (c) { CODE2KEY[c] = k; }); });

  var SKIES = {
    nebula: { name: '星雲', c: ['#141a3a', '#3b2a70', '#7c4dbb'] },
    sunset: { name: '日落', c: ['#2a1d4a', '#c0577b', '#ffb347'] },
    aurora: { name: '極光', c: ['#06142a', '#0f5b6e', '#3ecfa4'] },
    day: { name: '晴天', c: ['#3a9be0', '#8fd0ff', '#e7f6ff'] },
    night: { name: '深夜', c: ['#05070f', '#141a3a', '#2a3470'] },
    candy: { name: '糖果', c: ['#ff9cc6', '#ffd1e6', '#fff4d1'] }
  };
  var EFFECTS = {
    sparkle: { name: '星光', colors: ['#ffe680', '#ffffff', '#ffc93c'], n: 24, speed: 3, up: 1, grav: 0, life: 0.6, size: 0.18 },
    confetti: { name: '彩帶', colors: ['#ff7a59', '#ffc93c', '#3ecfa4', '#4db5ff', '#9b7bff', '#ff6fa3'], n: 70, speed: 6, up: 6, grav: 9, life: 1.6, size: 0.2 },
    fireworks: { name: '煙火', colors: ['#ffc93c', '#ff6fa3', '#4db5ff', '#ffffff'], n: 90, speed: 7, up: 0, grav: 2, life: 1.3, size: 0.22, lift: 4 },
    hearts: { name: '愛心', colors: ['#ff6fa3', '#ff9cc6'], n: 14, speed: 1, up: 2, grav: -1, life: 1.2, size: 0.3 },
    dust: { name: '塵土', colors: ['#d8c7a8', '#b9a587'], n: 12, speed: 1.6, up: 0.6, grav: 1, life: 0.5, size: 0.16 },
    smoke: { name: '煙霧', colors: ['#9aa0b5', '#c9d2e3'], n: 18, speed: 0.8, up: 1.5, grav: -0.5, life: 1.2, size: 0.4 }
  };

  /* ───────── 小工具 ───────── */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function skyTexture(name) {
    var c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    var ctx = c.getContext('2d');
    var cols = (SKIES[name] || SKIES.nebula).c;
    var g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, cols[0]); g.addColorStop(0.55, cols[1]); g.addColorStop(1, cols[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 256);
    return App.gfx.canvasTexture(c);
  }

  /* ───────── 碰撞 ───────── */
  // 物體 = 腳底中心 (x,y,z)、半寬 w、高 h。逐軸移動，撞到實心方塊就貼齊。
  function overlapsSolid(grid, x, y, z, w, h) {
    var x0 = Math.floor(x - w), x1 = Math.floor(x + w - 1e-4);
    var y0 = Math.floor(y), y1 = Math.floor(y + h - 1e-4);
    var z0 = Math.floor(z - w), z1 = Math.floor(z + w - 1e-4);
    for (var yy = y0; yy <= y1; yy++) for (var zz = z0; zz <= z1; zz++) for (var xx = x0; xx <= x1; xx++) {
      // 關卡外圍當作空氣（可以掉下去），但底下沒有地板。
      if (grid.solid(xx, yy, zz)) return true;
    }
    return false;
  }
  function moveBody(grid, b, dx, dy, dz) {
    var hit = { x: false, y: false, z: false };
    var steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.3));
    for (var i = 0; i < steps; i++) {
      var sx = dx / steps, sy = dy / steps, sz = dz / steps;
      if (sx && !overlapsSolid(grid, b.x + sx, b.y, b.z, b.w, b.h)) b.x += sx; else if (sx) { hit.x = true; }
      if (sz && !overlapsSolid(grid, b.x, b.y, b.z + sz, b.w, b.h)) b.z += sz; else if (sz) { hit.z = true; }
      if (sy && !overlapsSolid(grid, b.x, b.y + sy, b.z, b.w, b.h)) b.y += sy;
      else if (sy) {
        hit.y = true;
        if (sy < 0) b.y = Math.floor(b.y + sy) + 1;   // 貼齊地面
      }
    }
    return hit;
  }
  function touchingHazard(grid, b) {
    var B = Engine.game.BLOCKS;
    var pad = 0.08;
    var x0 = Math.floor(b.x - b.w - pad), x1 = Math.floor(b.x + b.w + pad);
    var y0 = Math.floor(b.y - pad), y1 = Math.floor(b.y + b.h);
    var z0 = Math.floor(b.z - b.w - pad), z1 = Math.floor(b.z + b.w + pad);
    for (var y = y0; y <= y1; y++) for (var z = z0; z <= z1; z++) for (var x = x0; x <= x1; x++) {
      var blk = B[grid.get(x, y, z)];
      if (blk && blk.hazard) return true;
    }
    return false;
  }
  function blockUnder(grid, b) {
    return Engine.game.BLOCKS[grid.get(Math.floor(b.x), Math.floor(b.y - 0.05), Math.floor(b.z))] || null;
  }

  /* ───────── 物件外觀 ───────── */
  var shared = null;   // 多個物件共用的幾何與材質；最後一個執行期結束時才釋放
  var sharedRefs = 0;
  function sharedAssets() {
    if (shared) return shared;
    shared = {
      gemGeo: new THREE.OctahedronGeometry(0.32, 0),
      gemMat: new THREE.MeshLambertMaterial({ color: App.gfx.color('#ffc93c'), emissive: App.gfx.color('#7a4a00') }),
      ringGeo: new THREE.TorusGeometry(0.55, 0.09, 8, 24),
      poleGeo: new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6),
      flagGeo: new THREE.BoxGeometry(0.6, 0.38, 0.05),
      springGeo: new THREE.CylinderGeometry(0.38, 0.42, 0.25, 12),
      coilGeo: new THREE.TorusGeometry(0.28, 0.05, 6, 16),
      beaconGeo: new THREE.CylinderGeometry(0.22, 0.32, 0.5, 8),
      shadowGeo: new THREE.CircleGeometry(0.42, 16),
      mats: {}
    };
    return shared;
  }
  function mat(color, emissive) {
    var s = sharedAssets(), k = color + (emissive || '');
    if (!s.mats[k]) {
      var p = { color: App.gfx.color(color) };
      if (emissive) p.emissive = App.gfx.color(emissive);
      s.mats[k] = new THREE.MeshLambertMaterial(p);
    }
    return s.mats[k];
  }
  function disposeShared() {
    if (--sharedRefs > 0 || !shared) return;
    sharedRefs = 0;
    Object.keys(shared).forEach(function (k) {
      if (k === 'mats') Object.keys(shared.mats).forEach(function (m) { shared.mats[m].dispose(); });
      else if (shared[k] && shared[k].dispose) shared[k].dispose();
    });
    shared = null;
  }

  function makeThingMesh(t, game) {
    var s = sharedAssets();
    var g = new THREE.Group();
    switch (t.type) {
      case 'gem':
        var gem = new THREE.Mesh(s.gemGeo, s.gemMat);
        gem.position.y = 0.55; gem.name = 'spin';
        g.add(gem);
        break;
      case 'goal':
        var pole = new THREE.Mesh(s.poleGeo, mat('#f4f1e8'));
        pole.position.set(-0.3, 0.9, 0);
        var flag = new THREE.Mesh(s.flagGeo, mat('#3ecfa4'));
        flag.position.set(0.02, 1.58, 0); flag.name = 'wave';
        var ring = new THREE.Mesh(s.ringGeo, mat('#3ecfa4', '#0f6b52'));
        ring.rotation.x = Math.PI / 2; ring.position.y = 0.06; ring.name = 'pulse';
        g.add(pole, flag, ring);
        break;
      case 'spring':
        var base = new THREE.Mesh(s.springGeo, mat('#ff6fa3'));
        base.position.y = 0.12;
        var c1 = new THREE.Mesh(s.coilGeo, mat('#f4f1e8')); c1.rotation.x = Math.PI / 2; c1.position.y = 0.3;
        var c2 = c1.clone(); c2.position.y = 0.42;
        g.add(base, c1, c2);
        break;
      case 'checkpoint':
        var bc = new THREE.Mesh(s.beaconGeo, mat('#4db5ff', '#0d3d66'));
        bc.position.y = 0.25; bc.name = 'beacon';
        g.add(bc);
        break;
      case 'prop':
        g.add(Engine.voxel.mesh(Engine.voxel.resolve(t.model, 'crate'), { height: 1 }));
        break;
      case 'creature':
        var kind = game.kinds[t.kind] || {};
        var m = Engine.voxel.mesh(Engine.voxel.resolve(kind.model, 'slime'), { height: 0.9 });
        m.name = 'body';
        g.add(m);
        break;
    }
    g.position.set(t.pos[0] + 0.5, t.pos[1], t.pos[2] + 0.5);
    g.rotation.y = (t.rot || 0) * Math.PI / 2;
    return g;
  }

  /* ───────── 粒子 ───────── */
  function Particles(scene, scale) {
    var MAX = Math.max(60, Math.round(500 * scale));
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true }));
    pts.frustumCulled = false;
    scene.add(pts);
    var parts = [];
    for (var i = 0; i < MAX; i++) { parts.push({ life: 0 }); pos[i * 3 + 1] = -999; }
    var next = 0;
    this.burst = function (name, x, y, z) {
      var e = EFFECTS[name];
      if (!e) return;
      var n = Math.max(4, Math.round(e.n * scale));
      for (var k = 0; k < n; k++) {
        var p = parts[next]; var j = next; next = (next + 1) % MAX;
        var a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u);
        var sp = e.speed * (0.4 + Math.random() * 0.6);
        p.x = x; p.y = y + (e.lift || 0); p.z = z;
        p.vx = Math.cos(a) * r * sp; p.vy = u * sp + e.up; p.vz = Math.sin(a) * r * sp;
        p.g = e.grav; p.life = p.max = e.life * (0.7 + Math.random() * 0.5);
        var c = App.gfx.color(e.colors[k % e.colors.length]);
        col[j * 3] = c.r; col[j * 3 + 1] = c.g; col[j * 3 + 2] = c.b;
      }
      geo.attributes.color.needsUpdate = true;
    };
    this.update = function (dt) {
      for (var i = 0; i < MAX; i++) {
        var p = parts[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) { pos[i * 3 + 1] = -999; continue; }
        p.vy -= p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vx *= 0.98; p.vz *= 0.98;
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      }
      geo.attributes.position.needsUpdate = true;
    };
  }

  /* ───────── 執行期 ───────── */
  function run(st, game, opts) {
    opts = opts || {};
    var mode = opts.mode || 'play';
    var listeners = {};
    var disposed = false;
    sharedRefs++;
    var R = {
      game: game, mode: mode,
      state: {}, stats: {},
      on: function (evt, fn) {
        (listeners[evt] = listeners[evt] || []).push(fn);
        return function () { var l = listeners[evt] || [], i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); };
      }
    };
    function emit(evt, data) {
      (listeners[evt] || []).slice().forEach(function (f) { try { f(data); } catch (e) { console.error(e); } });
      if (opts.onEvent) try { opts.onEvent(evt, data); } catch (e) { console.error(e); }
    }

    var reduce = window.App && App.reduceMotion && App.reduceMotion();
    var scene = st.scene, camera = st.camera;
    var root = new THREE.Group();
    root.name = 'runtime';
    scene.add(root);

    /* 燈光與天空（不隨重來而重建） */
    var hemi = new THREE.HemisphereLight(App.gfx.color('#ffffff'), App.gfx.color('#5d648c'), 0.75);
    var sun = new THREE.DirectionalLight(App.gfx.color('#fff4e0'), 0.75);
    sun.position.set(8, 16, 6);
    if (st.renderer.shadowMap.enabled) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      var sc = sun.shadow.camera; sc.left = sc.bottom = -16; sc.right = sc.top = 16; sc.far = 50;
    }
    root.add(hemi, sun, sun.target);
    var skyTex = null;
    function applySky() {
      if (skyTex) skyTex.dispose();
      skyTex = skyTexture(game.look.sky);
      scene.background = skyTex;
      var bottom = (SKIES[game.look.sky] || SKIES.nebula).c[2];
      scene.fog = new THREE.Fog(App.gfx.color(bottom), 30, 70);
    }
    var stars;
    (function () {
      var n = (App.q && App.q.stars) || 500;
      var p = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, b = Math.random() * 0.9 + 0.05, r = 60;
        p[i * 3] = 10 + Math.cos(a) * Math.cos(b) * r; p[i * 3 + 1] = Math.sin(b) * r; p[i * 3 + 2] = 10 + Math.sin(a) * Math.cos(b) * r;
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, fog: false }));
      root.add(stars);
    })();
    var particles = new Particles(root, (App.q && App.q.particles) || 0.7);

    /* HUD */
    var hud = el('div', 'rt-hud');
    var bar = el('div', 'rt-bar');
    var bubbles = el('div', 'rt-bubbles');
    var center = el('div', 'rt-center');
    var hint = el('div', 'rt-hint');
    var overlay = el('div', 'rt-overlay');
    hud.appendChild(bubbles); hud.appendChild(bar); hud.appendChild(center); hud.appendChild(hint); hud.appendChild(overlay);
    if (opts.hud) opts.hud.appendChild(hud);

    /* 每局的東西 */
    var grid, level, hero, heroMesh, things, creatures, threads, scripts, vars, keys = {}, pressedQueue = [];
    var spawnPoint, timeAcc, everyTimers, desire, invuln, shake = 0, msgTimer = 0;
    var program = null, kindPrograms = {};

    function compileAll() {
      var useBlocks = mode !== 'scout';
      program = useBlocks && game.program ? Engine.compile(game.program) : { scripts: [] };
      kindPrograms = {};
      if (useBlocks) Object.keys(game.kinds).forEach(function (k) {
        kindPrograms[k] = game.kinds[k].program ? Engine.compile(game.kinds[k].program) : { scripts: [] };
      });
    }
    function controlsAuto() { return mode === 'scout' || game.settings.controls !== 'blocks'; }
    function rulesAuto() { return mode === 'scout' || game.settings.rules !== 'blocks'; }

    function build() {
      grid = Engine.level.decode(game);
      level = Engine.level.buildMesh(grid, { shadows: st.renderer.shadowMap.enabled });
      root.add(level);
      applySky();

      var heroModel = Engine.voxel.resolve(game.hero.model, 'astronaut');
      var recolor = heroModel.id === 'builtin:astronaut' && window.App && App.state ? { 1: App.state.profile.suit || '#ff7a59' } : null;
      heroMesh = new THREE.Group();
      var body = Engine.voxel.mesh(heroModel, { height: 1.5, recolor: recolor });
      body.name = 'body';
      heroMesh.add(body);
      var shadow = new THREE.Mesh(sharedAssets().shadowGeo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.name = 'shadow';
      root.add(shadow);
      root.add(heroMesh);
      var sp = game.level.spawn;
      spawnPoint = { x: sp[0] + 0.5, y: sp[1], z: sp[2] + 0.5 };
      hero = { x: spawnPoint.x, y: spawnPoint.y, z: spawnPoint.z, w: HERO_W, h: HERO_H, vx: 0, vy: 0, vz: 0, yaw: 0, ground: false, mesh: heroMesh, shadow: shadow, isHero: true, say: null };
      hero.y = groundAt(hero.x, hero.y, hero.z);

      things = []; creatures = [];
      game.level.things.forEach(function (t) {
        var m = makeThingMesh(t, game);
        root.add(m);
        var obj = { t: t, type: t.type, mesh: m, alive: true, x: t.pos[0] + 0.5, y: t.pos[1], z: t.pos[2] + 0.5, phase: Math.random() * 6 };
        if (t.type === 'creature') {
          var kd = game.kinds[t.kind] || {};
          obj.kind = kd; obj.kindId = t.kind;
          obj.w = CR_W; obj.h = CR_H; obj.vx = obj.vy = obj.vz = 0; obj.ground = false;
          obj.yaw = (t.rot || 0) * Math.PI / 2; obj.speed = kd.speed || 2; obj.say = null;
          obj.y = groundAt(obj.x, obj.y, obj.z);
          creatures.push(obj);
        }
        things.push(obj);
      });

      vars = { score: 0, lives: game.settings.lives, time: 0 };
      R.state = { status: 'ready', score: 0, lives: vars.lives, time: 0, gemsTotal: 0, gemsLeft: 0, won: false };
      R.stats = { jumps: 0, falls: 0, hurts: 0, gems: 0, playTime: 0, maxHeight: hero.y, reachedGoal: false, scripts: 0 };
      countGems();
      timeAcc = 0; invuln = 0; desire = { x: 0, z: 0 }; everyTimers = [];
      threads = [];
      compileAll();
      program.scripts.forEach(function (s) { if (s.event === 'every') everyTimers.push({ s: s, actor: hero, t: s.sec }); });
      creatures.forEach(function (c) {
        (kindPrograms[c.kindId] || { scripts: [] }).scripts.forEach(function (s) {
          if (s.event === 'every') everyTimers.push({ s: s, actor: c, t: s.sec });
        });
      });
      bar.textContent = '';
      updateBar();
      placeCamera(true);
      showHint();
    }

    function teardown() {
      threads = [];
      if (level) { root.remove(level); App.gfx.disposeTree(level); level = null; }
      if (heroMesh) { root.remove(heroMesh); App.gfx.disposeTree(heroMesh); }
      if (hero && hero.shadow) { root.remove(hero.shadow); hero.shadow.material.dispose(); }
      (things || []).forEach(function (o) {
        root.remove(o.mesh);
        // 共用的幾何與材質不在這裡釋放，只釋放每個物件自己的（方塊模型）。
        o.mesh.traverse(function (n) { if (n.isMesh && n.geometry && !isShared(n.geometry)) { n.geometry.dispose(); if (!isSharedMat(n.material)) n.material.dispose(); } });
      });
      bubbles.textContent = '';
    }
    function isShared(geo) {
      var s = sharedAssets();
      return [s.gemGeo, s.ringGeo, s.poleGeo, s.flagGeo, s.springGeo, s.coilGeo, s.beaconGeo, s.shadowGeo].indexOf(geo) >= 0;
    }
    function isSharedMat(m) {
      var s = sharedAssets();
      if (m === s.gemMat) return true;
      return Object.keys(s.mats).some(function (k) { return s.mats[k] === m; });
    }

    function groundAt(x, y, z) {
      // 起點如果被方塊擋住，往上找空位；如果懸空，往下找地面（最多 30 格）。
      var gy = Math.max(0, Math.floor(y));
      while (gy < grid.H && overlapsSolid(grid, x, gy, z, HERO_W, 1)) gy++;
      return gy;
    }

    function countGems() {
      var n = 0, left = 0;
      things.forEach(function (o) { if (o.type === 'gem') { n++; if (o.alive) left++; } });
      R.state.gemsTotal = n; R.state.gemsLeft = left;
    }

    /* HUD 更新 */
    function stat(icon, text, cls) {
      var s = el('span', 'rt-stat ' + (cls || ''));
      if (window.App && App.ui) s.appendChild(App.ui.icon(icon, 18));
      s.appendChild(el('span', null, text));
      return s;
    }
    function updateBar() {
      R.state.score = vars.score; R.state.lives = vars.lives; R.state.time = vars.time;
      bar.textContent = '';
      bar.appendChild(stat('star', '分數 ' + vars.score));
      bar.appendChild(stat('heart', '生命 ' + vars.lives, 'rt-stat--life'));
      if (R.state.gemsTotal) bar.appendChild(stat('gem', '寶物 ' + (R.state.gemsTotal - R.state.gemsLeft) + '/' + R.state.gemsTotal));
      var tl = game.settings.timeLimit;
      bar.appendChild(stat('clock', tl ? '剩 ' + Math.max(0, Math.ceil(tl - vars.time)) + ' 秒' : Math.floor(vars.time) + ' 秒'));
      emit('var', R.state);
    }
    function showHint() {
      hint.textContent = '';
      if (mode === 'scout') { hint.textContent = '探測模式：用方向鍵或 WASD 走，空白鍵跳。'; return; }
      if (!controlsAuto()) {
        var moves = program.scripts.some(function (s) { return (s.event === 'hold' || s.event === 'press') && s.body.length; });
        if (!moves) hint.textContent = '主角還不會動。用「當按住」和「往…走」積木讓它動起來。';
      }
    }
    function message(text, ms) {
      center.textContent = text;
      center.classList.add('is-on');
      msgTimer = (ms || 1800) / 1000;
    }
    function sayBubble(actor, text) {
      if (actor.say) actor.say.el.remove();
      var b = el('div', 'rt-say', text);
      bubbles.appendChild(b);
      actor.say = { el: b, t: 2.2 };
    }
    function showOverlay(kind) {
      overlay.textContent = '';
      overlay.className = 'rt-overlay is-on rt-overlay--' + kind;
      var box = el('div', 'rt-card');
      if (kind === 'title') {
        var tt = game.look.title || {};
        var h = el('h2', 'rt-title', tt.text || game.title || '我的遊戲');
        h.style.color = tt.color || '#ffc93c';
        box.appendChild(h);
        if (tt.sub) box.appendChild(el('p', 'rt-sub', tt.sub));
        box.appendChild(el('p', 'rt-press', '按空白鍵或點這裡開始'));
      } else {
        box.appendChild(el('h2', 'rt-title', kind === 'won' ? '過關了！' : '這一局結束'));
        box.appendChild(el('p', 'rt-sub', '分數 ' + vars.score + '・時間 ' + Math.floor(vars.time) + ' 秒'));
        box.appendChild(el('p', 'rt-press', '按空白鍵或點這裡再玩一次'));
      }
      overlay.appendChild(box);
    }
    overlay.addEventListener('click', function () {
      if (R.state.status === 'ready') R.play();
      else if (R.state.status === 'won' || R.state.status === 'lost') { R.reset(); R.play(); }
    });

    /* 規則與事件 */
    function sfx(evt) {
      var name = (game.look.sfx || {})[evt];
      if (name) Engine.sfx.play(name);
    }
    function fx(evt, x, y, z) {
      var name = (game.look.particles || {})[evt];
      if (name) particles.burst(name, x, y, z);
    }
    function spawnThreads(list, actor, filter, ctx) {
      list.forEach(function (s) {
        if (!filter(s)) return;
        // 同一個腳本還在跑就不重複開，避免按住按鍵時疊出一堆協程。
        if (threads.some(function (t) { return t.script === s && t.actor === actor && !t.done; })) return;
        var th = new Engine.script.Thread(s, actor, ctx);
        threads.push(th);
        R.stats.scripts++;
        Engine.script.tick(th, 0, api);
      });
    }
    function heroEvent(filter, ctx) { spawnThreads(program.scripts, hero, filter, ctx); }

    function win() {
      if (R.state.status !== 'playing') return;
      R.state.status = 'won'; R.state.won = true;
      sfx('win'); fx('win', hero.x, hero.y + 1, hero.z);
      if (!(game.look.particles || {}).win) particles.burst('confetti', hero.x, hero.y + 1, hero.z);
      showOverlay('won');
      emit('win', R.state);
    }
    function lose() {
      if (R.state.status !== 'playing') return;
      R.state.status = 'lost';
      sfx('lose');
      showOverlay('lost');
      emit('lose', R.state);
    }
    function respawn(to) {
      var p = (to === 'checkpoint' && hero.checkpoint) || spawnPoint;
      hero.x = p.x; hero.y = p.y; hero.z = p.z; hero.vx = hero.vy = hero.vz = 0;
      hero.y = groundAt(hero.x, hero.y, hero.z);
    }
    function hurt(source) {
      if (invuln > 0) return;
      invuln = 1.2;
      R.stats.hurts++;
      sfx('hurt');
      emit('hurt', { source: source });
      if (rulesAuto()) {
        vars.lives -= 1;
        updateBar();
        if (vars.lives <= 0) { lose(); return; }
        message('小心！生命剩 ' + vars.lives, 1200);
      } else {
        heroEvent(function (s) { return s.event === 'touch' && s.thing === source; }, {});
      }
    }
    function touchThing(o) {
      var auto = rulesAuto();
      switch (o.type) {
        case 'gem':
          if (auto) {
            o.alive = false; o.mesh.visible = false;
            vars.score += 1; R.stats.gems++;
            countGems(); updateBar();
            sfx('gem'); fx('gem', o.x, o.y + 0.6, o.z);
            emit('gem', { left: R.state.gemsLeft });
            if (R.state.gemsLeft === 0 && (game.settings.win === 'gems' || game.settings.win === 'any')) win();
            else if (R.state.gemsLeft === 0) message('寶物都收集好了，去終點吧！');
          } else heroEvent(function (s) { return s.event === 'touch' && s.thing === 'gem'; }, { touched: o });
          break;
        case 'goal':
          if (!R.stats.reachedGoal) emit('goal', {});
          R.stats.reachedGoal = true;
          if (auto) {
            if (game.settings.win === 'goal' || game.settings.win === 'any') win();
            else if (R.state.gemsLeft > 0) message('還有 ' + R.state.gemsLeft + ' 個寶物沒拿到');
            else win();
          } else heroEvent(function (s) { return s.event === 'touch' && s.thing === 'goal'; }, { touched: o });
          break;
        case 'spring':
          hero.vy = 15; hero.ground = false;
          sfx('spring'); fx('spring', o.x, o.y + 0.4, o.z);
          if (!auto) heroEvent(function (s) { return s.event === 'touch' && s.thing === 'spring'; }, { touched: o });
          break;
        case 'checkpoint':
          if (hero.checkpoint !== o) {
            hero.checkpoint = { x: o.x, y: o.y, z: o.z, ref: o };
            o.mesh.scale.setScalar(1.3);
            message('記錄了檢查點', 900);
            Engine.sfx.play('bell');
          }
          if (!auto) heroEvent(function (s) { return s.event === 'touch' && s.thing === 'checkpoint'; }, { touched: o });
          break;
        case 'creature':
          if (auto) {
            if (o.kind.role === 'friend') { if (!o.greeted) { o.greeted = true; sayBubble(o, '嗨！'); } }
            else { hurt('creature'); knock(o); }
          } else {
            if (invuln <= 0) { invuln = 0.8; heroEvent(function (s) { return s.event === 'touch' && s.thing === 'creature'; }, { touched: o }); }
          }
          spawnThreads((kindPrograms[o.kindId] || { scripts: [] }).scripts, o, function (s) { return s.event === 'touchHero'; }, {});
          break;
      }
    }
    function knock(o) {
      var dx = hero.x - o.x, dz = hero.z - o.z, d = Math.hypot(dx, dz) || 1;
      hero.vx = dx / d * 6; hero.vz = dz / d * 6; hero.vy = 6;
    }

    /* 直譯器的介面 */
    var traceT = 0, lastTrace = '';
    var api = {
      trace: function (id) {
        if (id === lastTrace && traceT > 0) return;
        lastTrace = id; traceT = 0.15;
        emit('script', id);
      },
      getVar: function (v) {
        if (v === 'gems') return R.state.gemsLeft;
        if (v === 'time') return Math.floor(vars.time);
        return vars[v] || 0;
      },
      keyDown: function (k) { return !!keys[k]; },
      distToHero: function (a) { return a === hero ? 0 : Math.hypot(a.x - hero.x, a.z - hero.z, (a.y - hero.y) * 0.5); },
      blocked: function (a) { return aheadBlocked(a); },
      onGround: function (a) { return !!a.ground; },
      win: function () { win(); },
      lose: function () { lose(); },
      exec: function (s, th) {
        var a = th.actor;
        switch (s.op) {
          case 'move':
            if (a === hero) { var d = DIRV[s.dir] || DIRV.f; desire.x += d[0] * s.speed; desire.z += d[1] * s.speed; }
            return null;
          case 'jump':
            if (a.ground) { a.vy = s.power; a.ground = false; if (a === hero) { R.stats.jumps++; sfx('jump'); } }
            return null;
          case 'say': sayBubble(a, s.text); return null;
          case 'message': message(s.text); return null;
          case 'change': vars[s.v] = (vars[s.v] || 0) + s.by; updateBar(); return null;
          case 'set': vars[s.v] = s.to; updateBar(); return null;
          case 'remove':
            var o = th.ctx.touched;
            if (o && o.alive) {
              o.alive = false; o.mesh.visible = false;
              if (o.type === 'gem') { R.stats.gems++; countGems(); updateBar(); fx('gem', o.x, o.y + 0.6, o.z); }
            }
            return null;
          case 'respawn': respawn(s.to); return null;
          case 'sound': Engine.sfx.play(s.name); return null;
          case 'effect': particles.burst(s.name, a.x, a.y + 1, a.z); return null;
          case 'shake': if (!reduce) shake = 0.35; return null;
          case 'turn': a.yaw += s.way === 'l' ? Math.PI / 2 : s.way === 'r' ? -Math.PI / 2 : Math.PI; return null;
          case 'face_hero': a.yaw = Math.atan2(hero.x - a.x, hero.z - a.z); return null;
          case 'walk': return walkAction(a, s.n);
          case 'chase': return steerAction(a, s.sec, 1);
          case 'flee': return steerAction(a, s.sec, -1);
        }
        return null;
      }
    };

    function aheadBlocked(a) {
      var fx_ = Math.sin(a.yaw), fz = Math.cos(a.yaw);
      var nx = a.x + fx_ * 0.7, nz = a.z + fz * 0.7;
      if (overlapsSolid(grid, nx, a.y + 0.05, nz, a.w || 0.3, (a.h || 1) - 0.1)) return true;
      // 前面沒地板＝懸崖
      return !grid.solid(Math.floor(nx), Math.floor(a.y - 0.5), Math.floor(nz)) && !grid.solid(Math.floor(nx), Math.floor(a.y - 1.5), Math.floor(nz));
    }
    // 需要時間的動作只設定「想走的速度」，真正的移動交給物理（才會有重力和碰撞）。
    function stopWalk(a) { a.walking = false; a.cvx = a.cvz = 0; }
    function walkAction(a, n) {
      var sx = a.x, sz = a.z, lx = a.x, lz = a.z, stuck = 0, first = true;
      return {
        update: function (dt) {
          var sp = a.speed || 2;
          if (!first) {
            if (Math.hypot(a.x - lx, a.z - lz) < sp * dt * 0.25) stuck += dt; else stuck = 0;
          }
          first = false;
          lx = a.x; lz = a.z;
          if (Math.hypot(a.x - sx, a.z - sz) >= n - 0.05 || stuck > 0.3 || n <= 0) { stopWalk(a); return true; }
          a.cvx = Math.sin(a.yaw) * sp; a.cvz = Math.cos(a.yaw) * sp; a.walking = true;
          return false;
        }
      };
    }
    function steerAction(a, sec, sign) {
      var t = sec;
      return {
        update: function (dt) {
          t -= dt;
          if (t <= 0) { stopWalk(a); return true; }
          var dx = (hero.x - a.x) * sign, dz = (hero.z - a.z) * sign, d = Math.hypot(dx, dz);
          var sp = a.speed || 2;
          if (d > 0.4) { a.yaw = Math.atan2(dx, dz); a.cvx = dx / d * sp; a.cvz = dz / d * sp; a.walking = true; }
          else stopWalk(a);
          return false;
        }
      };
    }

    /* 輸入 */
    var target = opts.keyTarget || st.canvas;
    if (target === st.canvas) st.canvas.tabIndex = 0;
    function active() {
      var ae = document.activeElement;
      if (opts.keysAlways) return !(ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName));
      return ae === target || (target.contains && target.contains(ae)) || ae === st.canvas;
    }
    function onKeyDown(e) {
      var k = CODE2KEY[e.code];
      if (!k || !active()) return;
      e.preventDefault();
      if (R.state.status === 'ready' && k === 'space') { R.play(); return; }
      if ((R.state.status === 'won' || R.state.status === 'lost') && k === 'space' && !e.repeat) { R.reset(); R.play(); return; }
      if (!keys[k] && !e.repeat) pressedQueue.push(k);
      keys[k] = true;
    }
    function onKeyUp(e) { var k = CODE2KEY[e.code]; if (k) keys[k] = false; }
    function onBlur() { keys = {}; }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    function onCanvasDown() { st.canvas.focus({ preventScroll: true }); }
    st.canvas.addEventListener('pointerdown', onCanvasDown);

    /* 鏡頭 */
    var camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
    var CAMS = { follow: [0, 7.5, 9], top: [0, 16, 5], side: [0, 4, 13] };
    function placeCamera(snap) {
      var off = CAMS[game.settings.camera] || CAMS.follow;
      var tx = hero.x + off[0], ty = hero.y + off[1], tz = hero.z + off[2];
      var k = snap ? 1 : 0.12;
      camPos.x += (tx - camPos.x) * k; camPos.y += (ty - camPos.y) * k; camPos.z += (tz - camPos.z) * k;
      camLook.x += (hero.x - camLook.x) * k; camLook.y += (hero.y + 0.8 - camLook.y) * k; camLook.z += (hero.z - camLook.z) * k;
      camera.position.copy(camPos);
      if (shake > 0) camera.position.x += (Math.random() - 0.5) * shake, camera.position.y += (Math.random() - 0.5) * shake;
      camera.lookAt(camLook);
      sun.position.set(hero.x + 8, hero.y + 16, hero.z + 6);
      sun.target.position.set(hero.x, hero.y, hero.z);
    }

    /* 每一刻 */
    var tmpV = new THREE.Vector3();
    function physics(b, dt, ctrlX, ctrlZ) {
      var under = b.ground ? blockUnder(grid, b) : null;
      var slip = under && under.slippery;
      var acc = b.ground ? (slip ? 4 : 30) : 10;
      b.vx += (ctrlX - b.vx) * Math.min(1, acc * dt);
      b.vz += (ctrlZ - b.vz) * Math.min(1, acc * dt);
      b.vy -= game.settings.gravity * dt;
      if (b.vy < -25) b.vy = -25;
      var wasGround = b.ground;
      var hit = moveBody(grid, b, b.vx * dt, b.vy * dt, b.vz * dt);
      b.ground = hit.y && b.vy <= 0;
      if (hit.y) b.vy = 0;
      if (hit.x) b.vx = 0;
      if (hit.z) b.vz = 0;
      if (b.ground && !wasGround && b === hero) { fx('land', b.x, b.y, b.z); sfx('land'); }
    }

    function update(dt, t) {
      if (traceT > 0) traceT -= dt;
      if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) center.classList.remove('is-on'); }
      if (shake > 0) shake = Math.max(0, shake - dt);
      particles.update(dt);
      stars.rotation.y += dt * 0.005;

      // 物件動畫
      things.forEach(function (o) {
        if (!o.alive) return;
        var m = o.mesh;
        if (o.type === 'gem' && !reduce) { var s = m.getObjectByName('spin'); s.rotation.y = t * 2 + o.phase; s.position.y = 0.55 + Math.sin(t * 3 + o.phase) * 0.08; }
        if (o.type === 'goal' && !reduce) { var p = m.getObjectByName('pulse'); p.scale.setScalar(1 + Math.sin(t * 3) * 0.08); }
      });

      var playing = R.state.status === 'playing';
      if (playing) {
        vars.time += dt; R.stats.playTime += dt;
        timeAcc += dt;
        if (timeAcc >= 1) { timeAcc -= 1; updateBar(); }
        if (game.settings.timeLimit && vars.time >= game.settings.timeLimit && rulesAuto()) lose();

        // 事件 → 協程
        desire.x = 0; desire.z = 0;
        if (!controlsAuto()) {
          Object.keys(keys).forEach(function (k) { if (keys[k]) heroEvent(function (s) { return s.event === 'hold' && s.key === k; }, {}); });
          pressedQueue.forEach(function (k) { heroEvent(function (s) { return s.event === 'press' && s.key === k; }, {}); });
        } else {
          pressedQueue.forEach(function (k) { heroEvent(function (s) { return s.event === 'press' && s.key === k; }, {}); });
        }
        pressedQueue.length = 0;
        everyTimers.forEach(function (e) {
          e.t -= dt;
          if (e.t <= 0) { e.t += e.s.sec; spawnThreads([e.s], e.actor, function () { return true; }, {}); }
        });
        for (var i = 0; i < threads.length; i++) Engine.script.tick(threads[i], dt, api);
        threads = threads.filter(function (th) { return !th.done; });
        if (R.state.status !== 'playing') return finishFrame(dt, t);

        // 主角
        var cx = desire.x, cz = desire.z;
        if (controlsAuto()) {
          var sp = game.hero.speed;
          cx = ((keys.right || keys.d) ? sp : 0) - ((keys.left || keys.a) ? sp : 0);
          cz = ((keys.down || keys.s) ? sp : 0) - ((keys.up || keys.w) ? sp : 0);
          if (cx && cz) { cx *= 0.7071; cz *= 0.7071; }
          if (keys.space && hero.ground) { hero.vy = game.hero.jump; hero.ground = false; R.stats.jumps++; sfx('jump'); fx('jump', hero.x, hero.y, hero.z); }
        }
        physics(hero, dt, cx, cz);
        if (Math.abs(hero.vx) + Math.abs(hero.vz) > 0.3) hero.yaw = Math.atan2(hero.vx, hero.vz);
        R.stats.maxHeight = Math.max(R.stats.maxHeight, hero.y);
        if (invuln > 0) invuln -= dt;

        if (hero.y < -6) {
          R.stats.falls++;
          respawn('checkpoint');
          if (rulesAuto()) hurt('fall'); else heroEvent(function (s) { return s.event === 'touch' && s.thing === 'fall'; }, {});
          invuln = Math.max(invuln, 0.5);
        }
        if (touchingHazard(grid, hero)) {
          if (rulesAuto()) { hurt('lava'); if (hero.ground || hero.vy <= 0) hero.vy = 7; }
          else if (invuln <= 0) { invuln = 0.8; heroEvent(function (s) { return s.event === 'touch' && s.thing === 'lava'; }, {}); }
        }

        // 生物
        creatures.forEach(function (c) {
          if (!c.alive) return;
          if (!c.started) {
            c.started = true;
            spawnThreads((kindPrograms[c.kindId] || { scripts: [] }).scripts, c, function (s) { return s.event === 'start'; }, {});
          }
          physics(c, dt, c.walking ? c.cvx : 0, c.walking ? c.cvz : 0);
          if (c.y < -6) { c.alive = false; c.mesh.visible = false; }
        });

        // 碰到物件
        things.forEach(function (o) {
          if (!o.alive || o.type === 'prop') return;
          var dx = o.x - hero.x, dz = o.z - hero.z, dy = o.y - hero.y;
          var r = o.type === 'creature' ? 0.7 : 0.7;
          var inside = dx * dx + dz * dz < r * r && dy > -1 && dy < HERO_H;
          if (inside && !o.touching) touchThing(o);
          o.touching = inside;
        });
      }
      finishFrame(dt, t);
    }

    function finishFrame(dt, t) {
      // 主角模型
      heroMesh.position.set(hero.x, hero.y, hero.z);
      var target = hero.yaw, cur = heroMesh.rotation.y;
      var d = Math.atan2(Math.sin(target - cur), Math.cos(target - cur));
      heroMesh.rotation.y = cur + d * Math.min(1, dt * 12);
      var body = heroMesh.getObjectByName('body');
      var moving = Math.abs(hero.vx) + Math.abs(hero.vz) > 0.5 && hero.ground;
      if (!reduce && body) {
        body.position.y = moving ? Math.abs(Math.sin(t * 12)) * 0.08 : 0;
        body.rotation.z = moving ? Math.sin(t * 12) * 0.06 : 0;
      }
      heroMesh.visible = !(invuln > 0 && R.state.status === 'playing' && Math.floor(t * 12) % 2 === 0);
      var gy = hero.y;
      for (var yy = Math.floor(hero.y); yy >= 0; yy--) { if (grid.solid(Math.floor(hero.x), yy - 1, Math.floor(hero.z))) { gy = yy; break; } if (yy === 0) gy = -100; }
      hero.shadow.position.set(hero.x, gy + 0.02, hero.z);
      hero.shadow.visible = gy > -50;
      creatures.forEach(function (c) {
        c.mesh.position.set(c.x, c.y, c.z);
        c.mesh.rotation.y = c.yaw;
        var b = c.mesh.getObjectByName('body');
        if (b && !reduce) b.position.y = c.walking ? Math.abs(Math.sin(t * 10 + c.phase)) * 0.08 : Math.sin(t * 2 + c.phase) * 0.02;
      });
      placeCamera(false);
      // 對話框跟著角色
      [hero].concat(creatures).forEach(function (a) {
        if (!a.say) return;
        a.say.t -= dt;
        if (a.say.t <= 0) { a.say.el.remove(); a.say = null; return; }
        tmpV.set(a.x, a.y + (a === hero ? 1.9 : 1.3), a.z).project(camera);
        a.say.el.style.left = ((tmpV.x + 1) / 2 * 100) + '%';
        a.say.el.style.top = ((1 - tmpV.y) / 2 * 100) + '%';
        a.say.el.style.display = tmpV.z < 1 ? '' : 'none';
      });
    }

    /* 公開方法 */
    R.play = function () {
      if (R.state.status === 'playing') return;
      if (R.state.status !== 'ready') return;
      R.state.status = 'playing';
      overlay.className = 'rt-overlay';
      overlay.textContent = '';
      st.canvas.focus({ preventScroll: true });
      if (game.look.music && game.look.music !== 'none' && mode !== 'scout') Engine.sfx.music(game.look.music);
      heroEvent(function (s) { return s.event === 'start'; }, {});
      if (window.App && App.track) App.track('play');
      emit('start', R.state);
    };
    R.start = function () {
      st.start();
      if (opts.title && mode !== 'scout') showOverlay('title');
      else R.play();
      return R;
    };
    R.pause = function () { if (R.state.status === 'playing') R.state.status = 'paused'; Engine.sfx.music(null); };
    R.resume = function () { if (R.state.status === 'paused') { R.state.status = 'playing'; st.canvas.focus({ preventScroll: true }); } };
    R.reset = function () {
      Engine.sfx.music(null);
      teardown(); build();
      overlay.className = 'rt-overlay'; overlay.textContent = '';
      center.classList.remove('is-on');
      emit('reset', R.state);
    };
    // 編輯後重新載入：換成新的遊戲資料，回到準備狀態。
    R.reload = function (g, autoplay) {
      game = R.game = g;
      R.reset();
      if (autoplay) R.play(); else if (opts.title && mode !== 'scout') showOverlay('title');
    };
    R.setMode = function (m) { mode = R.mode = m; };
    R.hero = function () { return hero; };
    R.grid = function () { return grid; };
    R.focus = function () { st.canvas.focus({ preventScroll: true }); };
    R.burst = function (name, x, y, z) { particles.burst(name, x, y, z); };
    R.dispose = function () {
      if (disposed) return;
      disposed = true;
      Engine.sfx.music(null);
      offFrame();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      st.canvas.removeEventListener('pointerdown', onCanvasDown);
      teardown();
      if (skyTex) skyTex.dispose();
      if (scene.background === skyTex) scene.background = null;
      scene.fog = null;
      scene.remove(root);
      App.gfx.disposeTree(root);
      disposeShared();
      hud.remove();
    };

    build();
    var offFrame = st.onFrame(update);
    st.track(R);
    return R;
  }

  Engine.run = run;
  Engine.SKIES = SKIES;
  Engine.EFFECTS = EFFECTS;
  Engine.body = { overlapsSolid: overlapsSolid, moveBody: moveBody };
})();
