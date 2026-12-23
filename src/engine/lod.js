// 细节分级：高模瑞兽按投影大小换成顶点聚类简模；实例化小件（瓦、椽、门钉…）小于阈值像素时隐藏。
// 重绘阴影的那一帧全部恢复可见。
import * as THREE from 'three';

const lodCache = new WeakMap();
/** 顶点聚类简化：把顶点归入网格单元取平均，剔除退化三角形 */
export function cluster(geo, res) {
  geo.computeBoundingBox(); const b = geo.boundingBox, s = b.getSize(new THREE.Vector3()), h = Math.max(s.x, s.y, s.z) / res, P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, I = geo.index.array, map = new Map(), id = new Uint32Array(P.count), acc = [];
  const nx = Math.ceil(s.x / h) + 1, ny = Math.ceil(s.y / h) + 1; for (let i = 0; i < P.count; i++) { const k = Math.floor((P.getX(i) - b.min.x) / h) + nx * (Math.floor((P.getY(i) - b.min.y) / h) + ny * Math.floor((P.getZ(i) - b.min.z) / h)); let j = map.get(k); if (j === undefined) { j = acc.length / 9; map.set(k, j); acc.push(0, 0, 0, 0, 0, 0, 0, 0, 0); } id[i] = j; const o = j * 9; acc[o] += P.getX(i); acc[o + 1] += P.getY(i); acc[o + 2] += P.getZ(i); acc[o + 3] += N.getX(i); acc[o + 4] += N.getY(i); acc[o + 5] += N.getZ(i); acc[o + 6] += C ? C.getX(i) : 1; acc[o + 7]++; }
  const n = acc.length / 9, p = new Float32Array(n * 3), q = new Float32Array(n * 3), c = new Float32Array(n * 3); for (let j = 0; j < n; j++) { const o = j * 9, w = acc[o + 7], l = Math.hypot(acc[o + 3], acc[o + 4], acc[o + 5]) || 1; for (let k = 0; k < 3; k++) { p[j * 3 + k] = acc[o + k] / w; q[j * 3 + k] = acc[o + 3 + k] / l; c[j * 3 + k] = acc[o + 6] / w; } }
  const idx = []; for (let i = 0; i < I.length; i += 3) { const a = id[I[i]], d = id[I[i + 1]], e = id[I[i + 2]]; if (a !== d && d !== e && a !== e) idx.push(a, d, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setIndex(idx); g.boundingBox = b.clone(); g.boundingSphere = geo.boundingSphere?.clone() ?? null; g.name = geo.name; return g;
}
const lodsOf = (g) => { if (!lodCache.has(g)) lodCache.set(g, [g, cluster(g, 46), cluster(g, 18)]); return lodCache.get(g); };

export class DetailCull {
  constructor(root) {
    this.items = []; root.updateMatrixWorld(true); const m = new THREE.Matrix4(), s = new THREE.Vector3();
    root.traverse((o) => {
      if (!o.isMesh || !o.frustumCulled) return; const G = o.geometry, tri = (G.index?.count ?? G.attributes.position.count) / 3, heavy = !!G.index && !!G.name && tri > 4000; if (!heavy && (!o.isInstancedMesh || o.count < 8)) return; if (!G.boundingSphere) G.computeBoundingSphere();
      if (o.isInstancedMesh) { o.computeBoundingSphere(); o.getMatrixAt(0, m); s.setFromMatrixScale(m); } else s.setFromMatrixScale(o.matrixWorld); const c = (o.isInstancedMesh ? o.boundingSphere : G.boundingSphere).clone().applyMatrix4(o.matrixWorld);
      this.items.push({ o, c: c.center, r: o.isInstancedMesh ? c.radius : 0, z: G.boundingSphere.radius * Math.max(s.x, s.y, s.z) * 2, lod: heavy ? lodsOf(G) : null });
    });
  }
  update(cam, h, px, all) {
    const k = h / (2 * Math.tan(cam.fov * Math.PI / 360)), q = Math.max(1, px * 0.8);
    for (const i of this.items) { const d = Math.max(0.5, i.c.distanceTo(cam.position) - i.r), size = i.z / d * k; i.o.visible = all || size > px; if (i.lod) { const g = i.lod[size > 230 * q ? 0 : size > 62 * q ? 1 : 2]; if (i.o.geometry !== g) i.o.geometry = g; } }
  }
}
