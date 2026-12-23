// 稀疏八叉 Surface Nets：逐级裁剪基本体，只在表面附近求值；顶点投影回等值面。
// 另含：半球锥步进环境遮蔽、meshopt 减面、紧凑编码。
import { evalL, cullL } from './kit.js';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const B = 6, M = B + 1, M2 = M * M, LIP = 1.6;

export function polygonize(prims, bmin, bmax, h) {
  const n = [0, 1, 2].map((k) => Math.ceil((bmax[k] - bmin[k]) / (h * B)));
  const lv = Math.ceil(Math.log2(Math.max(...n))), [cbx, cby, cbz] = n, [ox, oy, oz] = bmin;
  const map = new Map(), blocks = [], S3 = Math.sqrt(3) / 2;
  const rec = (i, j, k, l, P) => {
    if (i >= cbx || j >= cby || k >= cbz) return;
    const s = 1 << l, w = s * B * h, cx = ox + i * B * h + w / 2, cy = oy + j * B * h + w / 2, cz = oz + k * B * h + w / 2, rb = w * S3;
    const d = evalL(P, cx, cy, cz);
    if (Math.abs(d) > rb * LIP + h) return;
    const L = cullL(P, cx, cy, cz, rb + 3 * h, d);
    if (l) { const q = s >> 1; for (let c = 0; c < 8; c++) rec(i + (c & 1) * q, j + ((c >> 1) & 1) * q, k + ((c >> 2) & 1) * q, l - 1, L); return; }
    const f = new Float32Array(M * M2); let pos = 0, neg = 0;
    const bx = ox + i * B * h, by = oy + j * B * h, bz = oz + k * B * h;
    for (let c = 0, q = 0; c < M; c++) for (let b = 0; b < M; b++) for (let a = 0; a < M; a++, q++) { const v = evalL(L, bx + a * h, by + b * h, bz + c * h); f[q] = v; if (v < 0) neg = 1; else pos = 1; }
    if (!pos || !neg) return;
    map.set(i + cbx * (j + cby * k), blocks.length); blocks.push({ i, j, k, L, f, v: null });
  };
  rec(0, 0, 0, lv, prims);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  let pos = new Float32Array(3 << 16), nv = 0; const vb = []; const cv = new Float32Array(8);
  blocks.forEach((bl, bi) => {
    const { f } = bl, v = bl.v = new Int32Array(B * B * B).fill(-1);
    for (let c = 0; c < B; c++) for (let b = 0; b < B; b++) for (let a = 0; a < B; a++) {
      let m = 0; for (let q = 0; q < 8; q++) { cv[q] = f[a + (q & 1) + M * (b + ((q >> 1) & 1)) + M2 * (c + ((q >> 2) & 1))]; if (cv[q] < 0) m |= 1 << q; }
      if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (let e = 0; e < 12; e++) { const [p, r] = E[e], va = cv[p], vv = cv[r]; if ((va < 0) === (vv < 0)) continue; const t = va / (va - vv); sx += (p & 1) + ((r & 1) - (p & 1)) * t; sy += ((p >> 1) & 1) + (((r >> 1) & 1) - ((p >> 1) & 1)) * t; sz += ((p >> 2) & 1) + (((r >> 2) & 1) - ((p >> 2) & 1)) * t; cnt++; }
      v[a + B * (b + B * c)] = nv;
      if (nv * 3 + 3 > pos.length) { const np = new Float32Array(pos.length * 2); np.set(pos); pos = np; }
      pos[nv * 3] = ox + (bl.i * B + a + sx / cnt) * h; pos[nv * 3 + 1] = oy + (bl.j * B + b + sy / cnt) * h; pos[nv * 3 + 2] = oz + (bl.k * B + c + sz / cnt) * h; vb.push(bi); nv++;
    }
  });
  const C = (bl, a, b, c) => { // 块内（可为 -1）单元 -> 顶点
    if (a >= 0 && b >= 0 && c >= 0) return bl.v[a + B * (b + B * c)];
    let i = bl.i, j = bl.j, k = bl.k; if (a < 0) { i--; a += B; } if (b < 0) { j--; b += B; } if (c < 0) { k--; c += B; }
    if (i < 0 || j < 0 || k < 0) return -1; const q = map.get(i + cbx * (j + cby * k)); return q === undefined ? -1 : blocks[q].v[a + B * (b + B * c)];
  };
  let idx = new Uint32Array(1 << 18), ni = 0;
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (ni + 6 > idx.length) { const q = new Uint32Array(idx.length * 2); q.set(idx); idx = q; } if (fl) { idx[ni++] = a; idx[ni++] = c; idx[ni++] = b; idx[ni++] = a; idx[ni++] = d; idx[ni++] = c; } else { idx[ni++] = a; idx[ni++] = b; idx[ni++] = c; idx[ni++] = a; idx[ni++] = c; idx[ni++] = d; } };
  for (const bl of blocks) { const f = bl.f;
    for (let c = 0; c < B; c++) for (let b = 0; b < B; b++) for (let a = 0; a < B; a++) {
      const o = a + M * b + M2 * c, ins = f[o] < 0;
      if ((f[o + 1] < 0) !== ins) quad(C(bl, a, b - 1, c - 1), C(bl, a, b, c - 1), C(bl, a, b, c), C(bl, a, b - 1, c), !ins);
      if ((f[o + M] < 0) !== ins) quad(C(bl, a - 1, b, c - 1), C(bl, a - 1, b, c), C(bl, a, b, c), C(bl, a, b, c - 1), !ins);
      if ((f[o + M2] < 0) !== ins) quad(C(bl, a - 1, b - 1, c), C(bl, a, b - 1, c), C(bl, a, b, c), C(bl, a - 1, b, c), !ins);
    } bl.f = null; }
  // 投影 + 法线 + 细部凹凸
  const P = pos.slice(0, nv * 3), N = new Float32Array(nv * 3), cav = new Float32Array(nv), e = h * 0.45, g = [0, 0, 0, 0];
  const grad = (L, x, y, z) => { const a = evalL(L, x + e, y - e, z - e), b = evalL(L, x - e, y - e, z + e), c = evalL(L, x - e, y + e, z - e), d = evalL(L, x + e, y + e, z + e); const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d, l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; g[0] = gx / l; g[1] = gy / l; g[2] = gz / l; g[3] = (a + b + c + d) * 0.25 / Math.max(0.35, l / (4 * e)); };
  for (let v = 0; v < nv; v++) {
    const L = blocks[vb[v]].L; let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    grad(L, x, y, z); const s = Math.max(-0.5 * h, Math.min(0.5 * h, g[3])); x -= g[0] * s; y -= g[1] * s; z -= g[2] * s; grad(L, x, y, z);
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; N[v * 3] = g[0]; N[v * 3 + 1] = g[1]; N[v * 3 + 2] = g[2];
    let oc = 0; for (let q = 1; q <= 3; q++) { const t = h * 1.7 * q; oc += Math.max(-0.3, 1 - evalL(L, x + g[0] * t, y + g[1] * t, z + g[2] * t) / t) / 3; } cav[v] = Math.max(0, Math.min(1.15, 1.08 - oc * 0.85));
  }
  return { positions: P, normals: N, cav, index: idx.slice(0, ni) };
}

