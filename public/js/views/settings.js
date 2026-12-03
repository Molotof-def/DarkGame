import { h, openSheet, toast, haptic, icon } from '../ui.js';
import { state } from '../state.js';
import { tg } from '../api.js';
import { settings, resetSettings, sfx, applyGraphicsPreset, graphicsPresets } from '../settings.js';

export function openSettings(active=0) {
  const body = h('div', { class: 'stack settings-sheet' });
  const toggle = (key, title, sub) => {
    const sw = h('button', { class: 'toggle' + (settings[key] ? ' on' : ''), role: 'switch', 'aria-checked': String(settings[key]), 'aria-label': title,
      onclick: () => { settings[key] = !settings[key]; sw.classList.toggle('on', settings[key]); sw.setAttribute('aria-checked', String(settings[key])); if (key !== 'haptics' || settings.haptics) haptic('medium'); } }, h('i'));
    return h('div', { class: 'setrow' }, h('div', { class: 'grow' }, h('div', { class: 'iname' }, title), h('div', { class: 'isub', style: { fontFamily: 'Manrope' } }, sub)), sw);
  };
  const vol = h('input', { class: 'slider', type: 'range', min: '0', max: '100', value: String(Math.round(settings.volume * 100)), 'aria-label': 'Громкость',
    oninput: (e) => { settings.volume = Number(e.target.value) / 100; }, onchange: () => haptic('light') });
  const select = (key,title,values) => h('label',{class:'setrow'},
    h('span',{class:'iname'},title),
    h('select',{class:'in',onchange:e=>{settings[key]=typeof values[0][0]==='number'?Number(e.target.value):e.target.value;}},
      values.map(([value,label])=>h('option',{value,selected:settings[key]===value},label))));
  const panes=[];
  const group=(title,glyph,...children)=>{
    const pane=h('section',{class:'settings-group'},h('h3',{},icon(glyph),title),children);
    panes.push(pane);return pane;
  };
  const presets=h('div',{class:'graphics-presets'},[['energy','Экономия'],['balanced','Баланс'],['cinema','Кино']].map(([key,title])=>
    h('button',{class:'btn ghost sm','aria-pressed':String(Object.entries(graphicsPresets[key]).every(([k,v])=>settings[k]===v)),
      onclick:()=>{applyGraphicsPreset(key);close();openSettings(2);}},title)));
  body.append(
    h('h2', {}, 'Настройки'),
    group('Быстрые ссылки','home',
    h('nav',{class:'catalog-filters','aria-label':'Дополнительные разделы'},[
      ['missions','Задания'],['social','Друзья'],['cooperative','Совместная игра'],['news','События'],
      ['collection','Коллекция'],['mail','Почта'],['promo','Промокод'],['account','Настройки аккаунта'],
      ...(state.me?.isAdmin?[['admin','Администрирование']]:[]),
    ].map(([tab,title])=>h('button',{class:'btn ghost',onclick:()=>{
      close();window.dispatchEvent(new CustomEvent('dg:navigate',{detail:tab}));
    }},title))),
    tg?.requestFullscreen?h('button',{class:'btn ghost',onclick:()=>{
      try { if(tg.isFullscreen)tg.exitFullscreen();else tg.requestFullscreen(); } catch (_) { toast('Полноэкранный режим недоступен'); }
    }},'Полноэкранный режим'):null),
    group('Звук и вибрация','pulse',
      toggle('sound','Звук','Игровые действия и результаты'),
      h('label',{class:'setrow'},h('span',{class:'iname'},'Громкость'),vol),
      toggle('beats','Метроном','Опорные удары в Pulse Stage'),
      toggle('haptics','Вибрация','Тактильный отклик в Telegram'),
      h('button',{class:'btn ghost sm',onclick:()=>sfx('win')},'Проверить звук')),
    group('Изображение','games',
      presets,
      select('quality','Качество графики',[['low','Экономия'],['balanced','Баланс'],['high','Высокое']]),
      select('fps','Частота отрисовки',[[30,'30 кадр/с'],[60,'60 кадр/с']]),
      toggle('scenery','Фоны игрового поля','Иллюстрации за игровыми объектами'),
      toggle('effects','Анимации','Частицы и переходы между сериями'),
      select('bursts','Количество частиц',[['normal','Умеренно'],['bold','Больше']]),
      toggle('compact','Компактный счёт','Оставляет больше места игровому полю'),
      toggle('contrast','Высокая контрастность','Ярче подписи и контуры интерфейса')),
    group('Управление','target',
      toggle('hints','Подсказки','Объяснение жестов при старте и линия броска'),
      toggle('touchGuide','Метка касания','Показывает точку удержания в играх'),
      select('swipe','Чувствительность свайпа',[[12,'Высокая'],[18,'Обычная'],[28,'Низкая']])),
    h('div', { class: 'row', style: { marginTop: '6px' } },
      h('button', { class: 'btn ghost grow', onclick: () => { resetSettings(); toast('Настройки сброшены', 'ok'); close(); openSettings(active); } }, 'Сбросить'),
      h('button', { class: 'btn grow', onclick: () => close() }, 'Готово')),
    h('div', { class: 'sub', style: { textAlign: 'center' } }, 'Настройки хранятся на этом устройстве'));
  const captions=['Разделы','Звук','Графика','Управление'];
  const tabs=h('div',{class:'settings-tabs','aria-label':'Раздел настройки'});
  function show(index){
    panes.forEach((pane,i)=>pane.hidden=i!==index);
    for(const [i,button] of [...tabs.children].entries())button.setAttribute('aria-pressed',String(i===index));
  }
  for(const [i,label] of captions.entries())tabs.append(h('button',{type:'button',onclick:()=>show(i)},label));
  body.insertBefore(tabs,body.children[1]);
  show(active);
  const close = openSheet(body);
  return close;
}
