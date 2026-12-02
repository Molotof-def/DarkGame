import { directions, random, inside, same, move, outcome, range } from './tools.mjs';

const classes = { scout:[8,3], guardian:[12,2], tech:[9,4] };
export const actions = { up:'Вверх', left:'Влево', down:'Вниз', right:'Вправо', skill:'Способность',heal:'Аптечка',leave:'Выйти из тайника' };
export function create({seed,difficulty,level,variant,revision}) {
  const r=random(seed),[hp,power]=classes[variant]||classes.scout;
  const w=9,h=7;
  const rooms=range(3).map((floor)=>{
    const tiles=range(w*h).map((i)=>[i%w,Math.floor(i/w)]).filter(([x,y])=>x>0&&y>0&&x<w-1&&y<h-1);
    const pick=()=>tiles.splice(Math.floor(r(tiles.length)),1)[0];
    return { walls:range(7).map(pick), items:range(8).map((_,i)=>({p:pick(),kind:['blade','kit','armor','relic','secret','kit','skill','event'][i],outcome:Math.floor(r(3))})),
      enemies:range(3+floor).map((_,i)=>({p:pick(),kind:i===0?'boss':'beast',hp:i===0?5+floor*2+difficulty:2+floor+difficulty})),exit:[w-1,h-1] };
  });
  return { w,h,rooms,revision,variant,charge:1,guard:0,floor:0,pos:[0,0],hp,maxHp:hp,power,armor:0,kits:1,defeated:0,finds:0,turn:0,message:'Найди выход из первого яруса',level,difficulty };
}
export function act(s,a) {
  const room=s.secret?.room||s.rooms[s.floor];
  if(a==='leave'&&s.secret){s.pos=s.secret.ret;s.secret=null;s.message='Возвращение на основной ярус';}
  else if(a==='skill' && s.revision>=3 && s.charge) {
    if(s.variant==='guardian'){
      s.guard=3;
      s.message='Щит поглотит следующий ответный удар';
    } else {
      const field=room.enemies.filter(foe=>Math.abs(foe.p[0]-s.pos[0])+Math.abs(foe.p[1]-s.pos[1])<=2);
      if(!field.length)return false;
      const targets=s.variant==='tech'?field:field.slice(0,1);
      for(const enemy of targets){
        enemy.hp-=s.variant==='tech'?2:5;
        if(enemy.hp<=0){room.enemies.splice(room.enemies.indexOf(enemy),1);s.defeated++;}
      }
      s.message=s.variant==='tech'?'Разряд прошёл по ближайшим целям':'Ближайшая цель получила мощный удар';
    }
    s.charge--;
  }
  else if(a==='heal' && s.kits && s.hp<s.maxHp){s.kits--;s.hp=Math.min(s.maxHp,s.hp+5);}
  else if(Object.hasOwn(directions,a)) {
    const p=move(s.pos,directions[a]);
    if(!inside(p,s.w,s.h)||room.walls.some((q)=>same(p,q)))return false;
    const foe=room.enemies.find((e)=>same(e.p,p));
    if(foe){
      foe.hp-=s.power;
      if(foe.hp<=0){room.enemies.splice(room.enemies.indexOf(foe),1);s.defeated++;s.message=foe.kind==='boss'?'Хранитель побеждён':'Существо побеждено';}
      else {s.hp-=Math.max(0,Math.max(1,(foe.kind==='boss'?3:2)-s.armor)-s.guard);s.guard=0;s.message='Ответный удар';}
    } else {
      s.pos=p;
      const item=room.items.find((i)=>same(i.p,p));
      if(item){
        room.items.splice(room.items.indexOf(item),1);s.finds++;
        if(item.kind==='blade'||item.kind==='skill'){s.power++;s.message='Урон увеличен';}
        if(item.kind==='armor'){s.armor++;s.message='Броня усилена';}
        if(item.kind==='kit'){s.kits++;s.message='Найдена аптечка';}
        if(item.kind==='relic'){s.maxHp+=2;s.hp+=2;s.message='Найден артефакт';}
        if(item.kind==='event'){
          if(item.outcome===0){s.hp=Math.min(s.maxHp,s.hp+3);s.message='Станция регенерации восстановила здоровье';}
          else if(item.outcome===1){s.kits++;s.message='Дрон оставил аптечку';}
          else{s.power++;s.message='Терминал усилил экипировку';}
        }
        if(item.kind==='secret'){
          const ret=s.pos;
          const chamber={
            walls:range(s.w*s.h).map((i)=>[i%s.w,Math.floor(i/s.w)]).filter(([x,y])=>x<1||x>4||y<1||y>4),
            items:[{p:[4,4],kind:'relic'},{p:[1,4],kind:'kit'}],
            enemies:[{p:[3,3],kind:'beast',hp:3+s.difficulty}],exit:[1,1],
          };
          s.pos=[1,1];s.secret={ret,room:chamber};s.message='Открыта тайная камера';
        }
      }
    }
  } else return false;
  s.turn++;
  if(s.hp<=0||s.turn>=150)outcome(s,false,s.defeated*75+s.finds*33,{ level:s.level, defeated:s.defeated,floor:s.floor+1 });
  if(s.secret && room===s.secret.room&&same(s.pos,room.exit)){s.pos=s.secret.ret;s.secret=null;s.message='Возвращение на основной ярус';}
  else if(!s.secret && room===s.rooms[s.floor]&&same(s.pos,room.exit)){
    if(room.enemies.some((e)=>e.kind==='boss'))s.message='Выход охраняет босс';
    else if(s.floor===2)outcome(s,true,950+s.defeated*45+s.finds*30,{ level:s.level, defeated:s.defeated,floor:3 });
    else {s.floor++;s.charge=1;s.pos=[0,0];s.hp=Math.min(s.maxHp,s.hp+3);s.message='Следующий ярус';}
  }
  return true;
}
export function view(s) {
  const room=s.secret?.room||s.rooms[s.floor];
  return { w:s.w,h:s.h,status:`${s.secret?'Тайная камера':`Ярус ${s.floor+1}/3`} · ${s.message}`,
    enabled:[...Object.keys(directions),...(s.hp<s.maxHp&&s.kits?['heal']:[]),...(s.secret?['leave']:[]),...(s.revision>=3&&s.charge?['skill']:[])],metrics:[['Здоровье',`${s.hp}/${s.maxHp}`],['Урон',s.power],['Броня',s.armor],['Аптечки',s.kits],['Заряд',s.charge]],
    cells:[...room.walls.map((p)=>[p,'wall']),[room.exit,'goal','Выход'],...room.items.map((i)=>[i.p,i.kind==='secret'?'trace':i.kind==='kit'?'medkit':i.kind==='armor'?'armor':'loot',i.kind==='kit'?'Аптечка':i.kind==='armor'?'Броня':'Находка']),
      ...room.enemies.map((e)=>[e.p,e.kind==='boss'?'boss':'foe',`Здоровье ${e.hp}`]),[s.pos,'orb','Герой']] };
}