// 用网格体素距离场做大尺度环境遮蔽（对任意三角网通用）：占据体素 + 半球步进
export function ambient(m, prims, bmin, bmax, { res = 110, reach = 0.22, ground = null, power = 1 } = {}) {
  const sz = [0, 1, 2].map((k) => bmax[k] - bmin[k]), mx = Math.max(...sz), cs = mx / res, nx = Math.ceil(sz[0] / cs) + 1, ny = Math.ceil(sz[1] / cs) + 1, nz = Math.ceil(sz[2] / cs) + 1;
  const F = new Float32Array(nx * ny * nz), G = 8;
  for (let k = 0; k < nz; k += G) for (let j = 0; j < ny; j += G) for (let i = 0; i < nx; i += G) {
    const c = (G - 1) / 2, x = bmin[0] + (i + c) * cs, y = bmin[1] + (j + c) * cs, z = bmin[2] + (k + c) * cs, L = cullL(prims, x, y, z, cs * G * 0.87, evalL(prims, x, y, z));
    for (let c2 = k; c2 < Math.min(nz, k + G); c2++) for (let b = j; b < Math.min(ny, j + G); b++) for (let a = i; a < Math.min(nx, i + G); a++) F[a + nx * (b + ny * c2)] = evalL(L, bmin[0] + a * cs, bmin[1] + b * cs, bmin[2] + c2 * cs);
  }
  const samp = (x, y, z) => {
    if (ground !== null && y < ground) return -0.01; x = (x - bmin[0]) / cs; y = (y - bmin[1]) / cs; z = (z - bmin[2]) / cs;
    if (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) return 1; const i = x | 0, j = y | 0, k = z | 0, u = x - i, v = y - j, w = z - k, o = i + nx * (j + ny * k), a = nx, b = nx * ny;
    return ((F[o] * (1 - u) + F[o + 1] * u) * (1 - v) + (F[o + a] * (1 - u) + F[o + a + 1] * u) * v) * (1 - w) + ((F[o + b] * (1 - u) + F[o + b + 1] * u) * (1 - v) + (F[o + a + b] * (1 - u) + F[o + a + b + 1] * u) * v) * w;
  };
  const D = []; const K = 22; for (let i = 0; i < K; i++) { const y = 1 - (i + 0.5) / K, r = Math.sqrt(1 - y * y), a = i * 2.39996; D.push([r * Math.cos(a), y, r * Math.sin(a)]); }
  const nv = m.positions.length / 3, ao = new Float32Array(nv), R = reach * mx;
  for (let v = 0; v < nv; v++) {
    const x = m.positions[v * 3], y = m.positions[v * 3 + 1], z = m.positions[v * 3 + 2], a = m.normals[v * 3], b = m.normals[v * 3 + 1], c = m.normals[v * 3 + 2];
    let tx = Math.abs(b) < 0.9 ? -c : 0, ty = Math.abs(b) < 0.9 ? 0 : c, tz = Math.abs(b) < 0.9 ? a : -b; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; const ux = b * tz - c * ty, uy = c * tx - a * tz, uz = a * ty - b * tx;
    let s = 0, ws = 0;
    for (const [p, q, r] of D) { const dx = p * tx + q * a + r * ux, dy = p * ty + q * b + r * uy, dz = p * tz + q * c + r * uz; let vis = 1, t = cs * 1.6;
      for (let i = 0; i < 9 && t < R; i++) { const d = samp(x + a * cs * 0.8 + dx * t, y + b * cs * 0.8 + dy * t, z + c * cs * 0.8 + dz * t); const f = d / (t * 0.45); if (f < vis) vis = f; if (vis <= 0) { vis = Math.min(0.55, t / R * 0.55); break; } t += Math.max(cs, d * 0.85); }
      s += Math.max(0, vis) * q; ws += q; }
    ao[v] = Math.pow(s / ws, power);
  }
  return ao;
}

