export const pigments = {
  coral:['Коралл','#f5a78f','#37282c'], mint:['Мята','#a3e6c6','#203b36'],
  cobalt:['Кобальт','#a6c4ff','#26344f'], honey:['Янтарь','#f3cd89','#392d23'],
  pearl:['Перламутр','#eee6d4','#38343b'], bloom:['Вереск','#dac0f2','#362843'],
  auric:['Солнечный камень','#ffd789','#4a321f'], abyss:['Лагуна','#75dbdf','#17323f'],
  rose:['Розовый кварц','#f1abbf','#432a39'], rust:['Медь','#e2a381','#412f29'],
  frost:['Лунный лёд','#bdedfb','#283a4b'], moss:['Мох','#c4e6a0','#303c2a'],
  emberglass:['Янтарное стекло','#f9b083','#453028'], nebular:['Туманность','#c7b1ff','#332a52'],
  cobaltink:['Синий час','#89bcff','#20354b'], foam:['Морская пена','#a8f4dc','#1a3935'],
  dawn:['Рассвет','#f8bbc9','#482d3a'], linen:['Шёлк','#ffe7b0','#473d31'],
  copperwave:['Медная волна','#ffc39c','#442b30'],
  northlight:['Северное сияние','#9debe0','#22394b'],
  amethyst:['Аметист','#e2b9ff','#352647'],
  reefglass:['Стекло рифа','#a5efbe','#123f3d'],
  sunfoil:['Солнечная фольга','#ffde93','#483a2b'],
  redshift:['Красное смещение','#ff9eac','#552c39'],
  stormcore:['Ядро грозы','#a8dafc','#252f4d'],
  obsidian:['Обсидиан','#cfd0e8','#282738'],
  orchid:['Орхидея','#f3bfd9','#493244'],
  tidepool:['Морской прилив','#86dfed','#1d3d47'],
  sandstone:['Песчаник','#edc6a9','#3e2e27'],
  limespark:['Лаймовая искра','#d7ec91','#363e2b'],
};
export const expeditionPigments = new Set(['copperwave','northlight','amethyst','reefglass','sunfoil','redshift','stormcore','obsidian','orchid','tidepool','sandstone','limespark']);

export function studioPigment(id,type){
  const prefix='studio-'+type+'-';
  return id?.startsWith(prefix)?pigments[id.slice(prefix.length)]:null;
}

export function cosmeticColor(id){
  if(id==='skin-gold')return '#f8cb86';
  if(id==='skin-neon')return '#98f8ea';
  return id?.startsWith('studio-skin-')?pigments[id.slice(12)]?.[1]:undefined;
}
