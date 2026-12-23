// 小品：大香炉（鼎）、石狮、幡杆、石灯、石碑（赑屃座）、蜡烛台、供桌（五供）
import * as THREE from 'three';
import { PartBuilder, box, lathe, mat4, rectProfile, sweepRect, mergeGeometries, BEASTS } from './util.js';
import { AM } from './materials.js';
import { buildRoof } from './roof.js';

const V = THREE.Vector3;

/** 三层宝鼎香炉：石座、三足鼎、双层六角亭盖、香灰香束 */
export function buildIncenseBurner({ scale: s = 1 } = {}) {
  const g = new THREE.Group(); g.name = '香炉'; const b = new PartBuilder(), Z = AM.bronze(), D = AM.darkBronze(), L = (p, n = 48) => lathe(p.map(([r, y]) => [r * s, y * s]), n), T = (r, t, y, m = D) => b.add(new THREE.TorusGeometry(r * s, t * s, 8, 56).rotateX(Math.PI / 2), m, mat4(0, y * s, 0));
  b.add(rectProfile([[0, 0], [0, 0.12], [0.05, 0.16], [0.12, 0.24], [0.12, 0.42], [0.05, 0.50], [0, 0.54], [0, 0.66]].map(([a, y]) => [a * s, y * s]), 2.9 * s, 2.9 * s, { top: true }), AM.marble()); const y0 = 0.66;
  for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + Math.PI / 2, M = mat4(Math.sin(a) * 0.72 * s, y0 * s, Math.cos(a) * 0.72 * s, 0, a, 0); b.add(L([[0, 0], [0.17, 0], [0.19, 0.05], [0.13, 0.14], [0.10, 0.35], [0.13, 0.62], [0.22, 0.86], [0.20, 1.02], [0, 1.05]], 20), D, M); b.add(new THREE.SphereGeometry(0.2 * s, 18, 12), Z, M.clone().multiply(mat4(0, 0.80 * s, 0.07 * s, 0, 0, 0, 1, 1.05, 1.1))); for (const q of [-1, 1]) { b.add(new THREE.SphereGeometry(0.05 * s, 10, 8), Z, M.clone().multiply(mat4(q * 0.08 * s, 0.88 * s, 0.27 * s))); b.add(new THREE.TorusGeometry(0.07 * s, 0.02 * s, 6, 14, 4), Z, M.clone().multiply(mat4(q * 0.13 * s, 0.98 * s, 0.2 * s))); } }
  const yb = y0 + 0.72; b.add(L([[0, 0], [0.45, 0.02], [0.78, 0.12], [0.98, 0.32], [1.05, 0.56], [1.03, 0.78], [0.96, 0.92], [0.95, 0.98], [1.0, 1.02], [1.12, 1.06], [1.14, 1.16], [1.10, 1.20], [0.98, 1.20], [0.92, 1.10], [0.9, 0.95], [0, 0.95]]), Z, mat4(0, yb * s, 0)); T(1.045, 0.022, yb + 0.40); T(1.05, 0.022, yb + 0.76); T(1.13, 0.03, yb + 1.12, Z);
  { const sp = new THREE.TorusGeometry(0.075 * s, 0.018 * s, 6, 16, 5), m = [], n = 22; for (let i = 0; i < n; i++) { const a = i / n * 6.283; m.push(mat4(Math.sin(a) * 1.05 * s, (yb + 0.58) * s, Math.cos(a) * 1.05 * s, 0, a, i % 2 ? 0 : 3.14)); } b.inst(sp, Z, m); const st = new THREE.SphereGeometry(0.03 * s, 8, 6); b.inst(st, Z, Array.from({ length: 40 }, (_, i) => mat4(Math.sin(i / 40 * 6.283) * 1.0 * s, (yb + 0.99) * s, Math.cos(i / 40 * 6.283) * 1.0 * s))); }
  for (const q of [-1, 1]) { const pts = [[1.0, 1.1], [1.22, 1.2], [1.36, 1.42], [1.30, 1.66], [1.12, 1.72]].map(([x, y]) => new V(q * x * s, (yb + y - 0.2) * s, 0)); b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.06 * s, 10), Z); b.add(new THREE.SphereGeometry(0.09 * s, 12, 10), Z, mat4(q * 1.10 * s, (yb + 1.52) * s, 0)); }
  b.add(new THREE.CircleGeometry(0.93 * s, 40).rotateX(-Math.PI / 2), AM.greyStone(), mat4(0, (yb + 1.06) * s, 0));
  const sm = [], tm = []; let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 90; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * 0.72 * s, l = (0.34 + r() * 0.32) * s, m = mat4(Math.cos(a) * q, (yb + 1.06) * s, Math.sin(a) * q, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3); sm.push(m.clone().multiply(mat4(0, l / 2, 0, 0, 0, 0, 1, l, 1))); tm.push(m.clone().multiply(mat4(0, l, 0))); } b.inst(new THREE.CylinderGeometry(0.008, 0.008, 1, 5), new THREE.MeshStandardMaterial({ color: 0x9a6a2c, roughness: 0.9 }), sm); b.inst(new THREE.SphereGeometry(0.014, 6, 5), AM.ember(), tm);
  // 亭盖两层
  let y = yb + 1.2; for (const [r1, h, R, H] of [[0.82, 0.78, 1.5, 0.52], [0.46, 0.42, 0.98, 0.62]]) { for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 6.283; b.add(new THREE.CylinderGeometry(0.045 * s, 0.05 * s, h * s, 12), Z, mat4(Math.sin(a) * r1 * s, (y + h / 2) * s, Math.cos(a) * r1 * s)); } b.add(new THREE.CylinderGeometry((r1 + 0.09) * s, (r1 + 0.09) * s, 0.09 * s, 6).rotateY(0.5236), Z, mat4(0, (y + h) * s, 0)); const q = new PartBuilder(); buildRoof({ style: 'cuanjian', sides: 6, width: R * 2 * s * 0.9, depth: R * 2 * s * 0.9, eaveHeight: (y + h + 0.08) * s, ridgeHeight: H * s, overhang: 0.3, tileColor: 'green', beasts: 0, rafters: false, ridgeScale: 0.24, liftH: 0.20 * s, noMainRidge: true }, q); for (const [m, l] of [...q.buckets]) for (const G of l) b.add(G, Z); for (const it of q.instances) b.inst(it.geo, Z, it.matrices); y += h + H * 0.86; }
  b.add(L([[0, 0], [0.2, 0], [0.2, 0.05], [0.12, 0.10], [0.2, 0.2], [0.24, 0.34], [0.18, 0.48], [0.09, 0.55], [0.13, 0.62], [0.14, 0.7], [0.06, 0.82], [0, 0.98]], 28), Z, mat4(0, (y - 0.02) * s, 0)); b.build(g); g.userData = { height: (y + 1) * s, ashY: (yb + 1.3) * s }; return g;
}

