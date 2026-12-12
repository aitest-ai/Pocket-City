/* 學生端：開始畫面 → 登入（選名字＋學號）→ 地圖（只顯示已開放的單元）→ 關卡 */
(function(){
const {h,$,$$,api,esc}=GQ;
const qs=new URLSearchParams(location.search);
const PREVIEW=qs.has('preview');
let tok=PREVIEW?localStorage.getItem('gq-ttok'):localStorage.getItem('gq-tok');
let HOME=null;const unitCache={};
const stage=$('#stage');
const screen=id=>{$$('.scr',stage).forEach(s=>s.remove());const s=h('div',{class:'scr',id});stage.append(s);return s};
const toast=(m,ms=2600)=>{const t=h('div',{class:'toast'},m);stage.append(t);setTimeout(()=>t.remove(),ms)};
const sky=()=>GQ.art('bg_sky',()=>`<svg viewBox="0 0 1366 768" preserveAspectRatio="none" style="width:100%;height:100%"><defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ddcff"/><stop offset="1" stop-color="#e9f8ff"/></linearGradient></defs><rect width="1366" height="768" fill="url(#sk)"/>
 <g fill="#fff" opacity=".9"><ellipse cx="220" cy="140" rx="90" ry="34"/><ellipse cx="280" cy="120" rx="70" ry="40"/><ellipse cx="1050" cy="100" rx="110" ry="36"/><ellipse cx="1120" cy="80" rx="70" ry="38"/><ellipse cx="700" cy="200" rx="80" ry="26"/></g>
 <path d="M0 560 Q200 470 420 540 T860 520 T1366 540 V768 H0z" fill="#a6dd8f"/></svg>`,'bgart');
const fullBtn=()=>document.fullscreenElement?null:h('button',{class:'gbtn',onclick:()=>goFull()},'全螢幕');
function goFull(){const d=document.documentElement;if(!document.fullscreenElement&&d.requestFullscreen)d.requestFullscreen().catch(()=>{})}

/* ---------- 開始畫面 ---------- */
function start(){const s=screen('start');s.append(sky(),h('div',{class:'ground'}),
  h('div',{class:'title'},h('h1',{},'小Q探險隊'),h('div',{class:'sub'},'雲端工具大冒險・四年級')),
  h('button',{class:'gbtn pri go',onclick:()=>{goFull();tok?home():login()}},'開始冒險'),
  h('div',{class:'note'},'按下「開始冒險」會進入全螢幕。想離開全螢幕可以按鍵盤的 Esc。'),
  h('div',{class:'on-ground',style:'left:220px'},GQ.guide('cheer')),
  h('div',{class:'corner'},h('a',{href:'teacher.html'},'老師後台')));
  $('.on-ground .guide',s).style.cssText='width:170px;height:243px'}

/* ---------- 登入 ---------- */
async function login(){const s=screen('login');s.append(sky(),h('div',{class:'ground'}));
  const cls=h('select',{'aria-label':'班級'},h('option',{value:''},'讀取中…')),stu=h('select',{'aria-label':'名字'},h('option',{value:''},'先選班級')),
    sid=h('input',{inputmode:'numeric',autocomplete:'off',placeholder:'打你的學號','aria-label':'學號'}),errBox=h('div',{class:'err'}),btn=h('button',{class:'gbtn pri'},'登入');
  const showErr=(e)=>{errBox.innerHTML='';errBox.append(e.message,e.fix?h('small',{},e.fix):'')};
  s.append(h('div',{class:'card'},h('h2',{},'探險隊報到'),h('div',{class:'school'},'讀取中…'),h('label',{},'1. 選你的班級'),cls,h('label',{},'2. 選你的名字'),stu,h('label',{},'3. 輸入學號'),sid,errBox,btn),
    h('div',{class:'on-ground',style:'right:120px'},GQ.guide('idle')));
  $('.on-ground .guide',s).style.cssText='width:150px;height:214px';
  let data;try{data=await api('/api/s?a=roster')}catch(e){showErr(e);btn.disabled=true;return}
  $('.school',s).textContent=`${data.school}・${data.year} 學年度`;
  if(!data.classes.length){showErr({message:'老師還沒有建立班級名單',fix:'請老師到老師後台的「班級名單」匯入學校的班級名單 PDF。'});btn.disabled=true;cls.innerHTML='<option>（沒有班級）</option>';return}
  cls.innerHTML='<option value="">請選班級</option>'+data.classes.map(c=>`<option>${esc(c.cls)}</option>`).join('');
  const fill=()=>{const c=data.classes.find(x=>x.cls===cls.value);stu.innerHTML=`<option value="">${c?'請選名字':'先選班級'}</option>`+(c?c.students.map(x=>`<option value="${x.seat}">${x.seat} 號 ${esc(x.name)}</option>`).join(''):'')};
  cls.onchange=()=>{fill();errBox.innerHTML=''};stu.onchange=()=>{errBox.innerHTML='';sid.focus()};
  const last=localStorage.getItem('gq-lastcls');if(last&&data.classes.some(c=>c.cls===last)){cls.value=last;fill()}
  const go=async()=>{errBox.innerHTML='';if(!cls.value||!stu.value)return showErr({message:'還沒選好班級和名字',fix:'先在上面兩個選單選好。'});if(!sid.value.trim())return showErr({message:'還沒輸入學號',fix:'在框框裡打你的學號。'});
    btn.disabled=true;try{const r=await api('/api/s?a=login',{method:'POST',body:{cls:cls.value,seat:stu.value,sid:sid.value}});tok=r.token;localStorage.setItem('gq-tok',tok);localStorage.setItem('gq-lastcls',cls.value);home()}catch(e){showErr(e);btn.disabled=false}};
  btn.onclick=go;sid.onkeydown=e=>{if(e.key==='Enter')go()}}
function logout(){localStorage.removeItem('gq-tok');tok=null;HOME=null;login()}

/* ---------- 送出沒存到的成績 ---------- */
const PKEY='gq-pending';
const pending=()=>{try{return JSON.parse(localStorage.getItem(PKEY)||'[]')}catch(e){return[]}};
async function flush(){if(PREVIEW)return;const list=pending();if(!list.length)return;const left=[];
  for(const p of list){try{await api('/api/s?a=done',{method:'POST',body:p.body,token:p.tok})}catch(e){if(e.code>=400&&e.code<500&&e.code!==429)continue;left.push(p)}}
  localStorage.setItem(PKEY,JSON.stringify(left))}

/* ---------- 地圖 ---------- */
const NODE_POS=[[150,560],[320,470],[490,560],[660,470],[830,560],[980,470],[860,320],[690,250],[520,320],[350,250],[180,320]];
const APP_ICON={'小Q搜尋':'<circle cx="44" cy="40" r="16" stroke="#127386" stroke-width="7" fill="#e9fbff"/><path d="M56 52l12 12" stroke="#ff9f43" stroke-width="8" stroke-linecap="round"/>',
 '小Q信箱':'<rect x="24" y="28" width="52" height="36" rx="5" fill="#fff" stroke="#127386" stroke-width="5"/><path d="M26 31l24 18 24-18" stroke="#127386" stroke-width="5" fill="none"/>',
 '小Q雲端':'<path d="M30 62h40a14 14 0 000-28 20 20 0 00-38-4 14 14 0 00-2 32z" fill="#fff" stroke="#127386" stroke-width="5"/>',
 '小Q文件':'<path d="M32 20h26l12 12v40H32z" fill="#fff" stroke="#127386" stroke-width="5"/><path d="M40 44h22M40 54h22M40 64h14" stroke="#127386" stroke-width="4"/>',
 '小Q簡報':'<rect x="22" y="24" width="56" height="38" rx="4" fill="#fff" stroke="#127386" stroke-width="5"/><path d="M50 62v12M40 76h20" stroke="#127386" stroke-width="5"/>',
 '小Q地圖':'<path d="M50 76s-20-22-20-36a20 20 0 0140 0c0 14-20 36-20 36z" fill="#fff" stroke="#127386" stroke-width="5"/><circle cx="50" cy="40" r="7" fill="#ff9f43"/>',
 '全部工具':'<path d="M50 18l9 20 22 2-17 14 5 22-19-11-19 11 5-22-17-14 22-2z" fill="#ffc83d" stroke="#b98a00" stroke-width="4"/>'};
const islandSvg=u=>`<svg viewBox="0 0 150 110"><ellipse cx="75" cy="92" rx="66" ry="16" fill="#5aa54e"/><ellipse cx="75" cy="84" rx="66" ry="18" fill="#8fd17a"/><g transform="translate(25,2)">${APP_ICON[u.app]||APP_ICON['全部工具']}</g></svg>`;
async function home(){const s=screen('map');s.append(sky(),h('div',{class:'ground'}));
  if(PREVIEW){if(!tok){GQ.fail('老師預覽',{message:'找不到老師的登入資料',fix:'請先到老師後台登入，再按單元頁的「預覽」。'});return}
    try{const me=await api('/api/t?a=me',{token:tok});GQ.me={name:me.name,seat:5};HOME={me:{name:me.name+'（預覽）'},units:me.units.filter(u=>u.ready),prog:{},cls:{stars:0,goal:1}}}catch(e){GQ.fail('老師預覽',e);return}}
  else{await flush();try{HOME=await api('/api/s?a=home',{token:tok})}catch(e){if(e.code===401){logout();return}GQ.fail('讀取地圖',e,{retry:home});return}GQ.me=HOME.me}
  const H=HOME;const pct=Math.min(100,Math.round(H.cls.stars/Math.max(1,H.cls.goal)*100));
  const myStars=Object.values(H.prog).reduce((a,v)=>a+(v.done?v.stars||1:0),0);
  s.append(h('div',{class:'hud'},h('span',{class:'who'},PREVIEW?H.me.name:`${H.me.cls} ${H.me.seat} 號 ${H.me.name}`),h('span',{class:'chip',html:GQ.starSvg(true,22)+' 我的星星 '+myStars}),
    h('span',{class:'sp'}),h('div',{class:'clsbar'},h('span',{},'全班星星'),h('div',{class:'bar'},h('i',{style:`width:${pct}%`})),h('span',{},`${H.cls.stars}`)),fullBtn(),
    PREVIEW?h('button',{class:'gbtn',onclick:()=>{location.href='teacher.html'}},'回老師後台'):h('button',{class:'gbtn',onclick:()=>logout()},'登出')));
  if(PREVIEW)s.append(h('div',{class:'preview-flag'},'老師預覽模式：所有做好的單元都看得到，成績不會記錄'));
  const units=H.units.slice().sort((a,b)=>a.n-b.n);
  if(!units.length){s.append(h('div',{class:'empty'},'老師還沒有開放任務。',h('br'),h('small',{style:'font-weight:400;color:#5b7480'},'等老師開放後，按下面的「重新整理」。'),h('br'),h('button',{class:'gbtn teal',style:'margin-top:14px',onclick:home},'重新整理')))}
  const svgPath=units.length>1?`<svg viewBox="0 0 1366 768" style="position:absolute;inset:0;width:100%;height:100%"><path d="M${units.map(u=>NODE_POS[u.n-1].join(' ')).join(' L')}" stroke="#fff" stroke-width="12" stroke-dasharray="4 22" stroke-linecap="round" fill="none" opacity=".9"/></svg>`:'';
  s.append(h('div',{class:'path',html:svgPath}));
  units.forEach(u=>{const [x,y]=NODE_POS[u.n-1];const done=u.levels.filter(l=>(H.prog[u.id+'.'+l.id]||{}).done).length;
    const n=h('button',{class:'node',style:`left:${x}px;top:${y}px`,onclick:()=>unitPanel(u)},h('div',{class:'num'},String(u.n)),GQ.art('island_'+u.id,()=>islandSvg(u),'isl'),h('div',{class:'lab'},u.title,h('div',{style:'font-size:14px;color:#5b7480;font-weight:400'},`${done} / ${u.levels.length} 關`)));s.append(n)});
  const g=h('div',{class:'on-ground',style:'right:60px'},GQ.guide('idle'));s.append(g);$('.guide',g).style.cssText='width:140px;height:200px';
  const last=units[units.length-1];
  s.append(h('div',{class:'bubble down',style:'position:absolute;right:20px;bottom:340px;width:280px;pointer-events:none'},units.length?`嗨，${esc(PREVIEW?'老師':H.me.name)}！點一個島開始任務。全班每過一關，上面的「全班星星」就會變多喔！`:'今天的任務還沒開放，先等一下下。'));
  clearInterval(home.t);if(!PREVIEW)home.t=setInterval(async()=>{if(!document.contains(s))return clearInterval(home.t);try{const r=await api('/api/s?a=home',{token:tok});
    const ids=r.units.map(u=>u.id).join(),old=H.units.map(u=>u.id).join();if(ids!==old){HOME=r;home();return}const p=Math.min(100,Math.round(r.cls.stars/Math.max(1,r.cls.goal)*100));const bar=$('.clsbar i',s);if(bar){bar.style.width=p+'%';$('.clsbar span:last-child',s).textContent=r.cls.stars}}catch(e){}},20000)}

function unitPanel(u){const H=HOME;const p=h('div',{class:'panel',onclick:e=>{if(e.target===p)p.remove()}});
  const lv=u.levels.map((l,i)=>{const r=H.prog[u.id+'.'+l.id]||{};const prev=i===0||PREVIEW||(H.prog[u.id+'.'+u.levels[i-1].id]||{}).done;
    return h('button',{class:'lv'+(l.kind==='deep'?' deep':'')+(prev?'':' locked')+(r.done?' done':''),onclick:()=>{if(!prev){toast('先完成上一關才能挑戰這一關');return}p.remove();play(u,i)}},
      h('span',{class:'ln'},String(i+1)),h('span',{class:'lt'},l.title,h('small',{},l.kind==='deep'?'深度任務':'操作任務')),h('span',{html:GQ.stars(r.done?r.stars||1:0,3,22)}))});
  p.append(h('div',{class:'pbox'},h('h2',{},`第 ${u.n} 單元・${u.title}`),h('div',{class:'ps'},`用「${u.app}」完成任務。一關一關往下，深度任務在最後。`),h('div',{class:'lvls'},lv),
    h('div',{style:'text-align:right;margin-top:18px'},h('button',{class:'gbtn',onclick:()=>p.remove()},'關閉'))));stage.append(p)}

async function loadUnit(id){if(GQ.units[id])return GQ.units[id];
  let r;try{r=await fetch('/api/s?a=unit&id='+id,{cache:'no-store',headers:{Authorization:'Bearer '+tok}})}catch(e){throw Object.assign(new Error('連不上伺服器'),{fix:'檢查網路，再按一次。'})}
  if(!r.ok){const j=await r.json().catch(()=>({}));throw Object.assign(new Error(j.error||'單元讀不到（代碼 '+r.status+'）'),{fix:j.fix||'回地圖重新整理再試。',code:r.status})}
  const sc=document.createElement('script');sc.textContent=await r.text()+'\n//# sourceURL=unit-'+id+'.js';document.head.append(sc);
  if(!GQ.units[id])throw Object.assign(new Error('單元檔案格式不對'),{fix:'請管理員檢查 units/'+id+'.js。'});return GQ.units[id]}

async function play(u,i){let def;try{def=await loadUnit(u.id)}catch(e){GQ.fail('打開第 '+u.n+' 單元',e,{retry:()=>play(u,i)});return}
  const meta=u.levels[i];const lv=def.levels.find(l=>l.id===meta.id);if(!lv){GQ.fail('打開關卡',{message:`找不到關卡「${meta.title}」`,fix:'請管理員確認 units/'+u.id+'.js 和目錄的關卡代號一樣。'});return}
  const k=u.id+'.'+meta.id;const s=screen('play');
  if(!PREVIEW)api('/api/s?a=start',{method:'POST',body:{lv:k},token:tok}).catch(e=>{if(e.code===403){GQ.fail('開始關卡',e);}});
  GQ.playLevel(s,{unit:u,lv:Object.assign({},lv,{title:meta.title,kind:meta.kind}),index:i,total:u.levels.length,preview:PREVIEW,
    onExit:()=>home(),onNext:()=>play(u,i+1),
    onDone:async res=>{if(PREVIEW)return null;const body={lv:k,...res};
      HOME.prog[k]=Object.assign(HOME.prog[k]||{},{done:true,stars:Math.max(res.stars,(HOME.prog[k]||{}).stars||0)});
      try{await api('/api/s?a=done',{method:'POST',body,token:tok});const r=await api('/api/s?a=home',{token:tok});HOME=r;return r}
      catch(e){if(!(e.code>=400&&e.code<500&&e.code!==429)){const l=pending();l.push({tok,body});localStorage.setItem(PKEY,JSON.stringify(l.slice(-30)))}throw e}}})}

GQ.fitStage();
if(PREVIEW)home();else start();
})();
