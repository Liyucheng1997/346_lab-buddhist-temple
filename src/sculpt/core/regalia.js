// 冠与盔：天王宝冠（花鬘、火焰、宝珠、冠缯）、武将盔（凤翅、缨）、菩萨高冠
import { V, lookRot } from '../anatomy.js';
import { ss, mix, gauss, smin, smax, ellipsoid, table } from './math.js';
import { sphere, tube, curve, ribbon, meshFrom } from './kit.js';
import { locks } from './parts.js';

/** 冠叶：在头周某方位竖起的卷叶尖拱饰片，h 高 w 宽；自带内层与宝珠 */
export function leafPlaque(cls, F, base, out, up, w, h, { jewel = 0, tint = 0.85, curl = 0.12, lobes = 3 } = {}) {
  const z = V.norm(out), y = V.norm(V.sub(up, V.mul(z, V.dot(up, z)))), x = V.cross(y, z), P = (a, b, c) => V.add(base, V.add(V.add(V.mul(x, a), V.mul(y, b)), V.mul(z, c))), L = [];
  // 由成对的卷叶（锁形管）向上收束成火焰尖拱
  const st = []; for (const s of [1, -1]) for (let i = 0; i < lobes; i++) { const t = i / lobes, b = h * t * 0.62, a = w * (0.5 - 0.34 * t); st.push({ p: [P(0, b * 0.9, 0.01), P(s * a * 0.75, b + h * 0.05, 0.02), P(s * a * 1.05, b + h * 0.2, 0.012), P(s * a * 0.72, b + h * 0.32, 0.02), P(s * a * 0.5, b + h * 0.24, 0.03)], r: w * 0.115 * (1 - 0.25 * t) }); }
  st.push({ p: [P(0, h * 0.35, 0.02), P(0, h * 0.62, 0.03 + curl * h * 0.4), P(0, h * 0.85, 0.02), P(0, h * 1.08, -curl * h)], r: w * 0.15 }); for (const s of [1, -1]) st.push({ p: [P(s * w * 0.12, h * 0.45, 0.01), P(s * w * 0.3, h * 0.66, 0.02), P(s * w * 0.16, h * 0.84, 0.01), P(s * w * 0.03, h * 0.98, 0)], r: w * 0.09 });
  L.push(...locks(cls, F, st, { tint, seg: 7 }));
  // 背板
  const pos = [], idx = [], n = 18, oy = table([[0, 0.42], [0.3, 0.5], [0.55, 0.4], [0.8, 0.2], [1, 0]]); for (const c of [0.004, -0.012]) for (let j = 0; j <= n; j++) for (const s of [-1, 0, 1]) pos.push(...F.p(P(s * w * oy(j / n), h * j / n, c + 0.012 * (1 - s * s)))); const m = 3 * (n + 1); for (let j = 0; j < n; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i, b = a + 1, c = a + 3, d = c + 1; idx.push(a, b, c, b, d, c, m + a, m + c, m + b, m + b, m + c, m + d); } L.push(meshFrom(cls, pos, F.mx < 0 ? idx.reverse() : idx, { tint: 0.4 }));
  if (jewel !== null) L.push(sphere('jewel', F.p(P(0, h * 0.27, 0.035)), [w * 0.12 * F.s, w * 0.15 * F.s, w * 0.1 * F.s], { seg: 18, tint: jewel }), ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return sphere(cls, F.p(P(Math.cos(a) * w * 0.165, h * 0.27 + Math.sin(a) * w * 0.195, 0.028)), w * 0.034 * F.s, { seg: 8, tint: 0.95 }); }));
  return L;
}
const bandPt = (H, a, y, o) => { const c = H.P.cran.c, r = H.P.cran.r, k = Math.sqrt(Math.max(0.05, 1 - ((y - c[1]) / r[1]) ** 2)); return [Math.sin(a) * (r[0] * k + o), y, c[2] + Math.cos(a) * (r[2] * k + o)]; };

