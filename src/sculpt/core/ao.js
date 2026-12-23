// 大尺度环境遮蔽：全像体素化 → 距离场 → 锥追踪，得到平滑的“灯影”，压暗袖底、膝间、甲叶之下。
export function bakeAO(meshes, { res = 170, reach = 0.28, strength = 1, floor = true } = {}) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const m of meshes) for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = m.pos[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), h = size / res, pad = 5;
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / h) + pad * 2), o = lo.map((v) => v - pad * h), [nx, ny, nz] = n;
  const D = new Float32Array(nx * ny * nz).fill(1e6);
  const put = (x, y, z) => { D[Math.round((x - o[0]) / h) + nx * (Math.round((y - o[1]) / h) + ny * Math.round((z - o[2]) / h))] = 0; };
  for (const m of meshes) { const P = m.pos, I = m.idx;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const L = Math.max(Math.abs(P[a] - P[b]), Math.abs(P[a + 1] - P[b + 1]), Math.abs(P[a + 2] - P[b + 2]), Math.abs(P[a] - P[c]), Math.abs(P[a + 1] - P[c + 1]), Math.abs(P[a + 2] - P[c + 2]));
      const s = Math.min(64, Math.ceil(L / (h * 0.8))) || 1;
      for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) { const u = i / s, v = j / s, w = 1 - u - v; put(P[a] * w + P[b] * u + P[c] * v, P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, P[a + 2] * w + P[b + 2] * u + P[c + 2] * v); }
    } }
  // 精确欧氏距离变换（Felzenszwalb）
  const mx = Math.max(nx, ny, nz), f = new Float64Array(mx), dd = new Float64Array(mx), vv = new Int32Array(mx), zz = new Float64Array(mx + 1);
  const edt = (len, off, st) => {
    for (let i = 0; i < len; i++) f[i] = D[off + i * st];
    let k = 0; vv[0] = 0; zz[0] = -1e20; zz[1] = 1e20;
    for (let q = 1; q < len; q++) { let s; do { const r = vv[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= zz[k] && --k > -1); k++; vv[k] = q; zz[k] = s; zz[k + 1] = 1e20; }
    k = 0; for (let q = 0; q < len; q++) { while (zz[k + 1] < q) k++; dd[q] = (q - vv[k]) ** 2 + f[vv[k]]; }
    for (let i = 0; i < len; i++) D[off + i * st] = dd[i];
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) edt(nx, nx * (j + ny * k), 1);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) edt(ny, i + nx * ny * k, nx);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) edt(nz, i + nx * j, nx * ny);
  for (let i = 0; i < D.length; i++) D[i] = Math.sqrt(D[i]) * h;
  const fl = lo[1];
  const samp = (x, y, z) => {
    const gx = (x - o[0]) / h, gy = (y - o[1]) / h, gz = (z - o[2]) / h;
    if (gx < 0 || gy < 0 || gz < 0 || gx >= nx - 1 || gy >= ny - 1 || gz >= nz - 1) return 1e3;
    const i = gx | 0, j = gy | 0, k = gz | 0, u = gx - i, v = gy - j, w = gz - k, p = i + nx * (j + ny * k), S = nx * ny;
    const a = D[p] + (D[p + 1] - D[p]) * u, b = D[p + nx] + (D[p + nx + 1] - D[p + nx]) * u, c = D[p + S] + (D[p + S + 1] - D[p + S]) * u, d = D[p + S + nx] + (D[p + S + nx + 1] - D[p + S + nx]) * u;
    const e = a + (b - a) * v, g = c + (d - c) * v; return e + (g - e) * w;
  };
  const dirs = [[0, 0, 1, 1]];
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; dirs.push([Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.785, 0.785]); }
  for (let i = 0; i < 7; i++) { const a = (i + 0.4) / 7 * Math.PI * 2; dirs.push([Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.436, 0.436]); }
  const R = reach * size, steps = []; for (let t = h * 3; t < R; t *= 1.5) steps.push(t);
  for (const m of meshes) {
    const nv = m.pos.length / 3;
    for (let v = 0; v < nv; v++) {
      const x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2], a = m.nrm[v * 3], b = m.nrm[v * 3 + 1], c = m.nrm[v * 3 + 2];
      const s = c >= 0 ? 1 : -1, q = -1 / (s + c), r = a * b * q; // 正交基
      const t1 = [1 + s * a * a * q, s * r, -s * a], t2 = [r, s + b * b * q, -b];
      let sum = 0, ws = 0;
      for (const [u, w, e, cw] of dirs) {
        const dx = t1[0] * u + t2[0] * w + a * e, dy = t1[1] * u + t2[1] * w + b * e, dz = t1[2] * u + t2[2] * w + c * e;
        let vis = 1;
        for (const t of steps) {
          const py = y + dy * t; let d = samp(x + dx * t, py, z + dz * t) + h * 0.5; if (floor) d = Math.min(d, py - fl + h * 0.5);
          const k = Math.max(0, Math.min(1, d / (t * (e * 0.62 + 0.12)))), fade = t / R; const vv = k + (1 - k) * fade * fade; if (vv < vis) vis = vv;
        }
        sum += vis * cw; ws += cw;
      }
      const A = Math.pow(sum / ws, strength);
      m.col[v * 3] = Math.round(m.col[v * 3] * A);
    }
  }
}
