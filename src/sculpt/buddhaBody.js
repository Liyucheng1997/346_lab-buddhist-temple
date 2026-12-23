// 坐佛身躯（结跏趺坐）：丰肩细腰的肉身 → 僧祇支 → 双领下垂式袈裟（上身、垂袖、覆膝、前摆）→ 衣纹 → 手印。
// 局部单位：盘坐底面 y=0，面朝 +z，造像右侧为 -x。
import { V } from './anatomy.js';
import { ss, mix, gauss, bell2, smin, smax, ellipsoid, capsule, table, memo3 } from './core/math.js';
import { Folds } from './core/folds.js';
import { placeHand } from './core/hand.js';
import { sleeve, wrap } from './core/robe.js';

const NECK_A = [0, 0.56, -0.03], NECK_B = [0, 0.8, 0.012];
export function buddhaFlesh(x, y, z) {
  const ax = Math.sqrt(x * x + 0.0005);
  let d = ellipsoid(x, y - 0.455, z + 0.02, 0.205, 0.165, 0.138);
  d = smin(d, ellipsoid(x, y - 0.29, z - 0.002, 0.192, 0.17, 0.148), 0.07);
  d = smin(d, capsule(ax, y, z, [0.03, 0.6, -0.035], [0.205, 0.533, -0.04], 0.062, 0.078), 0.06);
  d = smin(d, ellipsoid(ax - 0.096, y - 0.487, z - 0.068, 0.1, 0.07, 0.058), 0.05);
  // 胸线、锁骨
  if (z > 0.03) d += 0.0035 * gauss(y - (0.432 + 0.9 * (ax - 0.1) ** 2), 0.012) * ss(0.02, 0.05, ax) * (1 - ss(0.16, 0.2, ax)) - 0.004 * gauss(y - (0.588 - 0.09 * ax), 0.012) * ss(0.015, 0.04, ax) * (1 - ss(0.13, 0.18, ax));
  let n = capsule(x, y, z, NECK_A, NECK_B, 0.082, 0.073);
  if (y > 0.62 && y < 0.76) for (const yr of [0.648, 0.678, 0.708]) { const yy = yr - 0.014 * (1 - Math.min(1, (x / 0.08) ** 2)) * ss(-0.02, 0.05, z), s = y - yy; n += 0.0042 * Math.exp(-((s / (s > 0 ? 0.0045 : 0.012)) ** 2)) - 0.0022 * gauss(s - 0.012, 0.01); }
  return smin(d, n, 0.045);
}
// 盘腿大形：两膝、交叠双胫、腹前
function lapBase(x, y, z) {
  const ax = Math.abs(x);
  let d = ellipsoid(x, y - 0.085, z - 0.03, 0.46, 0.115, 0.3);
  d = smin(d, capsule(ax, y, z, [0.13, 0.135, -0.02], [0.42, 0.118, 0.17], 0.115, 0.105), 0.06);
  d = smin(d, ellipsoid(ax - 0.44, y - 0.112, z - 0.19, 0.118, 0.1, 0.12), 0.05);
  d = smin(d, capsule(x, y, z, [0.42, 0.1, 0.23], [-0.02, 0.085, 0.36], 0.082, 0.072), 0.04);
  d = smin(d, capsule(x, y, z, [-0.02, 0.085, 0.36], [-0.36, 0.07, 0.25], 0.072, 0.06), 0.04);
  d = smin(d, capsule(x, y, z, [-0.42, 0.125, 0.22], [0.05, 0.158, 0.31], 0.084, 0.074), 0.04);
  d = smin(d, capsule(x, y, z, [0.05, 0.158, 0.31], [0.3, 0.165, 0.2], 0.074, 0.05), 0.05);
  d = smin(d, capsule(x, y, z, [-0.3, 0.035, 0.27], [0.3, 0.035, 0.27], 0.075), 0.05);
  return smax(d, -y, 0.012);
}
// 衣领开口：正面 |x| < EX(y) 露出胸膛
const EX = table([[0.16, 0.0], [0.24, 0.022], [0.31, 0.046], [0.38, 0.074], [0.46, 0.1], [0.53, 0.112], [0.59, 0.106], [0.64, 0.096], [0.7, 0.094]]);
const opening = (x, y, z) => { const f = ss(-0.06, 0.03, z); return Math.max((EX(y) - Math.abs(x)) * f - 0.05 * (1 - f), y - 0.672 + 0.25 * Math.max(0, -z)); };

