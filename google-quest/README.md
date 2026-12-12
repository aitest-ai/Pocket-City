# 小Q探險隊（google-quest）

國小四年級上學期 Google 課程學習平臺。學生在仿真的「小Q搜尋」等模擬器裡照任務操作，系統自動判斷有沒有做對；每個單元有一個真實情境的深度任務。模擬器全部是虛構網站和虛構帳號，學生不會輸入任何真的帳號密碼。

- 學生端：`/`（開始冒險 → 選班級、名字、輸入學號 → 地圖 → 關卡）
- 老師後台：`/teacher.html`（每個單元一個選單、開放／隱藏單元、班級名單、老師帳號、學年度）
- 全班投影畫面：從老師後台打開（只顯示座號和星星）
- 規劃：`docs/PLAN.md`；美術清單：`docs/ART.md`

## 本機測試

```bash
node scripts/dev.mjs 8640   # 打開 http://127.0.0.1:8640 ；資料存在 /tmp/google-quest-store；管理員 admin／admin1234
```

## 部署到 Vercel

1. 在 Vercel 新增專案，連到這個 GitHub repo；**Root Directory 設成 `google-quest`**。
2. 在專案的 Storage 建立一個 **Blob（Private）** 並連到這個專案（會自動產生 `BLOB_READ_WRITE_TOKEN`）。
3. 在 Settings → Environment Variables 加：
   - `SESSION_SECRET`：一串 30 個字以上的亂碼（登入憑證用，不要給別人看）
   - `ADMIN_PASSWORD`：管理員第一次登入的密碼（登入後台後請改掉）
4. 重新部署（Redeploy）。

## 檔案結構

- `api/s.js` 學生 API、`api/t.js` 老師 API、`api/_lib/` 帳號、儲存、11 單元目錄（`catalog.js`）
- `units/u1.js`、`units/u2.js`：關卡內容（放在伺服器，未開放就拿不到）
- `public/js/engine.js` 任務引擎、`sim-search.js` 模擬瀏覽器＋小Q搜尋、`data-search.js` 假搜尋資料
- `public/js/student.js` 學生端、`teacher.js` 後台、`board.html` 投影畫面
- `public/vendor/` 讀名單 PDF 用的 pdf.js（放在本機，不靠外部網站）
