# 星際遊戲製造站 SPEC（v0.1）

所有開發者（含各 agent）共用的合約。**改合約先改這份文件**；不確定就照這裡寫的做，覺得這裡有錯就回報給擁有 `SPEC.md` 的人，不要各自繞過去。

- 產品名：**星際遊戲製造站**（簡稱「製造站」）
- 對象：國小中高年級為主（低年級可在大人陪同下使用），電腦教室鍵盤＋滑鼠，Chrome／Edge
- 部署：Vercel 靜態站（根目錄就是 `game-station/`）
- 語言：介面一律繁體中文（台灣用語），句子短、動詞開頭、不用驚嘆號轟炸

---

## 1. 世界觀與教學設計

孩子是太空站的「遊戲工程師」。太空站每個艙是一間**真的能用**的工作室；同一款遊戲從第一艙一路長大，最後變成一顆「遊戲星球」發射到星系裡。

站上的小幫手機器人叫**嗶波**（跟著做面板、提示、空畫面都由它說話）。語氣：朋友，不是考官。

### 1.1 艙區（zone）

| n | id | 名稱 | 孩子做什麼 | 概念 | 產出（傳給下一艙） |
|---|---|---|---|---|---|
| 1 | `boarding` | 登艦艙 | 玩示範遊戲、認識四個零件、改一個數字 | 遊戲的組成 | 第一個改造版 |
| 2 | `modeler` | 造型工坊 | 用方塊捏主角與道具 | 3D 空間、座標 | 方塊模型（model） |
| 3 | `planet` | 星球建造艙 | 蓋地形、放起點終點與寶物 | 關卡、難度 | 關卡（level） |
| 4 | `motion` | 動力實驗室 | 積木：按鍵移動、跳躍 | 事件、順序 | 會動的主角 |
| 5 | `rules` | 規則控制室 | 積木：分數、生命、過關與失敗 | 條件、變數 | 可以贏的遊戲 |
| 6 | `creatures` | 生物艙 | 積木：巡邏、追逐 | 迴圈、行為 | 有對手的遊戲 |
| 7 | `fx` | 聲光艙 | 音效、粒子、天空、標題畫面 | 回饋與手感 | 完整遊戲 |
| 8 | `testflight` | 試飛場 | 試玩、看報告、互玩、回饋卡、修改 | 除錯、迭代 | 定版 |
| 9 | `gallery` | 星系展覽廳 | 發射星球、寫導覽詞、登陸別人的星球 | 表達、分享 | 遊戲星球＋分享碼＋證書 |

非艙區畫面（screen）：`checkin`（登艦報到）、`hub`（太空站走動）、`command`（任務中心）、`admin`（老師後台）。

每艙的「跟著做」步驟 id 定義在 `js/data.js` 的 `DATA.zones[i].steps`，那是唯一來源。

### 1.2 原則（每個畫面都要守）

- **真工具，不是展示**：每艙做出的東西會存進存檔，並且下一艙真的用到。
- **提示而非考試**：回饋分三類 `good`（做得好）／`think`（想一想）／`tip`（小技巧）。不出現「錯」「失敗了你」「不及格」，不計分、不排名。遊戲裡孩子自己設計的「失敗」條件不在此限。
- **低壓力、可預測**：製作工具不倒數、不催促；任何動作都能復原或重來；離開前自動存檔。
- **隱私**：只收暱稱。程式、範例、畫面不得出現真實姓名、學號、學校、診斷。報到畫面提醒「不要用真實姓名」。
- **開放探索**：太空站可自由走動；但任務中心一定有「直接前往」清單，不強迫走 3D。
- **無障礙**：鍵盤可操作、可見的 focus、對比至少 AA、點擊目標 ≥ 40px、尊重「減少動態」與「大字模式」。

---

## 2. 技術規則

