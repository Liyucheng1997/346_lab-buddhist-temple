// 甲胄构件：鳞片/山文甲纹、带缘甲片外壳、兽面吞口、飘带
import { V } from '../anatomy.js';
import { ss, mix, gauss, bell2, smin, smax, ellipsoid } from './math.js';
import { ribbon, curve, tube, sphere, meshFrom } from './kit.js';

/** 鱼鳞甲：u 横向、v 向上（米），c 片宽；返回 0..1 高度，下缘圆弧压在下一排之上 */
export function scales(u, v, c = 0.05) {
  const rh = c * 0.62; let best = 0;
  for (let k = 0; k < 3; k++) { // 自上而下覆盖：上排压下排
    const row = Math.floor(v / rh) + 1 - k, top = (row + 1) * rh, uu = u / c + (row & 1 ? 0.5 : 0), cu = (uu - Math.floor(uu) - 0.5) * c, dy = top - v; // 距该排上缘的距离
    const len = c * 1.22, w = c * 0.5; if (dy < 0 || dy > len) continue; const yy = dy - (len - w); const inside = yy <= 0 ? Math.abs(cu) - w : Math.hypot(cu, yy) - w; if (inside < 0) { const e = Math.min(1, -inside / (c * 0.09)); return (0.35 + 0.65 * dy / len) * (0.25 + 0.75 * e) + 0.22 * gauss(cu, c * 0.05) * e; } best = 0;
  }
  return best;
}
/** 札甲/山文甲：六向交错的“山”字扣纹 */
export function mountain(u, v, c = 0.055) {
  const a = u / c * 2 * Math.PI, b = v / c * 2 * Math.PI, k = 0.866; const s = Math.cos(a) + Math.cos(-0.5 * a + k * b) + Math.cos(-0.5 * a - k * b); const t = Math.sin(a) + Math.sin(-0.5 * a + k * b) + Math.sin(-0.5 * a - k * b);
  return ss(-0.35, 0.25, Math.sin(1.6 * s + 1.9 * t)) * 0.8 + 0.2 * ss(-1, 3, s);
}
/** 甲片：在 base 外的一层硬壳，region<0 为甲片范围，带宽缘与联珠线，内填甲纹 */
export function plate(base, th, region, { rim = 0.02, rimH = 0.007, pattern = null, patH = 0.006, k = 0.005, bead = 0 } = {}) {
  return (x, y, z) => {
    const r = region(x, y, z), b = base(x, y, z) - th; if (r > 0.05 || b > 0.06) return Math.max(r * 0.8, b); const q = -r; let d = b;
    if (q > -0.01) { d -= rimH * ss(0, 0.005, q) * (1 - ss(rim, rim + 0.006, q)); d += rimH * 0.55 * gauss(q - rim * 0.5, rim * 0.16); if (pattern && q > rim) d -= patH * pattern(x, y, z) * ss(rim + 0.004, rim + 0.014, q); }
    return smax(d, r, k);
  };
}
/** 兽面吞口（狮面）。局部单位：脸半宽≈1，面朝 +z；jaw=false 时张口吞臂 */
export function beastMask(F, { mat = 'trim', jaw = true } = {}) {
  const spiral = (r, turns, cw) => (x, y, z) => { const q = Math.hypot(x, y), a = Math.atan2(y, x) * cw; const dome = ellipsoid(x, y, z, r, r, r * 0.62); if (Math.abs(dome) > 0.12) return dome; return dome - r * 0.13 * Math.cos(a + (q / r) * turns * Math.PI * 2) * ss(0.05, 0.3, q / r); };
  F.ellipsoid([0, 0.12, -0.3], [0.84, 0.72, 0.6], { mat, k: 0.05 });
  F.mirror((m) => {
    m.ellipsoid([0.36, 0.38, 0.2], [0.36, 0.17, 0.26], { mat, k: 0.1, rot: [0, 0.2, 0.28] });                    // 眉骨
    m.ellipsoid([0.36, 0.13, 0.26], [0.2, 0.17, 0.17], { mat, k: 0.03 }); m.ellipsoid([0.36, 0.13, 0.4], [0.07, 0.07, 0.06], { op: 'sub', k: 0.03 }); // 睛
    m.ellipsoid([0.27, -0.2, 0.3], [0.3, 0.19, 0.3], { mat, k: 0.07 });                                           // 上吻
    m.ellipsoid([0.14, 0.02, 0.52], [0.12, 0.1, 0.12], { mat, k: 0.05 });                                         // 鼻翼
    m.cone([0.36, -0.28, 0.46], [0.33, -0.6, 0.5], 0.075, 0.015, { mat, k: 0.02 });                               // 獠牙
    m.cone([0.62, 0.48, -0.05], [0.95, 0.78, -0.12], 0.17, 0.03, { mat, k: 0.08 });                               // 耳
    [[0.78, 0.12, 0.2, 1], [0.72, -0.22, 0.2, 1], [0.44, 0.72, 0.2, -1], [0.8, 0.42, 0.18, 1]].forEach(([x, y, r, c]) => m.child([x, y, 0.02], 1, [0, 0.45 * Math.sign(x), 0]).field(spiral(r, 1.3, c), [0, 0, 0], r * 1.2, { mat, k: 0.03 }));
  });
  F.ellipsoid([0, 0.06, 0.52], [0.15, 0.13, 0.15], { mat, k: 0.05 }); F.child([0, 0.82, 0.02]).field(spiral(0.2, 1.3, 1), [0, 0, 0], 0.25, { mat, k: 0.03 }); F.ellipsoid([0, 0.38, 0.3], [0.09, 0.16, 0.12], { mat, k: 0.06 });
  if (jaw) { F.ellipsoid([0, -0.5, 0.12], [0.42, 0.2, 0.36], { mat, k: 0.05 }); F.ellipsoid([0, -0.37, 0.38], [0.34, 0.07, 0.3], { op: 'sub', k: 0.03 }); F.mirror((m) => m.child([0.3, -0.62, 0.1]).field(spiral(0.17, 1.2, 1), [0, 0, 0], 0.22, { mat, k: 0.03 })); }
}
/** 天衣飘带：pts 控制点；宽窄随程变化，横向作折叠起伏，末端燕尾 */
export function scarf(cls, pts, { w = 0.15, th = 0.007, up = null, n = 90, fold = 0.018, turns = 1.5, seed = 1, taper = 0.35, tint = 0.6, across = 14 } = {}) {
  const c = curve(pts.map((p) => p.slice(0, 3)), n), U = up || curve(pts.map((p) => p[3] ? p[3] : [0, 0, 1]), n).map(V.norm);
  const wf = (t) => w * (0.66 + 0.34 * Math.sin(Math.PI * Math.min(1, t)) ** 0.6) * (0.86 + 0.24 * Math.sin(t * 13 + seed) + 0.1 * Math.sin(t * 29 + seed * 3)) * (1 - taper * ss(0.93, 1, t) - taper * ss(0.07, 0, t));
  return ribbon(cls, c, wf, (t) => th, { up: U, across, tint, wave: (t, s) => fold * (Math.cos(s * Math.PI * turns * (0.8 + 0.3 * Math.sin(t * 6 + seed)) + 2.4 * Math.sin(t * 7 + seed)) * (0.65 + 0.45 * Math.sin(t * 11 + seed * 2)) * (1 - 0.35 * s * s) + 0.5 * s * Math.sin(t * 17 + seed) + 0.35 * Math.sin(t * 38 + s * 2 + seed) * ss(0.5, 1, Math.abs(s))) });
}
