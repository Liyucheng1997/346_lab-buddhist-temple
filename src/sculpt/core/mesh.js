// 分块（tile）窄带 Surface Nets：每块可在不同线程中独立求值，最后按全局单元号缝合成无缝网格。
// 顶点属性不再是“颜色”，而是三个雕塑量：r = 细部遮蔽 AO，g = 曲率（>0.5 凸棱，<0.5 凹缝），b = 色调（tint）。
export const TILE = 31; // 每块负责 31³ 个单元，额外多算低侧一层用于与相邻块接缝
const B = 4;

export function planPart(part, q = 1) {
  const h = part.h * q, a = part.bmin, b = part.bmax;
  const n = [0, 1, 2].map((i) => Math.ceil((b[i] - a[i]) / h) + 1);
  const tiles = [];
  const S = part.S, rad = (TILE + 1) * h * Math.sqrt(3) * 0.5;
  for (let k = 0; k < n[2] - 1; k += TILE) for (let j = 0; j < n[1] - 1; j += TILE) for (let i = 0; i < n[0] - 1; i += TILE) {
    const c = (TILE - 1) / 2;
    const d = S.eval(a[0] + (i + c) * h, a[1] + (j + c) * h, a[2] + (k + c) * h);
    if (Math.abs(d) < rad * 1.7) tiles.push([i, j, k, Math.abs(d)]);
  }
  return { h, n, tiles };
}

const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

