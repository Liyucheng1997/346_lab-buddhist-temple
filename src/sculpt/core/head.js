// 头部：连续放样的脸型 + 高度图五官（眉弓/眼窝/眼睑/鼻/口/颊/皱纹）+ 独立的耳。
// 所有造像共用这一个生成器，性格差异来自参数。局部单位：眼线 y=0，颏底约 y=-0.6，面朝 +z，造像左侧为 +x。
import { ss, mix, gauss, bell, bell2, smin, smax, smax0, ellipsoid, table, spline2, polyDist, Relief, memo3 } from './math.js';

const merge = (a, b) => { const o = { ...a }; for (const k in b || {}) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], b[k]) : b[k]; return o; };

export const BUDDHA_FACE = {
  // 脸型：正面半宽 W(y)、侧面前轮廓 Zf(y)、后轮廓 Zb(y)、截面方圆度 N(y)
  W: [[-0.605, 0.05], [-0.59, 0.135], [-0.56, 0.212], [-0.51, 0.286], [-0.44, 0.342], [-0.34, 0.387], [-0.22, 0.41], [-0.05, 0.418], [0.1, 0.412], [0.26, 0.384], [0.42, 0.31]],
  Zf: [[-0.605, 0.18], [-0.59, 0.262], [-0.56, 0.318], [-0.5, 0.358], [-0.42, 0.372], [-0.32, 0.388], [-0.2, 0.392], [-0.08, 0.388], [0.02, 0.386], [0.12, 0.392], [0.22, 0.38], [0.32, 0.342], [0.42, 0.28]],
  Zb: [[-0.605, 0.12], [-0.56, 0.02], [-0.5, -0.08], [-0.42, -0.16], [-0.3, -0.22], [0.42, -0.25]],
  N: [[-0.605, 2.0], [-0.45, 2.2], [-0.25, 2.45], [0.0, 2.55], [0.42, 2.4]],
  cran: { c: [0, 0.13, -0.07], r: [0.41, 0.44, 0.44] },
  // 眉—鼻一线（“T 形线”）：自鼻侧上行，经眉头转入长弧眉
  brow: { line: [[0.09, -0.6], [0.06, -0.2], [0.04, -0.08], [0.034, 0.0], [0.043, 0.05], [0.075, 0.094], [0.13, 0.128], [0.2, 0.141], [0.275, 0.122], [0.34, 0.072], [0.385, 0.0], [0.41, -0.12], [0.42, -0.6]], depth: 0.05, w: 0.03, ridge: 0.004, bone: 0 },
  eye: {
    c: [0.19, 0.004], r: [0.15, 0.125], dome: 0.052,
    up: [[0.082, -0.02], [0.115, -0.012], [0.16, -0.016], [0.21, -0.017], [0.255, -0.004], [0.3, 0.018]],   // 上睑缘
    lo: [[0.082, -0.02], [0.115, -0.029], [0.16, -0.0365], [0.21, -0.0355], [0.255, -0.02], [0.3, 0.018]],  // 下睑缘
    crease: [[0.09, 0.012], [0.125, 0.036], [0.175, 0.048], [0.225, 0.045], [0.275, 0.03], [0.32, 0.018]], creaseD: 0.0075, creaseW: 0.007,
    slit: 0.016, lid: 0.006, loLid: 0.005, bag: 0,
  },
  nose: {
    H: [[-0.272, 0.0], [-0.258, 0.026], [-0.24, 0.06], [-0.212, 0.084], [-0.175, 0.09], [-0.1, 0.077], [-0.02, 0.057], [0.05, 0.035], [0.11, 0.014], [0.18, 0.0]],
    W: [[-0.272, 0.06], [-0.235, 0.068], [-0.2, 0.068], [-0.15, 0.058], [-0.08, 0.047], [0.0, 0.041], [0.06, 0.046], [0.12, 0.07], [0.18, 0.1]],
    tip: 0.014, ala: { x: 0.053, y: -0.217, rx: 0.037, ry: 0.036, h: 0.042 }, nostril: 0.016, flat: 1.0,
  },
  mouth: {
    w: 0.104, line: [[0, -0.348], [0.02, -0.343], [0.05, -0.343], [0.08, -0.337], [0.104, -0.327]],
    top: [[0, -0.311], [0.013, -0.3065], [0.027, -0.302], [0.052, -0.309], [0.085, -0.322], [0.106, -0.3265]],
    bot: [[0, -0.393], [0.025, -0.392], [0.055, -0.382], [0.085, -0.357], [0.106, -0.329]],
    up: 0.02, low: 0.022, cut: 0.012, corner: 0.012, muzzle: 0.018, open: 0,
  },
  philtrum: 0.005,
  cheek: { x: 0.225, y: -0.17, rx: 0.2, ry: 0.2, h: 0.022 },
  chin: { y: -0.49, rx: 0.13, ry: 0.082, h: 0.028, groove: 0.012, gy: -0.425 },
  strokes: [],     // 皱纹等：{p:[[x,y]..], d 深度(+凹), w 宽度, lip 上侧隆起}
  asym: 0,
  ear: { at: [0.405, -0.02, -0.03], rot: [0.0, -0.42, 0.05], s: 1, lobe: 1 },
};

