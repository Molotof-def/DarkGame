import { h, openSheet, toast, haptic } from '../ui.js';
import { state } from '../state.js';
import { tg } from '../api.js';
import { settings, resetSettings } from '../settings.js';

export function openSettings() {
  const body = h('div', { class: 'stack' });
  const toggle = (key, title, sub) => {
    const sw = h('button', { class: 'toggle' + (settings[key] ? ' on' : ''), role: 'switch', 'aria-checked': String(settings[key]), 'aria-label': title,
      onclick: () => { settings[key] = !settings[key]; sw.classList.toggle('on', settings[key]); sw.setAttribute('aria-checked', String(settings[key])); if (key !== 'haptics' || settings.haptics) haptic('medium'); } }, h('i'));
    return h('div', { class: 'setrow' }, h('div', { class: 'grow' }, h('div', { class: 'iname' }, title), h('div', { class: 'isub', style: { fontFamily: 'Manrope' } }, sub)), sw);
  };
  const vol = h('input', { class: 'slider', type: 'range', min: '0', max: '100', value: String(Math.round(settings.volume * 100)), 'aria-label': 'Громкость',
    oninput: (e) => { settings.volume = Number(e.target.value) / 100; }, onchange: () => haptic('light') });
  const quality = h('div', { class: 'seg' }, [['high', 'Высокое'], ['low', 'Экономия']].map(([v, n]) => h('button', { class: settings.quality === v ? 'on' : '', onclick: (e) => {
    settings.quality = v; [...e.target.parentNode.children].forEach((b) => b.classList.toggle('on', b === e.target)); toast(v === 'low' ? 'Графика в режиме экономии' : 'Высокое качество графики', 'ok');
  } }, n)));
  body.append(
    h('h2', {}, 'Меню'),
    h('nav',{class:'catalog-filters','aria-label':'Дополнительные разделы'},[
      ['missions','Задания'],['social','Друзья'],['cooperative','Совместная игра'],['news','События'],
      ['collection','Коллекция'],['mail','Почта'],['promo','Промокод'],['account','Настройки аккаунта'],
      ...(state.me?.isAdmin?[['admin','Администрирование']]:[]),
    ].map(([tab,title])=>h('button',{class:'btn ghost',onclick:()=>{
      close();window.dispatchEvent(new CustomEvent('dg:navigate',{detail:tab}));
    }},title))),
    tg?.requestFullscreen?h('button',{class:'btn ghost',onclick:()=>{
      try { if(tg.isFullscreen)tg.exitFullscreen();else tg.requestFullscreen(); } catch (_) { toast('Полноэкранный режим недоступен'); }
    }},'Полноэкранный режим'):null,
    h('h2', {}, 'Устройство'),
    toggle('sound', 'Звук', 'Эффекты попаданий, наград и побед'),
    h('div', { class: 'setrow' }, h('div', { class: 'grow' }, h('div', { class: 'iname' }, 'Громкость'), vol)),
    toggle('haptics', 'Вибрация', 'Тактильный отклик в Telegram'),
    toggle('effects', 'Эффекты', 'Конфетти, тряска экрана, плавные анимации'),
    toggle('hints', 'Подсказки в играх', 'Предпросмотр траектории в ORBIT STRIKE'),
    h('div', { class: 'setrow', style: { flexDirection: 'column', alignItems: 'stretch' } }, h('div', { class: 'iname' }, 'Качество графики'), h('div', { class: 'isub', style: { fontFamily: 'Manrope', margin: '2px 0 8px' } }, 'Экономия снижает нагрузку на слабых телефонах'), quality),
    h('div', { class: 'row', style: { marginTop: '6px' } },
      h('button', { class: 'btn ghost grow', onclick: () => { resetSettings(); toast('Настройки сброшены', 'ok'); close(); openSettings(); } }, 'Сбросить'),
      h('button', { class: 'btn grow', onclick: () => close() }, 'Готово')),
    h('div', { class: 'sub', style: { textAlign: 'center' } }, 'Настройки хранятся на этом устройстве'));
  const close = openSheet(body);
  return close;
}
