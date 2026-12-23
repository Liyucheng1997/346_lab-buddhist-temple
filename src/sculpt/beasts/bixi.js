// 赑屃：龟身龙首负碑，朝 +z。身长约 3.2、宽约 1.7，背上碑座顶面 y≈1.15；下为海水纹石板
import { Carve, V, mirror, mix, sstep, clamp, curlPath, lookR } from './kit.js';
import { dragonHead, dragonClaw, tuft } from './dragon.js';
import { waveH, breaker } from './relief.js';

const { PI, sin, cos, abs, max, min, sqrt, floor, hypot, atan2 } = Math;
// 六角格：返回到边的归一距离（边 0，中心 1）
function hex(x, y) { const s = 0.8660254, q = [[0, 0], [0.5, s]]; let b = 9, bx = 0, by = 0; for (const [ox, oy] of q) { const X = x - ox - Math.round(x - ox), Y = y - oy - Math.round((y - oy) / (2 * s)) * 2 * s, d = X * X + Y * Y; if (d < b) { b = d; bx = X; by = Y; } } const a = max(abs(bx), abs(bx) * 0.5 + abs(by) * s); return 1 - a * 2; }
export default function () {
  const S = new Carve(), G = 0.2; // 石板厚
  // —— 海水石板 ——
  const X = 0.98, Zz = 1.72;
  S.field((x, y, z) => {
    const e = min(X - abs(x), Zz - abs(z)); if (y > G + 0.12) return y - G - 0.1;
    const w = 0.055 * waveH(x + 0.02, z + 0.03, 0.235, 4) * sstep(0.05, 0.075, e) + (e < 0.045 ? 0.03 : 0.012);
    const side = 0.012 * waveH(abs(z) - Zz > abs(x) - X ? x : z, y, 0.1, 3) * sstep(0.02, 0.035, y) * sstep(G - 0.02, G - 0.035, y);
    return max((y - G + 0.03 - w) * 0.6, (-e - side + 0.012) * 0.8, -y);
  }, [0, 0.1, 0], 2.05, {});
  const B = new Carve(); // y=0 为石板面
  // —— 甲：上隆背甲 + 缘甲 ——
  const cy = 0.42, rx = 0.74, ry = 0.42, rz = 0.98, zc = -0.22;
  B.ellipsoid([0, 0.36, zc], [0.68, 0.26, 0.92]);
  B.ellipsoid([0, cy, zc], [rx, ry, rz], { clip: [[0, cy - 0.02, 0], [0, -1, 0], 0.03], k: 0.03, amp: 0.04, relief: (x, y, z) => {
    const Y = (y - cy) / ry, a = atan2(x / rx, Y), t = (z - zc); if (Y < 0.05) return 0; // 展开坐标
    const m = hex(a * 2.75, t / 0.31 + 0.5 * 1.732), f = sstep(0, 0.16, m); return f * 0.018 + 0.012 * sstep(0.3, 0.36, m) * sstep(0.62, 0.56, m) + 0.014 * sstep(0.68, 0.8, m) + 0.012 * m; } });
  // 缘甲：一圈翻卷的边甲
  const rim = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * 2 * PI; rim.push([sin(a) * (rx + 0.03), cy - 0.02 + 0.025 * cos(a * 2), zc + cos(a) * (rz + 0.03)]); }
  B.tube(rim, { raw: true, n: 128, w: 0.105, h: 0.05, up: (t) => { const a = t * 2 * PI; return [sin(a) * 0.45, 1, cos(a) * 0.45]; }, k: 0.015, amp: 0.28, relief: (c) => { const f = c.t * 34, g = abs(f - Math.round(f)) * 2; return c.b > 0 ? 0.13 * sstep(1, 0.8, g) + 0.1 * sstep(0.62, 0.55, max(g, abs(c.a))) - 0.02 : 0; } });
  B.tube(rim.map((p) => [p[0] * 0.965, p[1] - 0.075, zc + (p[2] - zc) * 0.965]), { raw: true, n: 128, r: 0.026, k: 0.008, relief: (c) => 0.3 * abs(sin(c.t * PI * 60)), amp: 0.3 });
  // —— 碑座：仰莲托 + 槽 ——
  B.box([0, 0.86, zc], [0.76, 0.06, 0.3], { round: 0.02, k: 0.03 }); B.box([0, 0.925, zc], [0.725, 0.03, 0.262], { round: 0.012, k: 0.006 });
  B.field((x, y, z) => { z -= zc; const ax = abs(x) - 0.74, az = abs(z) - 0.28, sx = ax > az, u = (sx ? z : x) / 0.118 + (sx ? 0.5 : 0), v = clamp((y - 0.7) / 0.11, 0, 1); const q = mix(-0.09, 0.02, v ** 0.7) + (() => { const g = abs(u - Math.round(u)) * 2, w = sqrt(max(0, 1 - max(0, (v - 0.4) / 0.6) ** 2)), e = w - g; return e > 0 ? 0.024 * sstep(0, 0.12, e) - 0.01 * sstep(0.2, 0.34, e) : -0.01; })(); return max((max(ax, az) - q) * 0.7, y - 0.81, 0.62 - y); }, [0, 0.72, zc], 0.85, { k: 0.01 });
  // —— 颈 ——
  B.tube([[0, 0.38, 0.55], [0, 0.42, 0.82], [0, 0.55, 1.02], [0, 0.74, 1.12]], { w: [[0, 0.3], [0.5, 0.25], [1, 0.2]], h: [[0, 0.26], [0.5, 0.23], [1, 0.2]], up: [0, 1, -0.6], k: 0.05, n: 40, scales: { n: 18, amp: 0.1 }, belly: { amp: 0.11, k: 3.2, width: 0.95 } });
  // 颈根皱褶领
  for (let i = 0; i < 2; i++) B.torus([0, 0.4 + i * 0.012, 0.7 + i * 0.07], 0.285 - i * 0.012, 0.028, { rot: [-0.18 - i * 0.12, 0, 0], k: 0.02 });
  // —— 龙首 ——
  B.group(dragonHead({ open: 0.5, horns: 'short', maneLen: 0.5, maneSpread: 0.62, whisker: 0, beard: 0.9 }), { pos: [0, 0.45, 0.9], rot: [-0.06, 0, 0], scale: 0.82, k: 0.012 });
  // —— 四足 ——
  mirror((s) => {
    for (const [z, a, zz] of [[0.42, 0.35, 0.16], [-0.86, 0.55, -0.02]]) {
      B.tube([[s * 0.5, 0.34, z], [s * 0.76, 0.3, z + zz * 0.6], [s * 0.82, 0.16, z + zz + 0.03], [s * 0.82, 0.07, z + zz + 0.1]], { r: [[0, 0.2], [0.45, 0.165], [0.8, 0.12], [1, 0.115]], k: 0.03, n: 26, scales: { n: 14, amp: 0.13 } });
      B.group(dragonClaw({ toes: 4, spread: 1.5, curl: 0.9 }), { pos: [s * 0.82, 0.06, z + zz + 0.13], rot: [0, s * a * 0.6, 0], scale: 0.36, k: 0.012 });
      for (let i = 0; i < 4; i++) tuft(B, [s * 0.86, 0.36 - i * 0.07, z + zz * 0.6 - 0.1], [s * 0.35, 0.5 - i * 0.4, -1], [s, 0.3, 0], 0.27, 0.055, { k0: s * -3, k1: s * (i < 2 ? 14 : -14), h: 0.036 });
      B.curl([s * 0.9, 0.31, z + zz * 0.6 + 0.01], [s, 0.4, 0.25], 0.085, { turns: 2.1, hand: s, dome: 0.5, k: 0.01 });
    }
  });
  // —— 尾：贴甲后摆，末端火焰 ——
  B.tube([[0, 0.3, -1.05], [0.04, 0.24, -1.28], [0.2, 0.15, -1.42], [0.42, 0.12, -1.42], [0.58, 0.16, -1.34]], { r: [[0, 0.15], [0.5, 0.09], [1, 0.04]], up: [0, 1, 0], k: 0.04, n: 36, scales: { n: 12, amp: 0.12 }, fin: { h: 0.6, th: 0.2, pitch: 0.7 } });
  for (const [a, l] of [[-0.8, 0.24], [-0.35, 0.3], [0.1, 0.33], [0.55, 0.26]]) tuft(B, [0.57, 0.16, -1.345], [cos(a), 0.25, sin(a) + 0.4], [0, 1, -0.3], l, 0.05, { k0: a * -4, k1: a * 14 + 2, h: 0.034 });
  S.group(B, { pos: [0, G - 0.005, 0], k: 0.006 });
  // 浪花拍足
  mirror((s) => { for (const [x, z, l, d] of [[0.86, 1.2, 0.3, -1], [0.5, 1.5, 0.24, 1], [0.88, -0.25, 0.26, -1], [0.75, -1.52, 0.28, -1]]) { const W = new Carve(); breaker(W, [0, 0, 0], l, d); S.group(W, { pos: [s * x, G - 0.02, z], rot: [-0.5, s * 0.6, 0], scale: [1, 1, 1.3], k: 0.008 }); } });
  return { S, bmin: [-1.05, -0.004, -1.78], bmax: [1.05, 1.75, 1.95], ao: { ground: 0, res: 190, reach: 0.12 }, cav: 0.85 };
}
