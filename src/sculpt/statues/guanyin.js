// 水月观音（自在坐）：普陀岩上，右膝竖起、右臂舒搭膝头，左手倚岩，左足垂踏小莲；高冠化佛、璎珞天衣、净瓶杨柳。
// 局部单位：岩座底 y=0，座面 y≈0.52，面朝 +z。
import { Sculpt } from '../sdf.js';
import { Frame, V } from '../anatomy.js';
import { ss, mix, gauss, smin, smax, ellipsoid, capsule, memo3 } from '../core/math.js';
import { Folds } from '../core/folds.js';
import { elbowIK } from '../core/robe.js';
import { placeHand } from '../core/hand.js';
import { makeHead, addHead } from '../core/head.js';
import { leg, legFolds, placeFoot, rock, locks, beadString, jitter } from '../core/parts.js';
import { scarf } from '../core/armor.js';
import { leafPlaque } from '../core/regalia.js';
import { sphere, tube, lathe, curve, xf, resample, grid } from '../core/kit.js';
import { tones } from './palette.js';

const G = 'buddhaGold', T = 'oldGold', TOP = 0.52, LX = 0.045, LZ = -0.02, ring = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2, i));
export function guanyin() {
  const S = new Sculpt(tones({ skin: 0.95, robe: 0.5, robeIn: 0.7 })), SR = new Sculpt(tones({ rock: 0.75 })), F0 = new Frame(S), FR = new Frame(SR), F = F0.child([0, TOP, 0]), J = jitter(5), meshes = [], boxes = [], lt = (y) => ss(0.02, 0.6, y), shift = (list) => list.map((m) => xf(m, { t: F.o })), wbox = (b) => b.map((v) => F.p(v));
  // ---------------- 普陀岩 ----------------
  const r1 = rock({ top: TOP, rx: 0.55, rz: 0.42, cz: -0.08, seed: 12, rough: 0.07 }), r2 = rock({ top: 0.8, rx: 0.2, rz: 0.2, cx: 0.45, cz: -0.2, seed: 4, rough: 0.05 }), r3 = rock({ top: 0.3, rx: 0.3, rz: 0.24, cx: -0.38, cz: 0.14, seed: 7, rough: 0.05 });
  FR.field((x, y, z) => smin(smin(r1(x, y, z), r2(x, y, z), 0.06), r3(x, y, z), 0.05) * 0.8, [0, 0.35, -0.05], 0.95, { mat: 'rock', k: 0.002 });
  // 踏足小莲台
  const LC = [0.215, 0, 0.41];
  for (const [r, h, t] of [[0.12, 0.07, 0.5], [0.105, 0.085, 0.75]]) for (let i = 0; i < 9; i++) { const a = (i + (t > 0.6 ? 0.5 : 0)) / 9 * Math.PI * 2; meshes.push(grid(G, 8, 9, (s, v) => { const u = s * 2 - 1, R = 0.03 + r * Math.sin(v * 1.5) ** 0.7 - 0.012 * (1 - u * u) + 0.01 * v * v, w = 0.36 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.9)) ** 0.7; return [LC[0] + Math.sin(a + u * w) * R, 0.05 + h * v * v, LC[2] + Math.cos(a + u * w) * R, 0.5 + 0.2 * Math.abs(u) ** 6]; }, { tint: t })); }
  meshes.push(lathe(G, [[0, 0.03], [0.1, 0.03], [0.115, 0.06], [0.1, 0.1], [0, 0.102]], { at: LC, seg: 30, tint: 0.5 }), lathe(T, [[0, 0], [0.13, 0], [0.12, 0.03], [0.09, 0.04], [0, 0.04]], { at: LC, seg: 30, tint: 0.4 }));
  // ---------------- 肉身 ----------------
  const flesh = memo3((X, y, Z) => {
    const t = lt(y), x = X - LX * t, z = Z - LZ * t, ax = Math.sqrt(x * x + 0.0005);
    let d = ellipsoid(x, y - 0.455, z + 0.015, 0.168, 0.155, 0.118); d = smin(d, ellipsoid(x + 0.008, y - 0.27, z - 0.002, 0.135, 0.17, 0.112), 0.07); d = smin(d, ellipsoid(x, y - 0.12, z, 0.19, 0.12, 0.15), 0.08);
    d = smin(d, capsule(ax, y, z, [0.03, 0.578, -0.03], [0.182, 0.525, -0.035], 0.046, 0.058), 0.055); d = smin(d, ellipsoid(ax - 0.08, y - 0.468, z - 0.062, 0.082, 0.062, 0.05), 0.045); d = smin(d, capsule(x, y, z, [0, 0.55, -0.02], [-0.01, 0.76, 0.025], 0.062, 0.056), 0.045);
    if (z > 0) { d += 0.0025 * gauss(x, 0.014) * ss(0.2, 0.3, y) * (1 - ss(0.38, 0.45, y)) + 0.014 * Math.exp(-((Math.hypot(x * 0.8, y - 0.235) / 0.009) ** 2)); for (const yr of [0.655, 0.685]) { const s = y - yr + 0.012 * (1 - Math.min(1, (x / 0.06) ** 2)); d += 0.0032 * Math.exp(-((s / (s > 0 ? 0.004 : 0.01)) ** 2)); } }
    return d;
  });
  F.field((x, y, z) => flesh(x, y, z) * 0.9, [LX, 0.4, 0], 0.45, { mat: 'skin', k: 0.012 });
  // ---------------- 裙：薄而贴体 ----------------
  const LU = leg('up', -1, { hip: [-0.1, 0.12, -0.02], knee: [-0.29, 0.46, 0.17], ankle: [-0.27, 0.075, 0.33], r: 1.08, web: [0, 0.07, 0.24] }), LH = leg('hang', 1, { hip: [0.1, 0.12, -0.02], knee: [0.22, 0.085, 0.33], ankle: [0.215, -0.315, 0.35], r: 1.06 });
  const lower = memo3((x, y, z) => { let d = ellipsoid(x, y - 0.075, z, 0.27, 0.125, 0.22); d = smin(d, LU.f(x, y, z), 0.045); return smin(d, LH.f(x, y, z), 0.045); });
  const waist = (x) => 0.185 - 0.03 * gauss(x - LX * 0.3, 0.12), skirtTop = memo3((x, y, z) => smax(flesh(x, y, z) - 0.013, y - waist(x) - 0.012, 0.008)), solid = (x, y, z) => smin(skirtTop(x, y, z), lower(x, y, z), 0.04), K = new Folds(solid);
  legFolds(K, LU, J, 1.0); legFolds(K, LH, J, 1.05);
  for (const [y, amp] of [[0.12, 0.013], [0.08, 0.015], [0.035, 0.013]]) K.add([[-0.2, y + 0.12, 0.13], [-0.09, y + 0.01, 0.2], [0.03, y - 0.025, 0.23], [0.13, y + 0.01, 0.23], [0.2, y + 0.06, 0.2]], { a: amp, w: 0.014, side: 1, taper: [0.35, 0.35] });
  for (const [q, amp] of [[0.1, 0.011], [0.32, 0.013], [0.56, 0.012]]) K.add([[0.13 + 0.03 * q, 0.03 - q * 0.36, 0.43], [0.2, -q * 0.42, 0.455], [0.27, -q * 0.38, 0.43], [0.31, 0.05 - q * 0.33, 0.36]], { a: amp, w: 0.0135, side: -1, taper: [0.45, 0.45] });
  F.field((x, y, z) => (solid(x, y, z) - K.at(x, y, z)) * 0.82, [0, 0.08, 0.1], 0.68, { mat: 'robe', k: 0.0015, mbias: 0.002 });
  // 腰裙翻边；岩上铺散的裙裾
  F.field((x, y, z) => { const a = Math.atan2(x, z - 0.02), t = waist(x) + 0.018 - y, h = 0.075 + 0.02 * Math.sin(a * 3 + 1), w = Math.sin(a * 17 + 1.6 * Math.sin(a * 4)), b = Math.min(skirtTop(x, y, z), lower(x, y, z)) - 0.012 - ss(0, h, t) * (0.01 + 0.006 * w); return smax(b, Math.max(-t, t - h - 0.008 * w), 0.006) * 0.7; }, [0, 0.14, 0], 0.32, { mat: 'robeIn', k: 0.002 });
  F.field((x, y, z) => { const a = Math.atan2(x, z + 0.06), r = Math.hypot(x * 0.8, z + 0.06), ph = a * 17 + 1.8 * Math.sin(a * 4 + 1), w = Math.asin(0.95 * Math.sin(ph)) / 1.253, t = ss(0.05, -0.18, y), R = 0.355 + 0.035 * t + 0.018 * t * w, hy = -0.17 - 0.06 * Math.sin(a * 2.3 + 0.6) - 0.012 * w; return Math.max(smax(Math.abs(r - R) - 0.011, y - 0.06, 0.03), hy - y, (Math.abs(a) - 1.5) * 0.25) * 0.6; }, [0, -0.05, 0], 0.56, { mat: 'robe', k: 0.03 });
  // ---------------- 臂 ----------------
  const shR = [-0.2 + LX, 0.522, -0.035 + LZ], shL = [0.2 + LX, 0.522, -0.035 + LZ], wrR = [-0.33, 0.56, 0.31], wrL = [0.36, 0.05, -0.02], elR = elbowIK(shR, wrR, 0.255, 0.235, [-1, 0.1, -0.3]), elL = elbowIK(shL, wrL, 0.265, 0.245, [0.7, 0, -0.8]);
  for (const [a, e, w] of [[shR, elR, wrR], [shL, elL, wrL]]) { F.ellipsoid(a, [0.062, 0.062, 0.062], { mat: 'skin', k: 0.045 }); F.cone(a, e, 0.056, 0.042, { mat: 'skin', k: 0.03 }); F.cone(e, V.lerp(e, w, 0.35), 0.042, 0.041, { mat: 'skin', k: 0.015 }); F.cone(V.lerp(e, w, 0.35), w, 0.041, 0.0285, { mat: 'skin', k: 0.015 }); }
  boxes.push(wbox(placeHand(F, { wrist: wrR, dir: [0.02, -0.42, 0.9], back: [-0.1, 0.9, 0.42], pose: { f: [[12, 18, 10, 4], [26, 34, 20, 1], [30, 38, 22, -2], [18, 26, 16, -7]], th: [[0.17, -0.03, 0.14], [0.27, -0.1, 0.28], [0.25, -0.17, 0.41], [0.19, -0.23, 0.5]] }, L: 0.225, k: 0.014, slim: 0.9 }).box), wbox(placeHand(F, { wrist: wrL, dir: [0.12, -0.12, 0.98], back: [0.1, 0.99, 0.1], pose: 'open', left: true, L: 0.225, k: 0.014, slim: 0.9 }).box));
  boxes.push(wbox(placeFoot(F, { ankle: [-0.27, 0.07, 0.34], dir: [-0.12, -0.03, 1], L: 0.255, bony: 0 }).box), wbox(placeFoot(F, { ankle: [0.215, -0.335, 0.355], dir: [0.08, -0.1, 1], L: 0.255, left: true, bony: 0 }).box)); F.cone([-0.275, 0.18, 0.3], [-0.27, 0.07, 0.33], 0.043, 0.035, { mat: 'skin', k: 0.01 }); F.cone([0.215, -0.16, 0.34], [0.215, -0.33, 0.352], 0.043, 0.035, { mat: 'skin', k: 0.01 });
  // ---------------- 络腋：自左肩斜裹至右腰的薄帛 ----------------
  F.field((x, y, z) => { const X = x - LX * lt(y), l = (y - (0.335 + 0.95 * (X + 0.1))) * 0.72, r = Math.abs(l + (z < 0 ? 0.01 : 0)) - 0.05 - 0.012 * Math.sin(X * 30), w = Math.pow(Math.abs(Math.sin(l * 78 + 1.2 * Math.sin(X * 14))), 0.8); return smax(flesh(x, y, z) - 0.008 - 0.0065 * w - 0.003 * gauss(r + 0.006, 0.006), Math.max(r, y - 0.62 - 2 * Math.max(0, Math.abs(X) - 0.1)), 0.006) * 0.75; }, [LX, 0.4, 0], 0.34, { mat: 'robe', k: 0.002 });
  // ---------------- 璎珞 ----------------
  const front = (x, y, off = 0.006) => { let z = 0.5; for (let i = 0; i < 70; i++) { const d = Math.min(flesh(x, y, z) - 0.008, solid(x, y, z)) - off; if (d < 3e-4) break; z -= d * 0.75; } return [x, y, z]; }, X0 = (y) => LX * lt(y), on = (pts, off) => curve(pts, 60).map(([x, y]) => front(x + X0(y), y, off)), M = [];
  const collar = [[-0.115, 0.585], [-0.1, 0.525], [-0.055, 0.485], [0, 0.472], [0.055, 0.485], [0.1, 0.525], [0.115, 0.585]];
  M.push(tube(T, on(collar, 0.007), 0.0058, { seg: 8, tint: 0.9 }), ...beadString(T, on(collar.map(([x, y]) => [x * 1.16, y - 0.026]), 0.007), 0.0065, { closed: false, tint: 0.95, seg: 10 }));
  for (let i = 0; i < 9; i++) { const a = (-1 + i / 4) * 1.25, x = 0.121 * Math.sin(a), y = 0.585 - 0.125 * Math.cos(a), p = front(x + X0(y), y - 0.012, 0.009), q = i === 4 ? 1.7 : 1; M.push(sphere(i % 2 ? T : 'jewel', p, [0.0088 * q, 0.0105 * q, 0.0065 * q], { seg: 14, tint: i % 2 ? 0.95 : i === 4 ? 0 : 0.5 })); if (i !== 4) M.push(...[0.024, 0.036].map((d, k) => sphere(T, front(x * 1.1 + X0(y), y - 0.014 - d, 0.007), 0.0052 - 0.001 * k, { seg: 8, tint: 0.9 }))); else M.push(...ring(14, (b) => sphere(T, front(x + X0(y) + Math.cos(b) * 0.021, y - 0.012 + Math.sin(b) * 0.024, 0.006), 0.0042, { seg: 8, tint: 0.95 }))); }
  for (const s of [1, -1]) M.push(...beadString(T, on([[0.09 * s, 0.53], [0.085 * s, 0.43], [0.05 * s, 0.33], [0.012 * s, 0.275]], 0.006), 0.0056, { closed: false, tint: 0.95, big: 6, seg: 9 }), ...beadString(T, on([[0.012 * s, 0.25], [0.07 * s, 0.185], [0.13 * s, 0.13]], 0.02), 0.0056, { closed: false, tint: 0.95, big: 6, seg: 9 }));
  const c = front(X0(0.262), 0.262, 0.01); M.push(sphere('jewel', c, [0.013, 0.016, 0.009], { seg: 18, tint: 0 }), ...ring(8, (b) => sphere(T, [c[0] + Math.cos(b) * 0.022, c[1] + Math.sin(b) * 0.024, c[2] - 0.004], [0.0088, 0.0088, 0.006], { seg: 10, tint: 0.95 })), ...resample([0.232, 0.16, 0.1].map((y) => front(c[0] - 0.003, y, 0.02)), 0.0125).map((p) => sphere(T, p, 0.0056, { seg: 8, tint: 0.9 })));
  // 臂钏、腕钏、足钏
  const band = (a, b, t, r, n = 3) => { const d = V.norm(V.sub(b, a)), x = V.norm(V.cross(d, [0.3, 0.2, 1])), z = V.cross(x, d), R = [x[0], d[0], z[0], x[1], d[1], z[1], x[2], d[2], z[2]]; for (let i = 0; i < n; i++) M.push(xf(tube(T, ring(28, (q) => [Math.cos(q) * r, (i - (n - 1) / 2) * 0.0105, Math.sin(q) * r]), i === 1 ? 0.0062 : 0.0048, { seg: 6, closed: true, tint: 0.95 }), { R, t: V.lerp(a, b, t) })); };
  band(shR, elR, 0.45, 0.056); band(shL, elL, 0.45, 0.056); band(elR, wrR, 0.9, 0.036); band(elL, wrL, 0.9, 0.036); band([-0.275, 0.18, 0.3], [-0.27, 0.07, 0.33], 0.7, 0.044, 2);
  meshes.push(...shift(M)); for (const [a, e, s] of [[shR, elR, -1], [shL, elL, 1]]) { const o = V.norm([s, 0.1, 0.7]); meshes.push(...leafPlaque(T, F, V.add(V.lerp(a, e, 0.45), V.mul(o, 0.05)), o, [0, 1, 0], 0.05, 0.075, { jewel: 0.5 })); }
  // ---------------- 头、发、高冠 ----------------
  const HF = F.child([LX * 1.25, 0.868, 0.035], 0.268, [0.17, -0.14, -0.07]), H = makeHead({ W: [[-0.605, 0.05], [-0.59, 0.125], [-0.56, 0.198], [-0.51, 0.27], [-0.44, 0.328], [-0.34, 0.374], [-0.22, 0.398], [-0.05, 0.408], [0.1, 0.402], [0.26, 0.376], [0.42, 0.31]], ear: { at: [0.39, -0.02, -0.04], rot: [0, -0.4, 0.05], s: 0.95, lobe: 0.85 } }); addHead(HF, H); crown(HF, H, meshes);
  // ---------------- 天衣 ----------------
  const w = (p, n) => [...F.p(p), n], so = { w: 0.095, fold: 0.013, turns: 2.4, tint: 0.7 };
  meshes.push(scarf(G, [w([-0.02, 0.63, -0.11], [0, 0.4, -1]), w([-0.13, 0.6, -0.1], [-0.3, 0.6, -0.8]), w([-0.235, 0.52, -0.05], [-0.9, 0.5, 0]), w([-0.27, 0.36, 0.02], [-1, 0, 0.2]), w([-0.34, 0.46, 0.12], [-0.8, 0.2, -0.5]), w([-0.4, 0.6, 0.21], [-0.5, 0.8, 0]), w([-0.42, 0.5, 0.3], [-0.9, 0.1, 0.4]), w([-0.4, 0.28, 0.31], [-0.8, 0, 0.6]), w([-0.44, 0.05, 0.29], [-0.7, 0, 0.7]), w([-0.4, -0.16, 0.36], [-0.4, 0.1, 0.9]), w([-0.47, -0.34, 0.4], [-0.4, 0.3, 0.8]), w([-0.57, -0.42, 0.36], [0.1, 0.9, 0.4])], { ...so, n: 170, seed: 3 }),
    scarf(G, [w([0.02, 0.63, -0.11], [0, 0.4, -1]), w([0.2, 0.6, -0.1], [0.3, 0.6, -0.8]), w([0.315, 0.52, -0.06], [0.9, 0.5, 0]), w([0.36, 0.36, -0.04], [1, 0, 0.4]), w([0.37, 0.24, 0.05], [0.7, 0.1, 0.7]), w([0.33, 0.1, 0.14], [0.6, 0.5, 0.7]), w([0.36, -0.04, 0.31], [0.7, 0.3, 0.7]), w([0.36, -0.2, 0.37], [0.6, 0, 0.8]), w([0.4, -0.36, 0.38], [0.5, 0.2, 0.8]), w([0.5, -0.46, 0.36], [-0.1, 0.9, 0.4])], { ...so, n: 150, seed: 6 }));
  // ---------------- 净瓶杨柳：置于身侧高岩 ----------------
  const vz = [0.46, 0.79, -0.18]; meshes.push(lathe(G, [[0, 0], [0.034, 0], [0.036, 0.008], [0.026, 0.018], [0.05, 0.05], [0.058, 0.085], [0.046, 0.12], [0.02, 0.145], [0.0145, 0.165], [0.0145, 0.215], [0.028, 0.232], [0.026, 0.238], [0.0115, 0.228], [0, 0.222]], { at: vz, seg: 40, tint: 0.85 }), ...[[0.085, 0.058], [0.146, 0.02], [0.165, 0.0145]].map(([y, r]) => lathe(T, [[r, y - 0.004], [r + 0.0045, y], [r, y + 0.004]], { at: vz, seg: 36, tint: 0.95 })));
  const lv = []; for (let b = 0; b < 6; b++) { const a = -0.9 + b * 0.62, L = 0.34 + 0.05 * (b % 3), dx = Math.cos(a), dz = Math.sin(a) * 0.6 + 0.25, P = curve([[0, 0.2, 0], [dx * 0.03, 0.32, dz * 0.03], [dx * 0.11, 0.32 + L * 0.35, dz * 0.1], [dx * 0.21, 0.3 + L * 0.2, dz * 0.18], [dx * 0.25, 0.16, dz * 0.22]].map((q) => V.add(vz, q)), 30); meshes.push(tube(T, P, (t) => 0.0042 * (1 - 0.7 * t) + 0.0008, { seg: 5, tint: 0.5 })); for (let i = 8; i < 30; i++) { const s = i % 2 ? 1 : -1, o = V.norm(V.cross(V.norm(V.sub(P[i], P[i - 1])), [0.2, 0.3, 1])); lv.push({ p: [P[i], V.add(P[i], V.add(V.mul(o, s * 0.017), [0, -0.012, 0.004])), V.add(P[i], V.add(V.mul(o, s * 0.024), [0, -0.05, 0.008]))], r: 0.0056 }); } } meshes.push(...locks(G, F0, lv, { tint: 0.7, seg: 4 }));
  // 圆月头光
  const hc = F.p([LX * 1.25, 0.9, -0.17]); meshes.push(...[[0.3, 0.0075], [0.335, 0.0055]].map(([r, q]) => lathe(G, [[r - q, 0], [r, q], [r + q, 0], [r, -q], [r - q, 0]], { seg: 110, at: hc, R: [1, 0, 0, 0, 0, -1, 0, 1, 0], tint: 0.9 })), ...ring(72, (a) => sphere(G, [hc[0] + Math.cos(a) * 0.318, hc[1] + Math.sin(a) * 0.318, hc[2]], 0.0072, { seg: 8, tint: 0.95 })));
  meshes.push(...locks(G, F0, Array.from({ length: 26 }, (_, i) => { const a = -0.35 + i / 25 * (Math.PI + 0.7), k = Math.cos(a), s = Math.sin(a), m = k >= 0 ? -1 : 1, L = 0.07 + 0.075 * Math.max(0, s) ** 2, P = (r, o) => [hc[0] + k * r - s * o, hc[1] + s * r + k * o + (r - 0.34) * 0.35, hc[2]]; return { p: [P(0.337, 0), P(0.337 + L * 0.4, -m * 0.012), P(0.337 + L * 0.75, m * 0.004), P(0.337 + L, m * 0.02)], r: 0.0105 }; }), { tint: 0.8, seg: 6 }));
  const hp = HF.p([0, 0.1, 0]), headBox = [V.sub(hp, [0.155, 0.215, 0.18]), V.add(hp, [0.155, 0.36, 0.18])], fb = [V.sub(hp, [0.13, 0.19, -0.02]), V.add(hp, [0.13, 0.08, 0.17])], chest = [F.p([-0.16, 0.18, 0]), F.p([0.24, 0.62, 0.2])];
  return { S, meshes, height: 1.86, name: '观世音菩萨', budget: 4.8e5, parts: [
    { S: SR, bmin: [-0.72, -0.004, -0.56], bmax: [0.75, 0.86, 0.5], h: 0.0066, cls: 'rockLac' }, { bmin: [-0.56, 0.02, -0.35], bmax: [0.6, 1.25, 0.72], h: 0.0036, cls: G, exclude: [headBox, chest, ...boxes] }, { bmin: chest[0], bmax: chest[1], h: 0.0026, cls: G, exclude: [headBox, ...boxes] },
    { bmin: headBox[0], bmax: headBox[1], h: 0.0024, cls: G, exclude: [fb] }, { bmin: fb[0], bmax: fb[1], h: 0.0009, cls: G, eps: 0.0007 }, ...boxes.map((b) => ({ bmin: b[0], bmax: b[1], h: 0.0019, cls: G }))] };
}

