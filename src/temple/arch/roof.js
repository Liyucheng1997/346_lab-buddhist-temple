// 屋顶：庑殿 / 歇山 / 悬山 / 攒尖，含举折曲面、翼角起翘、筒瓦实例、瓦当滴水、正脊垂脊戗脊、吻兽、椽飞
import * as THREE from 'three';
import { PartBuilder, sweepRect, sweepProfile, BEASTS, frameMat, box, lathe, mergeGeometries } from './util.js';
import { AM } from './materials.js';

const V = THREE.Vector3;

/**
 * 屋面“面”的描述：局部坐标系中檐口沿 x 轴、位于 z=R；坡面朝 -z 升至脊线（z=R-run·t）。
 * E: 檐口宽；R: 檐口到脊线的平面距离；run: t∈[0,1] 的水平行程；K: 半宽随 t 的收缩率；
 * tMax: 面的上界（歇山撒头、重檐下檐只到部分高度）；rotY: 绕 Y 旋转到世界坐标。
 */
function makeFace(E, R, run, K, tMax, rotY, tLift) {
  return { E, R, run, K, tMax, rotY, tLift, cos: Math.cos(rotY), sin: Math.sin(rotY) };
}

/** 举折曲线：t∈[0,1] → 相对檐口的升高（凹曲线，近脊处更陡） */
function riseOf(t, H, a = 0.52) { return H * (a * t + (1 - a) * t * t); }

/** 面上一点（世界坐标），u∈[-1,1] 横向，t∈[0,tMax] 纵向 */
function facePoint(face, u, t, p, liftH, out = new V()) {
  const hx = hxOf(face, t);
  let x = u * hx;
  let z = face.R - face.run * t;
  let y = p.eaveY + riseOf(t, p.H, p.a);
  if (liftH > 0 && face.tLift > 0) {
    const au = Math.abs(u);
    const e = Math.max(0, (au - p.u0) / (1 - p.u0));
    const ease = e * e * (3 - 2 * e) * e; // 平滑后再加权，翼角起翘集中在端部
    const decay = Math.max(0, 1 - t / face.tLift); // 沿椽长线性衰减（椽为直材，靠角梁垫高）
    const l = liftH * ease * decay;
    y += l;
    z += l * 0.75; // 出翘
  }
  // 旋转到世界
  const wx = x * face.cos + z * face.sin;
  const wz = -x * face.sin + z * face.cos;
  return out.set(wx, y, wz);
}

/** 局部切向（沿 t 向上坡）与横向（沿 u）、法线 */
const _a = new V(), _b = new V(), _c = new V(), _d = new V();
function faceFrame(face, u, t, p, liftH, pos, tanT, tanU, nor) {
  const dt = 0.01, du = 0.02;
  facePoint(face, u, t, p, liftH, pos);
  facePoint(face, u, Math.min(face.tMax, t + dt), p, liftH, _a);
  facePoint(face, u, Math.max(0, t - dt), p, liftH, _b);
  tanT.subVectors(_a, _b).normalize();
  facePoint(face, Math.min(1, u + du), t, p, liftH, _c);
  facePoint(face, Math.max(-1, u - du), t, p, liftH, _d);
  tanU.subVectors(_c, _d).normalize();
  nor.crossVectors(tanU, tanT).normalize();
  if (nor.y < 0) nor.negate();
}

/** 生成一个面的网格（曲面），normalOffset 用于底面（望板） */
function faceGeometry(face, p, liftH, nu, nt, pitch, offset = 0, flip = false) {
  const pos = [], nor = [], uv = [], idx = [];
  const P = new V(), tT = new V(), tU = new V(), N = new V();
  const slope = Math.hypot(face.run * face.tMax, riseOf(face.tMax, p.H, p.a));
  for (let j = 0; j <= nt; j++) {
    const t = (j / nt) * face.tMax;
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      faceFrame(face, u, t, p, liftH, P, tT, tU, N);
      P.addScaledVector(N, offset);
      pos.push(P.x, P.y, P.z);
      nor.push(N.x * (flip ? -1 : 1), N.y * (flip ? -1 : 1), N.z * (flip ? -1 : 1));
      const hx = hxOf(face, t);
      uv.push(u * hx / pitch, (t / face.tMax) * slope / (pitch * 4));
    }
  }
  for (let j = 0; j < nt; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // 校正朝向：平均法线若与几何朝向不符则翻转索引
  g.computeVertexNormals();
  const n = g.attributes.normal.array;
  let sy = 0; for (let i = 1; i < n.length; i += 3) sy += n[i];
  if ((sy < 0) !== flip) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t2 = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t2; } g.computeVertexNormals(); }
  if (flip) { const nn = g.attributes.normal.array; for (let i = 0; i < nn.length; i++) nn[i] = -nn[i]; }
  return g;
}

