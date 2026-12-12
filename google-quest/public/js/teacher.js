/* 老師後台：每個單元一個選單（開放／隱藏、每位學生每關的完成狀況、時間、錯誤次數）、班級名單、老師帳號、學年度 */
(function(){
const {h,$,esc}=GQ;
const toast=(m,ms=2600)=>{const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',ms)};
let tok=localStorage.getItem('gq-ttok'),ME=null,view=localStorage.getItem('gq-tview')||'home',curCls=localStorage.getItem('gq-tcls')||'',year=localStorage.getItem('gq-tyear')||'';
let auto=null;
const api=(a,{method='GET',body,query=''}={})=>GQ.api(`/api/t?a=${a}&y=${encodeURIComponent(year)}${query}`,{method,body,token:tok}).catch(e=>{if(e.code===401&&a!=='login'){logout();}throw e});
const failBox=(where,e)=>h('div',{class:'fail'},h('b',{},`${where}：${e.message}`),h('div',{class:'fx'},'可以這樣做：'+(e.fix||'重新整理頁面（F5）再試一次。')));
function logout(){localStorage.removeItem('gq-ttok');tok=null;ME=null;login()}
$('#lo').onclick=logout;
function login(){$('#lo').hidden=true;$('#who').textContent='';$('#yr').innerHTML='';
  const u=h('input',{placeholder:'帳號',autocomplete:'username'}),p=h('input',{type:'password',placeholder:'密碼',autocomplete:'current-password'}),err=h('div',{class:'err'});
  const go=async()=>{err.textContent='';try{const r=await GQ.api('/api/t?a=login',{method:'POST',body:{u:u.value,p:p.value}});tok=r.token;localStorage.setItem('gq-ttok',tok);start()}catch(e){err.textContent=e.message+(e.fix?'\n'+e.fix:'')}};
  p.onkeydown=e=>{if(e.key==='Enter')go()};
  $('#root').innerHTML='';$('#root').append(h('div',{class:'card lg'},h('h2',{},'老師登入'),u,p,err,h('button',{class:'btn',onclick:go},'登入'),h('p',{class:'note'},'老師帳號由系統管理員建立。管理員帳號是 admin。')))}
async function start(){try{ME=await api('me')}catch(e){if(tok){$('#root').innerHTML='';$('#root').append(h('div',{class:'main'},failBox('讀取老師資料',e)))}return}
  year=ME.year;$('#who').textContent=`${ME.name}・${ME.school}`;$('#lo').hidden=false;
  const ys=h('select',{onchange:()=>{year=ys.value;localStorage.setItem('gq-tyear',year);start()}},ME.years.map(y=>h('option',{value:y},`${y} 學年度${y===ME.curYear?'（目前）':''}`)));ys.value=year;$('#yr').innerHTML='';$('#yr').append(ys);
  if(!ME.classes.includes(curCls))curCls=ME.classes[0]||'';draw()}
let OPEN={};
async function loadOpen(){OPEN={};if(!curCls)return;try{OPEN=(await api('open',{query:'&cls='+encodeURIComponent(curCls)})).open}catch(e){}}
async function draw(){clearInterval(auto);if(!ME.units.some(u=>u.id===view)&&!['home','board','roster','pw'].concat(ME.role==='admin'?['acc','year']:[]).includes(view))view='home';await loadOpen();
  const item=(k,label,extra)=>h('button',{class:view===k?'on':'',onclick:()=>{view=k;localStorage.setItem('gq-tview',k);draw()}},extra||null,label);
  const menu=h('div',{class:'menu'},item('home','總覽與開放單元'),
    h('div',{class:'grp'},'各單元進度'),ME.units.map(u=>item(u.id,`${u.n}. ${u.title}`,h('span',{class:'dot'+(OPEN[u.id]?' open':u.ready?'':' wip'),title:OPEN[u.id]?'已開放':u.ready?'未開放':'製作中'}))),
    h('div',{class:'grp'},'班級'),item('board','全班投影畫面'),item('roster','班級名單'),
    h('div',{class:'grp'},'帳號'),ME.role==='admin'?[item('acc','老師帳號'),item('year','學年度')]:null,item('pw','我的密碼'));
  const main=h('div',{class:'main'});$('#root').innerHTML='';$('#root').append(h('div',{class:'tw'},menu,main));
  if(ME.adminDefault)main.append(h('div',{class:'fail',style:'border-left-color:#e9a400'},h('b',{},'管理員還在用初始密碼'),h('div',{class:'fx'},'請到左邊「我的密碼」改掉。')));
  const u=ME.units.find(x=>x.id===view);(u?unitView(main,u):(VIEWS[view]||VIEWS.home)(main))}
function clsPicker(){if(!ME.classes.length)return h('div',{class:'card'},`${year} 學年度你還沒有班級。請到「班級名單」匯入學校的班級名單 PDF。`);
  const s=h('select',{onchange:()=>{curCls=s.value;localStorage.setItem('gq-tcls',curCls);draw()}},ME.classes.map(c=>h('option',{value:c},c)));s.value=curCls;return h('label',{style:'font-weight:700'},'班級 ',s)}
async function setOpen(unit,on){try{OPEN=(await api('open',{method:'POST',body:{cls:curCls,unit,on}})).open;toast(on?'已開放，學生大約 20 秒內會看到':'已隱藏，學生端看不到這個單元了');draw()}catch(e){toast(e.message+'　'+(e.fix||''),5000)}}
const previewUrl=()=>'index.html?preview=1';
const VIEWS={};
VIEWS.home=main=>{main.append(h('h2',{},'總覽與開放單元'),h('div',{class:'row'},clsPicker()));if(!curCls)return;
  main.append(h('p',{class:'sumtxt'},'打開開關，學生就看得到那個單元；關掉後學生端完全看不到（連單元名稱都不會出現）。「製作中」的單元還不能開放。'));
  main.append(h('div',{class:'ulist'},ME.units.map(u=>h('div',{class:'uitem'},h('span',{class:'n'},String(u.n)),h('span',{class:'t'},u.title,h('small',{},`${u.app}・${u.ready?u.levels.length+' 關':'製作中'}`)),
    u.ready?h('span',{class:'switch'+(OPEN[u.id]?' on':''),onclick:()=>setOpen(u.id,!OPEN[u.id])},OPEN[u.id]?'已開放':'未開放'):h('span',{class:'tag wip'},'製作中')))));
  main.append(h('div',{class:'card',style:'margin-top:14px'},h('h3',{},'上課流程建議'),h('ol',{style:'margin:0;padding-left:20px'},
    h('li',{},'上課前：在這裡打開今天的單元，按左邊單元名稱 → 「預覽」自己先走一遍。'),
    h('li',{},'上課時：學生打開學生網址，按「開始冒險」，選名字、打學號登入。'),
    h('li',{},'投影：左邊「全班投影畫面」打開後放到投影機，全班過關情形會即時亮起來。'),
    h('li',{},'下課前：到單元頁看誰還沒完成、哪一關錯誤最多。'))))};

function cellOf(L){if(!L)return {cls:'none',node:'—'};
  if(!L.done)return {cls:'live',node:h('span',{},h('span',{class:'tag wip'},'進行中'),h('small',{},`試了 ${L.tries||1} 次`))};
  return {cls:'',node:h('span',{},h('span',{class:'st',html:GQ.stars(L.stars||1,3,13)}),h('small',{},GQ.fmtMs(L.firstMs!=null?L.firstMs:L.ms)),h('small',{class:L.firstErr?'er':''},`錯誤 ${L.firstErr!=null?L.firstErr:L.err} 次`))}}
function unitView(main,u){main.append(h('h2',{},`第 ${u.n} 單元・${u.title}`),h('div',{class:'row'},clsPicker()));if(!curCls)return;
  if(!u.ready){main.append(h('div',{class:'card'},h('span',{class:'tag wip'},'製作中'),'　這個單元還在製作中，做好後才能開放給學生。'));return}
  const box=h('div',{},'讀取中…'),cb=h('input',{type:'checkbox'});
  main.append(h('div',{class:'row'},h('span',{class:'switch'+(OPEN[u.id]?' on':''),onclick:()=>setOpen(u.id,!OPEN[u.id])},OPEN[u.id]?'學生看得到這個單元（按一下隱藏）':'學生看不到這個單元（按一下開放）'),
    h('button',{class:'btn ghost small',onclick:()=>window.open(previewUrl(),'_blank')},'預覽（老師自己玩一遍）'),h('button',{class:'btn ghost small',onclick:()=>openBoard()},'打開投影畫面'),
    h('button',{class:'btn ghost small',onclick:()=>load()},'重新整理'),h('label',{},cb,' 每 15 秒自動更新'),h('button',{class:'btn ghost small',onclick:()=>csv()},'下載 Excel 用的 CSV')),box);
  cb.onchange=()=>{clearInterval(auto);if(cb.checked)auto=setInterval(()=>{document.contains(box)?load():clearInterval(auto)},15000)};
  let data=null;
  async function load(){try{data=await api('progress',{query:'&cls='+encodeURIComponent(curCls)});render()}catch(e){box.innerHTML='';box.append(failBox('讀取進度',e))}}
  const K=l=>u.id+'.'+l.id;
  function render(){box.innerHTML='';const st=data.students;
    const doneAll=st.filter(s=>u.levels.every(l=>(s.levels[K(l)]||{}).done)).length,started=st.filter(s=>u.levels.some(l=>s.levels[K(l)])).length;
    box.append(h('div',{class:'sumtxt'},`全班 ${st.length} 人：${started} 人開始了這個單元，${doneAll} 人全部過關。格子裡是「第一次過關」的星星、花的時間和錯誤次數；點格子看詳細紀錄。`));
    const tb=h('table',{},h('tr',{},h('th',{},'座號'),h('th',{},'姓名'),u.levels.map((l,i)=>h('th',{title:l.title},`${i+1}. ${l.title}`,l.kind==='deep'?h('div',{class:'note'},'深度任務'):null)),h('th',{},'星星')));
    st.forEach(s=>{const stars=u.levels.reduce((a,l)=>a+((s.levels[K(l)]||{}).done?(s.levels[K(l)].stars||1):0),0);
      tb.append(h('tr',{},h('td',{},s.seat),h('td',{class:'nm'},s.name),u.levels.map(l=>{const L=s.levels[K(l)];const c=cellOf(L);return h('td',{class:'cell '+c.cls,onclick:()=>detail(s,l,L)},c.node)}),h('td',{},String(stars))))});
    tb.append(h('tr',{class:'sum'},h('td',{}),h('td',{},'全班'),u.levels.map(l=>{const d=st.map(s=>s.levels[K(l)]).filter(L=>L&&L.done);const avg=f=>d.length?d.reduce((a,L)=>a+(f(L)||0),0)/d.length:0;
      return h('td',{},`完成 ${d.length}/${st.length}`,h('br'),d.length?`平均 ${GQ.fmtMs(avg(L=>L.firstMs))}`:'',h('br'),d.length?`平均錯 ${avg(L=>L.firstErr).toFixed(1)} 次`:'')}),h('td',{})));
    box.append(h('div',{class:'tbl'},tb))}
  function detail(s,l,L){const m=h('div',{class:'modal',onclick:e=>{if(e.target===m)m.remove()}});const fmt=t=>t?new Date(t).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'—';
    const ans=L&&L.ans?Object.entries(L.ans):[];
    m.append(h('div',{class:'mb'},h('h3',{},`${s.seat} 號 ${s.name}・${l.title}`),
      !L?h('p',{},'還沒開始這一關。'):h('dl',{},h('dt',{},'狀態'),h('dd',{},L.done?'已過關':'進行中（還沒過關）'),h('dt',{},'挑戰次數'),h('dd',{},String(L.tries||0)),
        h('dt',{},'第一次過關'),h('dd',{},L.firstAt?`${fmt(L.firstAt)}，花 ${GQ.fmtMs(L.firstMs)}，錯誤 ${L.firstErr} 次`:'—'),
        h('dt',{},'最近一次'),h('dd',{},L.at?`${fmt(L.at)}，花 ${GQ.fmtMs(L.ms)}，錯誤 ${L.err} 次，提示 ${L.hints||0} 次`:'—'),
        h('dt',{},'最高星星'),h('dd',{html:GQ.stars(L.stars||0,3,16)})),
      ans.length?[h('h3',{style:'margin-top:12px'},'作答紀錄'),h('dl',{},ans.map(([k,v])=>[h('dt',{},k.replace(/_錯$/,'（選錯的）')),h('dd',{},Array.isArray(v)?v.join('；'):v)]))]:null,
      h('div',{class:'row',style:'justify-content:flex-end'},L?h('button',{class:'btn danger small',onclick:async()=>{if(!confirm(`清除 ${s.name} 在「${l.title}」的紀錄？學生要重新挑戰。`))return;try{await api('reset',{method:'POST',body:{cls:curCls,seat:s.seat,lv:K(l)}});m.remove();toast('已清除');load()}catch(e){toast(e.message)}}},'清除這關紀錄'):null,h('button',{class:'btn ghost small',onclick:()=>m.remove()},'關閉'))));document.body.append(m)}
  function csv(){if(!data)return;const rows=[['座號','姓名',...u.levels.flatMap((l,i)=>[`${i+1}.${l.title} 狀態`,'星星','第一次用時(秒)','第一次錯誤','挑戰次數'])]];
    data.students.forEach(s=>rows.push([s.seat,s.name,...u.levels.flatMap(l=>{const L=s.levels[K(l)];return L?[L.done?'過關':'進行中',L.stars||0,L.firstMs!=null?Math.round(L.firstMs/1000):'',L.firstErr!=null?L.firstErr:'',L.tries||0]:['未開始','','','','']})]));
    const txt='﻿'+rows.map(r=>r.map(x=>`"${String(x).replace(/"/g,'""')}"`).join(',')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/csv'}));a.download=`${curCls}_第${u.n}單元進度.csv`;a.click()}
  load()}
function openBoard(){if(!curCls)return toast('請先選班級');window.open(`board.html?cls=${encodeURIComponent(curCls)}&y=${encodeURIComponent(year)}`,'_blank')}
VIEWS.board=main=>{main.append(h('h2',{},'全班投影畫面'),h('div',{class:'row'},clsPicker()));if(!curCls)return;
  main.append(h('div',{class:'card'},h('p',{style:'margin-top:0'},'投影畫面只顯示座號和星星，不顯示姓名，也不排名。每個學生過一關，他的座號格子就會亮起來；全班星星累積到 25%、50%、75%、100% 時會有慶祝動畫。'),
    h('button',{class:'btn',onclick:openBoard},'打開投影畫面（新視窗）')))};
VIEWS.roster=async main=>{main.append(h('h2',{},`班級名單（${year} 學年度）`));let r;try{r=await api('roster')}catch(e){main.append(failBox('讀取名單',e));return}
  const by={};r.entries.forEach(e=>{(by[e.cls]=by[e.cls]||[]).push(e)});
  main.append(h('div',{class:'card'},h('h3',{},'目前的班級'),Object.keys(by).length?Object.keys(by).sort((a,b)=>a.localeCompare(b,'zh-Hant',{numeric:true})).map(c=>h('div',{class:'row'},h('b',{},c),`${by[c].length} 人`,
    ME.role==='admin'?h('span',{class:'note'},'負責老師：'+(((ME.teachers||[]).find(t=>t.id===(ME.owners||{})[c])||{name:'（管理員）'}).name)):null,
    h('button',{class:'btn ghost small',onclick:()=>{const m=h('div',{class:'modal',onclick:e=>{if(e.target===m)m.remove()}},h('div',{class:'mb'},h('h3',{},c),h('table',{},h('tr',{},h('th',{},'座號'),h('th',{},'姓名'),h('th',{},'學號')),by[c].sort((a,b)=>a.seat-b.seat).map(s=>h('tr',{},h('td',{},s.seat),h('td',{},s.name),h('td',{},s.sid)))),h('div',{class:'row',style:'justify-content:flex-end'},h('button',{class:'btn ghost small',onclick:()=>m.remove()},'關閉'))));document.body.append(m)}},'看名單'),
    h('button',{class:'btn danger small',onclick:async()=>{if(!confirm(`確定刪除 ${c} 的名單？（學生的進度紀錄會保留，重新匯入同名班級就會接回來）`))return;try{await api('roster',{method:'POST',body:{cls:c,remove:1}});ME=await api('me');draw()}catch(e){toast(e.message)}}},'刪除'))):'還沒有班級。'));
  const cls=h('input',{placeholder:'班級名稱，例如 四年一班'}),ta=h('textarea',{placeholder:'每行一位學生：座號 姓名 學號\n例如：\n1 王小明 115001\n2 李小華 115002'}),file=h('input',{type:'file',accept:'application/pdf'}),prev=h('div'),err=h('div',{class:'err'});let parsed=[];
  const parse=()=>{parsed=parseRoster(ta.value);prev.innerHTML='';if(parsed.length)prev.append(h('div',{class:'sumtxt'},`讀到 ${parsed.length} 位學生，請核對：`),h('div',{class:'tbl',style:'max-height:260px'},h('table',{},h('tr',{},h('th',{},'座號'),h('th',{},'姓名'),h('th',{},'學號')),parsed.map(s=>h('tr',{},h('td',{},s.seat),h('td',{},s.name),h('td',{},s.sid))))))};ta.oninput=parse;
  file.onchange=async()=>{const f=file.files[0];if(!f)return;err.textContent='讀取 PDF 中…';try{const t=await pdfText(f);
    if(!t.trim()){err.textContent='這個 PDF 裡沒有文字，可能是掃描成圖片的檔案。\n請改用學校系統「匯出 PDF」的原始檔，或直接把名單貼在下面的框框。';return}
    ta.value=t;parse();err.textContent=parsed.length?'':'PDF 裡沒有找到「座號 姓名 學號」排在同一行的資料。\n下面框框是 PDF 讀出來的文字，可以手動整理成「座號 姓名 學號」每行一位。';
    const m=t.match(/[一二三四五六]年[一二三四五六七八九十\d]+班/);if(m&&!cls.value)cls.value=m[0]}catch(e){err.textContent='PDF 讀不出來：'+e.message+'\n可以直接把名單貼在下面的框框。'}};
  main.append(h('div',{class:'card'},h('h3',{},`匯入一個班到 ${year} 學年度（同名班級會整班取代）`),h('div',{class:'row'},cls,h('label',{},'學校班級名單 PDF：',file)),
    h('p',{class:'note'},'學生登入時選班級、選名字、輸入學號。名單只存在伺服器，學生的下拉選單只看得到姓名、看不到學號。'),ta,prev,err,
    h('button',{class:'btn',onclick:async()=>{err.textContent='';if(!cls.value.trim()){err.textContent='請填班級名稱';return}if(!parsed.length){err.textContent='還沒有讀到學生';return}
      try{const j=await api('roster',{method:'POST',body:{cls:cls.value.trim(),students:parsed}});toast(`已匯入 ${j.n} 位學生`);ME=await api('me');curCls=cls.value.trim();localStorage.setItem('gq-tcls',curCls);draw()}catch(e){err.textContent=e.message+(e.fix?'\n'+e.fix:'')}}},'匯入')))};
function parseRoster(t){const out=[],seen=new Set();t.split(/\n/).forEach(line=>{const s=line.replace(/[，,\t|]/g,' ').trim();if(!s)return;
  let m=s.match(/^(\d{1,2})\s+([一-鿿‧·．・]{2,6})\s+([A-Za-z]?\d{4,10})/)||s.match(/([A-Za-z]?\d{5,10})\s+(\d{1,2})\s+([一-鿿‧·．・]{2,6})/);if(!m)return;
  const r=/^\d{1,2}$/.test(m[1])?{seat:+m[1],name:m[2],sid:m[3]}:{seat:+m[2],name:m[3],sid:m[1]};if(!seen.has(r.seat)){seen.add(r.seat);out.push(r)}});return out.sort((a,b)=>a.seat-b.seat)}
async function pdfText(f){const pdfjs=await import('../vendor/pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.mjs',location.href).href;
  const doc=await pdfjs.getDocument({data:await f.arrayBuffer()}).promise;const lines=[];
  for(let p=1;p<=doc.numPages;p++){const c=await (await doc.getPage(p)).getTextContent(),rows={};c.items.forEach(it=>{const y=Math.round(it.transform[5]/3);(rows[y]=rows[y]||[]).push(it)});
    Object.keys(rows).sort((a,b)=>b-a).forEach(y=>lines.push(rows[y].sort((a,b)=>a.transform[4]-b.transform[4]).map(i=>i.str.trim()).filter(Boolean).join(' ')))}return lines.join('\n')}
VIEWS.acc=main=>{main.append(h('h2',{},'老師帳號'),h('p',{class:'note'},`管理員建立老師帳號，再把班級指定給老師。老師登入後只看得到自己的班級。班級指定是「每個學年度」分開的，現在顯示 ${year} 學年度。`));
  const id=h('input',{placeholder:'帳號（英文小寫）'}),nm=h('input',{placeholder:'顯示名稱，例如 王老師'}),pw=h('input',{placeholder:'初始密碼（至少 6 字）'}),err=h('div',{class:'err'});
  const call=async body=>{err.textContent='';try{await api('teacher',{method:'POST',body});ME=await api('me');draw();toast('已更新')}catch(e){err.textContent=e.message+(e.fix?'\n'+e.fix:'')}};
  main.append(h('div',{class:'card'},h('h3',{},'新增老師'),h('div',{class:'row'},id,nm,pw,h('button',{class:'btn small',onclick:()=>call({op:'add',id:id.value,name:nm.value,pw:pw.value})},'新增')),err));
  main.append(h('div',{class:'card'},h('h3',{},'老師列表'),(ME.teachers||[]).length?h('table',{},h('tr',{},h('th',{},'帳號'),h('th',{},'名稱'),h('th',{},`負責班級（${year}）`),h('th',{},'')),ME.teachers.map(t=>h('tr',{},h('td',{},t.id),h('td',{},t.name),h('td',{},Object.keys(ME.owners||{}).filter(c=>ME.owners[c]===t.id).join('、')||'—'),
    h('td',{},h('button',{class:'btn ghost small',onclick:()=>{const p=prompt(`${t.name} 的新密碼（至少 6 字）`);if(p)call({op:'reset',id:t.id,pw:p})}},'重設密碼'),' ',h('button',{class:'btn danger small',onclick:()=>{if(confirm(`刪除 ${t.name}？（班級會改回由管理員負責）`))call({op:'del',id:t.id})}},'刪除'))))):'還沒有老師帳號。'));
  main.append(h('div',{class:'card'},h('h3',{},`班級指定（${year} 學年度）`),(ME.allClasses||[]).length?ME.allClasses.map(c=>{const s=h('select',{onchange:()=>call({op:'assign',cls:c,id:s.value})},h('option',{value:''},'（管理員）'),(ME.teachers||[]).map(t=>h('option',{value:t.id},t.name)));s.value=(ME.owners||{})[c]||'';return h('div',{class:'row'},h('b',{style:'min-width:110px'},c),s)}):'這個學年度還沒有班級。'))};
VIEWS.year=main=>{const y=h('input',{placeholder:'例如 116',style:'width:120px'}),err=h('div',{class:'err'});
  main.append(h('h2',{},'學年度'),h('div',{class:'card'},h('p',{style:'margin-top:0'},`學生登入畫面顯示的是「目前學年度」的名單。目前是 ${ME.curYear} 學年度。新學年開始時，在這裡改成新的學年度，再匯入新的班級名單；舊學年度的名單和紀錄都會保留，可以從最上面的選單切回去看。`),
    h('div',{class:'row'},'把目前學年度改成：',y,h('button',{class:'btn small',onclick:async()=>{err.textContent='';try{await api('year',{method:'POST',body:{year:y.value.trim()}});year=y.value.trim();localStorage.setItem('gq-tyear',year);toast('已更新');start()}catch(e){err.textContent=e.message+(e.fix?'\n'+e.fix:'')}}},'設定')),err))};
VIEWS.pw=main=>{const op=h('input',{type:'password',placeholder:'舊密碼'}),np=h('input',{type:'password',placeholder:'新密碼（至少 6 字）'}),err=h('div',{class:'err'});
  main.append(h('h2',{},'我的密碼'),h('div',{class:'card',style:'max-width:380px'},op,h('br'),h('br'),np,err,h('button',{class:'btn',onclick:async()=>{err.textContent='';try{await api('pw',{method:'POST',body:{op:op.value,np:np.value}});toast('密碼已更新');op.value=np.value='';ME=await api('me');draw()}catch(e){err.textContent=e.message+(e.fix?'\n'+e.fix:'')}}},'更新')))};
if(tok)start();else login();
})();
