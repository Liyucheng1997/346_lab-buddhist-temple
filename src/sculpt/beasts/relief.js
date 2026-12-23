// 平面浮雕母题（xy 平面，朝 +z）：如意云、火珠、海水江崖、卷草边、行龙
import { Carve, V, mirror, mix, sstep, clamp, curlPath, rng, basis } from './kit.js';
import { dragonHead, dragonClaw } from './dragon.js';

const { PI, sin, cos, sqrt, abs, max, min, floor, hypot, atan2 } = Math, Z = [0, 0, 1];
/** 平面毛绺 */
export const flick = (S, p, a, l, w, k0, k1, o = {}) => S.lock(curlPath(p, [cos(a), sin(a), 0], Z, l, k0 / l, k1 / l, o.ease ?? 1.8, o.seg ?? 16), w, o.h ?? w * 0.6, { up: Z, k: o.k ?? 0.005, hair: { n: o.n ?? 2, amp: 0.24, w: 0.6 }, root: o.root ?? 0.7, pw: o.pw });

/** 如意云：头在 p，尾向角度 a 拖出；r 为主卷半径 */
export function cloud(S, p, r, a, o = {}) {
  const f = o.flip ?? 1, z = p[2] ?? 0, d = [cos(a), sin(a)], n = [-d[1] * f, d[0] * f], P = (u, v, w = 0) => [p[0] + (d[0] * u + n[0] * v) * r, p[1] + (d[1] * u + n[1] * v) * r, z + w * r];
  const C = (u, v, q, h, w = 0) => S.curl(P(u, v, w), Z, q * r, { turns: 1.9, hand: h * f, dome: 0.5, amp: 0.8, ph: -atan2(d[1], d[0]) * h * f, k: r * 0.06, sink: 1.2 });
  C(0, 0, 1, 1, 0.1); C(-0.35, 1.3, 0.78, -1); C(0.95, 0.92, 0.62, -1, 0.1);
  // 云尾：两股开沟飘带
  const wave = (u0, v0, L, w, k) => S.lock(curlPath(P(u0, v0, -0.05), [d[0], d[1], 0], Z, L * r, f * k / (L * r), -f * k * 2.4 / (L * r), 1, 20), w * r, w * r * 0.6, { up: Z, k: r * 0.06, hair: { n: o.n ?? 3, amp: 0.26, w: o.n ? 0.85 : 0.72 }, root: 0.8 });
  if (o.tail !== 0) { wave(0.5, -0.42, o.tail ?? 4.6, 0.52, 1.2); wave(1.15, 0.55, (o.tail ?? 4.6) * 0.66, 0.4, 1.0); }
}

export function pearl(S, p, r) {
  S.sphere(p, r, { k: 0.004 }); S.torus([p[0], p[1], p[2] + r * 0.2], r * 1.1, r * 0.1, { k: 0.004 });
  S.curl([p[0], p[1], p[2] + r * 0.78], Z, r * 0.62, { turns: 1.5, dome: 0.35, k: 0.004, amp: 1 });
  // 火焰：绕珠旋起，上长下短，双层相叠
  for (let L = 0; L < 2; L++) for (let i = 0; i < 11; i++) { const a = -PI / 2 + (i + L * 0.5) / 11 * 2 * PI, up = 0.5 + 0.5 * sin(a), l = r * mix(1.0, 2.7, up ** 1.4) * (L ? 1 : 0.8), h = cos(a) >= 0 ? 1 : -1;
    flick(S, [p[0] + cos(a) * r * 1.02, p[1] + sin(a) * r * 1.02, p[2] * (L ? 0.3 : 0.75)], a + h * 0.45 * (1 - up * 0.6), l, r * 0.3, h * 1.7, h * -4.6, { h: r * 0.22, n: 2 }); }
}

