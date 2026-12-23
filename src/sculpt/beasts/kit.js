// 石作/琉璃作雕刻引擎：在 SDF 思路上专门为“带鳞、带毛、带卷”的瑞兽重写。
// 与造像引擎的区别：样条扫掠体（带弧长/环向坐标，可叠鳞、腹甲、背鳍、毛沟）、螺旋卷毛、
// 可嵌套可缩放的组、逐级裁剪列表。场为“近似距离”，网格器按 1.5 倍利普希茨余量处理。

const ADD = 0, SUB = 1, INTER = 2;
const { sqrt, abs, max, min, sin, cos, floor, PI, hypot, atan2 } = Math;

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  orth: (a, n) => { const d = V.dot(a, n); return [a[0] - n[0] * d, a[1] - n[1] * d, a[2] - n[2] * d]; },
  rotAx: (v, k, a) => { const c = cos(a), s = sin(a), x = V.cross(k, v), d = V.dot(k, v) * (1 - c); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; },
};
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function smin(a, b, k) { if (k <= 0) return a < b ? a : b; const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }
export const smax = (a, b, k) => -smin(-a, -b, k);
export function rng(seed = 1) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 欧拉 XYZ（同 three.js），列为局部轴
export function rotMat(rx = 0, ry = 0, rz = 0) {
  const cx = cos(rx), sx = sin(rx), cy = cos(ry), sy = sin(ry), cz = cos(rz), sz = sin(rz);
  return [cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz, cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz, -sy, sx * cy, cx * cy];
}
// 由局部轴 x、y、z 组成旋转矩阵（行主序，列为轴）
export const basis = (x, y, z) => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
// z 轴朝 n、y 轴尽量朝 up 的矩阵
export function lookR(n, up = [0, 1, 0]) { const z = V.norm(n); let y = V.orth(up, z); if (V.len(y) < 1e-4) y = V.orth([1, 0, 0.3], z); y = V.norm(y); return basis(V.cross(y, z), y, z); }
const toR = (o) => o.R || (o.rot ? rotMat(...o.rot) : null);