- **純靜態、免編譯**：傳統 `<script>` + IIFE，全域只有 `App`、`Engine`、`DATA`（以及第三方 `THREE`、`Blockly`）。不用 ES module、不用 npm build、不連外部 CDN。
- **three.js r128**（`vendor/three/three.min.js`，addons 用 `examples/js` 版）。
  - r128 **沒有色彩管理**：顏色一律經 `App.gfx.color(hex)`（sRGB→linear）；renderer 由 `App.stage.create` 設好 `outputEncoding = sRGBEncoding`；貼圖設 `encoding = THREE.sRGBEncoding`。不要直接 `new THREE.Color('#xxxxxx')` 拿去當材質色。
  - **不要自己 new WebGLRenderer**。一律用 `ctx.stage(container, opts)`／`App.stage.create`，離開時由它統一釋放（renderer guard）。
  - 不使用 PMREM／環境貼圖（r128 有洩漏）。
- **Blockly 13**（`vendor/blockly/`，`App.need('blockly')` 延遲載入，繁中訊息檔一起載）。只透過 `Engine.blocks` 使用，區域程式不要直接定義積木。
- **不使用 `eval`／`new Function`**。積木 → AST → 直譯器（`Engine` 提供）。匯入的分享碼只當資料。
- **DOM 一律用 `App.ui.el`／`textContent`**，孩子輸入的文字不得進 `innerHTML`。
- 字型：`vendor/fonts/huninn.woff2`（jf open 粉圓，OFL），全站只用這一套。
- 檔案編碼 UTF-8、2 空白縮排、`'use strict'`、分號。註解寫「為什麼」。
- 瀏覽器：近兩年的 Chrome／Edge。可用 `CompressionStream`，但要有不支援時的退路。

### 2.1 目錄與擁有者

```
game-station/
  index.html            core
  SPEC.md  README.md    core
  css/style.css         design      （設計系統；區域專屬樣式放 css/zones/<id>.css）
  css/zones/<id>.css    各區域
  js/core.js            core        狀態、儲存、路由、舞台、追蹤
  js/data.js            core        艙區、場次、步驟、文案
  js/main.js            core        開機、報到、全域 HUD、施工中替身
  js/ui.js              design      UI kit
  js/icons.js           design      SVG 圖示
  js/command.js         shell       任務中心
  js/admin.js           shell       老師後台、我卡住了
  js/engine/*.js        engine      遊戲資料模型、執行期、積木、分析器、方塊模型、音效
  js/world.js           world       太空站走動
  js/zones/<id>.js      各區域
  lab/*.html            各自的測試頁（不進正式導覽）
  vendor/               第三方，不可修改
```

**只能改自己擁有的檔案。** 需要別人改，就在回報裡寫清楚「請 X 的擁有者做 Y」。

### 2.2 載入順序（index.html）

`three.min.js` → `core.js` → `icons.js` → `ui.js` → `data.js` → `engine/*.js` → `command.js` → `admin.js` → `world.js` → `zones/*.js` → `main.js`（最後，負責開機）。
每個檔案都要能在「後面的檔案還沒載入」時安全執行（只註冊，不立刻呼叫別人）。

---

## 3. core.js 合約（全域 `App`）

### 3.1 事件
`App.on(evt, fn)` → 回傳取消函式；`App.emit(evt, payload)`。
事件：`state`（存檔內容變了）、`route`、`step`（`{zone, step}`）、`unlock`、`settings`。

### 3.2 狀態
`App.state` 是活的物件，改完呼叫 `App.save()`（300ms 去抖動；`App.save(true)` 立刻寫）。

```js
{
  v: 1,
  profile:  { nick: '', suit: '#ff7a59', createdAt: 0 },
  settings: { quality: 'auto', reduceMotion: false, bigText: false, sound: true },
  course:   { plan: '8', sessions: [ { id, title, date, zones: [zoneId…] } ], opened: 1 },
  progress: { steps: { [zone]: { [step]: ts } }, visited: { [zone]: ts }, explore: { [pointId]: ts } },
  games:    { [gameId]: Game },      // 見 §6
  currentGame: gameId | null,
  models:   { [modelId]: VoxelModel },
  works:    [ { id, kind: 'game'|'model', ref, title, ts } ],
  log:      { days: { 'YYYY-MM-DD': { min: 0, stuck: 0, kinds: { [kind]: n } } }, stuck: [ { ts, zone, kind, note } ] },
  admin:    { pin: '<hash>' }
}
```

