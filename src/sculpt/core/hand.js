// 手：掌骨扇面 + 三节手指正向运动学 + 大小鱼际 + 指甲 + 指节纹。单位：手长（腕横纹到中指尖）= 1。
// 右手规范位：腕在原点，指向 +z，手背 +y，拇指 +x。角度为度，正值向掌心屈。
import { V } from '../anatomy.js';
import { smin, smax, ellipsoid } from './math.js';
const R = Math.PI / 180;
export const POSES = {
  open: { f: [[6, 10, 6, 5], [8, 12, 8, 1], [12, 16, 10, -3], [16, 20, 12, -8]], th: [[0.17, -0.03, 0.14], [0.285, -0.055, 0.32], [0.335, -0.06, 0.45], [0.35, -0.065, 0.56]] },
  varada: { f: [[2, 6, 4, 4], [6, 10, 8, 1], [10, 16, 10, -3], [12, 14, 10, -8]], th: [[0.17, -0.03, 0.14], [0.27, -0.09, 0.3], [0.29, -0.12, 0.43], [0.27, -0.14, 0.54]] },
  lap: { f: [[10, 18, 10, 2], [12, 20, 10, 0], [14, 22, 12, -2], [16, 24, 14, -5]], th: [[0.16, -0.03, 0.14], [0.27, -0.1, 0.25], [0.25, -0.2, 0.34], [0.18, -0.28, 0.4]] },
  cup: { f: [[18, 30, 16, 4], [22, 32, 18, 1], [24, 34, 18, -2], [24, 34, 20, -6]], th: [[0.17, -0.03, 0.14], [0.29, -0.11, 0.26], [0.32, -0.2, 0.36], [0.3, -0.28, 0.44]] },
  hold: { f: [[52, 78, 40, 2], [58, 80, 42, 0], [62, 80, 44, -2], [66, 80, 44, -4]], th: [[0.16, -0.05, 0.14], [0.25, -0.16, 0.27], [0.2, -0.27, 0.38], [0.09, -0.32, 0.43]] },
  fist: { f: [[80, 95, 55, 1], [84, 96, 55, 0], [86, 96, 55, -1], [88, 96, 55, -3]], th: [[0.16, -0.05, 0.14], [0.24, -0.16, 0.27], [0.17, -0.24, 0.39], [0.04, -0.25, 0.44]] },
  teach: { f: [[42, 62, 34, 0], [12, 16, 10, 2], [8, 12, 8, -3], [6, 10, 6, -9]], th: [[0.16, -0.04, 0.15], [0.25, -0.15, 0.28], [0.245, -0.24, 0.39], [0.2, -0.285, 0.47]] },
  orchid: { f: [[8, 26, 14, 3], [44, 62, 36, 0], [22, 32, 18, -3], [6, 18, 10, -10]], th: [[0.16, -0.05, 0.15], [0.22, -0.18, 0.28], [0.16, -0.27, 0.38], [0.09, -0.31, 0.45]] },
  point: { f: [[4, 6, 4, 2], [70, 90, 50, 0], [76, 92, 50, -1], [80, 92, 50, -3]], th: [[0.16, -0.05, 0.14], [0.23, -0.17, 0.27], [0.15, -0.25, 0.37], [0.04, -0.27, 0.41]] },
  two: { f: [[4, 8, 5, 3], [6, 9, 6, -2], [74, 92, 50, -1], [78, 92, 50, -3]], th: [[0.16, -0.05, 0.14], [0.2, -0.18, 0.27], [0.1, -0.25, 0.36], [0.0, -0.26, 0.4]] },
  spread: { f: [[-4, 14, 10, 12], [-2, 16, 10, 3], [4, 20, 12, -7], [8, 22, 14, -18]], th: [[0.17, -0.03, 0.14], [0.32, -0.04, 0.27], [0.43, -0.05, 0.37], [0.51, -0.07, 0.44]] },
  press: { f: [[0, 2, 1, 1], [0, 2, 1, 0], [0, 2, 1, -1], [0, 3, 2, -3]], th: [[0.16, -0.02, 0.14], [0.22, -0.02, 0.3], [0.215, -0.01, 0.42], [0.19, -0.01, 0.53]] },
  rest: { f: [[14, 24, 14, 4], [18, 28, 16, 1], [22, 32, 18, -3], [26, 34, 20, -7]], th: [[0.17, -0.03, 0.14], [0.29, -0.08, 0.28], [0.33, -0.12, 0.41], [0.32, -0.16, 0.52]] },
};
const MCP = [[0.142, 0.005, 0.53], [0.048, 0.018, 0.56], [-0.046, 0.012, 0.54], [-0.132, -0.008, 0.49]], LEN = [[0.2, 0.125, 0.095], [0.22, 0.14, 0.1], [0.205, 0.13, 0.098], [0.16, 0.095, 0.085]], RAD = [0.052, 0.054, 0.051, 0.045];

