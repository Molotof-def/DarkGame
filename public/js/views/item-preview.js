import {h,avatar,icon,openSheet} from '../ui.js';
import {state} from '../state.js';
import {studioPigment,cosmeticColor} from '../rebirth/cosmetic-palette.mjs';

export function previewItem(item){
  const tone=studioPigment(item.id,item.type)?.[1]||cosmeticColor(item.id)||'#a8deef';
  const player=state.me||{};
  const portrait=['avatar','frame'].includes(item.type)?avatar({...player,[item.type]:item.id},100):null;
  const scene=item.type==='skin'||item.type==='effect';
  openSheet(h('div',{class:'stack'},h('h2',{},item.name),
    h('div',{class:'item-stage',style:{'--item-tone':tone},dataset:{kind:item.type}},
      scene?h('div',{class:'item-craft'},icon('canyon_rush')):portrait||icon('gift')),
    h('p',{class:'sub'},scene?'Предпросмотр в игре':portrait?'Примерка на аватаре':'Предмет коллекции')));
}
