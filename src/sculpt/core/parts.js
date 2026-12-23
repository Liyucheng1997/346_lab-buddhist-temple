// 人物通用部件：足、嵌睛、发须绺、念珠、岩座、腿部大形与随姿态生成的衣纹
import { V, lookRot, rng } from '../anatomy.js';
import { ss, mix, gauss, smin, smax, ellipsoid, capsule } from './math.js';
import { meshFrom, sphere, tube, curve, resample, grid } from './kit.js';
import { fbm } from '../sdf.js';
import { wrap } from './robe.js';

/** 赤足。踝点 ankle，dir 趾向，up 足背朝向，L 足长 */
export function placeFoot(F, { ankle, dir, up = [0, 1, 0], L = 0.24, left = false, mat = 'skin', k = 0.01, bony = 0.2, shoe = false }) {
  const z = V.norm(dir), y = V.norm(V.sub(up, V.mul(z, V.dot(up, z)))), x = V.cross(y, z), sx = left ? -1 : 1; // 右足：大趾在 +x（内侧）
  const toe = [[0.095, 0.93, 0.05, 0.17], [0.035, 0.95, 0.036, 0.13], [-0.018, 0.915, 0.034, 0.12], [-0.066, 0.86, 0.033, 0.11], [-0.108, 0.79, 0.034, 0.1]];
  const f = (X, Y, Z) => {
    let d = ellipsoid(X, Y + 0.17, Z + 0.1, 0.11, 0.12, 0.13);
    d = smin(d, capsule(X, Y, Z, [0, -0.02, -0.02], [0.035, -0.17, 0.52], 0.115, 0.075), 0.09); d = smin(d, capsule(X, Y, Z, [-0.03, -0.18, 0.0], [-0.07, -0.21, 0.56], 0.085, 0.062), 0.08);
    d = smin(d, ellipsoid(X - 0.07, Y + 0.2, Z - 0.63, 0.085, 0.07, 0.12), 0.06); d = smin(d, capsule(X, Y, Z, [0, 0.1, -0.03], [0, -0.05, -0.02], 0.1, 0.1), 0.06);
    if (shoe) { d = smin(d, ellipsoid(X, Y + 0.17, Z - 0.6, 0.145, 0.1, 0.33), 0.08); return smax(d, -(Y + 0.27), 0.02); }
    for (const [tx, tz, r, l] of toe) d = smin(d, smin(capsule(X, Y, Z, [tx * 0.95, -0.2, tz - l], [tx, -0.215, tz - r], r * 0.95, r), ellipsoid(X - tx, Y + 0.18, Z - tz + r * 0.7, r * 0.7, r * 0.42, r * 0.6), 0.008), 0.02);
    if (bony) for (let i = 1; i < 4; i++) d -= 0.008 * bony * gauss(X - toe[i][0] * (0.3 + 0.7 * ss(0, 0.8, Z)), 0.014) * ss(0.15, 0.35, Z) * ss(0.85, 0.7, Z) * (Y > -0.18 ? 1 : 0);
    return smax(d, -(Y + 0.275), 0.03);
  };
  const at = (p) => V.add(ankle, V.mul(V.add(V.add(V.mul(x, p[0] * sx), V.mul(y, p[1])), V.mul(z, p[2])), L));
  F.field((X, Y, Z) => { const dx = (X - ankle[0]) / L, dy = (Y - ankle[1]) / L, dz = (Z - ankle[2]) / L; return f((x[0] * dx + x[1] * dy + x[2] * dz) * sx, y[0] * dx + y[1] * dy + y[2] * dz, z[0] * dx + z[1] * dy + z[2] * dz) * L * 0.9; }, at([0, -0.1, 0.4]), 0.72 * L, { mat, k });
  const c = [[-0.17, -0.3, -0.25], [0.17, 0.2, -0.25], [-0.17, 0.2, 1], [0.17, -0.3, 1], [-0.17, -0.3, 1], [0.17, 0.2, 1], [-0.17, 0.2, -0.25], [0.17, -0.3, -0.25]].map(at);
  return { box: [[0, 1, 2].map((i) => Math.min(...c.map((p) => p[i])) - 0.004), [0, 1, 2].map((i) => Math.max(...c.map((p) => p[i])) + 0.004)], at };
}

