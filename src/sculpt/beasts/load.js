// 瑞兽与石雕构件加载：public/beasts/<id>.bin -> THREE.BufferGeometry（带缓存；缺文件返回 null）
import * as THREE from 'three';
import { BEAST_LIST } from './list.js';

const cache = new Map();
export { BEAST_LIST };

export function decodeBeast(buf) {
  const jl = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl)));
  const { nv, ni, bmin, bmax } = h; let o = Math.ceil((4 + jl) / 4) * 4;
  const q = new Uint16Array(buf, o, nv * 3); o += nv * 6; const n = new Int8Array(buf, o, nv * 3); o += nv * 3; const a = new Uint8Array(buf, o, nv); o += nv; const b = new Uint8Array(buf, o);
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), U = new Float32Array(nv * 2), s = [0, 1, 2].map((k) => (bmax[k] - bmin[k]) / 65535);
  for (let i = 0; i < nv; i++) { const j = i * 3; let l = 0;
    for (let k = 0; k < 3; k++) { P[j + k] = bmin[k] + q[j + k] * s[k]; N[j + k] = n[j + k]; l += n[j + k] ** 2; C[j + k] = a[i] / 255; }
    l = 1 / (Math.sqrt(l) || 1); N[j] *= l; N[j + 1] *= l; N[j + 2] *= l; U[i * 2] = P[j] + P[j + 2]; U[i * 2 + 1] = P[j + 1]; }
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let hi = 0, p = 0;
  for (let i = 0; i < ni; i++) { let d = 0, sh = 0, c; do { c = b[p++]; d |= (c & 127) << sh; sh += 7; } while (c & 128); I[i] = hi - d; if (d === 0) hi++; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** 返回共享的 BufferGeometry（要改动请先 clone）；没有文件时返回 null */
export function loadBeast(id) {
  if (!cache.has(id)) cache.set(id, (async () => {
    try {
      const r = await fetch(import.meta.env.BASE_URL + 'beasts/' + id + '.bin');
      if (!r.ok || (r.headers.get('content-type') || '').includes('text/html')) return null; // 开发服务器缺文件会回 index.html
      const g = decodeBeast(await r.arrayBuffer()); g.name = id; return g;
    } catch { return null; }
  })());
  return cache.get(id);
}
