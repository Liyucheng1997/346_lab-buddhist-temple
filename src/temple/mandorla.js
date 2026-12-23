// 背光：镂空火焰（逐根扫掠的 S 形焰舌，三层相叠）+ 缠枝卷草环 + 联珠 + 放射光芒 + 头光莲花。
// 单位与坐佛一致、原点在座面中心，与造像同缩放、同位置即可对齐头部。
import * as THREE from 'three';
import { assembleStatue } from '../sculpt/pool.js';
import { meshFrom, sphere, tube, lathe, curve, grid, resample } from '../sculpt/core/kit.js';
import { concat, compact } from '../sculpt/core/build.js';
import { bakeAO } from '../sculpt/core/ao.js';
import { ss, mix, gauss } from '../sculpt/core/math.js';

const rnd = (n) => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
/** 焰舌/叶片：平面曲线 + 菱脊截面，两端收尖。w(t) 半宽、z 起伏 */
function blade(cls, pts, w, h, z0, { tint = 0.7, zc = 0, pow = 0.55, head = 0 } = {}) {
  const n = pts.length, pos = [], idx = [], cv = [], ao = [];
  const prof = [[-1, 0, 0.75], [-0.52, 0.62, 0.45], [0, 1, 0.9], [0.52, 0.62, 0.45], [1, 0, 0.75], [0.6, -0.35, 0.5], [-0.6, -0.35, 0.5]], m = prof.length;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const W = w * (head + (1 - head) * Math.pow(Math.min(1, t / 0.3), 0.7)) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.2)), pow), H = h * (0.35 + 0.65 * W / w), z = z0 + zc * Math.sin(Math.PI * t);
    for (const [s, k, c] of prof) { pos.push(pts[i][0] - dy * s * W, pts[i][1] + dx * s * W, z + k * H); cv.push(c); ao.push(0.4 + 0.6 * Math.min(1, t * 3)); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; idx.push(a, b, c, b, d, c); }
  return meshFrom(cls, pos, idx, { tint, curv: (i) => cv[i], ao: (i) => ao[i] });
}
// 由起点、初始方向与转角函数生成平面曲线
function flow(p, ang, len, turn, n = 22) { const out = [[p[0], p[1]]]; let [x, y] = p; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = ang + turn(t); x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; out.push([x, y]); } return out; }
const spiral = (c, r0, a0, turns, dir, n = 34) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = a0 + dir * turns * Math.PI * 2 * t, r = r0 * Math.pow(1 - t, 0.75) + r0 * 0.12; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; });

// 缠枝卷草环：主蔓沿环起伏，每个半波内侧生一卷须与三片叶
function scrollRing(G, c, r0, r1, z, units, k = 1) {
  const L = [], rm = (r0 + r1) / 2, a = (r1 - r0) / 2, P = (th, q) => [c[0] + Math.cos(th) * (rm + q * a), c[1] + Math.sin(th) * (rm + q * a)], n = units * 2, st = Math.PI * 2 / n;
  const main = Array.from({ length: n * 14 }, (_, i) => { const th = i / (n * 14) * Math.PI * 2; return [...P(th + Math.PI / 2, 0.62 * Math.sin(th * units)), z]; });
  L.push(tube(G, main, 0.0042 * k, { seg: 6, closed: true, up: [0, 0, 1], tint: 0.8 }));
  for (let i = 0; i < n; i++) {
    const th = Math.PI / 2 + (i + 0.5) * st, s = i % 2 ? -1 : 1, sc = a * 0.62, q = P(th, -0.14 * s), base = th;
    const sp = spiral(q, sc, base + (s > 0 ? Math.PI * 0.75 : -Math.PI * 0.25) , 1.25, s, 26);
    L.push(blade(G, sp, 0.0052 * k, 0.0065 * k, z, { head: 0.8, tint: 0.8, pow: 0.35 })); L.push(sphere(G, [q[0], q[1], z + 0.002], [0.0058 * k, 0.0058 * k, 0.005 * k], { seg: 8, tint: 0.9 }));
    for (const [da, ln, bend] of [[0.9, 0.95, 1.4], [2.1, 0.75, -1.5], [-0.9, 0.7, -1.3]]) { const g = base + da * s, o = [q[0] + Math.cos(g) * sc * 0.95, q[1] + Math.sin(g) * sc * 0.95]; L.push(blade(G, flow(o, g + 0.5 * s, a * ln, (t) => bend * s * t, 10), 0.0085 * k, 0.005 * k, z - 0.001, { tint: 0.65, pow: 0.7 })); }
  }
  return L;
}
const rimRing = (G, c, r, w, z, seg = 160, tint = 0.8) => tube(G, Array.from({ length: seg }, (_, i) => { const a = i / seg * Math.PI * 2; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z]; }), w, { seg: 7, closed: true, up: [0, 0, 1], tint });
const beadRing = (G, c, r, b, z) => { const n = Math.round(Math.PI * 2 * r / (b * 2.25)); return Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return sphere(G, [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z], b, { seg: 8, rings: 5, tint: 0.85 }); }); };
const disc = (cls, c, r0, r1, z, f, nu = 144, nv = 8, tint = 0.4) => grid(cls, nu, nv, (u, v) => { const a = u * Math.PI * 2, r = mix(r1, r0, v), h = f ? f(a, r) : 0; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z + h, 0.5 + h * 30]; }, { closedU: true, tint, flip: false });

