/* ui.js — 擁有者：design
 * UI kit（SPEC.md §4.2）。孩子輸入的文字一律走 textContent，這個檔案不把呼叫者的文字放進 innerHTML。 */
(function () {
  'use strict';
  var App = window.App = window.App || {};
  var SVGNS = 'http://www.w3.org/2000/svg';
  var warned = {};

  function settings() { return (App.state && App.state.settings) || {}; }
  function zoneOf(id) { return window.DATA && DATA.zone ? DATA.zone(id) : null; }
  var seq = 0;
  function nextId(p) { seq += 1; return (p || 'ui') + '-' + seq; }

  /* ───────── 基本 ───────── */
  function el(tag, props) {
    var node = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'class') node.className = Array.isArray(v) ? v.filter(Boolean).join(' ') : v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'style') Object.keys(v).forEach(function (s) {
        if (s.indexOf('--') === 0) node.style.setProperty(s, v[s]); else node.style[s] = v[s];
      });
      else if (k === 'dataset') Object.keys(v).forEach(function (d) { node.dataset[d] = v[d]; });
      else if (k === 'attrs') Object.keys(v).forEach(function (a) { if (v[a] !== false && v[a] != null) node.setAttribute(a, v[a] === true ? '' : v[a]); });
      else if (k === 'on') Object.keys(v).forEach(function (e) { node.addEventListener(e, v[e]); });
      else node[k] = v;
    });
    for (var i = 2; i < arguments.length; i++) add(node, arguments[i]);
    return node;
  }
  function add(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { add(node, c); }); return; }
    if (child && child.el instanceof Node) child = child.el;
    node.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }

  function icon(name, size) {
    size = size || 20;
    var lib = App.icons || {};
    var body = lib[name];
    if (!body) {
      if (!warned[name]) { warned[name] = 1; console.warn('[ui] 找不到圖示', name); }
      body = lib['default'] || '';
    }
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'icon');
    svg.innerHTML = body;   // 圖示字串是 icons.js 的常數
    return svg;
  }

  function button(o) {
    o = o || {};
    var b = el('button', {
      type: 'button',
      class: ['btn', 'btn--' + (o.kind || 'soft'), 'btn--' + (o.size || 'md'), o.block && 'btn--block', !o.label && 'btn--icon'],
      title: o.title || null,
      disabled: !!o.disabled,
      attrs: { 'aria-label': !o.label ? (o.title || o.icon) : null }
    }, o.icon ? icon(o.icon, o.size === 'lg' ? 24 : o.size === 'sm' ? 16 : 20) : null, o.label ? el('span', { text: o.label }) : null);
    if (o.onClick) b.addEventListener('click', function (e) { sfx('tap'); o.onClick(e); });
    return b;
  }

  function iconButton(o) {
    o = o || {};
    var b = el('button', {
      type: 'button',
      class: ['btn', 'btn--icon', 'btn--' + (o.kind || 'ghost'), 'btn--' + (o.size || 'md'), o.active && 'is-active'],
      title: o.label, attrs: { 'aria-label': o.label, 'aria-pressed': o.active === undefined ? null : String(!!o.active) }
    }, icon(o.icon, o.size === 'lg' ? 24 : o.size === 'sm' ? 16 : 20));
    if (o.onClick) b.addEventListener('click', function (e) { sfx('tap'); o.onClick(e); });
    b.setActive = function (v) { b.classList.toggle('is-active', !!v); b.setAttribute('aria-pressed', String(!!v)); };
    return b;
  }

  /* ───────── 對話框 ───────── */
  var layer = null;
  function overlayRoot() {
    if (!layer || !layer.isConnected) {
      layer = el('div', { class: 'ui-layer' });
      document.body.appendChild(layer);
    }
    return layer;
  }
  var stack = [];
  var FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  function modal(o) {
    o = o || {};
    var dismissable = o.dismissable !== false;
    var prev = document.activeElement;
    var titleId = nextId('dlg');
    var closed = false;
    var actions = el('div', { class: 'modal__actions' });
    var box = el('div', {
      class: ['modal', o.wide && 'modal--wide'],
      attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId }
    },
      el('div', { class: 'modal__head' },
        o.icon ? el('span', { class: 'modal__icon' }, icon(o.icon, 24)) : null,
        el('h2', { class: 'modal__title', id: titleId, text: o.title || '' }),
        dismissable ? iconButton({ icon: 'close', label: '關閉', size: 'sm', onClick: function () { close(); } }) : null),
      el('div', { class: 'modal__body' }, typeof o.body === 'string' ? el('p', { text: o.body }) : o.body),
      actions);
    var back = el('div', { class: 'modal-back' }, box);
    back.addEventListener('mousedown', function (e) { if (e.target === back && dismissable) close(); });

    var api = { el: box, close: close };
    (o.actions || []).forEach(function (a, i) {
      actions.appendChild(button({
        label: a.label, icon: a.icon, kind: a.kind || (i === (o.actions.length - 1) ? 'primary' : 'soft'),
        disabled: a.disabled,
        onClick: function () { if (a.onClick) a.onClick(close); else close(); }
      }));
    });
    if (!actions.children.length) actions.remove();

    function onKey(e) {
      if (stack[stack.length - 1] !== api) return;
      if (e.key === 'Escape' && dismissable) { e.preventDefault(); close(); }
      if (e.key === 'Tab') {
        var f = Array.prototype.filter.call(box.querySelectorAll(FOCUSABLE), function (n) { return n.offsetParent !== null; });
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    }
    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey, true);
      back.remove();
      var i = stack.indexOf(api);
      if (i >= 0) stack.splice(i, 1);
      if (prev && prev.focus && prev.isConnected) prev.focus();
      if (o.onClose) o.onClose();
    }
    document.addEventListener('keydown', onKey, true);
    overlayRoot().appendChild(back);
    stack.push(api);
    sfx('open');
    setTimeout(function () {
      var first = box.querySelector('.modal__body ' + FOCUSABLE) || actions.querySelector('.btn--primary') || box.querySelector(FOCUSABLE);
      if (first) first.focus();
    }, 0);
    return api;
  }

  function confirm(o) {
    o = o || {};
    return new Promise(function (resolve) {
      var answer = false;
      modal({
        title: o.title || '確定嗎？', icon: o.danger ? 'help' : 'question', body: o.text || '',
        onClose: function () { resolve(answer); },
        actions: [
          { label: o.no || '先不要', kind: 'soft' },
          { label: o.yes || '好', kind: o.danger ? 'danger' : 'primary', onClick: function (close) { answer = true; close(); } }
        ]
      });
    });
  }

  function prompt(o) {
    o = o || {};
    return new Promise(function (resolve) {
      var answer = null;
      var f = field({ label: o.label || '', value: o.value || '', placeholder: o.placeholder, maxLength: o.maxLength || 20, multiline: o.multiline });
      var m = modal({
        title: o.title || '', icon: 'edit', body: f.el,
        onClose: function () { resolve(answer); },
        actions: [
          { label: '取消', kind: 'soft' },
          { label: '好', kind: 'primary', onClick: function (close) { answer = f.get().trim(); close(); } }
        ]
      });
      if (!o.multiline) f.input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); answer = f.get().trim(); m.close(); }
      });
      setTimeout(function () { f.focus(); f.input.select(); }, 10);
    });
  }

  /* ───────── 提示 ───────── */
  var toastBox = null;
  function toast(text, o) {
    o = o || {};
    if (!toastBox || !toastBox.isConnected) {
      toastBox = el('div', { class: 'toasts', attrs: { 'aria-live': 'polite', role: 'status' } });
      document.body.appendChild(toastBox);
    }
    var t = el('div', { class: ['toast', 'toast--' + (o.kind || 'info')] },
      icon(o.icon || (o.kind === 'good' ? 'check' : o.kind === 'think' ? 'bulb' : 'info'), 20),
      el('span', { text: text }));
    toastBox.appendChild(t);
    while (toastBox.children.length > 3) toastBox.firstChild.remove();
    setTimeout(function () {
      t.classList.add('is-out');
      setTimeout(function () { t.remove(); }, 250);
    }, o.ms || 2600);
    return t;
  }

  /* ───────── 容器 ───────── */
  function panel(o) {
    o = o || {};
    var body = el('div', { class: 'panel__body' }, o.body);
    var head = o.title ? el('div', { class: 'panel__head' },
      o.icon ? icon(o.icon, 20) : null, el('h3', { class: 'panel__title', text: o.title })) : null;
    var p = el('section', { class: ['panel', o.collapsible && 'panel--collapsible'] }, head, body,
      o.actions && o.actions.length ? el('div', { class: 'panel__actions' }, o.actions) : null);
    if (o.collapsible && head) {
      var open = o.open !== false;
      var tog = iconButton({ icon: 'chevron-down', label: '收合', size: 'sm' });
      head.appendChild(tog);
      var set = function (v) {
        open = v; p.classList.toggle('is-closed', !open);
        tog.setAttribute('aria-expanded', String(open));
        tog.setAttribute('aria-label', open ? '收合' : '展開');
      };
      tog.addEventListener('click', function () { set(!open); });
      set(open);
    }
    p.body = body;
    return p;
  }

  function choiceGroup(cls, role, o) {
    var value = o.value;
    var btns = {};
    var wrap = el('div', { class: cls, attrs: { role: role, 'aria-label': o.label || null } });
    (o.tabs || o.options || []).forEach(function (t) {
      var b = el('button', {
        type: 'button', class: cls + '__item', dataset: { id: t.id },
        attrs: { role: role === 'tablist' ? 'tab' : 'radio' }
      }, t.icon ? icon(t.icon, 18) : null, el('span', { text: t.label }));
      b.addEventListener('click', function () {
        if (value === t.id) return;
        set(t.id); sfx('tap');
        if (o.onChange) o.onChange(t.id);
      });
      btns[t.id] = b;
      wrap.appendChild(b);
    });
    wrap.addEventListener('keydown', function (e) {
      var ids = Object.keys(btns);
      var i = ids.indexOf(value);
      var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      var n = ids[(i + d + ids.length) % ids.length];
      btns[n].click(); btns[n].focus();
    });
    function set(id) {
      value = id;
      Object.keys(btns).forEach(function (k) {
        var on = k === id;
        btns[k].classList.toggle('is-on', on);
        btns[k].setAttribute(role === 'tablist' ? 'aria-selected' : 'aria-checked', String(on));
        btns[k].tabIndex = on ? 0 : -1;
      });
    }
    set(value);
    return { el: wrap, set: set, get: function () { return value; } };
  }
  function tabs(o) { return choiceGroup('tabs', 'tablist', o || {}); }
  function segmented(o) {
    o = o || {};
    var g = choiceGroup('seg', 'radiogroup', o);
    if (!o.label) return g;
    return { el: el('div', { class: 'ctl' }, el('span', { class: 'ctl__label', text: o.label }), g.el), set: g.set, get: g.get };
  }

  /* ───────── 表單 ───────── */
  function slider(o) {
    o = o || {};
    var id = nextId('sl');
    var out = el('output', { class: 'ctl__value', attrs: { for: id } });
    var input = el('input', { type: 'range', id: id, class: 'range', min: o.min || 0, max: o.max == null ? 10 : o.max, step: o.step || 1 });
    input.value = o.value == null ? input.min : o.value;
    function show() { out.textContent = input.value + (o.unit || ''); input.style.setProperty('--pct', ((input.value - input.min) / ((input.max - input.min) || 1) * 100) + '%'); }
    input.addEventListener('input', function () { show(); if (o.onInput) o.onInput(+input.value); });
    input.addEventListener('change', function () { if (o.onChange) o.onChange(+input.value); });
    show();
    return {
      el: el('div', { class: 'ctl ctl--slider' }, el('div', { class: 'ctl__row' }, el('label', { class: 'ctl__label', attrs: { for: id }, text: o.label || '' }), out), input),
      input: input,
      set: function (v) { input.value = v; show(); }, get: function () { return +input.value; }
    };
  }

  function toggle(o) {
    o = o || {};
    var value = !!o.value;
    var sw = el('button', { type: 'button', class: 'switch', attrs: { role: 'switch' } }, el('span', { class: 'switch__knob' }));
    var id = nextId('tg');
    var lab = el('span', { class: 'ctl__label', id: id, text: o.label || '' });
    sw.setAttribute('aria-labelledby', id);
    function set(v) { value = !!v; sw.setAttribute('aria-checked', String(value)); sw.classList.toggle('is-on', value); }
    sw.addEventListener('click', function () { set(!value); sfx('tap'); if (o.onChange) o.onChange(value); });
    set(value);
    var wrap = el('div', { class: 'ctl ctl--toggle' }, el('div', { class: 'ctl__text' }, lab, o.hint ? el('span', { class: 'ctl__hint', text: o.hint }) : null), sw);
    lab.addEventListener('click', function () { sw.click(); });
    return { el: wrap, set: set, get: function () { return value; } };
  }

  function select(o) {
    o = o || {};
    var id = nextId('se');
    var s = el('select', { id: id, class: 'input select' });
    (o.options || []).forEach(function (op) { s.appendChild(el('option', { value: op.id, text: op.label })); });
    if (o.value != null) s.value = o.value;
    s.addEventListener('change', function () { if (o.onChange) o.onChange(s.value); });
    return {
      el: el('div', { class: 'ctl' }, o.label ? el('label', { class: 'ctl__label', attrs: { for: id }, text: o.label }) : null, s),
      input: s, set: function (v) { s.value = v; }, get: function () { return s.value; }
    };
  }

  function field(o) {
    o = o || {};
    var id = nextId('fd');
    var input = el(o.multiline ? 'textarea' : 'input', {
      id: id, class: 'input', placeholder: o.placeholder || '', maxLength: o.maxLength || (o.multiline ? 400 : 40),
      attrs: { autocomplete: 'off', spellcheck: 'false', rows: o.multiline ? (o.rows || 4) : null }
    });
    if (!o.multiline) input.type = 'text';
    input.value = o.value || '';
    var count = o.maxLength ? el('span', { class: 'ctl__hint ctl__count' }) : null;
    function upd() { if (count) count.textContent = input.value.length + ' / ' + o.maxLength; }
    input.addEventListener('input', function () { upd(); if (o.onInput) o.onInput(input.value); });
    input.addEventListener('change', function () { if (o.onChange) o.onChange(input.value); });
    upd();
    return {
      el: el('div', { class: 'ctl' }, o.label ? el('label', { class: 'ctl__label', attrs: { for: id }, text: o.label }) : null, input, count),
      input: input,
      set: function (v) { input.value = v; upd(); }, get: function () { return input.value; },
      focus: function () { input.focus(); }
    };
  }

  function swatches(o) {
    o = o || {};
    var value = o.value;
    var items = {};
    var row = el('div', { class: 'swatches', attrs: { role: 'radiogroup', 'aria-label': o.label || '顏色' } });
    (o.colors || []).forEach(function (c, i) {
      var b = el('button', { type: 'button', class: 'swatch', style: { '--c': c }, attrs: { role: 'radio', 'aria-label': '顏色 ' + (i + 1) + ' ' + c } });
      b.addEventListener('click', function () { set(c); sfx('tap'); if (o.onChange) o.onChange(c); });
      items[c.toLowerCase()] = b;
      row.appendChild(b);
    });
    function set(c) {
      value = c;
      Object.keys(items).forEach(function (k) {
        var on = c && k === String(c).toLowerCase();
        items[k].classList.toggle('is-on', on);
        items[k].setAttribute('aria-checked', String(on));
      });
    }
    set(value);
    return {
      el: o.label ? el('div', { class: 'ctl' }, el('span', { class: 'ctl__label', text: o.label }), row) : row,
      set: set, get: function () { return value; }
    };
  }

  function progress(o) {
    o = o || {};
    var bar = el('span', { class: 'progress__bar' });
    var txt = el('span', { class: 'progress__text' });
    var wrap = el('div', { class: 'progress', attrs: { role: 'progressbar', 'aria-label': o.label || '進度' } },
      el('span', { class: 'progress__track' }, bar), txt);
    function set(v, max) {
      max = max == null ? (o.max || 1) : max; o.max = max;
      var pct = max ? Math.max(0, Math.min(1, v / max)) : 0;
      bar.style.width = (pct * 100) + '%';
      wrap.setAttribute('aria-valuenow', v); wrap.setAttribute('aria-valuemax', max);
      txt.textContent = v + ' / ' + max;
    }
    set(o.value || 0, o.max);
    return { el: wrap, set: set };
  }

  /* ───────── 展示 ───────── */
  function badge(text, kind) {
    return el('span', { class: ['badge', kind && 'badge--' + kind], text: text });
  }

  function card(o) {
    o = o || {};
    var clickable = !!o.onClick;
    var c = el(clickable ? 'button' : 'div', {
      type: clickable ? 'button' : null,
      class: ['card', o.locked && 'is-locked', clickable && 'card--click'],
      style: o.color ? { '--card': o.color } : null,
      attrs: { 'aria-disabled': o.locked ? 'true' : null }
    },
      o.thumb ? el('div', { class: 'card__thumb' }, typeof o.thumb === 'string' ? el('img', { src: o.thumb, alt: '' }) : o.thumb)
        : o.icon ? el('div', { class: 'card__icon' }, icon(o.locked ? 'lock' : o.icon, 28)) : null,
      el('div', { class: 'card__body' },
        el('div', { class: 'card__title' }, el('span', { text: o.title || '' }), o.badge ? (o.badge instanceof Node ? o.badge : badge(o.badge)) : null),
        o.text ? el('p', { class: 'card__text', text: o.text }) : null,
        o.meta ? el('div', { class: 'card__meta' }, o.meta) : null));
    if (clickable) c.addEventListener('click', function (e) { sfx('tap'); o.onClick(e); });
    return c;
  }

  function empty(o) {
    o = o || {};
    return el('div', { class: 'empty' },
      el('div', { class: 'empty__bot' }, icon(o.icon || 'robot', 40)),
      el('h3', { class: 'empty__title', text: o.title || '' }),
      o.text ? el('p', { class: 'empty__text', text: o.text }) : null,
      o.action ? (o.action instanceof Node ? o.action : button(o.action)) : null);
  }

  function keys(list) {
    return el('span', { class: 'keys' }, (list || []).map(function (k) { return el('kbd', { text: k }); }));
  }

  var KIND_ICON = { good: 'check', think: 'bulb', tip: 'sparkle' };
  var KIND_NAME = { good: '做得好', think: '想一想', tip: '小技巧' };
  function analysis(items) {
    var list = el('ul', { class: 'analysis' });
    (items || []).forEach(function (it) {
      list.appendChild(el('li', { class: ['analysis__item', 'analysis__item--' + it.kind] },
        el('span', { class: 'analysis__tag' }, icon(KIND_ICON[it.kind] || 'info', 16), el('span', { text: KIND_NAME[it.kind] || '' })),
        el('span', { class: 'analysis__text', text: it.text })));
    });
    if (!items || !items.length) list.appendChild(el('li', { class: 'analysis__none', text: '還沒有東西可以看，先動手做做看。' }));
    return list;
  }

  /* ───────── 艙區外殼 ───────── */
  function zoneShell(root, o) {
    o = o || {};
    var z = zoneOf(o.zone) || { name: o.zone || '', icon: 'cube', color: '#4db5ff', steps: [] };
    var tools = el('div', { class: 'zs-tools' });
    var status = el('span', { class: 'zs-status', attrs: { 'aria-live': 'polite' } });
    var top = el('header', { class: 'zs-top' },
      button({ icon: 'back', label: '回太空站', kind: 'ghost', onClick: function () { if (o.onExit) o.onExit(); } }),
      el('div', { class: 'zs-name' }, el('span', { class: 'zs-badge' }, icon(z.icon, 22)),
        el('div', null, el('div', { class: 'zs-title', text: z.name }), z.tagline ? el('div', { class: 'zs-tag', text: z.tagline }) : null)),
      status, tools,
      button({ icon: 'hand', label: '我卡住了', kind: 'soft', onClick: function () {
        if (App.help && App.help.open) App.help.open(o.zone);
        else modal({ title: '我卡住了', icon: 'hand', body: '沒關係，先深呼吸。可以請老師或同學一起看看。', actions: [{ label: '好' }] });
      } }));
    var main = el('main', { class: 'zs-main' });
    var side = el('aside', { class: 'zs-side' });
    var sideToggle = iconButton({ icon: 'chevron-left', label: '打開工具欄', kind: 'soft', onClick: function () {
      shell.classList.toggle('is-side-open');
      sideToggle.setAttribute('aria-label', shell.classList.contains('is-side-open') ? '收起工具欄' : '打開工具欄');
    } });
    sideToggle.classList.add('zs-side-toggle');

    var g = guidePanel(o.zone, z);
    var shell = el('div', { class: 'zone-shell', style: { '--zone': z.color || '#4db5ff' } },
      top, el('div', { class: 'zs-body' }, main, sideToggle, side), g.el);
    root.appendChild(shell);
    return {
      el: shell, top: top, main: main, side: side, guide: g,
      addTool: function (n) { tools.appendChild(n instanceof Node ? n : n.el); return n; },
      setStatus: function (t) { status.textContent = t || ''; },
      dispose: g.dispose
    };
  }

  function guidePanel(zoneId, z) {
    var list = el('ol', { class: 'guide__list' });
    var hint = el('p', { class: 'guide__hint' });
    var count = el('span', { class: 'guide__count' });
    var open = !(App.state && App.state.settings && App.state.settings.guideClosed);
    var tog = iconButton({ icon: 'chevron-down', label: '收合跟著做', size: 'sm' });
    var box = el('section', { class: 'guide', attrs: { 'aria-label': '跟著做' } },
      el('div', { class: 'guide__head' },
        el('span', { class: 'guide__bot' }, icon('robot', 22)),
        el('div', { class: 'guide__heading' }, el('strong', { text: '跟著做' }), count), tog),
      el('div', { class: 'guide__body' }, hint, list));
    function setOpen(v) {
      open = v;
      box.classList.toggle('is-closed', !open);
      tog.setAttribute('aria-label', open ? '收合跟著做' : '展開跟著做');
    }
    tog.addEventListener('click', function () { setOpen(!open); });
    box.querySelector('.guide__head').addEventListener('dblclick', function () { setOpen(!open); });

    function done(id) { return App.stepDone ? App.stepDone(zoneId, id) : false; }
    function refresh() {
      list.textContent = '';
      var steps = z.steps || [];
      var current = null, req = 0, reqDone = 0;
      steps.forEach(function (s) {
        var d = done(s.id);
        if (!s.optional) { req += 1; if (d) reqDone += 1; }
        if (!d && !current && !s.optional) current = s;
      });
      if (!current) steps.forEach(function (s) { if (!current && !done(s.id)) current = s; });
      steps.forEach(function (s) {
        var d = done(s.id);
        list.appendChild(el('li', { class: ['guide__step', d && 'is-done', s === current && 'is-current', s.optional && 'is-optional'] },
          el('span', { class: 'guide__check' }, d ? icon('check', 14) : null),
          el('span', { class: 'guide__text', text: s.text }),
          s.optional ? badge('加分', 'tip') : null));
      });
      count.textContent = reqDone + ' / ' + req;
      if (req && reqDone === req && !current) hint.textContent = '全部完成了。你可以繼續玩、繼續改，或回太空站去下一艙。';
      else if (req && reqDone === req) hint.textContent = '主要任務完成了。想挑戰的話，試試「加分」任務：' + (current.hint || current.text);
      else hint.textContent = current ? (current.hint || current.text) : '';
      box.classList.toggle('is-complete', req > 0 && reqDone === req);
    }
    // 畫面離開後外殼被移除；下次收到事件時自己退訂，區域忘了呼叫 dispose 也不會漏。
    var off = App.on ? App.on('step', function (e) {
      if (!box.isConnected) { off(); return; }
      if (!e || e.zone === zoneId) refresh();
    }) : function () {};
    refresh(); setOpen(open);
    return { el: box, refresh: refresh, open: setOpen, dispose: off };
  }

  /* ───────── 音效 ───────── */
  var actx = null;
  function sfx(name) {
    if (settings().sound === false) return;
    try {
      if (!actx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC || !navigator.userActivation || !navigator.userActivation.hasBeenActive) return;
        actx = new AC();
      }
      if (actx.state === 'suspended') actx.resume();
      var tones = {
        tap: [[660, 0.04, 0.05]],
        pop: [[520, 0.05, 0.07], [780, 0.05, 0.06]],
        open: [[440, 0.06, 0.05], [660, 0.08, 0.05]],
        good: [[660, 0.07, 0.07], [880, 0.07, 0.07], [1180, 0.12, 0.06]]
      }[name] || [[600, 0.05, 0.05]];
      var t = actx.currentTime;
      tones.forEach(function (tn) {
        var o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = tn[0];
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(tn[2], t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + tn[1]);
        o.connect(g); g.connect(actx.destination);
        o.start(t); o.stop(t + tn[1] + 0.02);
        t += tn[1] * 0.8;
      });
    } catch (e) { /* 音效失敗不影響操作 */ }
  }

  App.ui = {
    el: el, icon: icon, button: button, iconButton: iconButton,
    modal: modal, confirm: confirm, prompt: prompt, toast: toast,
    panel: panel, tabs: tabs, segmented: segmented, slider: slider, toggle: toggle, select: select,
    field: field, swatches: swatches, progress: progress, badge: badge, card: card, empty: empty,
    keys: keys, analysis: analysis, zoneShell: zoneShell, sfx: sfx,
    openModals: function () { return stack.length; }
  };
})();