function crown(F, H, meshes) {
  const c = H.P.cran.c, r = H.P.cran.r, at = (a, y, o) => { const k = Math.sqrt(Math.max(0.05, 1 - ((y - c[1]) / r[1]) ** 2)); return [Math.sin(a) * (r[0] * k + o), y, c[2] + Math.cos(a) * (r[2] * k + o)]; };
  // 发：贴鬓梳起的细丝 + 高髻 + 垂肩发绺
  const edge = (x, z) => { const a = Math.abs(Math.atan2(x, z - c[2])); return 0.285 - 0.13 * ss(0.35, 1.05, a) - 0.42 * ss(1.35, 2.1, a); };
  F.field((x, y, z) => { const e = edge(x, z) - y, a = Math.atan2(x, z - c[2]), a2 = Math.atan2(x, z + 0.12); let d = ellipsoid(x, y - c[1] - 0.01, z - c[2], r[0] + 0.028, r[1] + 0.04, r[2] + 0.03) - 0.0065 * Math.sin(a * 46 + 9 * y); d = smin(d, smin(ellipsoid(x, y - 0.86, z + 0.12, 0.2, 0.25, 0.19), ellipsoid(x, y - 1.12, z + 0.14, 0.13, 0.15, 0.125), 0.07) - 0.01 * Math.sin(a2 * 18 + 16 * y), 0.06); return smax(d, e, 0.014) * 0.72; }, [0, 0.4, -0.08], 1.05, { mat: 'leather', k: 0.003 });
  const st = []; for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const b = at(s * (1.42 + 0.09 * i), 0.02 - 0.05 * i, 0.02), o = 0.022 * i; st.push({ p: [b, V.add(b, [s * 0.05, -0.25, -0.03]), V.add(b, [s * (0.1 + o), -0.62, 0]), V.add(b, [s * (0.28 + o), -0.95 - o, 0.1]), V.add(b, [s * (0.36 + 1.6 * o), -1.38 - 0.05 * i, 0.22]), V.add(b, [s * (0.33 + 2.2 * o), -1.7 - 0.05 * (i % 3), 0.24])], r: 0.034 }); } meshes.push(...locks(T, F, st, { tint: 0.25, seg: 7 }));
  const y0 = 0.27, hoop = (y, q, o) => tube(T, ring(90, (a) => F.p(at(a, y, o))), q * F.s, { seg: 8, closed: true, tint: 0.95 }); meshes.push(hoop(y0, 0.016, 0.04), hoop(y0 + 0.07, 0.014, 0.04), ...ring(30, (a, i) => sphere(i % 2 ? T : 'jewel', F.p(at(a, y0 + 0.035, 0.042)), 0.019 * F.s, { seg: 10, tint: i % 2 ? 0.95 : i % 4 ? 0.5 : 0 })));
  for (const [a, w, h, j] of [[0.62, 0.32, 0.62, 0.5], [-0.62, 0.32, 0.62, 0.5], [1.2, 0.28, 0.46, 0], [-1.2, 0.28, 0.46, 0], [1.85, 0.24, 0.32, null], [-1.85, 0.24, 0.32, null]]) meshes.push(...leafPlaque(T, F, at(a, y0 + 0.06, 0.05), [Math.sin(a), 0.14, Math.cos(a)], [0, 1, 0], w, h, { jewel: j, lobes: 4 }));
  // 正中：高耸冠叶，内坐化佛
  const b = at(0, y0 + 0.06, 0.055); meshes.push(...leafPlaque(T, F, V.add(b, [0, 0, -0.02]), [0, 0.12, 1], [0, 1, 0], 0.46, 0.92, { jewel: null, lobes: 5 }));
  const q = (x, y, z) => V.add(b, [x, y + 0.02, z + 0.055]), sp = (p, R, t = 0.95) => meshes.push(sphere(G, F.p(q(...p)), R.map((v) => v * F.s), { seg: 18, tint: t }));
  for (let i = 0; i < 9; i++) { const a = (i - 4) / 4 * 1.3; sp([Math.sin(a) * 0.09, 0.055, Math.cos(a) * 0.03], [0.026, 0.032, 0.02], 0.7); } sp([0, 0.1, 0.01], [0.092, 0.032, 0.045]); sp([0, 0.165, 0], [0.05, 0.062, 0.034]); sp([0.045, 0.17, 0.004], [0.024, 0.05, 0.026]); sp([-0.045, 0.17, 0.004], [0.024, 0.05, 0.026]); sp([0, 0.13, 0.036], [0.034, 0.016, 0.018]); sp([0, 0.258, 0.006], [0.036, 0.043, 0.034]); sp([0, 0.298, 0], [0.02, 0.018, 0.02]);
  for (const [R, R2, y, z] of [[0.075, 0.075, 0.262, -0.014], [0.115, 0.125, 0.17, -0.018]]) meshes.push(tube(G, ring(44, (a) => F.p(q(Math.cos(a) * R, y + Math.sin(a) * R2, z))), 0.009 * F.s, { seg: 7, closed: true, tint: 0.95 }));
  meshes.push(sphere(G, F.p([0, 0.172, H.surfZ(0, 0.172) - 0.005]), 0.019 * F.s, { seg: 18, tint: 1 })); // 白毫
  for (const s of [1, -1]) for (const [y, k] of [[0, 0.028], [-0.055, 0.02], [-0.1, 0.026], [-0.16, 0.015]]) meshes.push(sphere(k > 0.025 && y ? 'jewel' : T, F.p([s * 0.415, -0.4 + y, 0.01]), k * F.s, { seg: 12, tint: y ? 0 : 0.95 }));
}
