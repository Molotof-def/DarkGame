import { h, toast, haptic } from '../ui.js';

export function mount(ctx) {
  const { maxAttempts, length } = ctx.config;
  let input = [];
  let attempts = 0;
  let busy = false, over = false;
  const used = new Set();

  const slots = Array.from({ length }, () => h('div', { class: 'slot' }));
  const slotRow = h('div', { class: 'slots' }, slots);
  const hist = h('div', { class: 'hist' });
  const left = h('span', {}, '');
  const info = h('div', { class: 'hudrow' }, left, h('span', {}, 'голубая — на месте · фиолетовая — не на месте'));
  const keys = [];
  const pad = h('div', { class: 'pad' });
  for (let d = 0; d <= 9; d++) {
    const b = h('button', { onclick: () => press(String(d)) }, String(d));
    keys.push(b); pad.append(b);
  }
  const del = h('button', { class: 'act', style: { gridColumn: 'span 2' }, onclick: back }, '⌫  Стереть');
  const go = h('button', { class: 'act', style: { gridColumn: 'span 3' }, onclick: submit }, 'ВЗЛОМАТЬ');
  pad.append(del, go);
  const wrap = h('div', { class: 'cipher' }, info, hist, slotRow, pad);
  ctx.root.append(wrap);

  function render() {
    slots.forEach((s, i) => { s.textContent = input[i] ?? ''; s.classList.toggle('f', i === input.length && !over); });
    keys.forEach((k, i) => { k.disabled = over || input.includes(String(i)); });
    go.disabled = input.length !== length || busy || over;
    left.textContent = `Попыток: ${maxAttempts - attempts}`;
    ctx.setSub(`Попытка ${Math.min(attempts + 1, maxAttempts)} из ${maxAttempts}`);
  }
  function press(d) { if (over || busy || input.length >= length || input.includes(d)) return; input.push(d); haptic('light'); render(); }
  function back() { if (over || busy) return; input.pop(); render(); }
  async function submit() {
    if (input.length !== length || busy || over) return;
    busy = true; render();
    const guess = input.join('');
    try {
      const j = await ctx.act({ type: 'guess', guess });
      const fb = j.feedback;
      attempts = fb.attempt;
      addRow(fb);
      input = [];
      if (j.done) {
        over = true;
        ctx.setScore(0);
        if (j.reveal) hist.append(h('div', { class: 'hrow', style: { justifyContent: 'center', borderColor: 'var(--purple)' } }, h('span', { class: 'sub' }, 'Код: '), h('b', { class: 'mono' }, j.reveal)));
        hist.scrollTop = hist.scrollHeight;
        haptic(fb.bulls === length ? 'success' : 'error');
      }
    } catch (e) {
      toast(e.message, 'err');
      slotRow.classList.remove('shake'); void slotRow.offsetWidth; slotRow.classList.add('shake');
      haptic('error');
      if (e.status && e.status !== 400) ctx.fail(e.message);
    }
    busy = false; render();
  }
  function addRow(fb) {
    const pips = h('div', { class: 'pips' });
    for (let i = 0; i < length; i++) pips.append(h('i', { class: 'pip ' + (i < fb.bulls ? 'b' : i < fb.bulls + fb.cows ? 'c' : '') }));
    hist.append(h('div', { class: 'hrow' }, h('span', { class: 'g' }, fb.guess), h('span', { class: 'sub mono' }, `${fb.bulls}·${fb.cows}`), pips));
    hist.scrollTop = hist.scrollHeight;
  }
  function onKey(e) {
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') back();
    else if (e.key === 'Enter') submit();
  }
  window.addEventListener('keydown', onKey);
  render();
  return () => window.removeEventListener('keydown', onKey);
}
