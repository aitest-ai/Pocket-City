/* admin.js — 擁有者：shell
 * 老師後台（PIN）：開放進度、場次、上課紀錄、求助紀錄、資料管理。以及每艙的「我卡住了」。
 * 上課紀錄只給老師看，不是成績；孩子的畫面不顯示。 */
(function () {
  'use strict';
  var App = window.App;
  var ui = App.ui;
  var el = ui.el;

  /* ───────── 我卡住了 ───────── */
  var tipIndex = {};
  App.help = {
    open: function (zone) {
      var z = DATA.zone(zone);
      var tips = (z && z.stuckTips && z.stuckTips.length) ? z.stuckTips : ['先停下來深呼吸，再看一次「跟著做」的提示。'];
      var i = tipIndex[zone] = ((tipIndex[zone] === undefined ? -1 : tipIndex[zone]) + 1) % tips.length;
      App.stuck(zone, 'help', '');
      var tip = el('p', { class: 'help-tip', text: tips[i] });
      var more = el('p', { class: 'ctl__hint', text: DATA.copy.stuckMore });
      var m = ui.modal({
        title: '我卡住了', icon: 'hand',
        body: [el('p', { text: DATA.copy.stuck }), tip, more],
        actions: [
          { label: '換一個方法', icon: 'bulb', kind: 'soft', onClick: function () {
            i = tipIndex[zone] = (i + 1) % tips.length;
            tip.textContent = tips[i];
            App.track('help.more');
          } },
          { label: '我試試看', kind: 'primary', onClick: function (close) { close(); } }
        ]
      });
      return m;
    }
  };

  /* ───────── 後台 ───────── */
  function csvCell(v) {
    v = String(v == null ? '' : v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function downloadCSV(name, rows) {
    var text = '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    var a = el('a', { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function courseTab(redraw) {
    var c = App.state.course;
    var n = c.sessions.length;
    var openSl = ui.slider({ label: '開放到第幾堂', min: 1, max: n, value: c.opened, unit: ' 堂', onChange: function (v) {
      App.course.setOpened(v); ui.toast('已開放到第 ' + v + ' 堂', { kind: 'good' }); redraw();
    } });
    var plan = ui.select({
      label: '課程安排', value: c.plan,
      options: Object.keys(DATA.plans).map(function (k) { return { id: k, label: DATA.planNames[k] || k }; }),
      onChange: function (v) {
        ui.confirm({ title: '換成「' + DATA.planNames[v] + '」？', text: '場次標題和日期會換成預設值，孩子的作品和進度不受影響。', yes: '換' }).then(function (ok) {
          if (ok) { App.course.apply(v); App.course.setOpened(1); }
          redraw();
        });
      }
    });
    var list = el('div', { class: 'ad-sessions' });
    c.sessions.forEach(function (s, i) {
      var title = ui.field({ label: '第 ' + (i + 1) + ' 堂', value: s.title, maxLength: 30, onChange: function (v) { s.title = v.trim() || s.title; App.save(); } });
      var date = el('input', { type: 'date', class: 'input ad-date', attrs: { 'aria-label': '第 ' + (i + 1) + ' 堂日期' } });
      date.value = s.date || '';
      date.addEventListener('change', function () { s.date = date.value; App.save(); });
      list.appendChild(el('div', { class: ['ad-session', i < c.opened && 'is-open'] },
        title.el, date,
        el('div', { class: 'ad-zones' }, s.zones.map(function (z) { var d = DATA.zone(z); return ui.badge(d ? d.name : z, i < c.opened ? 'good' : 'lock'); }))));
    });
    var base = location.href.split('#')[0].split('?')[0];
    var link = base + '?plan=' + c.plan + '&open=' + c.opened;
    var linkBox = ui.field({ label: '給學生的網址（開啟後自動開放到目前進度）', value: link, maxLength: 400 });
    linkBox.input.readOnly = true;
    return el('div', { class: 'ad-grid' },
      ui.panel({ title: '開放進度', icon: 'lock', body: [
        plan.el, openSl.el,
        el('p', { class: 'ctl__hint', text: '學生的電腦只會往前開放，不會因為網址而關掉已開放的艙。' }),
        linkBox.el,
        ui.button({ label: '複製網址', icon: 'copy', size: 'sm', onClick: function () { App.copyText(link); } })
      ] }),
      ui.panel({ title: '場次標題與日期', icon: 'calendar', body: list }));
  }

  function logTab() {
    var days = App.state.log.days;
    var keys = Object.keys(days).sort().reverse();
    if (!keys.length) return ui.empty({ icon: 'chart', title: '還沒有上課紀錄', text: '孩子開始操作後，這裡會出現每天的紀錄。' });
    var table = el('table', { class: 'ad-table' },
      el('thead', null, el('tr', null, ['日期', '專注分鐘', '卡住次數', '完成步驟', '試玩次數', '放積木', '放方塊'].map(function (h) { return el('th', { text: h }); }))),
      el('tbody', null, keys.map(function (k) {
        var d = days[k], kd = d.kinds || {};
        return el('tr', null, [k, d.min, d.stuck, kd.step || 0, kd.play || 0, kd['block.place'] || 0, kd['voxel.place'] || 0].map(function (v) { return el('td', { text: String(v) }); }));
      })));
    var steps = App.state.progress.steps;
    var prog = el('div', { class: 'ad-prog' }, DATA.zones.map(function (z) {
      var p = App.zoneProgress(z.id);
      var bar = ui.progress({ value: p.done, max: p.total, label: z.name });
      var last = Object.keys(steps[z.id] || {}).map(function (s) { return steps[z.id][s]; }).sort().pop();
      return el('div', { class: 'ad-prog__row' }, el('span', { text: z.name }), bar.el,
        el('span', { class: 'ctl__hint', text: last ? new Date(last).toLocaleDateString('zh-TW') : '—' }));
    }));
    return el('div', { class: 'ad-grid' },
      ui.panel({ title: '每天的紀錄', icon: 'chart', body: [
        el('p', { class: 'ctl__hint', text: '專注分鐘＝這一分鐘內有按鍵或點擊。這些數字只是觀察線索，不是成績。' }),
        el('div', { class: 'ad-table-wrap' }, table),
        ui.button({ label: '下載 CSV', icon: 'download', size: 'sm', onClick: function () {
          downloadCSV('上課紀錄-' + App.state.profile.nick + '.csv', [['日期', '專注分鐘', '卡住次數', '活動', '次數']].concat(
            [].concat.apply([], keys.map(function (k) {
              var d = days[k];
              var kinds = Object.keys(d.kinds || {});
              return kinds.length ? kinds.map(function (kd) { return [k, d.min, d.stuck, kd, d.kinds[kd]]; }) : [[k, d.min, d.stuck, '', '']];
            }))));
        } })
      ] }),
      ui.panel({ title: '各艙進度', icon: 'list', body: prog }));
  }

  function stuckTab() {
    var list = App.state.log.stuck.slice().reverse();
    if (!list.length) return ui.empty({ icon: 'hand', title: '還沒有求助紀錄', text: '孩子按「我卡住了」時會記在這裡，方便課後了解哪裡比較難。' });
    var byZone = {};
    list.forEach(function (s) { byZone[s.zone] = (byZone[s.zone] || 0) + 1; });
    return el('div', { class: 'ad-grid' },
      ui.panel({ title: '哪一艙最常卡住', icon: 'chart', body: el('div', { class: 'ad-prog' }, Object.keys(byZone).sort(function (a, b) { return byZone[b] - byZone[a]; }).map(function (z) {
        var d = DATA.zone(z);
        return el('div', { class: 'ad-prog__row' }, el('span', { text: d ? d.name : (z || '其他') }), ui.progress({ value: byZone[z], max: list.length }).el, el('span'));
      })) }),
      ui.panel({ title: '最近 50 筆', icon: 'clock', body: el('ul', { class: 'ad-stuck' }, list.slice(0, 50).map(function (s) {
        var d = DATA.zone(s.zone);
        return el('li', null, el('span', { class: 'ctl__hint', text: new Date(s.ts).toLocaleString('zh-TW') }), el('span', { text: (d ? d.name : s.zone) + (s.note ? '：' + s.note : '') }));
      })) }));
  }

  function dataTab(redraw) {
    var pin1 = ui.field({ label: '新的 PIN（4–8 位數字）', maxLength: 8 });
    pin1.input.inputMode = 'numeric';
    return el('div', { class: 'ad-grid' },
      ui.panel({ title: '更改 PIN', icon: 'key', body: [
        pin1.el,
        ui.button({ label: '儲存 PIN', size: 'sm', onClick: function () {
          var v = pin1.get().trim();
          if (!/^\d{4,8}$/.test(v)) { ui.toast('PIN 要是 4 到 8 位數字', { kind: 'think' }); return; }
          App.setPin(v); pin1.set(''); ui.toast('PIN 已更新', { kind: 'good' });
        } })
      ] }),
      ui.panel({ title: '預覽', icon: 'eye', body: [
        el('p', { class: 'ctl__hint', text: '在網址後面加上 ?open=all 可以暫時看到所有艙（不會存進孩子的進度）。' }),
        ui.button({ label: '用「全部開放」預覽', icon: 'eye', size: 'sm', onClick: function () { location.href = location.pathname + '?open=all#/command'; } })
      ] }),
      ui.panel({ title: '重新開始', icon: 'reset', body: [
        el('p', { class: 'ctl__hint', text: '清除這台電腦上的暱稱、作品與紀錄（PIN 保留）。建議先請孩子備份。' }),
        ui.button({ label: '清除這台電腦的資料', icon: 'trash', kind: 'danger', size: 'sm', onClick: function () {
          ui.confirm({ title: '真的要清除嗎？', text: '所有作品都會刪除，而且找不回來。', yes: '清除', danger: true }).then(function (ok) {
            if (!ok) return;
            App.backup.reset();
            App.go('checkin', null, { force: true });
          });
        } })
      ] }));
  }

  var unlocked = false;   // 只在這次開啟網頁期間有效
  App.registerScreen('admin', {
    open: function (root) {
      root.classList.add('starfield');
      var wrap = el('div', { class: 'ad' });
      root.appendChild(wrap);
      var tabId = 'course';
      var offs = [];

      function gate() {
        var pin = ui.field({ label: '老師 PIN', maxLength: 8 });
        pin.input.type = 'password';
        pin.input.inputMode = 'numeric';
        var msg = el('p', { class: 'ctl__hint', attrs: { 'aria-live': 'polite' } });
        var tries = 0;
        function go() {
          if (App.checkPin(pin.get().trim())) { unlocked = true; draw(); return; }
          tries += 1;
          msg.textContent = tries >= 3 ? '這裡是老師用的。要回去的話按「回任務中心」。' : 'PIN 不對，再試一次。';
          pin.set(''); pin.focus();
        }
        pin.input.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
        wrap.appendChild(el('div', { class: 'ad-gate sheet' },
          el('span', { class: 'modal__icon' }, ui.icon('teacher', 26)),
          el('h1', { class: 'modal__title', text: '老師入口' }),
          pin.el, msg,
          el('div', { class: 'cc-row' },
            ui.button({ label: '回任務中心', kind: 'ghost', onClick: function () { App.go('command'); } }),
            ui.button({ label: '進入', kind: 'primary', icon: 'check', onClick: go }))));
        setTimeout(function () { pin.focus(); }, 30);
      }

      function draw() {
        wrap.textContent = '';
        if (!unlocked) { gate(); return; }
        var body = el('div', { class: 'cc-body' });
        var tabs = ui.tabs({
          value: tabId,
          tabs: [
            { id: 'course', label: '開放進度', icon: 'lock' },
            { id: 'log', label: '上課紀錄', icon: 'chart' },
            { id: 'stuck', label: '求助紀錄', icon: 'hand' },
            { id: 'data', label: '資料與 PIN', icon: 'key' }
          ],
          onChange: function (id) { tabId = id; fill(); }
        });
        function fill() {
          body.textContent = '';
          body.appendChild({ course: courseTab, log: logTab, stuck: stuckTab, data: dataTab }[tabId](draw));
        }
        wrap.appendChild(el('div', { class: 'cc' },
          el('header', { class: 'cc-top on-dark' },
            el('div', { class: 'cc-brand' }, el('span', { class: 'ck-logo' }, ui.icon('teacher', 22)), el('span', { text: '老師後台' })),
            tabs.el,
            el('div', { class: 'cc-me' }, el('span', { class: 'cc-me__nick', text: '學生：' + App.state.profile.nick })),
            ui.button({ label: '離開後台', icon: 'back', onClick: function () { unlocked = false; App.go('command'); } })),
          el('div', { class: 'cc-scroll' }, body)));
        fill();
      }
      draw();
      return function () { offs.forEach(function (f) { f(); }); };
    }
  });
})();
