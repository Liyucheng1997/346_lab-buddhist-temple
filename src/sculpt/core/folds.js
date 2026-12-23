// 衣纹引擎：每条衣纹是贴在底面上的一条三维曲线，带法线标架；在求值点按“横向带符号距离”取不对称剖面：
// 一侧是陡而清楚的折口，另一侧是缓缓铺开的布面 —— 这是木雕衣纹的基本语汇，叠加后自然出现层层相压、收尖、分叉的节奏。
import { V } from '../anatomy.js';
import { curve, resample } from './kit.js';

export class Folds {
  constructor(base, cell = 0.05) { this.base = base; this.cell = cell; this.S = []; this.map = null; }
  // 最近点吸附：沿梯度走到底面上
  snap(p, n = 14) { const e = 1.5e-3, f = this.base; let q = p.slice(), g = [0, 1, 0]; for (let i = 0; i < n; i++) { const d = f(q[0], q[1], q[2]); g = [f(q[0] + e, q[1], q[2]) - f(q[0] - e, q[1], q[2]), f(q[0], q[1] + e, q[2]) - f(q[0], q[1] - e, q[2]), f(q[0], q[1], q[2] + e) - f(q[0], q[1], q[2] - e)]; const l = Math.hypot(...g) || 1; const m = l / (2 * e); g = g.map((v) => v / l); q = q.map((v, k) => v - g[k] * Math.max(-0.05, Math.min(0.05, d / Math.max(m, 0.4)))); if (Math.abs(d) < 2e-4) break; } return [q, g]; }
  /**
   * pts：大致的三维控制点；a 幅度；w 剖面宽（折口到脊顶的距离）；side ±1 决定哪一侧铺开（相对行进方向 × 法线）
   * type: 'step' 叠压折 | 'ridge' 圆脊 | 'cut' 阴刻；taper [起, 止] 端部收尖的比例
   */
  add(pts, o = {}) {
    const raw = resample(curve(pts, Math.max(24, pts.length * 10)), o.step ?? 0.012), P = [], N = [];
    for (const p of raw) { const [q, g] = o.snap === false ? [p, o.n] : this.snap(p); P.push(q); N.push(g); }
    // 吸附后平滑；若相邻点跳到了别的面上（断裂或法线突变），在该处把衣纹收尖，避免撕裂
    const n = P.length, bad = new Float32Array(n).fill(1), st = o.step ?? 0.012;
    for (let i = 1; i < n; i++) if (V.len(V.sub(P[i], P[i - 1])) > st * 2.6 || V.dot(N[i], N[i - 1]) < 0.72) for (let k = -7; k <= 7; k++) { const j = i + k; if (j >= 0 && j < n) bad[j] = Math.min(bad[j], Math.max(0, (Math.abs(k + 0.5) - 1.5) / 5.5)); }
    for (let it = 0; it < (o.smooth ?? 5); it++) for (const Q of [P, N]) { const C = Q.map((v) => v.slice()); for (let i = 1; i < n - 1; i++) Q[i] = C[i].map((v, k) => v * 0.5 + (C[i - 1][k] + C[i + 1][k]) * 0.25); }
    for (let i = 0; i < n; i++) N[i] = V.norm(N[i]);
    const T = P.map((p, i) => V.norm(V.sub(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]))), B = T.map((t, i) => V.norm(V.cross(t, N[i])));
    const tp = o.taper ?? [0.3, 0.3], A = P.map((_, i) => { const t = i / (n - 1), a = Math.min(1, tp[0] ? t / tp[0] : 1), b = Math.min(1, tp[1] ? (1 - t) / tp[1] : 1), f = (x) => Math.sin(x * Math.PI / 2) ** 1.2; return f(a) * f(b) * bad[i] ** 1.5 * (o.env ? o.env(t) : 1); });
    const w = o.w ?? 0.018, flat = new Float64Array(n * 11);
    for (let i = 0; i < n; i++) flat.set([...P[i], ...N[i], ...B[i], A[i] * (o.a ?? 0.01), w * (0.55 + 0.45 * Math.min(1, A[i] * 1.3))], i * 11);
    this.S.push({ f: flat, n, side: o.side ?? 1, type: o.type === 'ridge' ? 1 : o.type === 'cut' ? 2 : 0, reach: w * (o.type === 'cut' ? 3 : 3.7) }); this.map = null; return this;
  }
  build() {
    const c = this.cell, M = this.map = new Map();
    this.S.forEach((s, id) => { for (let i = 0; i < s.n; i++) { const x = s.f[i * 11], y = s.f[i * 11 + 1], z = s.f[i * 11 + 2], r = s.reach + 0.01; for (let a = Math.floor((x - r) / c); a <= Math.floor((x + r) / c); a++) for (let b = Math.floor((y - r) / c); b <= Math.floor((y + r) / c); b++) for (let d = Math.floor((z - r) / c); d <= Math.floor((z + r) / c); d++) { const k = (a + 512) + 1024 * ((b + 512) + 1024 * (d + 512)); let L = M.get(k); if (!L) M.set(k, L = []); const e = L[L.length - 1]; if (e && e[0] === id && e[2] >= i - 2) e[2] = i; else L.push([id, i, i]); } } });
  }
  /** 位移量（正为隆起）。normalHint 可省略 */
  at(x, y, z) {
    if (!this.map) this.build(); const c = this.cell, L = this.map.get((Math.floor(x / c) + 512) + 1024 * ((Math.floor(y / c) + 512) + 1024 * (Math.floor(z / c) + 512))); if (!L) return 0;
    let D = 0, last = -1, bd = 1e9, bs = null, bi = 0, bt = 0;
    const flush = () => {
      if (!bs || bd > 1e8) return; const f = bs.f, a = bi * 11, u = bt, v = 1 - u, b = a + 11;
      const px = x - (f[a] * v + f[b] * u), py = y - (f[a + 1] * v + f[b + 1] * u), pz = z - (f[a + 2] * v + f[b + 2] * u);
      const nx = f[a + 3] * v + f[b + 3] * u, ny = f[a + 4] * v + f[b + 4] * u, nz = f[a + 5] * v + f[b + 5] * u, dn = px * nx + py * ny + pz * nz;
      const tx = px - nx * dn, ty = py - ny * dn, tz = pz - nz * dn, l = Math.sqrt(tx * tx + ty * ty + tz * tz);
      const s = (px * (f[a + 6] * v + f[b + 6] * u) + py * (f[a + 7] * v + f[b + 7] * u) + pz * (f[a + 8] * v + f[b + 8] * u)) * bs.side >= 0 ? l : -l;
      const w = f[a + 10] * v + f[b + 10] * u, q0 = (Math.abs(dn) - w * 1.2 - 0.012) / (0.03 + w); if (q0 >= 1) return; const A = (f[a + 9] * v + f[b + 9] * u) * (q0 > 0 ? (1 - q0 * q0) ** 2 : 1);
      if (bs.type === 0) { if (s > 0) { const q = (Math.sqrt(s * s + 6e-6) - 0.00245) / w; D += A * q * Math.exp((1 - q * q) * 0.5); } else D -= 0.22 * A * Math.exp(-((s / (w * 0.9)) ** 2)) * Math.min(1, -s / (w * 0.35)); }
      else if (bs.type === 1) D += A * Math.exp(-((s / w) ** 2)); else D -= A * Math.exp(-((s / w) ** 2));
    };
    for (const [id, i0, i1] of L) {
      if (id !== last) { flush(); last = id; bd = 1e9; bs = this.S[id]; }
      const f = this.S[id].f, m = Math.min(i1, this.S[id].n - 2);
      for (let i = i0; i <= m; i++) { const a = i * 11, b = a + 11, ux = f[b] - f[a], uy = f[b + 1] - f[a + 1], uz = f[b + 2] - f[a + 2], px = x - f[a], py = y - f[a + 1], pz = z - f[a + 2]; let h = (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz + 1e-12); h = h < 0 ? 0 : h > 1 ? 1 : h; const dx = px - ux * h, dy = py - uy * h, dz = pz - uz * h, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = i; bt = h; } }
    }
    flush(); return D;
  }
}
