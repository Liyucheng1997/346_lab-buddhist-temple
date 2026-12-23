// 须弥座、包袱角等石座母题
import { Carve, V, mix, sstep, clamp, smax } from './kit.js';
import { scrollBorder, flick } from './relief.js';

const { PI, sin, cos, abs, max, min, floor, sqrt, hypot, round } = Math;
/** 仰覆莲瓣带：u 沿周长（整数为瓣中心），v∈[0,1] 由束腰到外缘。返回凸起 0..1 */
export function petal(u, v) {
  const one = (off) => { const x = abs(u - off - round(u - off)) * 2, w = v < 0.55 ? 0.98 : 0.98 * sqrt(max(0, 1 - ((v - 0.55) / 0.45) ** 2)); const e = w - x; return e; };
  const e = one(0); if (e > 0) { const rim = e < 0.22 ? sstep(0, 0.07, e) : 1 - 0.38 * sstep(0.22, 0.34, e); return 0.42 + 0.58 * rim * (0.75 + 0.25 * sin(PI * v)); }
  const e2 = one(0.5); return e2 > 0 && v < 0.95 ? 0.34 * sstep(0, 0.1, e2) : 0;
}
/** 须弥座：半宽 hx、半深 hz、总高 H；返回顶面高度 */
export function sumeru(S, hx, hz, H, o = {}) {
  const Y = (o.levels ?? [0, 0.17, 0.3, 0.42, 0.62, 0.74, 0.96]).map((v) => v * H), wa = o.waist ?? 0.085, np = o.petal ?? 0.135;
  const nx = max(3, round(2 * (hx - wa * 0.5) / np)), nz = max(3, round(2 * (hz - wa * 0.5) / np));
  const f = (x, y, z) => {
    const ax = abs(x) - hx, az = abs(z) - hz, sx = ax > az; const u = sx ? z / (2 * (hz - wa * 0.45)) * nz : x / (2 * (hx - wa * 0.45)) * nx, un = (sx ? nz : nx) & 1 ? 0 : 0.5; let q;
    if (y < Y[1]) { // 圭角：壸门式底脚
      const L = sx ? hz : hx, a = abs(sx ? z : x) / L, t = y / Y[1], arch = a < 0.62 ? 0.52 - 0.3 * (a / 0.62) ** 6 + 0.1 * cos(a * 9) : 0; q = t < arch ? -0.035 : t < arch + 0.1 && a < 0.7 ? 0.006 : 0; if (t > 0.86) q -= 0.012; }
    else if (y < Y[2]) q = -0.012 - 0.007 * (abs((y - Y[1]) / (Y[2] - Y[1]) - 0.5) > 0.36 ? 0 : 1);
    else if (y < Y[3]) { const v = 1 - (y - Y[2]) / (Y[3] - Y[2]); q = mix(-wa, -0.03, v ** 0.8) - 0.012 + 0.026 * petal(u + un, v); }
    else if (y < Y[4]) { const t = (y - Y[3]) / (Y[4] - Y[3]); q = -wa - 0.004; const L = (sx ? hz : hx) - wa, a = abs(sx ? z : x); if (t < 0.12 || t > 0.88) q += 0.016; else if (a > L - 0.075) { const w = (L - a - 0.036) / 0.036; q += 0.014 + 0.02 * sqrt(max(0, 1 - w * w)) * (0.6 + 0.4 * cos((t - 0.5) * PI * 4)); } else if (a > L - 0.1) q -= 0.012; }
    else if (y < Y[5]) { const v = (y - Y[4]) / (Y[5] - Y[4]); q = mix(-wa, -0.03, v ** 0.8) - 0.012 + 0.026 * petal(u + un, v); }
    else if (y < Y[6]) q = -0.012 - 0.007 * (abs((y - Y[5]) / (Y[6] - Y[5]) - 0.5) > 0.4 ? 0 : 1) + 0.004;
    else q = -0.045;
    const bx = ax - q, bz = az - q, d = min(max(bx, bz), 0) + hypot(max(bx, 0), max(bz, 0)); return max(d * 0.75, y - H, -y);
  };
  S.field(f, [0, H / 2, 0], hypot(hx, hz, H / 2) + 0.05, { k: 0.004 });
  // 束腰与上枋的卷草
  const side = (w, y, h, dz, n) => { for (const [ry, L, D] of [[0, hx, hz], [PI, hx, hz], [PI / 2, hz, hx], [-PI / 2, hz, hx]]) { const E = new Carve(), l = L - w; scrollBorder(E, [-l, 0, 0], [l, 0, 0], round(2 * l / (h * n)), h, h * 0.05); S.group(E, { rot: [0, ry, 0], pos: [sin(ry) * (D + dz), y, cos(ry) * (D + dz)], scale: [1, 1, 0.62], k: 0.004 }); } };
  side(wa + 0.13, (Y[3] + Y[4]) / 2, (Y[4] - Y[3]) * 0.62, -wa - 0.003, 1.35);
  if (o.band !== 0) side(0.05, (Y[5] + Y[6]) / 2, (Y[6] - Y[5]) * 0.66, -0.016, 1.5);
  return H;
}
/** 包袱角：自座面垂下的三角锦袱。face: 朝向角 ry；half 上沿半宽，drop 垂深 */
export function drape(S, ry, D, y, half, drop, o = {}) {
  const E = new Carve(), th = 0.026;
  const f = (x, Y, z) => { // x 横向、Y 自上沿向下为负、z 向外
    const a = abs(x), t = -Y, e = min((half * (1 - t / drop) - a) * drop / hypot(half, drop), t + 0.008); // 到边缘距离
    if (e < -0.05) return -e;
    const p = 0.105, X = (x + t * half / drop) / p, Z2 = (x - t * half / drop) / p, fx = X - floor(X) - 0.5, fz = Z2 - floor(Z2) - 0.5, r = hypot(fx, fz); let h = 0; // 菱格团花
    if (e < 0.018) h = 0.01; else if (e < 0.026) h = -0.002; else if (e < 0.062) { const s = ((x + t * 0.7) / 0.04); h = 0.004 + 0.007 * sqrt(max(0, 1 - ((abs(s - round(s)) * 2) ** 2 + ((e - 0.044) / 0.016) ** 2))); } else if (e < 0.07) h = 0.01;
    else { h = r < 0.36 ? 0.004 + 0.007 * sstep(0.36, 0.3, r + 0.07 * cos(Math.atan2(fz, fx) * 4)) + (r < 0.1 ? 0.005 : 0) : 0; if (min(0.5 - abs(fx), 0.5 - abs(fz)) < 0.05) h = 0.007; }
    const w = 0.006 * sin(x * 14 + t * 5) * sstep(0, drop, t); return max((z - th - h - w) * 0.7, -e * 0.9, -z - 0.09);
  };
  E.field(f, [0, -drop / 2, 0], hypot(half, drop) * 0.8 + 0.1, {});
  // 角端流苏
  E.sphere([0, -drop - 0.012, 0.02], 0.026, { k: 0.006 }); for (let i = -1; i <= 1; i++) flick(E, [i * 0.012, -drop - 0.03, 0.02], -PI / 2 + i * 0.16, 0.12, 0.02, 0, i * 0.8, { h: 0.016, k: 0.006, pw: 5 });
  S.group(E, { rot: [0, ry, 0], pos: [sin(ry) * D, y, cos(ry) * D], k: 0.003 });
}