function finishMeshes(L, ao) { for (const m of L.flat(4)) for (let i = 2; i < m.col.length; i += 3) m.col[i] *= 0.5; const by = {}; // 背光整体压暗，让位于主尊
  for (const m of L.flat(4)) (by[m.cls] ||= []).push(m); const M = Object.entries(by).map(([cls, a]) => ({ cls, ...concat(a) })); bakeAO(M, { res: 140, reach: 0.05, floor: false, strength: 0.8, ...ao }); return M.map((m) => ({ cls: m.cls, ...compact(m) })); }

/** 沿外轮廓 outline(s∈[0,1]→[x,y])（自一侧底部经顶到另一侧）布置火焰 */
function flames(outline, z, size, count, seed = 0, yMin = 0.02) {
  const G = 'oldGold', L = [], N = 400, pts = Array.from({ length: N + 1 }, (_, i) => outline(i / N)); const cum = [0]; for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const at = (s) => { const d = Math.max(0, Math.min(0.9999, s)) * cum[N]; let i = 0; while (cum[i + 1] < d) i++; const t = (d - cum[i]) / (cum[i + 1] - cum[i]), a = pts[i], b = pts[i + 1]; return [[mix(a[0], b[0], t), mix(a[1], b[1], t)], Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  const rows = [{ n: count, off: 0.5, len: 1.55, w: 0.085, z: -0.012, lean: 0.85, cls: 'darkGold', tint: 0.6 }, { n: count, off: 0, len: 1.25, w: 0.1, z: 0, lean: 0.62, cls: G, tint: 0.8 }, { n: Math.round(count * 1.0), off: 0.35, len: 0.72, w: 0.085, z: 0.011, lean: 0.36, cls: G, tint: 0.95 }];
  for (const [ri, R] of rows.entries()) for (let side = 0; side < 2; side++) for (let i = 0; i < R.n; i++) {
    const s = 0.5 * (i + R.off) / R.n, [p0, ta0] = at(side ? 1 - s : s); let p = p0; const m = side ? -1 : 1; // side 0：自右下向上
    const ta = side ? ta0 + Math.PI : ta0; // 统一为“向上”的切向
    if (p[1] < yMin) continue; const j = rnd(i * 7.3 + ri * 31 + seed), up = ss(0.0, 1.0, s * 2), len = size * R.len * mix(0.72, 1.3, up) * (0.86 + 0.28 * j) * (i % 2 ? 0.8 : 1.06);
    // 起步沿切向上行，先向外荡开，再被热气提起，尖端回卷
    const out = -m; const a0 = ta + out * R.lean * mix(1, 0.75, up); const A = 0.62 + 0.25 * j; const target = Math.PI / 2; const back = Math.atan2(Math.sin(target - a0), Math.cos(target - a0));
    const crv = flow([p[0] - Math.cos(a0) * size * 0.12, p[1] - Math.sin(a0) * size * 0.12], a0, len, (t) => out * 0.25 * Math.sin(Math.PI * t * 1.6) + back * ss(0.1, 0.75, t) * A + m * 0.8 * ss(0.66, 1, t) * (0.6 + 0.6 * j), 24);
    L.push(blade(R.cls, crv, size * R.w * (0.9 + 0.3 * j), size * 0.085, z + R.z, { tint: R.tint, zc: size * 0.05, pow: 0.72, head: 0.35 }));
    if (ri === 1 && i % 2 === 0) { // 焰根的卷涡
      const q = [p[0] + Math.cos(a0) * size * 0.06, p[1] + Math.sin(a0) * size * 0.06]; L.push(blade(G, spiral(q, size * 0.12, a0 + Math.PI, 1.1, -m, 20), size * 0.026, size * 0.045, z + 0.014, { head: 0.6, tint: 0.9, pow: 0.4 })); }
  }
  return L;
}

let _b = null;
/** opt.headY：头光中心高度（坐佛局部单位） */
export function buddhaMandorla(opt = {}) {
  const hy = opt.headY ?? 0.93, hc = [0, hy, -0.225], bc = [0, 0.47, -0.3], G = 'oldGold', D = 'darkGold';
  if (!_b) {
    const L = [];
    // 头光
    L.push(disc(D, hc, 0.02, 0.232, hc[2] - 0.012, (a, r) => 0.004 * Math.cos(a * 48) * ss(0.13, 0.17, r)), rimRing(G, hc, 0.232, 0.0055, hc[2] - 0.006), beadRing(G, hc, 0.2425, 0.0048, hc[2] - 0.006), rimRing(G, hc, 0.253, 0.0045, hc[2] - 0.006));
    for (let i = 0; i < 16; i++) for (const [off, rr, w, z, t] of [[0.5, 0.215, 0.03, -0.006, 0.5], [0, 0.2, 0.031, 0, 0.8]]) { const a = (i + off) / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); L.push(blade(G, Array.from({ length: 12 }, (_, q) => { const r = mix(0.06, rr, q / 11); return [hc[0] + c * r, hc[1] + s * r]; }), w, 0.013, hc[2] + z, { tint: t, pow: 0.6, head: 0.5 })); }
    L.push(scrollRing(G, hc, 0.258, 0.318, hc[2] - 0.008, 11, 0.95), rimRing(G, hc, 0.323, 0.005, hc[2] - 0.006), beadRing(G, hc, 0.3325, 0.0045, hc[2] - 0.006), rimRing(G, hc, 0.342, 0.005, hc[2] - 0.006));
    // 身光：内盘放射光芒 + 卷草环
    const rb = 0.545; L.push(disc(D, bc, 0.05, rb, bc[2] - 0.016, (a, r) => 0.005 * Math.pow(0.5 + 0.5 * Math.cos(a * 60 + 2.0 * Math.sin(r * 22) * (Math.round(a / (Math.PI * 2) * 60) % 2)), 2), 360, 26, 0.45));
    L.push(rimRing(G, bc, rb, 0.0065, bc[2] - 0.004), beadRing(G, bc, rb + 0.0125, 0.0058, bc[2] - 0.004), rimRing(G, bc, rb + 0.025, 0.005, bc[2] - 0.004), scrollRing(G, bc, rb + 0.031, rb + 0.103, bc[2] - 0.006, 21, 1.1), rimRing(G, bc, rb + 0.109, 0.006, bc[2] - 0.003));
    // 火焰：沿两圆并集外缘上行，在顶端合为舟形尖焰
    const Rb = rb + 0.112, Rh = 0.35, oc = [0, 0.62], hit = (c, R, a) => { const dx = Math.cos(a), dy = Math.sin(a), ox = oc[0] - c[0], oy = oc[1] - c[1], b = ox * dx + oy * dy, q = b * b - (ox * ox + oy * oy - R * R); return q < 0 ? -1 : -b + Math.sqrt(q); };
    const outline = (s) => { const a = -0.72 + s * (Math.PI + 1.44); let r = 0, wsum = 0; for (let k = -6; k <= 6; k++) { const q = a + k * 0.035, h = Math.max(hit(hc, Rh, q), hit(bc, Rb, q)), w = Math.exp(-k * k / 12); r += h * w; wsum += w; } r = r / wsum + 0.0; const peak = 0.055 * gauss(a - Math.PI / 2, 0.22); return [oc[0] + Math.cos(a) * (r + peak), oc[1] + Math.sin(a) * (r + peak)]; };
    L.push(tube(G, Array.from({ length: 181 }, (_, i) => [...outline(i / 180), bc[2]]), 0.0062, { seg: 7, up: [0, 0, 1], tint: 0.85 }));
    L.push(flames(outline, bc[2] - 0.004, 0.23, 24));
    // 顶端摩尼宝珠
    const t = outline(0.5); L.push(sphere('jewel', [0, t[1] + 0.045, bc[2] + 0.02], [0.027, 0.03, 0.02], { seg: 24, tint: 0 }), rimRing(G, [0, t[1] + 0.045], 0.033, 0.005, bc[2] + 0.016, 40)); for (const s of [1, -1]) for (let i = 0; i < 4; i++) L.push(blade(G, flow([s * (0.012 + 0.02 * i), t[1] + 0.012 - i * 0.006], Math.PI / 2 - s * (0.12 + i * 0.3), 0.27 - i * 0.045, (q) => s * (0.55 + 0.12 * i) * Math.sin(q * Math.PI * 1.25) * 0.9, 24), 0.02 - i * 0.002, 0.018, bc[2] + 0.006 - i * 0.004, { tint: 0.85, pow: 0.75, head: 0.4 }));
    _b = assembleStatue({ meshes: finishMeshes(L) }).children;
  }
  const g = new THREE.Group(); for (const m of _b) { const c = new THREE.Mesh(m.geometry, m.material); c.castShadow = c.receiveShadow = true; c.name = 'mandorla-' + m.name; g.add(c); }
  g.position.y = 0; g.userData.headCenter = hc; return g;
}

/** 通用舟形火焰背光（弥勒等）：中心在原点，宽 w、高 h；opt.headY/headR 头光位置 */
const gen = new Map();
export function mandorla(w = 1.7, h = 2.4, opt = {}) {
  const hy = opt.headY ?? h * 0.22, hr = opt.headR ?? w * 0.21, key = [w, h, hy, hr].join();
  if (!gen.has(key)) {
    const G = 'oldGold', D = 'darkGold', L = [], k = w / 1.7, a0 = w * 0.36, b0 = h * 0.4;
    const boat = (q) => (s) => { const a = -Math.PI / 2 + 0.001 + s * (Math.PI * 2 - 0.002), sy = Math.sin(a), cx = Math.cos(a) * (1 - 0.3 * Math.max(sy, 0) ** 2.2); return [cx * a0 * q, sy * b0 * q]; };
    const plate = grid(D, 220, 24, (u, v) => { const p = boat(1 - v * 0.98)(u), an = Math.atan2(p[1] - hy * 0.4, p[0]), z = 0.006 * Math.pow(0.5 + 0.5 * Math.cos(an * 64), 2); return [p[0], p[1], z - 0.012, 0.5 + z * 25]; }, { tint: 0.45, flip: false }); L.push(plate);
    const loop = (q, r, z) => tube(G, resample(Array.from({ length: 260 }, (_, i) => [...boat(q)(i / 259), z]), 0.02), r, { seg: 7, up: [0, 0, 1], tint: 0.85 });
    L.push(loop(1, 0.012 * k, 0), loop(0.86, 0.008 * k, 0)); const bd = resample(Array.from({ length: 260 }, (_, i) => [...boat(0.93)(i / 259), 0.003]), 0.026 * k); L.push(bd.map((p) => sphere(G, p, 0.0095 * k, { seg: 8, rings: 5, tint: 0.85 })));
    const hc = [0, hy, 0.03]; L.push(disc(D, hc, 0.02, hr, 0.022, null), rimRing(G, hc, hr, 0.012 * k, 0.026), scrollRing(G, hc, hr * 0.68, hr * 0.96, 0.03, 12, 1.5 * k), rimRing(G, hc, hr * 0.66, 0.009 * k, 0.03)); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); L.push(blade(G, Array.from({ length: 12 }, (_, q) => { const r = mix(hr * 0.12, hr * 0.64, q / 11); return [c * r, hy + s * r]; }), hr * 0.12, 0.02 * k, 0.026, { tint: 0.8, pow: 0.6, head: 0.5 })); }
    L.push(flames((s) => boat(1)(s), 0, 0.3 * k, 30, 5, -h));
    gen.set(key, assembleStatue({ meshes: finishMeshes(L) }).children);
  }
  const g = new THREE.Group(); for (const m of gen.get(key)) { const c = new THREE.Mesh(m.geometry, m.material); c.castShadow = c.receiveShadow = true; g.add(c); } return g;
}