/** 筒瓦几何：半圆柱，轴向 +z，半圆在 +y 侧；长度 L，半径 r */
function tubeGeo(r, L) {
  const g = new THREE.CylinderGeometry(r, r * 1.09, L * 1.04, 7, 1, true, 0, Math.PI);
  g.rotateX(Math.PI / 2); // 轴向 → z
  g.rotateZ(Math.PI / 2); // 让半圆朝 +y
  // 端部小封头（瓦口略突出）
  return g;
}

/** 宝顶（攒尖顶尖）：葫芦形鎏金 */
function baodingGeo(s) {
  return lathe([[0, 0], [0.55, 0], [0.55, 0.08], [0.44, 0.12], [0.36, 0.2], [0.36, 0.3], [0.46, 0.36], [0.46, 0.42], [0.3, 0.46], [0.4, 0.62], [0.44, 0.8], [0.4, 0.98], [0.26, 1.12], [0.16, 1.17], [0.2, 1.24], [0.27, 1.36], [0.26, 1.5], [0.16, 1.64], [0.07, 1.74], [0.03, 1.92], [0, 2.0]].map(([r, y]) => [r * s, y * s]), 32);
}

/**
 * 生成屋顶。所有尺寸为檐口（含出檐）的外轮廓：width 沿 x，depth 沿 z。
 * eaveHeight: 檐口（檐椽上皮）高度；ridgeHeight: 脊相对檐口的升高；
 * style: wudian | xieshan | xuanshan | cuanjian；sides: 攒尖边数（4/8）
 * lower: 重檐下檐 { eaveHeight, width, depth, skirt(平面进深) }（doubleEave 时使用）
 */
export function buildRoof(opt, extBuilder = null) {
  const {
    style = 'xieshan', width = 20, depth = 12, eaveHeight = 6, ridgeHeight = 5, overhang = 2,
    doubleEave = false, lower = null, tileColor = 'yellow', sides = 4,
    liftH = null, beasts = 5, ridgeScale = 1, rafters = true, name = 'roof',
  } = opt;
  const group = new THREE.Group();
  group.name = name;
  const b = new PartBuilder();
  const tileMat = opt.tileMat || AM.tile(tileColor);
  const tubeMat = AM.tube(tileColor);
  const ridgeMat = AM.ridge(tileColor);
  const pitch = THREE.MathUtils.clamp(width / 90, 0.26, 0.4); // 瓦垄间距
  const lift = liftH ?? (style === 'xuanshan' ? 0 : THREE.MathUtils.clamp(ridgeHeight * 0.17, 0.25, 1.1));

  // ---- 主屋面 ----
  const main = buildShell({
    style, W: width, D: depth, eaveY: eaveHeight, H: ridgeHeight, sides, lift, pitch, beasts, ridgeScale, rafters, overhang,
    tileMat, tubeMat, ridgeMat, tMax: opt.tMax ?? 1, noMainRidge: !!opt.noMainRidge, tileColor, finial: opt.finial,
  });
  b.merge(main);

  // ---- 重檐下檐（腰檐）：四坡环带 ----
  if (doubleEave && lower) {
    const lw = lower.width, ld = lower.depth, skirt = lower.skirt ?? overhang * 1.9;
    const run = ld / 2;
    const tMax = Math.min(0.95, skirt / run);
    // 下檐坡度：按 skirt 水平进深给出与主屋面相近的坡度
    const H = lower.rise ?? skirt * 0.62 / (0.52 * tMax + 0.48 * tMax * tMax) * 1.0;
    const low = buildShell({
      style: 'wudian', W: lw, D: ld, eaveY: lower.eaveHeight, H, sides: 4, lift: lift * (lower.liftScale ?? 0.85), pitch, beasts: Math.max(3, beasts - 2), ridgeScale: ridgeScale * 0.8,
      rafters, overhang, tileMat, tubeMat, ridgeMat, tMax, tileColor, noMainRidge: true,
    });
    b.merge(low);
  }
  if (extBuilder) { extBuilder.merge(b); return null; }
  b.build(group);
  return group;
}

