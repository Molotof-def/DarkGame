export const directions = Object.freeze({ up: [0,-1], down: [0,1], left: [-1,0], right: [1,0] });
export const range = (n) => Array.from({ length: n }, (_, i) => i);
export const limit = (x, a, b) => Math.max(a, Math.min(b, x));
export const same = (a, b) => a[0] === b[0] && a[1] === b[1];
export const key = ([x, y]) => y * 100 + x;
export const move = ([x,y], [dx,dy]) => [x+dx,y+dy];
export const inside = ([x,y], w, h) => x >= 0 && x < w && y >= 0 && y < h;
export function random(seed) {
  let hash = 2166136261;
  for (const char of String(seed)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (n = 1) => {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    return (hash >>> 0) * n / 4294967296;
  };
}
export function outcome(s, won, score, stats = {}) {
  s.result = { won, score: Math.max(0, Math.round(score)), stats };
}
