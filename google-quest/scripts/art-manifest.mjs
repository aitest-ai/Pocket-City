// 掃描 public/art/ 裡的圖片（.webp / .png / .jpg），產生 art/manifest.js（部署時自動執行）。
// 清單裡有的圖才會載入；沒有的就用程式畫的替代圖，不會出現「找不到檔案」的錯誤。
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'art');
fs.mkdirSync(dir, {recursive: true});
const map = {};
for (const f of fs.readdirSync(dir).sort()) {
  const m = f.match(/^(.+)\.(webp|png|jpe?g)$/i); if (!m) continue;
  if (!map[m[1]] || /webp$/i.test(f)) map[m[1]] = f; // 同名有 webp 就用 webp
}
fs.writeFileSync(path.join(dir, 'manifest.js'), '/* 自動產生，不用手改 */\nwindow.GQ=window.GQ||{};GQ.ARTS=' + JSON.stringify(map) + ';\n');
console.log('art manifest:', Object.keys(map).length, 'files');