- 儲存鍵：localStorage `sgs1:state`；IndexedDB 資料庫 `sgs1`（store `blobs`，只放可重新產生的縮圖）。
- 存檔文字前綴：整份存檔 `SGS1:`；單一遊戲分享碼 `SGSG1:`。後面接 `Z`（gzip+base64）或 `J`（純 base64 JSON）。
- 版本升級寫在 `core.js` 的 `migrate()`，不可丟資料。

### 3.3 路由與註冊
```js
App.registerScreen(id, { open(root, ctx) { …; return cleanup; } })
App.registerZone(id,   { open(root, ctx) { …; return cleanup; } })
App.go(route, params)      // 'checkin' | 'hub' | 'command' | 'admin' | 'zone:<id>'
App.back()                 // 回上一個畫面；沒有就回 hub
App.route                  // { name, params }
```
- `open` 拿到一個空的 `root`（`<div class="screen">`，填滿視窗），**必須回傳 cleanup**：移除監聽、停掉計時器與音效。舞台由 core 自動釋放。
- 網址用 hash（`#/zone/motion`），重新整理會回到同一個畫面。
- `ctx = { zone, data, params, exit(), stage(container, opts) }`；`ctx.exit()` 回 hub。

### 3.4 進度與開放
```js
App.markStep(zone, step)     // 第一次才記錄；會發 'step' 事件並跳出小小的完成提示
App.stepDone(zone, step)     // boolean
App.zoneProgress(zone)       // { done, total, complete }
App.zoneOpen(zone)           // 這一艙現在能不能進
App.hasMission(n)            // 第 n 場是否已開放（n 從 1 起）
App.openAll                  // 網址帶 ?open=all 時為 true（不寫入存檔）
```
- `?open=N`：把 `course.opened` 提高到 N（只增不減，會存）。`?plan=4|8`：套用場次預設。
- 追蹤：`App.track(kind, n = 1)`（今天的活動計數，例如 `'block.place'`、`'play'`）；`App.stuck(zone, kind, note)`。
- 專注分鐘由 core 自動算（有 pointerdown／keydown 的分鐘數）。**這些只給老師看，不是成績，孩子的畫面不顯示。**

### 3.5 設定與畫質
`App.quality` → `'low'|'med'|'high'`（`settings.quality === 'auto'` 時自動偵測）。
`App.q` → 目前等級的參數 `{ pixelRatio, antialias, shadows, particles, stars, drawDist }`。
`App.reduceMotion()` → boolean（設定或系統偏好其一為真）。
`<html>` 上會有 `data-quality`、`data-motion="reduce"`、`data-bigtext="1"` 供 CSS 使用。

### 3.6 舞台（renderer guard）
```js
const st = App.stage.create(container, { alpha: false, clear: '#141a3a', fov: 50, near: 0.1, far: 500 });
st.renderer  st.scene  st.camera  st.canvas
st.onFrame(fn)      // fn(dt 秒 ≤ 0.05, t 秒)；回傳取消函式
st.onResize(fn)     // fn(w, h)
st.track(x)         // 額外要釋放的東西（貼圖、controls…，有 dispose() 的都行）
st.start()  st.stop()  st.dispose()
App.stage.alive()   // 目前存活的舞台數（測試洩漏用）
```
- 頁面不可見時自動暫停。離開畫面時 core 會 dispose 該畫面建立的所有舞台：停迴圈、釋放場景樹的 geometry／material／texture、`renderer.dispose()`、`forceContextLoss()`、移除 canvas。
- `App.gfx.color(hex)`、`App.gfx.disposeTree(object3d)`、`App.gfx.canvasTexture(canvas)`（已設好 sRGB）。

