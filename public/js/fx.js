// Shared visual effects: confetti bursts, button ripples, 3-D card tilt.
import { settings } from './settings.js';
export function confetti(opts = {}) {
  if (!settings.effects) return;
  const colors = opts.colors || ['#9d4dff', '#22e5ff', '#ff4fa3', '#ffc94d', '#3dff9a'];
  const count = opts.count || 110;
  const c = document.createElement('canvas');
  c.className = 'fx-canvas';
  document.body.append(c);
  const dpr = settings.quality === 'low' ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const W = (c.width = innerWidth * dpr), H = (c.height = innerHeight * dpr);
  const g = c.getContext('2d');
  const ox = (opts.x ?? 0.5) * W, oy = (opts.y ?? 0.35) * H;
  const ps = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2, v = (4 + Math.random() * 9) * dpr;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5 * dpr, s: (4 + Math.random() * 6) * dpr, c: colors[(Math.random() * colors.length) | 0], r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, life: 1 };
  });
  const t0 = performance.now();
  (function tick(t) {
    g.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.vy += 0.28 * dpr; p.vx *= 0.992; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life = Math.max(0, 1 - (t - t0) / 2200);
      g.save(); g.globalAlpha = p.life; g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    }
    if (t - t0 < 2200) requestAnimationFrame(tick); else c.remove();
  })(t0);
}

export function initGlobalFx() {
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('.btn');
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height);
    const s = document.createElement('span');
    s.className = 'ripple';
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.append(s); setTimeout(() => s.remove(), 650);
  });
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest && e.target.closest('.gcard');
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--ry', ((e.clientX - r.left) / r.width - 0.5) * 9 + 'deg');
    el.style.setProperty('--rx', (0.5 - (e.clientY - r.top) / r.height) * 9 + 'deg');
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest && e.target.closest('.gcard');
    if (el && !el.contains(e.relatedTarget)) { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); }
  });
}
