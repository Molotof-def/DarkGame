import { h, toast, fmt } from '../ui.js';
import { api } from '../api.js';
import { GAMES } from '../rebirth/catalog.mjs';
import { refreshMe, state } from '../state.js';

export function form(action, fields, label) {
  const notice=h('p',{class:'sub',role:'status'});
  const submit=h('button',{class:'btn rebirth-primary'},label);
  const el=h('form',{class:'platform-form',onsubmit:async(event)=>{
    event.preventDefault();submit.disabled=true;
    try{const values=Object.fromEntries(new FormData(el)); const result=await action(values);notice.textContent=typeof result==='string'?result:'Сохранено'; }
    catch(error){notice.textContent=error.message;}finally{submit.disabled=false;}
  }},fields.map(([id,text,type,extras={}])=>{
    const field=Array.isArray(type)?h('select',{name:id,class:'in','aria-label':text,...extras},type.map(([value,name])=>h('option',{value},name))):
      type==='textarea'?h('textarea',{name:id,class:'in','aria-label':text,rows:3,...extras}):h('input',{name:id,class:'in','aria-label':text,type,...extras});
    return h('label',{},text,field);
  }),submit,notice);
  return el;
}

export async function platformAccount(root) {
  root.append(h('h1',{class:'page-title'},'Настройки аккаунта'));
  const box=h('section',{class:'panel stack'}),feedback=h('section',{class:'panel stack'});
  const data=await api.get('/account/preferences');
  const pref=form(async(values)=>{
    const x=await api.post('/account/preferences',{...values,favoriteGame:values.favoriteGame||null});
    document.documentElement.dataset.theme=x.theme;
    await refreshMe();return 'Настройки сохранены';
  },[
    ['privacy','Видимость активности',[['public','Все игроки'],['friends','Только друзья'],['hidden','Скрыт профиль и статус']]],
    ['theme','Тема',[['rebirth','REBIRTH'],['ice','Лёд'],['ember','Уголь'],...(!['rebirth','ice','ember'].includes(data.theme)?[[data.theme,'Текущая тема']]:[])]],
    ['favoriteGame','Любимая игра',[['','Не выбрана'],...Object.entries(GAMES).map(([id,v])=>[id,v[0]])]],
  ],'Сохранить');
  pref.elements.privacy.value=data.privacy;pref.elements.theme.value=data.theme;pref.elements.favoriteGame.value=data.favoriteGame||'';
  box.append(h('h2',{},'Приватность и оформление'),pref);
  feedback.append(h('h2',{},'Обратная связь'),form(async(v)=>{await api.post('/feedback',v);return 'Спасибо, сообщение отправлено';},[
    ['message','Что можно улучшить?','textarea',{required:true,minlength:5,maxlength:1500}],
  ],'Отправить'));
  root.append(box,feedback);
}
export function promo(root) {
  root.append(h('h1',{class:'page-title'},'Промокод'),
    h('section',{class:'panel'},form(async(v)=>{
      const r=await api.post('/promo/redeem',v);await refreshMe();return `Получено: ${r.reward}`;
    },[['code','Код','text',{required:true,maxlength:32,autocomplete:'off'}]],'Активировать')));
}
export async function collection(root) {
  root.append(h('h1',{class:'page-title'},'Коллекция'));
  const {items,planets,finds}=await api.get('/collection');
  const types={avatar:'Аватар',frame:'Рамка',background:'Фон',title:'Титул',theme:'Тема',collection:'Коллекция',effect:'Эффект',skin:'Облик'};
  root.append(h('section',{class:'panel stack'},h('h2',{},'Предметы'),items.length?items.map((i)=>h('p',{},`${types[i.item_type]||'Предмет'} · ${i.item_id}${i.equipped?' · экипирован':''}`)):h('p',{class:'sub'},'Предметов пока нет.')),
    h('section',{class:'panel stack'},h('h2',{},'Находки ABYSS EXPLORER'),finds.length?finds.map((i)=>h('p',{},i)):h('p',{class:'sub'},'Артефактов пока нет.')),
    h('section',{class:'panel stack'},h('h2',{},'Миры TERRA FORGE'),planets.length?h('div',{class:'season-grid'},planets.map((planet)=>h('div',{},h('p',{class:'sub'},new Date(planet.played_at).toLocaleDateString('ru-RU')),
      h('div',{class:'rb-board',style:{'--cols':7}},planet.tiles.map((t)=>h('span',{class:`rb-cell ${t.river||t.height===0?'water':t.forest?'forest':`land${t.height}`}`}))))))
      :h('p',{class:'sub'},'Сохранённых миров пока нет.')));
}

