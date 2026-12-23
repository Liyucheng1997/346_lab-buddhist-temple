// 四大天王 / 韦驮：披甲武将立像，踏鬼卒或山岩。局部单位：基座底 y=0，冠顶约 y=2.8，面朝 +z，造像左侧为 +x。
import { Sculpt } from '../sdf.js';
import { Frame, V, lookRot, rng } from '../anatomy.js';
import { ss, mix, gauss, bell2, smin, smax, ellipsoid, capsule, memo3, table } from '../core/math.js';
import { Folds } from '../core/folds.js';
import { wrap, elbowIK } from '../core/robe.js';
import { placeHand } from '../core/hand.js';
import { makeHead, addHead, headEyes } from '../core/head.js';
import { character } from '../core/faces.js';
import { placeFoot, eyeball, locks, rock, beadString, jitter } from '../core/parts.js';
import { scales, mountain, plate, beastMask, scarf } from '../core/armor.js';
import { sphere, tube, lathe, curve, xf } from '../core/kit.js';
import { regalia } from '../core/regalia.js';
import { tones } from './palette.js';

const TONE = (young) => (young ? 'oldGold' : 'darkGold');
export const KINGS = {
  east: { name: '东方持国天王', flip: true, weapon: 'pipa', head: [0.04, -0.22, 0.05], crown: 'crown', beard: 2, face: { age: 0.25, fat: 0.55, eye: 'glare', brow: 0.012, tilt: 0.05, frown: 0.45, nose: 'broad', mouth: 'calm', jaw: 0.5, bone: 0.8 },
    R: { wr: [-0.3, 1.5, 0.36], pole: [-1, -0.5, -0.35], dir: [0.86, -0.1, 0.2], back: [-0.2, 0.25, 1], pose: { f: [[25, 40, 25, 6], [30, 46, 28, 1], [34, 50, 30, -3], [36, 50, 30, -7]], th: [[0.17, -0.03, 0.14], [0.25, -0.12, 0.28], [0.22, -0.19, 0.41], [0.15, -0.24, 0.5]] } }, L: { wr: [0.42, 1.8, 0.33], pole: [1, -0.8, -0.2], dir: [-0.25, 0.75, 0.35], back: [0.75, 0.1, -0.5], pose: 'hold' } },
  south: { name: '南方增长天王', weapon: 'sword', head: [0.06, 0.28, -0.05], crown: 'helmet', beard: 1, face: { age: 0.3, fat: 0.5, eye: 'glare', brow: 0.0, tilt: 0.075, frown: 0.9, nose: 'broad', mouth: 'roar', jaw: 0.7, bone: 1 },
    R: { wr: [-0.62, 1.98, 0.22], pole: [-0.6, -1, -0.1], dir: [0.2, 0.55, 0.8], back: [-0.9, 0.25, 0.1], pose: 'hold' }, L: { wr: [0.36, 1.62, 0.36], pole: [1, -0.5, -0.4], dir: [-0.5, 0.75, 0.35], back: [0.4, 0.05, 0.9], pose: 'two' } },
  west: { name: '西方广目天王', flip: true, weapon: 'dragon', head: [0.02, 0.32, 0.04], crown: 'crown', beard: 2, face: { age: 0.35, fat: 0.45, eye: 'glare', brow: 0.006, tilt: 0.06, frown: 0.7, nose: 'hook', mouth: 'grim', jaw: 0.6, bone: 1 },
    R: { wr: [-0.5, 1.56, 0.36], pole: [-1, -0.4, -0.3], dir: [0.15, 0.25, 0.95], back: [-0.95, 0.25, 0.1], pose: 'hold' }, L: { wr: [0.52, 1.86, 0.3], pole: [0.8, -1, -0.1], dir: [0.1, 0.75, 0.55], back: [0.25, 0.5, -0.8], pose: 'cup' } },
  north: { name: '北方多闻天王', weapon: 'umbrella', head: [0.05, -0.28, 0.0], crown: 'crown', beard: 1, face: { age: 0.2, fat: 0.85, eye: 'glare', brow: 0.012, tilt: 0.045, frown: 0.5, nose: 'bulb', mouth: 'calm', jaw: 0.6, bone: 0.7 },
    R: { wr: [-0.55, 1.62, 0.3], pole: [-1, -0.5, -0.3], dir: [0.25, 0.15, 0.95], back: [-0.95, 0.2, 0.2], pose: 'hold' }, L: { wr: [0.5, 1.88, 0.3], pole: [0.8, -1, -0.1], dir: [0.0, 0.35, 0.92], back: [0.1, -0.92, 0.32], pose: 'cup' } },
  weituo: { name: '韦驮菩萨', weapon: 'vajra', head: [0.1, 0, 0], crown: 'helmet', beard: 0, face: { age: 0, fat: 0.62, eye: 'down', brow: 0.024, tilt: 0.02, frown: 0, nose: 'soft', mouth: 'calm', jaw: 0.1, bone: 0.15, smile: 0.12 },
    R: { wr: [-0.036, 1.72, 0.34], pole: [-1, -0.5, -0.1], dir: [0.045, 0.95, 0.28], back: [-1, 0.1, 0], pose: 'press' }, L: { wr: [0.036, 1.72, 0.34], pole: [1, -0.5, -0.1], dir: [-0.045, 0.95, 0.28], back: [1, 0.1, 0], pose: 'press' } },
};