### 3.7 資料輔助
```js
App.games.list()  .get(id)  .put(game)  .remove(id)  .current()  .setCurrent(id)
App.models.list() .get(id)  .put(model) .remove(id)
App.works.add({ kind, ref, title })  .list()
App.blobs.put(key, value) .get(key) .del(key)          // Promise；IndexedDB，不可用時退回記憶體
App.backup.toText() → Promise<string>   .fromText(text) → Promise   .download()   .gameToText(game)   .gameFromText(text)
App.need(name) → Promise                 // 延遲載入：'blockly' | 'orbit' | 'gltf'
App.util.uid(prefix)  .clamp  .debounce  .today()  .esc
```
`put` 會更新 `updatedAt` 並 `save()`。`gameFromText` 一定經過 `Engine.game.sanitize`。

---

## 4. 設計系統（`css/style.css`、`js/ui.js`、`js/icons.js`）

### 4.1 美術方向
溫暖的太空站：深藍夜空是背景，**奶油白的艙壁面板**是主要閱讀面，圓潤、厚實、像貼紙。不是冷冰冰的科幻黑底霓虹。

Token（CSS 變數，名稱固定）：

| 類別 | 變數 |
|---|---|
| 夜空 | `--space-900:#141a3a` `--space-800:#1d2551` `--space-700:#2a3470` `--space-600:#3b478f` |
| 艙壁 | `--hull-0:#ffffff` `--hull-50:#fff9ee` `--hull-100:#f6eedc` `--hull-200:#e9dcc0` |
| 墨色 | `--ink-900:#1b2040` `--ink-700:#363c66` `--ink-500:#5d648c` `--ink-300:#a3a8c4` |
| 強調 | `--coral:#ff7a59` `--sun:#ffc93c` `--mint:#3ecfa4` `--sky:#4db5ff` `--violet:#9b7bff` `--rose:#ff6fa3` |
| 回饋 | `--good:var(--mint)` `--think:var(--sun)` `--tip:var(--sky)`（沒有「錯誤紅」；危險動作用 `--coral`） |
| 形狀 | `--r-sm:10px` `--r-md:16px` `--r-lg:24px` `--bd:2px solid var(--ink-900)` `--press:0 4px 0 rgba(27,32,64,.28)` |
| 字級 | `--fs-xs:.8rem` `--fs-sm:.9rem` `--fs-md:1rem` `--fs-lg:1.25rem` `--fs-xl:1.6rem` `--fs-2xl:2.2rem`；`html` 基準 16px，大字模式 19px |

每艙有自己的強調色（`DATA.zones[i].color`），zone 外殼會把它設成 `--zone`。

### 4.2 `App.ui`
全部回傳 DOM 元素或 `{ el, … }`。不依賴框架。

