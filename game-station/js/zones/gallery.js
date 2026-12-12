/* zones/gallery.js — 擁有者：zone-gallery（第 9 艙）
 * 星系展覽廳：孩子的每一款遊戲是一顆星球。發射星球、寫導覽詞、產生分享碼、登陸別人的星球、領取證書。
 * 同一時間只留一個 WebGL 舞台：登陸別人的星球時先釋放星系，回來再重建。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;
  var Z = 'gallery';
  var FONT = "'Huninn', 'Microsoft JhengHei', 'PingFang TC', sans-serif";

  var CHEERS = [
    '你把一個想法變成了別人可以玩的遊戲，這就是工程師在做的事。',
    '你試了、聽了別人的話、又改得更好。繼續做下去吧。',
    '每一個好玩的遊戲，都是從一次一次的修改開始的。',
    '你的星球已經在星系裡發光了。下一顆會是什麼樣子？'
  ];

  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }
  function hashStr(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function isVisitor(g) { return !!(g.author && g.author !== App.state.profile.nick); }
  function friendlyError(e) {
    if (App.testflight && App.testflight.friendlyError) return App.testflight.friendlyError(e);
    return (e && e.message) || '這段分享碼讀不出來。';
  }

  // 星球的顏色：關卡裡最多的方塊顏色；天空當作大氣與光環。
  function planetColors(game) {
    var sky = (Engine.SKIES[game.look && game.look.sky] || Engine.SKIES.nebula).c;
    var main = '#6cc76a', second = '#a5794f';
    try {
      var grid = Engine.level.decode(game);
      var n = {};
      for (var i = 0; i < grid.data.length; i++) { var b = grid.data[i]; if (b) n[b] = (n[b] || 0) + 1; }
      var ids = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; });
      var B = Engine.game.BLOCKS;
      if (ids[0] && B[ids[0]]) main = B[ids[0]].color;
      if (ids[1] && B[ids[1]]) second = B[ids[1]].color;
    } catch (e) { /* 關卡讀不到就用預設色 */ }
    return { main: main, second: second, sky: sky };
  }

  function planetTexture(c) {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 128;
    var x = cv.getContext('2d');
    x.fillStyle = c.main; x.fillRect(0, 0, 256, 128);
    // 幾條起伏的色帶，看起來像有大陸和雲
    var bands = [c.second, c.sky[2], c.main, c.second, c.sky[1]];
    for (var i = 0; i < 9; i++) {
      x.fillStyle = bands[i % bands.length];
      x.globalAlpha = 0.55;
      x.beginPath();
      var y0 = 8 + i * 13, amp = 4 + (i % 3) * 3;
      x.moveTo(0, y0);
      for (var px = 0; px <= 256; px += 16) x.lineTo(px, y0 + Math.sin(px / 30 + i) * amp);
      for (px = 256; px >= 0; px -= 16) x.lineTo(px, y0 + 6 + Math.cos(px / 26 + i) * amp);
      x.closePath(); x.fill();
    }
    x.globalAlpha = 1;
    return App.gfx.canvasTexture(cv);
  }

  function radialTexture(inner, outer) {
    var cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    var x = cv.getContext('2d');
    var g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner); g.addColorStop(0.35, inner); g.addColorStop(1, outer);
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return App.gfx.canvasTexture(cv);
  }

  // 名字標籤：畫在 canvas 上，字型載入後再重畫一次
  function drawLabel(cv, text, lit) {
    var x = cv.getContext('2d');
    x.font = '44px ' + FONT;
    var w = Math.min(560, Math.ceil(x.measureText(text).width) + 48);
    cv.width = w; cv.height = 72;
    x = cv.getContext('2d');
    x.font = '44px ' + FONT;
    x.textBaseline = 'middle'; x.textAlign = 'center';
    var r = 30;
    x.fillStyle = lit ? 'rgba(255,249,238,0.95)' : 'rgba(42,52,112,0.85)';
    x.strokeStyle = lit ? '#1b2040' : 'rgba(163,168,196,0.9)';
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(r + 2, 2); x.lineTo(w - r - 2, 2); x.arc(w - r - 2, 36, 34, -Math.PI / 2, Math.PI / 2); x.lineTo(r + 2, 70); x.arc(r + 2, 36, 34, Math.PI / 2, Math.PI * 1.5);
    x.closePath(); x.fill(); x.stroke();
    x.fillStyle = lit ? '#1b2040' : '#e9dcc0';
    var t = text;
    while (x.measureText(t).width > w - 40 && t.length > 1) t = t.slice(0, -1);
    if (t !== text) t = t.slice(0, -1) + '…';
    x.fillText(t, w / 2, 38);
  }

  // 背景：深藍到紫的漸層，加幾團淡淡的星雲
  function backdrop() {
    var cv = document.createElement('canvas');
    cv.width = 512; cv.height = 256;
    var x = cv.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#0b1030'); g.addColorStop(0.6, '#1d2551'); g.addColorStop(1, '#3b2a70');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    [[90, 70, 120, 'rgba(155,123,255,0.22)'], [400, 60, 140, 'rgba(77,181,255,0.16)'], [300, 200, 160, 'rgba(255,111,163,0.12)']].forEach(function (b) {
      var r = x.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
      r.addColorStop(0, b[3]); r.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = r; x.fillRect(0, 0, 512, 256);
    });
    return App.gfx.canvasTexture(cv);
  }

  /* ───────── 星系舞台 ───────── */
  function galaxy(container, opts) {
    var st = App.stage.create(container, { clear: '#0d1230', fov: 42, near: 0.1, far: 300 });
    var scene = st.scene, camera = st.camera;
    var reduce = App.reduceMotion();
    var disposed = false;
    // 鏡頭往左偏一點：左下角有「跟著做」面板，星系和發射台要露在右邊
    camera.position.set(-3.2, 13, 22);
    camera.lookAt(-3.2, -1.2, 3.2);
    scene.background = backdrop();

    scene.add(new THREE.HemisphereLight(App.gfx.color('#ffffff'), App.gfx.color('#2a3470'), 0.55));
    var sunLight = new THREE.PointLight(App.gfx.color('#fff1c9'), 1.3, 60, 1.2);
    scene.add(sunLight);

    // 星空
    var n = (App.q && App.q.stars) || 600;
    var pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2, r = 70 + Math.random() * 40;
      pos[i * 3] = Math.cos(a) * Math.cos(b) * r; pos[i * 3 + 1] = Math.sin(b) * r; pos[i * 3 + 2] = Math.sin(a) * Math.cos(b) * r;
    }
    var sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: App.gfx.color('#fff9ee'), size: 0.35, sizeAttenuation: true })));

    // 中央的恆星
    var sun = new THREE.Mesh(new THREE.SphereGeometry(1.5, 32, 20), new THREE.MeshBasicMaterial({ color: App.gfx.color('#ffd76a') }));
    scene.add(sun);
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,214,110,0.9)', 'rgba(255,150,60,0)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.scale.set(7, 7, 1);
    scene.add(glow);

    // 發射台
    var PAD_Z = 10.5, PAD_Y = -1.2;
    var pad = new THREE.Group();
    var padTop = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.35, 6), new THREE.MeshStandardMaterial({ color: App.gfx.color('#5d648c'), roughness: 0.7 }));
    padTop.scale.set(5.6, 1, 1.5);
    pad.add(padTop);
    var stripe = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.08, 0.18), new THREE.MeshBasicMaterial({ color: App.gfx.color('#ffc93c') }));
    stripe.position.set(0, 0.2, 1.1);
    pad.add(stripe);
    pad.position.set(0, PAD_Y, PAD_Z);
    scene.add(pad);

    var root = new THREE.Group();
    scene.add(root);
    var planets = [];
    var selectedId = null;
    var marker = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.07, 8, 48), new THREE.MeshBasicMaterial({ color: App.gfx.color('#ffc93c') }));
    marker.rotation.x = Math.PI / 2;
    marker.visible = false;
    scene.add(marker);
    var trail = [];
    var trailGeo = new THREE.SphereGeometry(0.12, 8, 6);
    var anim = null;
    var time = 0;

    function orbitPos(p, t, out) {
      var ang = p.phase + (reduce ? 0 : t * p.speed);
      out.set(Math.cos(ang) * p.r, 0, Math.sin(ang) * p.r);
      return out;
    }

    function clearPlanets() {
      planets.forEach(function (p) { root.remove(p.group); App.gfx.disposeTree(p.group); });
      planets = [];
    }
    function layout(launchId) {
      clearPlanets();
      var games = App.games.list();
      var lit = games.filter(function (g) { return g.launchedAt > 0; }).sort(function (a, b) { return a.launchedAt - b.launchedAt; });
      var dim = games.filter(function (g) { return !(g.launchedAt > 0); }).sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
      lit.forEach(function (g, i) { planets.push(makePlanet(g, true, i, lit.length)); });
      dim.forEach(function (g, i) { planets.push(makePlanet(g, false, i, dim.length)); });
      if (launchId) {
        var p = byId(launchId);
        if (p && !reduce) {
          var from = new THREE.Vector3(0, PAD_Y + 0.9, PAD_Z);
          anim = { p: p, from: from, t: 0, dur: 2.2 };
          p.group.position.copy(from);
        }
      }
      setSelected(selectedId);
    }
    function makePlanet(g, launched, i, count) {
      var c = planetColors(g);
      var group = new THREE.Group();
      var size = launched ? 0.75 : 0.55;
      var mat;
      if (launched) {
        mat = new THREE.MeshStandardMaterial({ map: planetTexture(c), roughness: 0.75, emissive: App.gfx.color(c.sky[2]), emissiveIntensity: 0.18 });
      } else {
        mat = new THREE.MeshStandardMaterial({ color: App.gfx.color('#8a8fa8'), roughness: 0.9 });
      }
      var sphere = new THREE.Mesh(new THREE.SphereGeometry(size, 28, 18), mat);
      sphere.userData.gameId = g.id;
      group.add(sphere);
      if (launched) {
        var ring = new THREE.Mesh(new THREE.RingGeometry(size * 1.35, size * 1.75, 48),
          new THREE.MeshBasicMaterial({ color: App.gfx.color(c.sky[2]), side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
        ring.rotation.x = -Math.PI / 2 + 0.45;
        group.add(ring);
        var halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,255,255,0.55)', 'rgba(255,255,255,0)'), color: App.gfx.color(c.sky[2]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        halo.scale.set(size * 4, size * 4, 1);
        group.add(halo);
      }
      // 名字
      var cv = document.createElement('canvas');
      var title = (g.title || '還沒取名的遊戲');
      drawLabel(cv, title, launched);
      var tex = App.gfx.canvasTexture(cv);
      var label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      var lh = 0.62;
      label.scale.set(lh * cv.width / cv.height, lh, 1);
      label.position.y = size + 0.75;
      label.renderOrder = 2;
      group.add(label);
      root.add(group);
      var p = { id: g.id, game: g, group: group, sphere: sphere, launched: launched, size: size, cv: cv, tex: tex, label: label, title: title };
      if (launched) {
        p.r = 3.3 + (i % 6) * 1.1;
        p.phase = i * 2.35 + 0.6;
        p.speed = 0.5 / Math.sqrt(p.r);
        // 軌道
        var pts = [];
        for (var k = 0; k <= 96; k++) { var a2 = k / 96 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a2) * p.r, 0, Math.sin(a2) * p.r)); }
        var orbit = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: App.gfx.color('#5d6bc4'), transparent: true, opacity: 0.55 }));
        p.orbit = orbit;
        root.add(orbit);
        orbitPos(p, time, group.position);
      } else {
        var spacing = Math.min(1.7, 9.5 / Math.max(1, count));
        group.position.set((i - (count - 1) / 2) * spacing, PAD_Y + 0.18 + size, PAD_Z);
        if (i % 2) label.position.y += 0.7;      // 相鄰的名字上下錯開，不要疊在一起
        if (count > 7) label.visible = false;   // 太多就只顯示選到的那一顆的名字
      }
      return p;
    }
    function byId(id) { return planets.filter(function (p) { return p.id === id; })[0] || null; }
    function setSelected(id) {
      selectedId = id;
      planets.forEach(function (p) {
        if (!p.launched && planets.filter(function (q) { return !q.launched; }).length > 7) p.label.visible = p.id === id;
      });
      marker.visible = !!byId(id);
    }

    var tmp = new THREE.Vector3();
    var offFrame = st.onFrame(function (dt) {
      if (disposed) return;
      if (!reduce) time += dt;
      planets.forEach(function (p) {
        if (!reduce) p.sphere.rotation.y += dt * 0.4;
        if (p.launched && (!anim || anim.p !== p)) orbitPos(p, time, p.group.position);
      });
      if (anim) {
        anim.t += dt;
        var k = Math.min(1, anim.t / anim.dur);
        var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        var to = orbitPos(anim.p, time, tmp);
        var mid = new THREE.Vector3((anim.from.x + to.x) / 2, 7, (anim.from.z + to.z) / 2);
        var gp = anim.p.group.position;
        var u = 1 - e;
        gp.set(u * u * anim.from.x + 2 * u * e * mid.x + e * e * to.x,
          u * u * anim.from.y + 2 * u * e * mid.y + e * e * to.y,
          u * u * anim.from.z + 2 * u * e * mid.z + e * e * to.z);
        // 尾巴的光點
        if (k < 1 && trail.length < 80) {
          var m = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color: App.gfx.color(Math.random() < 0.5 ? '#ffc93c' : '#ff7a59'), transparent: true, opacity: 1 }));
          m.position.copy(gp).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3));
          m.userData.life = 0.9;
          scene.add(m);
          trail.push(m);
        }
        if (k >= 1) { anim = null; if (opts.onLanded) opts.onLanded(); }
      }
      for (var i = trail.length - 1; i >= 0; i--) {
        var t = trail[i];
        t.userData.life -= dt;
        t.material.opacity = Math.max(0, t.userData.life / 0.9);
        t.scale.setScalar(0.4 + t.userData.life);
        if (t.userData.life <= 0) { scene.remove(t); t.material.dispose(); trail.splice(i, 1); }
      }
      var sp = byId(selectedId);
      if (sp) {
        marker.position.copy(sp.group.position);
        marker.scale.setScalar(sp.size / 0.75 * (1 + (reduce ? 0 : Math.sin(time * 3) * 0.06)));
      }
      if (!reduce) { sun.rotation.y += dt * 0.1; glow.material.rotation += dt * 0.05; }
    });

    // 點星球
    var ray = new THREE.Raycaster();
    var ndc = new THREE.Vector2();
    function pick(e) {
      var rect = st.canvas.getBoundingClientRect();
      ndc.set((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1);
      ray.setFromCamera(ndc, camera);
      var objs = [];
      planets.forEach(function (p) { objs.push(p.sphere, p.label); });
      var hit = ray.intersectObjects(objs, false)[0];
      if (!hit) return null;
      var o = hit.object;
      var p = planets.filter(function (q) { return q.sphere === o || q.label === o; })[0];
      return p ? p.id : null;
    }
    function onClick(e) { var id = pick(e); if (id && opts.onPick) opts.onPick(id); }
    function onMove(e) { st.canvas.style.cursor = pick(e) ? 'pointer' : ''; }
    st.canvas.addEventListener('click', onClick);
    st.canvas.addEventListener('pointermove', onMove);

    // 字型載入後重畫名字
    if (document.fonts && document.fonts.load) {
      document.fonts.load('44px Huninn').then(function () {
        if (disposed) return;
        planets.forEach(function (p) {
          drawLabel(p.cv, p.title, p.launched);
          p.tex.needsUpdate = true;
          p.label.scale.set(0.62 * p.cv.width / p.cv.height, 0.62, 1);
        });
      }, function () {});
    }

    st.track({ dispose: function () { trailGeo.dispose(); } });
    st.start();
    return {
      stage: st,
      layout: layout,
      select: setSelected,
      dispose: function () {
        if (disposed) return;
        disposed = true;
        offFrame();
        st.canvas.removeEventListener('click', onClick);
        st.canvas.removeEventListener('pointermove', onMove);
        st.dispose();
      }
    };
  }

  /* ───────── 證書 ───────── */
  function badgesGot() {
    return DATA.badges.filter(function (b) { try { return !!b.test(App); } catch (e) { return false; } });
  }

  function certData(game) {
    var got = badgesGot();
    var nick = App.state.profile.nick || '太空人';
    return {
      nick: nick,
      title: game.title || '我的遊戲',
      date: fmtDate(Date.now()),
      got: got,
      total: DATA.badges.length,
      cheer: CHEERS[hashStr(nick + game.id) % CHEERS.length]
    };
  }

  function certDom(d) {
    var stamps = el('div', { class: 'gl-cert__stamps' });
    DATA.badges.forEach(function (b) {
      var on = d.got.indexOf(b) >= 0;
      stamps.appendChild(el('span', { class: ['gl-stamp', on && 'is-on'], title: b.name, attrs: { 'aria-label': b.name + (on ? '（已蓋章）' : '（還沒蓋章）') } },
        ui.icon(on ? b.icon : 'star', 20)));
    });
    return el('div', { class: 'gl-cert', attrs: { role: 'img', 'aria-label': '遊戲工程師證書：' + d.nick } },
      el('div', { class: 'gl-cert__inner' },
        el('div', { class: 'gl-cert__seal' }, ui.icon('rocket', 34)),
        el('p', { class: 'gl-cert__kicker', text: '星際遊戲製造站' }),
        el('h2', { class: 'gl-cert__title', text: '遊戲工程師證書' }),
        el('p', { class: 'gl-cert__to', text: '這張證書頒給' }),
        el('p', { class: 'gl-cert__nick', text: d.nick }),
        el('p', { class: 'gl-cert__body' },
          el('span', { text: '你做出了遊戲' }),
          el('strong', { class: 'gl-cert__game', text: '《' + d.title + '》' }),
          el('span', { text: '，並把它發射到星系裡。' })),
        el('p', { class: 'gl-cert__cheer', text: d.cheer }),
        el('div', { class: 'gl-cert__stamprow' }, stamps, el('span', { class: 'gl-cert__count', text: '蓋了 ' + d.got.length + ' / ' + d.total + ' 個章' })),
        el('div', { class: 'gl-cert__foot' },
          el('span', { text: d.date }),
          el('span', { class: 'gl-cert__sign', text: '站上小幫手　嗶波' }))));
  }

  // 用 canvas 2D 重畫一張證書（不依賴 DOM 截圖），給「存成圖片」用。
  function certCanvas(d) {
    var W = 1600, H = 1130;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var x = cv.getContext('2d');
    function rr(x0, y0, w, h, r) {
      x.beginPath(); x.moveTo(x0 + r, y0); x.arcTo(x0 + w, y0, x0 + w, y0 + h, r); x.arcTo(x0 + w, y0 + h, x0, y0 + h, r);
      x.arcTo(x0, y0 + h, x0, y0, r); x.arcTo(x0, y0, x0 + w, y0, r); x.closePath();
    }
    x.fillStyle = '#141a3a'; x.fillRect(0, 0, W, H);
    // 星星
    for (var i = 0; i < 140; i++) {
      x.fillStyle = 'rgba(255,249,238,' + (0.3 + (i * 37 % 7) / 10) + ')';
      x.beginPath(); x.arc((i * 271) % W, (i * 613) % H, 1 + (i % 3), 0, Math.PI * 2); x.fill();
    }
    rr(50, 50, W - 100, H - 100, 40); x.fillStyle = '#fff9ee'; x.fill();
    x.lineWidth = 6; x.strokeStyle = '#1b2040'; x.stroke();
    rr(80, 80, W - 160, H - 160, 26); x.lineWidth = 3; x.setLineDash([14, 10]); x.strokeStyle = '#7c8cff'; x.stroke(); x.setLineDash([]);
    // 章
    x.beginPath(); x.arc(W / 2, 175, 58, 0, Math.PI * 2); x.fillStyle = '#ff7a59'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#1b2040'; x.stroke();
    x.fillStyle = '#fff9ee'; x.font = '60px ' + FONT; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('★', W / 2, 178);
    x.fillStyle = '#5d648c'; x.font = '34px ' + FONT; x.fillText('星際遊戲製造站', W / 2, 275);
    x.fillStyle = '#1b2040'; x.font = '88px ' + FONT; x.fillText('遊戲工程師證書', W / 2, 365);
    x.fillStyle = '#5d648c'; x.font = '36px ' + FONT; x.fillText('這張證書頒給', W / 2, 460);
    x.fillStyle = '#1b2040'; x.font = '96px ' + FONT; x.fillText(d.nick, W / 2, 555);
    x.fillStyle = '#ffc93c'; x.fillRect(W / 2 - 260, 612, 520, 8);
    x.fillStyle = '#363c66'; x.font = '40px ' + FONT;
    var line = '你做出了遊戲《' + d.title + '》，並把它發射到星系裡。';
    while (x.measureText(line).width > W - 280 && d.title.length) { d = Object.assign({}, d, { title: d.title.slice(0, -1) }); line = '你做出了遊戲《' + d.title + '…》，並把它發射到星系裡。'; }
    x.fillText(line, W / 2, 685);
    x.fillStyle = '#5d648c'; x.font = '32px ' + FONT;
    var cheer = d.cheer;
    if (x.measureText(cheer).width > W - 280) { var half = Math.ceil(cheer.length / 2); x.fillText(cheer.slice(0, half), W / 2, 750); x.fillText(cheer.slice(half), W / 2, 795); }
    else x.fillText(cheer, W / 2, 755);
    // 章的格子
    var n = d.total, sz = 64, gap = 18, rowW = n * sz + (n - 1) * gap, sx = (W - rowW) / 2;
    DATA.badges.forEach(function (b, k) {
      var on = d.got.indexOf(b) >= 0;
      var cx = sx + k * (sz + gap) + sz / 2, cy = 880;
      x.beginPath(); x.arc(cx, cy, sz / 2, 0, Math.PI * 2);
      x.fillStyle = on ? '#3ecfa4' : '#e9dcc0'; x.fill();
      x.lineWidth = 4; x.strokeStyle = on ? '#1b2040' : '#a3a8c4'; x.stroke();
      x.fillStyle = on ? '#1b2040' : '#a3a8c4'; x.font = '30px ' + FONT; x.fillText(on ? '✓' : '☆', cx, cy + 2);
    });
    x.fillStyle = '#363c66'; x.font = '30px ' + FONT; x.fillText('蓋了 ' + d.got.length + ' / ' + d.total + ' 個章', W / 2, 950);
    x.textAlign = 'left'; x.fillStyle = '#5d648c'; x.font = '30px ' + FONT; x.fillText(d.date, 150, 1010);
    x.textAlign = 'right'; x.fillText('站上小幫手　嗶波', W - 150, 1010);
    return cv;
  }

  function saveImage(d) {
    var ready = document.fonts && document.fonts.load ? document.fonts.load('40px Huninn').catch(function () {}) : Promise.resolve();
    return ready.then(function () {
      var cv = certCanvas(d);
      var url = cv.toDataURL('image/png');
      var name = 'game-engineer-certificate-' + App.util.today() + '.png';   // 英文檔名：有些瀏覽器會丟掉中文檔名
      // 用 Blob 網址下載，檔名才會正確；不能下載的環境，下面的圖片可以右鍵另存。
      try {
        cv.toBlob(function (blob) {
          if (!blob) return;
          var href = URL.createObjectURL(blob);
          var a = el('a', { href: href, attrs: { download: name } });
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(href); }, 4000);
        }, 'image/png');
      } catch (e) { /* 下面的圖片可以右鍵另存 */ }
      ui.modal({ title: '證書圖片', icon: 'download', wide: true, body: [
        el('p', { class: 'gl-note', text: '如果沒有自動下載，在圖片上按右鍵，選「另存圖片」。' }),
        el('img', { class: 'gl-cert-img', src: url, alt: '遊戲工程師證書：' + d.nick })
      ], actions: [{ label: '好' }] });
    });
  }

  /* ───────── 艙區 ───────── */
  App.registerZone(Z, {
    open: function (root, ctx) {
      var shell = ui.zoneShell(root, { zone: Z, onExit: ctx.exit });
      if (!App.games.list().length) {
        App.kit.needGame(shell.main, '做出第一款遊戲之後，它就會變成星系裡的一顆星球。');
        shell.side.appendChild(ui.panel({ title: '星系展覽廳', icon: 'galaxy', body: el('p', { class: 'ctl__hint', text: '這裡會展出你做的每一款遊戲。' }) }));
        return function () { shell.dispose(); };
      }
      var cur = App.games.current() || App.games.list()[0];
      var selId = cur.id;
      var space = el('div', { class: 'gl-space' });
      shell.main.appendChild(space);
      var hint = el('div', { class: 'gl-hint' }, ui.icon('mouse', 18), el('span', { text: '點一顆星球，看看它的資料' }));
      shell.main.appendChild(hint);
      var gx = null;
      var visit = null;   // 登陸別人星球時的試玩畫面

      function sel() { return App.games.get(selId) || App.games.list()[0]; }

      function buildGalaxy(launchId) {
        gx = galaxy(space, {
          onPick: function (id) { choose(id); },
          onLanded: function () { ui.toast('星球進入軌道了', { kind: 'good', icon: 'galaxy' }); }
        });
        gx.layout(launchId);
        gx.select(selId);
      }
      buildGalaxy();

      /* ── 星球資料 ── */
      var pickSel = ui.select({ label: '選一顆星球', options: [], onChange: function (v) { choose(v); } });
      function fillPicker() {
        pickSel.input.textContent = '';
        App.games.list().forEach(function (g) {
          pickSel.input.appendChild(el('option', { value: g.id, text: (g.launchedAt > 0 ? '★ ' : '・ ') + (g.title || '還沒取名的遊戲') }));
        });
        pickSel.set(selId);
      }
      var info = el('div', { class: 'gl-info' });
      function renderInfo() {
        var g = sel();
        info.textContent = '';
        var img = el('img', { alt: '' });
        App.blobs.get('thumb:' + g.id).then(function (url) { if (url) img.src = url; });
        var launched = g.launchedAt > 0;
        info.appendChild(el('div', { class: 'gl-info__thumb' }, img));
        info.appendChild(el('div', { class: 'gl-info__head' },
          el('strong', { class: 'gl-info__title', text: g.title || '還沒取名的遊戲' }),
          launched ? ui.badge('已發射', 'good') : ui.badge('在發射台', 'lock')));
        if (isVisitor(g)) info.appendChild(el('p', { class: 'ctl__hint', text: '這是 ' + g.author + ' 做的遊戲。' }));
        info.appendChild(el('p', { class: 'gl-info__tour', text: g.tour || '還沒有導覽詞。' }));
        info.appendChild(el('div', { class: 'gl-info__meta' },
          el('span', null, ui.icon('thumb', 16), el('span', { text: '回饋卡 ' + ((g.feedback || []).length) + ' 張' })),
          el('span', null, ui.icon('save', 16), el('span', { text: '定版 ' + ((g.versions || []).length) + ' 個' }))));
        // 同學的星球只能看、能玩，導覽詞和發射留給作者自己
        if (typeof tourPanel !== 'undefined') tourPanel.hidden = isVisitor(g);
        if (isVisitor(g)) {
          if (!launched) info.appendChild(el('p', { class: 'ctl__hint', text: '同學的星球停在你的發射台，可以登陸去玩。' }));
        } else if (launched) {
          info.appendChild(el('p', { class: 'ctl__hint', text: '發射時間：' + new Date(g.launchedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }));
        } else {
          info.appendChild(ui.button({ label: '發射這顆星球', icon: 'rocket', kind: 'primary', block: true, onClick: launch }));
        }
      }
      function launch() {
        var g = sel();
        if (g.launchedAt > 0 || isVisitor(g)) return;
        g.launchedAt = Date.now();
        App.kit.saveGame(g);
        App.track('gallery.launch');
        if (gx) { gx.layout(g.id); gx.select(g.id); }
        App.markStep(Z, 'launch');
        if (App.reduceMotion()) ui.toast('發射成功，星球進入軌道了', { kind: 'good', icon: 'galaxy' });
        fillPicker(); renderInfo(); renderCert();
      }
      shell.side.appendChild(ui.panel({ title: '星球資料', icon: 'planet', body: [pickSel.el, info] }));

      /* ── 導覽詞 ── */
      var tourField = ui.field({ label: '導覽詞', multiline: true, rows: 5, maxLength: 300, placeholder: '這是一個……的遊戲。玩的時候要……。我最得意的是……。',
        onInput: function () { saveTour(); } });
      var saveTour = App.util.debounce(function () {
        var g = sel();
        if (isVisitor(g)) return;
        g.tour = tourField.get().trim();
        App.save();   // 導覽詞是展覽資料，不算修改遊戲
        if (g.tour) App.markStep(Z, 'tour');
        renderInfo();
      }, 500);
      var starters = ['這是一個', '玩的時候要', '我最得意的是'];
      var chips = el('div', { class: 'gl-chips' }, starters.map(function (s, i) {
        var tips = ['這是什麼遊戲', '怎麼玩', '我最得意的地方'];
        return ui.button({ label: tips[i], icon: 'plus', size: 'sm', onClick: function () {
          var v = tourField.get();
          var add = (v && !/[。！？\s]$/.test(v) ? '。' : '') + s;
          if ((v + add).length > 300) return;
          tourField.set(v + add);
          tourField.focus();
          var inp = tourField.input; inp.selectionStart = inp.selectionEnd = inp.value.length;
          saveTour();
        } });
      }));
      var tourPanel = ui.panel({ title: '寫導覽詞', icon: 'edit', collapsible: true, body: [
        el('p', { class: 'ctl__hint', text: '你是館長，介紹你的星球。三句話就夠：按下面的按鈕可以幫你起個頭。' }),
        chips, tourField.el
      ] });
      shell.side.appendChild(tourPanel);
      tourPanel.hidden = isVisitor(sel());

      /* ── 分享碼 ── */
      var shareBox = el('div', { class: 'gl-share' });
      function makeShare() {
        var g = sel();
        shareBox.textContent = '';
        var ta = el('textarea', { class: 'input gl-code', readOnly: true, attrs: { rows: 4, 'aria-label': '分享碼', spellcheck: 'false' } });
        ta.addEventListener('focus', function () { ta.select(); });
        shareBox.appendChild(el('p', { class: 'ctl__hint', text: '產生中……' }));
        if (!isVisitor(g)) { g.author = App.state.profile.nick; App.save(); }
        App.backup.gameToText(g).then(function (text) {
          shareBox.textContent = '';
          ta.value = text;
          shareBox.appendChild(ta);
          shareBox.appendChild(el('div', { class: 'gl-share__row' },
            ui.button({ label: '複製', icon: 'copy', kind: 'primary', size: 'sm', onClick: function () { ta.select(); App.copyText(text); } }),
            el('span', { class: 'ctl__hint', text: '共 ' + text.length + ' 個字' })));
          App.track('gallery.share');
          App.markStep(Z, 'share');
        }, function () {
          shareBox.textContent = '';
          shareBox.appendChild(el('p', { class: 'ctl__hint', text: '這次沒有產生出來，再按一次試試看。' }));
        });
      }
      shell.side.appendChild(ui.panel({ title: '分享碼', icon: 'share', collapsible: true, body: [
        el('p', { class: 'ctl__hint', text: '把分享碼給同學或老師，他們就能玩這顆星球。分享碼只有遊戲，沒有你的其他資料。' }),
        ui.button({ label: '產生分享碼', icon: 'share', size: 'sm', onClick: makeShare }),
        shareBox
      ] }));

      /* ── 證書 ── */
      var certBody = el('div', { class: 'gl-certbox' });
      function renderCert() {
        certBody.textContent = '';
        var any = App.games.list().some(function (g) { return g.launchedAt > 0 && !isVisitor(g); });
        certBody.appendChild(el('p', { class: 'ctl__hint', text: any ? '你已經發射了星球，可以到櫃台領證書了。' : '先發射一顆自己的星球，就可以領證書。' }));
        certBody.appendChild(ui.button({ label: '領取遊戲工程師證書', icon: 'certificate', kind: any ? 'primary' : 'soft', size: 'sm', onClick: openCert }));
      }
      function openCert() {
        var mine = App.games.list().filter(function (g) { return g.launchedAt > 0 && !isVisitor(g); });
        if (!mine.length) {
          ui.toast('先發射一顆自己的星球，再來領證書', { kind: 'think', icon: 'rocket' });
          return;
        }
        var s = sel();
        var g = (s.launchedAt > 0 && !isVisitor(s)) ? s : mine.sort(function (a, b) { return b.launchedAt - a.launchedAt; })[0];
        App.markStep(Z, 'certificate');
        var d = certData(g);
        document.documentElement.classList.add('gl-printing');
        var m = ui.modal({ title: '領取證書', icon: 'certificate', wide: true, body: certDom(d),
          onClose: function () { document.documentElement.classList.remove('gl-printing'); },
          actions: [
            { label: '關閉', kind: 'soft' },
            { label: '存成圖片', icon: 'download', kind: 'soft', onClick: function () { saveImage(d); } },
            { label: '列印', icon: 'certificate', kind: 'primary', onClick: function () { window.print(); } }
          ] });
        m.el.classList.add('gl-cert-modal');
        if (m.el.parentNode) m.el.parentNode.classList.add('gl-print-back');
      }
      renderCert();
      shell.side.appendChild(ui.panel({ title: '證書櫃台', icon: 'certificate', body: certBody }));

      /* ── 登陸別人的星球 ── */
      function land(g) {
        if (gx) { gx.dispose(); gx = null; }
        space.hidden = true; hint.hidden = true;
        var wrap = el('div', { class: 'gl-visit' });
        shell.main.appendChild(wrap);
        var v = App.kit.gameView(wrap, g, { title: true });
        var banner = el('div', { class: 'gl-visit__bar' },
          el('div', { class: 'gl-visit__text' }, ui.icon('galaxy', 22), el('span', { text: '登陸：' + (g.title || '同學的星球') })),
          ui.button({ label: '回到星系', icon: 'back', size: 'sm', onClick: leaveVisit }));
        wrap.appendChild(banner);
        visit = { wrap: wrap, view: v };
        App.markStep(Z, 'visit');
      }
      function leaveVisit() {
        if (!visit) return;
        visit.view.dispose(); visit.view.stage.dispose(); visit.wrap.remove();
        visit = null;
        space.hidden = false; hint.hidden = false;
        buildGalaxy();
      }
      function pasteCode() {
        var box = ui.field({ label: '把分享碼貼在這裡', multiline: true, rows: 5, maxLength: 2000000, placeholder: 'SGSG1:…' });
        var msg = el('p', { class: 'ctl__hint gl-msg', attrs: { 'aria-live': 'polite' } });
        ui.modal({ title: '登陸別人的星球', icon: 'paste', wide: true, body: [
          el('p', { class: 'gl-note', text: '分享碼要整段複製，從 SGSG1: 開始到最後一個字。星球會停進你的發射台，不會蓋掉你的遊戲。' }),
          box.el, msg
        ], actions: [
          { label: '取消', kind: 'soft' },
          { label: '登陸', icon: 'rocket', kind: 'primary', onClick: function (close) {
            var text = box.get().trim();
            if (!text) { msg.textContent = '先把分享碼貼進來。'; box.focus(); return; }
            msg.textContent = '讀取中……';
            var imp = App.testflight && App.testflight.importShared;
            if (!imp) { msg.textContent = '現在還沒辦法登陸，請老師幫忙看看。'; return; }
            imp(text).then(function (g) {
              close();
              selId = g.id;
              fillPicker(); renderInfo();
              tourField.set(g.tour || '');
              land(g);
            }, function (e) { msg.textContent = friendlyError(e); });
          } }
        ] });
      }
      shell.side.appendChild(ui.panel({ title: '登陸別人的星球', icon: 'rocket', collapsible: true, open: false, body: [
        el('p', { class: 'ctl__hint', text: '貼上同學的分享碼，飛過去玩玩看。' }),
        ui.button({ label: '貼上分享碼', icon: 'paste', size: 'sm', onClick: pasteCode })
      ] }));

      function choose(id) {
        if (!App.games.get(id)) return;
        saveTour.cancel();
        var prev = App.games.get(selId);
        if (prev) { var t = tourField.get().trim(); if (t !== (prev.tour || '')) { prev.tour = t; App.save(); if (t) App.markStep(Z, 'tour'); } }
        selId = id;
        pickSel.set(id);
        if (gx) gx.select(id);
        tourField.set(sel().tour || '');
        shareBox.textContent = '';
        renderInfo();
      }

      fillPicker();
      tourField.set(sel().tour || '');
      renderInfo();

      return function () {
        saveTour.cancel();
        var g = App.games.get(selId);
        if (g) { var t = tourField.get().trim(); if (t !== (g.tour || '')) { g.tour = t; App.save(); } }
        document.documentElement.classList.remove('gl-printing');
        if (visit) { visit.view.dispose(); }
        if (gx) gx.dispose();
        shell.dispose();
      };
    }
  });
})();
