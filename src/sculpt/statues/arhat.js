// 十八罗汉：各据一石，年龄、骨相、神情、袒覆、坐姿、持物无一雷同。
// 局部单位：岩座底 y=0，座面 y≈0.3，面朝 +z，造像左侧为 +x。
import { Sculpt } from '../sdf.js';
import { Frame, V, rng } from '../anatomy.js';
import { ss, mix, gauss, bell2, smin, smax, ellipsoid, capsule, table, memo3 } from '../core/math.js';
import { Folds } from '../core/folds.js';
import { sleeve, elbowIK } from '../core/robe.js';
import { placeHand } from '../core/hand.js';
import { makeHead, addHead, headEyes } from '../core/head.js';
import { character } from '../core/faces.js';
import { leg, legFolds, armFolds, placeFoot, eyeball, locks, rock, beadString, jitter } from '../core/parts.js';
import { attr, companion } from '../core/attributes.js';
import { tones } from './palette.js';

// 手臂预设（右手坐标，左手自动镜像）：腕点、肘向、指向、手背、手势
const ARM = {
  lapUnder: { wr: [-0.13, 0.225, 0.27], pole: [-1, -0.4, -0.6], dir: [1, 0.0, 0.14], back: [0, -1, 0.1], pose: 'lap' }, lapOver: { wr: [-0.13, 0.258, 0.275], pole: [-1, -0.4, -0.6], dir: [1, 0.0, 0.14], back: [0, -1, 0.1], pose: 'lap' },
  knee: { wr: [-0.3, 0.29, 0.27], pole: [-1, 0, -0.6], dir: [-0.1, -0.42, 0.9], back: [0, 0.9, 0.42], pose: 'rest' }, kneeUp: { wr: [-0.285, 0.57, 0.22], pole: [-1, 0.1, -0.5], dir: [0.12, -0.45, 0.88], back: [0, 0.88, 0.45], pose: 'rest' },
  chest: { wr: [-0.2, 0.42, 0.25], pole: [-1, -0.7, -0.2], dir: [0.35, 0.85, 0.25], back: [-0.5, 0.1, -0.85], pose: 'teach' }, chestIn: { wr: [-0.2, 0.4, 0.23], pole: [-1, -0.6, -0.2], dir: [0.85, 0.4, 0.2], back: [-0.2, 0.1, 1], pose: 'orchid' },
  hold: { wr: [-0.33, 0.42, 0.28], pole: [-1, -0.5, -0.3], dir: [0.2, 0.1, 0.97], back: [-0.97, 0.15, 0.15], pose: 'hold' }, palmUp: { wr: [-0.27, 0.4, 0.27], pole: [-1, -0.7, -0.2], dir: [0.25, 0.2, 0.95], back: [0, -0.97, 0.2], pose: 'cup' },
  high: { wr: [-0.36, 0.86, 0.12], pole: [-1, -0.2, 0.1], dir: [0.1, 0.85, 0.3], back: [-0.3, 0.1, -0.9], pose: 'cup' }, stretch: { wr: [-0.2, 1.08, 0.02], pole: [-1, 0.1, 0.2], dir: [0.45, 0.88, 0.05], back: [-0.2, 0.2, -0.9], pose: 'spread' }, greet: { wr: [-0.34, 0.6, 0.22], pole: [-1, -0.8, 0], dir: [-0.15, 0.95, 0.2], back: [0.1, 0.1, -1], pose: 'spread' },
  pray: { wr: [-0.036, 0.42, 0.245], pole: [-1, -0.4, -0.2], dir: [0.04, 0.92, 0.38], back: [-1, 0.05, 0], pose: 'press' },
};
export const ARHATS = [
  { name: '宾度罗跋罗堕阇尊者（坐鹿罗汉）', legs: ['up', 'hang'], arms: ['hold', 'knee'], style: 'right', lean: [0.02, 0.0], head: [0.05, -0.2, 0.05], face: { age: 0.95, fat: 0.1, eye: 'half', brow: 0.014, tilt: -0.02, frown: 0.25, nose: 'hook', mouth: 'calm', bone: 1.1, skull: 'tall' }, beard: 'short', brows: 1, prop: 'staff' },
  { name: '迦诺迦伐蹉尊者（喜庆罗汉）', legs: ['cross', 'up'], arms: ['greet', 'kneeUp'], style: 'open', lean: [-0.03, -0.02], head: [-0.06, 0.18, 0.1], face: { age: 0.15, fat: 1.0, eye: 'laugh', brow: 0.024, smile: 1, nose: 'bulb', mouth: 'open', bone: 0.2 }, prop: 'beads' },
  { name: '迦诺迦跋厘堕阇尊者（举钵罗汉）', legs: ['hang', 'cross'], arms: ['high', 'knee'], style: 'right', lean: [0.03, -0.02], head: [-0.3, -0.42, 0.06], face: { age: 0.5, fat: 0.35, eye: 'open', brow: 0.03, tilt: -0.01, nose: 'broad', mouth: 'calm', bone: 0.9, skull: 'round' }, prop: 'bowlHigh', beard: 'stubble' },
  { name: '苏频陀尊者（托塔罗汉）', legs: ['cross', 'hang'], arms: ['chestIn', 'palmUp'], style: 'open', lean: [0, 0.01], head: [0.12, 0.38, -0.03], face: { age: 0.4, fat: 0.55, eye: 'half', brow: 0.02, nose: 'soft', mouth: 'calm', smile: 0.25, bone: 0.4, skull: 'flat' }, prop: 'pagoda' },
  { name: '诺距罗尊者（静坐罗汉）', legs: ['cross', 'cross'], arms: ['lapOver', 'lapUnder'], style: 'cross', lean: [0, 0.015], head: [0.2, 0, 0], face: { age: 0.75, fat: 0.15, eye: 'shut', brow: 0.01, tilt: -0.03, nose: 'hook', mouth: 'calm', bone: 1.0, skull: 'long' }, prop: null },
  { name: '跋陀罗尊者（过江罗汉）', legs: ['up', 'cross'], arms: ['kneeUp', 'palmUp'], style: 'cross', lean: [-0.02, 0.03], head: [0.22, 0.32, 0.02], face: { age: 0.12, fat: 0.6, eye: 'half', brow: 0.02, nose: 'soft', mouth: 'calm', smile: 0.2, bone: 0.25 }, prop: 'scroll' },
  { name: '迦理迦尊者（骑象罗汉）', legs: ['hang', 'up'], arms: ['chestIn', 'kneeUp'], style: 'right', lean: [0.03, 0.02], head: [0.06, 0.22, -0.08], face: { age: 0.6, fat: 0.4, eye: 'open', brow: 0.0, tilt: 0.03, frown: 0.45, nose: 'broad', mouth: 'calm', bone: 1.0, jaw: 0.5, skull: 'flat' }, beard: 'full', brows: 1, prop: 'beadsHand' },
  { name: '伐阇罗弗多罗尊者（笑狮罗汉）', legs: ['hang', 'cross'], arms: ['knee', 'chest'], style: 'open', lean: [-0.03, 0], head: [0.1, -0.3, 0.07], face: { age: 0.45, fat: 0.7, eye: 'laugh', brow: 0.018, smile: 0.9, nose: 'bulb', mouth: 'calm', bone: 0.5 }, beard: 'stubble', prop: 'lion' },
  { name: '戍博迦尊者（开心罗汉）', legs: ['cross', 'cross'], arms: ['openR', 'openL'], style: 'bare', lean: [0, -0.02], head: [0.02, 0.1, 0.02], face: { age: 0.35, fat: 0.5, eye: 'half', brow: 0.026, smile: 0.45, nose: 'soft', mouth: 'calm', bone: 0.5, skull: 'bump' }, prop: 'heart' },
  { name: '半托迦尊者（探手罗汉）', legs: ['cross', 'up'], arms: ['stretch', 'stretch'], style: 'open', lean: [0.02, -0.04], head: [-0.32, 0.12, 0.12], face: { age: 0.3, fat: 0.5, eye: 'shut', brow: 0.03, nose: 'broad', mouth: 'roar', bone: 0.6, jaw: 0.3 }, prop: null },
  { name: '罗怙罗尊者（沉思罗汉）', legs: ['up', 'cross'], arms: ['think', 'lapUnder'], style: 'right', lean: [-0.06, 0.07], head: [0.26, -0.18, -0.12], face: { age: 0.2, fat: 0.45, eye: 'half', brow: 0.012, tilt: -0.02, frown: 0.2, nose: 'soft', mouth: 'calm', bone: 0.5, skull: 'round' }, prop: null },
  { name: '那伽犀那尊者（挖耳罗汉）', legs: ['hang', 'up'], arms: ['ear', 'kneeUp'], style: 'open', lean: [0.03, 0], head: [0.04, 0.16, 0.24], face: { age: 0.55, fat: 0.35, eye: 'laugh', brow: 0.03, tilt: -0.02, smile: 0.35, nose: 'hook', mouth: 'calm', bone: 0.8, skull: 'tall' }, prop: null },
  { name: '因揭陀尊者（布袋罗汉）', legs: ['up', 'hang'], arms: ['kneeUp', 'knee'], style: 'bare', lean: [0.02, -0.03], head: [0.02, -0.18, 0.05], face: { age: 0.4, fat: 1.15, eye: 'laugh', brow: 0.02, smile: 0.7, nose: 'bulb', mouth: 'calm', bone: 0.3, skull: 'flat' }, prop: 'bag', fat: 1 },
  { name: '伐那婆斯尊者（芭蕉罗汉）', legs: ['cross', 'up'], arms: ['hold', 'kneeUp'], style: 'cross', lean: [0.04, -0.02], head: [0.08, -0.35, -0.02], face: { age: 0.3, fat: 0.7, eye: 'half', brow: 0.022, smile: 0.3, nose: 'broad', mouth: 'calm', bone: 0.4, skull: 'long' }, beard: 'goatee', prop: 'fan' },
  { name: '阿氏多尊者（长眉罗汉）', legs: ['cross', 'cross'], arms: ['brow', 'lapUnder'], style: 'cross', lean: [0, 0.03], head: [0.12, 0.15, 0.03], face: { age: 1.05, fat: 0.1, eye: 'half', brow: 0.012, tilt: -0.045, smile: 0.35, nose: 'hook', mouth: 'calm', bone: 1.2, skull: 'long' }, beard: 'full', brows: 2, prop: null },
  { name: '注荼半托迦尊者（看门罗汉）', legs: ['hang', 'cross'], arms: ['hold', 'knee'], style: 'right', lean: [0, -0.02], head: [0.0, 0.3, 0.0], face: { age: 0.4, fat: 0.45, eye: 'glare', brow: 0.0, tilt: 0.05, frown: 0.7, nose: 'broad', mouth: 'grim', bone: 1.1, jaw: 0.6, skull: 'flat' }, beard: 'stubble', brows: 1, prop: 'staff' },
  { name: '迦叶尊者（降龙罗汉）', legs: ['up', 'hang'], arms: ['highPearl', 'fist'], style: 'right', lean: [-0.04, 0.0], head: [-0.12, -0.45, 0.04], face: { age: 0.5, fat: 0.3, eye: 'glare', brow: 0.004, tilt: 0.055, frown: 0.85, nose: 'hook', mouth: 'open', bone: 1.2, jaw: 0.5, skull: 'bump' }, beard: 'goatee', brows: 1, prop: 'dragon' },
  { name: '弥勒尊者（伏虎罗汉）', legs: ['cross', 'hang'], arms: ['chest', 'pat'], style: 'open', lean: [0.05, 0.02], head: [0.18, 0.4, -0.05], face: { age: 0.65, fat: 0.25, eye: 'open', brow: 0.004, tilt: 0.02, frown: 0.4, nose: 'hook', mouth: 'calm', bone: 1.1, skull: 'tall' }, beard: 'full', brows: 1, prop: 'tiger' },
];
Object.assign(ARM, {
  openR: { wr: [-0.2, 0.41, 0.2], pole: [-1, -0.6, -0.2], dir: [0.55, 0.45, 0.3], back: [-0.4, 0.2, 0.9], pose: 'fist' }, openL: { wr: [-0.2, 0.36, 0.215], pole: [-1, -0.6, -0.2], dir: [0.55, 0.2, 0.35], back: [-0.4, 0.2, 0.9], pose: 'fist' },
  think: { wr: [-0.215, 0.6, 0.235], pole: [-1, -0.4, 0.2], dir: [0.5, 0.82, -0.02], back: [-0.45, 0.1, 0.9], pose: 'fist' }, ear: { wr: [-0.27, 0.82, 0.12], pole: [-1, -0.1, 0.4], dir: [0.72, 0.42, -0.2], back: [-0.35, 0.75, 0.5], pose: 'point' },
  brow: { wr: [-0.22, 0.48, 0.27], pole: [-1, -0.7, -0.2], dir: [0.12, 0.95, 0.15], back: [-0.75, 0.1, -0.6], pose: 'teach' }, highPearl: { wr: [-0.4, 0.9, 0.2], pole: [-1, -0.3, 0], dir: [0.05, 0.75, 0.5], back: [-0.3, 0.4, -0.85], pose: 'cup' }, fist: { wr: [-0.3, 0.31, 0.24], pole: [-1, 0, -0.6], dir: [0.1, -0.2, 0.95], back: [-0.5, 0.85, 0.2], pose: 'fist' }, pat: { wr: [-0.42, 0.24, 0.24], pole: [-1, 0.1, -0.5], dir: [-0.25, -0.35, 0.9], back: [0, 0.92, 0.35], pose: 'rest' },
});

