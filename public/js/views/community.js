import {api} from '../api.js';
import {fmt,h,icon,openSheet} from '../ui.js';
import {shareText} from '../share.js';
import {state} from '../state.js';
import {GAMES,SPOTLIGHT} from '../rebirth/catalog.mjs';

const nav=detail=>window.dispatchEvent(new CustomEvent('dg:navigate',{detail}));
const title=id=>GAMES[id]?.[0]||id;
async function play(id,slug){
  const {openGame}=await import('../rebirth/player.js');
  openGame(id,2,null,slug);
}

export async function showReplay(slug){
  const body=h('div',{class:'stack replay-sheet'},h('p',{role:'status'},'Загружаем повтор…'));
  openSheet(body);
  try{
    const {game,config,log}=await api.get('/result-shares/'+slug+'/replay');
    const {getEngine}=await import('../rebirth/engine.mjs');
    const engine=await getEngine(game), run=engine.create(config);
    const {foldBoard}=await import('../rebirth/foldline-ui.js');
    const {drawTouch}=await import('../rebirth/touch-draw.mjs');
    const field=h('div',{class:'replay-field'});
    const status=h('p',{role:'status'});
    const canvas=engine.realtime?h('canvas',{width:360,height:420}):null;
    const context=canvas?.getContext('2d');
    if(canvas)field.append(canvas);
    let step=0,tick=0,playing=false,timer;
    const advance=h('button',{class:'btn ghost',onclick:next},'Следующий ход');
    const auto=h('button',{class:'btn rebirth-primary',onclick:()=>{playing=!playing;sync();if(playing)next();else clearTimeout(timer);}},'Смотреть');
    const sync=()=>{auto.textContent=playing?'Пауза':'Смотреть';};
    function paint(){
      const view=engine.view(run);
      if(context)renderer.drawTouch(context,base,view,'#ffd39e',{reduced:true});
      else field.replaceChildren((renderer.signalBoard||renderer.foldBoard)(view,()=>{},{readOnly:true}));
      status.textContent=run.result?'Финиш · '+fmt(run.result.score)+' очк.':view.status;
    }
    function next(){
      if(!body.isConnected){clearTimeout(timer);return;}
      if(step>=log.length||run.result){stop();return;}
      const [action,value]=log[step];
      if(engine.realtime&&typeof action==='number'){
        for(let i=0;i<3&&step<log.length&&typeof log[step][0]==='number'&&!run.result;i++){
          engine.tick(run,log[step][0]);
          if(++tick===log[step][1]){tick=0;step++;}
        }
      }else{engine.act(run,action,value);step++;}
      paint();
      if(step>=log.length||run.result){stop();return;}
      if(playing)timer=setTimeout(next,engine.realtime?60:190);
    }
    function stop(){playing=false;auto.disabled=true;advance.disabled=true;sync();}
    body.replaceChildren(h('h2',{},title(game)+' · повтор'),field,status,h('div',{class:'row'},auto,engine.realtime?null:advance));
    paint();
  }catch(error){body.replaceChildren(h('p',{role:'alert'},error.message));}
}