/** 返回 {field(x,y,z), tips, joints}；bony 0..1 骨感（老者），plump 丰腴 */
export function makeHand(pose = 'open', { bony = 0, slim = 1, nails = true } = {}) {
  const P = typeof pose === 'string' ? POSES[pose] : pose, fing = [], tips = [];
  P.f.forEach((a, i) => {
    let ang = 0; const p = [MCP[i]], yaw = a[3] * R, L = LEN[i], r0 = RAD[i] * slim, dirs = [];
    for (let s = 0; s < 3; s++) { ang += a[s] * R; const d = [Math.sin(yaw) * Math.cos(ang), -Math.sin(ang), Math.cos(yaw) * Math.cos(ang)]; dirs.push([d, [Math.sin(yaw) * Math.sin(ang), Math.cos(ang), Math.cos(yaw) * Math.sin(ang)]]); p.push(V.add(p[s], V.mul(d, L[s]))); }
    fing.push({ p, r: [r0 * 1.08, r0 * (0.97 + 0.07 * bony), r0 * (0.87 + 0.08 * bony), r0 * 0.7], n: dirs[2][1], d: dirs[2][0] }); tips.push(p[3]);
  });
  const t = P.th, td = V.norm(V.sub(t[3], t[2])); let tn = V.norm(V.sub([0.55, 0.8, -0.1], V.mul(td, V.dot([0.55, 0.8, -0.1], td))));
  fing.push({ p: t, r: [0.082 * slim, 0.066 * slim, 0.058 * slim, 0.046 * slim], n: tn, d: td, thumb: true }); tips.push(t[3]);
  for (const f of fing) { let c = [0, 0, 0]; for (const q of f.p) c = V.add(c, V.mul(q, 0.25)); f.c = c; f.br = Math.max(...f.p.map((q) => V.len(V.sub(q, c)))) + 0.1; f.seg = [0, 1, 2].map((k) => { const a = f.p[k], b = f.p[k + 1], u = V.sub(b, a); return { a, u, l2: V.dot(u, u), ra: f.r[k], rb: f.r[k + 1] }; }); f.nail = V.add(f.p[3], V.add(V.mul(f.n, f.r[3] * 0.56), V.mul(f.d, -f.r[3] * 0.25))); }
  const cone = (x, y, z, s) => { const px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2]; let h = (px * s.u[0] + py * s.u[1] + pz * s.u[2]) / s.l2; h = h < 0 ? 0 : h > 1 ? 1 : h; const dx = px - s.u[0] * h, dy = py - s.u[1] * h, dz = pz - s.u[2] * h; return Math.sqrt(dx * dx + dy * dy + dz * dz) - (s.ra + (s.rb - s.ra) * h) + 0.004 * Math.sin(Math.PI * h) * (bony * 2 - 0.5); };
  const meta = MCP.map((m, i) => ({ a: [m[0] * 0.52, 0.0, 0.03], u: V.sub(V.add(m, [0, -0.012, 0]), [m[0] * 0.52, 0.0, 0.03]), ra: 0.075, rb: 0.062 - 0.004 * i })); meta.forEach((s) => { s.l2 = V.dot(s.u, s.u); });
  const field = (x, y, z) => {
    let d = 1e9;
    if (z < 0.85) {
      for (const m of meta) d = smin(d, cone(x, y, z, m), 0.07);
      d = smin(d, ellipsoid(x - 0.105, y + 0.055, z - 0.23, 0.085, 0.062, 0.17), 0.06);   // 大鱼际
      d = smin(d, ellipsoid(x + 0.105, y + 0.045, z - 0.27, 0.06, 0.055, 0.19), 0.05);     // 小鱼际
      d = smax(d, -ellipsoid(x + 0.005, y + 0.125, z - 0.36, 0.075, 0.05, 0.13), 0.06);   // 掌心
      if (bony > 0.2) for (let i = 0; i < 4; i++) { const m = MCP[i], u = Math.max(0, Math.min(1, (z - 0.1) / (m[2] - 0.1))); d -= bony * 0.014 * Math.exp(-(((x - m[0] * (0.45 + 0.55 * u)) / 0.016) ** 2)) * (y > 0 ? 1 : 0) * u; }
    }
    let F = 1e9;
    for (let i = 0; i < 5; i++) {
      const f = fing[i], bx = x - f.c[0], by = y - f.c[1], bz = z - f.c[2]; if (Math.sqrt(bx * bx + by * by + bz * bz) - f.br > Math.min(d, F) + 0.05) continue;
      let g = cone(x, y, z, f.seg[0]); g = smin(g, cone(x, y, z, f.seg[1]), 0.012); g = smin(g, cone(x, y, z, f.seg[2]), 0.012);
      // 指节横纹（掌侧浅槽）与指甲
      for (let k = 1; k < 3; k++) { const q = f.p[k], u = f.seg[k].u, l = Math.sqrt(f.seg[k].l2), a = ((x - q[0]) * u[0] + (y - q[1]) * u[1] + (z - q[2]) * u[2]) / l; if (Math.abs(a) < 0.03) { const w = V.len([x - q[0], y - q[1], z - q[2]]); if (w < 0.09) { const pal = f.thumb ? 0.5 : Math.max(0, Math.min(1, 0.5 - (u[1] * (z - q[2]) * -1 + u[2] * (y - q[1])) / l / (f.r[k] * 1.1))); g += (0.0026 + 0.003 * bony) * pal * Math.exp(-((a / 0.012) ** 2)); } } }
      if (nails) { const nx = x - f.nail[0], ny = y - f.nail[1], nz = z - f.nail[2], r = f.r[3], a = (nx * f.d[0] + ny * f.d[1] + nz * f.d[2]) / (r * 1.02), h = (nx * f.n[0] + ny * f.n[1] + nz * f.n[2]) / (r * 0.5), sx = f.d[1] * f.n[2] - f.d[2] * f.n[1], sy = f.d[2] * f.n[0] - f.d[0] * f.n[2], sz = f.d[0] * f.n[1] - f.d[1] * f.n[0], s = (nx * sx + ny * sy + nz * sz) / (r * 0.7), q = Math.sqrt(a * a + h * h + s * s); if (q < 1.6) { g = smin(g, (q - 1) * r * 0.55, 0.006); if (q > 1 && h > -0.2) g += 0.002 * Math.exp(-(((q - 1.16) / 0.12) ** 2)); } }
      d = smin(d, g, f.thumb ? 0.05 : (z < MCP[i][2] + 0.07 && y > -0.1 ? 0.035 : 0.012)); F = Math.min(F, g);
    }
    return d;
  };
  return { field, tips, fing };
}
/** 在 Sculpt 坐标系 F 中放手。wrist 腕点；dir 指向；back 手背朝向；L 手长；left 左手 */
import { lookRot } from '../anatomy.js';
export function placeHand(F, { wrist, dir, back, L, pose, left = false, mat = 'skin', k = 0.004, ...o }) {
  const h = makeHand(pose, o), z = V.norm(dir), y = V.norm(V.sub(back, V.mul(z, V.dot(back, z)))), x = V.cross(y, z), sx = left ? -1 : 1;
  const fn = (X, Y, Z) => { const dx = (X - wrist[0]) / L, dy = (Y - wrist[1]) / L, dz = (Z - wrist[2]) / L; return h.field((x[0] * dx + x[1] * dy + x[2] * dz) * sx, y[0] * dx + y[1] * dy + y[2] * dz, z[0] * dx + z[1] * dy + z[2] * dz) * L * 0.92; };
  const at = (p) => V.add(wrist, V.mul(V.add(V.add(V.mul(x, p[0] * sx), V.mul(y, p[1])), V.mul(z, p[2])), L));
  F.field(fn, at([0.05, -0.06, 0.45]), 0.68 * L, { mat, k });
  const pts = [...h.fing.flatMap((f) => f.p), [0, 0, 0], [0.12, 0, 0.1], [-0.1, 0, 0.1]].map(at), b = 0.09 * L;
  const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k])) - b), hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])) + b);
  return { at, box: [lo, hi], fn, tips: h.tips.map(at), grip: at([0.0, -0.13, 0.6]), axis: x.map((v) => v * sx) };
}
