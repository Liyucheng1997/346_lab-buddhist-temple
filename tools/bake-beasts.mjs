// 预烘焙瑞兽与石雕构件到 public/beasts/*.bin（多线程，最多 7 线程）。
// 用法：node tools/bake-beasts.mjs [--only=a,b] [--q=1（步长倍率，2 为粗稿）] [--out=目录]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { BEAST_LIST } from '../src/sculpt/beasts/list.js';

const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.split('=').slice(1).join('=') ?? d;
if (!isMainThread) {
  const t0 = performance.now(), { job, q, out, root } = workerData, log = [];
  const lap = (s) => log.push(s + ' ' + ((performance.now() - t0) / 1000).toFixed(1));
  const { polygonize, ambient, simplify, blendNormals, encode } = await import('../src/sculpt/beasts/mesh.js');
  const def = await (await import('../src/sculpt/beasts/' + job.mod + '.js')).default(job.id, q); lap('造型');
  let m = def.mesh;
  if (!m) {
    if (!def.parts) m = polygonize(def.S.P, def.bmin, def.bmax, job.h * q);
    else { // 分部以不同步长成网再合并；剔除埋在他部之内的三角形
      const { evalL } = await import('../src/sculpt/beasts/kit.js'); const ms = def.parts.map((p) => polygonize(p.S.P, p.bmin, p.bmax, p.h * q)); let nv = 0, ni = 0;
      ms.forEach((a, i) => { const n = a.positions.length / 3, others = def.parts.filter((_, j) => j !== i).flatMap((p) => p.S.P), inn = new Uint8Array(n), d = def.parts[i].h * q * 1.5; for (let v = 0; v < n; v++) inn[v] = evalL(others, a.positions[v * 3], a.positions[v * 3 + 1], a.positions[v * 3 + 2]) < -d ? 1 : 0; const k = []; for (let t = 0; t < a.index.length; t += 3) if (!(inn[a.index[t]] && inn[a.index[t + 1]] && inn[a.index[t + 2]])) k.push(a.index[t], a.index[t + 1], a.index[t + 2]); a.index = Uint32Array.from(k); nv += n; ni += k.length; });
      m = { positions: new Float32Array(nv * 3), normals: new Float32Array(nv * 3), cav: new Float32Array(nv), index: new Uint32Array(ni) }; let ov = 0, oi = 0;
      for (const a of ms) { m.positions.set(a.positions, ov * 3); m.normals.set(a.normals, ov * 3); m.cav.set(a.cav, ov); for (let t = 0; t < a.index.length; t++) m.index[oi++] = a.index[t] + ov; ov += a.cav.length; }
    } lap('网格' + (m.index.length / 3000 | 0) + 'k');
    const ao = ambient(m, def.S.P, def.bmin, def.bmax, def.ao); lap('遮蔽');
    const cs = def.cav ?? 0.8; m.ao = ao.map((a, i) => (0.12 + 0.88 * a) * (1 - cs + cs * Math.min(1, m.cav[i])));
  }
  m = await simplify(m, job.tris / (q > 1.3 ? 1 : 1), def.simp); if (job.low) blendNormals(m, job.low * 0.6); lap('减面');
  if (def.fit) { let hi = -1e9, lo = 1e9; for (let i = 1; i < m.positions.length; i += 3) { hi = Math.max(hi, m.positions[i]); lo = Math.min(lo, m.positions[i]); } const s = def.fit / (hi - lo); for (let i = 0; i < m.positions.length; i++) m.positions[i] = (m.positions[i] - (i % 3 === 1 ? lo : 0)) * s; } // 归一到指定高度、底面 y=0
  const e = encode(m); writeFileSync(new URL(job.id + '.bin', out), e.buf);
  parentPort.postMessage({ id: job.id, bytes: e.buf.length, tris: e.tris, nv: e.nv, bmin: e.bmin, bmax: e.bmax, log: log.join(' · ') });
} else {
  const out = arg('out') ? pathToFileURL(arg('out') + '/') : new URL('../public/beasts/', import.meta.url); mkdirSync(out, { recursive: true });
  const only = arg('only')?.split(','), q = Number(arg('q', 1)), tr = Number(arg('tris', 0));
  const DEV = [{ id: '_lionhead', mod: 'lions', h: 0.007, tris: 150000 }, { id: '_dragonhead', mod: 'chuishou', h: 0.0055, tris: 150000 }]; // 调试用，不进清单
  const todo = [...BEAST_LIST, ...(only ? DEV : [])].filter((b) => (!only || only.some((o) => b.id === o || (o.endsWith('*') && b.id.startsWith(o.slice(0, -1))))) && existsSync(new URL('../src/sculpt/beasts/' + b.mod + '.js', import.meta.url)));
  let next = 0; const f3 = (a) => '[' + a.map((v) => +v.toFixed(3)).join(', ') + ']';
  const run = async () => { while (next < todo.length) { const job = { ...todo[next++], ...(tr ? { tris: tr } : {}) }; await new Promise((res) => { const w = new Worker(new URL(import.meta.url), { workerData: { job, q, out: out.href }, resourceLimits: { maxOldGenerationSizeMb: 6000 } });
    w.on('message', (r) => console.log(`${r.id}  ${(r.bytes / 1024).toFixed(0)}KB  ${r.tris} 面  ${f3(r.bmin)} ~ ${f3(r.bmax)}  | ${r.log}`)); w.on('error', (e) => { console.error('失败 ' + job.id, e); process.exitCode = 1; }); w.on('exit', res); }); } };
  await Promise.all(Array.from({ length: Math.min(7, todo.length) }, run));
}