/** 行龙。path：由颈到尾的平面点列；side：背脊在行进方向的哪一侧(±1)；head/legs 见 danbi */
export function reliefDragon(S, o) {
  const { path, side, r = 0.08, z0 = 0.05, legs = [], head } = o, tilt = o.tilt ?? 0.12;
  const back = (t, T) => { const n = [-T[1] * side, T[0] * side, 0]; return V.norm([n[0] * cos(tilt), n[1] * cos(tilt), sin(tilt)]); };
  S.tube(path.map((p) => [p[0], p[1], p[2] ?? z0]), { r: [[0, r * 0.72], [0.12, r * 0.86], [0.35, r], [0.6, r * 0.92], [0.85, r * 0.5], [1, r * 0.2]], up: back, n: 150, k: 0.006, scales: { n: 13, amp: 0.17 }, belly: { amp: 0.17, k: 3.0, width: 1.05 }, fin: { h: 0.62, th: 0.16, pitch: 0.62, lean: 0.8, from: 0.02, to: 0.97 } });
  const B = S.last;
  // 尾：火焰叶
  { const q = B.at(1), a = atan2(q.T[1], q.T[0]); for (const [da, l, k] of [[-0.9, 1.7, -3], [-0.4, 2.3, -2.4], [0.05, 2.7, 2], [0.5, 2.2, 2.6], [1, 1.6, 3.2]]) flick(S, q.p, a + da, l * r, r * 0.34, -k * 0.5, k, { h: r * 0.26, n: 2 }); }
  for (const g of legs) {
    const q = B.at(g.t), pts = [q.p, ...g.pts.map((p) => [p[0], p[1], p[2] ?? z0 + r * 0.75])], w = g.w ?? r * 0.62;
    S.tube(pts, { r: [[0, w * 1.45], [0.4, w * 1.05], [0.8, w * 0.72], [1, w * 0.66]], up: Z, k: 0.012, n: 26, scales: { n: 10, amp: 0.13 } });
    const e = S.last.at(1), d = [cos(g.a), sin(g.a), 0], y = [0, 0, 1], M = basis(V.cross(y, d), y, d);
    S.group(dragonClaw({ toes: 4, spread: g.spread ?? 1.9, curl: 0.6 }), { pos: V.add(e.p, [0, 0, 0.0]), R: M, scale: g.s ?? r * 2.35, k: 0.006 });
    // 肘焰
    const k = S.last.at(g.te ?? 0.42), a0 = g.ea; if (a0 !== undefined) for (let i = 0; i < 4; i++) flick(S, [k.p[0], k.p[1], k.p[2] - 0.01], a0 + (i - 1.5) * 0.42, r * (2.1 - abs(i - 1.5) * 0.3), r * 0.27, (i < 2 ? 1 : -1) * 1, (i < 2 ? -1 : 1) * 3.2, { h: r * 0.24 });
  }
  if (head) {
    const d = V.norm(head.d), u = V.norm(V.orth(head.up ?? [0, 1, 0.35], d)), M = basis(V.cross(u, d), u, d), s = head.s;
    const H = dragonHead({ open: head.open ?? 0.7, horns: 'antler', mane: 1, maneLen: 0.62, maneSpread: 0.55, whisker: 0, beard: 1.1 });
    const c = [0, 0.45, 0.05], o0 = [M[0] * c[0] + M[1] * c[1] + M[2] * c[2], M[3] * c[0] + M[4] * c[1] + M[5] * c[2], M[6] * c[0] + M[7] * c[1] + M[8] * c[2]];
    const pos = V.sub(head.p, V.mul(o0, s)); S.group(H, { pos, R: M, scale: s, k: 0.006 });
    if (head.whisk) for (const w of head.whisk) S.tube(w, { r: [[0, r * 0.16], [0.5, r * 0.13], [1, r * 0.05]], k: 0.004, n: 44 });
  }
  return B;
}