export function regalia(F, H, kind, S, meshes, { young = false } = {}) {
  const T = 'oldGold', cy = H.P.cran.c[1], cz = H.P.cran.c[2], R = H.P.cran.r;
  // 帽/发底：贴颅一层，前缘在额上
  const front = kind === 'helmet' ? 0.235 : 0.27, edge = (x, z) => { const a = Math.abs(Math.atan2(x, z - cz)); return front - 0.09 * ss(0.5, 1.2, a) - (kind === 'helmet' ? 0.3 : 0.42) * ss(1.25, 2.1, a); };
  if (kind === 'helmet') {
    F.field((x, y, z) => { const a = Math.atan2(x, z - cz), e = edge(x, z) - y; let d = ellipsoid(x, y - cy - 0.02, z - cz, R[0] + 0.05, R[1] + 0.07, R[2] + 0.05); d -= 0.016 * Math.pow(Math.max(0, Math.cos(a * 4)), 24) * ss(0.25, 0.4, y) + 0.02 * ss(0.0, 0.01, -e) * ss(0.05, 0.04, -e); d = smax(d, e, 0.012); d = smax(d, -(ellipsoid(x, y - cy - 0.02, z - cz, R[0] + 0.022, R[1] + 0.04, R[2] + 0.022)), 0.006); return d * 0.8; }, [0, 0.2, -0.07], 0.75, { mat: 'armor', k: 0.003 });
    // 顿项：护颈披片，外张翻卷
    F.field((x, y, z) => { const a = Math.atan2(x, z - cz), r = Math.hypot(x, z - cz), t = ss(-0.02, -0.52, y), RR = 0.44 + 0.2 * t * t, q = Math.abs(a) - 1.32 - 0.12 * t; let d = Math.abs(r - RR) - 0.014 - 0.006 * Math.abs(Math.sin(y * 42)); return smax(smax(d, Math.max(-0.5 - y, y - 0.08), 0.01), -q * 0.45, 0.012) * 0.7; }, [0, -0.2, -0.1], 0.85, { mat: 'armor', k: 0.003 });
    const top = [0, cy + 0.02 + R[1] + 0.06, cz]; meshes.push(...[[0, 0.07], [0.055, 0.045], [0.1, 0.06], [0.16, 0.035]].map(([y, r]) => sphere(T, F.p([0, top[1] + y, cz]), [r * F.s, r * 0.7 * F.s, r * F.s], { seg: 18, tint: 0.9 })));
    // 盔缨：火焰状
    const st = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); st.push({ p: [[x * 0.02, top[1] + 0.16, cz + z * 0.02], [x * 0.075, top[1] + 0.27, cz + z * 0.075], [x * 0.05, top[1] + 0.39, cz + z * 0.05 - 0.03], [x * 0.015 , top[1] + 0.52 - 0.05 * (i % 3), cz - 0.07 + z * 0.02]], r: 0.032 }); } meshes.push(...locks(T, F, st, { tint: 0.5 }));
    // 凤翅
    for (const s of [1, -1]) { const st2 = []; for (let i = 0; i < 5; i++) { const b = bandPt(H, s * 1.25, 0.1 + 0.025 * i, 0.05), L = 0.66 - 0.045 * i; st2.push({ p: [b, V.add(b, [s * 0.14, 0.1 + 0.02 * i, -0.02]), V.add(b, [s * (0.25 - 0.02 * i), 0.3 + 0.01 * i, -0.08]), V.add(b, [s * (0.22 - 0.045 * i), L, -0.16])], r: 0.036 - 0.003 * i }); } meshes.push(...locks(T, F, st2, { tint: 0.9 }), sphere(T, F.p(bandPt(H, s * 1.2, 0.1, 0.06)), 0.055 * F.s, { seg: 18, tint: 0.9 })); }
    meshes.push(...leafPlaque(T, F, bandPt(H, 0, 0.27, 0.05), [0, 0.12, 1], [0, 1, 0], 0.3, 0.34, { jewel: 0 }));
  } else {
    F.field((x, y, z) => { const e = edge(x, z) - y, a = Math.atan2(x, z - cz); let d = ellipsoid(x, y - cy - 0.01, z - cz, R[0] + 0.03, R[1] + 0.035, R[2] + 0.03); d -= 0.007 * Math.sin(a * 34 + 5 * y); d = smin(d, ellipsoid(x, y - 0.74, z + 0.1, 0.15, 0.16, 0.15) - 0.008 * Math.sin(Math.atan2(x, z + 0.1) * 16 + 14 * y), 0.05); return smax(d, e, 0.012) * 0.75; }, [0, 0.3, -0.07], 0.8, { mat: 'leather', k: 0.003 });
    const by = 0.265, ring = (y, r, o, n = 90) => tube(T, Array.from({ length: n }, (_, i) => F.p(bandPt(H, i / n * Math.PI * 2, y, o))), r * F.s, { seg: 8, closed: true, tint: 0.85 }); meshes.push(ring(by, 0.018, 0.042), ring(by + 0.075, 0.016, 0.04));
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; meshes.push(sphere(i % 2 ? T : 'jewel', F.p(bandPt(H, a, by + 0.037, 0.045)), [0.021 * F.s, 0.021 * F.s, 0.021 * F.s], { seg: 10, tint: i % 2 ? 0.9 : i % 4 ? 0.5 : 0 })); }
    for (const [a, w, h, j] of [[0, 0.36, 0.5, 0], [0.72, 0.27, 0.36, 0.5], [-0.72, 0.27, 0.36, 0.5], [1.35, 0.23, 0.28, 1], [-1.35, 0.23, 0.28, 1], [2.1, 0.2, 0.22, null], [-2.1, 0.2, 0.22, null]]) meshes.push(...leafPlaque(T, F, bandPt(H, a, by + 0.06, 0.045), [Math.sin(a), 0.16, Math.cos(a)], [0, 1, 0], w, h, { jewel: j }));
    meshes.push(...[[0.9, 0.045], [0.945, 0.06], [1.0, 0.04]].map(([y, r]) => sphere(T, F.p([0, y, -0.1]), r * F.s, { seg: 16, tint: 0.9 })));
    // 冠缯：两侧飘起
    for (const s of [1, -1]) { const b = bandPt(H, s * 1.45, by, 0.05), c = curve([b, V.add(b, [s * 0.14, 0.06, -0.02]), V.add(b, [s * 0.3, -0.08, -0.05]), V.add(b, [s * 0.34, -0.38, 0.0]), V.add(b, [s * 0.5, -0.62, 0.06]), V.add(b, [s * 0.62, -0.56, 0.04])], 50).map((p) => F.p(p)); meshes.push(ribbon(T, c, (t) => F.s * (0.07 + 0.09 * t), 0.006, { up: [0.25 * s, 0.1, 1], tint: 0.6, wave: (t, q) => 0.007 * Math.cos(q * 4 + t * 9) }), sphere(T, F.p(V.add(b, [s * 0.02, 0, 0])), 0.045 * F.s, { seg: 16, tint: 0.9 })); }
  }
}