const Y0 = -0.605, Y1 = 0.42;

/** 睁眼造像：把嵌睛放入眼眶。返回网格数组 */
export function headEyes(F, H, eyeball, { gaze = [0, -0.06, 1], r = 0.088, sink = 0.004, iris = 0.5, pupil = 0.24 } = {}) {
  const E = H.P.eye, up = table(E.up), lo = table(E.lo), x = E.c[0] - 0.007, y = (up(x) + lo(x)) / 2, z = H.surfZ(x, y), out = [];
  // 眼缝处曲面已被挖深 slit；眼珠前极回到睑缘略内
  const zf = z + E.slit - sink - 0.003; for (const s of [1, -1]) out.push(...eyeball(F, [s * x, y, zf - r], r, gaze, { iris, pupil })); return out;
}
export function makeHead(over = {}) {
  const P = merge(BUDDHA_FACE, over);
  const LW = table(P.W), LZf = table(P.Zf), LZb = table(P.Zb), LN = table(P.N);
  const loft = (x, y, z) => {
    const yc = y < Y0 ? Y0 : y > Y1 ? Y1 : y, W = LW(yc), Zf = LZf(yc), Zb = LZb(yc), n = LN(yc), z0 = Zb + 0.5 * (Zf - Zb), u = Math.abs(x) / W, Dz = z > z0 ? Zf - z0 : z0 - Zb, v = (z - z0) / Dz;
    const un1 = Math.pow(u, n - 1), G = un1 * u + v * v, gx = n * un1 / W, gz = 2 * v / Dz;
    let d = (G - 1) / Math.sqrt(gx * gx + gz * gz + 1e-4); if (y < Y0) d = Math.max(d, Y0 - y); if (y > Y1) d = Math.max(d, y - Y1); return d;
  };
  // ---------------- 五官高度图 ----------------
  const E = P.eye, NZ = P.nose, MO = P.mouth, BR = P.brow;
  const browD = polyDist(spline2(BR.line, 8)), up = table(E.up), lo = table(E.lo), cr = polyDist(spline2(E.crease, 8));
  const NH = table(NZ.H), NW = table(NZ.W), mL = table(MO.line), mT = table(MO.top), mB = table(MO.bot);
  const exi = E.up[0][0], exo = E.up[E.up.length - 1][0];
  const strokes = (P.strokes || []).map((s) => ({ ...s, q: polyDist(spline2(s.p, 6)) }));
  const nY0 = NZ.H[0][0], nY1 = NZ.H[NZ.H.length - 1][0];
  const feat = (X, y) => {
    const x = Math.abs(X); let D = 0;
    // 丰颊
    D += P.cheek.h * bell2((x - P.cheek.x) / P.cheek.rx, (y - P.cheek.y) / P.cheek.ry);
    // 眼窝：T 形线之内凹陷，线上转折清晰，向颊部渐平
    const b = browD(x, y, 0.4);
    if (b) {
      const inside = -b[0]; // 行进方向右侧＝眼窝一侧
      const fade = ss(-0.17, 0.0, y) * (1 - ss(0.3, 0.42, x));
      if (inside > 0) D -= BR.depth * (1 - Math.exp(-inside / BR.w)) * fade * mix(1, 0.62, ss(0.2, 0.36, x));
      if (BR.ridge && y > 0.02) D += BR.ridge * gauss(b[0] - 0.004, b[0] > 0.004 ? 0.026 : 0.007) * ss(0.03, 0.1, y) * (1 - ss(0.3, 0.38, x));
      if (BR.bone && y > 0) D += BR.bone * gauss(b[0] - 0.012, 0.045) * ss(0.0, 0.08, y) * (1 - ss(0.28, 0.4, x));
    }
    // 眼球与眼睑
    const ex = (x - E.c[0]) / E.r[0], ey = (y - E.c[1]) / E.r[1], er = ex * ex + ey * ey;
    if (er < 1) D += E.dome * Math.pow(1 - er, 1.7);
    const c = cr(x, y, 0.05);
    if (c && E.creaseD) { const t = ss(0, 0.18, c[1]) * (1 - ss(0.78, 1, c[1])), s = c[0]; D -= E.creaseD * t * (s > 0 ? gauss(s, E.creaseW * 0.75) : gauss(s, E.creaseW * 2.4)); D += E.creaseD * 0.55 * t * gauss(s - 0.014, 0.012); }
    if (x > exi - 0.03 && x < exo + 0.05) {
      const xc = Math.min(Math.max(x, exi), exo), U = up(xc), Lw = lo(xc), t = ss(exi - 0.002, exi + 0.03, x) * (1 - ss(exo - 0.02, exo + 0.004, x));
      const wo = Math.max(U - Lw, 0), a = y - U, bb = Lw - y; // a>0 上睑，bb>0 下睑
      const open = Math.min(1, wo / 0.012);
      const inS = (1 - ss(-0.0035, 0.0025, a)) * (1 - ss(-0.003, 0.004, bb));
      D -= E.slit * inS * open;
      D += E.lid * t * (a > 0 ? Math.exp(-a / 0.03) * ss(-0.001, 0.004, a) : 0);                        // 上睑缘厚度
      if (bb > -0.004) D += E.loLid * t * ss(-0.003, 0.005, bb) * Math.exp(-Math.max(bb, 0) / 0.016);       // 下睑缘
      if (E.bag) D += E.bag * (gauss(bb - 0.04, 0.02) - 0.9 * gauss(bb - 0.075, 0.012)) * ss(exi, exi + 0.05, x) * (1 - ss(exo - 0.04, exo + 0.02, x));
      // 内外眼角的收线
      D -= 0.006 * gauss(Math.hypot(x - exi + 0.004, (y - U) * 1.3), 0.011);
      const tail = x - exo; if (tail > -0.012) D -= 0.006 * gauss(y - (E.up[E.up.length - 1][1] + tail * 0.25), 0.005) * ss(-0.012, 0.0, tail) * (1 - ss(0.005, 0.045, tail));
    }
    // 鼻
    if (x < 0.2 && y > nY0 - 0.02 && y < nY1) {
      const wn = NW(y), u = x / wn, h = NH(y); let dn = 0;
      if (u < 1.6) { const q = Math.pow(Math.min(u / 1.05, 1), NZ.flat * 2); dn = h * Math.pow(Math.max(0, 1 - q), 1.25); }
      dn += NZ.tip * bell2(x / 0.052, (y - (nY0 + 0.056)) / 0.042);
      const A = NZ.ala, a1 = (x - A.x) / A.rx, a2 = (y - A.y) / A.ry, ar = a1 * a1 + a2 * a2, da = ar < 1 ? A.h * Math.pow(1 - ar, 0.75) : 0;
      D += smax0(dn, da, 0.028);
      if (x > A.x * 0.7 && ar < 3.2) D -= 0.0055 * gauss(Math.sqrt(ar) - 1.12, 0.17) * ss(A.x * 0.8, A.x * 1.25, x) * ss(A.y - 0.03, A.y + 0.005, y);
    }
    // 口
    const M = MO; D += M.muzzle * bell2(x / 0.19, (y - mL(0) - 0.012) / 0.135);
    if (x < M.w * 1.45 && y > mL(0) - 0.12 && y < mL(0) + 0.1) {
      const xx = Math.min(x, M.w), my = mL(xx), ty = mT(xx), by = mB(xx), tm = 1 - ss(M.w * 0.78, M.w * 1.04, x);
      const v = (y - my) / Math.max(ty - my, 0.005), w = (my - y) / Math.max(my - by, 0.005);
      if (v > -0.5 && v < 1.6) D += M.up * tm * ss(-0.2, 0.4, v) * (1 - ss(0.72, 1.16, v)) * (1 + 0.25 * gauss(x, 0.02));
      if (w > -0.5 && w < 1.8) D += M.low * tm * ss(-0.2, 0.62, w) * (1 - ss(0.5, 1.45, w)) * 1.15 * (1 + 0.15 * gauss(x - 0.035, 0.03));
      if (M.open) { // 张口：唇线扩成一道开口
        const oy = M.open * Math.pow(Math.max(0, 1 - (x / (M.w * 0.93)) ** 2), 0.7), c0 = my - oy * 0.5; const o = 1 - ss(oy * 0.5 - 0.004, oy * 0.5 + 0.003, Math.abs(y - c0)); if (oy > 0.002) D -= (M.openD ?? 0.07) * o;
      }
      D -= M.cut * (1 - ss(M.w * 0.9, M.w * 1.06, x)) * gauss(y - my, 0.0052);
      D -= M.corner * gauss(Math.hypot((x - M.w * 1.03) / 1.1, y - my - 0.001), 0.016);
    }
    // 人中
    if (P.philtrum) { const py = (y - (mT(0) + nY0) / 2 - 0.004) / (Math.abs(nY0 - mT(0)) * 0.62); D += P.philtrum * bell(py) * (gauss(x - 0.02, 0.009) * 0.8 - gauss(x, 0.012)); }
    // 颏
    const ch = P.chin; D += ch.h * bell2(x / ch.rx, (y - ch.y) / ch.ry); D -= ch.groove * bell(x / 0.12) * gauss(y - ch.gy - 0.1 * x * x / 0.1, 0.02);
    for (const s of strokes) {
      const q = s.q(s.side ? X * s.side : x, y, s.w * 5); if (!q) continue; const t = s.taper === false ? 1 : Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, mix(s.t0 ?? 0, s.t1 ?? 1, q[1])))), 0.6) * (q[2] ? gauss(q[0], s.w * 0.6) : 1);
      D -= s.d * t * gauss(q[0], s.w); if (s.lip) D += s.d * s.lip * t * gauss(q[0] - s.w * 1.9, s.w * 1.5);
    }
    return D;
  };
  const R = new Relief(-0.43, -0.63, 0.43, 0.45, 0.0021, (x, y) => feat(x, y));
  const K = new Relief(-0.43, -0.63, 0.43, 0.45, 0.0084, (x, y) => R.k(x, y));
  const C = P.cran;
  const face = memo3((x, y, z) => {
    let d = loft(x, y, z);
    if (z > 0.0 && d < 0.2 && d > -0.2) { const w = ss(0.03, 0.2, z), k = K.at(x, y); d = (d - R.at(x, y) * w) * mix(1, k, w); }
    const dc = ellipsoid(x - C.c[0], y - C.c[1], z - C.c[2], C.r[0], C.r[1], C.r[2]), t = ss(0.2, 0.4, y);
    return mix(smin(d, dc, 0.07), dc - 0.012, t); // 额以上完全过渡到颅顶
  });
  // 前表面 z（用于把眼珠、饰物贴到脸上）
  const surfZ = (x, y) => { let a = -0.1, b = 0.75; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (face(x, y, m) < 0) a = m; else b = m; } return a; };
  return { P, face, feat, surfZ, relief: R };
}