export function heavenlyKing(p = {}) {
  const K = KINGS[p.which || 'east'], young = p.which === 'weituo', J = jitter(11), S = new Sculpt(tones({ skin: 0.95, armor: 0.42, cloth: 0.38, trim: 0.9, leather: 0.3, rock: 0.05, demon: 0.35 })), F = new Frame(S), meshes = [], boxes = [], seedR = rng(K.name.length * 13 + K.weapon.length);
  // ---------------- 骨架：重心在右腿（-x），左足踏起 ----------------
  const by = 0.3, fl = K.flip ? -1 : 1, mir = (o) => (fl > 0 ? o : { R: [-o.L[0], o.L[1], o.L[2]], L: [-o.R[0], o.R[1], o.R[2]] });
  const foot = mir({ R: [-0.17, by + 0.085, 0.02], L: young ? [0.2, by + 0.085, 0.1] : [0.3, by + 0.27, 0.2] });
  const hip = mir({ R: [-0.14, 1.32, 0], L: [0.1, 1.3, 0.01] }), knee = mir({ R: [-0.175, 0.86, 0.07], L: young ? [0.18, 0.86, 0.13] : [0.285, 0.97, 0.26] });
  const shY = 1.985, sh = { R: [-0.3, shY + (young ? 0 : 0.015), -0.02], L: [0.3, shY, -0.02] }, headC = [0, 2.3, 0.045];
  const torso = memo3((x, y, z) => {
    const X = x + 0.03 * fl * ss(1.75, 1.36, y);
    let d = ellipsoid(X, y - 1.8, z + 0.005, 0.262, 0.24, 0.198); d = smin(d, ellipsoid(X, y - 1.53, z - 0.02, 0.225, 0.2, 0.198), 0.08); d = smin(d, ellipsoid(X, y - 1.36, z, 0.245, 0.16, 0.19), 0.08);
    return smin(d, capsule(Math.abs(x), y, z, [0.05, 2.03, -0.03], [0.262, 1.985, -0.03], 0.075, 0.1), 0.06);
  });
  // ---------------- 基座：山岩；鬼卒 ----------------
  const rk = rock({ top: by, rx: 0.62, rz: 0.5, seed: K.weapon.length + 1, rough: 0.055 }), rk2 = young ? null : rock({ top: 0.24, rx: 0.3, rz: 0.3, seed: 9, cx: 0.38 * fl, cz: 0.12, rough: 0.045 });
  F.field((x, y, z) => { let d = rk(x, y, z); if (rk2) d = smin(d, rk2(x, y, z), 0.05); return d * 0.8; }, [0, 0.12, 0], 0.85, { mat: 'rock', k: 0.02 });
  if (!young) demon(F.child([0.32 * fl, by - 0.1, 0.24], 1, [0, 0.35 * fl, 0]), meshes);
  // ---------------- 腿、靴 ----------------
  for (const s of ['R', 'L']) {
    { const h0 = hip[s], k0 = knee[s], u = V.sub(k0, h0), l2 = V.dot(u, u); F.field((x, y, z) => { const t = Math.max(0, Math.min(1, ((x - h0[0]) * u[0] + (y - h0[1]) * u[1] + (z - h0[2]) * u[2]) / l2)), a = Math.atan2(x - h0[0] - u[0] * t, z - h0[2] - u[2] * t), q = Math.sin(a * 5 + 5 * t + 1.4 * Math.sin(a * 2 + 7 * t)); return (capsule(x, y, z, h0, k0, 0.14, 0.112) - 0.0085 * (1 - Math.pow(0.5 - 0.5 * q, 2) * 1.6) * ss(0.15, 0.5, t)) * 0.8; }, V.lerp(h0, k0, 0.5), 0.4, { mat: 'cloth', k: 0.03 }); } const sd = s === 'R' ? -1 : 1, A = foot[s], Kn = knee[s], up = V.norm(V.sub(Kn, A));
    F.cone(V.add(A, V.mul(up, 0.0)), V.lerp(A, Kn, 0.72), 0.078, 0.112, { mat: 'armor', k: 0.02 });
    // 裤脚束于靴口上方，鼓起一圈
    F.field((x, y, z) => { const q = V.sub([x, y, z], V.lerp(A, Kn, 0.86)), h = V.dot(q, up), v = V.sub(q, V.mul(up, h)), r = V.len(v), a = Math.atan2(v[0], v[2]); return (ellipsoid(r - 0.066, h, 0, 0.08, 0.085, 1) - 0.007 * Math.sin(a * 9 + 14 * h) * gauss(h, 0.06)) * 0.7; }, V.lerp(A, Kn, 0.86), 0.19, { mat: 'cloth', k: 0.012 });
    // 胫甲
    const shin = (x, y, z) => capsule(x, y, z, A, V.lerp(A, Kn, 0.72), 0.078, 0.112), Lg = V.len(V.sub(Kn, A));
    F.field(plate(shin, 0.012, (x, y, z) => { const q = V.sub([x, y, z], A), h = V.dot(q, up) / Lg, v = V.sub(q, V.mul(up, h * Lg)), a = Math.abs(Math.atan2(v[0], v[2])); return Math.max((0.24 - h) * Lg, (h - 0.72 + 0.1 * a * a) * Lg, (a - 1.15) * 0.08); }, { rim: 0.013, rimH: 0.006, pattern: (x, y, z) => 0.9 * gauss(x - mix(A[0], Kn[0], (y - A[1]) / (Kn[1] - A[1])), 0.012) }), V.lerp(A, Kn, 0.5), 0.33, { mat: 'trim', k: 0.001 });
    F.sphere(V.add(V.lerp(A, Kn, 0.74), [0, 0, 0.118]), 0.034, { mat: 'trim', k: 0.012 });
    boxes.push(placeFoot(F, { ankle: A, dir: [0.3 * sd, (s === 'L') === (fl > 0) && !young ? -0.1 : 0, 1], L: 0.36, left: s === 'L', mat: 'leather', shoe: true, k: 0.02 }).box);
  }
  // ---------------- 战裙：外张的袍摆，前中开衩 ----------------
  const hemY = (a) => 0.69 + 0.07 * Math.cos(a) + 0.03 * Math.sin(a * 3 + 1) - 0.1 * ss(1.6, 3, Math.abs(a)), cx = (y) => fl * mix(-0.02, 0.05, ss(1.3, 0.7, y));
  const skirt = memo3((x, y, z) => {
    const X = x - cx(y), Z = z - 0.02, a = Math.atan2(X, Z), r = Math.hypot(X * 0.86, Z), t = ss(1.42, 0.72, y), ph = a * 9 + 1.3 * Math.sin(a * 2.3 + 1) + 0.5 * Math.sin(y * 7 + a), w = Math.asin(0.95 * Math.sin(ph)) / 1.253;
    const R = mix(0.19, 0.375, t ** 0.85) + 0.04 * t * Math.cos(a * 2 - 0.6 * fl) + 0.03 * t * w; let d = r - R; const hol = smax(r - R + 0.018, y - (hemY(a) + 0.2), 0.03); d = smax(d, -hol, 0.006); return smax(smax(d, y - 1.44, 0.02), hemY(a) + 0.018 * t * w - y, 0.007) * 0.62;
  });
  F.field(skirt, [0, 1.05, 0.02], 0.56, { mat: 'cloth', k: 0.004 });
  // ---------------- 躯干衬袍与甲 ----------------
  F.field((x, y, z) => smax(torso(x, y, z), 1.3 - y, 0.01), [0, 1.7, 0], 0.5, { mat: 'cloth', k: 0.01 });
  const cur = plate(torso, 0.016, (x, y, z) => { const ax = Math.abs(x); return Math.max(1.47 - y, y - (2.02 - 0.5 * Math.max(0, z) - 0.55 * Math.max(0, 0.16 - ax) * (z > 0 ? 1 : 0.3)), ax - mix(0.245, 0.19, ss(1.8, 1.98, y))); }, { rim: 0.02, rimH: 0.007, patH: 0.006, pattern: (x, y, z) => mountain(Math.atan2(x, z) * 0.2, y, 0.052) });
  F.field(cur, [0, 1.75, 0], 0.42, { mat: 'armor', k: 0.0015 });
  // 护心圆镜 ×2：重圈 + 莲瓣
  for (const s of [1, -1]) {
    const c = [0.108 * s, 1.835], zc = (() => { let z = 0.5; for (let i = 0; i < 60; i++) { const d = torso(c[0], c[1], z) - 0.02; if (d < 2e-4) break; z -= d; } return z; })(); const M = F.child([c[0], c[1], zc - 0.006], 1, [-0.12, 0.36 * s, 0]);
    M.field((x, y, z) => { const r = Math.hypot(x, y), a = Math.atan2(y, x); const h = 0.02 + 0.012 * gauss(r - 0.082, 0.007) + 0.008 * gauss(r - 0.055, 0.005) + 0.02 * Math.max(0, 1 - (r / 0.03) ** 2) + 0.007 * Math.abs(Math.cos(a * 4)) * ss(0.026, 0.034, r) * ss(0.056, 0.046, r); return smax(Math.abs(z) - h, r - 0.091, 0.008) * 0.75; }, [0, 0, 0], 0.11, { mat: 'trim', k: 0.003 });
  }
  // 胸前绊甲绦
  F.field((x, y, z) => { const b = torso(x, y, z) - 0.022, r = Math.max(Math.min(Math.abs(Math.abs(x) - 0.02 - 0.28 * Math.max(0, y - 1.88)), Math.abs(y - 1.722) + Math.max(0, Math.abs(x) - 0.2)) - 0.0125, 1.5 - y, y - 1.98); return smax(b - 0.005, r, 0.006) * 0.85; }, [0, 1.74, 0.08], 0.33, { mat: 'trim', k: 0.002 });
  // 腹甲兽面 + 革带 + 帛束
  beastMask(F.child([-0.02, 1.545, 0.205], 0.105, [0.06, 0, 0]), { mat: 'trim' });
  const waist = (x, y, z) => ellipsoid(x + 0.025, 0, z - 0.004, 0.226, 1, 0.19);
  F.field((x, y, z) => { const a = Math.atan2(x + 0.02, z), b = ellipsoid(x + 0.025, (y - 1.42) * 0.9, z, 0.262, 0.3, 0.225), v = y - 1.43 - 0.012 * Math.cos(a * 2); return smax(b - 0.007 * Math.abs(Math.sin(v * 95 + 0.9 * Math.sin(a * 3))), Math.abs(v) - 0.048, 0.02) * 0.75; }, [-0.02, 1.43, 0], 0.3, { mat: 'cloth', k: 0.008 });
  const beltPts = Array.from({ length: 72 }, (_, i) => { const a = i / 72 * Math.PI * 2; return [-0.025 + 0.28 * Math.sin(a), 1.452 + 0.012 * Math.cos(a * 2), 0.002 + 0.214 * Math.cos(a)]; });
  F.field((x, y, z) => { const a = Math.atan2(x + 0.025, z - 0.002), r = Math.hypot((x + 0.025) / 0.277, (z - 0.002) / 0.238) - 1, v = y - 1.452 - 0.012 * Math.cos(a * 2), n = 14, u = ((a / (Math.PI * 2) * n) % 1 + 1) % 1 - 0.5, tile = Math.max(Math.abs(u) - 0.33, Math.abs(v) / 0.06 - 0.27); return smax(Math.abs(r * 0.25) - 0.011 - 0.007 * ss(0.02, -0.05, tile), Math.abs(v) - 0.026, 0.007) * 0.8; }, [-0.02, 1.45, 0], 0.29, { mat: 'trim', k: 0.002 });
  // ---------------- 腿裙（鳞甲，左右两片）+ 中央蔽膝 ----------------
  for (const s of [1, -1]) {
    const reg = (x, y, z) => { const X = x - cx(y), a = Math.atan2(X, z - 0.02) * s, u = (a - 0.86) * mix(0.2, 0.3, ss(1.4, 0.9, y)), w = mix(0.13, 0.2, ss(1.42, 1.05, y)), e = 0.88 + 1.4 * u * u; return Math.max(smax(Math.abs(u) - w, e - y, 0.05), y - 1.43); };
    F.field(plate(skirt, 0.016, reg, { rim: 0.024, rimH: 0.008, patH: 0.009, pattern: (x, y, z) => scales((Math.atan2(x - cx(y), z - 0.02) * s - 0.86) * 0.27, y, 0.05) }), [0.26 * s, 1.14, 0.12], 0.44, { mat: 'armor', k: 0.0015 });
  }
  F.field(plate(skirt, 0.026, (x, y, z) => { const u = x - cx(y) + 0.005; return Math.max(smax(Math.abs(u) - mix(0.075, 0.095, ss(1.4, 0.9, y)), 0.8 + 3.2 * u * u - y, 0.04), y - 1.42, -z + 0.05); }, { rim: 0.017, rimH: 0.007, patH: 0.008, pattern: (x, y, z) => { const u = x - cx(y), v = (y - 0.86) / 0.075, w = v - Math.floor(v) - 0.5, r = Math.hypot(u / 0.036, w * 2.1), a = Math.atan2(w * 2.1, Math.abs(u) / 0.036); return ss(-0.3, 0.6, Math.cos(a * 2 + r * 4.2)) * ss(1.5, 1.1, r); } }), [0.02, 1.1, 0.2], 0.4, { mat: 'trim', k: 0.0015 });

  // ---------------- 臂：披膊兽吞、袍袖、臂鞲 ----------------
  const Lu = 0.36, Lf = 0.32, hands = {};
  for (const s of ['R', 'L']) {
    const sd = s === 'R' ? -1 : 1, H = K[s], W = H.wr, E = elbowIK(sh[s], W, Lu, Lf, H.pole), n = V.norm(V.sub(E, sh[s])), nf = V.norm(V.sub(W, E));
    F.cone(sh[s], E, 0.098, 0.075, { mat: 'cloth', k: 0.03 });
    // 袍袖在肘上翻卷成喇叭口（飞起的袖角）
    const flare = V.lerp(sh[s], E, 0.86); F.field((x, y, z) => { const q = V.sub([x, y, z], flare), h = V.dot(q, n), v = V.sub(q, V.mul(n, h)), r = V.len(v), a = Math.atan2(V.dot(v, V.cross(n, [0, 0, 1])), v[2]), t = ss(-0.2, 0.07, h), R = 0.07 + 0.085 * t * t + 0.013 * t * Math.sin(a * 7 + sd); return smax(Math.abs(r - R) - 0.007, Math.abs(h + 0.055) - 0.115 - 0.012 * Math.sin(a * 7 + 1), 0.006) * 0.62; }, flare, 0.26, { mat: 'cloth', k: 0.012 });
    F.cone(E, W, 0.07, 0.046, { mat: 'cloth', k: 0.02 });
    const Lw = V.len(V.sub(W, E)); F.field(plate((x, y, z) => capsule(x, y, z, E, W, 0.07, 0.046), 0.011, (x, y, z) => { const h = V.dot(V.sub([x, y, z], E), nf) / Lw; return Math.max(0.22 - h, h - 0.93) * Lw; }, { rim: 0.014, rimH: 0.007, patH: 0.005, pattern: (x, y, z) => { const h = V.dot(V.sub([x, y, z], E), nf); return Math.pow(0.5 + 0.5 * Math.cos(h * 150), 2); } }), V.lerp(E, W, 0.55), 0.24, { mat: 'trim', k: 0.0015 });
    // 披膊：三重鳞片 + 兽面
    const cap = (x, y, z) => capsule(x, y, z, V.add(sh[s], V.mul(n, -0.03)), V.lerp(sh[s], E, 0.62), 0.115, 0.108);
    F.field(plate(cap, 0.012, (x, y, z) => { const h = V.dot(V.sub([x, y, z], sh[s]), n); return Math.max(h - 0.6 * Lu, (sd * x < 0.1 ? 0.12 - sd * x : -1) * 0.8); }, { rim: 0.018, rimH: 0.008, patH: 0.008, pattern: (x, y, z) => { const q = V.sub([x, y, z], sh[s]), h = V.dot(q, n), v = V.sub(q, V.mul(n, h)); return scales(Math.atan2(v[2], v[0] * sd) * 0.12, -h, 0.042); } }), V.lerp(sh[s], E, 0.3), 0.3, { mat: 'armor', k: 0.0015 });
    const out = V.norm(V.add([sd * 0.85, 0.25, 0.55], V.mul(n, -0.2))), mR = lookRot(out, V.mul(n, -1)); beastMask(new Frame(S, V.add(V.lerp(sh[s], E, 0.16), V.mul(out, 0.1)), 0.112, mR, 1), { mat: 'trim', jaw: false });
    const h = placeHand(F, { wrist: W, dir: H.dir, back: H.back, pose: H.pose, L: 0.27, left: s === 'L', mat: 'skin', k: 0.012, slim: 1.08, bony: young ? 0 : 0.35 }); hands[s] = h; boxes.push(h.box);
  }
  // ---------------- 颈、领巾 ----------------
  F.cone([0, 2.0, -0.02], [0, 2.2, 0.03], 0.092, 0.085, { mat: 'skin', k: 0.02 });
  F.field((x, y, z) => { const a = Math.atan2(x, z), r = Math.hypot(x, z + 0.01), v = y - 2.062 + 0.05 * Math.cos(a), w = r - 0.118; return (Math.hypot(w, v * 0.72) - 0.036 - 0.0045 * Math.sin(v * 170 + 3 * Math.sin(a * 2 + 1)) - 0.003 * Math.sin(a * 5)) * 0.7; }, [0, 2.05, 0], 0.23, { mat: 'cloth', k: 0.01 });
  F.ellipsoid([0, 1.985, 0.135], [0.038, 0.03, 0.03], { mat: 'cloth', k: 0.01 });
  // ---------------- 头 ----------------
  const HF = F.child(headC, 0.3, K.head), H = makeHead(character({ ...K.face, lobe: 0.75 })); addHead(HF, H); if (!young) meshes.push(...headEyes(HF, H, eyeball, { r: 0.1, iris: 0.5, pupil: 0.24, sink: -0.002, gaze: [0, -0.1, 1] }));
  hairAndBeard(HF, H, K, meshes, young);
  regalia(HF, H, K.crown, S, meshes, { young });
  // ---------------- 飘带：自脑后成环，绕双臂，垂落翻卷 ----------------
  const eR = V.lerp(sh.R, K.R.wr, 0.55), eL = V.lerp(sh.L, K.L.wr, 0.55);
  const sc = (s, e) => [[0.0, 2.72, -0.3, [0, 0.25, 1]], [0.3 * s, 2.62, -0.3, [0.2 * s, 0.2, 1]], [0.52 * s, 2.32, -0.26, [0.5 * s, 0, 1]], [0.5 * s, 2.0, -0.2, [0.7 * s, 0, 0.8]], [0.47 * s, 1.72, -0.1, [0.9 * s, 0.1, 0.4]], [0.5 * s, 1.5, 0.08, [0.8 * s, -0.2, 0.6]], [0.6 * s, 1.28, 0.04, [0.5 * s, 0, 0.9]], [0.52 * s, 0.98, 0.06, [0.6 * s, 0, 0.8]], [0.66 * s, 0.7, 0.1, [0.4 * s, 0.1, 0.9]], [0.58 * s, 0.47, 0.15, [0.3 * s, 0.2, 0.9]], [0.64 * s, 0.28, 0.2, [0.1 * s, 0.5, 0.85]], [0.8 * s, 0.16, 0.24, [-0.1 * s, 0.8, 0.6]]];
  for (const [pts, q] of [[[...sc(-1).slice(1).reverse(), ...sc(1)], 2]]) meshes.push(scarf('oldGold', pts, { w: 0.2, fold: 0.026, turns: 3.2, seed: q, n: 230, tint: 0.55, across: 18 }));
  weapon(K.weapon, F, hands, meshes, boxes, S);
  const G = TONE(young), hw = K.crown === 'helmet' ? 0.25 : 0.17, headBox = [[-hw, 2.06, K.crown === 'helmet' ? -0.27 : -0.16], [hw, 2.56, 0.24]], faceBox = [[-0.145, 2.085, 0.02], [0.145, 2.42, 0.235]];
  const body = [[-0.5, 1.4, -0.26], [0.5, 2.12, 0.34]];
  return { S, meshes, height: 2.86, name: K.name, budget: 4.9e5, parts: [
    { bmin: [-0.78, -0.004, -0.62], bmax: [0.8, 1.4 + 0.02, 0.76], h: 0.0052, cls: G, exclude: boxes }, { bmin: [-0.75, 1.4, -0.4], bmax: [0.75, 2.2, 0.5], h: 0.0036, cls: G, exclude: [headBox, ...boxes] },
    { bmin: headBox[0], bmax: [headBox[1][0], 2.75, headBox[1][2]], h: 0.0026, cls: G, exclude: [faceBox] }, { bmin: faceBox[0], bmax: faceBox[1], h: 0.0012, cls: G, eps: 0.0009 }, ...boxes.map((b) => ({ bmin: b[0], bmax: b[1], h: 0.0024, cls: G }))] };
}

