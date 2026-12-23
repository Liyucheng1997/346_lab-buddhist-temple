// 蟠龙石柱：柱径 0.66、高 5.6，升龙绕柱两匝，首出正面(+z)，流云满布，柱脚海水江崖
import { Carve, V, mix, sstep, evalL, cullL, curlPath } from './kit.js';
import { dragonHead, dragonClaw, tuft } from './dragon.js';
import { waveH, peak, breaker, fillClouds, flick, pearl } from './relief.js';

const { PI, sin, cos, abs, max, min, sqrt, hypot, atan2 } = Math, R0 = 0.33, H = 5.6;
const P3 = (a, y, w = 0) => [sin(a) * (R0 + w), y, cos(a) * (R0 + w)]; // 角 a（0 为正面，向 +x 增）
/** 把平面浮雕（u=弧长, v=高, w=离面高）卷到柱面 */
function wrap(S, C, o = {}) {
  const f = (P) => (x, y, z) => { const r = hypot(x, z); return evalL(P, atan2(x, z) * R0, y, r - R0) * 0.9; };
  S._push(f(C.P), [0, o.y ?? H / 2, 0], o.br ?? H / 2 + 0.5, { k: 0.004 }, (x, y, z, rb) => { const a = atan2(x, z) * R0, r = hypot(x, z); if (r < R0 * 0.6 || abs(abs(a) - PI * R0) < rb * 1.6) return f(C.P); return f(cullL(C.P, a, y, r - R0, rb * 1.5, evalL(C.P, a, y, r - R0))); });
}
export default function () {
  const S = new Carve(), D = new Carve();
  S.field((x, y, z) => { const r = hypot(x, z); let R = R0; if (y < 0.2) R = R0 + 0.075 * sstep(0.2, 0.17, y) + 0.02 * sstep(0.1, 0.085, y); if (y > H - 0.16) R = R0 + 0.035 * sstep(H - 0.16, H - 0.14, y); return max((r - R) * 0.8, y - H, -y); }, [0, H / 2, 0], H / 2 + 0.45, {});
  // —— 龙身：自下而上绕行 ——
  const r = 0.12, turns = 2.15, a1 = -0.35, y1 = 4.42, a0 = a1 - turns * 2 * PI, n = 26, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = mix(a1, a0, t), y = mix(y1 - 0.05, 0.98, t ** 0.94) + 0.13 * sin(t * PI * 9) * (1 - t * 0.4); pts.push(P3(a, y, 0.065 + 0.02 * sin(t * PI * 9 + 1) - 0.03 * sstep(0.85, 1, t))); }
  const neck = [P3(0.5, 4.52, 0.24), P3(0.3, 4.62, 0.17), P3(0.0, 4.55, 0.1)];
  const path = [...neck, ...pts], out = (p) => V.norm([p[0], 0, p[2]]);
  D.tube(path, { r: [[0, r * 0.72], [0.1, r * 0.88], [0.35, r], [0.65, r * 0.9], [0.88, r * 0.48], [1, r * 0.18]], n: 260, k: 0.004, up: (t, T) => { const q = path[Math.round(t * (path.length - 1))], o = out(q), side = V.cross(o, T); return V.add(V.mul(o, 0.45), V.mul(side, -1)); }, scales: { n: 13, amp: 0.16 }, belly: { amp: 0.16, k: 3, width: 1.0 }, fin: { h: 0.62, th: 0.17, pitch: 0.62, lean: 0.8, from: 0.02, to: 0.97 } });
  const B = D.last;
  { const q = B.at(1), o = out(q.p); for (const [da, l, k] of [[-0.8, 0.17, -3], [-0.3, 0.24, -2.4], [0.15, 0.27, 2], [0.6, 0.21, 2.6]]) D.lock(curlPath(q.p, V.rotAx(V.orth(q.T, o), o, da), o, l, -k * 0.5 / l, k / l, 1.8, 18), 0.036, 0.024, { up: o, k: 0.006, hair: { n: 2, amp: 0.24 } }); }
  // —— 首：转向正面，俯视 ——
  { const hp = V.add(neck[0], [0.0, 0.03, 0.0]), d = V.norm([0.72, -0.16, 0.68]), u = V.norm(V.orth([0, 1, 0.12], d)), x = V.cross(u, d), M = [x[0], u[0], d[0], x[1], u[1], d[1], x[2], u[2], d[2]], s = 0.56, w = (l) => V.add(hp, V.mul([M[0] * l[0] + M[1] * (l[1] - 0.45) + M[2] * (l[2] - 0.05), M[3] * l[0] + M[4] * (l[1] - 0.45) + M[5] * (l[2] - 0.05), M[6] * l[0] + M[7] * (l[1] - 0.45) + M[8] * (l[2] - 0.05)], s));
    D.group(dragonHead({ open: 0.75, horns: 'antler', maneLen: 0.6, maneSpread: 0.6, whisker: 1, beard: 1.1 }), { pos: w([0, 0, 0]), R: M, scale: s, k: 0.006 }); }
  // —— 四足 ——
  const leg = (t, da1, dy1, da2, dy2, yaw, w2 = 0.11) => { const q = B.at(t), a = atan2(q.p[0], q.p[2]), y = q.p[1], A = P3(a + da1, y + dy1, 0.13), C = P3(a + da2, y + dy2, w2), w = r * 0.64;
    D.tube([q.p, A, V.lerp(A, C, 0.7), C], { r: [[0, w * 1.45], [0.4, w * 1.05], [0.8, w * 0.72], [1, w * 0.66]], up: out(A), k: 0.012, n: 28, scales: { n: 10, amp: 0.15 } }); const E = D.last.at(0.36);
    const o = out(C), tx = [cos(a + da2), 0, -sin(a + da2)], d = V.norm(V.add(V.mul(tx, cos(yaw)), [0, sin(yaw), 0])), x = V.cross(o, d); D.group(dragonClaw({ toes: 4, spread: 1.8, curl: 0.8 }), { pos: C, R: [x[0], o[0], d[0], x[1], o[1], d[1], x[2], o[2], d[2]], scale: r * 2.2, k: 0.006 });
    const back = V.norm(V.sub(E.p, C)); for (let i = 0; i < 4; i++) { const f = (i - 1.5) * 0.42; tuft(D, E.p, V.rotAx(back, o, f), o, r * (2.3 - abs(i - 1.5) * 0.3), r * 0.28, { k0: (i < 2 ? -3 : 3), k1: (i < 2 ? 14 : -14), h: r * 0.22 }); } };
  leg(0.17, 0.5, -0.32, 1.05, -0.42, -0.2); leg(0.2, -0.35, 0.3, 0.25, 0.42, 0.6); leg(0.58, 0.45, -0.3, 1.0, -0.36, -0.1); leg(0.61, -0.4, 0.3, 0.2, 0.4, 0.5);
  // —— 柱面：海水江崖 + 流云 + 火珠 ——
  const F = new Carve(), W = PI * R0;
  F.field((x, y, z) => { const t = 0.62 + 0.04 * sin(x * 12 / W * PI / 2); if (y > t + 0.02) return y - t; const h = 0.012 + 0.04 * waveH(x, y, W / 9, 4) * sstep(t + 0.004, t - 0.02, y); return max((z - h) * 0.55, (y - t) * 0.8, 0.17 - y, -z - 0.05); }, [0, 0.4, 0], 1.25, {});
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * W / 2; peak(F, x, 0.18, 0.62, 0.07, 0.022); breaker(F, [x + W / 4 - 0.07, 0.56, 0.03], 0.2, 1); if (i < 3) breaker(F, [x + W / 4 + 0.09, 0.52, 0.03], 0.16, -1); }
  pearl(F, [0.78, 4.18, 0.05], 0.07);
  const sd = { eval: (x, y) => { const p = P3(x / R0, y, 0.02); return min(D.eval(...p), hypot(x - 0.78, y - 4.18) - 0.19); } };
  const C = new Carve(); fillClouds(C, sd, [-W, 0.86, W, H - 0.2], { seed: 21, z: 0.0, n: 2, sizes: [[0.07, 3000, 1.8, 3], [0.052, 5000, 1.75, 2], [0.038, 7000, 1.7, 2], [0.027, 7000, 1.6, 0]] }); F.group(C, { scale: [1, 1, 0.75] });
  wrap(S, F); const all = new Carve(); all.P.push(...S.P, ...D.P);
  return { S: all, parts: [{ S, bmin: [-0.45, -0.004, -0.45], bmax: [0.45, H + 0.01, 0.45], h: 0.0062 }, { S: D, bmin: [-0.9, 0.6, -0.9], bmax: [1.15, 5.4, 1.3], h: 0.0058 }], bmin: [-0.85, -0.004, -0.85], bmax: [1.05, H + 0.01, 1.15], ao: { ground: 0, res: 330, reach: 0.05 }, cav: 0.88 };
}
