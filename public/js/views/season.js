import {previewItem} from './item-preview.js';
import {api} from '../api.js';
import {bar,fmt,h,haptic,icon} from '../ui.js';
import {refreshMe} from '../state.js';
import {sfx,settings} from '../settings.js';
import {studioPigment} from '../rebirth/cosmetic-palette.mjs';

const date=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short'});
const rewardIcons={avatar:'user',frame:'target',background:'orbit',title:'trophy',theme:'orbit',collection:'rift',skin:'comet_relay',effect:'pulse'};
const moveTo=(node)=>node?.scrollIntoView({
  behavior:settings.effects&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant',block:'start',
});
const dates=(season)=>date.format(new Date(season.starts_at))+' — '+date.format(new Date(season.ends_at));
const status=(reward,level)=>reward.claimed?'claimed':reward.tier<=level?'ready':'locked';
const stateLabels={claimed:'Получено',ready:'Доступно',locked:'Закрыто'};

export async function seasonView(root){
  root.classList.add('pass-page');
  const holder=h('div',{class:'pass-content'},h('p',{class:'sub',role:'status'},'Загружаем пропуск…'));
  root.append(h('h1',{class:'page-title'},'Сезонный пропуск'),holder);
  await load();

  async function load(){
    try{
      const data=await api.get('/season');
      if(!root.isConnected)return;
      render(data);
    }catch(error){
      holder.replaceChildren(h('section',{class:'panel stack'},h('p',{role:'alert'},error.message),
        h('button',{class:'btn ghost',onclick:load},'Повторить')));
    }
  }

  function render({active,progress,rewards,history}){
    const archive=history?.length?h('details',{class:'panel pass-archive'},h('summary',{},'Прошедшие сезоны'),
      h('ul',{},history.map(item=>h('li',{},h('b',{},item.name),h('span',{class:'sub'},dates(item)))))):null;
    const art=h('img',{src:'/media/season-station.webp',alt:'',decoding:'async',fetchpriority:'high'});
    if(!active){
      holder.replaceChildren(h('section',{class:'pass-hero pass-no-season'},art,h('div',{class:'pass-intro'},
        h('h2',{},'Между сезонами'),h('p',{},'Здесь появятся награды, когда откроется новый пропуск.'))),archive);
      return;
    }
    const message=h('p',{class:'pass-message',role:'status',tabindex:-1});
    const available=h('span',{class:'pass-ready-count'});
    const progressLine=h('div',{class:'pass-meter',role:'progressbar','aria-label':'Прогресс сезона',
      'aria-valuemin':'0','aria-valuemax':'5000','aria-valuenow':progress.xp},bar(progress.xp/50));
    const remaining=progress.level<50?(progress.level+1)*100-progress.xp:0;
    const claimAll=h('button',{class:'btn rebirth-primary',onclick:()=>claim(null,claimAll)},icon('gift'),'Забрать всё');
    const nextTier=Math.min(50,progress.level+1);
    const currentPage=Math.ceil(nextTier/10);
    const jump=h('button',{class:'btn ghost',onclick:()=>moveTo(root.querySelector('#pass-level-'+nextTier))},
      icon('target'),progress.level>=50?'К финалу':'К моему уровню');
    const track=h('div',{class:'pass-track'});
    const nodes=new Map();
    let busy=false;
    const spotlight=rewards.filter(reward=>reward.item&&!reward.claimed).at(0)||rewards.at(-1);
    const hero=h('section',{class:'pass-hero'},art,h('div',{class:'pass-intro'},
      h('p',{class:'pass-dates'},icon('orbit'),dates(active)),h('h2',{},active.name),
      h('p',{class:'pass-description'},active.description)),
      h('div',{class:'pass-dashboard'},
        h('div',{class:'pass-level'},h('strong',{},fmt(progress.level)),h('span',{},'/ 50 уровней')),
        h('div',{class:'pass-progress'},h('div',{},h('b',{},fmt(progress.xp)+' EXP сезона'),
          h('small',{},remaining?'До следующего · '+fmt(remaining)+' EXP':'Все уровни открыты')),progressLine),
        available));
    const chapters=h('nav',{class:'pass-chapters','aria-label':'Уровни пропуска'},
      Array.from({length:5},(_,i)=>h('button',{class:'btn ghost',dataset:{current:String(i+1===currentPage)},
        onclick:()=>moveTo(root.querySelector('#pass-chapter-'+(i+1)))},`${i*10+1}–${i*10+10}`)));
    holder.replaceChildren(hero,spotlight?h('aside',{class:'pass-preview'},
      h('div',{class:'pass-reward-mark'},icon(rewardIcons[spotlight.item?.type]||'gift')),
      h('div',{},h('h2',{},spotlight.tier===50?'Награда финала':'Ближайшая коллекционная награда'),
        h('strong',{},spotlight.name),h('p',{class:'sub'},'Уровень '+spotlight.tier)),
      h('button',{class:'btn ghost',onclick:()=>moveTo(root.querySelector('#pass-level-'+spotlight.tier))},'Посмотреть')):null,
      h('div',{class:'pass-controls'},h('h2',{},'Награды'),h('div',{class:'pass-actions'},jump,claimAll),chapters,message),track,archive);
    for(let start=1;start<=50;start+=10){
      const section=h('section',{class:'pass-chapter',id:'pass-chapter-'+Math.ceil(start/10)},
        h('h3',{},`Уровни ${start}–${start+9}`));
      const grid=h('div',{class:'pass-grid'});
      section.append(grid);track.append(section);
      for(const reward of rewards.filter(row=>row.tier>=start&&row.tier<start+10)){
        const mark=rewardIcons[reward.item?.type]||(reward.tokens?'gift':'pulse');
        const pigment=studioPigment(reward.item?.id,reward.item?.type);
        const tile=h('article',{class:'season-tile pass-tile',id:'pass-level-'+reward.tier,
          dataset:{milestone:String(Boolean(reward.item)),status:status(reward,progress.level)}},
          h('div',{class:'pass-tier'},h('span',{},'Уровень'),h('b',{},reward.tier)),
          h('div',{class:'pass-reward-mark',style:pigment?{'--prize-tone':pigment[1]}:null},icon(mark)),
          h('div',{class:'pass-reward-name'},reward.name));
        const button=h('button',{class:'btn ghost',onclick:()=>claim(reward.tier,button)});
        if(reward.item)tile.append(h('button',{class:'btn ghost',onclick:()=>previewItem({...reward.item,name:reward.name})},'Предпросмотр'));
        tile.append(button);grid.append(tile);nodes.set(reward.tier,{tile,button});
      }
    }
    sync();

    function sync(){
      const count=rewards.filter(row=>status(row,progress.level)==='ready').length;
      available.textContent=count?fmt(count)+' к получению':`${rewards.filter(row=>row.claimed).length} / ${rewards.length} получено`;
      claimAll.disabled=busy||!count;
      for(const reward of rewards){
        const {tile,button}=nodes.get(reward.tier);
        const current=status(reward,progress.level);
        tile.dataset.status=current;
        button.disabled=busy||current!=='ready';
        button.replaceChildren(icon(current==='claimed'?'check':current==='locked'?'cipher':'gift'),
          current==='ready'?'Забрать':stateLabels[current]);
        button.setAttribute('aria-label',(current==='ready'?'Забрать':stateLabels[current])+' · уровень '+reward.tier);
      }
    }

    async function claim(tier,source){
      if(busy)return;
      busy=true;sync();message.textContent='Получаем награды…';
      try{
        const seasonId=String(active.id);
        const data=tier?await api.post('/season/claim',{tier,seasonId}):
          await api.post('/season/claim-all',{seasonId});
        const collected=tier?[tier]:data.tiers;
        for(const row of rewards)if(collected.includes(row.tier))row.claimed=true;
        message.textContent=collected.length?'Получено наград · '+fmt(collected.length):'Все доступные награды уже получены';
        if(collected.length){
          haptic('success');sfx('win');
          for(const tier of collected.slice(0,8))nodes.get(tier)?.tile.classList.add('pass-claimed-now');
        }
        refreshMe().catch(()=>{});
      }catch(error){
        message.replaceChildren(error.message,document.createTextNode(' '),
          h('button',{class:'text-button',onclick:load},'Обновить пропуск'));
      }finally{
        busy=false;sync();
        if(source.isConnected)(source.disabled?message:source).focus({preventScroll:true});
      }
    }
  }
}
