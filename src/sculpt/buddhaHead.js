// 佛头：通用头部生成器的“佛相”参数 + 石青螺发、低平肉髻、髻珠、白毫。
import { Sculpt } from './sdf.js';
import { Frame } from './anatomy.js';
import { smin, smax, ellipsoid, table } from './core/math.js';
import { makeHead, addHead } from './core/head.js';
import { sphere } from './core/kit.js';

const USH_C = [0, 0.475, -0.1], USH_R = [0.265, 0.2, 0.275], HAIR_T = 0.026, CZ = -0.07;
// 发际线（绕颅心方位角 φ，0 为正前方）：额前平缓弧线，鬓角绕耳前后
const HL = table([[0, 0.292], [0.3, 0.287], [0.55, 0.258], [0.75, 0.19], [0.9, 0.1], [1.02, 0.01], [1.12, -0.05], [1.2, -0.03], [1.3, 0.1], [1.4, 0.15], [1.62, 0.15], [1.78, 0.0], [1.95, -0.26], [3.2, -0.34]]);
const phi = (x, z) => Math.abs(Math.atan2(x, z - CZ));

/** 返回 {H, hair:Sculpt（发层，独立部件）, curls, meshes} */
export function buddhaHead(F, opt = {}) {
  const H = makeHead(opt.face), curlR = opt.curlR ?? 0.0215;
  addHead(F, H, { mat: 'skin' });
  const vol = (x, y, z) => smin(H.face(x, y, z) - HAIR_T, ellipsoid(x - USH_C[0], y - USH_C[1], z - USH_C[2], ...USH_R), 0.065);
  const hairS = new Sculpt([{ name: 'hair', tint: 0.5 }]);
  new Frame(hairS, F.o, F.s, F.R, F.mx).field((x, y, z) => smax(vol(x, y, z), (HL(phi(x, z)) - y) * 0.8, 0.012) * 0.8, [0, 0.2, -0.08], 0.8, { mat: 'hair', k: 0.002 });

  // 螺发：自发际线起逐行贪心铺排
  const grad = (p) => { const e = 1e-3, g = [vol(p[0] + e, p[1], p[2]) - vol(p[0] - e, p[1], p[2]), vol(p[0], p[1] + e, p[2]) - vol(p[0], p[1] - e, p[2]), vol(p[0], p[1], p[2] + e) - vol(p[0], p[1], p[2] - e)], l = Math.hypot(...g) || 1; return g.map((v) => v / l); };
  const C = [0, 0.18, -0.08], N = 16000, ga = Math.PI * (3 - Math.sqrt(5)), cand = [];
  for (let i = 0; i < N; i++) {
    const dy = 1 - (2 * (i + 0.5)) / N, rr = Math.sqrt(1 - dy * dy), a = ga * i, dir = [rr * Math.cos(a), dy, rr * Math.sin(a)]; let t = 0.95, p;
    for (let k = 0; k < 90; k++) { p = C.map((c, j) => c + dir[j] * t); const d = vol(...p); if (Math.abs(d) < 2e-4) break; t -= d * 0.8; }
    const above = p[1] - HL(phi(p[0], p[2])); if (above > curlR * 0.55) cand.push({ p, above });
  }
  cand.sort((a, b) => a.above - b.above);
  const jp = [0, 0.41, 0.6]; for (let k = 0; k < 90; k++) { const d = vol(...jp); if (Math.abs(d) < 2e-4) break; jp[2] -= d * 0.8; }
  const jn = grad(jp), jc = jp.map((v, i) => v + jn[i] * 0.014), curls = [], min2 = (curlR * 1.5) ** 2;
  const free = (p) => (p[0] - jc[0]) ** 2 + (p[1] - jc[1]) ** 2 + (p[2] - jc[2]) ** 2 > (0.05 + curlR * 0.75) ** 2;
  for (const { p, above } of cand) { if (!free(p)) continue; let ok = true; for (let j = curls.length - 1; j >= 0; j--) { const q = curls[j]; if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 < min2) { ok = false; break; } } if (ok) curls.push(p); }
  // 斥力松弛：让螺发在曲面上趋于均匀的密排（发际一行只沿发际滑动）
  const proj = (p) => { for (let k = 0; k < 4; k++) { const g = grad(p), d = vol(...p) * 0.85; p = p.map((v, i) => v - g[i] * d); } return p; };
  const Rr = curlR * 2.35;
  for (let it = 0; it < 70; it++) {
    const cell = new Map(), key = (p) => Math.floor(p[0] / Rr) * 7919 + Math.floor(p[1] / Rr) * 104729 + Math.floor(p[2] / Rr);
    curls.forEach((p, i) => { const k = key(p); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
    const mv = curls.map((p, i) => { const f = [0, 0, 0]; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of cell.get(key([p[0] + a * Rr, p[1] + b * Rr, p[2] + c * Rr])) || []) { if (j === i) continue; const q = curls[j], dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], d = Math.hypot(dx, dy, dz); if (d < Rr && d > 1e-6) { const w = (1 - d / Rr) ** 2 * curlR * 0.55 / d; f[0] += dx * w; f[1] += dy * w; f[2] += dz * w; } } return f; });
    curls.forEach((p, i) => { let q = proj(p.map((v, k) => v + mv[i][k])); const low = HL(phi(q[0], q[2])) + curlR * 0.55; if (q[1] < low) { q[1] = low; q = proj(q); } const dj = Math.hypot(q[0] - jc[0], q[1] - jc[1], q[2] - jc[2]), m = 0.045 + curlR * 0.55; if (dj < m) q = proj(q.map((v, k) => jc[k] + (v - jc[k]) * m / dj)); curls[i] = q; });
  }
  const pts = [], nrm = []; for (const p of curls) { pts.push(...F.p(p).map((v) => +v.toFixed(5))); nrm.push(...F.d(grad(p)).map((v) => +v.toFixed(4))); }
  const s = F.s, urna = [0, 0.172], uz = H.surfZ(...urna);
  const meshes = [
    sphere('buddhaGold', F.p(jc), 0.054 * s, { seg: 28, tint: 0.8 }), sphere('jewel', F.p(jc.map((v, i) => v + jn[i] * 0.016)), 0.0495 * s, { seg: 32, tint: 0 }),
    sphere('buddhaGold', F.p([urna[0], urna[1], uz - 0.006]), 0.021 * s, { seg: 24, tint: 0.95 }),
  ];
  return { H, hairS, meshes, curls: { type: 'curls', pts, nrm, r: +(curlR * s * 1.2).toFixed(6), h: 0.95 } };
}