/** 幡杆：石座 + 高杆 + 顶饰 + 长幡 */
export function buildFlagPole({ height = 14, bannerText = '南无阿弥陀佛' } = {}) {
  const g = new THREE.Group();
  g.name = '幡杆';
  const b = new PartBuilder();
  // 夹杆石
  b.add(rectProfile([[0, 0], [0, 0.4], [0.06, 0.44], [0.06, 0.9], [0, 0.95], [0, 1.0]], 1.2, 0.8), AM.marble());
  b.add(box(0.26, 1.8, 0.2), AM.marble(), mat4(-0.3, 1.4, 0));
  b.add(box(0.26, 1.8, 0.2), AM.marble(), mat4(0.3, 1.4, 0));
  // 杆（收分）
  b.add(new THREE.CylinderGeometry(0.07, 0.13, height, 10), AM.redWood(), mat4(0, height / 2 + 0.6, 0));
  // 铁箍
  for (let i = 1; i < 6; i++) b.add(new THREE.TorusGeometry(0.13 - i * 0.01, 0.02, 5, 12).rotateX(Math.PI / 2), AM.darkBronze(), mat4(0, 0.6 + i * height / 6, 0));
  // 顶饰：宝珠与横杆
  b.add(new THREE.SphereGeometry(0.16, 10, 8), AM.gold(), mat4(0, height + 0.8, 0));
  b.add(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6).rotateZ(Math.PI / 2), AM.darkBronze(), mat4(0, height + 0.3, 0));
  // 长幡（略带波浪的布）
  const bw = 0.95, bh = height * 0.60;
  const cloth = new THREE.PlaneGeometry(bw, bh, 4, 40);
  const pos = cloth.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setZ(i, Math.sin(y * 1.6) * 0.12); }
  cloth.computeVertexNormals();
  b.add(cloth, AM.banner('#b5261c'), mat4(0.66, height + 0.3 - bh / 2, 0));
  void bannerText;
  b.build(g);
  return g;
}

