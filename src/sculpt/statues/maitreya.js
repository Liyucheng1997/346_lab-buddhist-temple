// 弥勒（布袋和尚）：袒胸露腹、开怀而笑，右膝竖起、右手搭膝垂珠，左手按布袋。通身贴金。
import { Sculpt } from '../sdf.js';
import { Frame, V } from '../anatomy.js';
import { ss, mix, gauss, bell2, smin, smax, ellipsoid, capsule, table, memo3 } from '../core/math.js';
import { Folds } from '../core/folds.js';
import { sleeve } from '../core/robe.js';
import { placeHand } from '../core/hand.js';
import { makeHead, addHead } from '../core/head.js';
import { character } from '../core/faces.js';
import { leg, legFolds, armFolds, placeFoot, beadString, jitter } from '../core/parts.js';
import { curve, tube, sphere } from '../core/kit.js';
import { tones } from './palette.js';

function flesh(x, y, z) {
  const ax = Math.sqrt(x * x + 0.0006);
  let d = ellipsoid(x, y - 0.6, z + 0.03, 0.265, 0.17, 0.175);
  d = smin(d, ellipsoid(x, y - 0.355, z - 0.085, 0.31, 0.25, 0.262), 0.07);
  d = smin(d, ellipsoid(x, y - 0.22, z - 0.12, 0.335, 0.16, 0.25), 0.09);
  d = smin(d, capsule(ax, y, z, [0.05, 0.725, -0.05], [0.29, 0.65, -0.05], 0.09, 0.1), 0.08);
  d = smin(d, ellipsoid(ax - 0.128, y - 0.585, z - 0.115, 0.13, 0.082, 0.085), 0.035);               // 垂乳
  d = smin(d, capsule(x, y, z, [0, 0.7, -0.02], [0, 0.88, 0.03], 0.112, 0.102), 0.05);
  if (z > 0) {
    d += 0.007 * gauss(y - (0.508 + 1.4 * (ax - 0.135) ** 2), 0.012) * ss(0.02, 0.06, ax) * (1 - ss(0.2, 0.25, ax));
    d -= 0.006 * bell2((ax - 0.145) / 0.013, (y - 0.553) / 0.013);
    // 脐与腹沟
    const nr = Math.hypot(x * 0.85, (y - 0.325) * 1.15); d += 0.034 * Math.exp(-((nr / 0.02) ** 2)) - 0.006 * Math.exp(-(((nr - 0.045) / 0.018) ** 2));
    d += 0.0055 * gauss(y - (0.215 + 0.5 * x * x), 0.011) * (1 - ss(0.2, 0.3, ax)) + 0.003 * gauss(x, 0.02) * ss(0.36, 0.44, y) * (1 - ss(0.52, 0.6, y));
    for (const [q, w] of [[0.775, 1], [0.742, 0.8]]) { const s = y - (q - 0.03 * (1 - Math.min(1, (x / 0.11) ** 2))); d += 0.006 * w * Math.exp(-((s / (s > 0 ? 0.006 : 0.014)) ** 2)); }
  }
  return d;
}
const EX = table([[0.0, 0.3], [0.15, 0.305], [0.3, 0.285], [0.45, 0.24], [0.56, 0.205], [0.66, 0.16], [0.74, 0.128], [0.82, 0.12]]);
const opening = (x, y, z) => { const f = ss(-0.08, 0.02, z); return Math.max((EX(y) - Math.abs(x)) * f - 0.06 * (1 - f), y - 0.8 + 0.35 * Math.max(0, -z)); };

