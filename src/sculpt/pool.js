// Worker 池（缺少预烘焙文件时的后备：实时雕塑）+ 将网格数据组装为 three.js 对象
import * as THREE from 'three';
import { statueMaterials } from '../core/materials.js';
import { buildCurls } from './curls.js';

export class SculptPool {
  constructor(n = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1))) {
    this.queue = []; this.pending = new Map(); this.idle = []; this.seq = 0; this.workers = [];
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => { this.idle.push(w); const j = this.pending.get(e.data.id); this.pending.delete(e.data.id); if (e.data.ok) j.resolve(e.data); else j.reject(new Error(e.data.error)); this._pump(); };
      w.onerror = (e) => { console.error('造像 Worker 出错', e.message); for (const [id, j] of this.pending) { j.reject(new Error(e.message || 'worker error')); this.pending.delete(id); } if (!this.idle.includes(w)) this.idle.push(w); };
      this.workers.push(w); this.idle.push(w);
    }
  }
  _pump() { while (this.idle.length && this.queue.length) { const j = this.queue.shift(); this.idle.pop().postMessage({ id: j.id, type: j.type, params: j.params }); } }
  run(type, params) { return new Promise((resolve, reject) => { const j = { id: ++this.seq, type, params, resolve, reject }; this.pending.set(j.id, j); this.queue.push(j); this._pump(); }); }
  dispose() { this.workers.forEach((w) => w.terminate()); }
}

/** data: {meshes:[{cls,pos,nrm,col,idx}], props, height, name} → Group（每种材质一个 Mesh） */
export function assembleStatue(data, opts = {}) {
  const mats = statueMaterials(), group = new THREE.Group();
  for (const m of data.meshes) {
    const g = new THREE.BufferGeometry(), nv = m.pos.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, m.nrm.length / nv, m.nrm instanceof Int16Array));
    g.setAttribute('color', new THREE.BufferAttribute(m.col, m.col.length / nv, true));
    g.setIndex(new THREE.BufferAttribute(m.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, mats[m.cls] || mats.buddhaGold);
    mesh.castShadow = mesh.receiveShadow = true; mesh.name = m.cls; group.add(mesh);
  }
  for (const p of data.props || []) if (p.type === 'curls') group.add(buildCurls(p));
  if (opts.scale) group.scale.setScalar(opts.scale);
  return group;
}
