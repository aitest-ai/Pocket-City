/* engine/blocks.js — 擁有者：engine
 * Blockly 積木編輯器。積木的定義來自 engine/script.js 的目錄；區域程式不要自己定義積木。
 * 用法：App.need('blockly').then(() => Engine.blocks.mount(container, { target, unlock, value, onChange })) */
(function () {
  'use strict';
  var Engine = window.Engine = window.Engine || {};
  var defined = false;
  var theme = null;

  function defineAll() {
    if (defined) return;
    defined = true;
    // 下拉選單可以是函式（例如音效清單），定義前先換成陣列。
    var jsons = Engine.script.BLOCKS.map(function (b) {
      var j = JSON.parse(JSON.stringify(b.json, function (k, v) { return typeof v === 'function' ? v() : v; }));
      return j;
    });
    Blockly.defineBlocksWithJsonArray(jsons);
    var C = Engine.script.CATS;
    var styles = {};
    Object.keys(C).forEach(function (k) { styles[k] = { colourPrimary: C[k].colour }; });
    theme = Blockly.Theme.defineTheme('sgs', {
      base: Blockly.Themes.Classic,
      fontStyle: { family: "Huninn, 'Microsoft JhengHei', 'PingFang TC', sans-serif", weight: 'normal', size: 13 },
      startHats: true,
      componentStyles: {
        workspaceBackgroundColour: '#fff9ee',
        toolboxBackgroundColour: '#f6eedc',
        toolboxForegroundColour: '#1b2040',
        flyoutBackgroundColour: '#e9dcc0',
        flyoutForegroundColour: '#1b2040',
        flyoutOpacity: 0.96,
        scrollbarColour: '#a3a8c4',
        insertionMarkerColour: '#1b2040',
        insertionMarkerOpacity: 0.3,
        cursorColour: '#ff7a59'
      },
      categoryStyles: styles
    });
  }

  function toolbox(unlock, who) {
    var list = Engine.script.available(unlock, who);
    var C = Engine.script.CATS;
    var cats = {};
    list.forEach(function (b) { (cats[b.cat] = cats[b.cat] || []).push(b); });
    return {
      kind: 'categoryToolbox',
      contents: Object.keys(C).filter(function (k) { return cats[k]; }).map(function (k) {
        return { kind: 'category', name: C[k].name, colour: C[k].colour, contents: cats[k].map(function (b) { return { kind: 'block', type: b.type }; }) };
      })
    };
  }

  // 計算工作區裡有多少塊積木（給追蹤與步驟判斷用）
  function stats(ws) {
    var all = ws.getAllBlocks(false);
    var types = {};
    all.forEach(function (b) { types[b.type] = (types[b.type] || 0) + 1; });
    return { count: all.length, types: types };
  }

  function mount(container, o) {
    o = o || {};
    defineAll();
    var big = window.App && App.state && App.state.settings.bigText;
    var ws = Blockly.inject(container, {
      toolbox: toolbox(o.unlock || 4, o.target || 'hero'),
      renderer: 'zelos',
      theme: theme,
      media: App.base + 'vendor/blockly/media/',
      sounds: !(window.App && App.state && App.state.settings.sound === false),
      trashcan: true,
      zoom: { controls: true, wheel: false, startScale: big ? 0.85 : 0.72, maxScale: 1.6, minScale: 0.4, scaleSpeed: 1.15 },
      move: { scrollbars: true, drag: true, wheel: true },
      grid: { spacing: 24, length: 2, colour: '#e9dcc0', snap: true },
      readOnly: !!o.readOnly
    });
    ws.addChangeListener(Blockly.Events.disableOrphans);
    if (o.value) {
      try { Blockly.serialization.workspaces.load(o.value, ws); }
      catch (e) { console.warn('[blocks] 載入積木失敗，改用空白工作區', e); ws.clear(); }
    }

    var timer = 0, alive = true;
    function save() { return Blockly.serialization.workspaces.save(ws); }
    ws.addChangeListener(function (e) {
      if (!alive || e.isUiEvent) return;
      if (e.type === Blockly.Events.BLOCK_CREATE && window.App) App.track('block.place');
      if (!o.onChange) return;
      clearTimeout(timer);
      timer = setTimeout(function () { if (alive) o.onChange(save(), stats(ws), e); }, 250);
    });

    var ro = window.ResizeObserver ? new ResizeObserver(function () { if (alive) Blockly.svgResize(ws); }) : null;
    if (ro) ro.observe(container);

    var lit = {};
    return {
      workspace: ws,
      save: save,
      compile: function () { return Engine.compile(save()); },
      stats: function () { return stats(ws); },
      // 執行中的積木閃一下，讓孩子看到是哪一塊在動
      flash: function (id) {
        if (!alive || !ws.getBlockById(id)) return;
        ws.highlightBlock(id, true);
        clearTimeout(lit[id]);
        lit[id] = setTimeout(function () { if (alive && ws.getBlockById(id)) ws.highlightBlock(id, false); }, 260);
      },
      load: function (json) { ws.clear(); if (json) Blockly.serialization.workspaces.load(json, ws); },
      resize: function () { Blockly.svgResize(ws); },
      dispose: function () {
        if (!alive) return;
        alive = false;
        clearTimeout(timer);
        Object.keys(lit).forEach(function (k) { clearTimeout(lit[k]); });
        if (ro) ro.disconnect();
        ws.dispose();
      }
    };
  }

  // 用程式產生積木存檔（範例與教學用），格式跟 Blockly 存檔一樣。
  // spec: { type, fields, next, inputs: { NAME: spec } }
  var n = 0;
  function blk(spec) {
    var b = { type: spec.type, id: 'ex' + (++n) + Math.random().toString(36).slice(2, 6) };
    if (spec.fields) b.fields = spec.fields;
    if (spec.inputs) {
      b.inputs = {};
      Object.keys(spec.inputs).forEach(function (k) { b.inputs[k] = { block: blk(spec.inputs[k]) }; });
    }
    if (spec.next) b.next = { block: blk(spec.next) };
    return b;
  }
  function seq(list) {
    if (!list.length) return null;
    var head = JSON.parse(JSON.stringify(list[0]));
    var cur = head;
    for (var i = 1; i < list.length; i++) { cur.next = JSON.parse(JSON.stringify(list[i])); cur = cur.next; }
    return head;
  }
  Engine.blocks = {
    mount: mount,
    toolbox: toolbox,
    // 由 [{ hat, body:[spec…], x, y }] 組出工作區存檔
    build: function (scripts) {
      return {
        blocks: {
          languageVersion: 0,
          blocks: scripts.map(function (s, i) {
            var h = { type: s.hat, fields: s.fields, next: seq(s.body || []) };
            var b = blk(h);
            b.x = s.x == null ? 20 : s.x;
            b.y = s.y == null ? 20 + i * 140 : s.y;
            return b;
          })
        }
      };
    },
    seq: seq
  };
})();