// 鬼卒：伏地承足，筋肉虬结，回首上望
function demon(F, meshes) {
  const m = 'demon', o = { mat: m, k: 0.04 };
  F.ellipsoid([0, 0.12, -0.06], [0.17, 0.12, 0.2], o); F.ellipsoid([0, 0.17, 0.06], [0.16, 0.11, 0.12], o); F.mirror((q) => { q.cone([0.13, 0.17, 0.08], [0.25, 0.05, 0.16], 0.062, 0.05, { mat: m, k: 0.03 }); q.cone([0.25, 0.05, 0.16], [0.16, 0.03, 0.32], 0.05, 0.036, { mat: m, k: 0.02 }); q.ellipsoid([0.15, 0.025, 0.36], [0.05, 0.026, 0.055], { mat: m, k: 0.02 }); q.cone([0.12, 0.08, -0.16], [0.26, 0.06, -0.02], 0.075, 0.055, { mat: m, k: 0.03 }); });
  const H = F.child([0.015, 0.2, 0.25], 0.19, [-0.35, 0.25, 0.1]), h = makeHead(character({ age: 0.6, fat: 0.5, eye: 'glare', frown: 1, tilt: 0.08, nose: 'broad', mouth: 'grim', jaw: 0.9, bone: 1.2, skull: 'flat', lobe: 0.2 })); H.field((x, y, z) => h.face(x, y, z) * 0.86, [0, 0, 0], 0.78, { mat: m, k: 0.03 }); meshes.push(...headEyes(H, h, eyeball, { r: 0.105, iris: 0.4, pupil: 0.18, sink: -0.01, gaze: [0, 0.2, 1] }));
  H.mirror((q) => { q.cone([0.2, 0.42, 0.12], [0.34, 0.72, 0.1], 0.09, 0.02, { mat: 'trim', k: 0.04 }); q.cone([0.39, 0.0, -0.03], [0.56, 0.17, -0.1], 0.08, 0.02, { mat: m, k: 0.05 }); q.cone([0.085, -0.35, 0.4], [0.1, -0.24, 0.45], 0.024, 0.006, { mat: 'trim', k: 0.004 }); });
}