export async function newsView(root) {
  const {items}=await api.get('/news');
  root.append(h('h1',{class:'page-title'},'Новости и события'),
    ...items.map((item)=>h('article',{class:'panel stack'},h('h2',{},item.title),h('p',{},item.body),
      h('p',{class:'sub'},`${item.kind==='event'?'Событие':'Новость'} · ${new Date(item.starts_at).toLocaleDateString('ru-RU')}${item.ends_at?` — ${new Date(item.ends_at).toLocaleDateString('ru-RU')}`:''}`))));
  if(!items.length)root.append(h('p',{class:'sub'},'Публикаций пока нет.'));
}

export async function mail(root) {
  const box=h('section',{class:'panel stack'});
  root.append(h('h1',{class:'page-title'},'Игровая почта'),box);
  async function load(){
    const items=await api.get('/mail');
    box.replaceChildren(...(items.length?items.map((item)=>h('article',{class:'panel stack'},
      h('h2',{},item.title),h('p',{},item.body),h('small',{class:'sub'},new Date(item.created_at).toLocaleString('ru-RU'))))
      :[h('p',{class:'sub'},'Новых писем пока нет.')]));
    box.prepend(h('button',{class:'btn ghost',disabled:items.every((item)=>item.read),onclick:async()=>{
      try{await api.post('/mail/read');await load();await refreshMe();}
      catch(error){toast(error.message,'err');}
    }},'Отметить прочитанным'));
  }
  await load();
}

const rewardFields=[
  ['tokens','DarkToken','number',{min:0}],['xp','EXP','number',{min:0}],['seasonXp','EXP сезона','number',{min:0}],
  ['itemType','Тип предмета',[['','Без предмета'],['avatar','Аватар'],['frame','Рамка'],['background','Фон'],['title','Титул'],['theme','Тема'],['collection','Коллекция'],['effect','Эффект'],['skin','Облик']]],
  ['itemId','ID предмета','text'],
];
const reward=(v)=>({tokens:Number(v.tokens||0),xp:Number(v.xp||0),seasonXp:Number(v.seasonXp||0),...(v.itemType?{item:{id:v.itemId,type:v.itemType}}:{})});
function date(value){return value?new Date(value).toISOString():undefined;}
const adminPost=(path,payload)=>api.post('/admin'+path,payload);