/** 海水：同心弧叠浪高度（0..1），R 为浪弧半径 */
export function waveH(x, y, R, rings = 4) {
  const rowH = R * 0.5, j0 = floor(y / rowH);
  for (let j = j0 - 2; j <= j0 + 1; j++) { const ox = (j & 1) * R, cx = Math.round((x - ox) / (2 * R)) * 2 * R + ox, cy = j * rowH, d = hypot(x - cx, y - cy) / R; if (d < 1) { if (y < cy - R * 0.05) continue; const f = d * rings, g = f - floor(f); return 0.3 + 0.45 * sqrt(max(0, 1 - (2 * g - 1) ** 2)) + 0.25 * d; } }
  return 0.2;
}
/** 立浪花头：根 p，方向 a（弧度），高 l；浪峰内卷带水珠 */
export function breaker(S, p, l, dir, o = {}) {
  const a = PI / 2 + dir * 0.25, w = l * 0.17;
  for (let i = 0; i < 3; i++) { const L = l * (1 - i * 0.2), q = [p[0] - dir * i * w * 1.15, p[1], p[2] - i * 0.006]; S.lock(curlPath(q, [cos(a), sin(a), 0], Z, L * 1.55, dir * 0.6 / L, dir * -5.8 / L, 1.6, 26), w * (1 - i * 0.12), w * 0.6, { up: Z, k: 0.006, hair: { n: 3, amp: 0.24, w: 0.6 }, pw: 2.6, root: 1 }); }
  const tip = S.last.C[S.last.C.length - 1]; for (let i = 0; i < 3; i++) S.sphere([p[0] - dir * l * (0.02 + i * 0.16), p[1] + l * (1.08 + (i % 2) * 0.12), p[2]], l * 0.045, { k: 0.002 });
}
/** 江崖：扇形叠起的寿山石，每瓣带层叠轮廓线 */
export function peak(S, x, y0, h, w, z = 0) {
  const G = [[0, 1, 0, 0], [-0.72, 0.8, -1, 0.13], [0.72, 0.8, -1, -0.13], [-1.45, 0.58, -2, 0.27], [1.45, 0.58, -2, -0.27], [-2.15, 0.36, -3, 0.42], [2.15, 0.36, -3, -0.42]];
  for (const [u, k, lv, rot] of G.reverse()) { const H = h * k, hw = w * 0.72, cx = x + u * w * 0.62, zz = z + lv * 0.013, c = cos(rot), s = sin(rot);
    S.field((px, py, pz) => { const X0 = px - cx, Y0 = py - y0 + 0.02, X = X0 * c + Y0 * s, Y = -X0 * s + Y0 * c, q = clamp(Y / H, 0, 1);
      // 瓣形：腰部略鼓、顶端成如意尖拱
      const prof = hw * (0.8 + 0.34 * sin(q * 2.6)) * sqrt(max(0, 1 - q ** 3.6)), e = Y > H ? -(Y - H) - abs(X) * 0.3 : (prof - abs(X)) * 0.86; if (e < -0.04) return -e;
      const f = e / (hw * 0.235), g = f - floor(f), hh = zz + 0.028 + 0.013 * min(3, f) + 0.017 * sqrt(max(0, 1 - (2 * g - 1) ** 2)); return max((pz - hh) * 0.6, -e * 0.9, y0 - py); }, [cx - H * s / 2, y0 + H * c / 2, 0], hypot(H / 2 + 0.04, hw * 1.3, 0.12), { k: 0.004 }); }
}
/** 卷草边：沿直线从 a 到 b，n 个单元 */
export function scrollBorder(S, a, b, n, w, z = 0) {
  const d = V.norm(V.sub(b, a)), nn = [-d[1], d[0], 0], L = V.len(V.sub(b, a)) / n, ang = atan2(d[1], d[0]);
  const pts = []; for (let i = 0; i <= n * 8; i++) { const t = i / 8; pts.push(V.add(V.mad(V.mad(a, d, t * L), nn, sin(t * PI) * w * 0.42), [0, 0, z])); }
  S.tube(pts, { raw: true, r: w * 0.085, n: n * 10, k: 0.004 });
  for (let i = 0; i < n; i++) { const s = i & 1 ? -1 : 1, c = V.add(V.mad(V.mad(a, d, (i + 0.5) * L), nn, -s * w * 0.1), [0, 0, z * 0.4]);
    S.curl(c, Z, w * 0.3, { turns: 1.9, hand: s, dome: 0.45, ph: -ang + (s > 0 ? PI / 2 : -PI / 2), k: 0.004, sink: 1 });
    flick(S, V.mad(c, d, L * 0.2), ang + s * 0.5, L * 0.42, w * 0.15, -s * 1.5, -s * 3, { h: w * 0.1, seg: 10 }); flick(S, V.mad(c, d, -L * 0.2), ang + PI - s * 0.5, L * 0.36, w * 0.14, s * 1.5, s * 3, { h: w * 0.1, seg: 10 }); }
}
/** 云隙填充：在矩形内撒云，避开 D（已有造型） */
export function fillClouds(S, D, [x0, y0, x1, y1], o = {}) {
  const R = rng(o.seed ?? 5), put = [], z = o.z ?? 0.0;
  for (const [r, tries, gap, need] of o.sizes ?? [[0.066, 2600, 1.85, 4.2], [0.05, 4000, 1.75, 3], [0.037, 5000, 1.7, 2], [0.026, 5000, 1.6, 0]]) for (let i = 0; i < tries; i++) {
    const x = mix(x0 + r * 1.6, x1 - r * 1.6, R()), y = mix(y0 + r * 1.6, y1 - r * 1.6, R()), f = R() < 0.5 ? 1 : -1; const a = (R() < 0.5 ? 0 : PI) + (R() - 0.5) * 0.9;
    const ok = (X, Y, q, m = 0.6) => X > x0 + q * 0.7 && X < x1 - q * 0.7 && Y > y0 + q * 0.7 && Y < y1 - q * 0.7 && D.eval(X, Y, 0.02) > q * m && put.every((p) => hypot(p[0] - X, p[1] - Y) > (p[2] + q) * 0.86);
    const head = [x - Math.sin(a) * f * r * 0.5, y + cos(a) * f * r * 0.5]; if (!ok(head[0], head[1], r * gap)) continue;
    let T = 0; for (const t of [2, 3, 4.2, 5.4, 6.6]) if (ok(x + cos(a) * r * t, y + sin(a) * r * t, r * 0.8)) T = t; else break;
    if (T < need) continue;
    cloud(S, [x, y, z], r, a, { flip: f, tail: T ? T + 0.8 : 0, n: o.n });
    put.push([head[0], head[1], r * gap]); for (let t = 1.5; t <= T; t += 0.8) put.push([x + cos(a) * r * t, y + sin(a) * r * t, r * 0.8]);
  }
  return put.length;
}
