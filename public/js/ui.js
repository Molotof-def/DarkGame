import { gameIcons } from './rebirth/game-icons.mjs';
import { pigments,studioPigment,expeditionPigments } from './rebirth/cosmetic-palette.mjs';
import { tg } from './api.js';
import { state } from './state.js';
import { settings, sfx, dprCap as _dpr } from './settings.js';
export const dprCap = _dpr;

// Safe DOM builder: text is always inserted as text nodes (usernames come from Telegram).
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);

const NS = 'http://www.w3.org/2000/svg';
export function svg(markup, cls) {
  const t = document.createElement('template');
  t.innerHTML = `<svg xmlns="${NS}" viewBox="0 0 24 24"${cls ? ` class="${cls}"` : ''}>${markup}</svg>`;
  return t.content.firstChild;
}
const ICONS = {
  share: '<path d="M12 15V3m-4 4 4-4 4 4M6 11H4v9h16v-9h-2"/>',

  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',

  void_survivor: '<path d="M12 3 19 20l-7-4-7 4zM12 8v5"/>',
  gravity_lab: '<path d="M3 7h3m12 0h3M3 17h3m12 0h3"/><circle cx="12" cy="12" r="5"/><path d="M12 2v3m0 14v3"/>',
  time_loop: '<path d="M6 4h12M6 20h12M8 4v3l4 5-4 5v3m8-16v3l-4 5 4 5v3"/>',
  orbital_colony: '<circle cx="12" cy="12" r="4"/><path d="M6 16 3 12l3-4m12 0 3 4-3 4M12 3v5m0 8v5"/>',
  neon_drift: '<path d="m3 17 2-5 4-1 3-5h5l4 7v4zM5 17v2m13-2v2M14 9l2 3h4"/>',
  quantum_shift: '<path d="m12 3 7 4v9l-7 5-7-5V7zM5 7l7 5 7-5m-7 5v9M9 10V5"/>',
  abyss_explorer: '<path d="M4 13a8 5 0 0 1 16 0c0 3-4 4-8 4s-8-1-8-4ZM8 9V6h6v3m-6 7 1 3m6-3-1 3"/><circle cx="14" cy="12" r="1.5"/>',
  circuit_architect: '<path d="M4 7h5m-5 5h5m-5 5h5m6-5h5M9 5h6v14H9z"/><circle cx="20" cy="12" r="1"/>',
  echo_arena: '<path d="M3 12h3l2-5 3 10 2-14 3 16 2-7h3M4 20h16"/>',
  terra_forge: '<circle cx="12" cy="12" r="9"/><path d="m4 14 5-5 4 4 3-2 4 3M5 16l5 2 3-2 4 2"/>',
  glitch_dungeon: '<path d="M4 20V8l3-5h10l3 5v12h-4v-5H8v5zM8 10h2m4 0h2"/>',
  mirror_world: '<path d="M12 3v18M9 5H5v14h4m6-14h4v14h-4M7 9v6m10-6v6"/>',
  star: '<path d="M12 3.5l2.5 5.2 5.8.8-4.2 4.1 1 5.8-5.1-2.7-5.1 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  arrow: '<path d="M4.5 12h14m-5-5 5 5-5 5"/>',
  games: '<path d="M5 7h14c1.4 0 2.2 1.2 2.5 2.5l1 5a2.3 2.3 0 0 1-3.8 2.1l-2.2-2.1h-9l-2.2 2.1a2.3 2.3 0 0 1-3.8-2.1l1-5C2.8 8.2 3.6 7 5 7Zm2.5 2.5v4m-2-2h4m6-1h.01m3 2h.01"/>',
  home: '<path d="m3 11 9-8 9 8M5.5 9v9.5c0 1 .5 1.5 1.5 1.5h10c1 0 1.5-.5 1.5-1.5V9M10 20v-6h4v6"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 01-8 0zM8 6H5v1a3 3 0 003 3M16 6h3v1a3 3 0 01-3 3M12 13v4M8 20h8M10 17h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-5.5 8-5.5s6.5 1.5 8 5.5"/>',
  shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
  runner: '<path d="M3 20L10 4h4l7 16M12 4v16M7.5 12h9"/>',
  cipher: '<rect x="4" y="10" width="16" height="10" rx="2.5"/><path d="M8 10V7a4 4 0 018 0v3M12 14v2.5"/>',
  rift: '<path d="M4 4h16v16H4zM9 4v7h6M15 11v9M4 15h5"/>',
  reactor: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5V8M12 16v4.5M3.5 12H8M16 12h4.5"/>',
  weaver: '<circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><path d="M7 12h3a2 2 0 012 2v0a2 2 0 002 2h1M12 14V8M14 8h3"/>',
  pulse: '<path d="M3 12h4l2-7 4 14 2-7h6"/>',
  lock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12l4-4M12 3.5V6M20.5 12H18M12 20.5V18M3.5 12H6"/>',
  drift: '<path d="M12 3l6 16-6-4-6 4z"/>',
  chain: '<circle cx="6" cy="12" r="2.5"/><circle cx="14" cy="6" r="2.5"/><circle cx="18" cy="16" r="2.5"/><path d="M8.3 10.8l3.4-3M15 8.4l2.2 5.2"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  mail: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="m4 8 8 5 8-5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  orbit: '<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="9" ry="4.5" transform="rotate(-30 12 12)"/><circle cx="19" cy="8" r="1.2"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
  gift: '<rect x="3.5" y="9" width="17" height="11" rx="2"/><path d="M12 9v11M3.5 13h17M12 9S10 4 7.5 5.5 8 9 12 9zm0 0s2-5 4.5-3.5S16 9 12 9z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  users: '<circle cx="9" cy="9" r="3.5"/><path d="M2.5 19c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5M16 6a3.5 3.5 0 010 6.5M18 14.5c2 .6 3.2 2.2 3.5 4.5"/>',
};
export const icon = (name) => svg(gameIcons[String(name||'').replace(/_run$/, '')] || ICONS[name] || '');

