/* 任務引擎：一關＝說明 → 操作步驟（自動檢查）→ 題目（深度任務）→ 過關
   關卡寫法見 units/u1.js。錯誤次數：wrong() 回傳訊息、或題目選錯，各算一次。 */
(function(){
const {h,$,$$}=GQ;
GQ.units=GQ.units||{};
GQ.defineUnit=(id,def)=>{GQ.units[id]=def};
GQ.confirm=(text,ok='確定',no='取消')=>new Promise(res=>{const p=h('div',{class:'panel'},h('div',{class:'pbox',style:'width:520px;text-align:center'},h('div',{style:'font-size:24px;font-weight:700;margin:10px 0 22px;line-height:1.5'},text),
  h('div',{style:'display:flex;gap:14px;justify-content:center'},h('button',{class:'gbtn pri',onclick:()=>{p.remove();res(true)}},ok),h('button',{class:'gbtn',onclick:()=>{p.remove();res(false)}},no))));$('#stage').append(p)});
GQ.starsFor=(err,hints)=>{const n=err+hints;return n===0?3:n<=2?2:1};

GQ.playLevel=function(scr,{unit,lv,index,total,onDone,onExit,onNext,preview}){
  scr.innerHTML='';
  const t0=performance.now();let err=0,hints=0,stepErr=0,hintShown=0,finished=false;
  const ctx={log:[],ans:{},data:{},sim:null};
  const hud=h('div',{class:'hud'},h('span',{class:'chip'},`第 ${unit.n} 單元`),h('span',{class:'who'},`${index+1}. ${lv.title}`),h('span',{class:'sp'}),
    preview?h('span',{class:'chip',style:'background:#fff4ce'},'老師預覽：不會記錄'):null,
    h('button',{class:'gbtn',onclick:async()=>{if(finished||await GQ.confirm('這一關還沒完成，確定要回地圖嗎？','回地圖','繼續挑戰')){cleanup();onExit()}}},'回地圖'));
  const main=h('div',{class:'main'}),mission=h('div',{class:'mission'}),bubble=h('div',{class:'bubble'}),guideBox=h('div',{class:'gwrap'});
  const hintBtn=h('button',{class:'gbtn',onclick:()=>showHint()},'給我提示');
  const side=h('div',{class:'side'},mission,h('div',{class:'talk'},h('div',{class:'tground'}),guideBox,bubble),h('div',{class:'sidebtns'},hintBtn));
  scr.append(hud,main,side);
  const setGuide=m=>{guideBox.innerHTML='';guideBox.append(GQ.guide(m))};
  const say=(html,kind,mood)=>{bubble.className='bubble'+(kind?' '+kind:'');bubble.innerHTML=html;setGuide(mood||(kind==='bad'?'oops':kind==='good'?'cheer':'idle'))};
  ctx.say=say;
  ctx.setScene=content=>{let sc=$('.scene',main);if(!sc){sc=h('div',{class:'scene'});main.append(sc)}sc.innerHTML='';if(typeof content==='string')sc.innerHTML=content;else if(content)sc.append(content)};
  if(lv.sim==='search'){ctx.sim=GQ.SearchSim(main);ctx.sim.on(onEvent)}
  else ctx.setScene(lv.scene?lv.scene(ctx):'');
  const steps=lv.steps||[],quiz=lv.quiz||[];let si=0,qi=-1;
  function drawSteps(){mission.innerHTML='';mission.append(h('div',{class:'mt'},lv.kind==='deep'?'深度任務':'操作任務'),h('h3',{},lv.title));
    if(steps.length){mission.append(h('ol',{class:'steps'},steps.map((s,i)=>h('li',{class:i<si?'ok':i===si?'cur':''},h('span',{class:'ck'},i<si?'✓':String(i+1)),h('span',{html:s.t})))));
      if(si<steps.length&&hintShown){const hs=steps[si].hint||[];mission.append(h('div',{class:'hintbox'},h('b',{},'提示'),h('ol',{},hs.slice(0,hintShown).map(x=>h('li',{html:x})))))}}
    hintBtn.disabled=!(si<steps.length&&(steps[si].hint||[]).length>hintShown)}
  function showHint(){const s=steps[si];if(!s)return;const hs=s.hint||[];if(hintShown>=hs.length)return;hintShown++;hints++;drawSteps();say('提示放在上面的任務板了，照著做做看！')}
  function enterStep(){stepErr=0;hintShown=0;const s=steps[si];if(s&&s.enter)s.enter(ctx);drawSteps();if(s&&s.say)say(s.say)}
  function onEvent(ev){if(finished)return;ctx.log.push(ev);ctx.last=ev;const s=steps[si];if(!s||qi>=0)return;
    const msg=s.wrong&&s.wrong(ev,ctx);
    if(msg){err++;stepErr++;say(msg+(stepErr>=2&&(s.hint||[]).length>hintShown?'<br><small>卡住了嗎？可以按下面的「給我提示」。</small>':''),'bad');return}
    let cur=s,moved=false;
    while(cur&&cur.ok(ctx,ev)){si++;moved=true;say(cur.good||['做得好！','答對了，繼續！','完成這一步了！','很棒！'][si%4],'good');if(cur.leave)cur.leave(ctx);
      if(si>=steps.length){drawSteps();setTimeout(()=>quiz.length?startQuiz():finish(),900);return}
      const g=bubble.innerHTML,k=bubble.className;enterStep();if(!steps[si].say){bubble.innerHTML=g;bubble.className=k}cur=steps[si]}}
  function startQuiz(){qi=0;hintBtn.disabled=true;drawQuiz()}
  function drawQuiz(){const it=quiz[qi];mission.innerHTML='';
    mission.append(h('div',{class:'mt'},`${lv.kind==='deep'?'深度任務':'想一想'}・第 ${qi+1} / ${quiz.length} 題`),h('h3',{},lv.title));
    if(it.show)it.show(ctx);say(it.say||'仔細想一想，選一個答案。');
    let picked=false;const box=h('div',{class:'quiz'},h('div',{class:'qq',html:it.q}));
    const order=it.keep?it.choices:shuffle(it.choices.slice());
    order.forEach(c=>{const b=h('button',{class:'ch',html:c.t,onclick:()=>{if(picked)return;
      if(c.ok===false){err++;b.classList.add('no');b.disabled=true;say(c.fb||'再想想看。','bad');ctx.ans[it.key+'_錯']=(ctx.ans[it.key+'_錯']||[]).concat([plain(c.t)]);return}
      picked=true;b.classList.add('yes');$$('.ch',box).forEach(x=>x.disabled=true);if(it.key)ctx.ans[it.key]=plain(c.t);
      say(c.fb||'答對了！','good');box.append(h('button',{class:'gbtn teal',style:'width:100%;margin-top:4px',onclick:()=>{qi++;qi<quiz.length?drawQuiz():finish()}},qi+1<quiz.length?'下一題':'完成任務'))}});box.append(b)});
    mission.append(box)}
  function finish(){if(finished)return;finished=true;const ms=Math.round(performance.now()-t0),stars=GQ.starsFor(err,hints);
    say(lv.outro||'任務完成！','good','cheer');
    const saving=h('div',{class:'saving'},preview?'老師預覽模式：不會記錄成績。':'正在記錄…'),clsLine=h('div',{class:'cls'});
    const w=h('div',{class:'win'},h('div',{class:'wbox'},h('h2',{},'過關！'),h('div',{class:'bigstars',html:GQ.stars(stars,3,64)}),
      h('div',{class:'meta'},`花了 ${GQ.fmtMs(ms)}・錯誤 ${err} 次・提示 ${hints} 次`),clsLine,saving,
      h('div',{class:'wb'},onNext&&index+1<total?h('button',{class:'gbtn pri',onclick:()=>{cleanup();onNext()}},'下一關'):null,h('button',{class:'gbtn',onclick:()=>{cleanup();onExit()}},'回地圖'))));
    scr.append(w);
    const result={ms,err,hints,stars,ans:ctx.ans};
    Promise.resolve(onDone&&onDone(result)).then(r=>{if(preview)return;saving.textContent='已記錄。';if(r&&r.cls)clsLine.innerHTML=`全班一起點亮了 <b>${r.cls.stars}</b> 顆星！`})
      .catch(e=>{saving.innerHTML='';saving.append(h('span',{style:'color:#e5534b;font-weight:700'},'成績還沒存到：'+e.message+'。'),' 先不用擔心，回到地圖時會自動再送一次。')})}
  function cleanup(){if(ctx.sim)ctx.sim.destroy();if(lv.cleanup)lv.cleanup(ctx)}
  const plain=s=>String(s).replace(/<[^>]+>/g,'');
  function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
  if(lv.setup)lv.setup(ctx);
  say(lv.intro||'開始任務吧！');
  if(steps.length)enterStep();else{drawSteps();mission.append(h('p',{style:'font-size:18px;line-height:1.6;color:#5b7480'},'這一關要回答幾個情境題。慢慢看，想清楚再選。選錯了也沒關係，會告訴你為什麼。'),h('button',{class:'gbtn teal',style:'width:100%',onclick:startQuiz},'開始任務'))}
  if(lv.intro)say(lv.intro);
  return {ctx,finish};
};
})();