// ---------------- 耳 ----------------
// 耳平面坐标：a 向前（脸侧），b 向上；高度沿耳面外法线。lobe=1 为佛像垂肩长耳，0 为常人耳垂。
export function makeEar(lobe = 1, opt = {}) {
  const L = -0.2 - 0.2 * lobe, wL = 0.052 + 0.012 * lobe;
  const outline = spline2([[0.055, 0.05], [0.066, 0.12], [0.03, 0.178], [-0.035, 0.186], [-0.09, 0.14], [-0.112, 0.06], [-0.1, -0.03], [-0.066, -0.11], [-0.046, -0.17], [-0.05, (L - 0.17) * 0.55], [-0.044, L + 0.035], [-0.01, L], [0.03, L + 0.03], [wL, (L - 0.13) * 0.55], [0.055, -0.13], [0.05, -0.06], [0.055, 0.05]], 6);
  const inP = (x, y) => { let c = false; for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) { const [xi, yi] = outline[i], [xj, yj] = outline[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const od = polyDist(outline), anti = polyDist(spline2([[-0.028, 0.128], [-0.058, 0.07], [-0.062, 0.0], [-0.036, -0.07], [0.004, -0.092], [0.03, -0.088]], 6)), fork = polyDist(spline2([[0.02, 0.112], [-0.02, 0.092], [-0.052, 0.055]], 6)), root = polyDist(spline2([[0.012, 0.012], [0.05, 0.03], [0.06, 0.1], [0.032, 0.158]], 6));
  const SD = new Relief(-0.16, L - 0.05, 0.12, 0.24, 0.002, (x, y) => { const d = Math.abs(od(x, y)[0]); return inP(x, y) ? -d : d; });
  const H = new Relief(-0.16, L - 0.05, 0.12, 0.24, 0.002, (x, y) => {
    const d = -SD.at(x, y), up = ss(-0.13, -0.05, y); let h = 0;
    const heli = ss(0.055, 0.02, x + 0.02) * 1; // 耳轮：外缘卷边（前缘除外）
    const rim = Math.max(heli, ss(0.1, 0.14, y));
    h += 0.024 * gauss(d - 0.016, 0.0125) * up * rim; h -= 0.02 * gauss(d - 0.043, 0.011) * up * rim * ss(0.04, 0.0, x);
    const a = anti(x, y); h += 0.019 * gauss(a[0], 0.014) * ss(0, 0.12, a[1]) * (1 - ss(0.85, 1, a[1]) * 0.6); const f = fork(x, y); h += 0.011 * gauss(f[0], 0.011) * (1 - f[2]);
    h -= 0.052 * bell2((x - 0.012) / 0.06, (y + 0.02) / 0.075);                                   // 耳甲腔
    const r = root(x, y); h += 0.02 * gauss(r[0], 0.012) * (1 - 0.5 * r[1]);
    h += 0.024 * bell2((x - 0.05) / 0.026, (y + 0.03) / 0.036);                                      // 耳屏
    h += 0.016 * lobe * bell2(x / 0.075, (y - (L - 0.13) * 0.55) / 0.15) + 0.012 * (1 - lobe) * bell2(x / 0.06, (y - L - 0.05) / 0.06);
    if (lobe > 0.5) h -= 0.026 * lobe * Math.pow(bell2(x / 0.017, (y - (L * 0.62 - 0.045)) / 0.085), 0.6); // 耳垂长孔
    return h;
  });
  const T = 0.03;
  return (a, b, w) => { // w 沿外法线；耳后随颅面收拢
    const s = SD.at(a, b), h = H.at(a, b), th = T * (0.75 + 0.25 * ss(-0.1, 0.05, a));
    const dz = Math.max(w - h * 1, -(w + th)) * 0.72, q = smax(dz, s, 0.022);
    const bx = Math.max(-0.16 - a, a - 0.12, L - 0.05 - b, b - 0.24, 0); return bx > 0 ? Math.max(q, bx) + 0.0 : q;
  };
}

/** 把头装入 Sculpt：F 为头部坐标系。返回头部对象（含 surfZ 等） */
export function addHead(F, H, { mat = 'skin', ears = true } = {}) {
  F.field((x, y, z) => H.face(x, y, z) * 0.86, [0, 0, 0.0], 0.78, { mat, k: 0.004 });
  if (ears) {
    const E = H.P.ear, ear = makeEar(E.lobe, E);
    for (const m of [F, F.mirrored()]) {
      const e = m.child(E.at, E.s, E.rot); // 耳坐标：x→外法线，y 上，z→前
      e.field((x, y, z) => ear(z, y, x) * 0.8, [0.0, -0.08, 0], 0.42, { mat, k: 0.022 });
    }
  }
  return H;
}