// 眼珠：以注视方向为极轴的球冠分环，虹膜边界正落在环线上，绝无锯齿
export function eyeball(F, c, r, gaze, { iris = 0.5, pupil = 0.24, ring = true } = {}) {
  const z = V.norm(gaze), R = lookRot(z, [0, 1, 0]), out = [], cap = (a0, a1, tint, n, k = 1) => { const seg = 36, pos = [], nrm = [], idx = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= seg; i++) { const a = mix(a0, a1, j / n), b = i / seg * Math.PI * 2; const l = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)], w = [R[0] * l[0] + R[1] * l[1] + R[2] * l[2], R[3] * l[0] + R[4] * l[1] + R[5] * l[2], R[6] * l[0] + R[7] * l[1] + R[8] * l[2]]; pos.push(...F.p(V.add(c, V.mul(w, r * k)))); nrm.push(...F.d(w)); } for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, d = a + seg + 1, e = d + 1; if (F.mx < 0) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e); } out.push(meshFrom('eye', pos, idx, { nrm, tint, curv: 0.55 })); };
  cap(0, pupil, 0, 5); cap(pupil, iris * 0.86, 0.36, 5); if (ring) cap(iris * 0.86, iris, 0.02, 2); cap(iris, Math.PI * 0.62, 1, 12); return out;
}