// 鬓发、髭须、长髯：逐绺扫掠
function hairAndBeard(F, H, K, meshes, young) {
  const st = [], R = rng(K.name.length + 5), z = (x, y) => H.surfZ(x, y), my = -0.33;
  if (!young) for (const s of [1, -1]) { // 浓眉
    for (let i = 0; i < 9; i++) { const t = i / 8, x = 0.055 + 0.24 * t, y = 0.092 + 0.05 * Math.sin(Math.PI * t * 0.8) + 0.05 * t, dx = 0.085, dy = 0.028 + 0.035 * t; st.push({ p: [[s * x, y, z(s * x, y) - 0.01], [s * (x + dx * 0.5), y + dy, z(s * (x + dx * 0.5), y + dy) + 0.012], [s * (x + dx), y + dy * 1.1 + 0.01, z(s * Math.min(0.37, x + dx), y + dy) + 0.012]], r: 0.02 }); } }
  if (K.beard) {
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const y0 = -0.292 - i * 0.006, x0 = 0.018 + i * 0.014, L = 0.2 - i * 0.012; st.push({ p: [[s * x0, y0, z(s * x0, y0) - 0.004], [s * (x0 + L * 0.42), y0 - 0.012 - i * 0.006, z(s * (x0 + L * 0.42), y0 - 0.012) + 0.012], [s * (x0 + L * 0.8), y0 - 0.075 - i * 0.012, z(s * Math.min(0.3, x0 + L * 0.8), y0 - 0.07) + 0.022], [s * (x0 + L * 1.05), y0 - 0.06 + 0.02 * i, z(s * Math.min(0.32, x0 + L), y0 - 0.06) + 0.04]], r: 0.0165 }); }
    if (K.beard > 1) for (let r = 0; r < 3; r++) for (let i = 0; i < 13; i++) { const u = (i - 6) / 6 + (R() - 0.5) * 0.08, a = u * 1.35, x = 0.3 * Math.sin(a) * (1 - 0.12 * r), y = -0.43 - 0.1 * Math.cos(a) + 0.14 * Math.abs(u) ** 1.5 - r * 0.02, L = (0.42 - 0.17 * Math.abs(u)) * (0.9 + 0.25 * R()) - 0.05 * r, zz = z(x, Math.max(-0.56, y)) - 0.02, w = 0.03 * Math.sin(i * 1.7 + r); st.push({ p: [[x, y, zz], [x * 0.92 + w, y - L * 0.35, zz + 0.05 - 0.018 * r], [x * 0.72 - w, y - L * 0.7, zz + 0.04 - 0.015 * r], [x * 0.55 + w * 1.4, y - L, zz + 0.07 - 0.01 * r]], r: 0.026 }); }
    else for (let i = 0; i < 7; i++) { const u = (i - 3) / 3, x = 0.07 * u, y = -0.425 - 0.02 * (1 - u * u), zz = z(x, y); st.push({ p: [[x, y, zz - 0.005], [x * 1.1, y - 0.07, zz + 0.025], [x * 0.7 + 0.012 * Math.sin(i * 2), y - 0.16 + 0.03 * Math.abs(u), zz + 0.02]], r: 0.018 }); }
  }
  meshes.push(...locks('darkGold', F, st, { tint: 0.12, seg: 7 }));
}