/** 构造一组坡面（一个完整的屋顶壳体或下檐环带） */
function buildShell(o) {
  const b = new PartBuilder();
  const { style, W, D, eaveY, H, lift, pitch, tileMat, tubeMat, ridgeMat, tMax: shellTMax } = o;
  const p = { eaveY, H, a: 0.52, u0: 0.62 };
  const faces = [];
  let tBreak = 1, Lr = 0;
  if (style === 'cuanjian') {
    const n = o.sides;
    const R = W / 2; // 内切半径（对边距一半）
    const E = 2 * R * Math.tan(Math.PI / n);
    for (let k = 0; k < n; k++) faces.push(makeFace(E, R, R, E / 2, shellTMax, (k * 2 * Math.PI) / n, 1));
  } else {
    if (style === 'xieshan') tBreak = 0.42;
    else if (style === 'xuanshan') tBreak = 0;
    else tBreak = Math.min(1, (W / D) * 0.9); // 庑殿：保证正脊长度为正
    Lr = W - D * tBreak;
    const run = D / 2;
    const K = D / 2;
    // 前后坡：半宽 W/2 - K·t（t ≤ tBreak），之后保持 Lr/2 —— 用分段：K 在 t>tBreak 时为 0
    const tLift = tBreak;
    const front = makeFace(W, D / 2, run, K, shellTMax, 0, tLift);
    const back = makeFace(W, D / 2, run, K, shellTMax, Math.PI, tLift);
    front.tBreak = back.tBreak = tBreak;
    faces.push(front, back);
    if (tBreak > 0) {
      const tSide = Math.min(tBreak, shellTMax);
      faces.push(makeFace(D, W / 2, run, K, tSide, Math.PI / 2, tLift));
      faces.push(makeFace(D, W / 2, run, K, tSide, -Math.PI / 2, tLift));
    }
  }
  // 前后坡在 tBreak 以上半宽恒定：用 hx 钳制实现（覆盖 facePoint 的 E/2-K·t）
  for (const f of faces) if (f.tBreak !== undefined && f.tBreak < 1) {
    f.K0 = f.K;
    f.hxMin = f.E / 2 - f.K * f.tBreak;
  }

  // 起翘沿坡向的衰减长度 = 檐椽长度（使直椽与曲面一致）
  const rafterLen = (o.overhang || 1.5) + 1.2;
  for (const f of faces) if (f.tLift > 0) f.tLift = Math.min(f.tLift, rafterLen / f.run);
  const nuOf = (f) => Math.max(10, Math.round(f.E / 0.9));
  const nt = 16;
  // 屋面 + 望板
  for (const f of faces) {
    b.add(faceGeometry(f, p, lift, nuOf(f), nt, pitch, 0, false), tileMat);
    b.add(faceGeometry(f, p, lift, Math.max(6, nuOf(f) >> 1), 8, pitch, -0.12, true), AM.board());
  }
  // 筒瓦、瓦当、滴水
  const tubeL = pitch * 2.2, r = pitch * 0.26;
  const tube = tubeGeo(r, tubeL);
  const wr = r * 1.18; // 瓦当：圆形，联珠边与中心凸纹
  const wadang = lathe([[0, 0.030], [wr * 0.22, 0.026], [wr * 0.30, 0.010], [wr * 0.46, 0.012], [wr * 0.56, 0.024], [wr * 0.66, 0.010], [wr * 0.80, 0.010], [wr * 0.86, 0.030], [wr, 0.026], [wr, -0.05]], 14); wadang.rotateX(-Math.PI / 2);
  const dsh = new THREE.Shape(); { const q = pitch * 0.5; dsh.moveTo(-q, 0); dsh.quadraticCurveTo(0, -q * 0.35, q, 0); dsh.quadraticCurveTo(q * 0.92, -q * 0.55, q * 0.45, -q * 0.72); dsh.quadraticCurveTo(q * 0.12, -q * 0.85, 0, -q * 1.15); dsh.quadraticCurveTo(-q * 0.12, -q * 0.85, -q * 0.45, -q * 0.72); dsh.quadraticCurveTo(-q * 0.92, -q * 0.55, -q, 0); }
  const dishui = new THREE.ExtrudeGeometry(dsh, { depth: 0.02, bevelEnabled: false, curveSegments: 5 }); dishui.rotateY(Math.PI);
  const tubes = [], wds = [], dss = [], rafterMs = [], feiMs = [];
  const P = new V(), tT = new V(), tU = new V(), N = new V(), side = new V();
  const M = new THREE.Matrix4();
  const basis = (pos, nrm, dirUp) => { // dirUp: 沿坡向上的切向；构造 local z=向上坡，y=法线
    side.crossVectors(nrm, dirUp).normalize();
    M.makeBasis(side, nrm, dirUp).setPosition(pos);
    return M.clone();
  };
  const rafterGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 7); // 单位长，沿 y；实例时缩放
  rafterGeo.rotateX(-Math.PI / 2); // 轴向 → +z
  rafterGeo.translate(0, 0, 0.5);
  const feiGeo = new THREE.BoxGeometry(0.09, 0.09, 1); feiGeo.translate(0, 0, 0.5);
  const fasciaPts = [];
  for (const f of faces) {
    const hx0 = f.E / 2;
    const nCol = Math.floor((hx0 - pitch * 0.5) / pitch);
    const edgePts = [];
    for (let i = -nCol; i <= nCol; i++) {
      const x = i * pitch;
      const u = x / hx0;
      // 沿坡向上逐段放置筒瓦
      let t = 0, acc = 0;
      faceFrame(f, u, 0, p, lift, P, tT, tU, N);
      // 瓦当：檐口端
      {
        const m = basis(P.clone().addScaledVector(N, r * 0.9).addScaledVector(tT, -0.01), N, tT);
        wds.push(m);
        if (i < nCol) {
          faceFrame(f, (x + pitch / 2) / hx0, 0, p, lift, P, tT, tU, N);
          dss.push(basis(P.clone().addScaledVector(N, 0.01).addScaledVector(tT, 0.0), N, tT));
        }
      }
      let prevT = 0;
      const maxT = f.tMax;
      let guard = 0;
      while (t < maxT && guard++ < 400) {
        // 推进一个瓦长
        acc = 0; const tStart = t;
        while (acc < tubeL && t < maxT) {
          facePoint(f, u, t, p, lift, _a); t = Math.min(maxT, t + 0.01); facePoint(f, u, t, p, lift, _b); acc += _a.distanceTo(_b);
        }
        const tMid = (tStart + t) / 2;
        const hxEnd = hxOf(f, t);
        if (Math.abs(x) > hxEnd - r) break; // 超出坡面边缘（戗脊覆盖处）
        const uMid = x / hxOf(f, tMid);
        faceFrame(f, uMid, tMid, p, lift, P, tT, tU, N);
        tubes.push(basis(P.clone().addScaledVector(N, r * 0.55), N, tT));
        prevT = t;
      }
      void prevT;
    }
    // 檐口连檐（沿檐口曲线）
    const nE = Math.max(16, Math.round(f.E / 0.5));
    for (let i = 0; i <= nE; i++) {
      const u = (i / nE) * 2 - 1;
      faceFrame(f, u, 0, p, lift, P, tT, tU, N);
      edgePts.push(P.clone().addScaledVector(N, -0.1).addScaledVector(tT, 0.02));
    }
    fasciaPts.push(edgePts);
    // 椽子与飞椽：沿檐口均布；翼角处椽子呈扇形
    if (o.rafters) {
      const nR = Math.floor(f.E / (pitch * 1.25));
      for (let i = 0; i <= nR; i++) {
        const u = (i / nR) * 2 - 1;
        // 位置取起翘后的檐口点，方向取未起翘的基本坡向（椽子是直的，靠角梁垫高，而非随曲面下折）
        faceFrame(f, u, 0, p, lift, P, tT, tU, N);
        // 椽方向：从起翘后的檐口点指向衰减终点（该处无起翘），与屋面一致；
        // 翼角处终点随戗脊线内收（扇形排列，最外一根与角梁平行）
        const tL = f.tLift > 0 ? Math.min(f.tMax, f.tLift) : Math.min(f.tMax, rafterLen / f.run);
        const au = Math.abs(u);
        const g = au > 0.72 ? ((au - 0.72) / 0.28) ** 1.5 : 0;
        const x0 = u * hxOf(f, 0);
        const xEnd = x0 - Math.sign(u) * (hxOf(f, 0) - hxOf(f, tL)) * g;
        const uEnd = THREE.MathUtils.clamp(xEnd / Math.max(1e-3, hxOf(f, tL)), -1, 1);
        facePoint(f, uEnd, tL, p, lift, _c);
        const dir = _c.clone().sub(P).normalize();
        // 檐椽：椽头退在飞椽之后，位于飞椽下方
        const base = P.clone().addScaledVector(N, -0.3).addScaledVector(dir, 0.45);
        const m = basis(base, N, dir);
        m.scale(new V(1, 1, rafterLen));
        rafterMs.push(m);
        // 飞椽：椽头略在瓦口之内，向内下压（即外端上翘）
        const dirF = dir.clone().addScaledVector(N, -0.16).normalize();
        const mf = basis(P.clone().addScaledVector(N, -0.17).addScaledVector(dirF, -0.06), N, dirF);
        mf.scale(new V(1, 1, 1.6));
        feiMs.push(mf);
      }
    }
  }
  b.inst(tube, tubeMat, tubes);
  b.inst(wadang, tubeMat, wds);
  b.inst(dishui, tubeMat, dss);
  if (rafterMs.length) { b.inst(rafterGeo, AM.rafter(), rafterMs); b.inst(feiGeo, AM.rafter(), feiMs); const cap = new THREE.BoxGeometry(0.094, 0.094, 0.012); b.inst(cap, AM.rafterEnd(), feiMs.map((q) => { const e = q.clone(); e.scale(new V(1, 1, 1 / 1.6)); return e; })); const cap2 = new THREE.CylinderGeometry(0.057, 0.057, 0.012, 10); cap2.rotateX(Math.PI / 2); b.inst(cap2, AM.rafterEnd(), rafterMs.map((q) => { const e = q.clone(); e.scale(new V(1, 1, 1 / rafterLen)); return e; })); }
  for (const pts of fasciaPts) b.add(sweepRect(pts, 0.1, 0.22), AM.redWood());

  // ---- 脊 ----
  const rs = (o.ridgeScale || 1) * THREE.MathUtils.clamp(W / 30, 0.6, 1.3);
  const ridgeH = 0.95 * rs, ridgeW = 0.42 * rs, hipH = 0.46 * rs;
  const topY = eaveY + riseOf(1, H, p.a);
  const color = o.tileColor || 'yellow', beastM = AM.beast(color);
  // 正脊截面：当沟、压当条、群色条、通脊（内收）、盖瓦；竖脊较简
  const MAIN = [[-0.36, 0], [0.36, 0], [0.36, 0.10], [0.27, 0.14], [0.27, 0.21], [0.33, 0.24], [0.33, 0.29], [0.20, 0.34], [0.17, 0.42], [0.17, 0.74], [0.20, 0.80], [0.27, 0.83], [0.27, 0.88], [0.18, 0.91], [0.13, 0.98], [0, 1.02], [-0.13, 0.98], [-0.18, 0.91], [-0.27, 0.88], [-0.27, 0.83], [-0.20, 0.80], [-0.17, 0.74], [-0.17, 0.42], [-0.20, 0.34], [-0.33, 0.29], [-0.33, 0.24], [-0.27, 0.21], [-0.27, 0.14], [-0.36, 0.10]];
  const HIP = [[-0.36, -0.1], [0.36, -0.1], [0.36, 0.18], [0.24, 0.24], [0.24, 0.52], [0.34, 0.58], [0.34, 0.66], [0.22, 0.72], [0.14, 0.92], [0, 0.98], [-0.14, 0.92], [-0.22, 0.72], [-0.34, 0.66], [-0.34, 0.58], [-0.24, 0.52], [-0.24, 0.24], [-0.36, 0.18]];
  const scl = (pr, k) => pr.map(([x, y]) => [x * k, y * k]);
  const figures = (pts) => { // 仙人走兽 + 垂兽（pts 自檐口向上）
    const n = o.beasts || 0; if (!n) return; const list = ['beast_xianren', 'beast_dragon', 'beast_phoenix', 'beast_lion', 'beast_tianma', 'beast_haima', 'beast_suanni', 'beast_dragon', 'beast_lion', 'beast_phoenix'];
    const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1])); const at = (d) => { d = Math.max(0, Math.min(L[L.length - 1], d)); let i = 1; while (i < L.length - 1 && L[i] < d) i++; return new V().lerpVectors(pts[i - 1], pts[i], (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1])); };
    const s = 0.62 * rs, gap = s * 0.78; for (let i = 0; i <= n; i++) { const d = 0.22 * s + i * gap, q = at(d), dn = at(Math.max(0, d - 0.3)).sub(at(d + 0.3)).normalize(); const f = new V(dn.x, dn.y * 0.45, dn.z); const id = list[i % list.length]; q.y += hipH * 0.90; put(id, frameMat(q, f, s * (i ? 0.92 : 1))); }
    const d = 0.22 * s + (n + 1.35) * gap, q = at(d), dn = at(d - 0.3).sub(at(d + 0.3)).normalize(); q.y += hipH * 0.72; put('chuishou', frameMat(q, new V(dn.x, dn.y * 0.6, dn.z), s * 1.55));
  };
  const put = (id, mt) => { const g = BEASTS[id] || BEASTS.beast_lion; if (g) b.inst(g, beastM, [mt]); };
  const hip = (pts, k = 1) => b.add(sweepProfile(pts, scl(HIP, hipH * k)), ridgeMat);
  if (style === 'cuanjian') {
    for (const f of faces) {
      const pts = []; for (let j = 0; j <= 18; j++) { const t = (j / 18) * Math.min(0.975, f.tMax); facePoint(f, 1, t, p, lift, _a); pts.push(_a.clone()); }
      hip(pts); figures(pts);
    }
    if (!o.noMainRidge) b.add(baodingGeo(rs * (o.finial || 1.6)).translate(0, topY - 0.15, 0), AM.gold());
  } else {
    if (!o.noMainRidge) {
      const half = Lr / 2 - ridgeH * 0.18; b.add(sweepProfile([new V(-half, topY - 0.1, 0), new V(0, topY - 0.1, 0), new V(half, topY - 0.1, 0)], scl(MAIN, ridgeH)), ridgeMat);
      // 通脊浮雕：等距团花
      const nb = Math.round(half * 2 / (ridgeH * 1.05)), boss = lathe([[0, 0.05], [0.05, 0.045], [0.08, 0.02], [0.13, 0.035], [0.17, 0.0]].map(([a, y]) => [a * ridgeH, y * ridgeH]), 10).rotateX(Math.PI / 2), ms = [];
      for (let i = 0; i < nb; i++) for (const s of [1, -1]) ms.push(new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(-half + (i + 0.5) * (2 * half / nb), topY - 0.1 + ridgeH * 0.58, s * ridgeH * 0.168)); b.inst(boss, ridgeMat, ms);
      const cs = ridgeH * 2.35; for (const s of [-1, 1]) { const q = new V(s * (Lr / 2 + cs * 0.10), topY - 0.12, 0); if (BEASTS.chiwen) b.inst(BEASTS.chiwen, beastM, [new THREE.Matrix4().makeRotationY(s < 0 ? 0 : Math.PI).scale(new V(cs, cs, cs)).setPosition(q)]); }
    }
    const [front, back] = faces;
    for (const f of [front, back]) for (const sgn of [-1, 1]) {
      const pts = [], tEnd = Math.min(f.tMax, 0.985), n = 26; for (let j = 0; j <= n; j++) { facePoint(f, sgn, (j / n) * tEnd, p, lift, _a); pts.push(_a.clone()); }
      if (style === 'xuanshan') { hip(pts, 0.7); b.add(sweepRect(pts.map((q) => q.clone().add(new V(0, -0.22, 0))), 0.06, 0.42), AM.redWood()); continue; }
      if (style === 'xieshan' && f.tMax >= 1) { const nb = Math.round(tBreak * n / tEnd); hip(pts.slice(0, nb + 1)); hip(pts.slice(nb)); figures(pts.slice(0, nb + 1)); const q = pts[nb].clone(), dn = pts[nb].clone().sub(pts[nb + 3]).normalize(); q.y += hipH * 0.6; put('chuishou', frameMat(q, new V(dn.x, dn.y * 0.5, dn.z), rs * 1.0)); }
      else { hip(pts); figures(pts); }
    }
    if (style === 'xieshan' && shellTMax >= 1) for (const sgn of [-1, 1]) { // 山花 + 博风 + 金钱绶带
      const x = sgn * (Lr / 2 - 0.14), n = 14, edge = []; facePoint(front, 1, tBreak, p, lift, _a); const yb = _a.y - 0.3, zb = _a.z;
      for (let j = 0; j <= n; j++) { facePoint(front, 1, tBreak + (1 - tBreak) * (j / n), p, lift, _a); edge.push([_a.z, _a.y - 0.05]); }
      const sh = new THREE.Shape(); sh.moveTo(zb, yb); edge.forEach(([z, y]) => sh.lineTo(z, y)); [...edge].reverse().slice(1).forEach(([z, y]) => sh.lineTo(-z, y)); sh.lineTo(-zb, yb); sh.closePath();
      const g = new THREE.ShapeGeometry(sh); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2); g.rotateY(sgn > 0 ? Math.PI / 2 : -Math.PI / 2); g.translate(x, 0, 0); b.add(g, AM.redWall()); b.add(g.clone().translate(-sgn * 0.05, 0, 0), AM.board());
      const E3 = (o2) => [...edge.map(([z, y]) => new V(x + sgn * o2, y - 0.18, z)), ...[...edge].reverse().slice(1).map(([z, y]) => new V(x + sgn * o2, y - 0.18, -z))]; const e3 = E3(0.10), mid = edge.length - 1;
      b.add(sweepRect(e3.slice(0, mid + 1), 0.09, 0.52), AM.redWood()); b.add(sweepRect(e3.slice(mid), 0.09, 0.52), AM.redWood());
      const nail = new THREE.SphereGeometry(0.045, 8, 6), nm = []; for (let i = 1; i < e3.length - 1; i += 2) for (let k = 0; k < 6; k++) { const a = k * 1.047; nm.push(new THREE.Matrix4().setPosition(e3[i].x + sgn * 0.05, e3[i].y + Math.sin(a) * 0.12, e3[i].z + Math.cos(a) * 0.12)); } b.inst(nail, AM.gold(), nm);
      const hh = topY - yb;
      for (const [y, z, r2] of [[yb + hh * 0.50, 0, hh * 0.10], [yb + hh * 0.24, -hh * 0.42, hh * 0.085], [yb + hh * 0.24, hh * 0.42, hh * 0.085], [yb + hh * 0.22, 0, hh * 0.085]]) { b.add(new THREE.TorusGeometry(r2, r2 * 0.22, 8, 28).rotateY(Math.PI / 2), AM.gold(), new THREE.Matrix4().setPosition(x + sgn * 0.03, y, z)); b.add(new THREE.TorusGeometry(r2 * 0.45, r2 * 0.16, 6, 4).rotateY(Math.PI / 2), AM.gold(), new THREE.Matrix4().setPosition(x + sgn * 0.03, y, z)); for (const q of [-1, 1]) b.add(sweepRect([new V(x + sgn * 0.03, y - r2, z), new V(x + sgn * 0.03, y - r2 * 1.8, z + q * r2 * 0.9), new V(x + sgn * 0.03, y - r2 * 2.5, z + q * r2 * 0.5), new V(x + sgn * 0.03, y - r2 * 3.1, z + q * r2 * 1.1)], 0.035, r2 * 0.26), AM.gold()); }
    }
  }
  return b;
}

/** 面在 t 处的半宽：歇山前后坡在 tBreak 以上保持常量（山花边缘） */
function hxOf(f, t) {
  const hx = f.E / 2 - f.K * t;
  return f.hxMin !== undefined ? Math.max(hx, f.hxMin) : hx;
}

export { riseOf };
