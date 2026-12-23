// 造像构建流水线：def（部件 + 参数网格）→ 分块求值 → 缝合 → 简化 → 全像遮蔽 → 按材质合并。
import { planPart, meshTile, mergeTiles, compact } from './mesh.js';
import { simplify } from './simplify.js';
import { bakeAO } from './ao.js';

export function normalizeDef(def) { for (const p of def.parts) { p.S ??= def.S; p.cls ??= 'gold'; } return def; }

/** tiles: 每个 part 的分块结果；返回 {meshes, props, height, name} */
export function finish(def, tiles, q = 1) {
  const parts = def.parts.map((p, i) => ({ cls: p.cls, h: p.h * q, tol: p.tol ?? 0.035, ...mergeTiles(tiles[i].filter(Boolean)) })).filter((p) => p.idx.length);
  const extra = (def.meshes || []).map((m) => compact(m)).map((m, i) => ({ cls: def.meshes[i].cls, ...m }));
  const total = parts.reduce((a, p) => a + p.idx.length / 3, 0), ex = extra.reduce((a, p) => a + p.idx.length / 3, 0);
  const budget = Math.max((def.budget ?? 4e5) - ex, 5e4);
  // 先按误差简化；若仍超预算，再逐步放宽
  let out = parts.map((p) => compact(simplify(p, 2000, p.h * p.tol, 0.6, p.h * 9))), sum = () => out.reduce((a, p) => a + p.idx.length / 3, 0);
  out.forEach((o, i) => { o.cls = parts[i].cls; o.h = parts[i].h; });
  for (let k = 0; k < 5 && sum() > budget; k++) {
    const f = budget / sum();
    out = out.map((p) => ({ ...compact(simplify(p, (p.idx.length / 3) * f, p.h * 0.5 * (1 + k), 0.6, p.h * (9 + 3 * k))), cls: p.cls, h: p.h }));
  }
  const all = [...out, ...extra];
  bakeAO(all, def.ao || {});
  const by = new Map();
  for (const m of all) { if (!by.has(m.cls)) by.set(m.cls, []); by.get(m.cls).push(m); }
  const meshes = [...by].map(([cls, L]) => ({ cls, ...compact(concat(L)) }));
  return { meshes, props: def.props || [], height: def.height, name: def.name, stats: { raw: total, tris: meshes.reduce((a, m) => a + m.idx.length / 3, 0) } };
}
export function concat(L) {
  const nv = L.reduce((a, m) => a + m.pos.length, 0), ni = L.reduce((a, m) => a + m.idx.length, 0);
  const pos = new Float32Array(nv), nrm = new Float32Array(nv), col = new Uint8Array(nv), idx = new Uint32Array(ni); let v = 0, o = 0;
  for (const m of L) { pos.set(m.pos, v); nrm.set(m.nrm, v); col.set(m.col, v); for (let i = 0; i < m.idx.length; i++) idx[o++] = m.idx[i] + v / 3; v += m.pos.length; }
  return { pos, nrm, col, idx };
}
// 单线程版本（浏览器 Worker 内的后备路径）
export function buildSync(def, q = 1) {
  normalizeDef(def);
  const tiles = def.parts.map((p) => { const plan = planPart(p, q); return plan.tiles.map((t) => meshTile(p, plan, t)); });
  return finish(def, tiles, q);
}
export { planPart, meshTile, compact };
