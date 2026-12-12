# 設計系統（給各艙開發者）

**方向**：溫暖的太空站。深藍夜空當背景，奶油白的艙壁面板當閱讀面；圓潤、厚實、像貼紙（2px 墨色邊框＋下沉陰影）。不是冷色霓虹科幻。全站只用 jf open 粉圓（`Huninn`）。

## Token（`css/style.css`）
- 夜空 `--space-900/800/700/600`；艙壁 `--hull-0/50/100/200`；墨色 `--ink-900/700/500/300`
- 強調 `--coral --sun --mint --sky --violet --rose`；回饋 `--good`（mint）`--think`（sun）`--tip`（sky）。**沒有錯誤紅**，危險動作用 coral 系的 `btn--danger`。
- 形狀 `--r-sm/md/lg`、`--bd`、`--press`；字級 `--fs-xs … --fs-2xl`（大字模式整體放大）
- 每艙強調色 `--zone`（zoneShell 會依 `DATA.zone(id).color` 設定）

## 元件（`App.ui`，完整簽章見 SPEC §4.2）
```js
var shell = ui.zoneShell(root, { zone: 'planet', onExit: ctx.exit });   // 上方列＋main＋side＋跟著做
shell.side.appendChild(ui.panel({ title: '工具', icon: 'wand', body: [...] }));
ui.button({ label: '試玩', icon: 'play', kind: 'primary', onClick });   // kind: primary/soft/ghost/danger
ui.iconButton({ icon: 'undo', label: '復原', onClick });                // label 也是 aria-label
ui.segmented({ options: [{ id, label, icon }], value, onChange });
ui.slider / toggle / select / field / swatches / progress / tabs
ui.analysis([{ kind: 'good'|'think'|'tip', text }]);
ui.modal / confirm / prompt / toast；ui.empty({ icon, title, text, action })；ui.keys(['W','A','S','D'])
```
- 孩子輸入的文字一律經 `ui.el` 的 `text` 或字串子節點，不要進 `innerHTML`。
- 圖示只用 `js/icons.js`（`ui.icon(name)`），不用 emoji 當圖示。
- 可點目標至少 40×40px；所有圖示按鈕要有 label。

## 文案語氣
- 嗶波是朋友，不是考官。短句、動詞開頭：「把起點放在地上」「再試一次」。
- 不說「錯」「失敗」「不及格」；說「可能」「想一想」「試試看」。
- 遊戲裡孩子自己設計的輸贏不在此限（「這一局結束」比「GAME OVER」好）。
- 繁體中文台灣用語；不出現英文除錯字串。
