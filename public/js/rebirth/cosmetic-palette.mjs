export const pigments = {
  coral:['Коралл','#f5a78f','#37282c'], mint:['Мята','#a3e6c6','#203b36'],
  cobalt:['Кобальт','#a6c4ff','#26344f'], honey:['Янтарь','#f3cd89','#392d23'],
  pearl:['Перламутр','#eee6d4','#38343b'], bloom:['Вереск','#dac0f2','#362843'],
  auric:['Солнечный камень','#ffd789','#4a321f'], abyss:['Лагуна','#75dbdf','#17323f'],
  rose:['Розовый кварц','#f1abbf','#432a39'], rust:['Медь','#e2a381','#412f29'],
  frost:['Лунный лёд','#bdedfb','#283a4b'], moss:['Мох','#c4e6a0','#303c2a']
};
export function cosmeticColor(id){
  if(id==='skin-gold')return '#f8cb86';
  if(id==='skin-neon')return '#98f8ea';
  return id?.startsWith('studio-skin-')?pigments[id.slice(12)]?.[1]:undefined;
}