// ---------------- 持物 ----------------
function weapon(kind, F, h, meshes, boxes, S) {
  const T = 'oldGold', at = (o, d, up) => { const y = V.norm(d); let x = V.norm(V.cross(y, up || [0, 0, 1])); const z = V.cross(x, y); return { t: o, R: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]] }; }; const put = (list, X) => meshes.push(...list.flat(3).map((m) => xf(m, X)));
  const gripAxis = (q) => V.norm(q.axis);
  if (kind === 'sword') {
    const g = h.R.grip, d = V.norm([-0.12, 0.95, -0.12]), L = 1.02, sec = [[0.034, 0], [0.012, 0.0065], [0, 0.0085], [-0.012, 0.0065], [-0.034, 0], [-0.012, -0.0065], [0, -0.0085], [0.012, -0.0065]], pos = [], idx = [], n = 16;
    for (let i = 0; i <= n; i++) { const t = i / n, w = t > 0.86 ? Math.pow(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 1.5), 1) : 1; for (const [a, b] of sec) pos.push([a * (1 - 0.18 * t) * w, 0.1 + t * (L - 0.15), b * (0.3 + 0.7 * w)]); } for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) { const a = i * 8 + j, b = i * 8 + (j + 1) % 8; idx.push([a, a + 8, b, b, a + 8, b + 8]); }
    put([facet('buddhaGold', pos, idx, 0.95), lathe(T, [[0.0, -0.17], [0.018, -0.165], [0.03, -0.145], [0.022, -0.12], [0.016, -0.11], [0.018, 0.04], [0.026, 0.05], [0.026, 0.06], [0.0, 0.062]], { seg: 20, tint: 0.6 }), sphere(T, [0, 0.08, 0], [0.095, 0.024, 0.026], { seg: 24, tint: 0.85 }), ...[1, -1].map((s) => tube(T, curve([[0.05 * s, 0.08, 0], [0.1 * s, 0.085, 0], [0.125 * s, 0.115, 0], [0.105 * s, 0.135, 0], [0.09 * s, 0.118, 0]], 20), (t) => 0.014 * (1 - 0.4 * t), { seg: 8, tint: 0.85 })), sphere('jewel', [0, 0.08, 0.02], [0.018, 0.018, 0.014], { seg: 14, tint: 0 })], at(g, d, [0.3, 0, 1]));
    const pm = V.add(g, V.mul(d, -0.17)); for (let i = 0; i < 7; i++) meshes.push(...locks(T, F, [{ p: [pm, V.add(pm, [0.012 * Math.cos(i), -0.06, 0.012 * Math.sin(i)]), V.add(pm, [0.03 * Math.cos(i), -0.2, 0.03 * Math.sin(i)])], r: 0.011 }], { tint: 0.3 }));
  } else if (kind === 'pipa') {
    const c = [-0.12, 1.54, 0.37], tip = V.add(h.L.grip, [0, 0, 0]), d = V.norm(V.sub(tip, c)), len = V.len(V.sub(tip, c)), prof = table([[-0.23, 0.0], [-0.215, 0.09], [-0.15, 0.158], [-0.05, 0.17], [0.07, 0.13], [0.2, 0.07], [0.3, 0.036], [0.36, 0.03]]), X = at(c, d, [-0.05, 0.12, 1]), nv = 40, nu = 22, pos = [], idx = [];
    for (let j = 0; j <= nv; j++) { const v = -0.23 + 0.59 * j / nv, w = prof(v); for (let i = 0; i < nu; i++) { const a = i / nu * Math.PI * 2, s = Math.sin(a), q = Math.cos(a); pos.push([q * w, v, s > 0 ? 0.022 * Math.min(1, s * 4) : 0.022 + s * (0.03 + w * 0.34)]); } } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * nu + i, b = j * nu + (i + 1) % nu; idx.push([a, a + nu, b, b, a + nu, b + nu]); }
    const top = len + 0.12, neck = [[-0.026, 0.34], [0.026, 0.34], [0.022, top], [-0.022, top]]; const list = [facet(T, pos, idx, 0.5, true), tube(T, [[0, 0.3, 0.004], [0, top, 0.004]], 0.027, { seg: 14, tint: 0.35 }), tube(T, curve([[0, top, 0.004], [0, top + 0.07, -0.02], [0, top + 0.1, -0.08], [0, top + 0.06, -0.12]], 20), (t) => 0.03 * (1 - 0.35 * t), { seg: 12, tint: 0.8 })];
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.0125; list.push(tube('buddhaGold', [[x * 1.8, -0.1, 0.034], [x, top - 0.02, 0.036]], 0.0016, { seg: 5, tint: 0.95 }), tube(T, [[(i % 2 ? 1 : -1) * 0.02, top + 0.0 + (i >> 1) * 0.04, -0.005], [(i % 2 ? 1 : -1) * 0.085, top + 0.005 + (i >> 1) * 0.04, -0.005]], (t) => 0.007 + 0.006 * t, { seg: 10, tint: 0.7 })); }
    for (let i = 0; i < 9; i++) list.push(sphere(T, [0, 0.12 + i * 0.03, 0.026], [0.04 - i * 0.0015, 0.0045, 0.009], { seg: 10, tint: 0.9 })); list.push(sphere(T, [0, -0.105, 0.028], [0.06, 0.011, 0.012], { seg: 16, tint: 0.85 })); for (const s of [1, -1]) list.push(tube(T, curve([[0.05 * s, 0.03, 0.023], [0.075 * s, 0.05, 0.023], [0.085 * s, 0.02, 0.023], [0.07 * s, 0.005, 0.023]], 18), 0.005, { seg: 6, tint: 0.9 })); put(list, X);
  } else if (kind === 'umbrella') {
    const g = h.R.grip, d = V.norm([-0.05, 1, -0.02]), r = (a, y) => 1 + 0.12 * Math.pow(Math.abs(Math.cos(a * 6)), 1.5), list = [tube(T, [[0, -0.75, 0], [0, 0.3, 0]], 0.0165, { seg: 12, tint: 0.4 }), lathe(T, [[0.0, -0.8], [0.022, -0.78], [0.026, -0.75], [0.0165, -0.72]], { seg: 16, tint: 0.85 })];
    // 收拢的宝幢：三层垂幔 + 珠网 + 宝珠顶
    [[0.24, 0.1, 0.16], [0.42, 0.088, 0.14], [0.58, 0.074, 0.12]].forEach(([y, R, H]) => { list.push(lathe(T, [[R * 1.12, y], [R * 1.02, y + 0.02], [R * 0.95, y + H * 0.6], [R * 0.8, y + H]], { seg: 72, mod: r, tint: 0.55 }), lathe(T, [[R * 0.78, y + H - 0.012], [R * 1.18, y + H - 0.006], [R * 1.22, y + H + 0.008], [R * 1.12, y + H + 0.02], [R * 0.6, y + H + 0.03]], { seg: 48, tint: 0.85 })); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; list.push(sphere('buddhaGold', [Math.sin(a) * R * 1.2, y - 0.012, Math.cos(a) * R * 1.2], [0.0095, 0.015, 0.0095], { seg: 10, tint: 0.9 }), tube(T, [[Math.sin(a) * R * 1.19, y + H, Math.cos(a) * R * 1.19], [Math.sin(a) * R * 1.21, y, Math.cos(a) * R * 1.21]], 0.0032, { seg: 5, tint: 0.8 })); } });
    list.push(lathe(T, [[0.055, 0.72], [0.03, 0.745], [0.022, 0.77], [0.04, 0.785], [0.022, 0.8], [0.03, 0.83], [0.034, 0.855], [0.02, 0.885], [0.0, 0.91]], { seg: 28, tint: 0.9 })); put(list, at(g, d));
    // 左手托宝塔
    const pg = V.add(h.L.at([0, -0.12, 0.42]), [0, 0.0, 0]), tw = [lathe(T, [[0, 0], [0.085, 0], [0.088, 0.018], [0.07, 0.03], [0.062, 0.05], [0, 0.05]], { seg: 6, tint: 0.7 })]; for (let i = 0; i < 5; i++) { const s = 1 - 0.13 * i, y = 0.05 + i * 0.062; tw.push(lathe(T, [[0.044 * s, y], [0.044 * s, y + 0.036], [0.078 * s, y + 0.036], [0.082 * s, y + 0.043], [0.05 * s, y + 0.062]], { seg: 6, tint: 0.7 })); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; tw.push(sphere(T, [Math.sin(a) * 0.084 * s, y + 0.032, Math.cos(a) * 0.084 * s], 0.0055, { seg: 7, tint: 0.95 })); } } tw.push(lathe(T, [[0.022, 0.36], [0.028, 0.375], [0.012, 0.385], [0.02, 0.4], [0.01, 0.41], [0.015, 0.425], [0.006, 0.435], [0.009, 0.455], [0, 0.48]], { seg: 14, tint: 0.95 })); put(tw, { t: pg });
  } else if (kind === 'dragon') {
    // 赤龙：绕右臂而上，昂首；左手托火焰宝珠
    const g = h.R.grip, P = curve([V.add(g, [-0.2, -0.62, 0.0]), V.add(g, [-0.02, -0.52, 0.14]), V.add(g, [0.1, -0.36, 0.04]), V.add(g, [-0.03, -0.25, -0.1]), V.add(g, [-0.13, -0.14, 0.02]), g, V.add(g, [0.13, 0.14, 0.03]), V.add(g, [0.02, 0.26, -0.03]), V.add(g, [-0.13, 0.33, 0.06]), V.add(g, [-0.05, 0.47, 0.13]), V.add(g, [0.06, 0.5, 0.2])], 260), n = P.length;
    const rad = (t) => 0.034 * Math.min(1, 0.12 + t * 2.6) * (1 - 0.22 * ss(0.86, 0.97, t)); let it = 0; const N = 18, fr = P.map((_, i) => i); meshes.push(tube(T, P, (t, a) => { const u = ((a / (Math.PI * 2) * 9) % 1 + 1) % 1, v = t * 74 + (Math.floor(a / (Math.PI * 2) * 9) % 2) * 0.5, w = v - Math.floor(v); return rad(t) * (1 + 0.1 * w * Math.sin(u * Math.PI)); }, { seg: N, tint: 0.6 }));
    for (let i = 24; i < n - 10; i += 6) { const a = P[i], b = P[i + 3], u = V.norm(V.sub(b, a)), up = V.norm(V.cross(u, V.cross([0.2, 0.5, -1], u))); meshes.push(...locks(T, F, [{ p: [V.add(a, V.mul(up, rad(i / n) * 0.85)), V.add(a, V.add(V.mul(up, rad(i / n) * 1.6), V.mul(u, -0.008))), V.add(a, V.add(V.mul(up, rad(i / n) * 1.9), V.mul(u, -0.026)))], r: 0.012 }], { tint: 0.85, seg: 5 })); }
    const e = P[n - 1], dd = V.norm(V.sub(e, P[n - 8])), HR = new Frame(S, e, 0.085, lookRot(V.norm(V.add(dd, [0.1, 0, 0.8])), [0, 1, 0])); const b = 'trim', o = { mat: b, k: 0.12 };
    HR.ellipsoid([0, 0.05, 0.0], [0.42, 0.36, 0.5], o); HR.cone([0, 0.02, 0.3], [0, 0.06, 0.95], 0.3, 0.2, o); HR.ellipsoid([0, 0.17, 1.02], [0.23, 0.13, 0.15], o); HR.cone([0, -0.25, 0.2], [0, -0.36, 0.85], 0.22, 0.12, { mat: b, k: 0.06 }); HR.mirror((m) => { m.ellipsoid([0.24, 0.27, 0.3], [0.16, 0.14, 0.16], { mat: b, k: 0.05 }); m.cone([0.2, 0.35, -0.05], [0.42, 0.95, -0.75], 0.09, 0.025, { mat: b, k: 0.05 }); m.cone([0.38, 0.05, -0.1], [0.8, 0.2, -0.45], 0.13, 0.02, { mat: b, k: 0.06 }); m.cone([0.13, -0.05, 0.98], [0.12, -0.24, 1.0], 0.045, 0.01, { mat: b, k: 0.01 }); });
    meshes.push(...locks(T, F, [1, -1].flatMap((s) => [0, 1, 2, 3].map((k) => ({ p: [HR.p([s * 0.3, -0.15 + 0.15 * k, -0.25]), HR.p([s * (0.6 + 0.1 * k), 0.0 + 0.3 * k, -0.8]), HR.p([s * (0.5 + 0.2 * k), 0.15 + 0.4 * k, -1.4])], r: 0.012 }))).concat([1, -1].map((s) => ({ p: [HR.p([s * 0.2, 0.12, 1.05]), HR.p([s * 0.8, 0.0, 1.3]), HR.p([s * 1.25, 0.35, 0.9]), HR.p([s * 1.5, 0.1, 0.4])], r: 0.006 }))), { tint: 0.8 })); boxes.push([V.sub(e, [0.13, 0.11, 0.1]), V.add(e, [0.13, 0.13, 0.13])]);
    const c = V.add(h.L.at([0, -0.2, 0.45]), [0, 0.03, 0]); meshes.push(sphere('jewel', c, 0.055, { seg: 28, tint: 0 }), sphere(T, V.add(c, [0, -0.035, 0]), [0.05, 0.03, 0.05], { seg: 20, tint: 0.8 })); meshes.push(...locks(T, F, Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); return { p: [V.add(c, [x * 0.05, -0.02, z * 0.05]), V.add(c, [x * 0.075, 0.04, z * 0.075]), V.add(c, [x * 0.05, 0.1, z * 0.05]), V.add(c, [x * 0.06, 0.15 + 0.03 * (i % 2), z * 0.06])], r: 0.014 }; }), { tint: 0.85 }));
  } else if (kind === 'vajra') {
    // 金刚杵横置于双臂弯
    const list = [lathe(T, [[0.0, -0.62], [0.012, -0.6], [0.03, -0.55], [0.038, -0.48], [0.022, -0.43], [0.034, -0.41], [0.034, -0.39], [0.022, -0.37], [0.026, 0.37], [0.036, 0.39], [0.036, 0.41], [0.022, 0.43], [0.026, 0.45]], { seg: 24, tint: 0.7 }), ...[-0.2, 0, 0.2].map((y) => lathe(T, [[0.025, y - 0.022], [0.034, y - 0.014], [0.038, y], [0.034, y + 0.014], [0.025, y + 0.022]], { seg: 24, tint: 0.9 })), sphere(T, [0, 0.5, 0], [0.055, 0.05, 0.055], { seg: 24, tint: 0.9 }), lathe(T, [[0.02, 0.54], [0.034, 0.58], [0.024, 0.66], [0.0, 0.78]], { seg: 18, tint: 0.9 })]; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; list.push(tube(T, curve([[0.03, 0.53, 0], [0.085, 0.57, 0], [0.085, 0.65, 0], [0.045, 0.71, 0], [0.02, 0.74, 0]].map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]), 24), (t) => 0.0135 * (1 - 0.45 * t), { seg: 8, tint: 0.9 })); }
    const eL = V.lerp(h.L.at([0, 0, 0]), [0.4, 1.62, 0.12], 0.45), eR = V.lerp(h.R.at([0, 0, 0]), [-0.4, 1.62, 0.12], 0.45), m = V.lerp(eL, eR, 0.5); put(list, at(V.add(m, [0, 0.085, 0.05]), [1, 0.06, 0.02], [0, 0.2, 1]));
  }
}
import { meshFrom } from '../core/kit.js';
// 硬边/平滑网格（idx 为分组的三角形列表）
function facet(cls, pos, idx, tint, smooth = false) { if (smooth) return meshFrom(cls, pos.flat(), idx.flat(), { tint, curv: 0.55 }); const P = [], I = []; for (const t of idx.flat().reduce((a, v, i) => (i % 3 ? a[a.length - 1].push(v) : a.push([v]), a), [])) for (const v of t) { I.push(P.length / 3); P.push(...pos[v]); } return meshFrom(cls, P, I, { tint, curv: 0.6 }); }