export function toast(msg, kind = '') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast show ' + kind;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2600);
}

export function haptic(kind = 'light') {
  sfx(kind);
  const hf = tg && tg.HapticFeedback;
  if (!hf || !settings.haptics) return;
  try {
    if (['success', 'error', 'warning'].includes(kind)) hf.notificationOccurred(kind);
    else hf.impactOccurred(kind);
  } catch (_) { /* ignore */ }
}

const studioEmblems=['comet_relay','canyon_rush','pulse_stage','orbit_flick','patch_bay','crate_shift','crystal_sort','dive_veil','hex_bloom'];
export function pigmentStyle(pigment){
  return pigment?{'--swatch':pigment[1],'--shade':pigment[2]}:undefined;
}

export function avatar(p, size = 56) {
  const inner = h('div', { class: 'in' });
  const letter = (p.name || '?').trim().charAt(0).toUpperCase();
  inner.textContent = letter;
  const emblem=p.avatar?.startsWith('studio-avatar-')&&pigments[p.avatar.slice(14)];
  if(emblem){
    inner.style.setProperty('--swatch',emblem[1]);
    inner.style.setProperty('--shade',emblem[2]);
    inner.classList.add('studio-avatar');
    const key=p.avatar.slice(14);
    const marks=expeditionPigments.has(key)?['magnet_rift',...studioEmblems]:studioEmblems;
    inner.replaceChildren(icon(marks[Object.keys(pigments).indexOf(key)%marks.length]));
  } else if (p.photoUrl) {
    const img = h('img', { src: p.photoUrl, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy' });
    img.addEventListener('error', () => img.remove());
    inner.append(img);
  }
  const frame=studioPigment(p.frame,'frame');
  return h('div', { class: `av f-${safeClass(p.frame)}${frame?' studio-ring':''}`,
    style: { '--s': size + 'px',...pigmentStyle(frame) } }, inner);
}
export const safeClass = (s) => String(s || 'default').replace(/[^a-z0-9_-]/gi, '');
export const rankChip = (id) => h('span', { class: `rank rk-${safeClass(id)}` }, state.me?.ranks?.find((r)=>r.id===id)?.name || id);
export const fmt = (n) => Number(n || 0).toLocaleString('ru-RU');

export function countUp(el, to, ms = 900, prefix = '') {
  const from = 0, t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = prefix + fmt(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function openSheet(content, { onClose } = {}) {
  const root = $('#sheetRoot');
  const back = h('div', { class: 'sheet-b' });
  const sheet = h('div', { class: 'sheet', role: 'dialog' }, h('div', { class: 'grab' }), content);
  back.append(sheet);
  const close = () => { back.remove(); if (onClose) onClose(); };
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  root.append(back);
  return close;
}

export function bar(pct) {
  const i = h('i');
  requestAnimationFrame(() => requestAnimationFrame(() => { i.style.width = Math.max(0, Math.min(100, pct)) + '%'; }));
  return h('div', { class: 'bar' }, i);
}
export function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'только что';
  if (s < 3600) return Math.floor(s / 60) + ' мин назад';
  if (s < 86400) return Math.floor(s / 3600) + ' ч назад';
  return Math.floor(s / 86400) + ' дн назад';
}
export function countdown(iso) {
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60);
  return hh >= 24 ? `${Math.floor(hh / 24)} д ${hh % 24} ч` : `${hh} ч ${mm} м`;
}
export const skeletons = (n = 3) => h('div', { class: 'stack' }, Array.from({ length: n }, () => h('div', { class: 'skeleton' })));