export async function community(root){
  const body=h('div',{class:'community-columns'});
  root.append(h('div',{class:'community-head'},h('h1',{class:'page-title'},'Сообщество'),
    h('button',{class:'btn ghost',onclick:()=>nav('social')},icon('users'),'Друзья')),body);
  await load();
  async function load(){
    const data=await api.get('/community');
    if(!root.isConnected)return;
    const {club,route,feed,duels}=data;
    const backup=h('textarea',{class:'in',hidden:true,readonly:true,'aria-label':'Текст приглашения'});
    const status=h('p',{role:'status'});
    async function change(action){
      try{await action();await load();}catch(error){status.textContent=error.message;}
    }
    const form=(key,caption,button)=>{
      const input=h('input',{class:'in',type:'text',required:true,placeholder:caption,'aria-label':caption,maxlength:key==='name'?28:12});
      return h('form',{class:'club-form',onsubmit:event=>{
        event.preventDefault();change(()=>api.post('/community/club',{[key]:input.value}));
      }},input,h('button',{class:'btn ghost'},button));
    };
    const next=club?route[club.legs.length]:null;
    const clubPanel=h('section',{class:'panel club-panel'},h('h2',{},club?.name||'Клуб'),
      club?h('div',{class:'club-meta'},h('b',{},club.count+'/8 игроков'),h('code',{},club.code),
        h('button',{class:'btn ghost',onclick:async()=>{try{await navigator.clipboard.writeText(club.code);status.textContent='Код скопирован';}
          catch(_){status.textContent='Код: '+club.code;}}},'Копировать код'),
        h('button',{class:'btn ghost',onclick:async()=>{status.textContent=await shareText({text:'Присоединяйся к клубу '+club.name+' в DARK GAME. Код: '+club.code,url:state.me?.playLink},backup);}},'Пригласить')):h('p',{class:'sub'},'Собери команду из 3–8 игроков и передавайте маршрут друг другу.'),
      club?null:form('name','Название клуба','Создать'),club?null:form('code','Код приглашения','Вступить'),
      h('h3',{},'Маршрут недели'),
      h('ol',{class:'club-route'},...route.map((id,i)=>h('li',{dataset:{status:club?.legs[i]?'done':next===id?'next':'locked'}},
        icon(id),h('span',{},title(id)),h('small',{},club?.legs[i]?(club.legs[i].mine?'Твой этап':'Пройдено'):next===id?'Следующий':'Этап '+(i+1))))),
      club&&next&&club.count>=3&&!club.legs.some(leg=>leg.mine)?h('button',{class:'btn rebirth-primary',onclick:()=>play(next)},'Продолжить эстафету'):null,
      club&&!next?h('p',{class:'club-complete'},icon('check'),'Маршрут пройден'):null,
      club?h('button',{class:'btn ghost',onclick:()=>change(()=>api.del('/community/club'))},'Покинуть клуб'):null,status,backup);
    const posts=h('section',{class:'panel community-feed'},h('h2',{},'Лента друзей'),
      feed.length?feed.map(item=>h('article',{class:'friend-result'},icon(item.game),h('div',{},h('b',{},item.name||'Игрок'),
        h('p',{},title(item.game)+' · '+fmt(item.score)+' очк.'),item.duel?h('small',{},'Результат вызова'):null),
        h('div',{class:'friend-result-actions'},SPOTLIGHT.includes(item.game)?h('button',{class:'btn ghost',onclick:()=>play(item.game,item.slug)},'Побить'):null,
          item.replay?h('button',{class:'btn ghost',onclick:()=>showReplay(item.slug)},'Посмотреть повтор'):null,
          h('a',{href:'/result/'+item.slug,target:'_blank',rel:'noopener'},'Карточка')))):
        h('p',{class:'sub'},'Здесь появятся карточки, которыми поделились друзья.'));
    const history=new Map();
    for(const result of duels){
      const entry=history.get(result.opponent)||{name:result.name||'Игрок',wins:0,losses:0,ties:0,matches:[]};
      const delta=(result.score-result.target)*(result.mine?1:-1);
      entry[delta>0?'wins':delta<0?'losses':'ties']++;
      entry.matches.push(result);
      history.set(result.opponent,entry);
    }
    const rivalries=h('section',{class:'panel community-feed'},h('h2',{},'История дуэлей'),
      history.size?[...history.values()].map(item=>h('details',{class:'rivalry'},
        h('summary',{},item.name+' · '+item.wins+' : '+item.losses+(item.ties?' · ничьих '+item.ties:'')),
        ...item.matches.map(row=>h('div',{class:'rivalry-row'},h('span',{},title(row.game)+' · '+fmt(row.mine?row.score:row.target)+' : '+fmt(row.mine?row.target:row.score)),
          h('button',{class:'btn ghost',onclick:()=>play(row.game,row.slug)},'На ту же карту'))))):
        h('p',{class:'sub'},'Отправь карточку с вызовом, чтобы начать серию дуэлей.'));
    body.replaceChildren(clubPanel,h('div',{class:'stack'},posts,rivalries));
  }
}

export async function editShowcase(){
  const data=await api.get('/community/showcase');
  const message=h('p',{role:'status'});
  const picker=(name,caption,items)=>h('label',{},caption,h('select',{class:'in',name},
    h('option',{value:''},'Не выбрано'),...items.map(([value,text])=>h('option',{value,selected:value===data.current[name]},text))));
  const rows=list=>list.map(item=>[item.slug,title(item.game)+' · '+fmt(item.score)]);
  const form=h('form',{class:'stack',onsubmit:async event=>{
    event.preventDefault();
    const values=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,value||null]));
    try{await api.post('/community/showcase',values);message.textContent='Витрина сохранена';}
    catch(error){message.textContent=error.message;}
  }},h('h2',{},'Витрина профиля'),h('p',{class:'sub'},'Выбери карточки из сохранённых результатов и предмет из коллекции.'),
    picker('replay','Любимый повтор',rows(data.choices.filter(item=>item.replay))),
    picker('record','Рекорд для вызова',rows(data.choices.filter(item=>SPOTLIGHT.includes(item.game)))),
    picker('trophy','Трофей',data.trophies.map(item=>[item.id,item.name])),h('button',{class:'btn rebirth-primary'},'Сохранить витрину'),message);
  openSheet(form);
}

export function showcaseView(data){
  if(!data||!data.replay&&!data.record&&!data.trophy)return null;
  return h('section',{class:'panel stack'},h('h3',{},'Витрина'),
    data.trophy?h('p',{},icon('gift'),data.trophy):null,
    data.replay?h('button',{class:'btn ghost',onclick:()=>showReplay(data.replay)},'Любимый повтор'):null,
    data.record?h('a',{href:'/result/'+data.record,target:'_blank',rel:'noopener'},'Рекорд для вызова'):null);
}
