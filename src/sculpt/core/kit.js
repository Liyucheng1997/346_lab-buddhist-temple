// 参数网格工具：管、带、珠、旋转体、莲瓣、挤出浮雕……全部输出 {cls,pos,nrm,col,idx}，与 SDF 网格合并。
import { V } from '../anatomy.js';

export function meshFrom(cls, pos, idx, { tint = 0.5, curv = 0.5, nrm = null, ao = 1 } = {}) {
  const P = new Float32Array(pos), I = new Uint32Array(idx), nv = P.length / 3;
  let N = nrm ? new Float32Array(nrm) : null;
  if (!N) { N = new Float32Array(P.length);
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const i of [a, b, c]) { N[i] += x; N[i + 1] += y; N[i + 2] += z; } }
    for (let i = 0; i < nv; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; } }
  const C = new Uint8Array(nv * 3);
  for (let i = 0; i < nv; i++) { C[i * 3] = 255 * (typeof ao === 'function' ? ao(i) : ao); C[i * 3 + 1] = Math.round(255 * Math.min(1, Math.max(0, typeof curv === 'function' ? curv(i) : curv))); C[i * 3 + 2] = 255 * tint; }
  return { cls, pos: P, nrm: N, col: C, idx: I };
}
// 网格面片 (nu+1)x(nv+1)，f(u,v) → [x,y,z]；closedU 时首尾相接
export function grid(cls, nu, nv, f, o = {}) {
  const pos = [], idx = [], cu = o.closedU ? nu : nu + 1;
  const curv = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cu; i++) { const p = f(i / nu, j / nv); pos.push(p[0], p[1], p[2]); curv.push(p[3] ?? 0.5); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * cu + i, b = j * cu + (i + 1) % cu, c = a + cu, d = b + cu; if (o.flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  return meshFrom(cls, pos, idx, { ...o, curv: o.curv ?? ((i) => curv[i]) });
}
export function sphere(cls, c, r, o = {}) {
  const nu = o.seg ?? 14, nv = o.rings ?? Math.max(6, Math.round(nu * 0.6)); const R = Array.isArray(r) ? r : [r, r, r], pos = [], nrm = [], idx = [], M = o.R;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = j / nv * Math.PI, b = i / nu * Math.PI * 2; let n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; let p = [n[0] * R[0], n[1] * R[1], n[2] * R[2]]; n = V.norm([n[0] / R[0], n[1] / R[1], n[2] / R[2]]);
    if (M) { p = mv(M, p); n = mv(M, n); } pos.push(p[0] + c[0], p[1] + c[1], p[2] + c[2]); nrm.push(...n);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1; if (j > 0) idx.push(a, b, d); if (j < nv - 1) idx.push(b, e, d); }
  return meshFrom(cls, pos, idx, { curv: 0.62, ...o, nrm });
}
const mv = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
export { mv };

// 沿折线建立平行传输标架
export function frames(pts, up = [0, 1, 0], closed = false) {
  const n = pts.length, T = [], N = [], Bn = [];
  for (let i = 0; i < n; i++) { const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; T.push(V.norm(V.sub(b, a))); }
  const ups = Array.isArray(up[0]) ? up : null;
  let u = ups ? ups[0] : up; u = V.norm(V.sub(u, V.mul(T[0], V.dot(u, T[0])))); if (!isFinite(u[0]) || V.len(u) < 0.5) u = V.norm(V.cross(T[0], [1, 0.3, 0.2]));
  for (let i = 0; i < n; i++) { if (ups) u = ups[i]; u = V.norm(V.sub(u, V.mul(T[i], V.dot(u, T[i])))); N.push(u); Bn.push(V.cross(T[i], u)); }
  return { T, N, B: Bn };
}
// 圆管（半径可随程变化 r(t)），端部收圆
export function tube(cls, pts, r, o = {}) {
  const F = frames(pts, o.up || [0.13, 1, 0.21], o.closed), n = pts.length, seg = o.seg ?? 10, pos = [], nrm = [], idx = [];
  const rf = typeof r === 'function' ? r : () => r;
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), R = rf(n > 1 ? i / (n - 1) : 0, a); const d = V.add(V.mul(F.N[i], c), V.mul(F.B[i], s)); pos.push(...V.add(pts[i], V.mul(d, R))); nrm.push(...d); }
  const m = o.closed ? n : n - 1;
  for (let i = 0; i < m; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = ((i + 1) % n) * seg + j, d = ((i + 1) % n) * seg + (j + 1) % seg; idx.push(a, b, c, b, d, c); }
  if (!o.closed) for (const [i, s] of [[0, 1], [n - 1, -1]]) { const c = pos.length / 3; const R = rf(i ? 1 : 0, 0); pos.push(...V.add(pts[i], V.mul(F.T[i], -s * R * 0.6))); nrm.push(...V.mul(F.T[i], -s)); for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; if (s > 0) idx.push(c, b, a); else idx.push(c, a, b); } }
  return meshFrom(cls, pos, idx, { curv: 0.6, ...o, nrm });
}
/**
 * 飘带：沿中心线扫掠的有厚度带子。width(t)、thick(t)；up 为各点“带面法向”；
 * wave(t,s) 返回沿法向的起伏（s∈[-1,1] 横向），用于边缘的 Ω 形褶。
 */