export async function platformAdmin(root) {
  if(!state.me.isAdmin) return;
  const switches=h('section',{class:'panel stack'},h('h2',{},'Доступ к играм'));
  const errands=h('section',{class:'panel stack'},h('h2',{},'Обратная связь и ошибки'));
  const wrap=(title,...nodes)=>h('section',{class:'panel stack'},h('h2',{},title),...nodes);
  const rewardEdit=form(async(v)=>adminPost(`/seasons/${encodeURIComponent(v.seasonId)}/reward`,{tier:Number(v.tier),reward:reward(v)}),[
    ['seasonId','ID сезона','text',{required:true}],['tier','Уровень','number',{required:true,min:1,max:50}],...rewardFields.filter(([id])=>id!=='seasonXp'),
  ],'Задать награду');
  const sections=[wrap('Промокоды',form((v)=>adminPost('/promos',{
    code:v.code,expiresAt:date(v.expiresAt),maxUses:Number(v.maxUses||1),minLevel:Number(v.minLevel||1),onlyPlayer:v.onlyPlayer||null,reward:reward(v),
  }),[['code','Код','text',{required:true,maxlength:32}],['expiresAt','Действует до','datetime-local',{required:true}],
    ['maxUses','Активаций','number',{min:1,value:1}],['minLevel','Мин. уровень','number',{min:1,max:200,value:1}],
    ['onlyPlayer','Telegram ID игрока (если нужен)','text'],...rewardFields],'Создать промокод')),
    wrap('Сезоны',form(async(v)=>{const r=await adminPost('/seasons',{name:v.name,description:v.description,startsAt:date(v.startsAt)});return `Создан сезон №${r.id}`;},[
      ['name','Название','text',{required:true}],['description','Описание','textarea',{required:true}],['startsAt','Дата начала','datetime-local',{required:true}],
    ],'Создать сезон'),rewardEdit),
    wrap('Новости и события',form((v)=>adminPost('/news',{title:v.title,body:v.body,kind:v.kind,startsAt:date(v.startsAt),endsAt:date(v.endsAt)}),[
      ['title','Заголовок','text',{required:true,maxlength:80}],['body','Текст','textarea',{required:true,maxlength:1000}],
      ['kind','Тип',[['news','Новость'],['event','Событие']]],['startsAt','Начало','datetime-local'],['endsAt','Конец','datetime-local'],
    ],'Опубликовать')),
    wrap('Задания',form((v)=>adminPost('/missions',{...v,startsAt:date(v.startsAt),endsAt:date(v.endsAt),
      target:Number(v.target),tokens:Number(v.tokens||0),xp:Number(v.xp||0)}),[
        ['title','Название','text',{required:true}],['description','Описание','textarea',{required:true}],
        ['type','Период',[['daily','Ежедневное'],['weekly','Еженедельное']]],
        ['metric','Действие',[['games','Матчи'],['wins','Победы'],['score_sum','Набранные очки'],['daily_claims','Дневные награды'],
          ...Object.entries(GAMES).flatMap(([id,entry])=>[['plays_'+id,entry[0]+' · матчи'],['wins_'+id,entry[0]+' · победы']])]],
        ['target','Цель','number',{required:true,min:1,max:100000}],['tokens','DarkToken','number',{min:0,max:1000}],
        ['xp','EXP','number',{min:0,max:1000}],['startsAt','Начинается','datetime-local',{required:true}],['endsAt','Заканчивается','datetime-local',{required:true}],
      ],'Добавить задание')),
    wrap('Выдача предмета',form((v)=>adminPost(`/players/${encodeURIComponent(v.player)}/item`,{item:{id:v.itemId,type:v.itemType},reason:v.reason}),[
      ['player','Telegram ID','text',{required:true}],...rewardFields.slice(-2),['reason','Причина','text',{required:true}],
    ],'Выдать'))];
  root.append(...sections,switches,errands);
  const results=await Promise.allSettled([api.get('/admin/switches'),api.get('/admin/feedback'),api.get('/admin/errors'),api.get('/admin/seasons'),api.get('/admin/missions'),api.get('/admin/promos')]);
  const [toggle,feedback,errors,seasons,missions,promos]=results;
  if(toggle.status==='fulfilled')switches.append(h('div',{class:'season-grid'},toggle.value.map((x)=>{
    const btn=h('button',{class:'btn ghost',type:'button',onclick:async()=>{
      try{await adminPost(`/switches/${x.id}`,{enabled:!x.enabled});x.enabled=!x.enabled;paint();}
      catch(error){toast(error.message,'err');}
    }});
    const paint=()=>{btn.textContent=`${x.name} · ${x.enabled?'вкл.':'выкл.'}`;btn.setAttribute('aria-pressed',String(x.enabled));};paint();return btn;
  })));
  if(feedback.status==='fulfilled')errands.append(h('h3',{},'Сообщения'),...feedback.value.map((x)=>h('p',{},`Игрок ${x.telegram_id}: ${x.message}`)));
  if(errors.status==='fulfilled')errands.append(h('h3',{},'Ошибки'),...errors.value.map((x)=>h('p',{},`${x.method} · ${x.status} · ${x.code||'сервер'} · ${new Date(x.created_at).toLocaleString('ru-RU')}`)));
  if(missions.status==='fulfilled')sections[3].append(...missions.value.map((m)=>h('div',{class:'row between'},
    h('p',{},m.title),h('button',{class:'btn ghost',onclick:async(e)=>{
      const button=e.currentTarget;
      try{await adminPost(`/missions/${m.id}/enabled`,{enabled:!m.enabled});m.enabled=!m.enabled;button.textContent=m.enabled?'Отключить':'Включить';}
      catch(error){toast(error.message,'err');}
    }},m.enabled?'Отключить':'Включить'))));
  if(promos.status==='fulfilled')sections[0].append(...promos.value.map((p)=>h('p',{class:'sub'},`${p.code} · ${p.used}/${p.max_uses}`)));
  if(seasons.status==='fulfilled'&&seasons.value.length)sections[1].append(h('p',{class:'sub'},seasons.value.map((s)=>`№${s.id} ${s.name}`).join(' · ')));
}
