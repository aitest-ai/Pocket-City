/* 共用小工具：建元素、呼叫 API、白話錯誤面板、美術圖（缺圖時用替代圖） */
(function(){
const GQ=window.GQ=window.GQ||{};
GQ.$=(s,r=document)=>r.querySelector(s);GQ.$$=(s,r=document)=>[...r.querySelectorAll(s)];
GQ.esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
GQ.h=function(tag,attrs,...kids){const el=document.createElement(tag);for(const [k,v] of Object.entries(attrs||{})){if(v===null||v===undefined||v===false)continue;if(k.startsWith('on'))el.addEventListener(k.slice(2),v);else if(k==='html')el.innerHTML=v;else el.setAttribute(k,v===true?'':v)}kids.flat(9).forEach(c=>{if(c===null||c===undefined||c===false||c==='')return;el.append(c.nodeType?c:document.createTextNode(String(c)))});return el};
/* API：錯誤一律帶「出了什麼事」和「怎麼辦」 */
GQ.api=async function(path,{method='GET',body,token}={}){let r;
  try{r=await fetch(path,{method,cache:'no-store',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined})}
  catch(e){const x=new Error('連不上伺服器');x.fix='檢查這台電腦有沒有連上網路，再按一次。如果全班都連不上，可能是學校網路的問題。';x.code=0;throw x}
  const j=await r.json().catch(()=>null);
  if(!r.ok||!j){const x=new Error((j&&j.error)||`伺服器回應不正常（代碼 ${r.status}）`);x.fix=(j&&j.fix)||(r.status===404?'網址可能打錯了，或網站還沒部署好。':'等幾秒再試一次。');x.code=r.status;throw x}
  return j};
/* 白話錯誤面板：說明「發生在哪」「原因」「怎麼辦」，技術細節收起來給管理員看 */
GQ.fail=function(where,e,{retry,close=true}={}){const old=GQ.$('#gq-fail');if(old)old.remove();
  const det=e&&e.stack?String(e.stack).slice(0,600):String(e&&e.message||e);
  const box=GQ.h('div',{id:'gq-fail',role:'alertdialog'},GQ.h('div',{class:'fbox'},
    GQ.h('div',{class:'ft'},'出了一點問題'),
    GQ.h('div',{class:'fr'},GQ.h('b',{},'發生在：'),where),
    GQ.h('div',{class:'fr'},GQ.h('b',{},'原因：'),(e&&e.message)||String(e)),
    GQ.h('div',{class:'fr'},GQ.h('b',{},'可以這樣做：'),(e&&e.fix)||'重新整理頁面（按 F5）再試一次。還是不行就請老師截圖給管理員。'),
    GQ.h('details',{},GQ.h('summary',{},'給管理員看的技術資料'),GQ.h('pre',{},det+'\n頁面：'+location.pathname+location.search+'\n時間：'+new Date().toLocaleString('zh-TW')+'\n瀏覽器：'+navigator.userAgent)),
    GQ.h('div',{class:'fb'},retry?GQ.h('button',{class:'gbtn pri',onclick:()=>{box.remove();retry()}},'再試一次'):null,close?GQ.h('button',{class:'gbtn',onclick:()=>box.remove()},'關閉'):null)));
  (GQ.$('#stage')||document.body).append(box);return box};
window.addEventListener('error',ev=>{if(ev.message&&/ResizeObserver/.test(ev.message))return;GQ.fail('網頁程式',Object.assign(new Error(ev.message||'程式錯誤'),{stack:(ev.error&&ev.error.stack)||(ev.filename+':'+ev.lineno),fix:'重新整理頁面（F5）。如果一直出現，請截圖給管理員。'}))});
window.addEventListener('unhandledrejection',ev=>{const e=ev.reason||{};GQ.fail('網頁程式',Object.assign(new Error(e.message||String(e)),{stack:e.stack,fix:e.fix}))});
/* 美術圖：art/ 資料夾裡有這個檔名就用圖片，沒有就用 SVG 替代圖（缺圖清單見 docs/ART.md） */
GQ.art=function(name,fallback,cls){const w=GQ.h('div',{class:'art '+(cls||''),'data-art':name});
  const file=(GQ.ARTS||{})[name];if(!file){w.innerHTML=typeof fallback==='function'?fallback():(fallback||'');return w}
  const img=new Image();img.alt='';img.draggable=false;
  img.onload=()=>{w.innerHTML='';w.append(img);w.classList.add('loaded')};img.onerror=()=>{w.innerHTML=typeof fallback==='function'?fallback():(fallback||'')};w.innerHTML=typeof fallback==='function'?fallback():(fallback||'');img.src='art/'+file;return w};
/* 小Q 嚮導替代圖：腳底在圖的最底邊（y=200），放在地面線上就會踩在地上 */
GQ.guideSvg=(mood='idle')=>`<svg viewBox="0 0 140 200" class="guide-svg" aria-hidden="true"><ellipse cx="70" cy="196" rx="38" ry="4" fill="rgba(0,0,0,.18)"/>
<rect x="46" y="168" width="16" height="28" rx="6" fill="#2b6f8f"/><rect x="78" y="168" width="16" height="28" rx="6" fill="#2b6f8f"/><rect x="40" y="188" width="26" height="12" rx="6" fill="#16465c"/><rect x="74" y="188" width="26" height="12" rx="6" fill="#16465c"/>
<rect x="30" y="92" width="80" height="84" rx="30" fill="#3fb6c9"/><rect x="46" y="112" width="48" height="40" rx="12" fill="#e9fbff"/><circle cx="70" cy="132" r="11" fill="none" stroke="#2b6f8f" stroke-width="5"/><path d="M77 139l8 8" stroke="#2b6f8f" stroke-width="5" stroke-linecap="round"/>
<path d="M30 118c-14 6-18 22-14 34" stroke="#3fb6c9" stroke-width="12" stroke-linecap="round" fill="none"/><path d="M110 118c14 ${mood==='cheer'?'-20 22 -40 16 -52':'6 18 22 14 34'}" stroke="#3fb6c9" stroke-width="12" stroke-linecap="round" fill="none"/>
<circle cx="70" cy="58" r="46" fill="#ffffff" stroke="#3fb6c9" stroke-width="6"/><circle cx="54" cy="56" r="7" fill="#17323d"/><circle cx="86" cy="56" r="7" fill="#17323d"/><circle cx="56" cy="53" r="2.4" fill="#fff"/><circle cx="88" cy="53" r="2.4" fill="#fff"/>
${mood==='oops'?'<path d="M58 78q12-8 24 0" stroke="#17323d" stroke-width="4" fill="none" stroke-linecap="round"/>':'<path d="M56 74q14 12 28 0" stroke="#17323d" stroke-width="4" fill="none" stroke-linecap="round"/>'}<circle cx="44" cy="70" r="6" fill="#ffb3a7" opacity=".7"/><circle cx="96" cy="70" r="6" fill="#ffb3a7" opacity=".7"/>
<path d="M70 12v-8" stroke="#3fb6c9" stroke-width="4"/><circle cx="70" cy="4" r="5" fill="#ffc83d"/></svg>`;
GQ.guide=(mood='idle')=>GQ.art('guide_q_'+mood,()=>GQ.guideSvg(mood),'guide');
/* 星星（SVG，不用 emoji） */
GQ.starSvg=(on=true,size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="star ${on?'on':'off'}"><path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.2l-5.8 3.2 1.2-6.5L2.6 9.4l6.5-.8z"/></svg>`;
GQ.stars=(n,max=3,size=22)=>Array.from({length:max},(_,i)=>GQ.starSvg(i<n,size)).join('');
GQ.fmtMs=ms=>{if(ms==null)return'';const s=Math.round(ms/1000);return s<60?`${s} 秒`:`${Math.floor(s/60)} 分 ${String(s%60).padStart(2,'0')} 秒`};
/* 舞台縮放：固定 1366×768 畫面，等比放大縮小到視窗大小（像遊戲一樣） */
GQ.fitStage=function(){const st=GQ.$('#stage');if(!st)return;const fit=()=>{const s=Math.min(innerWidth/1366,innerHeight/768);st.style.transform=`translate(-50%,-50%) scale(${s})`};addEventListener('resize',fit);fit()};
})();