const ARMS = {
  rest: (s) => ({ sh: [0.232 * s, 0.527, -0.04], el: [0.335 * s, 0.315, 0.035], wr: [0.17 * s, 0.262, 0.245] }),
  earth: () => ({ sh: [-0.232, 0.527, -0.04], el: [-0.35, 0.335, 0.05], wr: [-0.372, 0.262, 0.285] }),
  raise: () => ({ sh: [-0.232, 0.527, -0.04], el: [-0.335, 0.31, 0.03], wr: [-0.248, 0.4, 0.225] }),
};

export function buddhaBody(F, mudra = 'earth') {
  const S = F.S, flesh = memo3(buddhaFlesh), A = [ARMS.rest(1), mudra === 'earth' ? ARMS.earth() : mudra === 'bowl' ? ARMS.raise() : ARMS.rest(-1)];
  F.field((x, y, z) => flesh(x, y, z) * 0.9, [0, 0.47, -0.01], 0.42, { mat: 'skin', k: 0.02 });

  // ---------------- 僧祇支：胸下平束，上缘翻边 ----------------
  const undTop = (x) => 0.392 + 0.35 * x * x;
  F.field((x, y, z) => {
    let d = flesh(x, y, z) - 0.009; const t = undTop(x) - y; d -= 0.006 * ss(0.0, 0.006, t) * (1 - ss(0.026, 0.034, t)) + 0.0025 * gauss(t - 0.045, 0.004);
    const v = x * 38 * (1 + 0.6 * (0.39 - y)) + 1.2; d -= 0.0028 * ss(0.04, 0.09, t) * Math.sin(v) * (z > 0 ? 1 : 0);
    return smax(d, -t, 0.006) * 0.85;
  }, [0, 0.26, 0.03], 0.3, { mat: 'robeIn', k: 0.002 });

  // ---------------- 袈裟大形 ----------------
  const sl = A.map((a, i) => sleeve(V.lerp(a.el, a.sh, 0.12), V.lerp(a.el, a.wr, mudra === 'earth' && i === 1 ? 0.84 : 0.8), i === 1 && mudra === 'earth' ? { r0: 0.076, r1: 0.066, drop: 0.055, flare: 0.01 } : i === 1 && mudra === 'bowl' ? { r0: 0.074, r1: 0.062, drop: 0.13, flare: 0.012 } : { r0: 0.076, r1: 0.066, drop: 0.075, flare: 0.012 }));
  const upper = (x, y, z) => {
    let d = flesh(x, y, z) - 0.02;
    for (const a of A) d = smin(d, capsule(x, y, z, a.sh, a.el, 0.086, 0.078), 0.05);
    // 腋下衣料的过渡
    for (let i = 0; i < 2; i++) { const s = sl[i]; let q = smax(s.solid(x, y, z), s.cutPlane(x, y, z), 0.007); q = smax(q, -s.inner(x, y, z), 0.005); d = smin(d, q, 0.03); }
    return d;
  };
  const lap = memo3(lapBase), up = memo3(upper);
  const robe = memo3((x, y, z) => smin(smax(up(x, y, z), opening(x, y, z), 0.008), lap(x, y, z), 0.022));
  const solid = (x, y, z) => smin(up(x, y, z), lap(x, y, z), 0.022);

  // ---------------- 衣纹 ----------------
  const K = new Folds(solid), J = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
  for (const s of [1, -1]) {
    const X = (p) => p.map(([x, y, z]) => [x * s, y, z]), a = A[s > 0 ? 0 : 1], E = a.el, W = a.wr, lowered = s < 0 && mudra === 'earth';
    // 上臂：以肘弯内侧为结点放射而上的长褶，越过臂外侧收尖（受力点—放射—消失）
    [[[0.97, 105], [0.8, 60], [0.68, 10], [0.66, -45], 0.013], [[0.93, 112], [0.66, 78], [0.45, 38], [0.32, -12], [0.28, -60], 0.0165], [[0.86, 118], [0.5, 96], [0.18, 70], [-0.02, 34], [-0.1, -5], 0.0145], [[0.6, 122], [0.3, 108], [0.0, 96], [-0.2, 80], 0.011], [[0.5, 22], [0.62, -8], [0.86, -40], 0.009]].forEach((q) => { const amp = q.pop(); K.add(wrap(a.sh, a.el, 0.1, [s, 0, 0], [0, 0, 1], q), { a: amp, w: 0.0165, side: -s, taper: [0.25, 0.6] }); });
    // 前襟：自肩线垂落的长褶，与领缘平行而渐收
    [[0.052, 0.6, 0.3, 0.013], [0.076, 0.585, 0.24, 0.015], [0.1, 0.55, 0.3, 0.011]].forEach(([o, y0, y1, amp], i) => K.add([0, 0.25, 0.5, 0.75, 1].map((t) => { const y = mix(y0, y1, t); return [(EX(y) * 0.8 + 0.022 + o + 0.006 * J(i * 3 + t)) * s, y, 0.13]; }), { a: amp, w: 0.0135, side: s, taper: [0.5, 0.35] }));
    // 腋下的短褶
    [[0.0, 0.011], [0.045, 0.009]].forEach(([o, amp], i) => K.add([[0.225 * s, 0.43 - o, 0.1], [0.195 * s, 0.405 - o, 0.115], [0.16 * s, 0.36 - o, 0.13]], { a: amp, w: 0.012, side: s, taper: [0.5, 0.6] }));
    // 垂袖：自臂上越过外侧垂到袖底
    for (let i = 0; i < 5; i++) { const t = 0.08 + i * 0.17; K.add([...wrap(a.el, a.wr, 0.09, [s, 0, 0], [0, 1, 0], [[t, 80], [t + 0.02, 35], [t + 0.05, 0]]), V.add(V.lerp(a.el, a.wr, t + 0.1), [0.055 * s, -0.09, 0.0])], { a: 0.013 + 0.004 * (i % 2), w: 0.0145, side: s, taper: [0.5, 0.2] }); }
    // 大腿上面：自腹股沟斜向膝外
    [[0.13, 0.2, 0.16, 0.0, 0.014], [0.19, 0.215, 0.08, 0.04, 0.017], [0.21, 0.2, -0.03, 0.1, 0.013]].forEach(([x, y, z, o, amp], i) => K.add([[x * s, y, z], [(0.3 + 0.02 * i) * s, 0.22, z * 0.6 + 0.06 - o * 0.3], [(0.43 + 0.02 * i) * s, 0.21, 0.14 - o * 0.9], [0.53 * s, 0.15, 0.13 - o]], { a: amp, w: 0.018, side: s, taper: [0.35, 0.5] }));
  }
  for (const s of [1, -1]) [[0.0, 0.014], [0.05, 0.011]].forEach(([o, amp]) => K.add([[(0.5 - o * 0.3) * s, 0.185 - o * 0.2, 0.17 + o], [(0.545 - o * 0.1) * s, 0.12, 0.2 + o * 0.9], [(0.53 - o * 0.3) * s, 0.05, 0.23 + o]], { a: amp, w: 0.015, side: -s, taper: [0.5, 0.35] }));
  // 膝为受力点，衣褶成扇形扫过双胫：右膝一束压在上层，左膝一束垂在其下
  const fan = (k, ends, side, o) => ends.forEach(([m, e, amp], i) => K.add([[k[0], k[1] - i * o, k[2] + i * 0.012], [mix(k[0], m[0], 0.45), mix(k[1], m[1], 0.62) - 0.012, mix(k[2], m[2], 0.6)], m, e], { a: amp * 1.5, w: 0.0165, side, taper: [0.2, 0.45] }));
  fan([-0.455, 0.185, 0.27], [[[-0.12, 0.222, 0.3], [0.1, 0.24, 0.27], 0.012], [[-0.1, 0.195, 0.36], [0.24, 0.205, 0.3], 0.018], [[-0.08, 0.165, 0.38], [0.3, 0.17, 0.3], 0.015], [[-0.1, 0.13, 0.4], [0.16, 0.13, 0.4], 0.018], [[-0.14, 0.095, 0.4], [0.08, 0.09, 0.42], 0.013]], 1, 0.026);
  fan([0.465, 0.17, 0.27], [[[0.24, 0.135, 0.37], [0.1, 0.125, 0.4], 0.013], [[0.16, 0.088, 0.42], [-0.12, 0.07, 0.42], 0.018], [[0.18, 0.055, 0.41], [-0.2, 0.04, 0.4], 0.015]], -1, 0.03);
  // ---------------- 前摆：两膝之间铺出座沿的扇形衣摆，双层，边缘作 Ω 形波褶 ----------------
  const hem = (x, y, z, o) => {
    const dz = z + 0.12, r = Math.sqrt(x * x + dz * dz), a = Math.atan2(x, dz), lim = o.a - Math.abs(a); if (lim < -0.3) return 1;
    const t = 1 - y / o.h, tc = t < 0 ? 0 : t > 1 ? 1 : t, e = ss(-0.02, 0.22, lim), ph = a * o.n + 1.7 * Math.sin(a * 5.3 + o.p) + 0.9 * Math.sin(a * 11.7) + o.p, w = Math.asin(0.95 * Math.sin(ph)) / 1.253;
    const rr = mix(o.r0, o.r1, Math.pow(tc, 1.1)) - 0.12 * a * a + o.amp * e * Math.pow(tc, 0.8) * w;
    return Math.max(smax((r - rr) * 0.66, y - o.h, 0.01), -y, -lim * 0.45);
  };
  const lower = { a: 1.15, n: 44, r0: 0.55, r1: 0.6, amp: 0.013, h: 0.05, p: 0.4 }, over = { a: 1.1, n: 37, r0: 0.54, r1: 0.584, amp: 0.013, h: 0.12, p: 1.9 };
  const field = memo3((x, y, z) => {
    let d = up(x, y, z); const op = opening(x, y, z), q = -op;
    const D = K.at(x, y, z);
    const nearHem = 1 - ss(0.036, 0.05, q);
    d -= D * (1 - 0.95 * nearHem);
    d = smax(d, op, 0.006);
    // 领缘宽边：外圈线脚 + 双线夹缠枝纹
    if (q > -0.01 && q < 0.05 && z > -0.05) { d -= 0.0055 * ss(0.0, 0.005, q) * (1 - ss(0.034, 0.041, q)); d += 0.0028 * (gauss(q - 0.0075, 0.0018) + gauss(q - 0.0305, 0.0018)); const v = y * 118, c = (q - 0.019) / 0.0085; const vine = Math.abs(c - 0.55 * Math.sin(v)); d -= 0.0022 * gauss(vine, 0.33) * (Math.abs(c) < 1.3 ? 1 : 0); const lf = Math.sin(v) * c; d -= 0.0022 * gauss(Math.hypot(((v / Math.PI + 0.0) % 1 + 1) % 1 - 0.5, (c + 0.62 * Math.sign(Math.sin(v))) * 0.75), 0.24); }
    const l = lap(x, y, z) - D; let e = smin(d, l, 0.016);
    if (z > 0.1 && y < 0.13) { e = smin(e, Math.max(hem(x, y, z, over), 0.028 + 0.1 * x * x - y), 0.02); e = Math.min(e, hem(x, y, z, lower)); }
    return e;
  });
  F.field((x, y, z) => field(x, y, z) * 0.82, [0, 0.33, 0.06], 0.75, { mat: 'robe', k: 0.0015, mbias: 0.002 });

  // ---------------- 前臂与手 ----------------
  const L = 0.245, boxes = [], hands = [];
  const put = (a, o) => { F.cone(V.lerp(a.el, a.wr, 0.3), a.wr, 0.044, 0.0335, { mat: 'skin', k: 0.004 }); const h = placeHand(F, { wrist: a.wr, L, k: 0.02, ...o }); boxes.push(h.box); hands.push(h); return h; };
  put(A[0], { dir: [-1, 0.0, 0.16], back: [0, -1, 0.1], pose: 'lap', left: true });
  if (mudra === 'earth') put(A[1], { dir: [0.03, -0.9, 0.36], back: [-0.12, 0.36, 0.93], pose: 'varada' });
  else if (mudra === 'bowl') put(A[1], { dir: [0.12, 0.98, 0.12], back: [-0.3, 0.1, -0.95], pose: 'teach' });
  else put({ ...A[1], wr: V.add(A[1].wr, [0, 0.034, 0.004]) }, { dir: [1, 0.0, 0.16], back: [0, -1, 0.1], pose: 'lap' });
  return { boxes, hands, folds: K, robe: solid };
}
