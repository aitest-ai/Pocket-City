/* 模擬瀏覽器＋小Q搜尋。所有網站都是虛構的，不會連到真的網路。
   用法：const sim=GQ.SearchSim(root); sim.on(ev=>…); sim.search('台灣黑熊');
   事件：input / search / tab / time / open / inspect / imgopen / imgsite / back / home / addr */
(function(){
const {h,esc}=GQ;
const ICON={back:'<svg width="18" height="18" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 fwd:'<svg width="18" height="18" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 home:'<svg width="18" height="18" viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/></svg>',
 lock:'<svg class="lock" viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2" fill="#5b7480"/><path d="M8 10V7a4 4 0 018 0v3" stroke="#5b7480" stroke-width="2.4" fill="none"/></svg>',
 mag:'<svg width="20" height="20" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5" stroke="#fff" stroke-width="2.6" fill="none"/><path d="M15.5 15.5l5 5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>'};
const LOGO=(sm)=>`<div class="qlogo${sm?' sm':''}">小<span class="q">Q</span><span class="x">搜尋</span></div>`;
const dayStr=days=>{const d=new Date(Date.now()-days*864e5);return `${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`};
const agoStr=days=>days<1?'今天':days<7?`${days} 天前`:days<31?`${Math.round(days/7)} 週前`:days<365?`${Math.round(days/30)} 個月前`:`${Math.floor(days/365)} 年前`;
const plain=s=>String(s||'').replace(/<[^>]+>/g,'');
/* ---------- 搜尋引擎 ---------- */
function parse(q){const raw=String(q||'').trim();const phrases=[];let rest=raw.replace(/["“”「『]([^"“”」』]+)["“”」』]/g,(m,p)=>{phrases.push(p.trim());return ' '});
  const tk=rest.split(/[\s　]+/).filter(Boolean);const ex=[],terms=[];let minusSpace=false;
  tk.forEach((t,i)=>{if(/^[-－]$/.test(t)){minusSpace=true;return}if(/^[-－]./.test(t))ex.push(t.slice(1));else terms.push(t)});
  const long=!phrases.length&&terms.length===1&&terms[0].length>=10;
  return {raw,phrases,ex,terms,long,minusSpace,quoteLike:/["“”「」『』]/.test(raw)}}
function run(q,{tab='all',time='any'}={}){const P=parse(q);const D=GQ.SEARCH_DATA;
  const lim={any:1e9,week:7,month:31,year:365}[time]||1e9;
  let out=D.map(e=>{const all=(e.title+' '+(e.snippet||'')+' '+plain(e.body)+' '+e.tags.join(' '));
    if(P.ex.some(x=>all.includes(x)))return null;
    if(P.phrases.some(p=>!(e.title+(e.snippet||'')+plain(e.body)).includes(p)))return null;
    let sc=0;
    if(P.long){if(e.tags.includes('LONG'))sc=6;else{const hit=e.tags.filter(t=>t!=='LONG'&&P.terms[0].includes(t)).length;sc=hit?0.5:0}}
    else{if(e.tags.includes('LONG'))return null;
      let hitAll=true;P.terms.forEach(t=>{const tg=e.tags.some(g=>g===t||(t.length>=2&&g.includes(t))||(g.length>=3&&t.includes(g)));const tl=e.title.includes(t);if(tg)sc+=2;else if(tl)sc+=1;else hitAll=false});
      if(P.terms.length>1&&!hitAll)sc=sc/3;
      if(!P.terms.length&&P.phrases.length)sc=1}
    if(sc<=0)return null;return {e,sc}}).filter(Boolean);
  out=out.filter(x=>x.e.days<=lim);
  out.sort((a,b)=>b.sc-a.sc||(a.e.rank||50)-(b.e.rank||50));
  const T={all:x=>x.e.type==='web'||x.e.type==='news'||x.e.type==='ad',image:x=>x.e.type==='image',news:x=>x.e.type==='news'}[tab]||(()=>true);
  let list=out.filter(T).map(x=>x.e);
  if(tab==='all'){const ads=list.filter(e=>e.type==='ad').slice(0,1);list=ads.concat(list.filter(e=>e.type!=='ad'))}
  if(tab==='news')list.sort((a,b)=>a.days-b.days);
  return {P,list}}
GQ.searchEngine={parse,run};

GQ.SearchSim=function(root,opts={}){
  const subs=[];const emit=ev=>{ev.t=Date.now();subs.forEach(f=>{try{f(ev)}catch(e){console.error(e)}})};
  const S={page:'home',q:'',tab:'all',time:'any',openId:null,inspect:false,results:[],prevImg:null,lockTabs:false};
  const hist=[];let fwd=[];
  const el=h('div',{class:'sim'});root.append(el);
  el.innerHTML=`<div class="bz"><div class="btab"><span class="fav"></span><span class="tt">小Q搜尋</span></div></div>
   <div class="bar"><button class="nb" data-nav="back" title="上一頁">${ICON.back}</button><button class="nb" data-nav="fwd" title="下一頁">${ICON.fwd}</button><button class="nb" data-nav="home" title="首頁">${ICON.home}</button>
   <div class="addr" title="練習用的瀏覽器：網址只能看，不用打">${ICON.lock}<span class="u"></span></div></div><div class="view"></div>`;
  const view=el.querySelector('.view'),addr=el.querySelector('.addr .u'),tabT=el.querySelector('.btab .tt');
  const tip=(target,text)=>{const r=target.getBoundingClientRect(),v=el.getBoundingClientRect(),sc=v.width/el.offsetWidth||1;const t=h('div',{class:'tip'},text);el.append(t);t.style.left=((r.left-v.left)/sc)+'px';t.style.top=((r.bottom-v.top)/sc+6)+'px';setTimeout(()=>t.remove(),1800)};
  el.querySelector('.addr').onclick=e=>{tip(e.currentTarget,'練習用的瀏覽器不用打網址，請用搜尋框');emit({type:'addr'})};
  el.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{const k=b.dataset.nav;
    if(k==='home'){push();S.page='home';render();emit({type:'home'})}
    else if(k==='back'&&hist.length){fwd.push(snap());restore(hist.pop());emit({type:'back'})}
    else if(k==='fwd'&&fwd.length){hist.push(snap());restore(fwd.pop());emit({type:'fwd'})}});
  const snap=()=>({page:S.page,q:S.q,tab:S.tab,time:S.time,openId:S.openId});
  const push=()=>{hist.push(snap());fwd=[]};
  const restore=s=>{Object.assign(S,s,{prevImg:null});if(S.page==='results')doSearch(false);else render()};
  function box(val){const inp=h('input',{value:val||'','aria-label':'搜尋',autocomplete:'off',spellcheck:'false'});
    const go=()=>{const v=inp.value.trim();if(!v){tip(inp,'先打要找的字');return}submit(v)};
    inp.addEventListener('input',()=>{S.input=inp.value;emit({type:'input',value:inp.value})});
    inp.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();go()}});
    const b=h('div',{class:'qbox'},inp,h('button',{class:'clr',title:'清除',onclick:()=>{inp.value='';S.input='';inp.focus();emit({type:'input',value:''})}},'✕'),h('button',{class:'go',title:'搜尋',html:ICON.mag,onclick:go}));b.input=inp;return b}
  function submit(q){push();S.q=q;S.page='results';S.openId=null;doSearch(true)}
  function doSearch(fire){const r=run(S.q,{tab:S.tab,time:S.time});S.results=r.list.map(e=>e.id);S.parsed=r.P;render();if(fire)emit({type:'search',q:S.q,tab:S.tab,time:S.time,results:S.results.slice(),long:r.P.long,parsed:r.P})}
  function render(){view.innerHTML='';view.scrollTop=0;S.prevImg=null;
    el.querySelector('[data-nav=back]').disabled=!hist.length;el.querySelector('[data-nav=fwd]').disabled=!fwd.length;
    if(S.page==='home'){addr.innerHTML='<b>xiaoq-search.example</b>';tabT.textContent='小Q搜尋';
      const b=box(S.input||'');view.append(h('div',{class:'qhome',html:LOGO()},b,h('div',{class:'qbtns'},h('button',{onclick:()=>b.input.value.trim()?submit(b.input.value.trim()):tip(b.input,'先打要找的字')},'小Q搜尋')),h('div',{class:'fic'},'這是練習用的虛構搜尋網站，所有結果都是假的資料。')));setTimeout(()=>b.input.focus(),30);return}
    if(S.page==='site')return renderSite(GQ.SEARCH_DATA.find(e=>e.id===S.openId));
    addr.innerHTML=`<b>xiaoq-search.example</b>/search?q=${esc(S.q)}`;tabT.textContent=S.q+' - 小Q搜尋';
    const b=box(S.q);
    const tabs=h('div',{class:'qtabs'},[['all','全部'],['image','圖片'],['news','新聞']].map(([k,t])=>h('button',{class:S.tab===k?'on':'',onclick:()=>{if(S.tab===k)return;S.tab=k;doSearch(false);emit({type:'tab',tab:k,q:S.q,results:S.results.slice()})}},t)),
      h('button',{class:'tools'+(S.showTools?' on':''),onclick:()=>{S.showTools=!S.showTools;render();emit({type:'tools',open:S.showTools})}},'工具'));
    view.append(h('div',{class:'qtop',html:LOGO(true)},b),tabs);
    if(S.showTools){const sel=h('select',{onchange:()=>{S.time=sel.value;doSearch(false);emit({type:'time',time:S.time,q:S.q,tab:S.tab,results:S.results.slice()})}},[['any','不限時間'],['week','過去一週'],['month','過去一個月'],['year','過去一年']].map(([k,t])=>h('option',{value:k},t)));sel.value=S.time;view.append(h('div',{class:'qtools'},'時間：',sel))}
    const list=S.results.map(id=>GQ.SEARCH_DATA.find(e=>e.id===id));
    if(!list.length){view.append(h('div',{class:'qnone',html:`找不到和「<b>${esc(S.q)}</b>」有關的結果。<br>小提示：<br>・檢查有沒有打錯字<br>・換別的關鍵字<br>・少打一點字，只留下最重要的詞`}));return}
    view.append(h('div',{class:'qcount'},`約 ${(list.length*13427+S.q.length*311).toLocaleString()} 項結果`));
    if(S.parsed&&S.parsed.long&&S.tab==='all')view.append(h('div',{class:'qwarn'},'小Q發現：你打的是一整句話，找到的結果可能不太相關。'));
    if(S.parsed&&S.parsed.minusSpace)view.append(h('div',{class:'qwarn'},'小Q發現：減號「-」後面不要空格，要直接接著字，例如「-汽車」。'));
    if(S.tab==='image'){const g=h('div',{class:'qimgs'});list.forEach(e=>g.append(h('button',{class:'qimg',onclick:()=>{openImg(e);emit({type:'imgopen',id:e.id,entry:e})}},h('div',{class:'pic'},imgArt(e)),h('div',{class:'cap'},e.title,h('small',{},e.site)))));view.append(g);return}
    const wrap=h('div',{class:'qres'});list.forEach(e=>wrap.append(card(e)));view.append(wrap)}
  function imgArt(e){return GQ.art(e.art,()=>`<svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice"><rect width="200" height="150" fill="${e.color}"/><path d="M0 120l50-40 40 30 40-50 70 60v30H0z" fill="rgba(255,255,255,.18)"/><circle cx="160" cy="34" r="14" fill="rgba(255,255,255,.3)"/><rect x="10" y="10" width="${e.label.length*15+16}" height="28" rx="6" fill="rgba(0,0,0,.45)"/><text x="18" y="30" fill="#fff" font-size="16" font-family="sans-serif">${esc(e.label)}</text></svg>`)}
  function openImg(e){const old=view.querySelector('.qprev');if(old)old.remove();S.prevImg=e.id;
    view.append(h('div',{class:'qprev'},h('div',{class:'pic'},imgArt(e)),h('div',{class:'t'},e.title),h('div',{class:'s'},'來源：'+e.site),
      h('div',{class:'row'},h('button',{onclick:()=>{emit({type:'imgsite',id:e.id,entry:e});if(e.from)openSite(e.from)}},'造訪網站'),h('button',{class:'g',onclick:()=>{S.prevImg=null;view.querySelector('.qprev').remove();emit({type:'imgclose',id:e.id})}},'關閉'))))}
  function card(e){const host=e.url.split('/')[0];
    const c=h('div',{class:'qr'+(S.inspect?' inspect':''),'data-id':e.id});
    const part=(p,node)=>{node.dataset.part=p;return node};
    c.append(...[e.type==='ad'?part('ad',h('span',{class:'spon'},'贊助')):null,
      part('url',h('div',{class:'src'},h('span',{class:'ico'},e.site.slice(0,1)),h('span',{},e.site,h('span',{class:'u'},'https://'+e.url.replace(/\//g,' › '))))),
      part('title',h('div',{class:'tt'},e.title)),h('br'),
      part('snippet',h('div',{class:'sn',html:(e.type!=='ad'?`<span class="dt">${dayStr(e.days)} — </span>`:'')+esc(e.snippet)+(e.type==='news'?`<span class="nw">${agoStr(e.days)}</span>`:'')}))].filter(Boolean));
    c.addEventListener('click',ev=>{const p=ev.target.closest('[data-part]');
      if(S.inspect){if(!p)return;GQ.$$('.picked',view).forEach(x=>x.classList.remove('picked'));p.classList.add('picked');emit({type:'inspect',part:p.dataset.part,id:e.id,entry:e});return}
      if(p&&(p.dataset.part==='title'||p.dataset.part==='url'))openSite(e.id)});
    return c}
  function openSite(id){push();S.page='site';S.openId=id;render();const e=GQ.SEARCH_DATA.find(x=>x.id===id);emit({type:'open',id,entry:e})}
  function renderSite(e){if(!e)return;addr.innerHTML=`<b>${esc(e.url.split('/')[0])}</b>/${esc(e.url.split('/').slice(1).join('/'))}`;tabT.textContent=e.title;
    if(e.body==='SCAM'){view.append(h('div',{class:'scam',html:`<div class="practice">練習畫面（虛構網站）</div><h2>恭喜你被選中！</h2><div class="gems">免費領取 10000 顆寶石</div><div class="timer">優惠倒數 00:04:59</div>
      <div class="fake"><b>登入你的遊戲帳號</b><div class="f">帳號（練習畫面：這裡不能輸入）</div><div class="f">密碼（練習畫面：這裡不能輸入）</div><div class="bt">立即領取</div></div>`}));return}
    const color={ad:'#8a6d1f',news:'#7a3b3b'}[e.type]||(e.url.includes('.gov.tw')?'#2b6f8f':e.url.includes('.edu.tw')?'#3a7d44':'#5b5f8f');
    view.append(h('div',{class:'site'},h('div',{class:'sh',style:`background:${color}`},e.site),e.type==='ad'?h('div',{class:'adnote'},'這個網站是從「贊助」廣告點進來的。'):null,
      h('div',{class:'sb'},h('h2',{},e.title),h('div',{html:String(e.body||'').replace(/DATE/g,dayStr(e.days))}))))}
  render();
  return {el,state:S,on:f=>subs.push(f),
    search(q,o={}){if(o.tab)S.tab=o.tab;if(o.time)S.time=o.time;S.q=q;S.page='results';doSearch(false)},
    setInput(v){S.input=v;if(S.page==='home')render();else{const i=view.querySelector('.qbox input');if(i)i.value=v}},
    setInspect(on){S.inspect=!!on;if(S.page==='results')render()},
    openSite,home(){S.page='home';render()},
    destroy(){el.remove();subs.length=0}};
};
})();
