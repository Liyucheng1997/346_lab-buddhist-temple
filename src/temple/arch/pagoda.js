// 八角七层楼阁式木塔：副阶、柱额、斗拱、腰檐、平座勾栏、风铃、塔刹（覆钵·相轮·华盖·宝珠）
import * as THREE from 'three';
import { PartBuilder, box, lathe, mat4, sweepRect } from './util.js';
import { AM } from './materials.js';
import { buildRoof } from './roof.js';
import { dougongGeometry } from './dougong.js';
import { doorLeaf, lanterns } from './hall.js';
import { balustrade, stairs } from './stonework.js';
const V = THREE.Vector3, T8 = Math.tan(Math.PI / 8);

export function buildPagoda({ storeys = 7, r0 = 8.8, tileColor = 'grey' } = {}) {
  const g = new THREE.Group(); g.name = '佛塔'; const b = new PartBuilder(), red = AM.redWood(); const F = (k, r, y) => mat4(Math.sin(k * Math.PI / 4) * r, y, Math.cos(k * Math.PI / 4) * r, 0, k * Math.PI / 4, 0);
  const oct = (r, h, m, y, r2 = r) => { const q = new THREE.CylinderGeometry(r2 / Math.cos(Math.PI / 8), r / Math.cos(Math.PI / 8), h, 8, 1); q.rotateY(Math.PI / 8); b.add(q.toNonIndexed(), m, mat4(0, y + h / 2, 0)); };
  // 台基两层
  oct(r0 + 6.2, 1.1, AM.marble(), 0); oct(r0 + 6.32, 0.14, AM.marble(), 1.0); oct(r0 + 3.4, 0.9, AM.marble(), 1.1); oct(r0 + 3.5, 0.12, AM.marble(), 1.94); const R1 = r0 + 5.9, h1 = 1.14; for (let k = 0; k < 8; k++) { const s = R1 * T8, m = F(k, R1, h1), a = new V(-s, 0, 0).applyMatrix4(m), c = new V(s, 0, 0).applyMatrix4(m), q = 1.75 / s; balustrade(b, a, c, { gaps: k % 2 ? [] : [[0.5 - q / 2, 0.5 + q / 2]], posts: [1, 0], chishou: -1 }); }
  for (const k of [0, 2, 4, 6]) { stairs(b, { ...pos(k, r0 + 6.2), h: 1.1, w: 2.9, rot: k * Math.PI / 4, rail: true }); stairs(b, { ...pos(k, r0 + 3.4), y0: 1.1, h: 0.9, w: 2.9, rot: k * Math.PI / 4 }); } function pos(k, r) { return { x: Math.sin(k * Math.PI / 4) * r, z: Math.cos(k * Math.PI / 4) * r }; }
  let y = 2.0; const bells = [], lan = [];
  for (let i = 0; i < storeys; i++) {
    const r = r0 - i * 0.66, hw = 3.7 - i * 0.13, d = 0.46 - i * 0.022, s = 2 * r * T8, beam = 0.52, H = 0.98 - i * 0.03, cols = [], G = [dougongGeometry({ tiers: 3, variant: i % 2 }), dougongGeometry({ tiers: 3, variant: 1 - i % 2 })], M = [[], []], cor = [];
    const cg = new THREE.CylinderGeometry(d * 0.45, d * 0.5, 1, 18); cg.translate(0, 0.5, 0); oct(r - 0.45, hw + 1.4, AM.redWall(), y); // 塔心
    for (let k = 0; k < 8; k++) {
      const m = F(k, r, y), L = (x, yy, z = 0, ry = 0) => m.clone().multiply(mat4(x, yy, z, 0, ry, 0)); cols.push(m.clone().multiply(mat4(-s / 2, 0, 0, 0, 0, 0, 1, hw, 1))); const w3 = s * 0.40, c1 = w3 / 2; for (const q of [-1, 1]) cols.push(m.clone().multiply(mat4(q * c1, 0, 0, 0, 0, 0, 0.86, hw, 0.86)));
      b.add(box(s, beam, d * 0.8), AM.caihua(i % 2 ? 'xuanzi' : 'hexi'), L(0, hw - beam / 2)); b.add(box(s + d, 0.14, d * 1.3), AM.rafter(), L(0, hw + 0.07)); b.add(box(s, 0.12, d * 0.6), red, L(0, hw - beam - 0.06)); b.add(box(s, 0.16, d * 0.7), red, L(0, 0.08));
      const lh = hw - beam - 0.30, z = -0.03; if (k % 2 === 0) { const n = 4, lw = (w3 - d) / n; for (let q = 0; q < n; q++) doorLeaf(b, lw - 0.01, lh, L(-w3 / 2 + d / 2 + lw * (q + 0.5), 0.16, z)); } else { b.add(box(w3, lh * 0.36, 0.3), AM.redWall(), L(0, 0.16 + lh * 0.18, z)); b.add(box(w3, 0.1, 0.4), red, L(0, 0.16 + lh * 0.36, z)); const n = 3, lw = (w3 - d) / n; for (let q = 0; q < n; q++) doorLeaf(b, lw - 0.01, lh * 0.60, L(-w3 / 2 + d / 2 + lw * (q + 0.5), 0.2 + lh * 0.38, z), { sill: 0, lat: 'bbj' }); }
      const ws = (s - w3) / 2; for (const q of [-1, 1]) { b.add(box(ws, lh, 0.24), AM.redWall(), L(q * (w3 / 2 + ws / 2), 0.16 + lh / 2, z - 0.05)); }
      const n = Math.max(2, Math.round(s / (G[0].userData.pitch * H))); for (let q = 1; q < n; q++) M[q % 2].push(L(-s / 2 + s * q / n, hw + 0.14).multiply(new THREE.Matrix4().makeScale(H * s / n / (G[0].userData.pitch * H), H, H))); cor.push(mat4(Math.sin((k + 0.5) * Math.PI / 4) * r / Math.cos(Math.PI / 8), y + hw + 0.14, Math.cos((k + 0.5) * Math.PI / 4) * r / Math.cos(Math.PI / 8), 0, (k + 0.5) * Math.PI / 4, 0, H, H, H * 1.12)); b.add(new THREE.PlaneGeometry(s, H), AM.dianban(), L(0, hw + 0.14 + H / 2, d * 0.1));
    }
    b.inst(cg, red, cols); b.inst(G[0], AM.vcolor(), [...M[0]]); b.inst(G[1], AM.vcolor(), M[1]); b.inst(dougongGeometry({ tiers: 3, variant: 0, bars: false }), AM.vcolor(), cor);
    const ov = 2.75 - i * 0.09, eY = y + hw + 0.14 + H + 0.30, Re = r + ov, top = i === storeys - 1, rn = r - 0.66; const cr = Re / Math.cos(Math.PI / 8); for (let k = 0; k < 8; k++) { const a = (k + 0.5) * Math.PI / 4; bells.push([Math.sin(a) * (cr + 0.1), eY + 0.22, Math.cos(a) * (cr + 0.1)]); lan.push([Math.sin(k * Math.PI / 4) * (r + ov * 0.5), eY - 1.3, Math.cos(k * Math.PI / 4) * (r + ov * 0.5), i ? 0.8 : 1.1, 0.8]); }
    if (top) { buildRoof({ style: 'cuanjian', sides: 8, width: Re * 2, depth: Re * 2, eaveHeight: eY, ridgeHeight: Re * 0.72, overhang: ov, tileColor, beasts: 3, liftH: 0.75, ridgeScale: 1.0, noMainRidge: true }, b); finial(b, eY + Re * 0.72 - 0.5); y = eY + Re * 0.72; break; }
    const sk = Re - (rn - 0.1), tm = sk / Re, rise = sk * 0.46; buildRoof({ style: 'cuanjian', sides: 8, width: Re * 2, depth: Re * 2, eaveHeight: eY, ridgeHeight: rise / (0.52 * tm + 0.48 * tm * tm), tMax: tm, overhang: ov, tileColor, beasts: 2, liftH: 0.62, ridgeScale: 0.95, noMainRidge: true }, b);
    // 平座：斗拱承台 + 木勾栏
    const yp = eY + rise - 0.35, rp = rn + 1.02; oct(rn - 0.2, 0.9, AM.redWood(), yp - 0.2); { const Hp = 0.62, Gp = dougongGeometry({ tiers: 2, variant: i % 2 }), sp = 2 * rn * T8, n = Math.max(2, Math.round(sp / (Gp.userData.pitch * Hp))), ms = []; for (let k = 0; k < 8; k++) for (let q = 0; q <= n; q++) ms.push(F(k, rn, yp + 0.05).multiply(mat4(-sp / 2 + sp * q / n, 0, 0, 0, 0, 0, Hp))); b.inst(Gp, AM.vcolor(), ms); }
    const yf = yp + 0.70; oct(rp, 0.16, AM.darkWood(), yf - 0.02); oct(rp + 0.05, 0.10, AM.redWood(), yf + 0.02); const sr = 2 * (rp - 0.1) * T8; for (let k = 0; k < 8; k++) { const m = F(k, rp - 0.1, yf + 0.12), L = (x, yy) => m.clone().multiply(mat4(x, yy, 0)); b.add(box(sr + 0.06, 0.07, 0.09), red, L(0, 0.92)); b.add(box(sr, 0.05, 0.06), red, L(0, 0.66)); b.add(box(sr, 0.06, 0.07), red, L(0, 0.12)); b.add(new THREE.PlaneGeometry(sr, 0.5), AM.lattice('bbj'), L(0, 0.40)); const n = 4; for (let q = 0; q < n; q++) { b.add(box(0.12, 1.02, 0.12), red, L(-sr / 2 + sr * q / n, 0.5)); b.add(new THREE.SphereGeometry(0.075, 12, 8), AM.gold(), L(-sr / 2 + sr * q / n, 1.06)); } }
    y = yf + 0.12;
  }
  // 风铃
  const bell = lathe([[0, 0], [0.04, -0.01], [0.075, -0.06], [0.085, -0.2], [0.11, -0.27], [0.10, -0.27], [0, -0.22]], 12); b.inst(bell, AM.gold(), bells.map(([a, c, e]) => mat4(a, c - 0.45, e, 0, 0, 0, 1.5))); b.inst(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 5), AM.darkBronze(), bells.map(([a, c, e]) => mat4(a, c - 0.3, e))); b.inst(new THREE.PlaneGeometry(0.16, 0.16), AM.gold(), bells.map(([a, c, e]) => mat4(a, c - 1.02, e, 0, a, 0))); lanterns(b, lan);
  b.build(g); g.userData = { top: y + 9 }; return g;
}
/** 塔刹 */
function finial(b, y) { const G = AM.gold(), m = (yy) => mat4(0, y + yy, 0); b.add(lathe([[0, 0], [1.25, 0], [1.25, 0.18], [1.0, 0.26], [0.86, 0.42], [0.98, 0.5], [0.98, 0.62], [1.05, 0.66], [1.12, 1.0], [0.98, 1.42], [0.62, 1.78], [0.4, 1.86], [0.52, 1.94], [0.52, 2.08], [0.2, 2.16], [0.12, 2.4], [0.11, 8.4], [0, 8.4]], 40), G, m(0)); const pet = new THREE.SphereGeometry(0.5, 10, 8), pm = []; for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; pm.push(mat4(Math.sin(a) * 1.02, y + 0.58, Math.cos(a) * 1.02, -0.6, a, 0, 0.44, 0.62, 0.18)); } b.inst(pet, G, pm);
  for (let i = 0; i < 9; i++) { const t = i / 8, r = 0.78 - 0.42 * t + 0.10 * Math.sin(t * 3.14), yy = 2.7 + i * 0.42; b.add(new THREE.TorusGeometry(r, 0.065, 10, 40).rotateX(Math.PI / 2), G, m(yy)); b.add(new THREE.TorusGeometry(r * 0.42, 0.045, 8, 24).rotateX(Math.PI / 2), G, m(yy)); for (let k = 0; k < 6; k++) b.add(box(r * 0.56, 0.05, 0.05), G, mat4(0, y + yy, 0, 0, k * 1.047, 0).multiply(mat4(r * 0.7, 0, 0))); }
  b.add(lathe([[0.1, 0], [0.62, -0.05], [0.66, 0.06], [0.3, 0.3], [0.12, 0.42]], 24), G, m(6.6)); for (let k = 0; k < 8; k++) { const a = k * 0.785; b.add(lathe([[0, 0], [0.05, -0.03], [0.07, -0.16], [0, -0.14]], 8), G, mat4(Math.sin(a) * 0.62, y + 6.5, Math.cos(a) * 0.62)); } b.add(new THREE.TorusGeometry(0.3, 0.05, 8, 30, 4.2).rotateZ(-0.53 + Math.PI), G, m(7.45)); for (const [yy, r] of [[8.0, 0.24], [8.5, 0.30]]) b.add(new THREE.SphereGeometry(r, 24, 16), G, m(yy)); b.add(lathe([[0.18, 0], [0.12, 0.2], [0.05, 0.45], [0, 0.8]], 14), G, m(8.7));
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) * 0.785, p0 = new V(Math.sin(a) * 0.6, y + 6.6, Math.cos(a) * 0.6), p1 = new V(Math.sin(a) * 7.2, y - 2.9, Math.cos(a) * 7.2), q = []; for (let i = 0; i <= 10; i++) { const t = i / 10, v = p0.clone().lerp(p1, t); v.y -= Math.sin(t * 3.14) * 0.9; q.push(v); } b.add(sweepRect(q, 0.035, 0.035), AM.darkBronze()); } }
