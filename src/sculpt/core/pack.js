// SC2：造像网格的压缩容器。位置 16 位量化、法线八面体编码、索引“高水位”变长编码，逐流差分后整体 deflate。
const MAGIC = 0x32435353;
const zig = (v) => (v << 1) ^ (v >> 31), unzig = (v) => (v >>> 1) ^ -(v & 1);
export function encodeRaw(data) {
  const meta = { height: data.height, name: data.name, props: data.props || [], meshes: [] }, chunks = []; let off = 0;
  const push = (u8) => { chunks.push(u8); const o = off; off += u8.length; return [o, u8.length]; };
  for (const m of data.meshes) {
    const nv = m.pos.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < nv * 3; i++) { const k = i % 3, v = m.pos[i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    const ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, sc = ext / 32767;
    const comps = 5 + 3, planes = [];
    const q = Array.from({ length: comps }, () => new Int32Array(nv));
    for (let v = 0; v < nv; v++) {
      for (let k = 0; k < 3; k++) q[k][v] = Math.round((m.pos[v * 3 + k] - lo[k]) / sc);
      let x = m.nrm[v * 3], y = m.nrm[v * 3 + 1], z = m.nrm[v * 3 + 2]; const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= s; y /= s;
      if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), b = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; y = b; }
      q[3][v] = Math.round((x * 0.5 + 0.5) * 2047); q[4][v] = Math.round((y * 0.5 + 0.5) * 2047);
      for (let k = 0; k < 3; k++) q[5 + k][v] = m.col[v * 3 + k] >> 1;
    }
    for (let c = 0; c < comps; c++) {
      const a = new Uint8Array(nv), b = c < 5 ? new Uint8Array(nv) : null; let p = 0;
      for (let v = 0; v < nv; v++) { const d = zig(q[c][v] - p); p = q[c][v]; if (b) { a[v] = d & 255; b[v] = d >> 8; } else a[v] = d; }
      planes.push(push(a)); if (b) planes.push(push(b));
    }
    // 索引：相对高水位的距离，变长字节
    const out = []; let hw = 0;
    for (let i = 0; i < m.idx.length; i++) { let c = hw - m.idx[i]; if (c === 0) hw++; while (c > 127) { out.push((c & 127) | 128); c >>>= 7; } out.push(c); }
    meta.meshes.push({ cls: m.cls, nv, ni: m.idx.length, lo, sc, planes, idx: push(Uint8Array.from(out)) });
  }
  const json = new TextEncoder().encode(JSON.stringify(meta)), body = new Uint8Array(4 + json.length + off);
  new DataView(body.buffer).setUint32(0, json.length, true); body.set(json, 4); let o = 4 + json.length; for (const c of chunks) { body.set(c, o); o += c.length; }
  return body;
}
export function wrap(deflated) { const out = new Uint8Array(4 + deflated.length); new DataView(out.buffer).setUint32(0, MAGIC, true); out.set(deflated, 4); return out; }
export const isPacked = (buf) => buf.byteLength > 8 && new DataView(buf).getUint32(0, true) === MAGIC;
export async function decodePacked(buf) {
  const st = new Blob([new Uint8Array(buf, 4)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return decodeRaw(await new Response(st).arrayBuffer());
}
export function decodeRaw(ab) {
  const jl = new DataView(ab).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, jl))), base = 4 + jl, u8 = new Uint8Array(ab);
  const meshes = meta.meshes.map((m) => {
    const { nv, ni, lo, sc, planes } = m, pos = new Float32Array(nv * 3), nrm = new Int16Array(nv * 4), col = new Uint8Array(nv * 4); let pi = 0;
    const get = (wide) => { const a = base + planes[pi++][0], b = wide ? base + planes[pi++][0] : 0, r = new Int32Array(nv); let p = 0; for (let v = 0; v < nv; v++) { p += unzig(wide ? u8[a + v] | (u8[b + v] << 8) : u8[a + v]); r[v] = p; } return r; };
    for (let k = 0; k < 3; k++) { const r = get(true); for (let v = 0; v < nv; v++) pos[v * 3 + k] = lo[k] + r[v] * sc; }
    const ox = get(true), oy = get(true);
    for (let v = 0; v < nv; v++) { let x = ox[v] / 2047 * 2 - 1, y = oy[v] / 2047 * 2 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), b = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; y = b; } const l = 32767 / Math.hypot(x, y, z); nrm[v * 4] = x * l; nrm[v * 4 + 1] = y * l; nrm[v * 4 + 2] = z * l; }
    for (let k = 0; k < 3; k++) { const r = get(false); for (let v = 0; v < nv; v++) col[v * 4 + k] = r[v] << 1; }
    for (let v = 0; v < nv; v++) col[v * 4 + 3] = 255;
    const idx = new Uint32Array(ni); let p = base + m.idx[0], hw = 0;
    for (let i = 0; i < ni; i++) { let c = 0, s = 0, b; do { b = u8[p++]; c |= (b & 127) << s; s += 7; } while (b & 128); idx[i] = hw - c; if (c === 0) hw++; }
    return { cls: m.cls, pos, nrm, col, idx };
  });
  return { meshes, props: meta.props, height: meta.height, name: meta.name };
}