// ---------- 曲线 ----------
export function catmull(P, n) { // 向心 Catmull-Rom 简化版（均匀参数），返回 n+1 点
  const m = P.length - 1, out = [];
  const g = (i) => i < 0 ? V.sub(V.mul(P[0], 2), P[1]) : i > m ? V.sub(V.mul(P[m], 2), P[m - 1]) : P[i];
  for (let q = 0; q <= n; q++) {
    const f = q / n * m, i = min(floor(f), m - 1), t = f - i, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), t2 = t * t, t3 = t2 * t;
    out.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)));
  }
  return out;
}
export function resample(pts, n) { // 等弧长
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + V.len(V.sub(pts[i], pts[i - 1])));
  const T = L[L.length - 1], out = []; let j = 0;
  for (let q = 0; q <= n; q++) { const s = q / n * T; while (j < L.length - 2 && L[j + 1] < s) j++; out.push(V.lerp(pts[j], pts[j + 1], (s - L[j]) / (L[j + 1] - L[j] || 1))); }
  return out;
}
// 平面内按曲率积分的卷曲线：起点 p，方向 d，绕轴 ax 弯；曲率从 k0 线性变到 k1（弧度/单位长），ease 控制末端收卷
export function curlPath(p, d, ax, len, k0, k1, ease = 2, n = 28, lift = 0) {
  const out = [p]; let q = p, v = V.norm(d); ax = V.norm(ax); const ds = len / n;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, k = k0 + (k1 - k0) * t ** ease; v = V.rotAx(v, ax, k * ds); q = V.mad(q, v, ds); if (lift) q = V.mad(q, ax, lift * ds); out.push(q); }
  return out;
}
export const prof = (x) => typeof x === 'function' ? x : typeof x === 'number' ? () => x : (t) => { // [[t,v],...] 平滑插值
  if (t <= x[0][0]) return x[0][1]; for (let i = 1; i < x.length; i++) if (t <= x[i][0]) { const a = x[i - 1], b = x[i], u = (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * (u * u * (3 - 2 * u) * 0.5 + u * 0.5); } return x[x.length - 1][1];
};

// ---------- 浮雕函数（返回向外凸起高度） ----------
// 叠瓦鱼鳞：u 环向（整数为片距），v 轴向（整数为行距，鳞尖朝 +v）。返回 0..1
export function scaleH(u, v, rim = 0.26, soft = 0.24) {
  const f = floor(v), one = (j) => {
    const o = (j & 1) * 0.5, c = Math.round(u - o) + o, lu = (u - c) * 2, lv = v - j, e = 1 + 0.92 * sqrt(max(0, 1 - lu * lu)) - lv; // e：到鳞缘的距离
    let h = 0.16 + 0.36 * lv - 0.14 * lu * lu;
    if (e < rim + soft) h += 0.2 * sstep(rim + soft, soft + rim * 0.4, e); else h += 0.12 * max(0, 1 - abs(lu) * 4.5); // 鳞缘起线 + 中脊
    E = e; return h;
  };
  let E = 0; const h1 = one(f - 1), e1 = E;
  if (e1 >= soft) return h1;
  const h0 = one(f); return e1 <= 0 ? h0 : h0 + (max(h1, h0) - h0) * sstep(0, soft, e1);
}
// 毛沟：a∈[-1,1]，n 股，V 形窄沟。返回 -1..0
export function groove(a, n, w = 0.5) { let f = (a * 0.5 + 0.5) * n; f = f - floor(f); const e = min(f, 1 - f) * 2; return e < w ? -sstep(w, 0, e) : 0; }

// ---------- 求值 ----------
function evalL(P, x, y, z) {
  let d = 1e9;
  for (let i = 0, n = P.length; i < n; i++) {
    const p = P[i], ex = x - p.cx, ey = y - p.cy, ez = z - p.cz, bd = sqrt(ex * ex + ey * ey + ez * ez) - p.br;
    if (p.op === ADD) { if (bd > d + p.k) continue; d = smin(d, p.f(x, y, z), p.k); }
    else if (p.op === SUB) { if (bd >= p.k - d) continue; d = smax(d, -p.f(x, y, z), p.k); }
    else d = smax(d, p.f(x, y, z), p.k);
  }
  return d;
}
const LIP = 1.6;
function cullL(P, x, y, z, rb, dc) {
  const out = [];
  for (let i = 0, n = P.length; i < n; i++) {
    const p = P[i], ex = x - p.cx, ey = y - p.cy, ez = z - p.cz, lb = sqrt(ex * ex + ey * ey + ez * ez) - p.br - rb;
    if (p.op === ADD ? lb < dc + LIP * rb + p.k : p.op === SUB ? lb < p.k - dc + LIP * rb : true) out.push(p.cut ? p.cut(x, y, z, rb) : p);
  }
  return out;
}
export { evalL, cullL };

export class Carve {
  constructor() { this.P = []; }
  eval(x, y, z) { return evalL(this.P, x, y, z); }
  _push(f, c, br, o = {}, cut) {
    const p = { f, cx: c[0], cy: c[1], cz: c[2], br, k: o.k ?? 0, op: o.op === 'sub' ? SUB : o.op === 'inter' ? INTER : ADD, cut: null };
    if (o.clip) { // 半空间：保留 dot(p-c,n)<=0，ck 为圆角
      const [cc, nn, ck = 0] = o.clip, n = V.norm(nn), g = f; p.f = (x, y, z) => smax(g(x, y, z), (x - cc[0]) * n[0] + (y - cc[1]) * n[1] + (z - cc[2]) * n[2], ck);
    } else if (cut) p.cut = (x, y, z, rb) => { const q = { ...p, f: cut(x, y, z, rb) }; return q; };
    if (o.relief) { const g = p.f, R = o.relief, amp = o.amp ?? 0.05; p.f = (x, y, z) => { const d = g(x, y, z); return d > amp * 4 ? d - amp : d - R(x, y, z); }; p.br += amp; p.cut = null; }
    this.P.push(p); return this;
  }
  sphere(c, r, o) { const [a, b, e] = c; return this._push((x, y, z) => { x -= a; y -= b; z -= e; return sqrt(x * x + y * y + z * z) - r; }, c, r, o); }
  ellipsoid(c, r, o = {}) {
    const R = toR(o), [a, b, e] = c, [rx, ry, rz] = r;
    return this._push((x, y, z) => {
      x -= a; y -= b; z -= e;
      if (R) { const u = R[0] * x + R[3] * y + R[6] * z, v = R[1] * x + R[4] * y + R[7] * z; z = R[2] * x + R[5] * y + R[8] * z; x = u; y = v; }
      const ax = x / rx, ay = y / ry, az = z / rz, k0 = sqrt(ax * ax + ay * ay + az * az), bx = ax / rx, by = ay / ry, bz = az / rz, k1 = sqrt(bx * bx + by * by + bz * bz);
      return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -min(rx, ry, rz);
    }, c, max(rx, ry, rz), o);
  }
  cone(a, b, ra, rb = ra, o = {}) { return this.tube([a, b], { ...o, r: [[0, ra], [1, rb]], n: 1 }); }
  box(c, h, o = {}) {
    const R = toR(o), rd = o.round ?? 0, [a, b, e] = c;
    return this._push((x, y, z) => {
      x -= a; y -= b; z -= e;
      if (R) { const u = R[0] * x + R[3] * y + R[6] * z, v = R[1] * x + R[4] * y + R[7] * z; z = R[2] * x + R[5] * y + R[8] * z; x = u; y = v; }
      const qx = abs(x) - h[0] + rd, qy = abs(y) - h[1] + rd, qz = abs(z) - h[2] + rd, mx = max(qx, 0), my = max(qy, 0), mz = max(qz, 0);
      return sqrt(mx * mx + my * my + mz * mz) + min(max(qx, qy, qz), 0) - rd;
    }, c, hypot(...h), o);
  }
  torus(c, R0, r, o = {}) { // 轴为局部 z
    const R = toR(o), [a, b, e] = c;
    return this._push((x, y, z) => {
      x -= a; y -= b; z -= e;
      if (R) { const u = R[0] * x + R[3] * y + R[6] * z, v = R[1] * x + R[4] * y + R[7] * z; z = R[2] * x + R[5] * y + R[8] * z; x = u; y = v; }
      const q = sqrt(x * x + y * y) - R0; return sqrt(q * q + z * z) - r;
    }, c, R0 + r, o);
  }
  cyl(c, r, h, o = {}) { // 轴为局部 z，半高 h
    const R = toR(o), rd = o.round ?? 0, [a, b, e] = c;
    return this._push((x, y, z) => {
      x -= a; y -= b; z -= e;
      if (R) { const u = R[0] * x + R[3] * y + R[6] * z, v = R[1] * x + R[4] * y + R[7] * z; z = R[2] * x + R[5] * y + R[8] * z; x = u; y = v; }
      const dx = sqrt(x * x + y * y) - r + rd, dy = abs(z) - h + rd, mx = max(dx, 0), my = max(dy, 0);
      return min(max(dx, dy), 0) + sqrt(mx * mx + my * my) - rd;
    }, c, hypot(r, h), o);
  }
  field(f, c, br, o) { return this._push(f, c, br, o); }
  local(f, c, R, br, o) { // 局部坐标场
    const [a, b, e] = c;
    return this._push((x, y, z) => { x -= a; y -= b; z -= e; return f(R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z); }, c, br, o);
  }
  /** 扫掠体。pts 控制点；o: r 或 w(半宽)/h(半厚)，up 厚度方向参考(向量或 t=>向量)，n 采样段数，raw 不再样条化
   *  scales:{n,k,amp,from,to}  belly:{amp,k,width}  fin:{h,th,pitch,lean}  hair:{n,amp,w}  relief:(q)=>高度  */
  tube(pts, o = {}) {
    const np = o.n ?? max(8, (pts.length - 1) * 8);
    const C = np === 1 ? pts : resample(o.raw ? pts : catmull(pts, max(64, np * 3)), np);
    const W = prof(o.w ?? o.r ?? 0.05), H = prof(o.h ?? o.w ?? o.r ?? 0.05), N = C.length;
    const tw = o.twist ? prof(o.twist) : null, upf = typeof o.up === 'function' ? o.up : () => o.up;
    const T = [], X = new Float64Array(N * 12); let s = 0, sh = 0, prevV = null; const S0 = [], SH = [];
    for (let i = 0; i < N; i++) T.push(V.norm(V.sub(C[min(i + 1, N - 1)], C[max(i - 1, 0)])));
    for (let i = 0; i < N; i++) {
      const t = N > 1 ? i / (N - 1) : 0; if (i) { const l = V.len(V.sub(C[i], C[i - 1])); s += l; sh += l / max(1e-4, 0.5 * (max(W(t), H(t)) + X[(i - 1) * 12 + 9])); }
      S0.push(s); SH.push(sh);
      let u = upf(t, T[i]); let v;
      if (u) v = V.orth(u, T[i]); else v = V.orth(prevV || (abs(T[i][1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]), T[i]);
      if (V.len(v) < 1e-3) v = V.orth(prevV || [0.3, 0.5, 0.8], T[i]);
      v = V.norm(v); if (tw) v = V.rotAx(v, T[i], tw(t)); prevV = v;
      const uu = V.cross(v, T[i]);
      X.set([...C[i], ...uu, ...v, max(W(t), H(t)), W(t), H(t)], i * 12);
    }
    const len = s, relief = [], ro = o;
    let amp = 0;
    if (o.scales) { const q = o.scales, fr = q.from ?? 0, to = q.to ?? 1, kk = q.k ?? 1.55, nn = q.n ?? 14; amp = max(amp, q.amp); const bw = o.belly ? (o.belly.width ?? 0.8) : -1; relief.push((c) => { const off = PI - abs(c.th); // 腹部中心在 th=±π（-V 方向）
      const m = (bw > 0 ? sstep(bw * 0.92, bw * 1.1, off) : 1) * sstep(fr - 0.012, fr + 0.012, c.t) * sstep(to + 0.012, to - 0.012, c.t); return m > 0 ? m * c.r * q.amp * scaleH(c.th / (2 * PI) * nn, c.sh * nn / (2 * PI) * kk + 100) : 0; }); }
    if (o.belly) { const q = o.belly, bw = q.width ?? 0.8; amp = max(amp, q.amp); relief.push((c) => { const off = PI - abs(c.th); if (off > bw * 1.02) return 0; let f = c.sh * (q.k ?? 2.2); f -= floor(f); return sstep(bw * 1.02, bw * 0.9, off) * c.r * q.amp * (f < 0.86 ? 0.35 + 0.65 * f / 0.86 : 0.1 + 0.9 * (1 - sstep(0.86, 1, f))); }); }
    if (o.hair) { const q = o.hair; amp = max(amp, q.amp); const nn = q.n ?? 3; relief.push((c) => q.amp * c.r * groove(clamp(c.a, -0.999, 0.999), nn, q.w ?? 0.72) * (q.both || c.b > 0 ? 1 : 0.3) * sstep(0, 0.06, c.t) * sstep(1.02, 0.8, c.t)); }
    if (o.relief) { relief.push((c) => c.r * o.relief(c)); amp = max(amp, o.amp ?? 0.3); }
    const fin = o.fin, nr = relief.length, capF = o.cap ?? 1;
    const rmax = X.reduce((m, v, i) => i % 12 === 9 && v > m ? v : m, 0);
    const c = { s: 0, sh: 0, t: 0, a: 0, b: 0, th: 0, r: 0, d: 0 };
    const mk = (idx) => (x, y, z) => {
      let best = 1e9, bi = 0, bt = 0;
      for (let q = 0; q < idx.length; q++) {
        const i = idx[q], o0 = i * 12, o1 = N > 1 ? o0 + 12 : o0;
        const ax = X[o0], ay = X[o0 + 1], az = X[o0 + 2], dx = X[o1] - ax, dy = X[o1 + 1] - ay, dz = X[o1 + 2] - az;
        const px = x - ax, py = y - ay, pz = z - az, l2 = dx * dx + dy * dy + dz * dz;
        let t = l2 > 0 ? (px * dx + py * dy + pz * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t, d = sqrt(ex * ex + ey * ey + ez * ez) - (X[o0 + 9] + (X[o1 + 9] - X[o0 + 9]) * t);
        if (d < best) { best = d; bi = i; bt = t; }
      }
      if (N > 2) { // 用节点法平面求连续的弧长参数，避免弯道外侧鳞片错位
        for (let it = 0; it < 4; it++) {
          const i0 = bi * 12, i1 = i0 + 12, A0 = T[bi], A1 = T[bi + 1];
          const f0 = (x - X[i0]) * A0[0] + (y - X[i0 + 1]) * A0[1] + (z - X[i0 + 2]) * A0[2], f1 = (x - X[i1]) * A1[0] + (y - X[i1 + 1]) * A1[1] + (z - X[i1 + 2]) * A1[2];
          if (f0 < 0 && bi > 0 && it < 3) { bi--; continue; }
          if (f1 > 0 && bi < N - 2 && it < 3) { bi++; continue; }
          bt = f0 <= 0 ? 0 : f1 >= 0 ? 1 : f0 / (f0 - f1); break;
        }
      }
      const o0 = bi * 12, o1 = N > 1 ? o0 + 12 : o0, u = 1 - bt;
      const L = (k) => X[o0 + k] * u + X[o1 + k] * bt;
      const w = L(10), h = L(11), r = w > h ? w : h;
      const far = (fin ? fin.h * r * 1.6 : 0) + amp * r;
      if (best > far + r * 0.7) return best - far;
      const qx = x - L(0), qy = y - L(1), qz = z - L(2);
      const a = qx * L(3) + qy * L(4) + qz * L(5), b = qx * L(6) + qy * L(7) + qz * L(8);
      const cc = sqrt(max(0, qx * qx + qy * qy + qz * qz - a * a - b * b)); // 端头外溢
      const m = (w < h ? w : h) * capF;
      const A = a / w, B = b / h, E = cc / m;
      let k0 = A * A + B * B + E * E, k1 = sqrt((A / w) ** 2 + (B / h) ** 2 + (E / m) ** 2); k0 = sqrt(k0);
      let d = k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -m;
      if (nr || fin) {
        c.t = (bi + bt) / max(1, N - 1); c.s = c.t * len; c.sh = SH[bi] + ((SH[bi + 1] ?? SH[bi]) - SH[bi]) * bt; c.a = A; c.b = B; c.r = r; c.d = d; c.th = atan2(A, B);
        if (nr && d < amp * r * 5) { let e = 0; for (let i = 0; i < nr; i++) e += relief[i](c); d -= e; }
        else if (nr) d -= amp * r;
        if (fin && b > 0) {
          const y1 = b - h * 0.8, fr = fin.from ?? 0, to = fin.to ?? 1, ff = sstep(fr, fr + 0.05, c.t) * sstep(to, to - 0.08, c.t), hh = fin.h * r * ff;
          if (hh > 0) { let f = c.sh / fin.pitch - (fin.lean ?? 0.9) * y1 / (fin.h * r); f -= floor(f); // 火焰形齿，尖朝尾
            const top = hh * (0.42 + 0.58 * (f < 0.78 ? (f / 0.78) ** 1.3 : (1 - f) / 0.22));
            const th = fin.th * r * (1 - 0.45 * clamp(y1 / hh, 0, 1)), g = (f * 3) % 1; // 齿内刻线
            const df = max(abs(a) - th * (0.8 + 0.2 * sin(PI * g)), (y1 - top) * 0.55, -b); d = smin(d, df, 0.12 * r); }
        }
      }
      return d;
    };
    // 包围球
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of C) for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k]); }
    const bc = V.lerp(lo, hi, 0.5), ext = rmax * (1 + amp + (fin ? fin.h * 1.7 : 0)); let br = 0; for (let i = 0; i < N; i++) br = max(br, V.len(V.sub(C[i], bc)) + ext);
    const all = []; for (let i = 0; i < max(1, N - 1); i++) all.push(i);
    const cut = N < 4 ? null : (x, y, z, rb) => {
      const D = new Float64Array(N - 1); let mn = 1e9;
      for (let i = 0; i < N - 1; i++) { const o0 = i * 12, o1 = o0 + 12, ax = X[o0], ay = X[o0 + 1], az = X[o0 + 2], dx = X[o1] - ax, dy = X[o1 + 1] - ay, dz = X[o1 + 2] - az, px = x - ax, py = y - ay, pz = z - az, l2 = dx * dx + dy * dy + dz * dz; let t = l2 > 0 ? clamp((px * dx + py * dy + pz * dz) / l2, 0, 1) : 0; const d = hypot(px - dx * t, py - dy * t, pz - dz * t) - (X[o0 + 9] + (X[o1 + 9] - X[o0 + 9]) * t); D[i] = d; if (d < mn) mn = d; }
      const idx = []; for (let i = 0; i < N - 1; i++) if (D[i] <= mn + 2 * rb + 1e-6) idx.push(i); return mk(idx);
    };
    this._push(mk(all), bc, br, { ...ro, relief: undefined }, cut);
    this.last = { C, T, X, len, at: (t, a = 0, b = 0) => { const f = clamp(t, 0, 1) * (N - 1), i = min(floor(f), N - 2), u = f - i, g = (k) => X[i * 12 + k] * (1 - u) + X[i * 12 + 12 + k] * u; const p = [g(0), g(1), g(2)], U = [g(3), g(4), g(5)], VV = [g(6), g(7), g(8)]; return { p: V.mad(V.mad(p, U, a * g(10)), VV, b * g(11)), U, V: VV, T: V.norm(V.lerp(T[i], T[i + 1], u)), r: g(9), w: g(10), h: g(11) }; } };
    return this;
  }
  // 毛绺：扁平、开沟、末端尖。path 为点列（raw）
  lock(path, w, h, o = {}) {
    const sh = o.shape ?? ((t) => (t < 0.3 ? mix(o.root ?? 0.65, 1, sstep(0, 0.3, t)) : (1 - ((t - 0.3) / 0.7) ** (o.pw ?? 1.7)) * 0.94 + 0.06));
    return this.tube(path, { raw: true, n: o.n ?? 20, ...o, w: (t) => w * sh(t), h: (t) => h * (0.35 + 0.65 * sh(t)), hair: o.hair === null ? undefined : { n: 3, amp: 0.22, ...(o.hair || {}) } });
  }
  // 螺旋卷：中心 c，朝向 n，半径 R，dome 高/半径，turns 圈数，hand ±1，ph 起始角
  curl(c, n, R, o = {}) {
    const M = lookR(n, o.up), dome = (o.dome ?? 0.6) * R, turns = o.turns ?? 2.4, p = R / turns, hand = o.hand ?? 1, ph = o.ph ?? 0, amp = o.amp ?? 0.85, cone = o.cone ?? 0;
    return this.local((x, y, z) => {
      const rr = sqrt(x * x + y * y);
      if (rr > R * 1.4 || z > dome * 1.8 + R * 0.5) return hypot(max(0, rr - R), max(0, z - dome * 1.5)) || 0.2 * R;
      const u = rr / R; let base = u < 1 ? dome * (cone ? mix(sqrt(1 - u * u), 1 - u, cone) : sqrt(1 - u * u)) : -(rr - R) * 1.5;
      let f = rr / p - hand * (atan2(y, x) + ph) / (2 * PI); f -= floor(f);
      const e = 2 * f - 1, tubeH = rr < p * 0.42 ? 1 - (rr / (p * 0.42)) ** 2 * 0.5 : 0.5 + 0.5 * cos(PI * e);
      const h = base + (tubeH - 0.55) * p * 0.5 * amp * sstep(1.02, 0.9, u);
      return max((z - h) * 0.62, -z - R * (o.sink ?? 0.35), (rr - R * 1.02) * 0.9);
    }, c, M, max(R * 1.05, dome * 1.4 + R * 0.4), o);
  }
  // 组：child 为 Carve；缩放可为向量（非等比）
  group(ch, o = {}) {
    const R = toR(o) || [1, 0, 0, 0, 1, 0, 0, 0, 1], t = o.pos ?? [0, 0, 0], sv = typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale ?? [1, 1, 1];
    const s = min(...sv.map(abs)), M = max(...sv.map(abs)), [ix, iy, iz] = sv.map((v) => 1 / v), P0 = ch.P;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of P0) if (p.op === ADD) { const c = [p.cx, p.cy, p.cz]; for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], c[k] - p.br); hi[k] = max(hi[k], c[k] + p.br); } }
    const lc = V.lerp(lo, hi, 0.5); let br = 0; for (const p of P0) if (p.op === ADD) br = max(br, V.len(V.sub([p.cx, p.cy, p.cz], lc)) + p.br);
    const fw = (l) => { const a = l[0] * sv[0], b = l[1] * sv[1], c = l[2] * sv[2]; return [R[0] * a + R[1] * b + R[2] * c + t[0], R[3] * a + R[4] * b + R[5] * c + t[1], R[6] * a + R[7] * b + R[8] * c + t[2]]; };
    const mk = (P) => (x, y, z) => { x -= t[0]; y -= t[1]; z -= t[2]; return s * evalL(P, (R[0] * x + R[3] * y + R[6] * z) * ix, (R[1] * x + R[4] * y + R[7] * z) * iy, (R[2] * x + R[5] * y + R[8] * z) * iz); };
    this._push(mk(P0), fw(lc), br * M, o, (x, y, z, rb) => {
      x -= t[0]; y -= t[1]; z -= t[2]; const a = (R[0] * x + R[3] * y + R[6] * z) * ix, b = (R[1] * x + R[4] * y + R[7] * z) * iy, c = (R[2] * x + R[5] * y + R[8] * z) * iz;
      return mk(cullL(P0, a, b, c, rb / s, evalL(P0, a, b, c)));
    });
    this.lastXf = { p: fw, d: (l) => V.norm(V.sub(fw(l), fw([0, 0, 0]))) };
    return this;
  }
  // 从外向内找表面；返回 {p,n}
  proj(p, dir, far = 1) {
    const d = V.norm(dir); let t = far;
    for (let i = 0; i < 500; i++) { const q = V.mad(p, d, t), e = this.eval(...q); if (e < 2e-4) break; t -= max(e * 0.6, 2e-4); if (t < -far) break; }
    const q = V.mad(p, d, t), h = 0.004, f = (a, b, c) => this.eval(q[0] + a, q[1] + b, q[2] + c);
    return { p: q, n: V.norm([f(h, 0, 0) - f(-h, 0, 0), f(0, h, 0) - f(0, -h, 0), f(0, 0, h) - f(0, 0, -h)]) };
  }
}
export const mirror = (fn) => { fn(1); fn(-1); };
