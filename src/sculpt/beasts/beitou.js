// 碑首：六螭相交蟠结，中留圭形碑额。宽 1.55、高 1.15、厚 0.46，底 y=0，正面 +z（背面同）
import { Carve, V, mirror, mix, sstep, clamp } from './kit.js';
import { dragonHead, dragonClaw } from './dragon.js';
import { flick, pearl, fillClouds } from './relief.js';

const { PI, sin, cos, abs, max, min, sqrt, hypot } = Math;
export default function () {
  const S = new Carve(), D = new Carve(); // D：诸螭；S：心材与合成
  S.field((x, y, z) => { const r = 0.64, ax = abs(x), a = y > 0.42 ? hypot(ax * 0.93, y - 0.42) - r : ax * 0.93 - r; return max(a, abs(z) - 0.135, -y); }, [0, 0.5, 0], 0.98, {});
  S.box([0, 0.045, 0], [0.73, 0.05, 0.245], { round: 0.012, k: 0.006 }); S.box([0, 0.112, 0], [0.7, 0.026, 0.225], { round: 0.012, k: 0.006 });
  const body = (P, up, r, n) => { D.tube(P, { r, up, n, k: 0.004, scales: { n: 13, amp: 0.15 }, belly: { amp: 0.15, k: 3.0, width: 0.98 }, fin: { h: 0.42, th: 0.17, pitch: 0.62, lean: 0.8, to: 0.98 } }); return D.last; };
  const headAt = (p, d, u, s, o = {}) => { u = V.norm(V.orth(u, d)); const x = V.cross(u, d); D.group(dragonHead({ open: 0.55, horns: null, maneLen: 0.5, maneSpread: 0.42, whisker: 0, beard: 0, ...o }), { pos: V.add(p, V.mul(u, -0.17)), R: [x[0], u[0], d[0], x[1], u[1], d[1], x[2], u[2], d[2]], scale: s, k: 0.006 }); };
  mirror((s) => { for (const f of [1, -1]) {
    // 前后两对：首垂下角，身沿外缘上拱，于顶心相交，尾自对侧蜿蜒而下
    const o = s * f, zc = o > 0 ? 0.235 : 0.135, P = [[0.67, 0.44, 0.13], [0.7, 0.57, 0.12], [0.65, 0.76, 0.12], [0.51, 0.92, 0.13], [0.32, 0.995, 0.15], [0.12, 0.965, zc], [-0.08, 0.87, zc], [-0.25, 0.775, 0.175], [-0.35, 0.65, 0.18], [-0.31, 0.52, 0.18], [-0.36, 0.4, 0.17], [-0.49, 0.345, 0.165], [-0.55, 0.26, 0.16], [-0.47, 0.19, 0.16], [-0.37, 0.215, 0.16]].map(([x, y, z]) => [x * s, y, z * f]);
    const B = body(P, (t, T) => V.norm([T[1] * s, -T[0] * s, f * 0.3]), [[0, 0.07], [0.15, 0.085], [0.35, 0.086], [0.6, 0.066], [0.85, 0.036], [1, 0.016]], 170);
    { const q = B.at(1), a = Math.atan2(q.T[1], q.T[0]); for (const [da, l, k] of [[-0.8, 0.11, -3], [-0.25, 0.15, -2.4], [0.3, 0.16, 2], [0.9, 0.11, 3]]) { const e = new Carve(); flick(e, [0, 0, 0], a + da, l, 0.024, -k * 0.5, k); D.group(e, { pos: q.p, scale: [1, 1, f], k: 0.004 }); } }
    headAt([s * 0.655, 0.485, f * 0.125], V.norm([s * 0.12, -0.94, f * 0.3]), [s, 0.12, f * 0.35], 0.35);
    // 前肢交攫对侧之尾
    const arm = [[s * 0.64, 0.73, f * 0.13], [s * 0.53, 0.66, f * 0.24], [s * 0.44, 0.63, f * 0.26]]; D.tube(arm, { r: [[0, 0.065], [0.6, 0.044], [1, 0.035]], up: [0, 0, f], k: 0.01, n: 20, scales: { n: 10, amp: 0.15 } });
    const cd = V.norm([-s, -0.12, -f * 0.12]), cu = V.orth([0, 0, f], cd), u = V.norm(cu), x = V.cross(u, cd); D.group(dragonClaw({ toes: 4, spread: 1.6, curl: 1 }), { pos: [s * 0.42, 0.63, f * 0.262], R: [x[0], u[0], cd[0], x[1], u[1], cd[1], x[2], u[2], cd[2]], scale: 0.17, k: 0.005 });
    for (let i = 0; i < 3; i++) { const e = new Carve(); flick(e, [0, 0, 0], -PI / 2 + 0.7 + i * 0.5, 0.13, 0.023, 1, 4); D.group(e, { pos: [s * 0.54, 0.63, f * 0.2], scale: [s, 1, f], k: 0.004 }); }
  }
    // 居中一对：骑脊而下，首出两侧
    body([[s * 0.7, 0.53, 0], [s * 0.735, 0.65, 0], [s * 0.665, 0.84, 0], [s * 0.5, 1.0, 0], [s * 0.26, 1.095, 0], [0, 1.11, 0]], (t, T) => [T[1] * s, -T[0] * s, 0.02], [[0, 0.065], [0.2, 0.082], [1, 0.08]], 80);
    headAt([s * 0.7, 0.57, 0], V.norm([s * 0.3, -1, 0]), [s, 0, 0], 0.35);
  });
  const all = new Carve(); all.P.push(...S.P, ...D.P);
  for (const f of [1, -1]) { const F = new Carve(), tab = (x, y) => max(abs(x) - 0.2, y - 0.7, 0.1 - y);
    pearl(F, [0, 0.79, 0.03], 0.05);
    fillClouds(F, { eval: (x, y) => min(D.eval(x, y, f * 0.15), tab(x, y) - 0.012, hypot(x, y - 0.79) - 0.11, 0.6 - (y > 0.42 ? hypot(x * 0.93, y - 0.42) : abs(x) * 0.93)) }, [-0.62, 0.15, 0.62, 1.0], { seed: 4, z: 0.012, n: 2, sizes: [[0.04, 2500, 1.7, 2], [0.03, 4000, 1.6, 0], [0.02, 5000, 1.5, 0]] });
    F.field((x, y, z) => { const w = 0.2, t = 0.7, ax = abs(x), top = y > t - w * 0.75 ? hypot(ax, (y - (t - w * 0.75)) * 1.25) - w : ax - w, e = -max(top, 0.13 - y); const h = e < 0.013 ? 0.05 : 0.05 + 0.018 * sstep(0.013, 0.018, e) * sstep(0.036, 0.031, e) - 0.014 * sstep(0.044, 0.049, e); return max((z - h) * 0.7, -e * 0.9, -z - 0.05); }, [0, 0.41, 0], 0.42, {});
    all.group(F, { pos: [0, 0, f * 0.128], scale: [1, 1, f], k: 0.004 }); }
  all.box([0, -0.5, 0], [2, 0.5, 2], { op: 'sub' });
  const R = new Carve(); R.group(all, { scale: [0.885, 0.955, 0.72] });
  return { S: R, bmin: [-0.85, -0.004, -0.34], bmax: [0.85, 1.3, 0.34], ao: { res: 180, reach: 0.1 }, cav: 0.9 };
}