/** 石灯笼 */
export function buildStoneLantern() {
  const g = new THREE.Group(); g.name = '石灯'; const b = new PartBuilder(), st = AM.greyStone(), O = (p, n = 8) => { const q = lathe(p, n).toNonIndexed(); q.computeVertexNormals(); return q; };
  b.add(O([[0, 0], [0.46, 0], [0.46, 0.16], [0.36, 0.2], [0.36, 0.3], [0.2, 0.42], [0, 0.42]]), st); b.add(lathe([[0.17, 0.4], [0.14, 0.5], [0.13, 0.95], [0.165, 0.99], [0.165, 1.07], [0.13, 1.11], [0.135, 1.5], [0.2, 1.6], [0.36, 1.72], [0.38, 1.80], [0.36, 1.86], [0, 1.86]], 20), st); const pet = new THREE.SphereGeometry(0.5, 8, 6), pm = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; pm.push(mat4(Math.sin(a) * 0.27, 1.68, Math.cos(a) * 0.27, 0.7, a, 0, 0.17, 0.24, 0.07)); } b.inst(pet, st, pm);
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.785; b.add(box(0.09, 0.46, 0.09), st, mat4(Math.sin(a) * 0.27, 2.09, Math.cos(a) * 0.27, 0, a, 0)); } b.add(box(0.30, 0.42, 0.30), AM.lantern(), mat4(0, 2.08, 0)); b.add(O([[0, 0], [0.60, 0.10], [0.64, 0.12], [0.62, 0.18], [0.42, 0.26], [0.24, 0.40], [0.12, 0.55], [0, 0.56]], 6), st, mat4(0, 2.28, 0)); b.add(lathe([[0, 0], [0.13, 0], [0.15, 0.05], [0.08, 0.09], [0.12, 0.17], [0.11, 0.25], [0.03, 0.34], [0, 0.37]], 16), st, mat4(0, 2.80, 0)); b.build(g); return g;
}

