// 清式斗拱（以斗口为模数）：坐斗、翘、昂、蚂蚱头、正心/外拽/厢拱、三才升、拽枋。拱端卷杀、棱边倒角描金。
import * as THREE from 'three';
import { mergeGeometries } from './util.js';
const PAL = { blue: 0x1d3f6b, green: 0x1c5a46, edge: 0xb59a68, gold: 0xd9a441, red: 0x74190e };
const lin = (h) => new THREE.Color(h);
const cache = new Map();

/** 倒角挤出并按面着色：斜棱为描边色 */
function arm(shape, width, col, bevel = 0.09, endCol = null) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 4 }); g.translate(0, 0, -(width - bevel * 2) / 2);
  const p = g.attributes.position, n = p.count, c = new Float32Array(n * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), base = lin(col), ed = lin(PAL.edge), ec = lin(endCol ?? col);
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a); b.cross(d).normalize(); const z = Math.abs(b.z); const q = z > 0.2 && z < 0.95 ? ed : Math.abs(b.x) > 0.8 ? ec : base; for (let k = 0; k < 3; k++) { c[(i + k) * 3] = q.r; c[(i + k) * 3 + 1] = q.g; c[(i + k) * 3 + 2] = q.b; } }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g;
}
const gongShape = (L, h) => { const s = new THREE.Shape(), l = L / 2, r = Math.min(2.2, L * 0.24); s.moveTo(-l, h); s.lineTo(-l, h * 0.52); s.lineTo(-l + r * 0.12, h * 0.30); s.lineTo(-l + r * 0.36, h * 0.12); s.lineTo(-l + r * 0.72, 0.02); s.lineTo(-l + r, 0); s.lineTo(l - r, 0); s.lineTo(l - r * 0.72, 0.02); s.lineTo(l - r * 0.36, h * 0.12); s.lineTo(l - r * 0.12, h * 0.30); s.lineTo(l, h * 0.52); s.lineTo(l, h); s.closePath(); return s; };
/** 昂：外端下垂如喙 */
const angShape = (zi, zo, h, drop) => { const s = new THREE.Shape(); s.moveTo(-zi, h); s.lineTo(-zi, 0); s.lineTo(zo * 0.55, 0); s.quadraticCurveTo(zo * 0.9, -0.1, zo + 1.0, -drop * 0.75); s.lineTo(zo + 2.5, -drop - 0.5); s.lineTo(zo + 2.9, -drop + 0.2); s.lineTo(zo + 2.5, -drop * 0.35 + 0.3); s.quadraticCurveTo(zo + 1.2, h * 0.75, zo - 0.2, h); s.closePath(); return s; };
/** 蚂蚱头 */
const mazha = (zi, zo, h) => { const s = new THREE.Shape(); s.moveTo(-zi, h); s.lineTo(-zi, 0); s.lineTo(zo + 0.4, 0); s.lineTo(zo + 1.7, h * 0.30); s.lineTo(zo + 2.5, h * 0.55); s.lineTo(zo + 2.1, h * 0.98); s.lineTo(zo + 1.3, h * 0.80); s.lineTo(zo + 0.6, h); s.closePath(); return s; };
function dou(w, h, x, y, z, col) { // 斗：耳、腰、欹（内凹）
  const pr = [[0.5, 0], [0.545, 0.10], [0.60, 0.22], [0.70, 0.36], [0.707, 0.40], [0.707, 1.0]].map(([r, t]) => new THREE.Vector2(r * w, t * h)); pr.push(new THREE.Vector2(0.001, h)); let g = new THREE.LatheGeometry(pr, 4); g.rotateY(Math.PI / 4); g.translate(x, y, z); g = g.toNonIndexed(); g.computeVertexNormals(); g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = new Float32Array(n * 3), q = lin(col), e = lin(PAL.edge), P = g.attributes.position; for (let i = 0; i < n; i += 3) { const yy = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3 - y; const u = yy > h * 0.36 && yy < h * 0.40 ? e : q; for (let k = 0; k < 3; k++) { c[(i + k) * 3] = u.r; c[(i + k) * 3 + 1] = u.g; c[(i + k) * 3 + 2] = u.b; } } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const bar = (L, h, w, y, z, col) => arm((() => { const s = new THREE.Shape(); s.moveTo(-L / 2, 0); s.lineTo(L / 2, 0); s.lineTo(L / 2, h); s.lineTo(-L / 2, h); s.closePath(); return s; })(), w, col, 0.08).translate(0, y, z);

/**
 * 归一化：底面 y=0、总高 1、外向 +z。tiers 2 三踩单昂 / 3 五踩单翘单昂 / 4 七踩单翘重昂。variant 0/1 青绿对调。
 * userData.out：外拽距离（挑檐桁位置）；userData.k：斗口
 */
export function dougongGeometry({ tiers = 2, variant = 0, bars = true } = {}) {
  const key = `${tiers}|${variant}|${bars}`; if (cache.has(key)) return cache.get(key);
  const A = variant ? PAL.green : PAL.blue, B = variant ? PAL.blue : PAL.green, L = [], steps = tiers - 1, W = 1.05;
  const zarm = (sh, y) => L.push(arm(sh, W, A).rotateY(-Math.PI / 2).translate(0, y, 0)); // 形状 x → 世界 +z
  const xarm = (len, h, y, z, c = A) => { L.push(arm(gongShape(len, h), W, c).translate(0, y, z)); for (const s of [-1, 1]) L.push(dou(1.32, 1.0, s * (len / 2 - 0.62), y + h - 0.05, z, B)); };
  L.push(dou(3.1, 2.1, 0, 0, 0, B)); let y = 1.25;
  xarm(6.2, 1.9, y, 0); const chi = (i) => { L.push(dou(1.5, 1.0, 0, y + 1.85, i * 3, B)); L.push(dou(1.4, 1.0, 0, y + 1.85, -i * 3, B)); };
  // 逐跳
  for (let i = 1; i <= steps; i++) {
    const zo = i * 3; if (i === 1 && steps > 1) zarm(gongShape(zo * 2 + 1.4, 1.95), y); else zarm(angShape(zo + 0.7, zo + 0.7, 1.95, 1.7), y); chi(i);
    y += 2.0; if (i === 1) xarm(9.2, 1.9, y, 0); for (let j = 1; j < i; j++) { xarm(9.2, 1.45, y + 0.4, j * 3); xarm(9.2, 1.45, y + 0.4, -j * 3); } for (const s of [1, -1]) xarm(i === steps ? 7.2 : 6.2, 1.45, y + 0.4, s * zo);
  }
  zarm(mazha(steps * 3 + 0.7, steps * 3, 1.95), y); y += 2.0;
  if (bars) { L.push(bar(12.1, 1.9, 1.0, y - 0.15, 0, A)); for (let j = 1; j <= steps; j++) { L.push(bar(12.1, 1.5, 0.9, y, j * 3, j === steps ? B : A)); L.push(bar(12.1, 1.5, 0.9, y, -j * 3, A)); } }
  zarm(gongShape(steps * 6 + 1.2, 1.5), y); y += 1.6;
  const g = mergeGeometries(L.map((q) => (q.index ? q.toNonIndexed() : q)), false); g.scale(1 / y, 1 / y, 1 / y);
  const nn = g.attributes.position.count; g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nn * 2), 2)); g.computeBoundingBox(); g.boundingBox.min.y = 0; g.boundingBox.max.y = 1; g.computeBoundingSphere(); g.userData = { out: steps * 3 / y, k: 1 / y, pitch: 11.6 / y };
  cache.set(key, g); return g;
}