export function ribbon(cls, pts, width, thick, o = {}) {
  const F = frames(pts, o.up || [0, 0, 1]), n = pts.length, m = o.across ?? 12, pos = [], idx = [], curv = [];
  const wf = typeof width === 'function' ? width : () => width, tf = typeof thick === 'function' ? thick : () => thick, wv = o.wave || (() => 0), ring = 2 * (m + 1);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), w = wf(t), h = tf(t);
    for (let side = 0; side < 2; side++) for (let j = 0; j <= m; j++) {
      const s = (side ? 1 - 2 * j / m : -1 + 2 * j / m), edge = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(s), 6)));
      const lift = wv(t, s) + (side ? -1 : 1) * h * (0.35 + 0.65 * edge) * 0.5;
      const p = V.add(V.add(pts[i], V.mul(F.B[i], s * w * 0.5)), V.mul(F.N[i], lift)); pos.push(...p); curv.push(0.5 + 0.18 * Math.pow(Math.abs(s), 8));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < ring; j++) { const a = i * ring + j, b = i * ring + (j + 1) % ring, c = a + ring, d = b + ring; idx.push(a, c, b, b, c, d); }
  for (const [i, s] of [[0, 1], [n - 1, -1]]) for (let j = 0; j < m; j++) { const a = i * ring + j, b = a + 1, c = i * ring + ring - 1 - j, d = c - 1; if (s > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  return meshFrom(cls, pos, idx, { ...o, curv: (i) => curv[i] });
}
// 旋转体：profile [[r,y]...]，o.at 位置，o.R 旋转；尖角处自动断开法线
export function lathe(cls, prof, o = {}) {
  const seg = o.seg ?? 32, at = o.at || [0, 0, 0], sc = o.scale ?? 1, pos = [], nrm = [], idx = [], curv = [];
  const mod = o.mod || (() => 1); let base = 0;
  for (let i = 0; i < prof.length - 1; i++) {
    const [r0, y0] = prof[i], [r1, y1] = prof[i + 1]; const l = Math.hypot(r1 - r0, y1 - y0) || 1;
    const seg2 = (k) => { const a = prof[k], b = prof[k + 1]; if (!a || !b) return null; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; };
    const nn = seg2(i), np = seg2(i - 1), nx = seg2(i + 1); const mix = (a, b) => (b && a[0] * b[0] + a[1] * b[1] > 0.6 ? V.norm([a[0] + b[0], a[1] + b[1], 0]) : a);
    const n0 = mix(nn, np), n1 = mix(nn, nx);
    for (const [r, y, n2] of [[r0, y0, n0], [r1, y1, n1]]) for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, k = mod(a, y), c = Math.sin(a), s = Math.cos(a); let p = [c * r * k * sc, y * sc, s * r * k * sc], n = [c * n2[0], n2[1], s * n2[0]]; if (o.R) { p = mv(o.R, p); n = mv(o.R, n); } pos.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]); nrm.push(...n); curv.push(0.55); }
    for (let j = 0; j < seg; j++) { const a = base + j, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    base += 2 * (seg + 1);
  }
  return meshFrom(cls, pos, idx, { ...o, nrm: o.mod ? null : nrm, curv: 0.55 });
}
// 变换（旋转 R、缩放 s、平移 t），返回新网格
export function xf(m, { R, s = 1, t = [0, 0, 0], mirror = false } = {}) {
  const P = new Float32Array(m.pos.length), N = new Float32Array(m.nrm.length), I = m.idx.slice(), S = Array.isArray(s) ? s : [s, s, s];
  for (let i = 0; i < P.length; i += 3) { let p = [m.pos[i] * S[0], m.pos[i + 1] * S[1], m.pos[i + 2] * S[2]], n = V.norm([m.nrm[i] / S[0], m.nrm[i + 1] / S[1], m.nrm[i + 2] / S[2]]); if (mirror) { p[0] *= -1; n[0] *= -1; } if (R) { p = mv(R, p); n = mv(R, n); } P[i] = p[0] + t[0]; P[i + 1] = p[1] + t[1]; P[i + 2] = p[2] + t[2]; N[i] = n[0]; N[i + 1] = n[1]; N[i + 2] = n[2]; }
  if (mirror) for (let i = 0; i < I.length; i += 3) { const a = I[i]; I[i] = I[i + 1]; I[i + 1] = a; }
  return { cls: m.cls, pos: P, nrm: N, col: m.col, idx: I };
}
// Catmull-Rom 细分
export function curve(points, n = 40, closed = false) {
  const m = points.length, out = [], G = (i) => points[closed ? (i + m) % m : Math.max(0, Math.min(m - 1, i))], L = closed ? m : m - 1;
  for (let i = 0; i <= n; i++) { if (closed && i === n) break; const f = i / n * L, k = Math.min(Math.floor(f), L - 1), t = f - k, p0 = G(k - 1), p1 = G(k), p2 = G(k + 1), p3 = G(k + 2); out.push(p1.map((_, c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t))); }
  return out;
}
// 沿曲线等距重采样
export function resample(pts, step, closed = false) {
  const src = closed ? [...pts, pts[0]] : pts, out = [src[0]]; let acc = 0, total = 0; for (let i = 1; i < src.length; i++) total += V.len(V.sub(src[i], src[i - 1]));
  const n = Math.max(1, Math.round(total / step)), st = total / n; let need = st;
  for (let i = 1; i < src.length; i++) { const L = V.len(V.sub(src[i], src[i - 1])); while (acc + L >= need - 1e-9 && out.length <= n) { out.push(V.lerp(src[i - 1], src[i], (need - acc) / L)); need += st; } acc += L; }
  if (closed) out.length = n; return out;
}
