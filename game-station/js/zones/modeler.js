/* zones/modeler.js — 擁有者：modeler（第 2 艙）
 * 造型工坊：方塊模型編輯器。用畫筆／橡皮擦／吸管／上色捏出主角、生物和道具；
 * 可以鏡像、復原重做、改調色盤、從內建模型改，最後「存成主角」交給目前的遊戲。
 * 產出：VoxelModel（存在 App.state.models，作品倉庫也看得到）。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;
  var Z = 'modeler';

  var KINDS = [
    { id: 'hero', label: '主角', icon: 'astronaut', name: '我的主角' },
    { id: 'creature', label: '生物', icon: 'alien', name: '我的生物' },
    { id: 'prop', label: '道具', icon: 'cube', name: '我的道具' }
  ];
  var BUILTIN_BY_KIND = { hero: ['astronaut'], creature: ['slime', 'robot', 'bird'], prop: ['crate', 'tree', 'crystal', 'flower'] };
  var TOOLS = [
    { id: 'pen', label: '畫筆', icon: 'brush', key: 'B', tip: '點格子放方塊，按住拖曳可以連續放' },
    { id: 'erase', label: '橡皮擦', icon: 'eraser', key: 'E', tip: '點方塊把它拿掉' },
    { id: 'pick', label: '吸管', icon: 'picker', key: 'I', tip: '點方塊，拿到它的顏色' },
    { id: 'fill', label: '上色', icon: 'bucket', key: 'F', tip: '點方塊，換成目前的顏色' }
  ];
  var MAX_UNDO = 100;
  var MAX_COLORS = 16;
  var HERO_MIN = 8;

  function kindInfo(id) { return KINDS.filter(function (k) { return k.id === id; })[0] || KINDS[0]; }

  // 從內建模型複製一份「自己的」：換新 id、拿掉 builtin，放進預設尺寸裡（太小就放大到裝得下）。
  // 臉留在 z=0（正面），左右置中，站在地上。
  function copyBuiltin(name, kind) {
    var src = Engine.voxel.builtin(name);
    var sg = Engine.voxel.grid(src);
    var m = Engine.voxel.blank(kind || src.kind);
    var size = [Math.max(m.size[0], sg.W), Math.max(m.size[1], sg.H), Math.max(m.size[2], sg.D)];
    var pal = src.palette.slice();
    // 遊戲裡的內建太空人會穿孩子報到時選的太空衣顏色；複製時也穿上，看起來才是「自己的」
    if (name === 'astronaut' && App.state.profile.suit) pal[1] = App.state.profile.suit;
    m.palette.forEach(function (c) { if (pal.length < 10 && pal.indexOf(c) < 0) pal.push(c); });
    var g = new Engine.level.Grid(size[0], size[1], size[2]);
    var ox = Math.floor((size[0] - sg.W) / 2);
    for (var y = 0; y < sg.H; y++) for (var z = 0; z < sg.D; z++) for (var x = 0; x < sg.W; x++) {
      var v = sg.get(x, y, z);
      if (v) g.set(x + ox, y, z, v);
    }
    m.size = size;
    m.palette = pal;
    m.data = Engine.level.rleEncode(g.data);
    m.name = src.name + '（改）';
    return m;
  }

  function blankModel(kind) {
    var m = Engine.voxel.blank(kind);
    m.name = kindInfo(kind).name;
    return m;
  }

  // 最近改過的自己的模型（內建的不算）
  function lastModel() {
    return App.models.list().filter(function (m) { return !m.builtin; })[0] || null;
  }

  App.registerZone(Z, {
    open: function (root, ctx) {
      var shell = ui.zoneShell(root, { zone: Z, onExit: ctx.exit });
      var closed = false;
      var offs = [];          // 要在離開時移除的監聽

      /* ───────── 狀態 ───────── */
      var model = null;       // 目前編輯的 VoxelModel
      var grid = null;        // Engine.voxel.grid(model)
      var dirty = false;      // 有沒有還沒存的改動
      var tool = 'pen';
      var colorIdx = 1;       // 調色盤編號（1 起，0 是空氣）
      var mirror = false;
      var previewOn = false;
      var undoStack = [], redoStack = [];

      /* ───────── 版面 ───────── */
      var view = el('div', { class: 'md-view' });
      shell.main.appendChild(view);

      var toolSeg = ui.segmented({
        label: null, value: tool,
        options: TOOLS.map(function (t) { return { id: t.id, label: t.label, icon: t.icon }; }),
        onChange: function (id) { setTool(id, true); }
      });
      toolSeg.el.setAttribute('aria-label', '工具');
      TOOLS.forEach(function (t) {
        var b = toolSeg.el.querySelector('[data-id="' + t.id + '"]');
        if (b) b.title = t.label + '（' + t.key + '）：' + t.tip;
      });
      var undoBtn = ui.iconButton({ icon: 'undo', label: '復原（Ctrl+Z）', kind: 'soft', onClick: function () { undo(); } });
      var redoBtn = ui.iconButton({ icon: 'redo', label: '重做（Ctrl+Y）', kind: 'soft', onClick: function () { redo(); } });
      var mirrorBtn = ui.button({ label: '左右對稱', icon: 'mirror', kind: 'soft', size: 'md', title: '左右對稱（M）：放一邊，另一邊也會出現', onClick: function () { setMirror(!mirror); } });
      mirrorBtn.setAttribute('aria-pressed', 'false');
      mirrorBtn.classList.add('md-mirror');
      var toolbar = el('div', { class: 'md-toolbar' }, toolSeg.el, el('span', { class: 'md-sep' }), undoBtn, redoBtn, el('span', { class: 'md-sep' }), mirrorBtn);
      view.appendChild(toolbar);

      var coord = el('div', { class: 'md-coord', attrs: { 'aria-live': 'off' } });
      view.appendChild(coord);

      function camBtn(icon, label, fn) {
        var b = ui.iconButton({ icon: icon, label: label, kind: 'soft', onClick: fn });
        return b;
      }
      var camBox = el('div', { class: 'md-cam', attrs: { role: 'group', 'aria-label': '鏡頭' } },
        el('span', { class: 'md-cam__label', text: '鏡頭' }),
        camBtn('chevron-left', '向左轉', function () { spin(-1); }),
        camBtn('chevron-right', '向右轉', function () { spin(1); }),
        camBtn('zoom-in', '拉近', function () { zoom(0.8); }),
        camBtn('zoom-out', '拉遠', function () { zoom(1.25); }),
        camBtn('reset', '回正', function () { resetCam(true); }));
      view.appendChild(camBox);
      var mouseTip = el('div', { class: 'md-mouse' }, ui.icon('mouse', 16), el('span', { text: '右鍵拖曳：轉動　滾輪：拉近拉遠' }));
      view.appendChild(mouseTip);

      var previewNote = el('div', { class: 'md-preview-note' });
      view.appendChild(previewNote);

      // 上方列：在遊戲裡看看、存成主角
      var previewBtn = ui.button({ label: '在遊戲裡看看', icon: 'eye', kind: 'soft', title: '在遊戲裡看看', onClick: function () { setPreview(!previewOn); } });
      var heroTopBtn = ui.button({ label: '存成主角', icon: 'astronaut', kind: 'primary', title: '存成主角', onClick: function () { saveAsHero(); } });
      shell.addTool(previewBtn);
      shell.addTool(heroTopBtn);

      /* ───────── 側欄：顏色 ───────── */
      var swRow = el('div', { class: 'swatches md-swatches', attrs: { role: 'radiogroup', 'aria-label': '顏色' } });
      var colorInput = el('input', { type: 'color', class: 'md-color-input', id: 'md-color-input' });
      var addColorBtn = ui.button({ label: '加一個顏色', icon: 'plus', size: 'sm', onClick: function () { addColor(); } });
      shell.side.appendChild(ui.panel({ title: '顏色', icon: 'brush', body: [
        swRow,
        el('div', { class: 'md-color-edit' },
          el('label', { class: 'md-color-label', attrs: { for: 'md-color-input' } }, colorInput, el('span', { text: '改這個顏色' })),
          addColorBtn),
        el('p', { class: 'ctl__hint', text: '改了顏色盤，用到這個顏色的方塊會一起變。' })
      ] }));

      /* ───────── 側欄：這個模型 ───────── */
      var nameText = el('strong', { class: 'md-name' });
      var kindBadge = el('span', { class: 'md-kind' });
      var countText = el('span', { class: 'md-count' });
      var sizeText = el('span', { class: 'ctl__hint' });
      var heroSideBtn = ui.button({ label: '存成主角', icon: 'astronaut', kind: 'primary', block: true, onClick: function () { saveAsHero(); } });
      shell.side.appendChild(ui.panel({ title: '這個模型', icon: 'cube', body: [
        el('div', { class: 'md-info' }, el('div', { class: 'md-info__row' }, nameText, kindBadge), el('div', { class: 'md-info__row' }, countText, sizeText)),
        el('div', { class: 'md-row' },
          ui.button({ label: '改名字', icon: 'edit', size: 'sm', onClick: function () { rename(model); } }),
          ui.button({ label: '新模型', icon: 'plus', size: 'sm', onClick: function () { newModelDialog(); } })),
        heroSideBtn
      ] }));

      /* ───────── 側欄：我的模型 ───────── */
      var listBox = el('div', { class: 'md-list' });
      shell.side.appendChild(ui.panel({ title: '我的模型', icon: 'box', body: [listBox] }));

      /* ───────── 側欄：小技巧 ───────── */
      shell.side.appendChild(ui.panel({ title: '快速鍵', icon: 'keyboard', collapsible: true, open: false, body: [
        el('div', { class: 'md-keys' },
          ui.keys(['B']), el('span', { text: '畫筆' }), ui.keys(['E']), el('span', { text: '橡皮擦' }),
          ui.keys(['I']), el('span', { text: '吸管' }), ui.keys(['F']), el('span', { text: '上色' }),
          ui.keys(['M']), el('span', { text: '左右對稱' }),
          ui.keys(['Ctrl', 'Z']), el('span', { text: '復原' }), ui.keys(['Ctrl', 'Y']), el('span', { text: '重做' })),
        el('p', { class: 'ctl__hint', text: '按住滑鼠右鍵拖曳可以轉動，按住中鍵（滾輪）拖曳可以移動畫面。' })
      ] }));

      /* ───────── 3D 舞台 ───────── */
      var st = App.stage.create(view, { clear: '#1d2551', fov: 45, near: 0.1, far: 400 });
      var scene = st.scene, camera = st.camera;
      // r128 的清除色不經過輸出編碼：直接給 sRGB 值，才會是設計稿上的夜空藍（gfx.color 轉線性後會變得很黑）
      st.renderer.setClearColor(new THREE.Color('#26306a'), 1);
      scene.add(new THREE.HemisphereLight(App.gfx.color('#ffffff'), App.gfx.color('#8c93c4'), 0.75));
      var sun = new THREE.DirectionalLight(App.gfx.color('#ffffff'), 0.55);
      sun.position.set(4, 10, 6);
      scene.add(sun);

      var editGroup = new THREE.Group();     // 編輯模式：地板、格線、模型、游標
      var helperGroup = new THREE.Group();   // 跟著模型尺寸重建的輔助物件
      scene.add(editGroup);
      editGroup.add(helperGroup);
      var voxMat = new THREE.MeshBasicMaterial({ vertexColors: true });   // 面的明暗已經烘在頂點色裡
      var voxMesh = new THREE.Mesh(new THREE.BufferGeometry(), voxMat);
      editGroup.add(voxMesh);

      // 游標：半透明方塊＋外框（鏡像時有第二組）
      var cursorGeo = new THREE.BoxGeometry(1.02, 1.02, 1.02);
      var cursorEdge = new THREE.EdgesGeometry(cursorGeo);
      var shadowGeo = new THREE.PlaneGeometry(0.96, 0.96);
      shadowGeo.rotateX(-Math.PI / 2);
      function makeCursor() {
        var g = new THREE.Group();
        var fillMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false });
        var lineMat = new THREE.LineBasicMaterial({ color: App.gfx.color('#ffffff') });
        var box = new THREE.Mesh(cursorGeo, fillMat);
        var line = new THREE.LineSegments(cursorEdge, lineMat);
        var shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: App.gfx.color('#ffc93c'), transparent: true, opacity: 0.35, depthWrite: false }));
        g.add(box); g.add(line);
        g.visible = false; shadow.visible = false;
        editGroup.add(g); editGroup.add(shadow);
        return { g: g, box: box, line: line, shadow: shadow };
      }
      var cursors = [makeCursor(), makeCursor()];

      var previewGroup = new THREE.Group();   // 「在遊戲裡看看」
      previewGroup.visible = false;
      scene.add(previewGroup);

      var raycaster = new THREE.Raycaster();
      var ndc = new THREE.Vector2();
      var floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      var controls = null;
      var camTarget = new THREE.Vector3();
      var spinAnim = null;
      var lastAz = null, azAcc = 0;

      /* ───────── 座標換算 ─────────
       * 模型格子 (x, y, z)：臉畫在 z=0。編輯器跟遊戲一樣把 z 翻過來，
       * 讓模型的正面朝向 +z（預設鏡頭那一側），孩子看到的正面就是遊戲裡的正面。
       * 世界格子 (x, y, w)：w = D-1-z；格子左下後角在 (x - W/2, y, w - D/2)。 */
      function W() { return grid.W; } function H() { return grid.H; } function D() { return grid.D; }
      function cellCenter(x, y, z, out) {
        return (out || new THREE.Vector3()).set(x - W() / 2 + 0.5, y + 0.5, (D() - 1 - z) - D() / 2 + 0.5);
      }
      function worldToCell(p) {
        var x = Math.floor(p.x + W() / 2), y = Math.floor(p.y), w = Math.floor(p.z + D() / 2);
        return { x: x, y: y, z: D() - 1 - w };
      }
      function inside(c) { return c && grid.inside(c.x, c.y, c.z); }
      function mirrorOf(c) { return { x: W() - 1 - c.x, y: c.y, z: c.z }; }

      /* ───────── 網格 ───────── */
      var palColors = [];
      function rebuildMesh() {
        palColors = model.palette.map(function (c) { return App.gfx.color(c); });
        var g = grid, d = g.D;
        var geo = Engine.mesher.build({
          W: g.W, H: g.H, D: d,
          offset: [-g.W / 2, 0, -d / 2],
          get: function (x, y, w) { return w < 0 || w >= d ? 0 : g.get(x, y, d - 1 - w); },
          color: function (id) { return palColors[id - 1] || palColors[0]; }
        });
        voxMesh.geometry.dispose();
        voxMesh.geometry = geo;
        countText.textContent = '方塊 ' + g.count() + ' 個';
      }

      function clearGroup(group) {
        while (group.children.length) {
          var c = group.children[0];
          group.remove(c);
          App.gfx.disposeTree(c);
        }
      }

      // 地板、格線、範圍框、「正面」標示、鏡像中線：跟著尺寸重建
      var mirrorPlane = null;
      function textTexture(text, color, bg) {
        var c = document.createElement('canvas');
        c.width = 256; c.height = 96;
        var x = c.getContext('2d');
        x.fillStyle = bg;
        roundRect(x, 6, 6, 244, 84, 40); x.fill();
        x.lineWidth = 6; x.strokeStyle = '#1b2040'; x.stroke();
        x.fillStyle = color;
        x.font = '52px Huninn, sans-serif';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(text, 128, 52);
        return App.gfx.canvasTexture(c);
      }
      function roundRect(x, l, t, w, h, r) {
        x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r);
        x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath();
      }
      function buildHelpers() {
        clearGroup(helperGroup);
        var w = W(), h = H(), d = D();
        // 地板
        var plate = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: App.gfx.color('#2a3470') }));
        plate.rotation.x = -Math.PI / 2;
        plate.position.y = -0.01;
        helperGroup.add(plate);
        // 格線
        var pts = [];
        for (var i = 0; i <= w; i++) pts.push(i - w / 2, 0, -d / 2, i - w / 2, 0, d / 2);
        for (var j = 0; j <= d; j++) pts.push(-w / 2, 0, j - d / 2, w / 2, 0, j - d / 2);
        var lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        helperGroup.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: App.gfx.color('#6672b8') })));
        // 能放的範圍
        var bound = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)),
          new THREE.LineBasicMaterial({ color: App.gfx.color('#a3a8c4'), transparent: true, opacity: 0.28 }));
        bound.position.y = h / 2;
        helperGroup.add(bound);
        // 正面：地上的箭頭＋字
        var arrow = new THREE.Shape();
        arrow.moveTo(-0.5, 0); arrow.lineTo(0.5, 0); arrow.lineTo(0.5, 0.7); arrow.lineTo(1.1, 0.7);
        arrow.lineTo(0, 1.6); arrow.lineTo(-1.1, 0.7); arrow.lineTo(-0.5, 0.7); arrow.closePath();
        var ag = new THREE.ShapeGeometry(arrow);
        ag.rotateX(Math.PI / 2);   // 平躺，箭頭指向 +z
        var am = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: App.gfx.color('#ffc93c'), side: THREE.DoubleSide }));
        am.position.set(0, 0.02, d / 2 + 0.4);
        helperGroup.add(am);
        // 「正面」兩個字平貼在地上：從正面看是正的，繞到背後看就倒過來，也是一種提示
        var label = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1), new THREE.MeshBasicMaterial({ map: textTexture('正面', '#1b2040', '#ffc93c'), transparent: true }));
        label.rotation.x = -Math.PI / 2;
        label.scale.setScalar(App.util.clamp(Math.max(w, d) / 8, 0.75, 1.4));
        label.position.set(0, 0.02, d / 2 + 2.0 + label.scale.x * 0.65);
        helperGroup.add(label);
        // 鏡像中線
        mirrorPlane = new THREE.Group();
        var mp = new THREE.Mesh(new THREE.PlaneGeometry(d, h), new THREE.MeshBasicMaterial({ color: App.gfx.color('#ff6fa3'), transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
        mp.rotation.y = Math.PI / 2;
        mp.position.y = h / 2;
        var ml = new THREE.BufferGeometry();
        ml.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.03, -d / 2 - 0.6, 0, 0.03, d / 2 + 0.6, 0, 0, -d / 2, 0, h, -d / 2, 0, 0, d / 2, 0, h, d / 2], 3));
        mirrorPlane.add(mp);
        mirrorPlane.add(new THREE.LineSegments(ml, new THREE.LineBasicMaterial({ color: App.gfx.color('#ff6fa3') })));
        mirrorPlane.visible = mirror;
        helperGroup.add(mirrorPlane);
      }

      /* ───────── 鏡頭 ───────── */
      function homeView() {
        // 依整個空間的對角線決定距離，大小不同的空間看起來都剛好
        var r = Math.sqrt(W() * W() + H() * H() + D() * D()) / 2;
        var dist = r / Math.sin(camera.fov * Math.PI / 360) * 1.1;
        camTarget.set(0, H() * 0.32, 0);
        return new THREE.Vector3(0.36, 0.42, 0.83).normalize().multiplyScalar(dist).add(camTarget);
      }
      function resetCam(animate) {
        var pos = homeView();
        spinAnim = null;
        camera.position.copy(pos);
        camera.lookAt(camTarget);
        if (controls) { controls.target.copy(camTarget); controls.update(); }
        lastAz = null;
        if (animate) ui.sfx('pop');
      }
      // 繞著目標點水平轉 45 度（按鈕給不會用右鍵的孩子）
      function spin(dir) {
        var target = controls ? controls.target : camTarget;
        var off = camera.position.clone().sub(target);
        var total = dir * Math.PI / 4;
        App.markStep(Z, 'rotate');
        if (App.reduceMotion()) { off.applyAxisAngle(new THREE.Vector3(0, 1, 0), total); camera.position.copy(target).add(off); afterCamMove(); return; }
        spinAnim = { left: total, rate: total / 0.3 };
      }
      function zoom(k) {
        var target = controls ? controls.target : camTarget;
        var off = camera.position.clone().sub(target);
        var big = Math.max(W(), H(), D());
        var len = App.util.clamp(off.length() * k, big * 0.6, big * 5);
        off.setLength(len);
        camera.position.copy(target).add(off);
        afterCamMove();
      }
      function afterCamMove() {
        camera.lookAt(controls ? controls.target : camTarget);
        if (controls) controls.update();
      }
      // 鏡頭累積轉了多少：超過約 90 度就算「從背面看過了」
      function watchRotate() {
        if (!controls || App.stepDone(Z, 'rotate')) return;
        var az = controls.getAzimuthalAngle();
        if (lastAz !== null) {
          var d = az - lastAz;
          if (d > Math.PI) d -= Math.PI * 2;
          if (d < -Math.PI) d += Math.PI * 2;
          azAcc += Math.abs(d);
          if (azAcc > Math.PI * 0.5) App.markStep(Z, 'rotate');
        }
        lastAz = az;
      }

      // 左下角有「跟著做」面板：把畫面中心往右挪一點，模型才不會被蓋住
      st.onResize(function (w, h) {
        var dx = w > 700 ? Math.min(150, w * 0.13) : 0;
        if (dx) camera.setViewOffset(w, h, -dx, 0, w, h); else camera.clearViewOffset();
      });

      st.onFrame(function (dt) {
        if (spinAnim) {
          var step = spinAnim.rate * dt;
          if (Math.abs(step) >= Math.abs(spinAnim.left)) { step = spinAnim.left; }
          spinAnim.left -= step;
          var target = controls ? controls.target : camTarget;
          var off = camera.position.clone().sub(target);
          off.applyAxisAngle(new THREE.Vector3(0, 1, 0), step);
          camera.position.copy(target).add(off);
          afterCamMove();
          if (Math.abs(spinAnim.left) < 1e-4) spinAnim = null;
        }
        if (controls) controls.update();
      });

      App.need('orbit').then(function () {
        if (closed || !THREE.OrbitControls) return;
        controls = new THREE.OrbitControls(camera, st.canvas);
        // 左鍵留給工具；右鍵轉、中鍵移、滾輪縮放
        controls.mouseButtons = { LEFT: -1, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
        controls.enableDamping = !App.reduceMotion();
        controls.dampingFactor = 0.15;
        controls.maxPolarAngle = Math.PI * 0.6;
        var big = Math.max(W(), H(), D());
        controls.minDistance = big * 0.6;
        controls.maxDistance = big * 5;
        controls.target.copy(camTarget);
        controls.update();
        controls.addEventListener('change', watchRotate);
        st.track(controls);
      }).catch(function (e) {
        console.warn('[modeler] 鏡頭控制載入失敗，改用按鈕', e);
      });

      /* ───────── 點選 ───────── */
      function rayFrom(ev) {
        var r = st.canvas.getBoundingClientRect();
        ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        return raycaster.ray;
      }
      // 回傳 { hit: 被點到的方塊格子, place: 要放的格子, normal, point }
      function pick(ev) {
        var ray = rayFrom(ev);
        var hits = raycaster.intersectObject(voxMesh, false);
        if (hits.length && hits[0].face) {
          var h = hits[0], n = h.face.normal;
          var p = h.point.clone().addScaledVector(n, -0.5);
          var hit = worldToCell(p);
          var pp = h.point.clone().addScaledVector(n, 0.5);
          var place = worldToCell(pp);
          return { hit: inside(hit) ? hit : null, place: inside(place) ? place : null, normal: n.clone(), point: h.point.clone() };
        }
        var q = new THREE.Vector3();
        if (ray.direction.y < 0 && ray.intersectPlane(floorPlane, q)) {
          var c = worldToCell(new THREE.Vector3(q.x, 0.5, q.z));
          if (inside(c)) return { hit: null, place: c, normal: new THREE.Vector3(0, 1, 0), point: q };
        }
        return null;
      }
      // 拖曳畫筆時鎖在第一下的那一層：不會越疊越靠近鏡頭
      function pickOnPlane(ev, plane, n) {
        var ray = rayFrom(ev);
        var q = new THREE.Vector3();
        if (!ray.intersectPlane(plane, q)) return null;
        var c = worldToCell(q.addScaledVector(n, 0.5));
        return inside(c) ? c : null;
      }

      /* ───────── 編輯動作 ───────── */
      function snapshot() { return { data: grid.data.slice(), palette: model.palette.slice() }; }
      function restore(s) {
        grid.data.set(s.data);
        model.palette = s.palette.slice();
        if (colorIdx > model.palette.length) colorIdx = model.palette.length;
        rebuildMesh(); renderSwatches(); changed();
      }
      function pushUndo(s) {
        undoStack.push(s || snapshot());
        if (undoStack.length > MAX_UNDO) undoStack.shift();
        redoStack.length = 0;
        syncUndo();
      }
      function undo() {
        if (previewOn || !undoStack.length) { if (!undoStack.length) ui.toast('已經回到最前面了', { icon: 'undo', ms: 1400 }); return; }
        redoStack.push(snapshot());
        restore(undoStack.pop());
        syncUndo();
      }
      function redo() {
        if (previewOn || !redoStack.length) return;
        undoStack.push(snapshot());
        restore(redoStack.pop());
        syncUndo();
      }
      function syncUndo() {
        undoBtn.disabled = !undoStack.length;
        redoBtn.disabled = !redoStack.length;
      }

      var saveSoon = App.util.debounce(function () { saveNow(); }, 700);
      function changed() {
        dirty = true;
        model.data = Engine.level.rleEncode(grid.data);
        saveSoon();
      }
      function saveNow() {
        saveSoon.cancel();
        if (!model) return;
        // 沒動過的空白新模型不存，避免作品倉庫出現空的模型
        if (!dirty && !App.models.get(model.id)) return;
        model.data = Engine.level.rleEncode(grid.data);
        if (!model.name) model.name = kindInfo(model.kind).name;
        App.kit.saveModel(model);
        dirty = false;
        var n = grid.count();
        if ((model.kind === 'creature' || model.kind === 'prop') && n >= 4) App.markStep(Z, 'prop');
        updateListItem(model);
      }

      // 一筆（按下到放開）只記一次復原
      var stroke = null;
      function strokeChange() {
        if (stroke && !stroke.changed) { stroke.changed = true; pushUndo(stroke.before); }
      }
      function cellsFor(c) {
        var list = [c];
        if (mirror) { var m = mirrorOf(c); if (m.x !== c.x) list.push(m); }
        return list;
      }
      function placeAt(c) {
        var placed = 0;
        cellsFor(c).forEach(function (k) {
          if (grid.get(k.x, k.y, k.z)) return;
          strokeChange();
          grid.set(k.x, k.y, k.z, colorIdx);
          placed += 1;
          App.track('voxel.place');
        });
        if (!placed) return;
        App.markStep(Z, 'place');
        if (colorIdx !== 1) App.markStep(Z, 'color');
        if (mirror) App.markStep(Z, 'mirror');
        afterEdit();
      }
      function eraseAt(c) {
        var n = 0;
        cellsFor(c).forEach(function (k) {
          if (!grid.get(k.x, k.y, k.z)) return;
          strokeChange();
          grid.set(k.x, k.y, k.z, 0);
          n += 1;
        });
        if (!n) return;
        App.track('voxel.erase');
        App.markStep(Z, 'erase');
        afterEdit();
      }
      function fillAt(c) {
        var n = 0;
        cellsFor(c).forEach(function (k) {
          var v = grid.get(k.x, k.y, k.z);
          if (!v || v === colorIdx) return;
          strokeChange();
          grid.set(k.x, k.y, k.z, colorIdx);
          n += 1;
        });
        if (!n) return;
        App.markStep(Z, 'color');
        afterEdit();
      }
      function pickAt(c) {
        var v = grid.get(c.x, c.y, c.z);
        if (!v) return;
        selectColor(v);
        setTool('pen');
        ui.toast('拿到這個顏色了，現在是畫筆', { icon: 'picker', ms: 1600 });
      }
      function afterEdit() { rebuildMesh(); changed(); }

      /* ───────── 滑鼠 ───────── */
      var hoverEv = null;
      function hideCursors() {
        cursors.forEach(function (c) { c.g.visible = false; c.shadow.visible = false; });
        coord.textContent = '';
        coord.classList.remove('is-on');
      }
      function showCursor(cur, c, mode) {
        cellCenter(c.x, c.y, c.z, cur.g.position);
        var col = mode === 'erase' ? '#ff7a59' : mode === 'pick' ? '#ffffff' : model.palette[colorIdx - 1];
        cur.box.material.color.copy(App.gfx.color(col));
        cur.box.material.opacity = mode === 'erase' ? 0.5 : mode === 'pick' ? 0.15 : 0.55;
        cur.line.material.color.copy(App.gfx.color(mode === 'erase' ? '#ff7a59' : '#ffffff'));
        cur.g.scale.setScalar(mode === 'pen' ? 1 : 1.06);
        cur.g.visible = true;
        // 懸空時在地上畫影子，比較看得出高度
        cur.shadow.visible = c.y > 0;
        cur.shadow.position.set(cur.g.position.x, 0.02, cur.g.position.z);
      }
      function updateHover(ev) {
        if (!ev || previewOn) { hideCursors(); return; }
        var p = pick(ev);
        var c = !p ? null : tool === 'pen' ? p.place : p.hit;
        if (stroke && tool === 'pen' && stroke.plane) c = pickOnPlane(ev, stroke.plane, stroke.n);
        if (!c) { hideCursors(); return; }
        showCursor(cursors[0], c, tool);
        var m = mirrorOf(c);
        if (mirror && m.x !== c.x) showCursor(cursors[1], m, tool);
        else { cursors[1].g.visible = false; cursors[1].shadow.visible = false; }
        // 座標提示：x 左右、y 高度、z 前後（0 是正面那一排）
        coord.textContent = '左右 ' + c.x + '　高 ' + c.y + '　前後 ' + c.z;
        coord.classList.add('is-on');
        return c;
      }
      function apply(c) {
        if (!c) return;
        if (tool === 'pen') placeAt(c);
        else if (tool === 'erase') eraseAt(c);
        else if (tool === 'fill') fillAt(c);
        else if (tool === 'pick') pickAt(c);
      }
      var lastCellKey = '';
      function onDown(ev) {
        if (ev.button !== 0 || previewOn) return;
        ev.preventDefault();
        st.canvas.focus();
        var p = pick(ev);
        stroke = { before: snapshot(), changed: false, plane: null, n: null };
        if (!p) return;
        var c = tool === 'pen' ? p.place : p.hit;
        if (tool === 'pen' && p.place) {
          // 被點到的那個面所在的平面
          stroke.n = p.normal.clone();
          stroke.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(p.normal, p.point);
        }
        lastCellKey = c ? c.x + ',' + c.y + ',' + c.z : '';
        try { st.canvas.setPointerCapture(ev.pointerId); } catch (e) { /* 沒關係 */ }
        apply(c);
        if (tool === 'pick') stroke = null;
        updateHover(ev);
      }
      function onMove(ev) {
        hoverEv = ev;
        if (ev.buttons & 6) { hideCursors(); return; }   // 右鍵／中鍵在轉鏡頭
        var c = updateHover(ev);
        if (stroke && (ev.buttons & 1) && c) {
          var key = c.x + ',' + c.y + ',' + c.z;
          if (key !== lastCellKey) { lastCellKey = key; apply(c); updateHover(ev); }
        }
      }
      function onUp(ev) {
        if (!stroke) return;
        stroke = null;
        try { st.canvas.releasePointerCapture(ev.pointerId); } catch (e) { /* 沒關係 */ }
        updateHover(ev);
      }
      st.canvas.addEventListener('pointerdown', onDown);
      st.canvas.addEventListener('pointermove', onMove);
      st.canvas.addEventListener('pointerup', onUp);
      st.canvas.addEventListener('pointercancel', onUp);
      st.canvas.addEventListener('pointerleave', function () { if (!stroke) hideCursors(); });
      st.canvas.setAttribute('aria-label', '方塊編輯區：左鍵放方塊，右鍵拖曳轉動');

      /* ───────── 工具、鏡像、顏色 ───────── */
      function setTool(id, fromUi) {
        tool = id;
        toolSeg.set(id);
        view.dataset.tool = id;
        if (!fromUi) ui.sfx('tap');
        var t = TOOLS.filter(function (x) { return x.id === id; })[0];
        shell.setStatus(t ? t.label + '：' + t.tip : '');
        if (hoverEv) updateHover(hoverEv);
      }
      function setMirror(v) {
        mirror = !!v;
        mirrorBtn.classList.toggle('is-active', mirror);
        mirrorBtn.setAttribute('aria-pressed', String(mirror));
        if (mirrorPlane) mirrorPlane.visible = mirror;
        if (hoverEv) updateHover(hoverEv);
        if (mirror) ui.toast('左右對稱開了：粉紅色的線是中線', { icon: 'mirror', ms: 2000 });
      }

      function renderSwatches() {
        swRow.textContent = '';
        model.palette.forEach(function (c, i) {
          var idx = i + 1;
          var b = el('button', { type: 'button', class: ['swatch', idx === colorIdx && 'is-on'], style: { '--c': c },
            attrs: { role: 'radio', 'aria-checked': String(idx === colorIdx), 'aria-label': '顏色 ' + idx, title: '顏色 ' + idx } });
          b.addEventListener('click', function () { ui.sfx('tap'); selectColor(idx); if (tool === 'erase' || tool === 'pick') setTool('pen'); });
          swRow.appendChild(b);
        });
        colorInput.value = model.palette[colorIdx - 1];
        addColorBtn.disabled = model.palette.length >= MAX_COLORS;
      }
      function selectColor(idx) {
        colorIdx = App.util.clamp(idx, 1, model.palette.length);
        renderSwatches();
        if (hoverEv) updateHover(hoverEv);
      }
      var colorEditing = false;
      colorInput.addEventListener('input', function () {
        if (!colorEditing) { pushUndo(); colorEditing = true; }
        model.palette[colorIdx - 1] = colorInput.value;
        var b = swRow.children[colorIdx - 1];
        if (b) b.style.setProperty('--c', colorInput.value);
        rebuildMesh();
      });
      colorInput.addEventListener('change', function () {
        colorEditing = false;
        model.palette[colorIdx - 1] = colorInput.value;
        renderSwatches(); rebuildMesh(); changed();
      });
      function addColor() {
        if (model.palette.length >= MAX_COLORS) return;
        pushUndo();
        model.palette.push(model.palette[colorIdx - 1] || '#ffffff');
        colorIdx = model.palette.length;
        renderSwatches(); changed();
        ui.toast('多了一格顏色，用「改這個顏色」換成你要的', { icon: 'brush' });
      }

      /* ───────── 模型資訊、清單 ───────── */
      function showInfo() {
        nameText.textContent = model.name || kindInfo(model.kind).name;
        kindBadge.textContent = kindInfo(model.kind).label;
        sizeText.textContent = '空間 ' + model.size[0] + '×' + model.size[1] + '×' + model.size[2];
      }
      var listItems = {};
      function renderList() {
        listBox.textContent = '';
        listItems = {};
        var list = App.models.list().filter(function (m) { return !m.builtin; });
        if (model && !App.models.get(model.id)) list.unshift(model);
        list.forEach(function (m) {
          var img = el('img', { class: 'md-item__thumb', alt: '' });
          var name = el('span', { class: 'md-item__name', text: m.name || kindInfo(m.kind).name });
          var pick = el('button', { type: 'button', class: 'md-item__pick', attrs: { 'aria-label': '編輯：' + (m.name || '') } },
            img, el('span', { class: 'md-item__text' }, name, el('span', { class: 'md-item__kind', text: kindInfo(m.kind).label })));
          pick.addEventListener('click', function () { ui.sfx('tap'); switchTo(m.id); });
          var row = el('div', { class: ['md-item', model && m.id === model.id && 'is-on'] }, pick,
            ui.iconButton({ icon: 'edit', label: '改名字', size: 'sm', onClick: function () { rename(App.models.get(m.id) || m); } }),
            ui.iconButton({ icon: 'trash', label: '刪除', size: 'sm', onClick: function () { removeModel(m); } }));
          listItems[m.id] = { img: img, name: name };
          listBox.appendChild(row);
          if (model && m.id === model.id) Engine.voxel.thumb(model, 96).then(function (u) { img.src = u; });
          else App.blobs.get('thumb:' + m.id).then(function (u) {
            if (u) img.src = u; else Engine.voxel.thumb(m, 96).then(function (v) { img.src = v; });
          }).catch(function () { /* 縮圖只是裝飾 */ });
        });
        if (!list.length) listBox.appendChild(el('p', { class: 'ctl__hint', text: '還沒有模型。放下第一個方塊就會出現在這裡。' }));
      }
      function updateListItem(m) {
        var it = listItems[m.id];
        if (!it) { renderList(); return; }
        it.name.textContent = m.name || kindInfo(m.kind).name;
        Engine.voxel.thumb(m, 96).then(function (u) { it.img.src = u; });
      }

      function loadModel(m) {
        if (model) saveNow();
        model = m;
        grid = Engine.voxel.grid(model);
        dirty = false;
        undoStack.length = redoStack.length = 0;
        colorIdx = 1;
        stroke = null;
        syncUndo();
        buildHelpers();
        rebuildMesh();
        renderSwatches();
        showInfo();
        renderList();
        if (controls) {
          var big = Math.max(W(), H(), D());
          controls.minDistance = big * 0.6;
          controls.maxDistance = big * 5;
        }
        resetCam(false);
        if (previewOn) buildPreview();
      }
      function switchTo(id) {
        if (model && id === model.id) return;
        var m = App.models.get(id);
        if (m) loadModel(m);
      }

      function rename(m) {
        if (!m) return;
        ui.prompt({ title: '幫模型取名字', label: '模型名字', value: m.name, maxLength: 12, placeholder: '例如：火箭小貓' }).then(function (v) {
          if (!v) return;
          m.name = v;
          if (model && m.id === model.id) { dirty = true; showInfo(); saveNow(); }
          else { App.kit.saveModel(m); }
          renderList();
        });
      }

      function removeModel(m) {
        ui.confirm({ title: '刪除「' + (m.name || '模型') + '」？', text: '刪除後就找不回來了。', yes: '刪除', no: '先不要', danger: true }).then(function (ok) {
          if (!ok) return;
          var isCur = model && m.id === model.id;
          if (isCur) { saveSoon.cancel(); dirty = false; }
          // 用到它的遊戲改回內建太空人，免得主角不見
          App.games.list().forEach(function (g) {
            if (g.hero && g.hero.model === m.id) { g.hero.model = 'builtin:astronaut'; App.kit.saveGame(g); }
          });
          if (App.models.get(m.id)) App.models.remove(m.id);
          ui.toast('刪掉了', { icon: 'trash' });
          if (isCur) { model = null; loadModel(lastModel() || blankModel('hero')); }
          else renderList();
        });
      }

      /* ───────── 新模型 ───────── */
      function newModelDialog() {
        var kind = model ? model.kind : 'hero';
        var choices = el('div', { class: 'md-new__grid' });
        var dlg;
        function choice(title, text, thumbModel, onPick) {
          var img = el('img', { alt: '' });
          if (thumbModel) Engine.voxel.thumb(thumbModel, 120).then(function (u) { img.src = u; });
          var b = el('button', { type: 'button', class: 'md-new__card' },
            el('span', { class: 'md-new__thumb' }, thumbModel ? img : ui.icon('plus', 36)),
            el('span', { class: 'md-new__title', text: title }),
            text ? el('span', { class: 'md-new__text', text: text }) : null);
          b.addEventListener('click', function () { ui.sfx('tap'); dlg.close(); onPick(); });
          return b;
        }
        function fill() {
          choices.textContent = '';
          choices.appendChild(choice('從空白開始', '自己一格一格捏', null, function () { start(blankModel(kind)); }));
          BUILTIN_BY_KIND[kind].forEach(function (n) {
            var src = Engine.voxel.builtin(n);
            choices.appendChild(choice('從「' + src.name + '」改', '複製一份給你改', src, function () { start(copyBuiltin(n, kind)); }));
          });
        }
        var seg = ui.segmented({ label: '要做什麼？', value: kind,
          options: KINDS.map(function (k) { return { id: k.id, label: k.label, icon: k.icon }; }),
          onChange: function (id) { kind = id; fill(); } });
        fill();
        dlg = ui.modal({ title: '新模型', icon: 'plus', wide: true, body: [seg.el, choices], actions: [{ label: '先不要', kind: 'soft' }] });
      }
      function start(m) {
        loadModel(m);
        if (m.data && grid.count()) { dirty = true; saveNow(); }
        renderList();
        ui.toast('開始做「' + m.name + '」', { icon: 'cube' });
      }

      /* ───────── 存成主角 ───────── */
      function saveAsHero() {
        var n = grid.count();
        if (n < HERO_MIN) {
          ui.toast('再多放幾個方塊，主角才看得清楚（至少 ' + HERO_MIN + ' 個，現在 ' + n + ' 個）', { kind: 'think', ms: 3400 });
          return;
        }
        dirty = true;
        saveNow();
        var game = App.kit.currentGame();
        if (game) {
          game.hero.model = model.id;
          App.kit.saveGame(game);
          ui.toast('「' + (game.title || '我的遊戲') + '」的主角換成「' + model.name + '」了', { kind: 'good', icon: 'astronaut', ms: 3400 });
        } else {
          ui.toast('存好了，之後做遊戲時就能選它當主角', { kind: 'good', icon: 'astronaut', ms: 3400 });
        }
        App.save(true);
        App.markStep(Z, 'hero');
      }

      /* ───────── 在遊戲裡看看 ───────── */
      function buildPreview() {
        clearGroup(previewGroup);
        var n = grid.count();
        // 一小塊 5×5 草地，跟遊戲裡的一格一樣大
        var lg = Engine.level.create(5, 1, 5);
        lg.box(0, 0, 0, 4, 0, 4, 1);
        lg.set(4, 0, 0, 3); lg.set(0, 0, 4, 3);
        var level = Engine.level.buildMesh(lg, { shadows: false });
        level.position.set(-2.5, -1, -2.5);
        previewGroup.add(level);
        var h = model.kind === 'prop' ? 1 : model.kind === 'creature' ? 0.9 : 1.5;
        var text;
        if (n) {
          model.data = Engine.level.rleEncode(grid.data);
          var m = Engine.voxel.mesh(model, { height: h });
          m.castShadow = false;
          previewGroup.add(m);
          // 方塊真正佔的高度（空間裡空著的部分不算）
          var top = 0;
          for (var y = grid.H - 1; y >= 0 && !top; y--) for (var i = 0; i < grid.W * grid.D; i++) {
            if (grid.data[y * grid.W * grid.D + i]) { top = y + 1; break; }
          }
          var maxDim = Math.max(grid.H, grid.W * 0.75, grid.D * 0.75);
          var real = Math.round(top * h / maxDim * 10) / 10;
          text = '在遊戲裡，一格地面就這麼大。「' + model.name + '」大約 ' + real + ' 格高。';
        } else {
          text = '先放一些方塊，才看得到它在遊戲裡的樣子。';
        }
        // 把整組放大，鏡頭不用動就看得清楚
        previewGroup.scale.setScalar(Math.max(W(), H(), D()) / 7);
        previewNote.textContent = text;
      }
      function setPreview(v) {
        previewOn = !!v;
        if (previewOn) buildPreview(); else clearGroup(previewGroup);
        previewGroup.visible = previewOn;
        editGroup.visible = !previewOn;
        view.classList.toggle('is-preview', previewOn);
        previewBtn.querySelector('span').textContent = previewOn ? '回去編輯' : '在遊戲裡看看';
        previewBtn.title = previewOn ? '回去編輯' : '在遊戲裡看看';
        toolbar.setAttribute('aria-hidden', String(previewOn));
        Array.prototype.forEach.call(toolbar.querySelectorAll('button'), function (b) { b.tabIndex = previewOn ? -1 : 0; });
        if (!previewOn) { syncUndo(); toolSeg.set(tool); }
        hideCursors();
      }

      /* ───────── 鍵盤 ───────── */
      function onKey(e) {
        if (ui.openModals && ui.openModals()) return;
        var t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
        var k = e.key.toLowerCase();
        if (e.ctrlKey || e.metaKey) {
          if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
          else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
          return;
        }
        if (e.altKey || previewOn) return;
        var map = { b: 'pen', e: 'erase', i: 'pick', f: 'fill' };
        if (map[k]) { e.preventDefault(); setTool(map[k]); }
        else if (k === 'm') { e.preventDefault(); setMirror(!mirror); }
      }
      document.addEventListener('keydown', onKey);
      offs.push(function () { document.removeEventListener('keydown', onKey); });

      // 從別的畫面（例如作品倉庫）帶著模型 id 進來
      var want = ctx.params && ctx.params.model && App.models.get(ctx.params.model);
      loadModel(want || lastModel() || blankModel('hero'));
      setTool('pen', true);
      // 地上的「正面」用畫布寫字：字型還沒載好時，載好再畫一次
      if (document.fonts && document.fonts.check && !document.fonts.check('52px Huninn')) {
        document.fonts.load('52px Huninn').then(function () { if (!closed && grid) buildHelpers(); }).catch(function () { /* 用預設字型 */ });
      }
      st.start();

      return function () {
        closed = true;
        offs.forEach(function (f) { f(); });
        saveSoon.cancel();
        saveNow();
        App.save(true);
        cursorGeo.dispose(); cursorEdge.dispose(); shadowGeo.dispose();
        shell.dispose();
      };
    }
  });
})();
