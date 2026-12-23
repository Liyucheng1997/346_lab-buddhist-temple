// 莲花宝座：圭角底座 → 覆莲 → 束腰（壶门、卷草、间柱）→ 仰莲三重 → 莲台联珠。单位与造像一致，全部参数网格、每种材质一次绘制。
import * as THREE from 'three';
import { assembleStatue } from '../sculpt/pool.js';
import { grid, lathe, sphere, tube, xf, curve } from '../sculpt/core/kit.js';
import { concat, compact } from '../sculpt/core/build.js';
import { bakeAO } from '../sculpt/core/ao.js';
import { table, ss, gauss } from '../sculpt/core/math.js';

const OUT = table([[0, 0.6], [0.18, 0.84], [0.42, 1.0], [0.62, 0.97], [0.8, 0.72], [0.9, 0.42], [0.965, 0.16], [1, 0.0]]);
/**
 * 宝装莲瓣：双瓣鼓起、中脊、卷边。沿 prof(v)→[径向, 高] 的中线生长，half 为瓣中央的半角宽（弧度）
 */
function petal(cls, prof, half, { bulge = 0.03, rim = 0.012, th = 0.012, nu = 18, nv = 20, tint = 0.7, flip = false } = {}) {
  const N = (v) => { const a = prof(Math.max(0, v - 0.01)), b = prof(Math.min(1, v + 0.01)), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return flip ? [-dy / l, dx / l] : [dy / l, -dx / l]; };
  const at = (u, v, off) => { const [r, y] = prof(v), n = N(v), a = u * OUT(v) * half; const R = r + n[0] * off; return [Math.sin(a) * R, y + n[1] * off, Math.cos(a) * R]; };
  const relief = (u, v) => { const s = Math.sin(Math.PI * Math.min(1, v * 0.96)), a = Math.abs(u); const lobe = Math.pow(Math.max(0, 1 - ((a - 0.44) / 0.4) ** 2), 1.1) * ss(0.02, 0.25, v) * ss(0.96, 0.7, v); return bulge * (0.35 * (1 - u * u) * s + 0.85 * lobe) + rim * gauss(a - 0.93, 0.07) * ss(0, 0.2, v) + rim * 0.9 * gauss(u, 0.05) * ss(0.1, 0.6, v); };
  const w = (u) => Math.sign(u) * Math.pow(Math.abs(u), 0.85);
  const f = grid(cls, nu, nv, (s, v) => { const u = w(s * 2 - 1); return [...at(u, v, relief(u, v)), 0.5 + 0.3 * gauss(Math.abs(u) - 0.93, 0.08) + 0.25 * gauss(u, 0.06) - 0.35 * gauss(Math.abs(u) - 0.8, 0.05)]; }, { tint, flip: !flip });
  const b = grid(cls, 6, 9, (s, v) => at(s * 2 - 1, v, -th), { tint: 0.3, flip });
  for (const m of [f, b]) for (let i = 0; i < m.col.length; i += 3) { const v = Math.floor(i / 3 / ((m === f ? nu : 6) + 1)) / (m === f ? nv : 9); m.col[i] = 255 * (0.35 + 0.65 * ss(0, 0.45, v)); }
  return [f, b];
}
const ring = (list, n, off = 0) => { const out = []; for (let i = 0; i < n; i++) { const a = ((i + off) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), R = [c, 0, s, 0, 1, 0, -s, 0, c]; for (const m of list) out.push(xf(m, { R })); } return out; };
const beads = (cls, R, y, r, tint = 0.8) => { const n = Math.round((Math.PI * 2 * R) / (r * 2.15)), b = sphere(cls, [0, y, R], r, { seg: 10, rings: 6, tint }); return ring([b], n); };