export async function simplify(m, targetTris, { nw = 0.35, aw = 0.25, err = 1 } = {}) {
  await MeshoptSimplifier.ready;
  const nv = m.positions.length / 3; let idx = m.index;
  if (idx.length / 3 > targetTris) {
    const A = new Float32Array(nv * 4); for (let i = 0; i < nv; i++) { A[i * 4] = m.normals[i * 3]; A[i * 4 + 1] = m.normals[i * 3 + 1]; A[i * 4 + 2] = m.normals[i * 3 + 2]; A[i * 4 + 3] = m.ao[i]; }
    idx = MeshoptSimplifier.simplifyWithAttributes(idx, m.positions, 3, A, 4, [nw, nw, nw, aw], null, targetTris * 3, err, ['Prune'])[0];
    if (idx.length / 3 > targetTris * 1.15) idx = MeshoptSimplifier.simplifySloppy(idx, m.positions, 3, null, targetTris * 3, 1)[0];
  }
  return compact(m, idx);
}
export function compact(m, idx) {
  const nv = m.positions.length / 3, re = new Int32Array(nv).fill(-1), out = new Uint32Array(idx.length); let n = 0; const from = [];
  for (let i = 0; i < idx.length; i++) { let v = re[idx[i]]; if (v < 0) { v = re[idx[i]] = n++; from.push(idx[i]); } out[i] = v; }
  const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), ao = new Float32Array(n);
  from.forEach((f, i) => { for (let k = 0; k < 3; k++) { positions[i * 3 + k] = m.positions[f * 3 + k]; normals[i * 3 + k] = m.normals[f * 3 + k]; } ao[i] = m.ao[f]; });
  return { positions, normals, ao, index: out };
}
// 几何法线与高模法线混合（低模用，避免碎斑）
export function blendNormals(m, t) {
  const { positions: P, normals: N, index: I } = m, G = new Float32Array(N.length);
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { G[q] += x; G[q + 1] += y; G[q + 2] += z; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(G[i], G[i + 1], G[i + 2]) || 1; let x = N[i] * (1 - t) + G[i] / l * t, y = N[i + 1] * (1 - t) + G[i + 1] / l * t, z = N[i + 2] * (1 - t) + G[i + 2] / l * t; const q = Math.hypot(x, y, z) || 1; N[i] = x / q; N[i + 1] = y / q; N[i + 2] = z / q; }
}

