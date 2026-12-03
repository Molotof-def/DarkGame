import { shareText } from '../share.js';
import {loadStageTexture} from './stage-textures.mjs';
import { REWORK_HINTS } from './run-briefs.mjs';
import { cosmeticColor } from './cosmetic-palette.mjs';
import { originalGame } from './endless.mjs';
import { TOUCH_GAMES } from './touch-meta.mjs';
import { FRONTIER } from './frontier-meta.mjs';
import { api, tg } from '../api.js';
import { h, icon, fmt, haptic, svg } from '../ui.js';
import { settings, sfx, dprCap } from '../settings.js';
import { refreshMe, state } from '../state.js';
import { GAMES } from './catalog.mjs';
import { storePending, forgetPending, pendingResult, replayPending } from './pending.js';
import { POLARITY_BIT } from './magnet-rift.mjs';
import { getEngine, levelCount, options, ENDLESS_REVISION } from './engine.mjs';

const KEY = { ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',KeyW:'up',KeyS:'down',KeyA:'left',KeyD:'right',KeyE:'skill',KeyQ:'anchor',KeyH:'heat',KeyC:'cool',KeyV:'vent',Enter:'cast',Space:'fire' };
const RHYTHM = { KeyD:'left',KeyF:'down',KeyJ:'up',KeyK:'right',ArrowLeft:'left',ArrowDown:'down',ArrowUp:'up',ArrowRight:'right' };
const BITS = {left:1,right:2,up:4,down:8,fire:16};
const VARIANTS = {
  void_survivor: ['Разведчик','Защитник','Техник'],
  neon_drift: ['Контур','Ударник','Стрела'],
  abyss_explorer: ['Батискаф','Бронированный','Скоростной'],
  glitch_dungeon: ['Следопыт','Страж','Инженер'],
};
const names = { 'up':'↑',down:'↓',left:'←',right:'→' };
let open = false;

export async function openGame(gameId, difficulty = 2, challengeDay = null) {
  const id=originalGame(gameId);
  const endless=id!==gameId;
  if(open||!Object.hasOwn(GAMES,gameId))return;
  open=true;
  const [name,genre,description,baseColor]=GAMES[gameId];
  const color=cosmeticColor(state.me?.skin)||baseColor;
  const previous = document.activeElement;
  const screen = h('div',{class:'rb-game',role:'dialog','aria-modal':'true','aria-label':name,tabindex:-1,style:{'--game-accent':color},dataset:{game:id}});
  const content = h('div',{class:'rb-game-content'});
  const closeButton = h('button',{class:'icon-btn','aria-label':'Закрыть игру',onclick:close,onpointerup:event=>{if(gestureGame&&event.pointerType==='touch')close();}},icon('close'));
  const pauseButton = h('button',{class:'icon-btn hidden','aria-label':'Пауза',onclick:pause},icon('pause'));
  screen.append(h('header',{class:'rb-game-header'},h('div',{class:'row'},closeButton,icon(gameId),h('strong',{},name)),pauseButton),content);
  document.querySelector('#gameRoot').append(screen);
  document.body.classList.add('game-open');
  document.querySelector('#app').inert=true;
  closeButton.focus();
  const guest = !state.me;
  let game=null,session=null,config=null,log=[],frame=0,last=0,lag=0,ended=false,closing=false,paused=false,active=false,busy=false;
  let engine;
  let held = new Map(), pulse = 0, queue=Promise.resolve(), overlay=null, mode='campaign', ghost=null, ghostRun=0, ghostTicks=0;
  let canvas, drawn, notice, metrics, boards, tools, bank, polarityButton, selected=null;
  let drawFunc, bindTouch, touch, teaching, shot=false, lastWave=1, lastPaint=0, burstAt=0, effectFrame=0, shotElapsed=0, shotStart=0, shotView=null;
  const gestureGame=TOUCH_GAMES[id];
  let flightStarted=!gestureGame;
  function touchVisual(){
    return {...touch?.view(),scenery:settings.scenery,bursts:settings.bursts,spark:Math.max(0,1-(performance.now()-burstAt)/380),detail:settings.quality!=='low',contrast:settings.contrast,skin:cosmeticColor(state.me?.skin),effect:cosmeticColor(state.me?.effect?.replace('studio-effect-','studio-skin-'))};
  }
  const paintTouch=()=>{ if(canvas&&drawn&&game) drawFunc(drawn,id,engine.view(game),color,touchVisual()); };
  function revealField(){
    teaching?.remove();
    if(flightStarted||!engine.realtime)return;
    flightStarted=true;last=0;frame=requestAnimationFrame(loop);
  }
  const gameKey = id==='echo_arena'?RHYTHM:KEY;
  const cleanup = () => {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(effectFrame);
    document.removeEventListener('keydown',down);
    document.removeEventListener('keyup',up);
    window.removeEventListener('blur',blur);
    document.removeEventListener('visibilitychange',visibility);
    try { tg?.BackButton?.offClick(close); tg?.BackButton?.hide(); tg?.enableVerticalSwipes?.(); } catch (_) { /* Telegram ancien. */ }
    screen.remove();document.body.classList.remove('game-open');document.querySelector('#app').inert=false;
    if(previous?.isConnected)previous.focus();
    open=false;
  };
  function close() {
    if(closing)return;
    closing=true;
    const old = session;
    cleanup();
    if(old&&!ended)queue.then(()=>api.post(`/games/${old}/action`,{type:'forfeit'})).catch(()=>{});
  }
  function keyboardAction(event){
    if(event.code==='Escape'){
      event.preventDefault();
      if(paused)resume(); else if(active&&!ended)pause(); else close();
      return null;
    }
    if(!active||paused||ended||event.target.matches('input,select,textarea'))return null;
    if((event.code==='Space'||event.code==='Enter')&&event.target.closest('button'))return null;
    return gameKey[event.code]||null;
  }
  function down(event) {
    if(event.code==='Tab'){
      const scope=overlay||screen;
      const controls=[...scope.querySelectorAll('button:not(:disabled),input,select,textarea')].filter((el)=>el.offsetParent);
      if(!controls.length)return;
      const edge=event.shiftKey?controls.at(-1):controls[0];
      if(!controls.includes(document.activeElement)||document.activeElement===(event.shiftKey?controls[0]:controls.at(-1))){
        event.preventDefault();edge.focus();
      }
      return;
    }
    if(active&&!ended&&!paused&&engine.gesture==='magnet'&&event.code==='Space'){
      event.preventDefault();if(!event.repeat)flipPolarity();return;
    }
    const action=keyboardAction(event);
    if(active&&!ended&&!paused&&engine.gesture==='swipe'&&['left','right','up','down'].includes(action)){
      event.preventDefault();revealField();act('move',['left','right','up','down'].indexOf(action));return;
    }
    if(!active||ended||paused||!engine||!action||!Object.hasOwn(engine.actions,action))return;
    event.preventDefault();
    if(engine.realtime){
      if(id==='echo_arena'){if(!event.repeat)pulse|=BITS[action];}
      else {
        held.set(event.code,BITS[action]);
        if(id==='phase_courier'&&!event.repeat)pulse|=BITS[action];
      }
    }
    else if(!event.repeat)act(action);
  }
  function up(event){held.delete(event.code);}
  function blur(){held.clear();if(active&&!ended)pause();}
  function visibility(){if(document.hidden)blur();}
  document.addEventListener('keydown',down);
  document.addEventListener('keyup',up);
  window.addEventListener('blur',blur);
  document.addEventListener('visibilitychange',visibility);
  try { tg?.BackButton?.onClick(close); tg?.BackButton?.show(); tg?.disableVerticalSwipes?.(); } catch (_) { /* Версия клиента. */ }

  function pause() {
    if(paused||ended||!active)return;
    if(shot){shotElapsed+=performance.now()-shotStart;}
    paused=true;pulse=0;held.clear();touch?.reset();cancelAnimationFrame(frame);
    if(session)queue=queue.catch(()=>{}).then(()=>api.post(`/games/${session}/action`,{type:'pause'}));
    queue.catch(()=>{});
    overlay=h('div',{class:'rb-pause'},h('section',{class:'panel'},
      h('h2',{},'Пауза'),h('button',{class:'btn rebirth-primary',onclick:resume},'Продолжить'),
      h('button',{class:'btn ghost',onclick:close},'Выйти')));
    screen.append(overlay);overlay.querySelector('button').focus();
  }
  async function resume() {
    if(!paused||busy)return;
    busy=true;
    if(session)queue=queue.catch(()=>{}).then(()=>api.post(`/games/${session}/action`,{type:'resume'}));
    try { await queue; }
    catch(error) { overlay.querySelector('h2').textContent=error.message; busy=false; return; }
    busy=false;
    if(closing)return;
    paused=false;overlay.remove();overlay=null;last=0;lag=0;screen.focus();
    if(shot){shotStart=performance.now();frame=requestAnimationFrame(animateShot);}
    else if(engine.realtime&&flightStarted)frame=requestAnimationFrame(loop);
  }
  function animateShot(now){
    if(closing||paused)return;
    const i=Math.floor((shotElapsed+now-shotStart)/7);
    if(i<shotView.state.path.length){
      drawFunc(drawn,id,shotView,color,{...touchVisual(),ball:shotView.state.path[i]});
      frame=requestAnimationFrame(animateShot);
    }else{
      shot=false;shotView=null;paintTouch();
      if(game.result)finish();
    }
  }
  function act(action,index) {
    if(!active||paused||ended||shot)return;
    const previous=game.inner||game;
    if(engine.act(game,action,index)){
      if(session)log.push(index===undefined?[action]:[action,index]);
      if(gestureGame&&['grow','launch','move','wire'].includes(action))burstAt=performance.now();
      sfx('tap');render();
      if(action==='launch'&&previous.path?.length&&settings.effects&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        shot=true;shotElapsed=0;shotStart=performance.now();
        shotView={...engine.view(game),state:previous};
        frame=requestAnimationFrame(animateShot);
        return true;
      }
      if(gestureGame)paintTouch();
      if(game.result)finish();
      else if(gestureGame&&!engine.realtime&&settings.effects){
        cancelAnimationFrame(effectFrame);
        function animateFeedback(){
          if(closing||ended||paused||shot)return;
          paintTouch();
          if(performance.now()-burstAt<380)effectFrame=requestAnimationFrame(animateFeedback);
        }
        effectFrame=requestAnimationFrame(animateFeedback);
      }
      return true;
    }
  }
  function flipPolarity(){
    if(!active||paused||ended||closing||game.inner?.cooldown||game.cooldown)return;
    revealField();pulse|=POLARITY_BIT;
  }
  function addRun(mask) {
    if(log.at(-1)?.[0]===mask)log.at(-1)[1]++;
    else log.push([mask,1]);
  }
  function loop(now) {
    if(paused||ended||closing)return;
    if(!last)last=now;
    lag+=Math.min(160,now-last);last=now;
    const step=1000/30;
    while(lag>=step&&!game.result){
      lag-=step;
      let mask=(touch?.read()||0)|pulse;pulse=0;for(const bit of held.values())mask|=bit;
      const soundBefore=game.hits;
      const signalBefore=game.signal;
      engine.tick(game,mask);
      if(session)addRun(mask);
      if(game.signal!==signalBefore&&game.signal!==undefined){
        burstAt=now;
        const hit=id==='magnet_rift'&&(game.inner||game).flash==='hit';
        sfx(hit?'error':'ok');if(gestureGame)haptic(hit?'warning':'light');
      }
      const chart=game.inner||game;
      if(settings.beats&&id==='pulse_stage'&&chart.tick>=75&&(chart.tick-75)%chart.beat===0)sfx((chart.tick-75)%(chart.beat*4)===0?'ok':'tick');
      if(id==='echo_arena'){
        const beat=game.beat && game.tick>=72 ? (game.tick-72)/game.beat : -1;
        if(Number.isInteger(beat)&&beat>=0)sfx(beat%4===0?'ok':'tick');
        if(soundBefore!==game.hits)sfx('hit');
      }
      if(ghost?.log[ghostRun]&&!ghost.state.result){
        const [ghostMask, length]=ghost.log[ghostRun];
        engine.tick(ghost.state,ghostMask);
        if(++ghostTicks===length){ghostRun++;ghostTicks=0;}
      }
    }
    const v=engine.view(game);
    if(ghost)v.state.ghost=ghost.state;
    if(!gestureGame||game.result||settings.fps!==30||now-lastPaint>=32){
      lastPaint=now;
      drawFunc(drawn,id,v,color,gestureGame?touchVisual():undefined);
    }
    if(game.tick%5<2)render(v);
    if(game.result)finish();else frame=requestAnimationFrame(loop);
  }
  function board(v) {
    const layer=new Map();
    for(const cell of v.cells)layer.set(cell[0][1]*v.w+cell[0][0],cell);
    const grid=h('div',{class:'rb-board',style:{'--cols':v.w},'aria-label':'Игровое поле'});
    const targets=v.targets?new Set(v.targets):null;
    for(let i=0;i<v.w*v.h;i++){
      const [pos,kind,label]=layer.get(i)||[];
      const tileClass=`rb-cell ${kind||'empty-cell'}`;
      if(v.targeted&&(!targets||targets.has(i)))grid.append(h('button',{class:tileClass,'aria-label':`Клетка ${i+1}: ${label||'свободно'}`,onclick:()=>act(selected||v.targeted[0],i)}));
      else grid.append(h('span',{class:tileClass,title:label,className:undefined,'aria-label':label},kind==='loot'?'◆':null));
    }
    return grid;
  }
  function render(v=engine.view(game)) {
    if(endless&&game.wave!==lastWave){
      lastWave=game.wave;
      if(settings.effects&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        canvas?.animate([{filter:'brightness(1.16)'},{filter:'brightness(1)'}],{duration:280,easing:'ease-out'});
      }
    }
    if(polarityButton){
      const coil=game.inner||game;
      polarityButton.dataset.polarity=String(coil.polarity);
      const label=coil.polarity===1?'+ Плюс':'− Минус';
      if(polarityButton.lastChild.textContent!==label)polarityButton.lastChild.textContent=label;
    }
    if(bank)bank.disabled=!game.cleared&&!(id==='canyon_rush'&&game.points>0);
    if(notice.textContent!==v.status)notice.textContent=v.status;
    const signature=JSON.stringify(v.metrics||[]);
    if(metrics.dataset.signature!==signature){
      metrics.dataset.signature=signature;
      metrics.replaceChildren(...(v.metrics||[]).map(([label,value])=>h('div',{},h('dt',{},label),h('dd',{},value))));
    }
    if(!v.canvas){
      const activeEl=document.activeElement;
      const index=[...boards.querySelectorAll('button')].indexOf(activeEl);
      const before=[];
      if(v.briefing)before.push(h('p',{class:'game-briefing'},v.briefing));
      if(v.station)before.push(h('div',{class:'orbital-layout'},v.station.map(([label,mark,count])=>
        h('div',{class:`orbital-module ${count?'active':''}`}, icon(mark),h('strong',{},count||'—'),h('span',{},label)))));
      if(v.gauges)before.push(h('div',{class:'frontier-gauges'},
        h('div',{class:'foundry-diagram',style:{'--heat':v.gauges[0][1]}},svg('<path class="pipe" d="M4 13H2V7h5m10 0h5v6h-3M8 5h8l2 3v9l-3 3H9l-3-3V8zM9 22h6M10 3h4"/><path class="core" d="M8 10h8v6l-2 2h-4l-2-2z"/><path d="M10 12v4m4-4v4"/>')),
        v.gauges.map(([label,value,band])=>
        h('div',{class:'frontier-gauge'},h('strong',{},label),
          h('div',{class:'frontier-meter',style:{'--reading':value*100+'%'}},
            band?h('span',{class:'frontier-band',style:{left:band[0]*100+'%',width:(band[1]-band[0])*100+'%'}}):null,
            h('i',{}))))));
      if(v.tracks)before.push(h('div',{class:'frontier-tracks'},v.tracks.map((track,index)=>
        h('div',{class:'frontier-track',dataset:{route:index,selected:String(track.selected)}},h('strong',{},track.color),
          h('div',{class:'rail-line'},track.trains.length?null:h('small',{},'Свободно'),...track.trains.map(([eta,wanted])=>h('span',{dataset:{route:wanted},title:'До прибытия: '+eta},eta)))))));
      if(v.ledger)before.push(h('ol',{class:'frontier-ledger'},v.ledger.map(([label,value])=>h('li',{},h('b',{},label),h('span',{},value)))));
      boards.replaceChildren(...before,...(v.boards|| (v.cells?[v]:[])).map(board),
        ...(v.selectors||[]).map(({action,index,label})=>h('button',{class:'btn ghost',onclick:()=>act(action,index)},label)));
      if(index>=0)boards.querySelectorAll('button')[index]?.focus({preventScroll:true});
      for(const button of tools.children){
        const action=button.dataset.action;
        button.disabled=Boolean(v.enabled&&!v.enabled.includes(action));
        if(v.targeted?.includes(action))button.setAttribute('aria-pressed',String((selected||v.targeted[0])===action));
      }
    }
  }
  function build() {
    notice=h('p',{class:'rb-game-status',role:'status'});
    metrics=h('dl',{class:'rb-metrics'});
    boards=h('div',{class:'rb-boards'});
    tools=h('div',{class:`rb-controls ${id==='echo_arena'?'rb-rhythm':''}`});
    const v=engine.view(game);
    if(v.canvas){
      const dpr=dprCap();
      canvas=h('canvas',{class:'rb-canvas',width:Math.round(v.w*dpr),height:Math.round(v.h*dpr),'aria-label':`Поле ${name}`});
      drawn=canvas.getContext('2d');
      drawn.scale(dpr,dpr);
    }
    if(gestureGame){
      touch=bindTouch(canvas,engine,()=>game.inner||game,act,revealField,paintTouch,()=>active&&!paused&&!ended&&!closing&&!shot);
      teaching=h('p',{class:'touch-coach'},endless&&REWORK_HINTS[id]||gestureGame[5]);
      const field=h('div',{class:'touch-field'},canvas,settings.hints?teaching:null);
      if(settings.scenery&&settings.quality!=='low')loadStageTexture(id,()=>{if(!closing&&!ended&&!flightStarted&&!shot)paintTouch();});
      const undo=engine.gesture==='swipe'?h('button',{class:'btn ghost',onclick:()=>act('undo')},'Отменить ход'):null;
      bank=endless?h('button',{class:'btn ghost',disabled:true,onclick:()=>act('bank')},'Завершить и сохранить'):null;
      polarityButton=engine.gesture==='magnet'?h('button',{class:'btn magnet-switch',type:'button',
        'aria-label':'Сменить полярность',onclick:flipPolarity},icon('magnet_rift'),'+ Плюс'):null;
      content.replaceChildren(notice,metrics,field,h('div',{class:'run-actions'},polarityButton,undo,bank));
      render(v);paintTouch();screen.focus();return;
    }
    for(const [action,label] of Object.entries(engine.actions)){
      if((v.selectors||v.targets)&&v.targeted?.includes(action))continue;
      const attrs={type:'button',class:'btn ghost',dataset:{action}};
      if(engine.realtime){
        attrs.onpointerdown=(event)=>{event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);if(id==='echo_arena'||id==='phase_courier')pulse|=BITS[action];if(id!=='echo_arena')held.set(event.pointerId,BITS[action]);};
        attrs.onpointerup=(event)=>held.delete(event.pointerId);
        attrs.onlostpointercapture=(event)=>held.delete(event.pointerId);
        attrs.onpointercancel=(event)=>held.delete(event.pointerId);
      } else attrs.onclick=()=>{if(v.targeted?.includes(action)){selected=action;render();}else act(action);};
      tools.append(h('button',attrs,names[action]&&id!=='echo_arena'?`${names[action]} ${label}`:label));
    }
    if(id==='echo_arena') {
      for(const key of ['left','down','up','right'])tools.append(tools.querySelector(`[data-action="${key}"]`));
    }
    if(id==='gravity_lab'){
      let origin;
      boards.onpointerdown=e=>{origin=[e.clientX,e.clientY];boards.setPointerCapture(e.pointerId);};
      boards.onpointercancel=()=>{origin=null;};
      boards.onpointerup=e=>{
        if(!origin)return;
        const x=e.clientX-origin[0],y=e.clientY-origin[1];origin=null;
        if(Math.max(Math.abs(x),Math.abs(y))>22)act(Math.abs(x)>Math.abs(y)?(x>0?'right':'left'):(y>0?'down':'up'));
      };
    }
    content.replaceChildren(notice,metrics,canvas||boards,tools);
    render(v);
    if(v.canvas){drawFunc(drawn,id,v,color,gestureGame?touchVisual():undefined);frame=requestAnimationFrame(loop);}
    if(!v.canvas)notice.setAttribute('aria-live','polite');else notice.setAttribute('aria-live','off');
    closeButton.blur();screen.tabIndex=-1;screen.focus();
  }
  function showResult(response) {
    if(closing)return;
    const failed=response.stats?.ending==='loss'||!response.won;
    const difficultyNames=['','Лёгкая','Обычная','Высокая'];
    const chosen=config?.difficulty||difficulty;
    const daily=config?.challengeDay;
    const headline=failed?'Поражение':response.personalBest?(daily?'Личный рекорд дня':'Личный рекорд'):endless?'Успешный забег':'Победа';
    const waves=response.stats?.waves;
    const highlights=Object.entries({cargo:'Груз',combo:'Лучшее комбо',scans:'Сканирования',relics:'Реликвии'})
      .filter(([key])=>response.stats?.[key]!==undefined);
    const shareStatus=h('p',{class:'result-share-status',role:'status'});
    const fallback=h('textarea',{class:'in',hidden:true,readonly:true,'aria-label':'Текст результата'});
    const share=h('button',{class:'btn ghost',onclick:async()=>{
      share.disabled=true;
      try{
        const text=[`DARK GAME · ${name}`,`${fmt(response.score)} очков · ${difficultyNames[chosen]}`,waves!==undefined?`Серии: ${waves}`:'',response.practice?'Тренировочный забег':''].filter(Boolean).join('\n');
        shareStatus.textContent=await shareText({text,url:state.me?.playLink||location.origin},fallback);
      }finally{share.disabled=false;}
    }},icon('share'),'Поделиться');
    content.replaceChildren(h('section',{class:'panel rb-result finish-card',dataset:{result:failed?'loss':'win'}},
      h('div',{class:'finish-hero'},h('img',{src:`/media/${id}.webp`,alt:''}),
        h('div',{class:'finish-caption'},h('span',{class:'finish-game'},icon(gameId),name),h('h2',{},headline))),
      h('div',{class:'finish-main'},h('div',{class:'finish-score'},h('strong',{class:'rb-result-score'},fmt(response.score)),h('span',{},'Очки')),
        h('dl',{class:'finish-stats'},h('div',{},h('dt',{},daily?'Режим':'Сложность'),h('dd',{},daily?'Забег дня':difficultyNames[chosen])),
          waves!==undefined?h('div',{},h('dt',{},'Серии'),h('dd',{},waves)):null,
          highlights.map(([key,label])=>h('div',{},h('dt',{},label),h('dd',{},response.stats[key])))),
        failed&&response.personalBest?h('p',{class:'finish-record'},icon('trophy'),'Новый личный рекорд'):null,
        h('div',{class:'result-payout'},response.practice?'Тренировка':`+${response.xp} EXP · +${response.tokens} DarkToken`),
        response.levelUp?h('p',{class:'rb-level-up'},`Новый уровень: ${response.level}`):null,
        (response.achievements||[]).map(a=>h('p',{},a.title)),
        h('div',{class:'finish-actions'},
          h('button',{class:'btn rebirth-primary',onclick:()=>{close();openGame(gameId,chosen,challengeDay);}},icon('play'),'Ещё раз'),
          share,h('button',{class:'btn ghost',onclick:()=>{close();window.dispatchEvent(new CustomEvent('dg:navigate',{detail:daily?'home':'games'}));}},daily?'К забегу дня':'К играм')),shareStatus,fallback)));
    content.querySelector('.finish-caption h2').tabIndex=-1;
    content.querySelector('.finish-caption h2').focus({preventScroll:true});
    haptic(failed?'light':'success');sfx(failed?'end':'win');
    if(session)refreshMe().catch(()=>{});
  }
  function finish() {
    if(ended||closing)return;
    cancelAnimationFrame(effectFrame);
    ended=true;pauseButton.classList.add('hidden');
    if(!session){
      showResult({...game.result,practice:true});
      return;
    }
    storePending(state.me.id,session,log);
    const save = async () => {
      if(busy||closing)return;busy=true;
      const status=h('p',{role:'status'},'Проверяем результат…');
      content.replaceChildren(status);
      try {
        await queue.catch(()=>{});
        const data=await api.post(`/games/${session}/action`,{type:'submit',log});
        forgetPending(session);
        showResult(data);
      } catch(error) {
        if([400,404,409,410,422].includes(error.status))forgetPending(session);
        if(closing)return;
        status.textContent=error.message;
        content.append(h('button',{class:'btn rebirth-primary',onclick:save},'Повторить отправку'));
      } finally {busy=false;}
    };
    save();
  }
  async function menu() {
    content.replaceChildren(h('p',{role:'status'},'Загрузка игры…'));
    engine=await getEngine(gameId);
    if(gestureGame){
      ({drawTouch:drawFunc}=await import('./touch-draw.mjs'));
      ({bindTouch}=await import('./touch-input.mjs'));
    } else if(engine.realtime)drawFunc=FRONTIER[id]?(await import('./frontier-draw.mjs')).drawFlight:(await import('./draw.mjs')).canvasDraw;
    if(closing)return;
    const info=state.me ? api.get(`/games/${gameId}/progress`).catch(()=>null) : null;
    if(closing)return;
    const choices=h('select',{id:'rb-difficulty','aria-label':'Сложность'},h('option',{value:1,selected:difficulty===1},'Лёгкая'),h('option',{value:2,selected:difficulty===2},'Обычная'),h('option',{value:3,selected:difficulty===3},'Высокая'));
    const levels=endless?null:h('select',{id:'rb-level'},Array.from({length:levelCount(id)},(_,i)=>
      h('option',{value:i+1,disabled:!guest&&i>0,selected:i===0},`Этап ${i+1}`)));
    const variants=VARIANTS[id]?h('select',{id:'rb-variant'},VARIANTS[id].map((title,i)=>h('option',{value:['scout','guardian','tech'][i]},title))):null;
    const modes=id==='circuit_architect'?h('select',{id:'rb-mode'},h('option',{value:'campaign'},'Кампания'),h('option',{value:'daily'},'Задача дня'),h('option',{value:'free'},'Свободная сборка')):null;
    const theme=['quantum_shift','glitch_dungeon'].includes(id)?h('input',{id:'rb-theme',type:'color',value:localStorage.getItem('dg-accent-'+id)||color,oninput:(e)=>{
      screen.style.setProperty('--game-accent',e.target.value);localStorage.setItem('dg-accent-'+id,e.target.value);
    }}):null;
    if(theme)screen.style.setProperty('--game-accent',theme.value);
    if(challengeDay)choices.disabled=true;
    const feedback=h('p',{class:'sub',role:'status'});
    async function start(practice){
      if(busy||closing)return;
      busy=true;go.disabled=true;sfx('light');
      try {
        mode=modes?.value||'campaign';
        const player=state.me?.id;
        if(!practice&&mode!=='free'&&player&&pendingResult(player)){
          const saved=await replayPending(player);
          if(closing)return;
          if(pendingResult(player))throw new Error('Подключись к сети и нажми «Начать» ещё раз, чтобы сохранить прошлый результат.');
          if(saved)refreshMe().catch(()=>{});
        }
        const values={difficulty:Number(choices.value),level:Number(levels?.value||1),variant:variants?.value||'scout',mode};
        const start=practice||mode==='free'?{ config:{...options(gameId,values),seed:String(Date.now()),revision:endless?ENDLESS_REVISION:3} }:await api.post('/games/start',{game:gameId,...values,...(challengeDay?{challengeDay}:{})});
        if(closing){if(start.sessionId)api.post(`/games/${start.sessionId}/action`,{type:'forfeit'}).catch(()=>{});return;}
        session=start.sessionId;config=start.config;game=engine.create(config);
        if(id==='neon_drift'&&config.ghost?.log)ghost={log:config.ghost.log,state:engine.create({...config,variant:config.ghost.variant})};
        active=true;pauseButton.classList.remove('hidden');
        build();
      } catch(error){feedback.textContent=error.message;go.disabled=false;}
      finally{busy=false;}
    }
    const go=h('button',{class:'btn rebirth-primary',onclick:()=>start(guest)},icon('play'),guest?'Начать тренировку':'Начать');
    const training=(!guest&&!challengeDay)?h('button',{class:'btn ghost',onclick:()=>start(true)},'Тренировка'):null;
    const record=h('p',{class:'sub'});
    info?.then(progress=>{
      if(!progress || closing || active)return;
      for(const entry of levels?.options||[])entry.disabled=Number(entry.value)>progress.unlocked;
      if(progress.best)record.textContent=`Рекорд: ${fmt(progress.best)} · Матчей: ${progress.plays}`;
    });
    content.replaceChildren(h('section',{class:'panel rb-menu'},
      h('img',{src:`/media/${id}.webp`,alt:'',class:'rb-menu-cover'}),
      h('div',{},h('span',{class:'game-genre'},genre),h('h2',{},name),h('p',{},challengeDay?'Забег дня на общей карте. Счёт попадёт в отдельный рейтинг.':description),
        h('p',{class:'game-briefing'},((endless&&REWORK_HINTS[id])||gestureGame?.[5])||({
          solar_sail:'Удерживай тягу, чтобы менять скорость. Перед стыковкой зажми тормоз или пробел.',
          phase_courier:'Стрелки влево и вправо сменяют полосу, пробел меняет фазу, стрелка вверх включает рывок.',
          prism_vault:'Нажимай на зеркала, чтобы повернуть их. Луч должен пройти через каждый ромб.',
          foundry_shift:'Отливка готова, когда температура в полосе заказа, а давление не выше 67%.',
          junction_9:'Выбери цвет пути. Отправка и ожидание двигают время на один такт.',
          tidal_atlas:'Стрелка течения сдвигает катер после хода. Якорь отменяет снос один раз.',
          echo_arena:'Нажимай дорожку, когда нота пересекает линию. Две ноты рядом нужно нажать одновременно.',
          glitch_dungeon:'Зачисти три яруса. Разведчик бьёт на расстоянии, страж ставит щит, инженер поражает несколько врагов. Способность восстанавливается на новом ярусе.',
          gravity_lab:'Смахни по полю или нажми стрелку. Сфера скользит до упора. Совмести её с кольцом выхода.',
          neon_drift:'Удерживай газ. В повороте зажми направление и дрифт. За ограждением машина теряет скорость.',
          void_survivor:'Корабль стреляет сам. Кнопка импульса отталкивает рой. Собери три кристалла, чтобы усилить корабль при активации.'
        })[id]||description),!FRONTIER[id]&&!gestureGame?h('p',{class:'sub'},engine.realtime?(id==='echo_arena'?'Клавиши D F J K или четыре кнопки.':'Стрелки, WASD или экранные кнопки. Пробел — действие.'):'Используй экранные кнопки. Направления также доступны на клавиатуре.'):null,
        h('div',{class:'rb-options'},
          h('label',{},'Сложность',choices),levels?h('label',{},'Уровень',levels):null,
          variants?h('label',{},id==='neon_drift'?'Машина':'Персонаж',variants):null,
          modes?h('label',{},'Режим',modes):null,theme?h('label',{},id==='glitch_dungeon'?'Цвет экипировки':'Цвет мира',theme):null),
        endless?h('p',{class:'run-note'},'Играй, пока держишься. После первой удачной серии можно сохранить результат.'):null,record,go,training,feedback)));
  }
  try { await menu(); }
  catch(error) { if(!closing)content.replaceChildren(h('p',{role:'alert'},error.message)); }
}
