// 预烘焙所有造像网格到 public/statues/*.bin（多线程：每尊按小块分给各线程求值，再缝合、简化、烘遮蔽、压缩）。
// 用法：node tools/bake.mjs [--only=id,id] [--force] [--q=1] [--threads=8]
//       node tools/bake.mjs --preview=名称 --type=seatedBuddha --params='{"mudra":"varada"}' [--q=2]   → node_modules/.sculpt/名称.bin
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { STATUE_LIST } from '../src/sculpt/list.js';

const { STATUES } = await import('../src/sculpt/registry.js');
const { normalizeDef, planPart, meshTile, finish } = await import('../src/sculpt/core/build.js');
const { encodeRaw, wrap } = await import('../src/sculpt/core/pack.js');
const make = (job) => normalizeDef(STATUES[job.type](job.params));

if (!isMainThread) {
  const cache = new Map();
  parentPort.on('message', (m) => {
    try {
      let c = cache.get(m.job.key); if (!c) { cache.clear(); const def = make(m.job); c = { def, plans: [] }; cache.set(m.job.key, c); }
      if (m.kind === 'plan') {
        const out = c.def.parts.map((p) => planPart(p, m.job.q));
        parentPort.postMessage({ kind: 'plan', key: m.job.key, plans: out });
      } else if (m.kind === 'tiles') {
        const p = c.def.parts[m.part], res = [], tr = [];
        for (const t of m.tiles) { const r = meshTile(p, m.plan, t); if (r) { res.push(r); tr.push(r.pos.buffer, r.nrm.buffer, r.col.buffer, r.keys.buffer, r.idx.buffer); } }
        parentPort.postMessage({ kind: 'tiles', key: m.job.key, part: m.part, res }, tr);
      } else if (m.kind === 'finish') {
        const r = finish(c.def, m.tiles, m.job.q);
        const bytes = wrap(deflateRawSync(encodeRaw(r), { level: 9 }));
        writeFileSync(m.job.file, bytes);
        parentPort.postMessage({ kind: 'done', key: m.job.key, bytes: bytes.length, stats: r.stats, height: r.height, name: r.name, cls: r.meshes.map((a) => a.cls + ':' + ((a.idx.length / 3000) | 0) + 'k').join(' ') });
      }
    } catch (e) { parentPort.postMessage({ kind: 'error', key: m.job.key, error: e.stack }); }
  });
} else {
  const arg = (k, d) => { const a = process.argv.find((s) => s.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
  const Q = Number(arg('q', 1)), N = Number(arg('threads', 8)), OUT = new URL('../public/statues/', import.meta.url), PRE = new URL('../node_modules/.sculpt/', import.meta.url);
  let todo;
  if (arg('preview')) { mkdirSync(PRE, { recursive: true }); todo = arg('preview').split(',').map((n, i) => ({ id: n, type: arg('type') || STATUE_LIST.find((s) => s.id === n)?.type, params: { ...(STATUE_LIST.find((s) => s.id === n)?.params || {}), ...JSON.parse(arg('params', '{}')) }, file: new URL(n + '.bin', PRE), q: Q * (STATUE_LIST.find((s) => s.id === n)?.q ?? 1) })); }
  else {
    mkdirSync(OUT, { recursive: true });
    const only = arg('only')?.split(','), force = process.argv.includes('--force') || only;
    todo = STATUE_LIST.filter((s) => (only ? only.includes(s.id) : true) && (force || !existsSync(new URL(s.id + '.bin', OUT)))).map((s) => ({ ...s, q: (s.q ?? 1) * Q, file: new URL(s.id + '.bin', OUT) }));
  }
  const mp = new URL('manifest.json', OUT), manifest = existsSync(mp) ? JSON.parse(readFileSync(mp, 'utf8')) : {};
  const t0 = performance.now(), el = () => ((performance.now() - t0) / 1000).toFixed(0) + 's';
  const idle = [], queue = [], state = new Map(); let left = todo.length, fail = 0, next = 0;
  const workers = Array.from({ length: Math.min(N, 24) }, () => { const w = new Worker(new URL(import.meta.url)); w.on('message', (m) => on(w, m)); w.on('error', (e) => { console.error(e); process.exit(1); }); idle.push(w); return w; });
  const pump = () => {
    while (idle.length) {
      if (!queue.length && next < todo.length) { const j = todo[next++]; const job = { key: j.id, type: j.type, params: j.params, q: j.q, file: j.file.href ? new URL(j.file).pathname.replace(/^\//, '') : j.file }; job.file = decodeURIComponent(job.file); state.set(j.id, { job, tiles: [], wait: 0 }); queue.push({ kind: 'plan', job }); }
      const t = queue.shift(); if (!t) break; idle.pop().postMessage(t);
    }
  };
  const on = (w, m) => {
    idle.push(w); const st = state.get(m.key);
    if (m.kind === 'error') { console.error('FAIL ' + m.key, m.error); fail++; if (!st.dead) { st.dead = true; left--; } }
    else if (m.kind === 'plan') { m.plans.forEach((plan, part) => { st.tiles[part] = []; const T = plan.tiles; for (let i = 0; i < T.length; i += 6) { st.wait++; queue.push({ kind: 'tiles', job: st.job, part, plan: { h: plan.h, n: plan.n }, tiles: T.slice(i, i + 6) }); } }); if (!st.wait) { queue.push({ kind: 'finish', job: st.job, tiles: st.tiles }); } }
    else if (m.kind === 'tiles') { if (st.dead) return pump(); for (const r of m.res) st.tiles[m.part].push(r); if (--st.wait === 0) { queue.unshift({ kind: 'finish', job: st.job, tiles: st.tiles }); st.tiles = null; } }
    else { manifest[m.key] = { bytes: m.bytes, tris: m.stats.tris, height: m.height, name: m.name }; left--; console.log(`OK ${m.key}  ${(m.bytes / 1e6).toFixed(2)}MB raw ${(m.stats.raw / 1000) | 0}k → ${(m.stats.tris / 1000) | 0}k [${m.cls}] h=${m.height} (${el()})`); }
    if (left === 0) { if (!arg('preview')) writeFileSync(mp, JSON.stringify(manifest, null, 1)); for (const x of workers) x.terminate(); process.exitCode = fail ? 1 : 0; } else pump();
  };
  pump();
}
