/* core.js — 擁有者：core
 * 狀態、儲存、路由、進度、畫質、3D 舞台（renderer guard）、備份。合約見 SPEC.md §3。
 * 這個檔案不畫任何介面；需要提示時透過 App.ui（若已載入）。 */
(function () {
  'use strict';

  var KEY = 'sgs1:state';
  var DB_NAME = 'sgs1';
  var SAVE_PREFIX = 'SGS1:';
  var GAME_PREFIX = 'SGSG1:';
  var DEFAULT_PIN = '2468';

  var App = window.App = window.App || {};
  App.version = '0.1.0';

  // core.js 的位置決定資源根目錄，lab/ 底下的測試頁才找得到 vendor/。
  var scriptSrc = (document.currentScript && document.currentScript.src) || '';
  App.base = scriptSrc.replace(/js\/core\.js.*$/, '');

  /* ───────── 事件 ───────── */
  var listeners = {};
  App.on = function (evt, fn) {
    (listeners[evt] = listeners[evt] || []).push(fn);
    return function () {
      var list = listeners[evt] || [];
      var i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    };
  };
  App.emit = function (evt, payload) {
    (listeners[evt] || []).slice().forEach(function (fn) {
      try { fn(payload); } catch (e) { console.error('[App.emit ' + evt + ']', e); }
    });
  };

  /* ───────── 小工具 ───────── */
  var util = App.util = {
    uid: function (prefix) {
      return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    },
    clamp: function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; },
    debounce: function (fn, ms) {
      var t = 0;
      var wrapped = function () {
        var args = arguments, self = this;
        clearTimeout(t);
        t = setTimeout(function () { fn.apply(self, args); }, ms);
      };
      wrapped.cancel = function () { clearTimeout(t); };
      return wrapped;
    },
    today: function (d) {
      d = d || new Date();
      var p = function (n) { return n < 10 ? '0' + n : '' + n; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    },
    clone: function (o) { return JSON.parse(JSON.stringify(o)); },
    esc: function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    // FNV-1a。PIN 只是防誤觸，不是資安機制，所以不需要密碼學雜湊。
    hash: function (s) {
      var h = 0x811c9dc5;
      s = 'sgs:' + s;
      for (var i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
      }
      return h.toString(16);
    }
  };

  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }

  // 把預設值補進舊存檔缺少的欄位（不覆蓋已有的）。
  function fill(target, defs) {
    Object.keys(defs).forEach(function (k) {
      if (target[k] === undefined || target[k] === null && defs[k] !== null) {
        target[k] = util.clone(defs[k]);
      } else if (isObj(defs[k]) && isObj(target[k])) {
        fill(target[k], defs[k]);
      } else if (isObj(defs[k]) !== isObj(target[k]) || Array.isArray(defs[k]) !== Array.isArray(target[k])) {
        target[k] = util.clone(defs[k]);   // 形狀不對（被亂改過）就還原成預設
      }
    });
    return target;
  }

  /* ───────── 狀態 ───────── */
  function defaults() {
    return {
      v: 1,
      profile: { nick: '', suit: '#ff7a59', createdAt: 0 },
      settings: { quality: 'auto', reduceMotion: false, bigText: false, sound: true },
      course: { plan: '8', sessions: [], opened: 1 },
      progress: { steps: {}, visited: {}, explore: {} },
      games: {},
      currentGame: null,
      models: {},
      works: [],
      log: { days: {}, stuck: [] },
      admin: { pin: '' }
    };
  }

  function migrate(s) {
    if (!isObj(s)) return defaults();
    // v1 是第一版；之後升版在這裡逐版轉換，不可丟資料。
    s.v = 1;
    return fill(s, defaults());
  }

  var storageOK = true;
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? migrate(JSON.parse(raw)) : defaults();
    } catch (e) {
      console.warn('[core] 讀取存檔失敗，使用全新存檔', e);
      storageOK = false;
      return defaults();
    }
  }

  App.state = load();

  function writeNow() {
    try {
      localStorage.setItem(KEY, JSON.stringify(App.state));
      storageOK = true;
    } catch (e) {
      // 容量滿或無痕模式：作品仍在記憶體裡，提醒孩子用存檔文字備份。
      if (storageOK) {
        storageOK = false;
        console.warn('[core] 寫入存檔失敗', e);
        App.emit('storage-error', e);
      }
    }
  }
  var writeSoon = util.debounce(writeNow, 300);
  App.save = function (now) {
    if (now) { writeSoon.cancel(); writeNow(); } else { writeSoon(); }
    App.emit('state');
  };
  App.storageOK = function () { return storageOK; };

  window.addEventListener('pagehide', function () { writeSoon.cancel(); writeNow(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { writeSoon.cancel(); writeNow(); }
  });

  /* ───────── PIN ───────── */
  App.checkPin = function (pin) {
    var want = App.state.admin.pin || util.hash(DEFAULT_PIN);
    return util.hash(String(pin)) === want;
  };
  App.setPin = function (pin) {
    App.state.admin.pin = util.hash(String(pin));
    App.save(true);
  };

  /* ───────── 設定與畫質 ───────── */
  var detected = null;
  function detectQuality() {
    if (detected) return detected;
    detected = 'med';
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) { detected = 'low'; return detected; }
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      var name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      var cores = navigator.hardwareConcurrency || 4;
      var mem = navigator.deviceMemory || 4;
      if (/swiftshader|llvmpipe|software|basic render/i.test(name) || cores <= 2 || mem <= 2) detected = 'low';
      else if (cores >= 8 && mem >= 8 && !/intel|mali|adreno|powervr/i.test(name)) detected = 'high';
    } catch (e) { detected = 'low'; }
    return detected;
  }

  var QUALITY = {
    low: { pixelRatio: 1, antialias: false, shadows: false, particles: 0.4, stars: 300, drawDist: 40 },
    med: { pixelRatio: 1.5, antialias: true, shadows: false, particles: 0.7, stars: 800, drawDist: 70 },
    high: { pixelRatio: 2, antialias: true, shadows: true, particles: 1, stars: 1500, drawDist: 120 }
  };

  Object.defineProperty(App, 'quality', {
    get: function () {
      var q = App.state.settings.quality;
      return QUALITY[q] ? q : detectQuality();
    }
  });
  Object.defineProperty(App, 'q', {
    get: function () {
      var q = util.clone(QUALITY[App.quality]);
      q.pixelRatio = Math.min(q.pixelRatio, window.devicePixelRatio || 1);
      return q;
    }
  });

  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  App.reduceMotion = function () {
    return !!(App.state.settings.reduceMotion || (motionQuery && motionQuery.matches));
  };

  function applySettings() {
    var root = document.documentElement;
    root.dataset.quality = App.quality;
    if (App.reduceMotion()) root.dataset.motion = 'reduce'; else delete root.dataset.motion;
    if (App.state.settings.bigText) root.dataset.bigtext = '1'; else delete root.dataset.bigtext;
  }
  App.setSetting = function (key, value) {
    App.state.settings[key] = value;
    applySettings();
    App.save();
    App.emit('settings', { key: key, value: value });
  };
  applySettings();

  /* ───────── 場次與開放 ───────── */
  App.openAll = false;

  App.course = {
    apply: function (planId) {
      var plans = (window.DATA && DATA.plans) || {};
      if (!plans[planId]) return false;
      var c = App.state.course;
      c.plan = planId;
      c.sessions = util.clone(plans[planId]).map(function (s) { s.date = s.date || ''; return s; });
      c.opened = util.clamp(c.opened || 1, 1, c.sessions.length);
      App.save();
      App.emit('unlock');
      return true;
    },
    setOpened: function (n) {
      var c = App.state.course;
      c.opened = util.clamp(Math.round(n) || 1, 1, Math.max(1, c.sessions.length));
      App.save();
      App.emit('unlock');
    },
    // 這一艙排在第幾場（1 起算）；沒排進任何一場回傳 0。
    sessionOf: function (zone) {
      var list = App.state.course.sessions;
      for (var i = 0; i < list.length; i++) {
        if (list[i].zones.indexOf(zone) >= 0) return i + 1;
      }
      return 0;
    }
  };

  App.hasMission = function (n) {
    return App.openAll || n <= App.state.course.opened;
  };
  App.zoneOpen = function (zone) {
    if (App.openAll) return true;
    var n = App.course.sessionOf(zone);
    return n > 0 && n <= App.state.course.opened;
  };

  /* ───────── 進度與追蹤 ───────── */
  function zoneData(zone) {
    return window.DATA && DATA.zone ? DATA.zone(zone) : null;
  }

  App.stepDone = function (zone, step) {
    var z = App.state.progress.steps[zone];
    return !!(z && z[step]);
  };

  App.zoneProgress = function (zone) {
    var z = zoneData(zone);
    var steps = z ? z.steps.filter(function (s) { return !s.optional; }) : [];
    var done = steps.filter(function (s) { return App.stepDone(zone, s.id); }).length;
    return { done: done, total: steps.length, complete: steps.length > 0 && done === steps.length };
  };

  App.markStep = function (zone, step) {
    if (App.stepDone(zone, step)) return false;
    var z = zoneData(zone);
    var def = z && z.steps.filter(function (s) { return s.id === step; })[0];
    if (!def) { console.warn('[core] 未定義的步驟', zone, step); return false; }
    var wasComplete = App.zoneProgress(zone).complete;
    var steps = App.state.progress.steps;
    (steps[zone] = steps[zone] || {})[step] = Date.now();
    App.track('step');
    App.save();
    App.emit('step', { zone: zone, step: step });
    var nowComplete = App.zoneProgress(zone).complete;
    if (App.ui) {
      if (nowComplete && !wasComplete) {
        App.ui.toast(z.name + '的任務都做完了', { kind: 'good', icon: 'star', ms: 3600 });
      } else {
        App.ui.toast('完成：' + def.text, { kind: 'good', icon: 'check' });
      }
      App.ui.sfx('good');
    }
    if (nowComplete && !wasComplete) App.emit('zone-complete', { zone: zone });
    return true;
  };

  function day() {
    var days = App.state.log.days;
    var k = util.today();
    return days[k] = days[k] || { min: 0, stuck: 0, kinds: {} };
  }
  App.track = function (kind, n) {
    var d = day();
    d.kinds[kind] = (d.kinds[kind] || 0) + (n === undefined ? 1 : n);
    writeSoon();   // 追蹤不值得觸發 'state' 事件重畫介面
  };
  App.stuck = function (zone, kind, note) {
    day().stuck += 1;
    var list = App.state.log.stuck;
    list.push({ ts: Date.now(), zone: zone || '', kind: kind || '', note: note || '' });
    if (list.length > 300) list.splice(0, list.length - 300);
    App.save();
  };

  // 專注分鐘：這一分鐘內有真的動手（按鍵或點擊）就算一分鐘。只給老師看。
  var lastMinute = 0;
  function touch() {
    var m = Math.floor(Date.now() / 60000);
    if (m === lastMinute) return;
    lastMinute = m;
    var d = day();
    if (d.last === m) return;   // 同一分鐘內重新整理不重複計
    d.last = m;
    d.min += 1;
    writeSoon();
  }
  window.addEventListener('pointerdown', touch, { capture: true, passive: true });
  window.addEventListener('keydown', touch, { capture: true, passive: true });

  /* ───────── 繪圖輔助 ───────── */
  var gfx = App.gfx = {
    // r128 沒有色彩管理：螢幕上看到的 hex 要先轉成線性空間再給材質。
    color: function (hex) {
      return new THREE.Color(hex).convertSRGBToLinear();
    },
    canvasTexture: function (canvas) {
      var t = new THREE.CanvasTexture(canvas);
      t.encoding = THREE.sRGBEncoding;
      return t;
    },
    disposeMaterial: function (m) {
      if (!m) return;
      Object.keys(m).forEach(function (k) {
        var v = m[k];
        if (v && v.isTexture) v.dispose();
      });
      if (m.uniforms) {
        Object.keys(m.uniforms).forEach(function (k) {
          var v = m.uniforms[k] && m.uniforms[k].value;
          if (v && v.isTexture) v.dispose();
        });
      }
      m.dispose();
    },
    disposeTree: function (root) {
      if (!root) return;
      root.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (Array.isArray(o.material)) o.material.forEach(gfx.disposeMaterial);
        else if (o.material) gfx.disposeMaterial(o.material);
      });
      if (root.background && root.background.isTexture) root.background.dispose();
    }
  };

  /* ───────── 舞台（renderer guard） ───────── */
  var aliveStages = [];
  var currentScreen = null;   // 目前畫面；新建的舞台掛在它身上，離開時一起釋放

  function createStage(container, opts) {
    opts = opts || {};
    var q = App.q;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: q.antialias,
        alpha: !!opts.alpha,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: !!opts.preserve
      });
    } catch (e) {
      var msg = document.createElement('p');
      msg.className = 'stage-fail';
      msg.textContent = '這台電腦現在開不了 3D 畫面。可以重新整理試試看，或請老師幫忙。';
      container.appendChild(msg);
      throw e;
    }
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.setPixelRatio(q.pixelRatio);
    if (!opts.alpha) renderer.setClearColor(new THREE.Color(opts.clear || '#141a3a'), 1); // r128：清除色不經輸出編碼，直接用 sRGB 值
    if (q.shadows && opts.shadows !== false) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    var canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.outline = 'none';
    container.appendChild(canvas);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(opts.fov || 50, 1, opts.near || 0.1, opts.far || 500);

    var frameFns = [], resizeFns = [], tracked = [];
    var running = false, disposed = false, raf = 0, last = 0, time = 0;

    var st = {
      renderer: renderer, scene: scene, camera: camera, canvas: canvas, quality: q,
      width: 1, height: 1,
      render: function () { renderer.render(scene, camera); },
      onFrame: function (fn) {
        frameFns.push(fn);
        return function () { var i = frameFns.indexOf(fn); if (i >= 0) frameFns.splice(i, 1); };
      },
      onResize: function (fn) {
        resizeFns.push(fn);
        fn(st.width, st.height);
        return function () { var i = resizeFns.indexOf(fn); if (i >= 0) resizeFns.splice(i, 1); };
      },
      track: function (x) { tracked.push(x); return x; },
      start: function () {
        if (running || disposed) return;
        running = true;
        last = 0;
        raf = requestAnimationFrame(loop);
      },
      stop: function () {
        running = false;
        cancelAnimationFrame(raf);
      },
      dispose: function () {
        if (disposed) return;
        disposed = true;
        st.stop();
        if (ro) ro.disconnect();
        window.removeEventListener('resize', resize);
        tracked.forEach(function (x) {
          try { if (x && x.dispose) x.dispose(); } catch (e) { console.warn(e); }
        });
        gfx.disposeTree(scene);
        renderer.renderLists.dispose();
        renderer.dispose();
        try { renderer.forceContextLoss(); } catch (e) { /* 已經遺失就算了 */ }
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
        frameFns.length = resizeFns.length = tracked.length = 0;
        var i = aliveStages.indexOf(st);
        if (i >= 0) aliveStages.splice(i, 1);
        if (st.owner) {
          var j = st.owner.stages.indexOf(st);
          if (j >= 0) st.owner.stages.splice(j, 1);
        }
      }
    };

    function resize() {
      var w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
      if (w === st.width && h === st.height) return;
      st.width = w; st.height = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      resizeFns.forEach(function (fn) { fn(w, h); });
      if (!running && !disposed) st.render();
    }
    var ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(container); else window.addEventListener('resize', resize);
    resize();

    function loop(now) {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      if (document.hidden) { last = 0; return; }
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      time += dt;
      for (var i = 0; i < frameFns.length; i++) frameFns[i](dt, time);
      st.render();
    }

    aliveStages.push(st);
    if (currentScreen) { st.owner = currentScreen; currentScreen.stages.push(st); }
    return st;
  }

  App.stage = {
    create: createStage,
    alive: function () { return aliveStages.length; }
  };

  /* ───────── 路由 ───────── */
  var screens = {}, zones = {};
  var hist = [];
  var booted = false;

  App.registerScreen = function (id, def) { screens[id] = def; };
  App.registerZone = function (id, def) { zones[id] = def; };
  App.hasZone = function (id) { return !!zones[id]; };
  App.hasScreen = function (id) { return !!screens[id]; };
  App.route = { name: '', params: {} };

  function parse(route, params) {
    if (isObj(route)) return { name: route.name, params: route.params || {} };
    route = String(route || '');
    if (route.indexOf('zone:') === 0) {
      var p = util.clone(params || {});
      p.id = route.slice(5);
      return { name: 'zone', params: p };
    }
    return { name: route, params: params || {} };
  }
  function toHash(r) {
    return r.name === 'zone' ? '#/zone/' + r.params.id : '#/' + r.name;
  }
  function fromHash() {
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    if (!parts[0]) return null;
    if (parts[0] === 'zone' && parts[1]) return { name: 'zone', params: { id: parts[1] } };
    return { name: parts[0], params: {} };
  }
  function same(a, b) {
    return a && b && a.name === b.name && (a.params.id || '') === (b.params.id || '');
  }

  function leave() {
    var s = currentScreen;
    if (!s) return;
    currentScreen = null;
    try { if (typeof s.cleanup === 'function') s.cleanup(); } catch (e) { console.error('[core] cleanup 失敗', e); }
    s.stages.slice().forEach(function (st) { st.dispose(); });
    if (s.root.parentNode) s.root.parentNode.removeChild(s.root);
  }

  function failScreen(root, err) {
    root.textContent = '';
    var box = document.createElement('div');
    box.className = 'screen-fail';
    var p = document.createElement('p');
    p.textContent = '這個畫面暫時打不開。作品都還在，先回任務中心看看。';
    var b = document.createElement('button');
    b.className = 'btn btn--primary';
    b.textContent = '回任務中心';
    b.addEventListener('click', function () { App.go('command'); });
    box.appendChild(p); box.appendChild(b);
    root.appendChild(box);
    console.error('[core] 畫面開啟失敗', err);
  }

  // 依目前狀態把想去的地方轉成真正能去的地方。
  function resolve(r) {
    if (!App.state.profile.nick && r.name !== 'checkin') return { name: 'checkin', params: { next: r } };
    if (r.name === 'checkin' && App.state.profile.nick && !r.params.edit) r = { name: 'hub', params: {} };
    if (r.name === 'zone') {
      if (!zoneData(r.params.id)) r = { name: 'hub', params: {} };
      else if (!App.zoneOpen(r.params.id)) {
        if (App.ui) App.ui.toast('這一艙還在準備，之後就會開放', { kind: 'think', icon: 'lock' });
        r = { name: 'hub', params: {} };
      }
    }
    if (r.name === 'hub' && !screens.hub) r = { name: 'command', params: {} };
    if (r.name !== 'zone' && !screens[r.name]) r = { name: screens.command ? 'command' : r.name, params: {} };
    return r;
  }

  App.go = function (route, params, opts) {
    opts = opts || {};
    var r = resolve(parse(route, params));
    if (same(r, App.route) && currentScreen && !opts.force) return;
    leave();

    var host = document.getElementById('app') || document.body;
    var root = document.createElement('div');
    root.className = 'screen';
    root.dataset.screen = r.name === 'zone' ? 'zone-' + r.params.id : r.name;
    host.appendChild(root);

    var scr = currentScreen = { root: root, stages: [], cleanup: null, route: r };
    App.route = r;
    if (!opts.back) hist.push(r);
    if (hist.length > 30) hist.shift();
    if (toHash(r) !== location.hash) {
      try { history.replaceState(null, '', location.pathname + location.search + toHash(r)); }
      catch (e) { location.hash = toHash(r); }
    }

    var ctx = {
      params: r.params,
      exit: function () { App.go('hub'); },
      stage: function (container, o) { return createStage(container, o); }
    };
    var def;
    if (r.name === 'zone') {
      ctx.zone = r.params.id;
      ctx.data = zoneData(r.params.id);
      def = zones[r.params.id] || App.zoneStub;
      App.state.progress.visited[r.params.id] = App.state.progress.visited[r.params.id] || Date.now();
      App.track('visit.' + r.params.id);
    } else {
      def = screens[r.name];
    }
    try {
      if (!def) throw new Error('沒有註冊的畫面：' + r.name);
      scr.cleanup = def.open(root, ctx) || null;
    } catch (e) {
      failScreen(root, e);
    }
    App.emit('route', r);
  };

  App.back = function () {
    hist.pop();                      // 目前這一頁
    var prev = hist.pop();
    App.go(prev || 'hub', null, { force: true });
  };

  window.addEventListener('hashchange', function () {
    if (!booted) return;
    var r = fromHash();
    if (r && !same(r, App.route)) App.go(r);
  });

  /* ───────── IndexedDB（只放可重新產生的縮圖） ───────── */
  var memBlobs = {};
  var dbPromise = null;
  function db() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      try {
        var req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function () { req.result.createObjectStore('blobs'); };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
    return dbPromise;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      if (!d) return undefined;
      return new Promise(function (resolve) {
        var t = d.transaction('blobs', mode);
        var req = fn(t.objectStore('blobs'));
        t.oncomplete = function () { resolve(req && req.result); };
        t.onerror = t.onabort = function () { resolve(undefined); };
      });
    });
  }
  App.blobs = {
    put: function (key, value) {
      memBlobs[key] = value;
      return tx('readwrite', function (s) { return s.put(value, key); });
    },
    get: function (key) {
      if (key in memBlobs) return Promise.resolve(memBlobs[key]);
      return tx('readonly', function (s) { return s.get(key); }).then(function (v) {
        if (v !== undefined) memBlobs[key] = v;
        return v;
      });
    },
    del: function (key) {
      delete memBlobs[key];
      return tx('readwrite', function (s) { return s.delete(key); });
    }
  };

  /* ───────── 作品資料 ───────── */
  var sigs = {};
  // 紀錄類欄位（回饋卡、定版、導覽詞、發射）不算「改遊戲」
  var NOT_EDIT = { updatedAt: 1, feedback: 1, versions: 1, notes: 1, tour: 1, launchedAt: 1 };
  function sigOf(item) {
    return JSON.stringify(item, function (k, v) { return this === item && NOT_EDIT[k] ? undefined : v; });
  }
  // 第一次讀到時記下原樣；之後只有 put 會更新
  function remember(item) { if (item && item.id) sigs[item.id] = sigOf(item); }
  function table(name) {
    return {
      list: function () {
        var t = App.state[name];
        return Object.keys(t).map(function (k) { return t[k]; })
          .sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      },
      get: function (id) { var it = App.state[name][id] || null; if (it && !(it.id in sigs)) remember(it); return it; },
      put: function (item) {
        if (!item.id) item.id = util.uid(name === 'games' ? 'g' : 'm');
        item.createdAt = item.createdAt || Date.now();
        // 內容真的變了才更新「最後修改」時間（只是進出艙不算）
        if (sigs[item.id] !== sigOf(item)) item.updatedAt = Date.now();
        remember(item);
        App.state[name][item.id] = item;
        App.save();
        return item;
      },
      remove: function (id) {
        delete App.state[name][id];
        App.state.works = App.state.works.filter(function (w) { return w.ref !== id; });
        if (name === 'games' && App.state.currentGame === id) App.state.currentGame = null;
        if (name === 'models') Object.keys(App.state.games).forEach(function (k) {
          var g = App.state.games[k];
          if (g.hero && g.hero.model === id) g.hero.model = 'builtin:astronaut';
        });
        App.blobs.del('thumb:' + id);
        App.save();
      }
    };
  }
  App.games = table('games');
  App.models = table('models');
  App.games.current = function () {
    var id = App.state.currentGame;
    var g = (id && App.state.games[id]) || null;
    if (g && !(g.id in sigs)) remember(g);
    return g;
  };
  App.games.setCurrent = function (id) {
    App.state.currentGame = App.state.games[id] ? id : null;
    App.save();
  };
  App.works = {
    list: function () { return App.state.works.slice().sort(function (a, b) { return b.ts - a.ts; }); },
    add: function (w) {
      var list = App.state.works;
      var old = list.filter(function (x) { return x.kind === w.kind && x.ref === w.ref; })[0];
      if (old) { old.title = w.title; old.ts = Date.now(); }
      else list.push({ id: util.uid('w'), kind: w.kind, ref: w.ref, title: w.title || '', ts: Date.now() });
      App.save();
    }
  };

  /* ───────── 備份 ───────── */
  function toB64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(s);
  }
  function fromB64(text) {
    var s = atob(text);
    var bytes = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return bytes;
  }
  function pipe(bytes, stream) {
    return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()
      .then(function (buf) { return new Uint8Array(buf); });
  }
  function pack(prefix, obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    var plain = function () { return prefix + 'J' + toB64(bytes); };
    if (!window.CompressionStream) return Promise.resolve(plain());
    return pipe(bytes, new CompressionStream('gzip'))
      .then(function (z) { return prefix + 'Z' + toB64(z); })
      .catch(plain);
  }
  function unpack(prefix, text) {
    text = String(text || '').replace(/\s+/g, '');
    var what = prefix === GAME_PREFIX ? '分享碼' : '存檔文字';
    if (text.indexOf(prefix) !== 0) {
      if (prefix === GAME_PREFIX && text.indexOf(SAVE_PREFIX) === 0) return Promise.reject(new Error('這是整份存檔，不是分享碼。請到任務中心的「設定」載入。'));
      if (prefix === SAVE_PREFIX && text.indexOf(GAME_PREFIX) === 0) return Promise.reject(new Error('這是遊戲分享碼，不是存檔。請到試飛場或展覽廳貼上。'));
      return Promise.reject(new Error('這段文字不是製造站的' + what + '。請確認有從頭複製到尾。'));
    }
    var mode = text.charAt(prefix.length);
    var bytes;
    var short = new Error(what + '好像少了一段。請重新複製完整的文字。');
    try { bytes = fromB64(text.slice(prefix.length + 1)); }
    catch (e) { return Promise.reject(short); }
    var done = function (b) {
      try { return JSON.parse(new TextDecoder().decode(b)); } catch (e) { throw short; }
    };
    if (mode === 'J') return Promise.resolve(bytes).then(done);
    if (mode === 'Z' && window.DecompressionStream) {
      return pipe(bytes, new DecompressionStream('gzip')).then(done).catch(function () { throw short; });
    }
    return Promise.reject(new Error('這個瀏覽器讀不了這種存檔文字，請改用 Chrome 或 Edge。'));
  }

  function replaceState(obj) {
    if (!isObj(obj) || !isObj(obj.profile)) throw new Error('存檔內容不完整。');
    App.state = migrate(obj);
    if (App.state.course.sessions.length === 0) App.course.apply(App.state.course.plan);
    applySettings();
    App.save(true);
    App.emit('settings', {});
    App.emit('unlock');
  }

  App.backup = {
    PREFIX: SAVE_PREFIX,
    GAME_PREFIX: GAME_PREFIX,
    toText: function () { return pack(SAVE_PREFIX, App.state); },
    fromText: function (text) { return unpack(SAVE_PREFIX, text).then(replaceState); },
    toJSON: function () { return JSON.stringify(App.state); },
    fromJSON: function (text) { replaceState(JSON.parse(text)); },
    download: function () {
      var name = '製造站存檔-' + (App.state.profile.nick || '太空人') + '-' + util.today() + '.json';
      var url = URL.createObjectURL(new Blob([App.backup.toJSON()], { type: 'application/json' }));
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    },
    // 分享碼帶著遊戲用到的方塊模型，別人匯入後才看得到同樣的主角。
    gameToText: function (game) {
      var models = {};
      var want = [game.hero && game.hero.model];
      Object.keys(game.kinds || {}).forEach(function (k) { want.push(game.kinds[k].model); });
      ((game.level && game.level.things) || []).forEach(function (t) { want.push(t.model); });
      want.forEach(function (id) {
        if (id && App.state.models[id]) models[id] = App.state.models[id];
      });
      return pack(GAME_PREFIX, { game: game, models: models });
    },
    gameFromText: function (text) {
      return unpack(GAME_PREFIX, text).then(function (p) {
        if (!window.Engine || !Engine.game || !Engine.game.sanitize) throw new Error('遊戲引擎還沒準備好。');
        if (!isObj(p) || !isObj(p.game)) throw new Error('分享碼內容不完整。');
        return Engine.game.sanitizePack(p);
      });
    },
    reset: function () {
      var pin = App.state.admin.pin;
      App.state = defaults();
      App.state.admin.pin = pin;
      App.course.apply('8');
      applySettings();
      App.save(true);
    }
  };

  /* ───────── 延遲載入 ───────── */
  var LIBS = {
    blockly: ['vendor/blockly/blockly_compressed.js', 'vendor/blockly/blocks_compressed.js', 'vendor/blockly/msg/zh-hant.js'],
    orbit: ['vendor/three/OrbitControls.js'],
    gltf: ['vendor/three/GLTFExporter.js']
  };
  var loading = {};
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = App.base + src;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('載入失敗：' + src)); };
      document.head.appendChild(s);
    });
  }
  App.need = function (name) {
    if (loading[name]) return loading[name];
    var files = LIBS[name];
    if (!files) return Promise.reject(new Error('未知的函式庫：' + name));
    // 依序載入：後面的檔案依賴前面的全域變數。
    loading[name] = files.reduce(function (p, f) {
      return p.then(function () { return loadScript(f); });
    }, Promise.resolve()).catch(function (e) { delete loading[name]; throw e; });
    return loading[name];
  };

  /* ───────── 開機 ───────── */
  // main.js 在所有檔案載入後呼叫；lab 測試頁可傳 { router: false } 只初始化資料。
  App.boot = function (opts) {
    opts = opts || {};
    var c = App.state.course;
    if (!c.sessions.length) App.course.apply(c.plan || '8');

    var qs = new URLSearchParams(location.search);
    var plan = qs.get('plan');
    if (plan && plan !== c.plan) App.course.apply(plan);
    var open = qs.get('open');
    if (open === 'all') App.openAll = true;
    else if (open && +open > App.state.course.opened) App.course.setOpened(+open);

    applySettings();
    booted = true;
    if (opts.router === false) return;
    App.go(fromHash() || 'hub');
  };
})();
