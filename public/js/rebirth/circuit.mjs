import { random, range, outcome } from './tools.mjs';
const types = ['Провод A','Провод B','НЕ A','A И B','A ИЛИ B','A XOR B','НЕ B','A NAND B'];
const truth = [10,12,5,8,14,6,3,7];
function combine(type, a, b) {
  if(type===0)return a;
  if(type===1)return b;
  if(type===2)return a^15;
  if(type===3)return a&b;
  if(type===4)return a|b;
  if(type===5)return a^b;
  if(type===6)return b^15;
  return (a&b)^15;
}
function bitString(x) { return [0,1,2,3].map((b)=>(x>>b)&1).join(' '); }
export const actions = { change:'Выбрать элемент', link:'Переключить вход B', test:'Проверить схему' };
export function create({seed,level,difficulty,mode}) {
  const r=random(mode==='daily'?seed:`circuit/${level}/${difficulty}`);
  const slots=2+difficulty;
  const wiring=range(slots).map((i)=>({type:Math.floor(r(truth.length)),linked:i>0&&(level>1||mode!=='campaign')&&r()<.64}));
  const goal=[];
  for(const [i,node] of wiring.entries())goal.push(combine(node.type,10,node.linked?goal[i-1]:12));
  return { level,goal,wiring,cells:range(slots).map(()=>0),links:range(slots).map(()=>false), moves:0,tests:0,mode };
}
export function act(s,a,index) {
  if(a==='change' && Number.isInteger(index) && index>=0 && index<s.cells.length) {
    s.cells[index]=(s.cells[index]+1)%types.length;s.moves++;
  } else if(a==='link'&&Number.isInteger(index)&&index>0&&index<s.cells.length) {
    s.links[index]=!s.links[index];s.moves++;
  } else if(a==='test') {
    s.tests++;
    const good=outputs(s).reduce((n,value,i)=>n+(value===s.goal[i]),0);
    if (s.mode!=='free' && good===s.cells.length) outcome(s,true,Math.max(500,1450-s.moves*11-s.tests*35),{ level:s.level, mode:s.mode });
    s.message=`Совпали ${good} из ${s.cells.length} выходов`;
  } else return false;
  if(s.moves>=80 && s.mode!=='free' && !s.result)outcome(s,false,60,{ level:s.level });
  return true;
}
function outputs(s) {
  const values=[];
  for(const [i,type] of s.cells.entries())values.push(combine(type,10,s.links[i]?values[i-1]:12));
  return values;
}
export function view(s) {
  const values=outputs(s);
  return { status:s.message||'Соедини вход B со шиной или выходом предыдущего узла',targeted:['change','link'],
    metrics:s.cells.map((type,i)=>[`Канал ${i+1} · цель ${bitString(s.goal[i])}`,`${types[type]} · ${bitString(values[i])}`]),
    selectors:s.cells.flatMap((type,i)=>[
      { action:'change',index:i,label:`Канал ${i+1}: ${types[type]}` },
      ...(i>0?[{ action:'link',index:i,label:`B${i+1}: ${s.links[i]?`выход ${i}`:'шина B'}` }]:[]),
    ]) };
}