```js
ui.el(tag, props, ...children)
  // props: { class, text, id, title, style:{}, dataset:{}, attrs:{}, on:{ click: fn } }；children 可為字串（當文字）、元素、陣列、null
ui.icon(name, size = 20)                                  // <svg>；找不到 name 用預設圖示並 console.warn
ui.button({ label, icon, kind: 'primary'|'soft'|'ghost'|'danger', size: 'sm'|'md'|'lg', onClick, title, disabled, block })
ui.iconButton({ icon, label, onClick, kind, size, active })   // label 是 aria-label 也是 tooltip
ui.modal({ title, icon, body, actions: [{ label, kind, onClick(close) }], onClose, wide, dismissable = true }) → { el, close() }
ui.confirm({ title, text, yes = '好', no = '先不要', danger }) → Promise<boolean>
ui.prompt({ title, label, value, placeholder, maxLength = 20, multiline }) → Promise<string|null>
ui.toast(text, { kind: 'info'|'good'|'think', icon, ms = 2600 })
ui.panel({ title, icon, body, actions, collapsible, open }) → el
ui.tabs({ tabs: [{ id, label, icon }], value, onChange }) → { el, set(id), get() }
ui.segmented({ options: [{ id, label, icon }], value, onChange, label }) → { el, set, get }
ui.slider({ label, min, max, step, value, unit, onInput, onChange }) → { el, set, get }
ui.toggle({ label, value, onChange, hint }) → { el, set, get }
ui.select({ label, options: [{ id, label }], value, onChange }) → { el, set, get }
ui.field({ label, value, placeholder, maxLength, onInput, onChange, multiline }) → { el, set, get, focus }
ui.swatches({ colors: [hex], value, onChange, label }) → { el, set, get }
ui.progress({ value, max, label }) → { el, set(value, max) }
ui.badge(text, kind)                                        // kind: 'good'|'think'|'tip'|'lock'|'new'|undefined
ui.card({ title, text, icon, thumb, color, onClick, locked, badge, meta }) → el
ui.empty({ icon, title, text, action }) → el                // 嗶波說話的空畫面
ui.keys(list)                                               // 鍵盤提示，例如 ui.keys(['W','A','S','D'])
ui.analysis(items) → el                                     // [{ kind: 'good'|'think'|'tip', text }]
ui.zoneShell(root, { zone, onExit }) → { el, top, main, side, guide, addTool(el), setStatus(text) }
ui.sfx(name)                                                // 'tap'|'good'|'open'|'pop'；尊重 settings.sound
```

`ui.zoneShell` 是所有艙區的標準版面：上方列（返回太空站、艙名、工具區、我卡住了）、`main`（主要工作區，放 3D 或編輯器，會吃滿空間）、`side`（右側 320px 工具欄，可捲動）、`guide`（跟著做面板，自動讀 `DATA` 的步驟並監聽 `step` 事件打勾）。視窗寬度 < 1100px 時 side 摺成可開合。

---

## 5. data.js 合約（全域 `DATA`）

```js
DATA.zones = [ { n, id, name, icon, color, tagline, concept, makes, steps: [ { id, text, hint, optional } ], stuckTips: [string] } ]
DATA.zone(id)                       // 取單一艙
DATA.plans = { '8': [ { id, title, zones } … ], '4': [ … ] }
DATA.explore = [ { id, title, text, icon } ]      // 太空站探索點
DATA.badges = [ { id, name, icon, text, test(App) } ]
DATA.copy = { … }                   // 共用文案（歡迎詞、卡住時的話…）
DATA.suits = [hex…]                 // 太空衣顏色
```

---

## 6. Engine 合約（全域 `Engine`，`js/engine/`，已實作）

測試頁：`lab/engine.html?t=demo|collect|platform|dodge|maze`（`&blocks=1` 用積木操作、`&editor=1` 顯示積木編輯器、`&title=1` 顯示標題畫面）。