// ---------- 紧凑编码：u16 位置 / i8 法线 / u8 遮蔽 / 高水位差分变长索引 ----------
export function encode(m) {
  const nv = m.positions.length / 3, bmin = [1e9, 1e9, 1e9], bmax = [-1e9, -1e9, -1e9];
  for (let i = 0; i < nv * 3; i++) { const k = i % 3, v = m.positions[i]; if (v < bmin[k]) bmin[k] = v; if (v > bmax[k]) bmax[k] = v; }
  const q = new Uint16Array(nv * 3), n = new Int8Array(nv * 3), a = new Uint8Array(nv);
  for (let i = 0; i < nv * 3; i++) { const k = i % 3; q[i] = Math.round((m.positions[i] - bmin[k]) / (bmax[k] - bmin[k]) * 65535); n[i] = Math.round(m.normals[i] * 127); }
  for (let i = 0; i < nv; i++) a[i] = Math.round(Math.max(0, Math.min(1, m.ao[i])) * 255);
  const ix = []; let hi = 0; for (const v of m.index) { let d = hi - v; if (d === 0) hi++; while (d > 127) { ix.push((d & 127) | 128); d >>>= 7; } ix.push(d); }
  const js = new TextEncoder().encode(JSON.stringify({ v: 1, nv, ni: m.index.length, bmin, bmax, il: ix.length })), hp = Math.ceil((4 + js.length) / 4) * 4;
  const out = new Uint8Array(hp + nv * 6 + nv * 3 + nv + ix.length); new DataView(out.buffer).setUint32(0, js.length, true); out.set(js, 4);
  let o = hp; out.set(new Uint8Array(q.buffer), o); o += nv * 6; out.set(new Uint8Array(n.buffer), o); o += nv * 3; out.set(a, o); o += nv; out.set(ix, o);
  return { buf: out, bmin, bmax, nv, tris: m.index.length / 3 };
}
