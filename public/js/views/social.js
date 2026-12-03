import { h, avatar, toast, icon, fmt } from '../ui.js';
import { api } from '../api.js';
import { state, refreshMe } from '../state.js';
import { shareText } from '../share.js';

export async function social(root) {
  const referral=h('section',{class:'panel invite-panel','aria-label':'Приглашения'});
  const progress=h('div',{class:'invite-progress',role:'status'},'Загрузка приглашений…');
  const fallback=h('textarea',{class:'in',hidden:true,readonly:true,'aria-label':'Текст приглашения'});
  const inviteStatus=h('p',{class:'sub result-share-status',role:'status'});
  const sendLink=(text,url)=>async()=>{
    fallback.hidden=true;
    inviteStatus.textContent=await shareText({text,url},fallback);
  };
  const navigation=h('div',{class:'invite-actions'},
    h('button',{class:'btn ghost',onclick:()=>window.dispatchEvent(new CustomEvent('dg:navigate',{detail:'cooperative'}))},'Играть вместе'));
  if(state.me?.inviteLink){
    navigation.prepend(h('button',{class:'btn ghost',onclick:sendLink('Добавь меня в друзья в DARK GAME.',state.me.inviteLink)},icon('share'),'Ссылка для друзей'));
  }
  referral.append(h('div',{class:'invite-intro'},h('h2',{},'Приглашения'),
    h('p',{},'Получай DarkToken, когда новый игрок по твоей ссылке завершит свой первый рейтинговый забег с пройденной серией.')),
    progress,navigation,inviteStatus,fallback);
  async function loadReferrals(){
    try {
      const data=await api.get('/referrals');
      const claim=h('button',{class:'btn rebirth-primary',onclick:async()=>{
        claim.disabled=true;
        try{
          const {tokens}=await api.post('/referrals/claim');
          toast(tokens?`Получено ${fmt(tokens)} DarkToken`:'Все награды получены');
          await Promise.allSettled([loadReferrals(),refreshMe()]);
        }catch(error){toast(error.message,'err');claim.disabled=false;}
      }},icon('gift'),`Забрать ${fmt(data.ready*data.reward)} DT`);
      const counter=(label,value)=>h('div',{},h('dt',{},label),h('dd',{},fmt(value)));
      progress.replaceChildren(h('dl',{class:'invite-stats'},counter('Вступили',data.joined),
        counter('К получению',data.ready),counter('Получено',data.claimed)),
        h('div',{class:'invite-actions'},data.link?h('button',{class:'btn rebirth-primary',onclick:sendLink('Сыграй в DARK GAME по моей ссылке.',data.link)},icon('share'),'Пригласить друга'):h('p',{class:'sub'},'Ссылка доступна после подключения Telegram-бота.'),
          data.ready?claim:h('span',{class:'invite-reward'},icon('gift'),`+${fmt(data.reward)} DT за друга`)));
    }catch(error){
      progress.replaceChildren(h('p',{class:'sub'},error.message),h('button',{class:'btn ghost',onclick:loadReferrals},'Повторить'));
    }
  }
  const section=h('section',{class:'panel stack'});
  const requestBox=h('section',{class:'panel stack'});
  const blockBox=h('section',{class:'panel stack'});
  const code=h('input',{class:'in',placeholder:'Игровой ID или @username','aria-label':'Игровой ID или имя пользователя',maxlength:40});
  const found=h('div',{role:'status'});
  const form=h('form',{class:'social-search',onsubmit:async(event)=>{
    event.preventDefault();
    try { await api.post('/friends/add',{code:code.value}); found.textContent='Заявка отправлена';code.value=''; }
    catch(error){found.textContent=error.message;}
  }},code,h('button',{class:'btn ghost',type:'button',onclick:async()=>{
    try { const p=await api.get(`/friends/search?id=${encodeURIComponent(code.value)}`);found.textContent=`${p.name} · уровень ${p.level} · рейтинг ${p.rating}`;}
    catch(error){found.textContent=error.message;}
  }},'Найти'),h('button',{class:'btn rebirth-primary'},'Отправить заявку'));
  root.append(h('h1',{class:'page-title'},'Друзья'),referral,h('section',{class:'panel stack'},h('h2',{},'Найти игрока'),form,found),section,requestBox,blockBox);
  async function load() {
    try {
      const [friends,requests,blocks]=await Promise.all([api.get('/friends'),api.get('/friends/requests'),api.get('/blocks')]);
      section.replaceChildren(h('h2',{},'Друзья'),friends.length?friends.map((p)=>person(p,
        h('button',{class:'btn ghost',onclick:()=>change(()=>api.del(`/friends/${p.id}`))},'Удалить'),
        h('button',{class:'btn ghost',onclick:()=>change(()=>api.post(`/blocks/${p.id}`))},'Блокировать'))):h('p',{class:'sub'},'Пока никого нет.'));
      requestBox.replaceChildren(h('h2',{},'Входящие заявки'),requests.length?requests.map((p)=>person(p,
        h('button',{class:'btn ghost',onclick:()=>change(()=>api.post(`/friends/requests/${p.id}`,{accept:true}))},'Принять'),
        h('button',{class:'btn ghost',onclick:()=>change(()=>api.post(`/friends/requests/${p.id}`,{accept:false}))},'Отклонить'))):h('p',{class:'sub'},'Новых заявок нет.'));
      blockBox.replaceChildren(h('h2',{},'Блокировки'),blocks.map((p)=>person(p,
        h('button',{class:'btn ghost',onclick:()=>change(()=>api.del(`/blocks/${p.id}`))},'Снять блокировку'))));
    } catch(error){section.textContent=error.message;}
  }
  function person(p,...actions){
    return h('div',{class:'social-person'},avatar(p,37),h('div',{class:'grow'},h('b',{},p.name),
      h('p',{class:'sub'},[p.gameId,p.online?'в сети':null,p.level?`ур. ${p.level}`:null].filter(Boolean).join(' · '))),h('div',{class:'social-actions'},actions));
  }
  async function change(action){
    try { await action();await load(); } catch(error){toast(error.message,'err');}
  }
  await Promise.all([load(),loadReferrals()]);
}