/** 华表：须弥座、蟠龙石柱、云板、承露盘与望天犼 */
export function buildHuabiao(mirror = 1) {
  const g = new THREE.Group(); g.name = '华表'; const b = new PartBuilder(), st = AM.marble(); if (!BEASTS.loong_column) return g; b.add(rectProfile([[0, 0], [0, 0.10], [0.05, 0.14], [0.12, 0.24], [0.12, 0.44], [0.05, 0.54], [0, 0.58], [0, 0.72]], 1.9, 1.9, { top: true }), st);
  let col = BEASTS.loong_column; if (mirror < 0) { const o = col; col = o.clone(); col.name = o.name + '_m'; for (const k of ['position', 'normal']) { const A = col.attributes[k]; for (let i = 0; i < A.count; i++) A.setX(i, -A.getX(i)); } const I = col.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } col.computeBoundingBox(); col.computeBoundingSphere(); } b.inst(col, AM.carved(), [mat4(0, 0.72, 0)]); const y = 0.72 + 5.6; const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(0.3, 0.02, 0.5, -0.12, 0.8, -0.04); sh.bezierCurveTo(1.1, 0.04, 1.32, 0.16, 1.22, 0.36); sh.bezierCurveTo(1.12, 0.52, 0.94, 0.42, 1.0, 0.30); sh.bezierCurveTo(0.8, 0.5, 0.6, 0.62, 0.42, 0.44); sh.bezierCurveTo(0.3, 0.58, 0.12, 0.56, 0, 0.5); sh.closePath(); let w = new THREE.ExtrudeGeometry(sh, { depth: 0.10, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 14 }); w.translate(0.18, 0, -0.05); { const L = [w.index ? w.toNonIndexed() : w]; for (const q of [-1, 1]) for (const [cx, cy, r, d] of [[0.42, 0.22, 0.17, 1], [0.86, 0.17, 0.13, 1], [1.24, 0.24, 0.10, -1]]) { const pts = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * 8.6, k = r * (1 - i / 36); pts.push(new V(cx + 0.18 * 0 + Math.cos(a) * k, cy + Math.sin(a) * k * d, q * 0.085)); } L.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.026, 6).toNonIndexed()); } w = mergeGeometries(L); } b.add(w, st, mat4(0, y - 1.15, 0)); b.add(w.clone().scale(0.72, 0.8, 1), st, mat4(0, y - 1.10, 0, 0, Math.PI, 0));
  b.add(lathe([[0, 0], [0.36, 0], [0.38, 0.05], [0.32, 0.10], [0.36, 0.18], [0.56, 0.27], [0.60, 0.31], [0.60, 0.40], [0.54, 0.44], [0, 0.44]], 40), st, mat4(0, y - 0.05, 0)); if (BEASTS.beast_suanni) b.inst(BEASTS.beast_suanni, AM.carved(), [mat4(0, y + 0.38, 0, 0, 0, 0, 0.95)]); b.build(g); return g;
}

/** 石碑：赑屃驮碑，蟠螭碑首 */
export function buildStele() {
  const g = new THREE.Group(); g.name = '石碑'; const b = new PartBuilder(), st = AM.greyStone(), y0 = 1.13, bh = 3.0, z = -0.22; if (BEASTS.bixi) b.inst(BEASTS.bixi, AM.carvedGrey(), [mat4()]); else b.add(box(1.7, 1.12, 2.6), st, mat4(0, 0.56, 0));
  b.add(box(1.3, bh, 0.34), st, mat4(0, y0 + bh / 2, z)); for (const s of [1, -1]) b.add(new THREE.PlaneGeometry(1.1, bh - 0.25), AM.carvedText('敕建云顶禅寺碑记夫佛法西来被于震旦名山古刹代有兴修此峰孤绝云海环生松风梵呗昼夜相闻'), mat4(0, y0 + bh / 2, z + s * 0.174, 0, s > 0 ? 0 : Math.PI, 0)); if (BEASTS.beitou) b.inst(BEASTS.beitou, AM.carvedGrey(), [mat4(0, y0 + bh, z)]); else b.add(box(1.5, 0.8, 0.44), st, mat4(0, y0 + bh + 0.4, z)); b.build(g); return g;
}

/** 蜡烛台（高脚铁烛台，带红烛与火焰） */
export function buildCandleStand({ height = 1.4 } = {}) {
  const g = new THREE.Group();
  g.name = '烛台';
  const b = new PartBuilder();
  const iron = AM.darkBronze();
  b.add(lathe([[0, 0], [0.3, 0], [0.3, 0.04], [0.12, 0.1], [0.05, 0.16], [0.05, height - 0.1], [0.14, height - 0.06], [0.14, height], [0.09, height], [0.09, height - 0.04], [0, height - 0.04]], 12), iron);
  b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 10), AM.candle(), mat4(0, height + 0.2, 0));
  b.build(g);
  return g;
}