export function arhat(p = {}) {
  const A = ARHATS[(p.index ?? 0) % 18], idx = p.index ?? 0, S = new Sculpt(tones({ skin: 0.88, robe: 0.52, robeIn: 0.55, robeEdge: 0.7, rock: 0.3, demon: 0.5, trim: 0.85 })), F0 = new Frame(S), top = 0.3, F = F0.child([0, top, 0]), J = jitter(idx + 21), meshes = [], boxes = [], C = 'oldGold';
  const [lx, lz] = A.lean, fat = A.fat || 0, bony = Math.max(0, A.face.age * 1.1 - (A.face.fat ?? 0.4) * 0.6), lt = (y) => ss(0.05, 0.62, y);
  // ---------------- 肉身 ----------------
  const makeFlesh = (det) => memo3((X, y, Z) => {
    const t = lt(y), x = X - lx * t, z = Z - lz * t, ax = Math.sqrt(x * x + 0.0005);
    let d = ellipsoid(x, y - 0.45, z + 0.02, 0.198 + 0.03 * fat, 0.165, 0.134 + 0.02 * fat); d = smin(d, ellipsoid(x, y - 0.27, z - 0.01 - 0.07 * fat, 0.182 + 0.1 * fat - 0.02 * bony, 0.17 + 0.04 * fat, 0.138 + 0.1 * fat - 0.03 * bony), 0.07);
    d = smin(d, capsule(ax, y, z, [0.03, 0.59, -0.035], [0.2, 0.525, -0.035], 0.055, 0.074), 0.06); d = smin(d, ellipsoid(ax - 0.095, y - 0.478 + 0.02 * fat, z - 0.066, 0.096, 0.066, 0.052 + 0.02 * fat), 0.045);
    d = smin(d, capsule(x, y, z, [0, 0.55, -0.02], [A.head[2] * -0.1, 0.76, 0.025], 0.076 + 0.012 * fat - 0.008 * bony, 0.068 + 0.01 * fat), 0.04);
    if (det && z > 0) { d -= 0.0065 * bony * gauss(y - (0.582 - 0.1 * ax), 0.011) * ss(0.02, 0.05, ax) * (1 - ss(0.13, 0.18, ax)); if (bony > 0.25 && y < 0.5) d += 0.0045 * bony * Math.pow(0.5 + 0.5 * Math.cos((y + 0.35 * ax) * 165), 2) * ss(0.03, 0.055, ax) * (1 - ss(0.15, 0.19, ax)) * ss(0.33, 0.37, y) * (1 - ss(0.45, 0.5, y)); d += 0.0035 * gauss(x, 0.012) * ss(0.36, 0.42, y) * (1 - ss(0.52, 0.56, y)); for (const s of [-1, 1]) d -= 0.005 * bony * gauss(x - s * (0.03 + 0.12 * (0.72 - y)), 0.009) * ss(0.58, 0.61, y) * (1 - ss(0.7, 0.74, y)); if (fat) { const nr = Math.hypot(x * 0.85, y - 0.27); d += 0.022 * Math.exp(-((nr / 0.014) ** 2)); } d -= 0.004 * bell2((ax - 0.105) / 0.01, (y - 0.455) / 0.01); }
    return d;
  }), flesh = makeFlesh(true), base = makeFlesh(false); // 袍服覆在不带骨骼细节的大形上
  F.field((x, y, z) => flesh(x, y, z) * 0.9, [lx, 0.45, lz], 0.42, { mat: 'skin', k: 0.012 });
  // ---------------- 岩座 ----------------
  const rk = rock({ top, rx: 0.56, rz: 0.44, cz: -0.05, seed: idx + 3, rough: 0.05 }), hang = A.legs.includes('hang');
  F0.field((x, y, z) => { let d = rk(x, y, z); return d * 0.8; }, [0, 0.13, -0.05], 0.72, { mat: 'rock', k: 0.008 });
  if (hang) { const s = A.legs[0] === 'hang' ? -1 : 1, r2 = rock({ top: 0.06, rx: 0.17, rz: 0.17, cx: 0.2 * s, cz: 0.46, seed: idx + 40, rough: 0.012 }); F0.field((x, y, z) => r2(x, y, z) * 0.8, [0.2 * s, 0.03, 0.47], 0.3, { mat: 'rock', k: 0.03 }); }
  // ---------------- 腿臂骨架 ----------------
  const legs = A.legs.map((k, i) => leg(k, i ? 1 : -1, k === 'hang' ? { r: 1.25, ankle: [(i ? 1 : -1) * 0.2, -0.16, 0.385], knee: [(i ? 1 : -1) * 0.24, 0.11, 0.34] } : k === 'up' ? { r: 1.22, web: A.legs.includes('hang') ? false : undefined } : k === 'cross' && i ? { r: 1.12, ankle: [-0.06, 0.07, 0.35] } : { r: 1.12 }));
  const arms = A.arms.map((n, i) => { const s = i ? 1 : -1, a = ARM[n], f = (v) => [v[0] * -s, v[1], v[2]], hi = a.wr[1] > 0.35 ? 1 : 0.35, sh = [0.225 * s + lx, 0.52, -0.035 + lz], raise = a.wr[1] > 0.75 ? 0.03 : 0; sh[1] += raise; const wr = V.add(f(a.wr), [lx * hi, 0, lz * hi]), el = elbowIK(sh, wr, 0.27, 0.25, f(a.pole)); return { s, sh, el, wr, dir: f(a.dir), back: f(a.back), pose: a.pose, name: n }; });
  const bareR = A.style === 'right', sl = arms.map((a, i) => (bareR && i === 0 ? null : sleeve(V.lerp(a.el, a.sh, 0.12), V.lerp(a.el, a.wr, a.wr[1] > 0.7 ? 0.45 : 0.78), { r0: 0.072, r1: 0.064, drop: a.wr[1] > 0.7 ? 0.1 : 0.085, flare: 0.012, tail: 0.3 })));
  // ---------------- 袍 ----------------
  const EX = A.style === 'bare' ? table([[0.05, 0.12 + 0.13 * fat], [0.2, 0.15 + 0.12 * fat], [0.35, 0.17 + 0.07 * fat], [0.48, 0.16], [0.58, 0.125], [0.66, 0.1]]) : A.style === 'open' ? table([[0.16, 0.0], [0.26, 0.022], [0.36, 0.06], [0.46, 0.088], [0.55, 0.098], [0.64, 0.088]]) : table([[0.4, -0.02], [0.45, 0.012], [0.52, 0.048], [0.59, 0.072], [0.66, 0.078]]);
  const opening = (X, y, Z) => { const t = lt(y), x = X - lx * t, z = Z - lz * t; if (bareR) return Math.max((y - (0.355 + 1.12 * (x + 0.17) - 0.35 * Math.max(0, x - 0.02))) * 0.66, y - 0.655 + 0.2 * Math.max(0, -z) - 2.5 * Math.max(0, Math.abs(x) - 0.13)); const f = ss(-0.06, 0.03, z); return Math.max((EX(y) - Math.abs(x)) * f - 0.05 * (1 - f), y - 0.665 + 0.25 * Math.max(0, -z) - 2.5 * Math.max(0, Math.abs(x) - 0.13)); };
  const upper = memo3((x, y, z) => { let d = base(x, y, z) - 0.018; arms.forEach((a, i) => { if (bareR && i === 0) return; d = smin(d, capsule(x, y, z, a.sh, a.el, 0.082, 0.074), 0.05); const s = sl[i]; let q = smax(s.solid(x, y, z), s.cutPlane(x, y, z), 0.007); q = smax(q, -s.inner(x, y, z), 0.005); d = smin(d, q, 0.03); }); return d; });
  const lower = memo3((x, y, z) => { let d = ellipsoid(x, y - 0.075, z - 0.01, 0.33 + 0.05 * fat, 0.115, 0.25); for (const l of legs) d = smin(d, l.f(x, y, z), 0.045); return d; });
  const solid = (x, y, z) => smin(upper(x, y, z), lower(x, y, z), 0.028), K = new Folds(solid);
  arms.forEach((a, i) => { if (!(bareR && i === 0)) armFolds(K, a.sh, a.el, a.wr, a.s, { a: 1.1, r: 0.09, sleeve: a.wr[1] < 0.7, drop: 0.1 }); }); legs.forEach((l) => legFolds(K, l, J, 1.1));
  const px = (x, y, z) => [x + lx * lt(y), y, z + lz * lt(y)];
  if (bareR) for (const [o, amp] of [[0.03, 0.013], [0.07, 0.016], [0.115, 0.014], [0.165, 0.012]]) K.add([[0.14 - o * 0.1, 0.6 - o * 0.45, 0.07], [0.09 - o * 0.2, 0.49 - o, 0.13], [-0.03 - o * 0.2, 0.385 - o * 1.05, 0.15], [-0.15 - o * 0.15, 0.29 - o * 0.9, 0.12]].map((q) => px(...q)), { a: amp, w: 0.0155, side: 1, taper: [0.3, 0.4] });
  else for (const s of [1, -1]) [[0.052, 0.6, 0.26, 0.013], [0.078, 0.58, 0.22, 0.015], [0.103, 0.54, 0.27, 0.011]].forEach(([o, y0, y1, amp]) => K.add([0, 0.25, 0.5, 0.75, 1].map((t) => { const y = mix(y0, y1, t); return px((Math.max(EX(y), 0.02) * 0.8 + 0.018 + o + 0.007 * J()) * s, y, 0.13); }), { a: amp, w: 0.0135, side: s, taper: [0.5, 0.35] }));
  // 膝间袍面垂弧
  if (!hang) for (const [y, amp] of [[0.1, 0.015], [0.06, 0.013]]) K.add([[0.26, y + 0.03, 0.34], [0.05, y - 0.03, 0.4], [-0.2, y + 0.02, 0.36]], { a: amp, w: 0.015, side: -1, taper: [0.35, 0.35] });
  F.field((x, y, z) => {
    let d = upper(x, y, z); const op = opening(x, y, z), q = -op, D = K.at(x, y, z), near = 1 - ss(0.034, 0.048, q); d = smax(d - D * (1 - 0.95 * near), op, 0.007);
    if (q > -0.01 && q < 0.05 && (bareR || z > -0.06)) { d -= 0.0058 * ss(0, 0.006, q) * (1 - ss(0.032, 0.04, q)); d += 0.0026 * (gauss(q - 0.0085, 0.0022) + gauss(q - 0.028, 0.0022)); }
    if (A.style === 'cross' && z > 0.02 && y < 0.5) { const X = x - lx * lt(y), e = (X + 0.75 * (0.44 - y)) * 0.8; d -= 0.0058 * ss(-0.016, -0.011, e) * (1 - ss(0.013, 0.019, e)) * ss(0.2, 0.25, y) * ss(0.5, 0.44, y) + 0.004 * ss(-0.013, 0, e) * ss(0.2, 0.25, y) * ss(0.5, 0.42, y); }
    let l = lower(x, y, z) - D; // 衣摆垂过石沿：下缘裁出波纹边
    const a = Math.atan2(x, z), hy = -0.075 - 0.035 * Math.sin(a * 3 + idx) - 0.012 * Math.sin(a * 13 + 2 * Math.sin(a * 5)); l = smax(l, hy - y - (hang ? 0.2 * Math.exp(-(((x - (A.legs[0] === 'hang' ? -0.21 : 0.21)) / 0.12) ** 2)) * ss(0.2, 0.3, z) * 1.0 : 0), 0.008);
    return smin(d, l, 0.018) * 0.82;
  }, [0, 0.4, 0.06], 1.15, { mat: 'robe', k: 0.0015, mbias: 0.002 });
  // 衣摆：自盘腿前缘垂过石沿的波褶（竖膝、垂足一侧收回贴石）
  const side = (k) => (k === 'cross' ? [0.52, 0.485] : [0.41, 0.36]), sR = side(A.legs[0]), sL = side(A.legs[1]);
  F.field((x, y, z) => { const Z = z + 0.05, a = Math.atan2(x, Z), w0 = ss(-0.3, 0.3, a), ex = mix(sR[0], sL[0], w0), ez = mix(sR[1], sL[1], w0), r = Math.hypot(x, Z), sa = Math.sin(a) / ex, ca = Math.cos(a) / ez, Rb = 1 / Math.sqrt(sa * sa + ca * ca);
    const ph = a * 19 + 1.9 * Math.sin(a * 3.7 + idx) + 0.7 * Math.sin(a * 9 + 2 * idx), w = Math.asin(0.95 * Math.sin(ph)) / 1.253, t = ss(0.06, -0.15, y), R = Rb - 0.035 + 0.035 * t + 0.021 * t * w, hy = -0.12 - 0.045 * Math.sin(a * 2.5 + idx * 1.7) - 0.02 * Math.cos(a * 6 + idx) - 0.012 * w;
    return Math.max(smax(Math.abs(r - R + 0.004) - 0.013, y - 0.085, 0.03), hy - y, (Math.abs(a) - 2.0) * 0.25) * 0.6; }, [0, -0.02, 0.02], 0.62, { mat: 'robe', k: 0.045 });

  // ---------------- 手足 ----------------
  const HL = 0.225, hands = arms.map((a, i) => { if (bareR && i === 0) { F.cone(a.sh, a.el, 0.066 - 0.008 * bony, 0.047, { mat: 'skin', k: 0.04 }); F.ellipsoid(V.lerp(a.sh, a.el, 0.02), [0.074, 0.072, 0.072], { mat: 'skin', k: 0.04 }); F.cone(V.lerp(a.el, a.wr, 0.0), V.lerp(a.el, a.wr, 0.35), 0.046, 0.047, { mat: 'skin', k: 0.02 }); } F.cone(V.lerp(a.el, a.wr, 0.25), a.wr, 0.044, 0.031, { mat: 'skin', k: 0.012 }); const h = placeHand(F, { wrist: a.wr, dir: a.dir, back: a.back, pose: a.pose, L: HL, left: i === 1, k: 0.016, bony: Math.min(1, 0.25 + bony), slim: 1.02 - 0.1 * bony + 0.08 * fat }); boxes.push(h.box.map((v) => F.p(v))); return h; });
  legs.forEach((l, i) => { const s = i ? 1 : -1; if (l.kind === 'cross') return; const b = placeFoot(F, { ankle: V.add(l.ankle, [0, l.kind === 'up' ? 0.0 : -0.01, 0.02]), dir: [0.18 * s, l.kind === 'up' ? -0.05 : -0.08, 1], L: 0.275, left: i === 1, bony: 0.2 + 0.7 * bony }).box; boxes.push(b.map((v) => F.p(v))); F.cone(V.lerp(l.knee, l.ankle, 0.55), l.ankle, 0.046, 0.036, { mat: 'skin', k: 0.01 }); });
  // ---------------- 头 ----------------
  const HF = F.child([lx * 1.35 - A.head[2] * 0.12, 0.862 + 0.01 * fat, 0.035 + lz * 1.35 + 0.05 * A.head[0]], 0.29, [A.head[0], A.head[1], A.head[2]]), H = makeHead(character(A.face)); addHead(HF, H);
  if (['half', 'open', 'glare'].includes(A.face.eye)) meshes.push(...headEyes(HF, H, eyeball, { r: A.face.eye === 'glare' ? 0.1 : 0.092, iris: 0.52, pupil: 0.25, sink: A.face.eye === 'glare' ? -0.002 : 0.002, gaze: [0, A.face.eye === 'half' ? -0.3 : -0.08, 1] }));
  if (A.face.skull === 'bump') HF.ellipsoid([0, 0.6, -0.05], [0.16, 0.09, 0.17], { mat: 'skin', k: 0.12 });
  hair(HF, H, A, meshes, idx, C);
  props(A, F, hands, arms, meshes, boxes, S, idx);
  const hb = 0.29 * 0.78, hp = HF.p([0, 0.1, 0]), headBox = [V.sub(hp, [hb * 0.72, hb * 1.02, hb * 0.85]), V.add(hp, [hb * 0.72, hb * 1.0, hb * 0.85])];
  const bb = boxes.reduce((b, q) => [b[0].map((v, k) => Math.min(v, q[0][k])), b[1].map((v, k) => Math.max(v, q[1][k]))], [[-0.62, 0, -0.55], [0.62, 1.4, 0.6]]);
  return { S, meshes, height: 1.5, name: A.name, budget: 1.78e5, ao: { res: 130 }, parts: [
    { bmin: [bb[0][0] - 0.01, -0.004, bb[0][2] - 0.01], bmax: [bb[1][0] + 0.01, bb[1][1] + 0.01, bb[1][2] + 0.01], h: 0.0058, aoR: 0.012, cls: C, exclude: [headBox, ...boxes] }, { bmin: headBox[0], bmax: headBox[1], h: 0.0019, aoR: 0.012, cls: C, eps: 0.0012 }, ...boxes.map((b) => ({ bmin: b[0], bmax: b[1], h: 0.0025, aoR: 0.012, cls: C }))] };
}

