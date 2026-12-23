// 雕塑常用的标量函数、样条表、二维曲线距离与高度图
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ss = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const gauss = (x, w) => Math.exp(-((x / w) ** 2));
export const bell = (t) => { const u = 1 - t * t; return u > 0 ? u * u : 0; };
export const bell2 = (a, b) => { const u = 1 - a * a - b * b; return u > 0 ? u * u : 0; };
export function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
export function smax(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
export const smax0 = (a, b, k) => 0.5 * (a + b + Math.sqrt((a - b) * (a - b) + k * k)) - 0.5 * k; // 保零软最大
export function ellipsoid(x, y, z, a, b, c) {
  const ax = x / a, ay = y / b, az = z / c, k0 = Math.sqrt(ax * ax + ay * ay + az * az), bx = ax / a, by = ay / b, bz = az / c, k1 = Math.sqrt(bx * bx + by * by + bz * bz);
  return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(a, b, c);
}
export function capsule(x, y, z, a, b, ra, rb = ra) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = clamp01((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)), dx = px - bx * h, dy = py - by * h, dz = pz - bz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
}
// 单调三次插值，预采样为查找表
export function table(pts, n = 1024) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), m = pts.length, d = [], t = new Array(m).fill(0);
  for (let i = 0; i < m - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  t[0] = d[0]; t[m - 1] = d[m - 2];
  for (let i = 1; i < m - 1; i++) t[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  const herm = (x) => { let i = 0; while (i < m - 2 && x > xs[i + 1]) i++; const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * t[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * t[i + 1]; };
  const x0 = xs[0], x1 = xs[m - 1], lut = new Float64Array(n + 2); for (let i = 0; i <= n; i++) lut[i] = herm(x0 + (x1 - x0) * i / n); lut[n + 1] = lut[n];
  const sc = n / (x1 - x0);
  return (x) => { let f = (x - x0) * sc; if (!(f > 0)) return lut[0]; if (f >= n) return lut[n]; const i = f | 0; f -= i; return lut[i] + (lut[i + 1] - lut[i]) * f; };
}
// Catmull-Rom 二维样条
export function spline2(P, n = 8) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3))); } }
  out.push(P[P.length - 1].slice(0, 2)); return out;
}
/** 折线距离：返回 q(x,y,R) → [距离(带符号，行进方向左侧为正), 弧长参数 0..1]；超出 R 时返回 null */
export function polyDist(P) {
  const n = P.length - 1, L = [0]; for (let i = 0; i < n; i++) L.push(L[i] + Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1])); const T = L[n];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const out = [0, 0, 0];
  const f = (x, y, R = 1e9) => {
    if (x < x0 - R || x > x1 + R || y < y0 - R || y > y1 + R) return null;
    let best = 1e18, sg = 1, tt = 0, over = 0;
    for (let i = 0; i < n; i++) {
      const ax = P[i][0], ay = P[i][1], bx = P[i + 1][0] - ax, by = P[i + 1][1] - ay, px = x - ax, py = y - ay, l2 = bx * bx + by * by || 1e-12, h0 = (px * bx + py * by) / l2, h = h0 < 0 ? 0 : h0 > 1 ? 1 : h0;
      const dx = px - bx * h, dy = py - by * h, d = dx * dx + dy * dy;
      if (d < best - 1e-14) { best = d; sg = bx * py - by * px >= 0 ? 1 : -1; tt = L[i] + h * (L[i + 1] - L[i]); over = (i === 0 && h0 < 0) || (i === n - 1 && h0 > 1) ? 1 : 0; }
    }
    out[0] = Math.sqrt(best) * sg; out[1] = tt / T; out[2] = over; return out;
  };
  f.length2 = T; return f;
}
/** 高度图：把 fn(x,y) 采样到规则网格，以三次 B 样条取值（C2 连续），同时给出坡度系数 */
export class Relief {
  constructor(x0, y0, x1, y1, step, fn) {
    this.x0 = x0; this.y0 = y0; this.s = step; this.nx = Math.ceil((x1 - x0) / step) + 1; this.ny = Math.ceil((y1 - y0) / step) + 1;
    const { nx, ny } = this, H = this.H = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) H[i + nx * j] = fn(x0 + i * step, y0 + j * step);
    this.bake();
  }
  bake() {
    const { nx, ny, H, s } = this, K = this.K = new Float32Array(nx * ny).fill(1);
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const p = i + nx * j, a = (H[p + 1] - H[p - 1]) / (2 * s), b = (H[p + nx] - H[p - nx]) / (2 * s); K[p] = 1 / Math.sqrt(1 + a * a + b * b); }
  }
  at(x, y) {
    let u = (x - this.x0) / this.s, v = (y - this.y0) / this.s; const { nx, ny, H } = this;
    if (u < 1) u = 1; else if (u > nx - 2.001) u = nx - 2.001; if (v < 1) v = 1; else if (v > ny - 2.001) v = ny - 2.001;
    const i = u | 0, j = v | 0, f = u - i, g = v - j, f2 = f * f, f3 = f2 * f, g2 = g * g, g3 = g2 * g;
    const a0 = (1 - 3 * f + 3 * f2 - f3) / 6, a1 = (4 - 6 * f2 + 3 * f3) / 6, a2 = (1 + 3 * f + 3 * f2 - 3 * f3) / 6, a3 = f3 / 6;
    const b0 = (1 - 3 * g + 3 * g2 - g3) / 6, b1 = (4 - 6 * g2 + 3 * g3) / 6, b2 = (1 + 3 * g + 3 * g2 - 3 * g3) / 6, b3 = g3 / 6;
    let p = i - 1 + nx * (j - 1), r = 0;
    r += b0 * (a0 * H[p] + a1 * H[p + 1] + a2 * H[p + 2] + a3 * H[p + 3]); p += nx;
    r += b1 * (a0 * H[p] + a1 * H[p + 1] + a2 * H[p + 2] + a3 * H[p + 3]); p += nx;
    r += b2 * (a0 * H[p] + a1 * H[p + 1] + a2 * H[p + 2] + a3 * H[p + 3]); p += nx;
    r += b3 * (a0 * H[p] + a1 * H[p + 1] + a2 * H[p + 2] + a3 * H[p + 3]); return r;
  }
  k(x, y) { const i = Math.round((x - this.x0) / this.s), j = Math.round((y - this.y0) / this.s); return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? 1 : this.K[i + this.nx * j]; }
}
export function memo3(fn) { let a = NaN, b = NaN, c = NaN, v = 0; return (x, y, z) => { if (x !== a || y !== b || z !== c) { a = x; b = y; c = z; v = fn(x, y, z); } return v; }; }