/** 供桌（红漆带牙板）与五供：香炉 + 二烛台 + 二花瓶 */
export function buildAltarTable({ width = 3.0, depth = 1.0, height = 0.95 } = {}) {
  const g = new THREE.Group();
  g.name = '供桌';
  const b = new PartBuilder();
  const red = AM.redWood(), gold = AM.gold();
  b.add(box(width, 0.08, depth), red, mat4(0, height - 0.04, 0));
  b.add(box(width - 0.1, 0.16, depth - 0.1), red, mat4(0, height - 0.16, 0)); // 束腰/牙板
  b.add(box(width - 0.3, 0.05, 0.02), gold, mat4(0, height - 0.16, depth / 2 - 0.04));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(box(0.12, height - 0.2, 0.12), red, mat4(sx * (width / 2 - 0.12), (height - 0.2) / 2, sz * (depth / 2 - 0.12)));
  // 桌围（前面垂挂的黄布）
  b.add(new THREE.PlaneGeometry(width - 0.2, height - 0.3), AM.brocade('#8a5a14'), mat4(0, (height - 0.3) / 2 + 0.05, depth / 2 - 0.1));
  // 五供
  const yT = height;
  b.add(lathe([[0, 0], [0.12, 0], [0.14, 0.03], [0.1, 0.06], [0.16, 0.12], [0.2, 0.22], [0.18, 0.3], [0.22, 0.33], [0.22, 0.36], [0.17, 0.36], [0, 0.3]], 14), AM.bronze(), mat4(0, yT, 0));
  for (const sx of [-1, 1]) b.add(new THREE.TorusGeometry(0.06, 0.02, 6, 10), AM.bronze(), mat4(sx * 0.2, yT + 0.4, 0, 0, Math.PI / 2, 0));
  for (const sx of [-1, 1]) {
    b.add(lathe([[0, 0], [0.09, 0], [0.09, 0.02], [0.03, 0.05], [0.03, 0.25], [0.06, 0.28], [0.06, 0.3], [0, 0.3]], 10), AM.bronze(), mat4(sx * width * 0.2, yT, 0));
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), AM.candle(), mat4(sx * width * 0.2, yT + 0.41, 0));
    // 花瓶 + 木雕贴金莲花
    const vx = sx * width * 0.36; b.add(lathe([[0, 0], [0.075, 0], [0.085, 0.02], [0.06, 0.05], [0.11, 0.14], [0.115, 0.20], [0.075, 0.29], [0.045, 0.34], [0.075, 0.41], [0, 0.40]], 28), AM.bronze(), mat4(vx, yT, 0));
    const pet = new THREE.SphereGeometry(0.5, 8, 6), pm = []; for (const [fx, fy, fz, k] of [[0, 0.80, 0, 1], [-0.13, 0.66, 0.03, 0.8], [0.13, 0.62, -0.02, 0.8], [0.03, 0.56, 0.09, 0.65]]) { b.add(sweepRect([new V(vx, yT + 0.38, 0), new V(vx + fx * 0.6, yT + (0.38 + fy) / 2, fz * 0.5), new V(vx + fx, yT + fy, fz)], 0.012, 0.012), AM.gold()); for (let r = 0; r < 3; r++) for (let q = 0; q < 8; q++) pm.push(mat4(vx + fx, yT + fy, fz, 0, q * 0.785 + r * 0.39, 0).multiply(mat4(0, 0, 0.008, 0.18 + r * 0.42, 0, 0)).multiply(mat4(0, 0.055 * k, 0, 0, 0, 0, 0.045 * k, 0.115 * k, 0.014))); } b.inst(pet, AM.gold(), pm);
  }
  b.build(g);
  g.userData = { top: height };
  return g;
}

void V;