### 6.1 Game
```js
Game = {
  v: 1, id, title, template: 'demo'|'collect'|'platform'|'dodge'|'maze', createdAt, updatedAt,
  settings: { camera: 'follow'|'top'|'side', gravity: 22, lives: 3,
              controls: 'auto'|'blocks',     // auto：方向鍵/WASD/空白鍵內建操作；blocks：只聽主角程式（第 4 艙切換）
              rules: 'auto'|'blocks',        // auto：碰寶物加分、依 win 判定過關、碰熔岩/敵人扣命；blocks：全部由程式決定（第 5 艙切換）
              win: 'gems'|'goal'|'any',      // 自動規則的過關條件
              timeLimit: 0 },                // 秒；0 = 不限時（只在自動規則有效）
  hero:  { model: modelId | 'builtin:astronaut', speed: 4, jump: 8 },
  kinds: { [kindId]: { name, role: 'enemy'|'friend', model, speed: 2, program: BlocklyJSON|null } },
  level: { size: [20, 10, 20], blocks: '<RLE>', spawn: [x, y, z],
           things: [ { id, type: 'gem'|'goal'|'spring'|'checkpoint'|'creature'|'prop', pos: [x, y, z], rot: 0..3, kind?, model? } ] },
  program: BlocklyJSON | null,     // 主角程式（一個工作區）
  look: { sky, sfx: { [event]: soundName }, particles: { [event]: effectName }, music, title: { text, sub, color } },
  notes: [ { ts, text } ], feedback: [ { ts, from, like, wish } ], versions: [ { ts, note } ], tour: '',
  launchedAt: 0,    // 在星系展覽廳發射的時間
  author: ''        // 分享時寫入作者暱稱；匯入別人的遊戲時保留
}
```
- 座標：x 右、y 上、z 朝鏡頭（「前」＝ -z，畫面上方）。一格 = 1。物件的 `pos` 是它所在的「空氣格」（站在 y-1 的方塊上）。
- 方塊 id：`Engine.game.BLOCKS[id]`（1 草地…11 熔岩 hazard、10 冰 slippery…），0 是空氣。
- look 的事件名：`gem` `jump` `win` `lose` `hurt` `spring` `land`。音效名見 `Engine.sfx.SOUNDS`、特效名見 `Engine.EFFECTS`、天空見 `Engine.SKIES`、音樂見 `Engine.sfx.MUSIC`。
- 預設跳躍力 8、重力 22 → 一次跳 1.45 格高（只上得去一格）、約 2.5 格遠。

### 6.2 模組
```js
Engine.game.blank(template) → Game         .sanitize(any) → Game       .sanitizePack({game, models}) → {game, models}
            .thing(type, x, y, z, extra)   .clone(g)  .gems(g)  .goal(g)  .BLOCKS  .THINGS  .TEMPLATES  .SIZE
Engine.level.decode(game) → Grid           .encode(game, grid)         .create(W,H,D)   .buildMesh(grid, {shadows}) → THREE.Group
  Grid: .W .H .D .get(x,y,z) .set(x,y,z,id) .box(x0,y0,z0,x1,y1,z1,id) .solid(x,y,z) .top(x,z) .count() .inside(x,y,z)
Engine.voxel.builtin(name) .resolve(id, fallbackName) .mesh(model, { height, recolor }) .grid(model) .blank(kind)
            .thumb(model, size) → Promise<dataURL>    .gameThumb(game, size) → Promise<dataURL>   .names
            // 內建：astronaut slime robot bird crate tree crystal flower；模型的臉畫在 z=0（mesh 會自動轉成朝 +z）
Engine.mesher.build({ W,H,D, get, color, scale, offset }) → BufferGeometry   // 只產生外露面，頂點色
Engine.sfx.play(name)  .music(name|null)  .SOUNDS  .MUSIC  .names
Engine.compile(BlocklyJSON) → { scripts: [{ event, key|thing|sec, body }], orphans, count, unknown }
Engine.script.BLOCKS（積木目錄，唯一來源） .available(unlock, who) .CATS
Engine.blocks.mount(container, { target: 'hero'|'creature', unlock: 4..7, value, onChange(json, stats), readOnly })
              → { workspace, save(), compile(), stats() → { count, types }, flash(blockId), load(json), resize(), dispose() }
Engine.blocks.build([{ hat: 'sg_key_hold', fields: { KEY: 'right' }, body: [{ type: 'sg_move', fields: {…}, next?, inputs? }] }]) → BlocklyJSON
Engine.run(stage, game, { mode: 'play'|'scout', hud: 容器元素, title: bool, keyTarget, keysAlways, onEvent(evt, data) }) → Runtime
Engine.analyze(game) → { items: [{ kind: 'good'|'think'|'tip', id, text }], params: { jumpHeight, jumpDistance, gemsTotal, gemsReachable, reachGoal, pathLength, blocks, reachableCells, hazards, enemies } }
Engine.physicsParams(game) → { jumpHeight, jumpDistance, springHeight, springDistance }
```
Runtime：
```js
rt.start()        // 開始迴圈；opts.title 時先顯示標題畫面，否則直接開始
rt.play() .pause() .resume() .reset() .reload(game, autoplay) .dispose() .focus() .burst(effect, x, y, z)
rt.state  // { status: 'ready'|'playing'|'paused'|'won'|'lost', score, lives, time, gemsTotal, gemsLeft }
rt.stats  // { jumps, falls, hurts, gems, playTime, maxHeight, reachedGoal, scripts }
rt.hero() rt.grid()
rt.on(evt, fn) // 'start' 'win' 'lose' 'gem' 'goal'(first touch) 'hurt' 'var' 'say' 'script'(blockId) 'reset'
```
- `hud` 容器要 `position: relative`（用 class `game-view`），HUD 會疊在上面；舞台 canvas 也放在同一個容器。
- 鍵盤只在舞台 canvas（或 `keyTarget`）有焦點時作用；點畫面會自動取得焦點。`keysAlways: true` 時只要不是在輸入框都會作用。
- `rt.dispose()` 可以重複呼叫；舞台釋放時也會自動呼叫。
- 積木開放：4＝事件＋移動＋跳＋說；5＝碰到、每幾秒、變數、如果、過關、等待…；6＝重複、生物行為、偵測主角；7＝音效、特效、震動。
- 直譯器不用 eval；迴圈每圈讓出一次，永遠不會卡死畫面。

