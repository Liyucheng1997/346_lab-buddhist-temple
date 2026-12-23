// 侍立二尊者：迦叶（苦行老僧，骨瘦纹深，抱拳而笑）与阿难（年少温雅，合掌）。立像，足底 y=0。
import { Sculpt } from '../sdf.js';
import { Frame, V } from '../anatomy.js';
import { ss, mix, gauss, smin, smax, ellipsoid, capsule, table, memo3 } from '../core/math.js';
import { Folds } from '../core/folds.js';
import { sleeve, elbowIK } from '../core/robe.js';
import { placeHand } from '../core/hand.js';
import { makeHead, addHead, headEyes } from '../core/head.js';
import { character } from '../core/faces.js';
import { armFolds, placeFoot, eyeball, jitter } from '../core/parts.js';
import { lathe, sphere } from '../core/kit.js';
import { tones } from './palette.js';

const WHO = {
  kasyapa: { name: '迦叶尊者', bony: 1, style: 'open', face: { age: 1.05, fat: 0.02, eye: 'half', brow: 0.02, tilt: -0.02, smile: 0.35, nose: 'hook', mouth: 'calm', bone: 1.25, skull: 'tall' }, head: [0.14, 0.12, 0.03], seed: 3 },
  ananda: { name: '阿难尊者', bony: 0, style: 'open', face: { age: 0, fat: 0.62, eye: 'half', brow: 0.024, smile: 0.18, nose: 'soft', mouth: 'calm', bone: 0.15, skull: 'round' }, head: [0.16, -0.1, -0.03], seed: 8 },
};
export function monk(p = {}) {
  const A = WHO[p.which || 'ananda'], young = !A.bony, S = new Sculpt(tones({ robe: 0.52, robeIn: 0.62 })), F = new Frame(S), J = jitter(A.seed), meshes = [], boxes = [], C = 'oldGold', by = 0.075;
  // 小莲台
  F.field((x, y, z) => { const r = Math.hypot(x, z), a = Math.atan2(x, z), pt = Math.abs(Math.cos(a * 8)); return smax(r - 0.31 - 0.03 * pt * ss(0.075, 0.03, Math.abs(y - 0.035)) + 0.6 * Math.max(0, y - 0.05), Math.abs(y - 0.037) - 0.037, 0.01) * 0.7; }, [0, 0.04, 0], 0.36, { mat: 'robeEdge', k: 0.003 });
  const flesh = memo3((x, y, z) => {
    const ax = Math.sqrt(x * x + 0.0005), b = A.bony; let d = ellipsoid(x, y - 1.45, z + 0.01, 0.192 - 0.01 * b, 0.19, 0.132); d = smin(d, ellipsoid(x, y - 1.2, z - 0.005 + 0.01 * b, 0.172 - 0.015 * b, 0.2, 0.132 - 0.02 * b), 0.07);
    d = smin(d, capsule(ax, y, z, [0.03, 1.605, -0.03], [0.192, 1.545, -0.035], 0.052, 0.07), 0.055); d = smin(d, capsule(x, y, z, [0, 1.55, -0.02], [0, 1.78, 0.03], 0.073 - 0.008 * b, 0.066), 0.04);
    if (z > 0) { d -= 0.007 * b * gauss(y - (1.6 - 0.1 * ax), 0.011) * ss(0.02, 0.05, ax) * (1 - ss(0.13, 0.18, ax)); if (b) { d += 0.0055 * Math.pow(0.5 + 0.5 * Math.cos((y + 0.35 * ax) * 150), 2) * ss(0.025, 0.05, ax) * (1 - ss(0.14, 0.18, ax)) * ss(1.3, 1.34, y) * (1 - ss(1.5, 1.55, y)); for (const s of [-1, 1]) d -= 0.006 * gauss(x - s * (0.028 + 0.12 * (1.74 - y)), 0.009) * ss(1.6, 1.63, y) * (1 - ss(1.72, 1.76, y)); } }
    return d;
  });
  F.field((x, y, z) => flesh(x, y, z) * 0.9, [0, 1.48, 0], 0.42, { mat: 'skin', k: 0.012 });
  const arms = [-1, 1].map((s) => { const sh = [0.215 * s, 1.535, -0.035], wr = young ? [0.034 * s, 1.37, 0.265] : [0.075 * s, 1.33, 0.25], el = elbowIK(sh, wr, 0.3, 0.27, [s, -0.9, -0.25]); return { s, sh, wr, el, dir: young ? [-0.03 * s, 0.92, 0.38] : [-0.9 * s, 0.32, 0.28], back: young ? [s, 0.05, 0] : [0.25 * s, 0.35, 0.9], pose: young ? 'press' : s < 0 ? 'fist' : { f: [[45, 40, 20, 3], [48, 42, 20, 0], [50, 44, 22, -3], [52, 46, 22, -6]], th: [[0.17, -0.03, 0.14], [0.26, -0.1, 0.29], [0.22, -0.15, 0.42], [0.14, -0.2, 0.5]] } }; });
  const sl = arms.map((a) => sleeve(V.lerp(a.el, a.sh, 0.1), V.lerp(a.el, a.wr, 0.78), { r0: 0.07, r1: 0.056, drop: 0.42, flare: 0.012, tail: 0.22, hollow: 0.55, th: 0.014 }));
  const EX = table(A.bony ? [[1.0, 0.0], [1.12, 0.03], [1.25, 0.075], [1.4, 0.115], [1.55, 0.118], [1.66, 0.088]] : [[1.0, 0.0], [1.12, 0.018], [1.25, 0.05], [1.4, 0.086], [1.55, 0.096], [1.66, 0.084]]), right = A.style === 'right';
  const opening = (x, y, z) => { const neck = y - 1.668 + 0.22 * Math.max(0, -z) - 2.5 * Math.max(0, Math.abs(x) - 0.13); if (right) return Math.max((y - (1.33 + 1.1 * (x + 0.15) - 0.35 * Math.max(0, x - 0.02))) * 0.67, neck); const f = ss(-0.06, 0.03, z); return Math.max((EX(y) - Math.abs(x)) * f - 0.05 * (1 - f), neck); };
  const upper = memo3((x, y, z) => { let d = flesh(x, y, z) - 0.017; arms.forEach((a, i) => { d = smin(d, capsule(x, y, z, a.sh, a.el, 0.078, 0.07), 0.05); const s = sl[i]; let q = smax(s.solid(x, y, z), s.cutPlane(x, y, z), 0.007); q = smax(q, -s.inner(x, y, z), 0.005); d = smin(d, q, 0.025); }); return d; });
  // 下裳两层：内裙覆踝，外衣下缘斜垂
  const col = (y) => ss(1.2, 0.2, y), hem = (a, k) => by + 0.075 + 0.02 * k + 0.02 * Math.sin(a * 2 + k) + 0.012 * Math.cos(a * 5 + k);
  const skirt = (x, y, z, o) => { const a = Math.atan2(x, z), r = Math.hypot(x * 0.8, z), t = col(y), ph = a * o.n + 1.6 * Math.sin(a * 3.1 + o.p) + 0.35 * Math.sin(y * 5 + a * 2), w = Math.asin(0.94 * Math.sin(ph)) / 1.22, R = mix(0.148, o.R, t ** 0.8) + 0.02 * Math.cos(a) * t + o.amp * ss(0.05, 0.9, t) * w; return Math.max(smax((r - R) * 0.75, y - 1.3, 0.05), o.y0(a) + 0.01 * w - y); };
  const lowIn = { n: 13, p: A.seed, R: 0.215, amp: 0.017, y0: (a) => hem(a, 0) }, lowOut = { n: 8, p: A.seed + 2, R: 0.238, amp: 0.013, y0: (a) => 0.36 + 0.09 * Math.sin(a - 0.6) + 0.03 * Math.cos(a * 3) };
  const lower = memo3((x, y, z) => Math.min(skirt(x, y, z, lowOut), skirt(x, y, z, lowIn))), solid = (x, y, z) => smin(upper(x, y, z), lower(x, y, z), 0.03), K = new Folds(solid);
  arms.forEach((a) => { armFolds(K, a.sh, a.el, a.wr, a.s, { a: 1.05, r: 0.085, sleeve: false }); for (let i = 0; i < 4; i++) { const q = V.lerp(a.el, a.wr, 0.1 + 0.19 * i); K.add([V.add(q, [0.05 * a.s, 0.05, 0.01]), V.add(q, [0.075 * a.s, -0.06, 0.02]), V.add(q, [0.055 * a.s, -0.2, 0.012 + 0.01 * J()]), V.add(q, [0.045 * a.s, -0.34 + 0.05 * i, 0])], { a: 0.014 + 0.003 * (i % 2), w: 0.0155, side: a.s, taper: [0.35, 0.15] }); } });
  // 胸腹至膝，层层兜垂的 U 形纹
  for (const [y, sag, amp, e] of [[1.12, 0.09, 0.013, 0.13], [1.02, 0.12, 0.016, 0.17], [0.92, 0.135, 0.017, 0.18], [0.81, 0.15, 0.018, 0.19], [0.69, 0.155, 0.017, 0.2], [0.57, 0.15, 0.015, 0.2]]) { const o = 0.03 + 0.015 * J(); K.add([[0.24, y + 0.16, 0.04], [e, y + 0.03, 0.16], [o, y - sag * 0.55, 0.24], [-e * 0.85, y, 0.17], [-0.24, y + 0.1, 0.05]], { a: amp, w: 0.0185, side: 1, taper: [0.4, 0.4] }); }
  if (right) for (const [o, amp] of [[0.035, 0.013], [0.08, 0.016], [0.13, 0.014]]) K.add([[0.14 - o * 0.1, 1.61 - o * 0.45, 0.07], [0.09 - o * 0.2, 1.5 - o, 0.13], [-0.03 - o * 0.2, 1.4 - o * 1.05, 0.15], [-0.15, 1.3 - o * 0.9, 0.12]], { a: amp, w: 0.0155, side: 1, taper: [0.3, 0.4] });
  else for (const s of [1, -1]) for (const [o, y0, y1, amp] of [[0.05, 1.6, 1.12, 0.013], [0.078, 1.57, 1.08, 0.015]]) K.add([0, 0.25, 0.5, 0.75, 1].map((t) => { const y = mix(y0, y1, t); return [(EX(y) * 0.85 + 0.018 + o + 0.006 * J()) * s, y, 0.14]; }), { a: amp, w: 0.0135, side: s, taper: [0.4, 0.35] });
  // 僧祇支
  F.field((x, y, z) => { const t = (A.bony ? 1.3 : 1.43) + 0.35 * x * x - y, d = flesh(x, y, z) - 0.008 - 0.0045 * ss(0, 0.005, t) * (1 - ss(0.022, 0.028, t)); return Math.max(smax(d, -t, 0.006), 1.0 - y) * 0.85; }, [0, 1.2, 0], 0.33, { mat: 'robeIn', k: 0.002 });
  F.field((x, y, z) => { let d = upper(x, y, z); const op = opening(x, y, z), q = -op, D = K.at(x, y, z), near = 1 - ss(0.034, 0.048, q); d = smax(d - D * (1 - 0.95 * near), op, 0.007); if (q > -0.01 && q < 0.05 && (right || z > -0.06)) { d -= 0.0058 * ss(0, 0.006, q) * (1 - ss(0.032, 0.04, q)); d += 0.0026 * (gauss(q - 0.0085, 0.0022) + gauss(q - 0.028, 0.0022)); } return smin(d, lower(x, y, z) - D, 0.02) * 0.82; }, [0, 0.9, 0.05], 0.98, { mat: 'robe', k: 0.0015, mbias: 0.002 });
  if (right) F.cone(arms[0].sh, arms[0].el, 0.083, 0.074, { mat: 'robeIn', k: 0.03 }); // 右肩覆偏衫
  for (const a of arms) { F.cone(V.lerp(a.el, a.wr, 0.3), a.wr, 0.042, 0.03, { mat: 'skin', k: 0.01 }); boxes.push(placeHand(F, { wrist: a.wr, dir: a.dir, back: a.back, pose: a.pose, L: 0.215, left: a.s > 0, k: 0.01, bony: A.bony, slim: 1 - 0.08 * A.bony }).box); }
  for (const s of [-1, 1]) boxes.push(placeFoot(F, { ankle: [0.085 * s, by + 0.075, 0.09], dir: [0.16 * s, 0, 1], L: 0.255, left: s > 0, bony: 0.2 + 0.7 * A.bony }).box);
  const HF = F.child([0, 1.885, 0.045], 0.285, A.head), H = makeHead(character(A.face)); addHead(HF, H); meshes.push(...headEyes(HF, H, eyeball, { r: 0.092, iris: 0.54, pupil: 0.25, sink: 0.002, gaze: [0, -0.32, 1] }));
  // 头光：细环联珠
  const hp = [0, 1.9, -0.16]; meshes.push(lathe(C, [[0.262, -0.006], [0.274, -0.004], [0.278, 0.004], [0.27, 0.01], [0.26, 0.006], [0.262, -0.006]], { seg: 90, tint: 0.85, at: hp, R: [1, 0, 0, 0, 0, -1, 0, 1, 0] }), ...Array.from({ length: 64 }, (_, i) => { const a = i / 64 * Math.PI * 2; return sphere(C, [hp[0] + Math.cos(a) * 0.289, hp[1] + Math.sin(a) * 0.289, hp[2]], 0.0085, { seg: 8, tint: 0.9 }); }));
  const headBox = [[-0.17, 1.68, -0.19], [0.17, 2.19, 0.23]];
  return { S, meshes, height: 2.19, name: A.name, budget: 1.78e5, ao: { res: 150 }, parts: [{ bmin: [-0.5, -0.004, -0.36], bmax: [0.5, 1.74, 0.5], h: 0.0048, aoR: 0.012, cls: C, exclude: [headBox, ...boxes] }, { bmin: headBox[0], bmax: headBox[1], h: 0.0019, aoR: 0.012, cls: C, eps: 0.0012 }, ...boxes.map((b) => ({ bmin: b[0], bmax: b[1], h: 0.0024, aoR: 0.012, cls: C }))] };
}