export function maitreya() {
  const S = new Sculpt(tones()), F = new Frame(S), J = jitter(7), g = 'buddhaGold';
  const fl = memo3(flesh), LU = leg('up', -1, { hip: [-0.17, 0.15, -0.02], knee: [-0.37, 0.5, 0.2], ankle: [-0.36, 0.09, 0.37], r: 1.32 }), LC = leg('cross', 1, { hip: [0.16, 0.14, -0.02], knee: [0.5, 0.125, 0.16], ankle: [0.03, 0.085, 0.4], r: 1.2 });
  const A = [{ s: 1, sh: [0.315, 0.64, -0.045], el: [0.455, 0.42, 0.03], wr: [0.43, 0.335, 0.255] }, { s: -1, sh: [-0.315, 0.64, -0.045], el: [-0.475, 0.475, 0.02], wr: [-0.415, 0.6, 0.24] }];
  F.field((x, y, z) => fl(x, y, z) * 0.9, [0, 0.45, 0.03], 0.5, { mat: 'skin', k: 0.02 });
  const sl = A.map((a, i) => sleeve(V.lerp(a.el, a.sh, 0.1), V.lerp(a.el, a.wr, 0.8), { r0: 0.088, r1: 0.075, drop: i ? 0.13 : 0.09, flare: 0.014 }));
  const upper = memo3((x, y, z) => {
    let d = fl(x, y, z) - 0.02; for (const a of A) d = smin(d, capsule(x, y, z, a.sh, a.el, 0.105, 0.09), 0.06);
    for (const s of sl) { let q = smax(s.solid(x, y, z), s.cutPlane(x, y, z), 0.007); q = smax(q, -s.inner(x, y, z), 0.005); d = smin(d, q, 0.03); } return d;
  });
  const lower = memo3((x, y, z) => {
    let d = ellipsoid(x, y - 0.09, z - 0.03, 0.5, 0.12, 0.31); d = smin(d, LC.f(x, y, z), 0.05); d = smin(d, LU.f(x, y, z), 0.05);
    return smax(d, -y, 0.012);
  });
  const solid = (x, y, z) => smin(upper(x, y, z), lower(x, y, z), 0.03), K = new Folds(solid);
  for (const a of A) armFolds(K, a.sh, a.el, a.wr, a.s, { r: 0.115, drop: 0.12, a: 1.15 });
  legFolds(K, LU, J, 1.15); legFolds(K, LC, J, 1.15);
  // 敞襟自肩垂落腹侧的长褶
  for (const s of [1, -1]) [[0.045, 0.72, 0.2, 0.016], [0.075, 0.68, 0.16, 0.018], [0.105, 0.6, 0.18, 0.014]].forEach(([o, y0, y1, amp]) => K.add([0, 0.25, 0.5, 0.75, 1].map((t) => { const y = mix(y0, y1, t); return [(EX(y) + o + 0.01 * J()) * s, y, 0.2 - 0.12 * t * 0]; }), { a: amp, w: 0.0155, side: s, taper: [0.4, 0.3] }));
  // 腹下裙腰兜出的弧褶
  for (const [y, amp] of [[0.09, 0.016], [0.055, 0.015]]) K.add([[0.3, y + 0.07, 0.3], [0.12, y + 0.005, 0.4], [-0.06, y, 0.4], [-0.24, y + 0.05, 0.34]], { a: amp, w: 0.016, side: -1, taper: [0.35, 0.35] });
  F.field((x, y, z) => {
    let d = upper(x, y, z); const op = opening(x, y, z), q = -op, D = K.at(x, y, z), near = 1 - ss(0.04, 0.056, q);
    d = smax(d - D * (1 - 0.95 * near), op, 0.008);
    if (q > -0.01 && q < 0.06 && z > -0.07) { d -= 0.008 * ss(0, 0.006, q) * (1 - ss(0.038, 0.046, q)); d += 0.003 * (gauss(q - 0.009, 0.0022) + gauss(q - 0.034, 0.0022)); }
    return smin(d, lower(x, y, z) - D, 0.02) * 0.82;
  }, [0, 0.4, 0.05], 0.85, { mat: 'robe', k: 0.0015, mbias: 0.002 });
  // 腰带：兜住大腹，前面打结垂带
  const belt = curve([[-0.33, 0.21, 0.16], [-0.2, 0.135, 0.345], [0, 0.115, 0.39], [0.2, 0.135, 0.345], [0.33, 0.21, 0.16]], 40), meshes = [];

  // ---------------- 手足 ----------------
  const boxes = [], L = 0.255; const put = (a, o) => { F.cone(V.lerp(a.el, a.wr, 0.3), a.wr, 0.052, 0.041, { mat: 'skin', k: 0.004 }); const h = placeHand(F, { wrist: a.wr, L, k: 0.022, slim: 1.12, ...o }); boxes.push(h.box); return h; };
  const hL = put(A[0], { dir: [0.35, -0.52, 0.72], back: [0.1, 0.85, 0.55], pose: 'rest', left: true }), hR = put(A[1], { dir: [0.18, -0.35, 0.9], back: [0, 0.95, 0.35], pose: { f: [[10, 30, 16, 4], [30, 40, 20, 1], [34, 40, 22, -2], [30, 36, 22, -6]], th: [[0.17, -0.03, 0.14], [0.26, -0.12, 0.28], [0.24, -0.2, 0.4], [0.17, -0.25, 0.49]] } });
  boxes.push(placeFoot(F, { ankle: [-0.35, 0.082, 0.385], dir: [-0.12, -0.02, 1], L: 0.3, bony: 0.1 }).box);
  boxes.push(placeFoot(F, { ankle: [0.0, 0.088, 0.425], dir: [-0.93, -0.12, 0.28], up: [0.1, 0.55, 0.8], L: 0.25, left: true, bony: 0.1 }).box);
  // 布袋：倚在左侧，袋口束紧
  const bag = [0.62, 0.17, 0.06];
  F.field((x, y, z) => {
    const X = x - bag[0], Y = y - bag[1], Z = z - bag[2], a = Math.atan2(Z, X), r = Math.hypot(X, Z), top = ss(0.02, 0.2, Y);
    let d = ellipsoid(X, Y, Z, 0.2, 0.2, 0.205); d = smin(d, capsule(X, Y, Z, [-0.05, 0.16, 0.02], [-0.11, 0.25, 0.08], 0.075, 0.035), 0.09); d = smin(d, ellipsoid(X + 0.12, Y - 0.275, Z - 0.09, 0.055, 0.035, 0.055), 0.02);
    d -= (0.005 + 0.012 * top) * (1 - Math.pow(Math.abs(Math.sin(a * 5.5 + 1.2 * Math.sin(a * 2) + 2.5 * Y)), 0.7)) * ss(0.01, 0.06, r) - 0.006 * top; return smax(d, -y, 0.01) * 0.75;
  }, [0.58, 0.22, 0.08], 0.36, { mat: 'robeIn', k: 0.01 });
  // ---------------- 头 ----------------
  const HF = F.child([0, 0.985, 0.065], 0.345, [0.0, 0.02, 0.05]);
  const H = makeHead(character({ age: 0.12, fat: 1.25, smile: 1.05, eye: 'laugh', brow: 0.022, nose: 'bulb', bone: 0.2, skull: 'round', lobe: 1.15, extra: { ear: { at: [0.432, -0.03, -0.0], rot: [0, -0.62, 0.05], s: 1.05, lobe: 1.2 },
    W: [[-0.605, 0.07], [-0.59, 0.17], [-0.56, 0.262], [-0.51, 0.33], [-0.43, 0.392], [-0.32, 0.438], [-0.2, 0.45], [-0.05, 0.43], [0.1, 0.405], [0.26, 0.372], [0.42, 0.3]],
    mouth: { open: 0.062, openD: 0.05, w: 0.17, up: 0.012, low: 0.018, corner: 0.02, muzzle: 0.012, line: [[0, -0.362], [0.05, -0.354], [0.1, -0.33], [0.145, -0.297], [0.17, -0.275]], top: [[0, -0.302], [0.02, -0.299], [0.045, -0.298], [0.1, -0.285], [0.145, -0.268], [0.172, -0.262]], bot: [[0, -0.432], [0.05, -0.42], [0.1, -0.382], [0.145, -0.33], [0.172, -0.285]] },
    cheek: { x: 0.245, y: -0.13, rx: 0.17, ry: 0.15, h: 0.062 }, chin: { y: -0.505, rx: 0.13, ry: 0.075, h: 0.03, groove: 0.014, gy: -0.452 }, philtrum: 0.003,
    brow: { depth: 0.036, bone: 0.012 }, nose: { tip: 0.022, ala: { x: 0.066, y: -0.214, rx: 0.046, ry: 0.042, h: 0.05 } } } }));
  addHead(HF, H); const ty = -0.318, tz = H.surfZ(0, ty) + 0.004;
  HF.field((x, y, z) => Math.max(Math.hypot(Math.max(Math.abs(y - ty - 1.7 * x * x) - 0.01, 0), z - tz + 1.25 * x * x) - 0.012, Math.abs(x) - 0.098) * 0.7, [0, ty, tz], 0.16, { mat: 'robeEdge', k: 0.002 }); // 一道整齐的齿带
  const uz = H.surfZ(0, 0.15);
  // 念珠：绕指垂于右膝外
  const p = hR.at([0.0, -0.05, 0.5]), q = hR.at([0.16, -0.17, 0.4]);
  const loop = [p, V.add(p, [-0.055, -0.05, 0.03]), V.add(p, [-0.085, -0.18, 0.025]), V.add(p, [-0.03, -0.27, 0.05]), V.add(p, [0.045, -0.2, 0.06]), V.add(q, [0.02, -0.04, 0.02])];
  meshes.push(...beadString('oldGold', loop, 0.0125, { tint: 0.7, seg: 14 }));
  // 颈挂长珠
  const nb = []; for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2, X = Math.sin(a) * mix(0.15, 0.17, 0.5 + 0.5 * Math.cos(a)), Y = 0.66 + 0.135 * -Math.cos(a) + 0.02, Z0 = -Math.cos(a) * -0.1; nb.push([X, Y, Z0]); }
  const front = nb.map(([x, y]) => { const back = y > 0.745; let z = 0.5; for (let i = 0; i < 60; i++) { const d = fl(x, y, z) - 0.012; if (d < 3e-4) break; z -= d * 0.8; } return back ? [x * 1.02, Math.max(y, 0.77) + 0.012, Math.max(-0.12, z)] : [x, y, z]; });
  meshes.push(...beadString('oldGold', front, 0.0155, { tint: 0.75, seg: 14 }));
  const faceBox = [[-0.185, 0.76, 0.0], [0.185, 1.09, 0.27]], headBox = [[-0.23, 0.75, -0.2], [0.23, 1.23, 0.29]], bellyBox = [[-0.24, 0.16, 0.12], [0.24, 0.75, 0.42]];
  return { S, meshes, height: 1.21, name: '弥勒佛', budget: 4.8e5, parts: [
    { bmin: [-0.68, -0.004, -0.36], bmax: [0.86, 0.84, 0.68], h: 0.0034, cls: g, exclude: [headBox, bellyBox, ...boxes] }, { bmin: bellyBox[0], bmax: bellyBox[1], h: 0.0026, cls: g, exclude: [headBox, ...boxes] },
    { bmin: headBox[0], bmax: headBox[1], h: 0.0026, cls: g, exclude: [faceBox] }, { bmin: faceBox[0], bmax: faceBox[1], h: 0.001, cls: g, eps: 0.0007 }, ...boxes.map((b) => ({ bmin: b[0], bmax: b[1], h: 0.0018, cls: g }))] };
}
