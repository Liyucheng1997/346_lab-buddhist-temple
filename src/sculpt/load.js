// 造像加载：优先读取预烘焙的 /statues/<id>.bin，缺失时回退到 Worker 实时雕塑。
import { decodePacked, isPacked } from './core/pack.js';
import { STATUE_LIST } from './list.js';
import { SculptPool, assembleStatue } from './pool.js';

let pool = null;
const byId = new Map(STATUE_LIST.map((s) => [s.id, s]));

export async function loadBin(url) {
  let res; for (let i = 0; ; i++) { try { res = await fetch(url); break; } catch (e) { if (i === 3) throw e; await new Promise((r) => setTimeout(r, 300 * (i + 1))); } } // 网络抖动时重试
  if (!res.ok) return null;
  const buf = await res.arrayBuffer(); return isPacked(buf) ? decodePacked(buf) : null;
}
export async function loadStatue(id, opts = {}) {
  const entry = byId.get(id);
  if (!entry) throw new Error('未知造像 ' + id);
  let data = null;
  try { data = await loadBin(import.meta.env.BASE_URL + 'statues/' + id + '.bin'); } catch (e) { console.warn('造像文件读取失败，改为实时雕塑', id, e); }
  if (!data) { pool ??= new SculptPool(); data = await pool.run(entry.type, { ...entry.params, quality: opts.quality ?? 1.8 }); }
  const group = assembleStatue(data, opts);
  group.userData.statue = { id, height: data.height, name: data.name || entry.name };
  return group;
}
export { STATUE_LIST };