export async function cooperative(root) {
  root.append(h('h1',{class:'page-title'},'Совместная игра'),h('p',{class:'sub'},'MIRROR WORLD · два игрока решают загадку на общем поле.'));
  const games=h('section',{class:'panel stack'});
  const actions=h('section',{class:'panel stack'});
  root.append(games,actions);
  const [friends,rooms]=await Promise.all([api.get('/friends'),api.get('/coop')]);
  const selected=h('select',{class:'in','aria-label':'Друг'},friends.map((p)=>h('option',{value:p.id},p.name)));
  const level=h('select',{class:'in','aria-label':'Биом'},['Стеклянный лес','Световая пещера','Зимняя станция','Тихий берег'].map((name,i)=>h('option',{value:i+1},name)));
  games.append(friends.length?h('div',{class:'social-actions'},selected,level,
    h('button',{class:'btn rebirth-primary',onclick:async()=>{
      try { await join((await api.post('/coop',{friend:selected.value,level:Number(level.value)})).id); }
      catch(error){toast(error.message,'err');}
    }},'Пригласить')):h('p',{class:'sub'},'Добавь друга, чтобы создать комнату.'));
  actions.append(h('h2',{},'Твои комнаты'),rooms.length?rooms.map((p)=>h('button',{class:'btn ghost',onclick:()=>join(p.id)},`${p.other_name} · ${p.status==='active'?'в игре':'приглашение'}`)):h('p',{class:'sub'},'Открытых комнат нет.'));
  let current=null,data=null,timer=0,busy=false;
  async function join(id){
    clearTimeout(timer);
    current=id;data=null;
    await poll(id);
  }
  async function poll(id){
    try {
      if(!root.isConnected||current!==id)return;
      const snapshot=await api.get(`/coop/${id}`);
      if(current===id&&(!data||data.version<=snapshot.version)){data=snapshot;render();}
      if(current===id&&['invited','active'].includes(snapshot.status))timer=setTimeout(()=>poll(id),1600);
    } catch(error){actions.textContent=error.message;}
  }
  async function send(action,direction){
    if(busy||!data)return;
    busy=true;
    try{data=await api.post(`/coop/${current}`,{action,direction,version:data.version});render();}
    catch(error){toast(error.message,'err');}
    finally{busy=false;}
  }
  function render(){
    const snapshot=data;
    const columns=snapshot.board.boards.map((board,index)=>{
      const cells=new Map(board.cells.map(([p,type])=>[p[1]*board.w+p[0],type]));
      return h('div',{},h('b',{},index===(snapshot.side==='a'?0:1)?'Твой мир':'Мир друга'),
        h('div',{class:'rb-board',style:{'--cols':board.w}},
          Array.from({length:board.w*board.h},(_,i)=>h('span',{class:`rb-cell ${cells.get(i)||'empty-cell'}`}))));
    });
    const text={ invited:'Ожидание приглашения',active:snapshot.board.status,won:'Оба героя достигли выходов',lost:'Ходы закончились',closed:'Комната закрыта' }[snapshot.status];
    actions.replaceChildren(h('h2',{},text),
      snapshot.status==='invited'&&snapshot.side==='b'?h('button',{class:'btn rebirth-primary',onclick:()=>send('accept')},'Принять приглашение'):null,
      snapshot.status==='active'?h('div',{class:'coop-boards'},columns):null,
      snapshot.status==='active'?h('div',{class:'rb-controls'},Object.entries({left:'Влево',up:'Вверх',down:'Вниз',right:'Вправо'}).map(([v,n])=>
        h('button',{class:'btn ghost',onclick:()=>send('move',v)},n))):null,
      ['invited','active'].includes(snapshot.status)?h('button',{class:'btn ghost',onclick:()=>send('close')},'Закрыть комнату'):null);
  }
}
