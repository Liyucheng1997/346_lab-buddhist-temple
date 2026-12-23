// 二次误差（QEM）半边折叠简化：顶点只取原有顶点的子集，因此法线/遮蔽等属性保持精确。
// 误差里加入法线偏差项，使平缓处大幅减面、衣纹棱线与五官保留密网格。
export function simplify(mesh, target, maxErr, nrmW = 0.6, maxLen = 1e9) {
  const P = mesh.pos, N = mesh.nrm, C = mesh.col, ml2 = maxLen * maxLen; let idx = mesh.idx.slice(); const nv = P.length / 3;
  const Q = new Float64Array(nv * 10), W = new Float64Array(nv);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-20) continue;
    nx /= l; ny /= l; nz /= l; const d = -(nx * P[a] + ny * P[a + 1] + nz * P[a + 2]), w = l * 0.5;
    for (let k = 0; k < 3; k++) {
      const o = idx[t + k] * 10; W[idx[t + k]] += w;
      Q[o] += w * nx * nx; Q[o + 1] += w * nx * ny; Q[o + 2] += w * nx * nz; Q[o + 3] += w * nx * d; Q[o + 4] += w * ny * ny; Q[o + 5] += w * ny * nz; Q[o + 6] += w * ny * d; Q[o + 7] += w * nz * nz; Q[o + 8] += w * nz * d; Q[o + 9] += w * d * d;
    }
  }
  // 边界顶点锁定（分块之间的重叠边）
  const lock0 = new Uint8Array(nv);
  { const E = new Map(); for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3]; const key = a < b ? a * nv + b : b * nv + a; E.set(key, (E.get(key) || 0) + 1); }
    for (const [k, c] of E) if (c !== 2) { lock0[Math.floor(k / nv)] = 1; lock0[k % nv] = 1; } }
  const err = (a, b) => { // a 折叠到 b
    const o = a * 10, x = P[b * 3], y = P[b * 3 + 1], z = P[b * 3 + 2];
    const e = Q[o] * x * x + 2 * Q[o + 1] * x * y + 2 * Q[o + 2] * x * z + 2 * Q[o + 3] * x + Q[o + 4] * y * y + 2 * Q[o + 5] * y * z + 2 * Q[o + 6] * y + Q[o + 7] * z * z + 2 * Q[o + 8] * z + Q[o + 9];
    const dn = 1 - (N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2]);
    const dx = P[a * 3] - x, dy = P[a * 3 + 1] - y, dz = P[a * 3 + 2] - z;
    const l2 = dx * dx + dy * dy + dz * dz, dc = (C[a * 3] - C[b * 3]) / 255; if (l2 > ml2) return 1e9;
    return Math.abs(e) / (W[a] || 1) + (nrmW * dn + 0.12 * dc * dc) * l2; // 遮蔽差异也计入，防止明暗拉丝
  };
  const remap = new Uint32Array(nv), lock = new Uint8Array(nv), lim = maxErr * maxErr;
  for (let pass = 0; pass < 40 && idx.length / 3 > target; pass++) {
    const nt = idx.length / 3;
    const off = new Uint32Array(nv + 1); for (let i = 0; i < idx.length; i++) off[idx[i] + 1]++; for (let i = 0; i < nv; i++) off[i + 1] += off[i];
    const adj = new Uint32Array(idx.length), cur = off.slice(); for (let i = 0; i < idx.length; i++) adj[cur[idx[i]]++] = (i / 3) | 0;
    const ea = new Uint32Array(idx.length), eb = new Uint32Array(idx.length), ee = new Float32Array(idx.length); let m = 0;
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = idx[t + k], b = idx[t + (k + 1) % 3]; if (a > b) continue;
      const e1 = lock0[a] ? 1e9 : err(a, b), e2 = lock0[b] ? 1e9 : err(b, a), e = Math.min(e1, e2); if (e > lim) continue;
      if (e1 <= e2) { ea[m] = a; eb[m] = b; } else { ea[m] = b; eb[m] = a; } ee[m++] = e;
    }
    if (!m) break;
    const order = bucketSort(ee, m);
    for (let i = 0; i < nv; i++) remap[i] = i; lock.fill(0);
    let removed = 0; const goal = nt - target; const cap = ee[order[Math.min(m - 1, Math.floor(m * 0.45))]];
    for (let q = 0; q < m && removed < goal; q++) {
      const s = order[q]; if (ee[s] > cap && q > m * 0.45) break; const a = ea[s], b = eb[s]; if (lock[a] || lock[b]) continue;
      // 翻面检查
      let ok = true; const bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2]; let shared = 0;
      for (let r = off[a]; r < off[a + 1] && ok; r++) {
        const t = adj[r] * 3; let i1 = idx[t], i2 = idx[t + 1], i3 = idx[t + 2];
        if (i1 === b || i2 === b || i3 === b) { shared++; continue; }
        while (i1 !== a) { const w = i1; i1 = i2; i2 = i3; i3 = w; }
        if (lock[i2] === 2 || lock[i3] === 2) { ok = false; break; }
        const cx = P[i2 * 3], cy = P[i2 * 3 + 1], cz = P[i2 * 3 + 2], dx = P[i3 * 3] - cx, dy = P[i3 * 3 + 1] - cy, dz = P[i3 * 3 + 2] - cz;
        const ax = P[a * 3] - cx, ay = P[a * 3 + 1] - cy, az = P[a * 3 + 2] - cz, ex = bx - cx, ey = by - cy, ez = bz - cz;
        const n1x = dy * az - dz * ay, n1y = dz * ax - dx * az, n1z = dx * ay - dy * ax, n2x = dy * ez - dz * ey, n2y = dz * ex - dx * ez, n2z = dx * ey - dy * ex;
        const l1 = Math.sqrt(n1x * n1x + n1y * n1y + n1z * n1z), l2 = Math.sqrt(n2x * n2x + n2y * n2y + n2z * n2z);
        if (n1x * n2x + n1y * n2y + n1z * n2z < 0.35 * l1 * l2) { ok = false; break; }
        // 避免极细长三角形
        const L = Math.max(dx * dx + dy * dy + dz * dz, ex * ex + ey * ey + ez * ez, (ex - dx) ** 2 + (ey - dy) ** 2 + (ez - dz) ** 2); if (l2 < 0.09 * L) { ok = false; break; }
      }
      if (!ok || shared !== 2) continue;
      remap[a] = b; lock[a] = 2; lock[b] = 1; removed += 2;
      for (let r = off[a]; r < off[a + 1]; r++) { const t = adj[r] * 3; for (let k = 0; k < 3; k++) if (!lock[idx[t + k]]) lock[idx[t + k]] = 1; }
      const oa = a * 10, ob = b * 10; for (let k = 0; k < 10; k++) Q[ob + k] += Q[oa + k]; W[b] += W[a];
    }
    if (removed < nt * 0.002) break;
    const out = new Uint32Array(idx.length); let o = 0;
    for (let t = 0; t < idx.length; t += 3) { const a = remap[idx[t]], b = remap[idx[t + 1]], c = remap[idx[t + 2]]; if (a === b || b === c || a === c) continue; out[o++] = a; out[o++] = b; out[o++] = c; }
    idx = out.slice(0, o);
  }
  return { ...mesh, idx };
}
function bucketSort(e, m) {
  const f = new Float32Array(e.buffer, 0, m), u = new Uint32Array(e.buffer, 0, m), K = 1 << 14, cnt = new Uint32Array(K + 1), out = new Uint32Array(m);
  const key = (i) => (f[i] <= 0 ? 0 : (u[i] >>> 17));
  for (let i = 0; i < m; i++) cnt[key(i) + 1]++; for (let i = 0; i < K; i++) cnt[i + 1] += cnt[i];
  for (let i = 0; i < m; i++) out[cnt[key(i)]++] = i; return out;
}