export function meshTile(part, plan, tile) {
  const S = part.S, { h, n } = plan, [nx, ny, nz] = n;
  const ox = part.bmin[0], oy = part.bmin[1], oz = part.bmin[2];
  const N = TILE + 1;            // 单元数（含低侧重叠层）
  const M = N + 1;               // 节点数
  const i0 = tile[0] - 1, j0 = tile[1] - 1, k0 = tile[2] - 1;
  const X = (i) => ox + (i0 + i) * h, Y = (j) => oy + (j0 + j) * h, Z = (k) => oz + (k0 + k) * h;
  const rad = N * h * Math.sqrt(3) * 0.5;
  const mc = N / 2, ccx = X(mc), ccy = Y(mc), ccz = Z(mc);
  const L0 = S.cull(ccx, ccy, ccz, rad + 4 * h, S.eval(ccx, ccy, ccz));
  const nb = N / B, cn = nb + 1;
  const coarse = new Float32Array(cn * cn * cn);
  for (let k = 0; k < cn; k++) for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) coarse[i + cn * (j + cn * k)] = S.eval(X(i * B), Y(j * B), Z(k * B), L0);
  const field = new Float32Array(M * M * M), done = new Uint8Array(M * M * M);
  const thr = B * h * 1.12;
  const blocks = [], lists = new Array(nb * nb * nb);
  for (let k = 0; k < nb; k++) for (let j = 0; j < nb; j++) for (let i = 0; i < nb; i++) {
    let mn = 1e9, pos = 0, neg = 0;
    for (let c = 0; c < 8; c++) { const v = coarse[i + (c & 1) + cn * (j + ((c >> 1) & 1) + cn * (k + ((c >> 2) & 1)))]; if (Math.abs(v) < mn) mn = Math.abs(v); if (v > 0) pos++; else neg++; }
    if (mn < thr || (pos && neg)) {
      const x = X(i * B + B / 2), y = Y(j * B + B / 2), z = Z(k * B + B / 2);
      lists[i + nb * (j + nb * k)] = L0.length < 6 ? L0 : cullFrom(S, L0, x, y, z, B * h * 0.87 + 3 * h);
      blocks.push([i, j, k]);
    } else {
      const v = pos ? thr : -thr;
      for (let c = 0; c <= B; c++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) { const id = i * B + a + M * (j * B + b + M * (k * B + c)); if (!done[id]) field[id] = v; }
    }
  }
  if (!blocks.length) return null;
  for (const [bi, bj, bk] of blocks) {
    const L = lists[bi + nb * (bj + nb * bk)];
    for (let k = bk * B; k <= bk * B + B; k++) for (let j = bj * B; j <= bj * B + B; j++) for (let i = bi * B; i <= bi * B + B; i++) {
      const id = i + M * (j + M * k); if (done[id]) continue; done[id] = 1;
      field[id] = S.eval(X(i), Y(j), Z(k), L);
    }
  }
  const excl = (part.exclude || []).map((b) => { const m = 3 * h + 0.002; return [b[0][0] + m, b[0][1] + m, b[0][2] + m, b[1][0] - m, b[1][1] - m, b[1][2] - m]; }); // 与精细分块留出重叠
  const cv = new Float32Array(8), cell = new Int32Array(N * N * N).fill(-1);
  const pos = [], keys = [], vl = [];
  for (const [bi, bj, bk] of blocks) {
    const bl = bi + nb * (bj + nb * bk);
    for (let k = bk * B; k < bk * B + B; k++) for (let j = bj * B; j < bj * B + B; j++) for (let i = bi * B; i < bi * B + B; i++) {
      const gi = i0 + i, gj = j0 + j, gk = k0 + k;
      if (gi < 0 || gj < 0 || gk < 0 || gi >= nx - 1 || gj >= ny - 1 || gk >= nz - 1) continue;
      let mask = 0;
      for (let c = 0; c < 8; c++) { const v = field[i + (c & 1) + M * (j + ((c >> 1) & 1) + M * (k + ((c >> 2) & 1)))]; cv[c] = v; if (v < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      if (excl.length) {
        const px = X(i + 0.5), py = Y(j + 0.5), pz = Z(k + 0.5); let skip = false;
        for (const e of excl) if (px > e[0] && px < e[3] && py > e[1] && py < e[4] && pz > e[2] && pz < e[5]) { skip = true; break; }
        if (skip) continue;
      }
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (let e = 0; e < 12; e++) {
        const a = EDGES[e][0], bb = EDGES[e][1], va = cv[a], vb = cv[bb];
        if ((va < 0) === (vb < 0)) continue;
        const t = va / (va - vb);
        const ax = a & 1, ay = (a >> 1) & 1, az = (a >> 2) & 1;
        sx += ax + ((bb & 1) - ax) * t; sy += ay + (((bb >> 1) & 1) - ay) * t; sz += az + (((bb >> 2) & 1) - az) * t; cnt++;
      }
      cell[i + N * (j + N * k)] = keys.length;
      keys.push(gi + nx * (gj + ny * gk)); vl.push(bl);
      pos.push(X(i + sx / cnt), Y(j + sy / cnt), Z(k + sz / cnt));
    }
  }
  const idx = [];
  const C = (i, j, k) => cell[i + N * (j + N * k)];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (const [bi, bj, bk] of blocks) {
    for (let k = Math.max(1, bk * B); k < bk * B + B; k++) for (let j = Math.max(1, bj * B); j < bj * B + B; j++) for (let i = Math.max(1, bi * B); i < bi * B + B; i++) {
      const id = i + M * (j + M * k), ins = field[id] < 0;
      if ((field[id + 1] < 0) !== ins) quad(C(i, j - 1, k - 1), C(i, j, k - 1), C(i, j, k), C(i, j - 1, k), !ins);
      if ((field[id + M] < 0) !== ins) quad(C(i - 1, j, k - 1), C(i - 1, j, k), C(i, j, k), C(i, j, k - 1), !ins);
      if ((field[id + M * M] < 0) !== ins) quad(C(i - 1, j - 1, k), C(i, j - 1, k), C(i, j, k), C(i - 1, j, k), !ins);
    }
  }
  if (!idx.length) return null;
  // ---- 投影、法线、曲率、细部遮蔽 ----
  const nv = keys.length, P = new Float32Array(pos), Nn = new Float32Array(nv * 3), col = new Uint8Array(nv * 3);
  const e = part.eps ?? h * 0.5, rc = part.curvR ?? h * 1.8, aoR = part.aoR ?? h * 3;
  const pal = S.palette;
  const g = [0, 0, 0, 0];
  const grad = (x, y, z, L) => {
    const a = S.eval(x + e, y - e, z - e, L), b = S.eval(x - e, y - e, z + e, L), c = S.eval(x - e, y + e, z - e, L), d = S.eval(x + e, y + e, z + e, L);
    const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d, l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    g[0] = gx / l; g[1] = gy / l; g[2] = gz / l; g[3] = (a + b + c + d) * 0.25 / Math.max(l / (4 * e), 0.35);
  };
  for (let v = 0; v < nv; v++) {
    let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    const L = lists[vl[v]];
    for (let it = 0; it < 2; it++) {
      grad(x, y, z, L);
      const s = Math.max(-h * 0.6, Math.min(h * 0.6, g[3]));
      x -= g[0] * s; y -= g[1] * s; z -= g[2] * s;
    }
    grad(x, y, z, L);
    if (part.exclude) for (const b of part.exclude) { // 重叠带略微内收，让精细分块的表面在外
      const dp = Math.min(x - b[0][0], b[1][0] - x, y - b[0][1], b[1][1] - y, z - b[0][2], b[1][2] - z); if (dp > 0) { const s = Math.min(0.45 * h, dp * 0.3); x -= g[0] * s; y -= g[1] * s; z -= g[2] * s; break; }
    }
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
    Nn[v * 3] = g[0]; Nn[v * 3 + 1] = g[1]; Nn[v * 3 + 2] = g[2];
    // 曲率：两点沿切向的抬升量（两正交切向），比拉普拉斯更稳
    const lx = Math.abs(g[1]) < 0.9 ? 0 : 1, ly = Math.abs(g[1]) < 0.9 ? 1 : 0;
    let tx = ly * g[2], ty = -lx * g[2], tz = lx * g[1] - ly * g[0]; const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const bx = g[1] * tz - g[2] * ty, by = g[2] * tx - g[0] * tz, bz = g[0] * ty - g[1] * tx;
    const cu = (S.eval(x + tx * rc, y + ty * rc, z + tz * rc, L) + S.eval(x - tx * rc, y - ty * rc, z - tz * rc, L) + S.eval(x + bx * rc, y + by * rc, z + bz * rc, L) + S.eval(x - bx * rc, y - by * rc, z - bz * rc, L)) / (4 * rc);
    let occ = 0, ws = 0;
    for (let s = 1; s <= 4; s++) { const t = aoR * s; const dd = S.eval(x + g[0] * t, y + g[1] * t, z + g[2] * t, L0); occ += Math.min(1, Math.max(0, (t - dd) / t)) / s; ws += 1 / s; }
    const m = S.matAt(x, y, z, L), pm = pal[m];
    col[v * 3] = Math.round(255 * Math.max(0, Math.min(1, 1 - 1.15 * occ / ws)));
    col[v * 3 + 1] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + cu * 1.1)));
    col[v * 3 + 2] = Math.round(255 * (pm?.tint ?? 0.5));
  }
  return { pos: P, nrm: Nn, col, keys: new Float64Array(keys), idx: new Uint32Array(idx) };
}