## 7. 老師端

- 入口：任務中心 → 設定 → 「老師入口」，輸入 PIN。預設 PIN `2468`（README 寫明，可在後台更改；這只是防誤觸，不是資安機制）。
- 開放進度：調整 `course.opened`、套用 4／8 堂預設、改場次標題與日期。
- 全班使用時：老師給學生帶參數的網址（`?plan=4&open=2`），不必每台輸入 PIN。
- 上課紀錄：每天的專注分鐘、卡住次數、各類活動數；可匯出 CSV。
- 「我卡住了」：每艙上方列都有。按下後先給該艙 `stuckTips` 的一則提示，並記一筆；不責備、不彈出大紅框。

---

## 8. 品質標準

1. 任何畫面 **零 console error、零 pageerror、零 404**。
2. 反覆進出同一個 3D 畫面 10 次後 `App.stage.alive()` 回到 0 或 1，`document.querySelectorAll('canvas').length` 不成長。
3. 全新存檔（清空 localStorage）能從報到一路走到該艙完成所有非 optional 步驟，而且是用真實 UI 操作。
4. 重新整理後作品還在；存檔文字匯出再匯入，內容相同。
5. 1280×720 不出現水平捲軸，主要按鈕不被遮住；1024×768 可用。
6. 鍵盤可走完主要流程；所有圖示按鈕有 `aria-label`。
7. 文案檢查：沒有「錯」「失敗」式的評語（遊戲內孩子設計的勝敗除外）、沒有真實個資、沒有殘留的英文除錯字串。
8. 每個檔案開頭註明擁有者與用途；沒有被註解掉的大段舊程式。

## 9. 測試

- 本機伺服器：在 `game-station/` 下 `python3 -m http.server <port>`。埠號：core `4173`；design `4201`；shell `4202`；engine `4203`；world `4204`；各區域 `4211`–`4219`（依 n）；整合 `4230`。
- 關伺服器用 `fuser -k <port>/tcp`，**不要用 `pkill -f`**。
- Playwright 已預裝（`require('playwright')`，`chromium.launch()` 不帶參數即可；需要 WebGL 時加 `args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']`）。軟體 GL 很慢：視窗開小（如 960×600）、用輪詢等待、不要在迴圈裡大量截圖。
- 網址加 `?open=all` 解鎖全部；`localStorage.clear()` 後重新整理即為全新存檔。
- 誠實回報：軟體 GL 量不到 fps；真實顯示卡流暢度、專注分鐘（需真人輸入）等沒測到的項目要列出來。
- 回報用繁體中文，並關掉自己開的伺服器。
