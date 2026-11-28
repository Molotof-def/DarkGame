import { h, haptic, toast } from '../ui.js';

// PHASE LOCK — rotate the dial, probe for signal strength ("hot/cold"), then lock in.
// The secret angles live only on the server; every probe and lock-in is a server call.
export function mount(ctx) {
  const { locks, probes: maxProbes, tolerance, tries } = ctx.config;
  const canvas = h('canvas', { style: { flex: '1', minHeight: '240px' } });
  const meterFill = h('i');
  const meterTxt = h('span', {}, 'сигнал —');
  const pips = h('div', { class: 'row', style: { gap: '6px' } });
  const stat = h('div', { class: 'hudrow' }, h('span', {}, ''), h('span', {}, ''));
  const slider = h('input', { class: 'slider', type: 'range', min: '0', max: '359', value: '0', 'aria-label': 'Угол' });
  const probeBtn = h('button', { class: 'btn ghost grow', onclick: () => probe() }, 'ЗОНД');
  const lockBtn = h('button', { class: 'btn grow', onclick: () => lock() }, 'ЗАМКНУТЬ');
  ctx.root.append(h('div', { class: 'dialwrap' }, h('div', { class: 'row between' }, pips, meterTxt), h('div', { class: 'meter' }, meterFill), canvas, slider, h('div', { class: 'row' }, probeBtn, lockBtn), stat));
  const g = canvas.getContext('2d');
  let W = 0, H = 0;
  function resize() { const dpr = Math.min(2, window.devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const s = { angle: 0, idx: 0, probesUsed: 0, misses: 0, marks: [], busy: false, flash: 0, flashColor: '#3dff9a', score: 0, shake: 0 };
  const val = () => Number(slider.value);
  slider.addEventListener('input', () => { s.angle = val(); });
  let drag = false;
  const angleFrom = (e) => { const r = canvas.getBoundingClientRect(); const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); return (Math.round((Math.atan2(dx, -dy) * 180) / Math.PI) + 360) % 360; };
  canvas.addEventListener('pointerdown', (e) => { drag = true; canvas.setPointerCapture(e.pointerId); s.angle = angleFrom(e); slider.value = s.angle; });
  canvas.addEventListener('pointermove', (e) => { if (drag) { s.angle = angleFrom(e); slider.value = s.angle; } });
  canvas.addEventListener('pointerup', () => { drag = false; });
  const onKey = (e) => {
    if (e.key === 'ArrowLeft') { s.angle = (s.angle + 359) % 360; slider.value = s.angle; }
    else if (e.key === 'ArrowRight') { s.angle = (s.angle + 1) % 360; slider.value = s.angle; }
    else if (e.key === 'p' || e.key === 'P') probe();
    else if (e.key === 'Enter') lock();
  };
  window.addEventListener('keydown', onKey);

  const colorFor = (v) => (v > 80 ? '#3dff9a' : v > 45 ? '#ffc94d' : v > 0 ? '#4da3ff' : '#555a70');
  function setMeter(v) { meterFill.style.width = v + '%'; meterTxt.textContent = `сигнал ${v}%`; meterTxt.style.color = colorFor(v); }
  function drawPips() { pips.replaceChildren(...Array.from({ length: locks }, (_, i) => h('span', { class: 'pill', style: { color: i < s.idx ? 'var(--green)' : i === s.idx ? 'var(--cyan)' : 'var(--dim)' } }, i < s.idx ? '✓ замок ' + (i + 1) : 'замок ' + (i + 1)))); stat.children[0].textContent = `зондов: ${maxProbes - s.probesUsed}`; stat.children[1].textContent = `попыток: ${tries - s.misses}`; }
  async function call(body) {
    if (s.busy) return null;
    s.busy = true; probeBtn.disabled = lockBtn.disabled = true;
    try { return await ctx.act({ ...body, angle: s.angle }); }
    catch (e) { toast(e.message, 'err'); haptic('error'); if (e.status && e.status !== 400) ctx.fail(e.message); return null; }
    finally { s.busy = false; probeBtn.disabled = lockBtn.disabled = false; }
  }
  async function probe() {
    const j = await call({ type: 'probe' });
    if (!j) return;
    s.probesUsed = maxProbes - j.probesLeft; s.marks.push({ a: s.angle, v: j.signal }); setMeter(j.signal); haptic('light'); drawPips();
  }
  async function lock() {
    const j = await call({ type: 'lock' });
    if (!j) return;
    if (j.score !== undefined && j.rank) { s.flash = 1; s.flashColor = j.won ? '#3dff9a' : '#ff4d6a'; return; }
    if (j.lock === 'ok') { s.idx = j.idx; s.probesUsed = 0; s.misses = 0; s.marks = []; s.flash = 1; s.flashColor = '#3dff9a'; setMeter(0); toast(`Замок вскрыт! Отклонение ${j.dist}°`, 'ok'); haptic('success'); }
    else { s.misses = j.misses; s.shake = 1; s.flash = 1; s.flashColor = '#ff4d6a'; setMeter(j.signal); toast('Мимо — замок не поддался', 'err'); haptic('error'); }
    drawPips(); ctx.setScore(s.score);
  }

  let raf = 0;
  function draw(now) {
    raf = requestAnimationFrame(draw);
    g.clearRect(0, 0, W, H);
    const cx = W / 2 + (s.shake > 0 ? Math.sin(now / 20) * 6 * s.shake : 0), cy = H / 2, R = Math.min(W, H) * 0.42;
    s.shake = Math.max(0, s.shake - 0.04);
    const bg = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.4); bg.addColorStop(0, s.flash > 0 ? s.flashColor + '33' : '#0d1424'); bg.addColorStop(1, '#05050a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H); s.flash = Math.max(0, s.flash - 0.03);
    g.lineWidth = 2;
    for (let a = 0; a < 360; a += 5) {
      const rad = ((a - 90) * Math.PI) / 180, long = a % 30 === 0;
      g.strokeStyle = long ? '#7f8bb3' : '#2a3350';
      g.beginPath(); g.moveTo(cx + Math.cos(rad) * (R - (long ? 14 : 7)), cy + Math.sin(rad) * (R - (long ? 14 : 7))); g.lineTo(cx + Math.cos(rad) * R, cy + Math.sin(rad) * R); g.stroke();
    }
    g.strokeStyle = '#1d2540'; g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, R - 24, 0, 7); g.stroke();
    for (const m of s.marks) {
      const rad = ((m.a - 90) * Math.PI) / 180, c = colorFor(m.v);
      g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 10; g.beginPath(); g.arc(cx + Math.cos(rad) * (R - 24), cy + Math.sin(rad) * (R - 24), 5 + m.v / 20, 0, 7); g.fill(); g.shadowBlur = 0;
    }
    const rad = ((s.angle - 90) * Math.PI) / 180;
    g.strokeStyle = '#22e5ff'; g.shadowColor = '#22e5ff'; g.shadowBlur = 16; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(rad) * (R - 6), cy + Math.sin(rad) * (R - 6)); g.stroke(); g.shadowBlur = 0;
    g.fillStyle = '#9d4dff'; g.beginPath(); g.arc(cx, cy, 14, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = '700 22px "DM Mono",monospace'; g.textAlign = 'center'; g.fillText(`${s.angle}°`, cx, cy + R * 0.55);
    ctx.setSub(`Замок ${Math.min(s.idx + 1, locks)} из ${locks} · допуск ±${tolerance}°`);
  }
  drawPips(); setMeter(0); ctx.setScore(0); raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', onKey); };
}