function cullFrom(S, L0, x, y, z, rb) {
  const save = S.prims; S.prims = L0;
  const out = S.cull(x, y, z, rb, S.eval(x, y, z, L0));
  S.prims = save; return out;
}

// 缝合各块（重叠层的顶点按全局单元号去重）
export function mergeTiles(list) {
  let nv = 0, ni = 0;
  for (const t of list) { nv += t.keys.length; ni += t.idx.length; }
  const map = new Map(), P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), C = new Uint8Array(nv * 3), I = new Uint32Array(ni);
  let v = 0, o = 0;
  for (const t of list) {
    const m = t.keys.length, re = new Uint32Array(m);
    for (let i = 0; i < m; i++) {
      const k = t.keys[i]; let id = map.get(k);
      if (id === undefined) { id = v++; map.set(k, id); for (let c = 0; c < 3; c++) { P[id * 3 + c] = t.pos[i * 3 + c]; Nn[id * 3 + c] = t.nrm[i * 3 + c]; C[id * 3 + c] = t.col[i * 3 + c]; } }
      re[i] = id;
    }
    for (let i = 0; i < t.idx.length; i++) I[o++] = re[t.idx[i]];
  }
  return compact({ pos: P, nrm: Nn, col: C, idx: I });
}

// 去掉未引用的顶点，并按首次使用顺序重排（利于压缩与顶点缓存）
export function compact(m) {
  const n = m.pos.length / 3, re = new Int32Array(n).fill(-1), I = new Uint32Array(m.idx.length); let c = 0;
  for (let i = 0; i < I.length; i++) { const a = m.idx[i]; if (re[a] < 0) re[a] = c++; I[i] = re[a]; }
  const P = new Float32Array(c * 3), N = new Float32Array(c * 3), C = new Uint8Array(c * 3);
  for (let i = 0; i < n; i++) { const r = re[i]; if (r < 0) continue; for (let k = 0; k < 3; k++) { P[r * 3 + k] = m.pos[i * 3 + k]; N[r * 3 + k] = m.nrm[i * 3 + k]; C[r * 3 + k] = m.col[i * 3 + k]; } }
  return { pos: P, nrm: N, col: C, idx: I };
}