function hair(F, H, A, meshes, idx, C) {
  const st = [], R = rng(idx + 3), z = (x, y) => H.surfZ(x, y), age = A.face.age;
  if (A.brows) { const L = A.brows > 1; for (const s of [1, -1]) for (let i = 0; i < (L ? 9 : 8); i++) { const t = i / 8, x = 0.06 + 0.23 * t, y = 0.095 + 0.045 * Math.sin(Math.PI * t * 0.8); if (L) { const o = (i - 4) * 0.012; st.push({ p: [[s * x, y, z(s * x, y) - 0.01], [s * (0.27 + 0.03 * t), y + 0.03 - 0.02 * i / 8, z(0.29, y) + 0.05], [s * (0.36 + o), -0.12, 0.33 + 0.01 * i], [s * (0.35 + o), -0.5, 0.34 + 0.012 * i], [s * (0.4 + o * 1.4 + 0.02 * Math.sin(i)), -1.02 - 0.05 * (i % 3), 0.4], [s * (0.37 + o * 1.8), -1.32 - 0.06 * (i % 4), 0.5]], r: 0.017 }); } else st.push({ p: [[s * x, y, z(s * x, y) - 0.008], [s * (x + 0.045), y + 0.016, z(s * (x + 0.045), y + 0.016) + 0.012], [s * (x + 0.085), y + 0.005 - 0.02 * t, z(s * Math.min(0.37, x + 0.085), y) + 0.02]], r: 0.0145 }); } }
  if (A.beard === 'full') { for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const y0 = -0.293 - i * 0.007, x0 = 0.016 + i * 0.016, L = 0.17; st.push({ p: [[s * x0, y0, z(x0, y0) - 0.004], [s * (x0 + L * 0.45), y0 - 0.02, z(x0 + L * 0.45, y0 - 0.02) + 0.01], [s * (x0 + L * 0.75), y0 - 0.1, z(x0 + L * 0.7, y0 - 0.1) + 0.016], [s * (x0 + L * 0.7), y0 - 0.2, z(0.16, -0.5) + 0.03]], r: 0.0155 }); } for (let r = 0; r < 3; r++) for (let i = 0; i < 11; i++) { const u = (i - 5) / 5, a = u * 1.3, x = 0.28 * Math.sin(a) * (1 - 0.13 * r), y = -0.43 - 0.1 * Math.cos(a) + 0.13 * Math.abs(u) ** 1.5 - r * 0.02, L = (0.34 - 0.14 * Math.abs(u)) * (0.85 + 0.35 * R()), zz = z(x, Math.max(-0.56, y)) - 0.02, w = 0.03 * Math.sin(i * 1.9 + r + idx); st.push({ p: [[x, y, zz], [x * 0.93 + w, y - L * 0.35, zz + 0.045 - 0.016 * r], [x * 0.75 - w, y - L * 0.7, zz + 0.04 - 0.014 * r], [x * 0.6 + w * 1.3, y - L, zz + 0.055 - 0.01 * r]], r: 0.025 }); } }
  else if (A.beard === 'goatee' || A.beard === 'short') { const n = A.beard === 'short' ? 11 : 7, w = A.beard === 'short' ? 0.17 : 0.07, L = A.beard === 'short' ? 0.13 : 0.18; for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) / ((n - 1) / 2), x = w * u, y = -0.44 - 0.03 * (1 - u * u) + (A.beard === 'short' ? 0.03 * Math.abs(u) : 0), zz = z(x, y); st.push({ p: [[x, y, zz - 0.008], [x * 1.05, y - L * 0.45, zz + 0.02], [x * 0.8 + 0.012 * Math.sin(i * 2), y - L * (1 - 0.3 * Math.abs(u)), zz + 0.02]], r: 0.0175 }); } }
  meshes.push(...locks(C, F, st, { tint: 0.2, seg: 6 }));
}
function props(A, F, h, arms, meshes, boxes, S, idx) {
  const add = (m) => meshes.push(...m.flat(3)), W = (v) => F.p(v), T = 'oldGold', f = (list) => list.map((m) => { const P = m.pos; for (let i = 0; i < P.length; i += 3) { P[i] += F.o[0]; P[i + 1] += F.o[1]; P[i + 2] += F.o[2]; } return m; });
  const [R, L] = h;
  switch (A.prop) {
    case 'staff': add(f(attr.staff(R.grip, V.norm([-0.06, 1, -0.03]), R.grip[1] + 0.27, 0.62))); break;
    case 'fan': add(f(attr.fan(R.grip, V.norm([-0.25, 0.95, 0.12]), [0.35, 0, 1]))); break;
    case 'bowlHigh': add(f(attr.bowl(V.add(R.at([0.02, -0.2, 0.62]), [0, 0.075, 0]), 0.088, [0, 1, 0]))); break;
    case 'pagoda': add(f(attr.pagoda(V.add(L.at([0, -0.1, 0.45]), [0, 0, 0]), 0.9))); break;
    case 'scroll': add(f(attr.scroll(V.add(L.at([0.02, -0.16, 0.5]), [0, 0.0, 0]), [0.1, 0.45, 0.9], 0.21, 0))); break;
    case 'beads': case 'beadsHand': { const q = A.prop === 'beads' ? L : R, a = q.at([0.0, -0.08, 0.55]), s = A.prop === 'beads' ? 1 : -1; add(f(beadString(T, [a, V.add(a, [0.05 * s, -0.05, 0.035]), V.add(a, [0.06 * s, -0.15, 0.04]), V.add(a, [0.0, -0.22, 0.05]), V.add(a, [-0.05 * s, -0.15, 0.05]), V.add(a, [-0.035 * s, -0.04, 0.03])], 0.0105, { tint: 0.75, seg: 10 }))); break; }
    case 'heart': { const t = 0.35, c = [0, 0.4, 0.105], M = F.child([0, 0.405, 0.108], 0.075, [-0.05, 0, 0]); // 心中有佛
      F.field((x, y, z) => { const r = Math.hypot(x, (y - 0.405) * 0.9); return (Math.hypot(r - 0.074, z - 0.128) - 0.0095 - 0.002 * Math.cos(Math.atan2(y - 0.405, x) * 16)) * 0.8; }, [0, 0.405, 0.12], 0.1, { mat: 'trim', k: 0.004 }); const q = makeHead({}); M.field((x, y, z) => q.face(x, y, z) * 0.86, [0, 0, 0], 0.78, { mat: 'trim', k: 0.01 }); M.ellipsoid([0, 0.2, -0.05], [0.43, 0.44, 0.44], { mat: 'trim', k: 0.02, clip: [[0, 0.28, 0], [0, -1, 0.1]] }); M.ellipsoid([0, 0.55, -0.08], [0.24, 0.2, 0.24], { mat: 'trim', k: 0.05 }); boxes.push([W([-0.09, 0.32, 0.06]), W([0.09, 0.5, 0.2])]); break; }
    case 'bag': F.field((x, y, z) => { const X = x - 0.42, Y = y - 0.13, Z = z + 0.08, a = Math.atan2(Z, X); return (smin(ellipsoid(X, Y, Z, 0.17, 0.2, 0.17), capsule(X, Y, Z, [0, 0.16, 0.02], [0.01, 0.26, 0.05], 0.06, 0.035), 0.08) - (0.004 + 0.01 * ss(0, 0.18, Y)) * (1 - Math.pow(Math.abs(Math.sin(a * 5 + 3 * Y)), 0.7))) * 0.75; }, [0.42, 0.16, -0.06], 0.32, { mat: 'robeIn', k: 0.01 }); break;
    case 'lion': companion(new Frame(S, W([-0.5, -0.3, 0.32]), 0.4, F.child([0, 0, 0], 1, [0, -0.35, 0]).R), 'lion'); boxes.push([[-0.72, 0, 0.05], [-0.28, 0.4, 0.62]]); break;
    case 'tiger': companion(new Frame(S, W([0.52, -0.3, 0.2]), 0.58, F.child([0, 0, 0], 1, [0, 0.3, 0]).R), 'tiger'); boxes.push([[0.3, 0, -0.25], [0.86, 0.58, 0.66]]); break;
    case 'dragon': { add(f(attr.pearl(V.add(R.at([0, -0.22, 0.48]), [0, 0.02, 0]), 0.042))); const d = attr.dragon(F, [[0.55, -0.28, -0.1], [0.5, -0.18, 0.2], [0.32, -0.05, 0.42], [0.42, 0.1, 0.25], [0.56, 0.16, 0.02], [0.5, 0.3, -0.12], [0.38, 0.46, -0.05], [0.42, 0.62, 0.08], [0.5, 0.72, 0.16]], 0.03, 0.085, [-0.6, 0.1, 0.6]); add(d.meshes); boxes.push(d.box); break; }
  }
}
