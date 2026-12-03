// Player settings (stored on the device) and tiny synthesized sound effects (no audio files needed).
const KEY = 'dg_settings_v1';
const DEFAULTS = { haptics: true, sound: true, volume: 0.6, effects: true, quality: 'high', hints: true, fps: 60, contrast: false, touchGuide: true, beats: true, swipe: 18, scenery: true, bursts: 'normal', compact: false };
let data = { ...DEFAULTS };
try { data = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (_) { /* private mode */ }

export const settings = new Proxy(data, {
  set(t, k, v) {
    t[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(t)); } catch (_) { /* ignore */ }
    apply();
    window.dispatchEvent(new CustomEvent('dg:settings'));
    return true;
  },
});
export const graphicsPresets = {
  energy:{quality:'low',fps:30,scenery:false,effects:false,bursts:'normal'},
  balanced:{quality:'balanced',fps:60,scenery:true,effects:true,bursts:'normal'},
  cinema:{quality:'high',fps:60,scenery:true,effects:true,bursts:'bold'}
};
export function applyGraphicsPreset(key) {
  Object.assign(settings,graphicsPresets[key]);
}
export const resetSettings = () => Object.assign(settings,DEFAULTS);
export const defaults = DEFAULTS;
export const dprCap = () => Math.min(({ low:1, balanced:1.5, high:2 })[data.quality] || 2, window.devicePixelRatio || 1);
function apply() {
  document.body.classList.toggle('calm', !data.effects);
  document.body.classList.toggle('high-contrast', data.contrast);
  document.body.classList.toggle('compact-hud', data.compact);
}
window.addEventListener('DOMContentLoaded', apply);
if (document.body) apply();

let ac = null;
function tone(freq, ms, type = 'sine', gain = 0.12, at = 0, slideTo) {
  if (!data.sound || data.volume <= 0) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const t0 = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + ms / 1000);
    g.gain.setValueAtTime(gain * data.volume, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
    o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + ms / 1000 + 0.02);
  } catch (_) { /* audio not available */ }
}
export function sfx(kind) {
  switch (kind) {
    case 'light': return tone(880, 45, 'sine', 0.08);
    case 'medium': return tone(620, 70, 'triangle', 0.12);
    case 'heavy': return tone(140, 260, 'sawtooth', 0.16, 0, 50);
    case 'success': return [523, 659, 784, 1046].forEach((f, i) => tone(f, 170, 'triangle', 0.12, i * 0.09));
    case 'error': return tone(160, 220, 'sawtooth', 0.12, 0, 90);
    case 'warning': return [440, 330].forEach((f, i) => tone(f, 130, 'square', 0.07, i * 0.1));
    case 'tap': return tone(710, 36, 'triangle', 0.06);
    case 'tick': return tone(220, 92, 'triangle', 0.08, 0, 110);
    case 'ok': return [110,164.81,220].forEach((f,i)=>tone(f,185,'sine',0.075,i*.024));
    case 'hit': return tone(659.25, 115, 'sine', 0.14);
    case 'win': return [392,493.88,587.33,783.99].forEach((f,i)=>tone(f,180,'triangle',0.1,i*.09));
    case 'end': return tone(277.18, 230, 'triangle', 0.09, 0, 130.81);
    case 'pause': return tone(500, 80, 'sine', 0.08, 0, 330);
    default: return null;
  }
}
