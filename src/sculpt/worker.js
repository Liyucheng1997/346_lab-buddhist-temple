// 造像网格生成 Worker（后备路径）：接收 {id, type, params}，返回压缩前的网格数据
import { STATUES } from './registry.js';
import { buildSync } from './core/build.js';
self.onmessage = (e) => {
  const { id, type, params } = e.data;
  try {
    const r = buildSync(STATUES[type](params || {}), params?.quality ?? 1.6);
    self.postMessage({ id, ok: true, ...r }, r.meshes.flatMap((m) => [m.pos.buffer, m.nrm.buffer, m.col.buffer, m.idx.buffer]));
  } catch (err) { self.postMessage({ id, ok: false, error: String(err && err.stack || err) }); }
};