const cache = new Map();
function build(r) {
  const G = 'buddhaGold', D = 'darkGold', L = [], R0 = r * 1.3, k = r / 0.95; // 以 0.95 为基准设计
  const add = (...m) => L.push(...m.flat());
  // ---- 底座：两级圆台 + 如意云脚 ----
  add(lathe(D, [[0, 0.0], [R0, 0.0], [R0, 0.022], [R0 * 0.985, 0.03], [R0 * 0.985, 0.085], [R0 * 0.965, 0.1], [R0 * 0.93, 0.108], [0, 0.108]], { seg: 128, tint: 0.4 }));
  add(lathe(G, [[R0 * 0.94, 0.106], [R0 * 0.945, 0.112], [R0 * 0.94, 0.128], [R0 * 0.9, 0.136]], { seg: 128, tint: 0.8 }));
  const nC = 20, w = Math.PI / nC; // 底座立面的卷云
  const scroll = (dir) => curve([[0, 0.014], [0.3, 0.03], [0.62, 0.028], [0.82, 0.044], [0.74, 0.064], [0.58, 0.058], [0.62, 0.046]].map(([a, y]) => { const q = dir * a * w; return [Math.sin(q) * R0 * 0.992, y + 0.012, Math.cos(q) * R0 * 0.992]; }), 30);
  add(ring([1, -1].map((d) => tube(G, scroll(d), (t) => 0.0075 * k * (1 - 0.55 * t), { seg: 7, tint: 0.8 })), nC)); add(ring([sphere(G, [0, 0.062, R0 * 0.99], [0.014, 0.016, 0.01], { seg: 12, tint: 0.8 })], nC, 0));
  // ---- 覆莲两重 ----
  const down = (r0, y0, r1, y1, c) => (v) => { const t = v; return [r0 + (r1 - r0) * Math.sin(t * Math.PI * 0.5) ** 0.9 + c * ss(0.75, 1, t), y0 + (y1 - y0) * (1 - Math.cos(t * Math.PI * 0.5)) + 0.02 * ss(0.85, 1, t)]; };
  const nD = 24, hD = Math.PI / nD;
  add(ring(petal(G, down(R0 * 0.76, 0.305, R0 * 0.915, 0.142, 0.012), hD * 0.94, { bulge: 0.026 * k, tint: 0.55 }), nD, 0.5));
  add(ring(petal(G, down(R0 * 0.745, 0.325, R0 * 0.93, 0.168, 0.02), hD * 0.97, { bulge: 0.032 * k, tint: 0.75 }), nD, 0));
  add(lathe(D, [[R0 * 0.93, 0.13], [R0 * 0.86, 0.2], [R0 * 0.74, 0.31], [R0 * 0.72, 0.33]], { seg: 96, tint: 0.1 }));
  // ---- 束腰 ----
  const Rw = R0 * 0.7, yw0 = 0.352, yw1 = 0.47;
  add(lathe(G, [[R0 * 0.745, 0.322], [R0 * 0.752, 0.33], [R0 * 0.745, 0.338], [Rw + 0.012, 0.345], [Rw + 0.012, yw0]], { seg: 128, tint: 0.8 }), beads(G, Rw + 0.028 * k, 0.352, 0.0095 * k));
  add(lathe(D, [[Rw, yw0], [Rw * 0.985, yw0 + 0.01], [Rw * 0.985, yw1 - 0.01], [Rw, yw1]], { seg: 128, tint: 0.15 }));
  add(lathe(G, [[Rw + 0.012, yw1], [Rw + 0.012, yw1 + 0.008], [R0 * 0.74, yw1 + 0.016], [R0 * 0.746, yw1 + 0.024], [R0 * 0.73, yw1 + 0.032]], { seg: 128, tint: 0.8 }), beads(G, Rw + 0.028 * k, yw1 + 0.002, 0.0095 * k));
  const nW = 16, ww = Math.PI / nW, P = (a, y, o = 0) => [Math.sin(a) * (Rw * 0.99 + o), y, Math.cos(a) * (Rw * 0.99 + o)];
  const ym = (yw0 + yw1) / 2, hh = (yw1 - yw0) / 2;
  const kumen = curve([[-0.72, -0.62], [0.72, -0.62], [0.78, 0.1], [0.5, 0.52], [0.2, 0.5], [0, 0.72], [-0.2, 0.5], [-0.5, 0.52], [-0.78, 0.1]].map(([a, b]) => P(a * ww, ym + b * hh, 0.006)), 72, true);
  const vine = (d) => curve([[0, -0.42], [0.18, -0.2], [0.42, -0.3], [0.56, -0.02], [0.4, 0.2], [0.24, 0.06], [0.34, -0.06]].map(([a, b]) => P(d * a * ww, ym + b * hh, 0.004)), 30);
  add(ring([tube(G, kumen, 0.0055 * k, { seg: 7, closed: true, tint: 0.8 }), ...[1, -1].map((d) => tube(G, vine(d), (t) => 0.0062 * k * (1 - 0.6 * t), { seg: 6, tint: 0.7 })), sphere('jewel', P(0, ym + 0.02 * hh, 0.004), [0.015 * k, 0.019 * k, 0.012 * k], { seg: 16, tint: 0 }), sphere(G, P(0, ym + 0.02 * hh, -0.002), [0.021 * k, 0.026 * k, 0.012 * k], { seg: 16, tint: 0.8 })], nW));
  add(ring([lathe(G, [[0.012, yw0], [0.016, yw0 + 0.012], [0.009, yw0 + 0.022], [0.013, ym], [0.009, yw1 - 0.022], [0.016, yw1 - 0.012], [0.012, yw1]], { seg: 12, at: [0, 0, Rw + 0.004], tint: 0.8 })], nW, 0.5));
  // ---- 仰莲三重 ----
  const up = (r0, y0, r1, y1, c) => (v) => [r0 + (r1 - r0) * Math.sin(v * Math.PI * 0.5) ** 0.75 + c * v ** 5 - 0.03 * k * ss(0.4, 1, v) * (1 - v), y0 + (y1 - y0) * (0.22 * v + 0.78 * v * v ** 0.35)];
  const nU = 24, hU = Math.PI / nU;
  add(lathe(D, [[R0 * 0.7, 0.49], [r * 0.93, 0.54], [r * 1.0, 0.68], [r * 0.99, 0.93]], { seg: 96, tint: 0.1 }));
  add(ring(petal(G, up(R0 * 0.72, 0.505, r * 1.2, 0.735, 0.05 * k), hU * 1.0, { bulge: 0.036 * k, rim: 0.013, flip: true, tint: 0.8 }), nU, 0));
  add(ring(petal(G, up(R0 * 0.72, 0.525, r * 1.14, 0.845, 0.045 * k), hU * 1.0, { bulge: 0.034 * k, flip: true, tint: 0.65 }), nU, 0.5));
  add(ring(petal(G, up(R0 * 0.72, 0.56, r * 1.06, 0.935, 0.035 * k), hU * 1.0, { bulge: 0.03 * k, flip: true, tint: 0.55 }), nU, 0));
  // 莲须：台侧一周细蕊
  add(ring([tube(G, curve([[0, 0.72, r * 1.0], [0, 0.82, r * 1.012], [0, 0.895, r * 1.012]], 5), 0.0042 * k, { seg: 5, tint: 0.7 }), sphere(G, [0, 0.9, r * 1.013], 0.0072 * k, { seg: 7, rings: 5, tint: 0.85 })], 132));
  // ---- 莲台面 ----
  add(lathe(G, [[r * 0.985, 0.915], [r * 1.0, 0.925], [r * 1.0, 0.94], [r * 0.985, 0.952], [r * 0.95, 0.957], [r * 0.93, 0.96], [0, 0.96]], { seg: 128, tint: 0.45 }), beads(G, r * 0.965, 0.957, 0.0085 * k));
  const by = {}; for (const m of L) (by[m.cls] ||= []).push(m);
  const meshes = Object.entries(by).map(([cls, a]) => ({ cls, ...concat(a) }));
  bakeAO(meshes, { res: 110, reach: 0.12, floor: true, strength: 0.9 });
  return meshes.map((m) => ({ cls: m.cls, ...compact(m) }));
}
/** 莲花座。顶面在 y = userData.top；r 为座面半径 */
export function lotusThrone(r = 0.62) {
  const key = r.toFixed(3); if (!cache.has(key)) { const g = assembleStatue({ meshes: build(r) }); cache.set(key, g.children); }
  const g = new THREE.Group(); for (const m of cache.get(key)) { const c = new THREE.Mesh(m.geometry, m.material); c.castShadow = c.receiveShadow = true; c.name = 'throne-' + m.name; g.add(c); }
  g.userData.top = 0.96; return g;
}
export { mandorla } from './mandorla.js';