/** 发须绺：由根到尖渐细的扁管，成束生长。strands: [{p:[...], r}] */
export function locks(cls, F, strands, { tint = 0.4, seg = 7, flat = 1 } = {}) {
  return strands.map(({ p, r }) => { const c = curve(p, Math.max(10, p.length * 6)).map((q) => F.p(q)); return tube(cls, c, (t) => r * F.s * (0.45 + 0.55 * Math.min(1, t * 5)) * Math.pow(Math.max(0.0, 1 - t ** 1.7), 0.75) + 0.0002, { seg, tint, curv: 0.6 }); });
}
/** 念珠：沿闭合或开放曲线排珠 */
export function beadString(cls, pts, r, { closed = true, tint = 0.6, big = 0, seg = 12, F = null } = {}) {
  const q = resample(closed ? curve(pts, pts.length * 14, true) : curve(pts, pts.length * 14), r * 2.02, closed); return q.map((p, i) => sphere(cls, F ? F.p(p) : p, big && i % big === 0 ? r * 1.35 : r, { seg, tint }));
}
/** 岩座：多面劈裂的山石。返回 field(x,y,z)。top 顶面高，r 半径 */
export function rock(o = {}) {
  const { top = 0.3, rx = 0.55, rz = 0.45, seed = 1, cx = 0, cz = 0, rough = 0.05 } = o, R = rng(seed * 77 + 5), P = [];
  for (let i = 0; i < 26; i++) { const a = R() * Math.PI * 2, e = -0.15 + R() * 0.75, d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; P.push([...d, 0.86 + 0.2 * R()]); }
  return (x, y, z) => {
    const u = (x - cx) / rx, w = (z - cz) / rz, v = (y - top * 0.35) / (top * 0.68), s = Math.min(rx, rz, top * 1.2);
    let d = -9; for (const p of P) { const q = u * p[0] + v * p[1] + w * p[2] - p[3]; d = d > q ? smax(d, q, 0.05) : smax(q, d, 0.05); }
    d = Math.max(d, Math.sqrt(u * u + v * v * 0.8 + w * w) - 1.08) * s * 0.62;
    const n = fbm(x * 5 + seed, y * 9, z * 5, 3), r = 1 - Math.abs(fbm(x * 9 + 3 * seed, y * 5 + 1.7, z * 9, 3)) * 2;
    d -= rough * (0.45 * n + 0.42 * (r * r - 0.45)); d = smax(d, y - top + 0.012 * n, 0.03); return smax(d, -y, 0.01);
  };
}
// 三角形布幅（髋—膝—踝之间张开的袍面）
export function cloth3(x, y, z, a, b, c, r) {
  const ba = V.sub(b, a), cb = V.sub(c, b), ac = V.sub(a, c), n = V.cross(ba, ac), p = [x, y, z], pa = V.sub(p, a), pb = V.sub(p, b), pc = V.sub(p, c), D = V.dot;
  const s = Math.sign(D(V.cross(ba, n), pa)) + Math.sign(D(V.cross(cb, n), pb)) + Math.sign(D(V.cross(ac, n), pc)), e = (u, q) => { const t = Math.max(0, Math.min(1, D(u, q) / D(u, u))), w = V.sub(V.mul(u, t), q); return D(w, w); };
  return Math.sqrt(s < 2 ? Math.min(e(ba, pa), e(cb, pb), e(ac, pc)) : D(n, pa) ** 2 / D(n, n)) - r;
}
/** 腿：cross 盘 / up 竖膝 / hang 垂足。返回 {f, knee, ankle, hip, kind, s} */
export function leg(kind, s, o = {}) {
  const hip = o.hip || [0.11 * s, 0.13, -0.03], r = o.r ?? 1;
  const knee = o.knee || (kind === 'cross' ? [0.42 * s, 0.11, 0.16] : kind === 'up' ? [0.27 * s, 0.47, 0.2] : [0.23 * s, 0.115, 0.34]);
  const ankle = o.ankle || (kind === 'cross' ? [-0.08 * s, 0.085, 0.34] : kind === 'up' ? [0.23 * s, 0.085, 0.34] : [0.2 * s, -0.22, 0.32]);
  const f = (x, y, z) => {
    let d = capsule(x, y, z, hip, knee, 0.115 * r, 0.088 * r); if (kind === 'cross') d = smin(d, capsule(x, y, z, knee, ankle, 0.082 * r, 0.068 * r), 0.05);
    else { const u = V.norm(V.sub(ankle, knee)), e = V.lerp(knee, ankle, 0.8), a = Math.atan2(x - e[0], z - e[2]); let q = capsule(x, y, z, knee, V.lerp(knee, ankle, 0.95), 0.085 * r, 0.098 * r); q = smax(q, (x - e[0]) * u[0] + (y - e[1]) * u[1] + (z - e[2]) * u[2] - 0.012 * Math.sin(a * 5) - 0.02 * Math.cos(a), 0.008); d = smin(d, q, 0.04); } // 袍摆止于踝上，缘口清楚
    if (kind === 'cross') d = smin(d, ellipsoid(x - knee[0], y - knee[1], z - knee[2] - 0.015, 0.105 * r, 0.09 * r, 0.105 * r), 0.05);
    if (kind === 'up') { const m = V.lerp(hip, ankle, 0.4); d = smin(d, cloth3(x, y, z, hip, V.add(knee, [0, -0.03, 0]), V.add(ankle, [0, 0.05, -0.03]), 0.06 * r), 0.05); if (o.web !== false) d = smin(d, cloth3(x, y, z, hip, V.add(knee, [-0.01 * s, -0.05, 0]), o.web || [-0.03 * s, 0.09, 0.3], 0.036), 0.06); }
    return d;
  };
  return { f, hip, knee, ankle, kind, s, r };
}
/** 依腿的姿态自动生成衣纹 */
export function legFolds(K, L, J, a = 1) {
  const { hip: H, knee: N, ankle: A, s, kind, r } = L, X = (v) => [v * s, 0, 0];
  if (kind === 'up') {
    // 膝为受力点：沿大腿两侧放射下垂，胫前长褶，内外侧兜成 U 形
    for (const [t0, g0, t1, g1, amp] of [[0.96, 60, 0.35, 20, 0.015], [0.93, 100, 0.25, 75, 0.013], [0.9, 20, 0.4, -20, 0.013]]) K.add(wrap(N, H, 0.1 * r, [s, 0, 0], [0, 1, 0], [[1 - t0, g0], [mix(1 - t0, 1 - t1, 0.5), mix(g0, g1, 0.4) + 6 * J()], [1 - t1, g1]]), { a: amp * a, w: 0.017, side: s, taper: [0.15, 0.6] });
    for (const [q, amp] of [[0.26, 0.011], [0.5, 0.013], [0.76, 0.011]]) { const p0 = V.lerp(N, H, q), p1 = V.lerp(N, A, q * 1.02), m = V.add(V.lerp(p0, p1, 0.5), [0.07 * s, -0.05 - 0.05 * q, 0]); K.add([V.add(p0, [0.09 * s, 0.03, -0.01]), V.add(V.lerp(p0, m, 0.6), [0.02 * s, 0, 0]), m, V.add(V.lerp(p1, m, 0.4), [0.03 * s, 0, 0.02]), V.add(p1, [0.05 * s, 0.03, 0.06])], { a: amp * a, w: 0.0165, side: s, taper: [0.35, 0.3] }); }
    for (const [g, amp] of [[60, 0.013], [115, 0.012], [15, 0.011]]) K.add(wrap(N, A, 0.085 * r, [s, 0, 0], [0, 0, 1], [[0.02, g], [0.35, g + 9 * J()], [0.7, g - 6 + 9 * J()], [1.0, g + 6 * J()]]), { a: amp * a, w: 0.014, side: 1, taper: [0.25, 0.25] });
  } else if (kind === 'cross') {
    for (const [x, z, o, amp] of [[0.12, 0.16, 0, 0.014], [0.17, 0.07, 0.05, 0.016], [0.19, -0.04, 0.1, 0.012]]) K.add([[x * s, 0.22, z], [mix(x, Math.abs(N[0]), 0.6) * s, N[1] + 0.11, mix(z, N[2], 0.55) - o * 0.4], [N[0] + 0.03 * s, N[1] + 0.09, N[2] - 0.02 - o * 0.7], [N[0] + 0.12 * s, N[1] + 0.01, N[2] - o]], { a: amp * a, w: 0.0175, side: s, taper: [0.35, 0.5] });
    // 膝前扇形：长短相间，愈下愈垂，扫入前摆
    const k0 = [N[0] + 0.02 * s, N[1] + 0.065, N[2] + 0.07];
    [[0.03, 0.068, 0.062, 0.016, 0.45], [0.08, 0.03, 0.07, 0.021, 0.35], [-0.05, -0.012, 0.075, 0.017, 0.55], [0.0, -0.075, 0.075, 0.02, 0.4], [-0.12, -0.125, 0.06, 0.015, 0.5]].forEach(([dx, dy, dz, amp, tp], i) => K.add([[k0[0], k0[1] - 0.024 * i, k0[2] + 0.004 * i], [mix(N[0], A[0], 0.33), mix(N[1], A[1], 0.33) + dy * 0.75 - 0.012 * i + 0.006 * J(), mix(N[2], A[2], 0.4) + 0.08], [mix(N[0], A[0], 0.7), mix(N[1], A[1], 0.7) + dy, mix(N[2], A[2], 0.75) + dz], [A[0] - dx * s, A[1] + dy * 1.1 - 0.01, A[2] + dz * 0.8]], { a: amp * a, w: 0.0165, side: -s, taper: [0.2, tp] }));
  } else {
    for (const [x, amp] of [[-0.05, 0.015], [0.0, 0.018], [0.055, 0.014]]) K.add([[H[0] + x * s, H[1] + 0.1, mix(H[2], N[2], 0.4)], [N[0] + x * s, N[1] + 0.09, N[2] - 0.02], [N[0] + x * 1.1 * s, N[1] - 0.05, N[2] + 0.085], [A[0] + x * 1.3 * s, mix(N[1], A[1], 0.6), mix(N[2], A[2], 0.6) + 0.085], [A[0] + x * 1.5 * s, A[1], A[2] + 0.07]], { a: amp * a, w: 0.0165, side: x < 0 ? 1 : -1, taper: [0.4, 0.15] });
  }
}
/** 上臂与垂袖衣纹 */
export function armFolds(K, sh, el, wr, s, { r = 0.095, a = 1, sleeve = true, drop = 0.09 } = {}) {
  [[[0.97, 105], [0.8, 60], [0.68, 10], [0.66, -45], 0.012], [[0.93, 112], [0.66, 78], [0.45, 38], [0.32, -12], [0.28, -60], 0.015], [[0.86, 118], [0.5, 96], [0.18, 70], [-0.02, 34], [-0.1, -5], 0.014], [[0.5, 22], [0.62, -8], [0.86, -40], 0.009]].forEach((q) => { const amp = q.pop(); K.add(wrap(sh, el, r, [s, 0, 0], [0, 0, 1], q), { a: amp * a, w: 0.016, side: -s, taper: [0.25, 0.6] }); });
  if (sleeve) for (let i = 0; i < 5; i++) { const t = 0.08 + i * 0.17; K.add([...wrap(el, wr, r * 0.95, [s, 0, 0], [0, 1, 0], [[t, 80], [t + 0.02, 35], [t + 0.05, 0]]), V.add(V.lerp(el, wr, t + 0.1), [0.055 * s, -drop, 0])], { a: (0.012 + 0.004 * (i % 2)) * a, w: 0.0145, side: s, taper: [0.5, 0.2] }); }
}
export const jitter = (seed) => { const R = rng(seed + 3); return () => R() * 2 - 1; };
