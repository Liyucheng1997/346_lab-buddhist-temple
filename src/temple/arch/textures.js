// 运行时 Canvas 彩绘：和玺/旋子彩画、六字真言天花、棂花、匾联、青砖、幡。每张同时产出贴金蒙版（G 粗糙 B 金属 R 凸起）
import * as THREE from 'three';
const cache = new Map();
const cached = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const rng = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
function tex(c, { color = true, wrap = true } = {}) { const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 12; return t; }
const FONT = '"KaiTi","STKaiti","Kaiti SC","FangSong","SimSun",serif';
const GOLD = '#d9a441', C = { blue: '#143a78', blue2: '#2f63a8', blue3: '#7fa6cc', green: '#12614a', green2: '#2f8f6c', green3: '#8fc4a6', red: '#8c1f14', red2: '#b5402c', white: '#e4dcc6', ink: '#0d1420' };

/** 双画布：颜色 + 贴金蒙版 */
class Paint {
  constructor(w, h, base, rough = 0.62) { this.w = w; this.h = h; [this.c, this.x] = canvas(w, h); [this.o, this.y] = canvas(w, h); this.x.fillStyle = base; this.x.fillRect(0, 0, w, h); this.base = `rgb(90,${rough * 255 | 0},0)`; this.y.fillStyle = this.base; this.y.fillRect(0, 0, w, h); for (const g of [this.x, this.y]) { g.lineCap = g.lineJoin = 'round'; } }
  each(fn) { for (const g of [this.x, this.y]) { g.save(); fn(g); g.restore(); } }
  fill(col, path) { this.x.fillStyle = col; this.y.fillStyle = this.base; for (const g of [this.x, this.y]) { g.beginPath(); path(g); g.fill(); } }
  line(col, w, path) { this.x.strokeStyle = col; this.y.strokeStyle = this.base; for (const g of [this.x, this.y]) { g.lineWidth = w; g.beginPath(); path(g); g.stroke(); } }
  gline(w, path) { this.x.strokeStyle = '#7a4d14'; this.x.lineWidth = w + 2.5; this.x.beginPath(); path(this.x); this.x.stroke(); this.x.strokeStyle = GOLD; this.y.strokeStyle = 'rgb(255,82,255)'; for (const g of [this.x, this.y]) { g.lineWidth = w; g.beginPath(); path(g); g.stroke(); } }
  gfill(path) { this.x.fillStyle = GOLD; this.y.fillStyle = 'rgb(255,86,255)'; for (const g of [this.x, this.y]) { g.beginPath(); path(g); g.fill(); } }
  out(opt) { // 陈旧感：细裂与褪色
    const { w, h } = this, r = rng(w * 7 + h), im = this.x.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 16; d[i] += n; d[i + 1] += n; d[i + 2] += n; } this.x.putImageData(im, 0, 0);
    return { map: tex(this.c, opt), orm: tex(this.o, { ...opt, color: false }) };
  }
}
/** 行龙：沿曲线的鳞身、鬃、角、爪 */
function dragon(p, cx, cy, L, H, dir = 1, turns = 2.6) {
  const N = 90, pt = (t) => { const x = cx + dir * (t - 0.5) * L, a = H * (0.30 + 0.10 * Math.sin(t * 5)) * (1 - 0.55 * Math.pow(Math.abs(t - 0.45) * 1.7, 3)); return [x, cy + Math.sin(t * Math.PI * turns + 0.5) * a]; }, wd = (t) => H * 0.115 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.13)), 0.65) * (t > 0.9 ? 0.92 : 1);
  const P = Array.from({ length: N + 1 }, (_, i) => pt(i / N)), nrm = (i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  // 四肢
  for (const [t, s] of [[0.30, 1], [0.40, -1], [0.66, 1], [0.76, -1]]) { const i = Math.round(t * N), [x, y] = P[i], [nx, ny] = nrm(i), q = s * H * 0.24, ex = x + nx * q + dir * H * 0.10, ey = y + ny * q; p.gline(H * 0.045, (g) => { g.moveTo(x, y); g.quadraticCurveTo(x + nx * q * 0.9 - dir * H * 0.06, y + ny * q * 0.6, ex, ey); }); for (let k = -2; k <= 2; k++) { const a = Math.atan2(ny * s, dir * 0.6) + k * 0.55; p.gline(H * 0.018, (g) => { g.moveTo(ex, ey); g.quadraticCurveTo(ex + Math.cos(a) * H * 0.07, ey + Math.sin(a) * H * 0.07, ex + Math.cos(a + 0.35) * H * 0.115, ey + Math.sin(a + 0.35) * H * 0.115); }); } }
  // 背鳍
  for (let i = 6; i < N - 6; i += 2) { const [x, y] = P[i], [nx, ny] = nrm(i), w = wd(i / N); p.gfill((g) => { g.moveTo(x - nx * w * 0.9 - dir * 3, y - ny * w * 0.9); g.lineTo(x - nx * (w + H * 0.05) - dir * H * 0.02, y - ny * (w + H * 0.05)); g.lineTo(x - nx * w * 0.9 + dir * 4, y - ny * w * 0.9); }); }
  p.gfill((g) => { for (let i = 0; i <= N; i++) { const [nx, ny] = nrm(i), w = wd(i / N); g[i ? 'lineTo' : 'moveTo'](P[i][0] - nx * w, P[i][1] - ny * w); } for (let i = N; i >= 0; i--) { const [nx, ny] = nrm(i), w = wd(i / N); g.lineTo(P[i][0] + nx * w, P[i][1] + ny * w); } });
  p.each((g) => { g.strokeStyle = g === p.x ? '#6b3f0e' : 'rgb(110,120,220)'; g.lineWidth = Math.max(1, H * 0.007); for (let i = 3; i < N - 2; i++) { const [nx, ny] = nrm(i), w = wd(i / N), a = Math.atan2(ny, nx); for (let k = -1; k <= 1; k++) { const o = (k + (i % 2 ? 0.5 : 0)) * w * 0.7; if (Math.abs(o) > w) continue; g.beginPath(); g.arc(P[i][0] + nx * o, P[i][1] + ny * o, w * 0.36, a + (dir > 0 ? 0 : Math.PI), a + Math.PI + (dir > 0 ? 0 : Math.PI)); g.stroke(); } } });
  // 尾
  { const [x, y] = P[0]; for (let k = -2; k <= 2; k++) p.gline(H * 0.02, (g) => { g.moveTo(x, y); g.quadraticCurveTo(x - dir * H * 0.12, y + k * H * 0.04, x - dir * H * 0.2, y + k * H * 0.09 + H * 0.03); }); }
  // 头
  { const [x, y] = P[N], s = H * 0.2; const X = (a) => x + dir * a * s, Y = (b) => y + b * s;
    for (let k = 0; k < 7; k++) p.gline(H * 0.022, (g) => { const a = 2.3 + k * 0.27; g.moveTo(X(-0.1), Y(0)); g.quadraticCurveTo(X(Math.cos(a) * 0.9), Y(-Math.sin(a) * 0.7 + 0.1), X(Math.cos(a) * 1.7), Y(-Math.sin(a) * 1.15 + 0.35)); });
    p.gfill((g) => { g.moveTo(X(-0.5), Y(-0.42)); g.quadraticCurveTo(X(0.25), Y(-0.85), X(0.75), Y(-0.45)); g.quadraticCurveTo(X(1.25), Y(-0.62), X(1.35), Y(-0.28)); g.quadraticCurveTo(X(0.9), Y(-0.02), X(0.55), Y(0.02)); g.quadraticCurveTo(X(0.95), Y(0.12), X(1.08), Y(0.38)); g.quadraticCurveTo(X(0.4), Y(0.62), X(-0.4), Y(0.42)); });
    for (const q of [0, 0.22]) p.gline(H * 0.024, (g) => { g.moveTo(X(-0.05 + q), Y(-0.55)); g.quadraticCurveTo(X(-0.4 + q), Y(-1.15), X(-1.1 + q), Y(-1.12)); g.moveTo(X(-0.45 + q), Y(-0.95)); g.lineTo(X(-0.5 + q), Y(-1.35)); });
    p.gline(H * 0.012, (g) => { g.moveTo(X(1.2), Y(-0.35)); g.bezierCurveTo(X(1.9), Y(-0.9), X(2.0), Y(0.2), X(2.5), Y(-0.35)); });
    p.fill('#fff8e8', (g) => g.arc(X(0.32), Y(-0.40), s * 0.13, 0, 7)); p.fill(C.ink, (g) => g.arc(X(0.36), Y(-0.40), s * 0.065, 0, 7)); p.line(C.red2, s * 0.09, (g) => { g.moveTo(X(1.0), Y(-0.08)); g.lineTo(X(0.3), Y(0.05)); }); }
}
const cloud = (p, x, y, s, col, col2) => { for (const [dx, dy, r] of [[-1.1, 0.25, 0.55], [-0.35, -0.25, 0.75], [0.55, 0, 0.65], [1.25, 0.35, 0.42]]) { p.fill(col, (g) => g.arc(x + dx * s, y + dy * s, r * s, 0, 7)); p.fill(col2, (g) => g.arc(x + dx * s, y + dy * s, r * s * 0.62, 0, 7)); p.gline(s * 0.09, (g) => g.arc(x + dx * s, y + dy * s, r * s, 0, 7)); } };
function pearl(p, x, y, r) { for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * 0.36; p.line(k % 2 ? C.red2 : '#d86a35', r * 0.34, (g) => { g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.quadraticCurveTo(x + Math.cos(a) * r * 1.8, y + Math.sin(a) * r * 1.9, x + Math.cos(a + 0.3) * r * 2.1, y + Math.sin(a) * r * 2.4); }); } p.fill(C.white, (g) => g.arc(x, y, r, 0, 7)); p.gline(r * 0.16, (g) => g.arc(x, y, r, 0, 7)); p.gline(r * 0.12, (g) => { g.arc(x, y, r * 0.5, 0, 4); }); }
/** 旋花：层层退晕的涡旋瓣 */
function whirl(p, x, y, R, cols, half = 0) {
  p.each((g) => {}); const draw = () => { [[1, 14], [0.68, 11], [0.38, 8]].forEach(([k, n], ri) => { const r = R * k; p.fill(cols[ri % 2 ? 1 : 0], (g) => g.arc(x, y, r, 0, 7)); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; const px = x + Math.cos(a) * r * 0.84, py = y + Math.sin(a) * r * 0.84, q = (r * Math.PI) / n * 0.92; p.fill(cols[2], (g) => g.arc(px, py, q, 0, 7)); p.fill(cols[ri % 2 ? 0 : 1], (g) => g.arc(px + Math.cos(a + 1.2) * q * 0.16, py + Math.sin(a + 1.2) * q * 0.16, q * 0.68, 0, 7)); p.gline(Math.max(1.4, R * 0.018), (g) => g.arc(px, py, q, a - 1.9, a + 2.1)); } }); p.fill(C.red, (g) => g.arc(x, y, R * 0.17, 0, 7)); p.gline(R * 0.05, (g) => g.arc(x, y, R * 0.17, 0, 7)); };
  if (half) { p.each((g) => { }); for (const g of [p.x, p.y]) { g.save(); g.beginPath(); g.rect(half < 0 ? x - R * 1.1 : x, 0, R * 1.1, p.h); g.clip(); } draw(); for (const g of [p.x, p.y]) g.restore(); } else draw();
}

/** 额枋彩画：一间一幅 */
export function caihua(kind = 'xuanzi') {
  return cached('caihua:' + kind, () => {
    const w = 2048, h = 320, p = new Paint(w, h, C.blue), hexi = kind === 'hexi', m = 16;
    const rect = (x0, x1, col) => p.fill(col, (g) => g.rect(x0, 0, x1 - x0, h));
    const band = (x, col, c2, c3) => { rect(x, x + 74, col); p.fill(c2, (g) => { g.rect(x + 9, m + 6, 8, h - 2 * m - 12); g.rect(x + 57, m + 6, 8, h - 2 * m - 12); }); for (let k = 0; k < 7; k++) { p.fill(c3, (g) => g.arc(x + 37, 34 + k * 42, 14, 0, 7)); p.gline(3, (g) => g.arc(x + 37, 34 + k * 42, 14, 0, 7)); p.gfill((g) => g.arc(x + 37, 34 + k * 42, 5, 0, 7)); } p.gline(6, (g) => { g.moveTo(x + 2, 0); g.lineTo(x + 2, h); g.moveTo(x + 72, 0); g.lineTo(x + 72, h); }); };
    // 找头
    for (const s of [0, 1]) {
      const X = (a) => (s ? w - a : a), B = (a, b, c) => (s ? rect(w - b, w - a, c) : rect(a, b, c));
      B(74, 300, C.green); B(300, 620, hexi ? C.green : C.blue);
      // 盒子
      const cx = X(187); p.fill(C.blue, (g) => { g.moveTo(cx, m + 8); g.quadraticCurveTo(cx + 96, h * 0.30, cx + 96, h / 2); g.quadraticCurveTo(cx + 96, h * 0.70, cx, h - m - 8); g.quadraticCurveTo(cx - 96, h * 0.7, cx - 96, h / 2); g.quadraticCurveTo(cx - 96, h * 0.3, cx, m + 8); }); p.gline(6, (g) => { g.moveTo(cx, m + 8); g.quadraticCurveTo(cx + 96, h * 0.30, cx + 96, h / 2); g.quadraticCurveTo(cx + 96, h * 0.70, cx, h - m - 8); g.quadraticCurveTo(cx - 96, h * 0.7, cx - 96, h / 2); g.quadraticCurveTo(cx - 96, h * 0.3, cx, m + 8); });
      whirl(p, cx, h / 2, hexi ? 78 : 72, [C.blue, C.blue2, C.blue3]);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cloud(p, cx + a * 88, h / 2 + b * 112, 15, C.green2, C.green3);
      if (hexi) { dragon(p, X(470), h * 0.5, 270, h * 0.78, s ? -1 : 1, 2); cloud(p, X(350), 66, 17, C.blue2, C.blue3); cloud(p, X(560), h - 58, 17, C.red2, '#d99a7c'); }
      else { whirl(p, X(460), h / 2, 118, [C.green, C.green2, C.green3]); whirl(p, X(318), 0, 92, [C.green, C.green2, C.green3]); whirl(p, X(318), h, 92, [C.green, C.green2, C.green3]); whirl(p, X(604), 0, 92, [C.green, C.green2, C.green3]); whirl(p, X(604), h, 92, [C.green, C.green2, C.green3]); }
      s ? band(w - 74, C.green, C.green2, C.green3) : band(0, C.green, C.green2, C.green3); s ? band(w - 374, C.blue, C.blue2, C.blue3) : band(300, C.blue, C.blue2, C.blue3);
    }
    // 枋心：尖端如意头
    const path = (o) => (g) => { g.moveTo(560 + o, h / 2); g.quadraticCurveTo(640 + o, h / 2 - 18, 664 + o, m + o * 0.55); g.lineTo(w - 664 - o, m + o * 0.55); g.quadraticCurveTo(w - 640 - o, h / 2 - 18, w - 560 - o, h / 2); g.quadraticCurveTo(w - 640 - o, h / 2 + 18, w - 664 - o, h - m - o * 0.55); g.lineTo(664 + o, h - m - o * 0.55); g.quadraticCurveTo(640 + o, h / 2 + 18, 560 + o, h / 2); };
    p.fill(C.green, path(-26)); p.gline(5, path(-26)); p.fill(C.blue3, path(0)); p.fill(C.blue2, path(10)); p.fill(C.blue, path(22)); p.gline(6, path(0));
    if (hexi) { dragon(p, w / 2 - 188, h / 2, 330, h * 0.86, 1); dragon(p, w / 2 + 188, h / 2, 330, h * 0.86, -1); pearl(p, w / 2, h / 2 + 8, 22); cloud(p, 720, 78, 15, C.green2, C.green3); cloud(p, w - 720, 78, 15, C.green2, C.green3); cloud(p, 860, h - 60, 15, C.red2, '#d99a7c'); cloud(p, w - 860, h - 60, 15, C.red2, '#d99a7c'); }
    else { // 锦枋心：缠枝莲
      p.gline(7, (g) => { for (let i = 0; i <= 60; i++) { const x = 700 + i * (w - 1400) / 60; g[i ? 'lineTo' : 'moveTo'](x, h / 2 + Math.sin(i / 60 * Math.PI * 4) * 62); } });
      for (let k = 0; k < 5; k++) { const x = 765 + k * (w - 1530) / 4, y = h / 2 + (k % 2 ? -14 : 14); for (let q = 2; q >= 0; q--) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + q * 0.39, r = 26 + q * 15; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.95; p.fill([C.white, '#d98a74', C.red2][q], (g) => g.ellipse(px, py, 21, 12, a, 0, 7)); p.gline(2.4, (g) => g.ellipse(px, py, 21, 12, a, 0, 7)); } p.gfill((g) => g.arc(x, y, 15, 0, 7)); }
      for (let k = 0; k < 16; k++) { const x = 700 + k * (w - 1400) / 15, y = h / 2 + Math.sin((x - 700) / (w - 1400) * Math.PI * 4) * 62, s = k % 2 ? 1 : -1; p.fill(C.green2, (g) => g.ellipse(x, y + s * 34, 20, 9, s * 0.8, 0, 7)); p.gline(2, (g) => g.ellipse(x, y + s * 34, 20, 9, s * 0.8, 0, 7)); }
    }
    p.gline(8, (g) => { g.moveTo(0, 6); g.lineTo(w, 6); g.moveTo(0, h - 6); g.lineTo(w, h - 6); });
    return p.out();
  });
}
/** 拱垫板：朱地火焰宝珠 */
export const dianban = () => cached('dianban', () => { const p = new Paint(512, 512, C.red); p.line(C.green, 34, (g) => g.rect(0, 0, 512, 512)); p.gline(7, (g) => g.rect(24, 24, 464, 464)); pearl(p, 256, 318, 62); for (const s of [-1, 1]) cloud(p, 256 + s * 150, 390, 26, C.red2, '#d99a7c'); return p.out(); });
/** 六字真言天花 */
export const tianhua = () => cached('tianhua', () => {
  const N = 1024, p = new Paint(N, N, C.green2), c = N / 2; p.fill(C.green, (g) => g.rect(58, 58, N - 116, N - 116)); p.gline(12, (g) => g.rect(58, 58, N - 116, N - 116)); p.gline(5, (g) => g.rect(84, 84, N - 168, N - 168));
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { cloud(p, c + a * 330, c + b * 330, 46, a * b > 0 ? C.red2 : C.blue2, a * b > 0 ? '#d99a7c' : C.blue3); cloud(p, c + a * 360, c + b * 258, 24, C.green3, '#cdb98c'); }
  p.fill(C.blue3, (g) => g.arc(c, c, 372, 0, 7)); p.fill(C.blue2, (g) => g.arc(c, c, 356, 0, 7)); p.fill(C.blue, (g) => g.arc(c, c, 336, 0, 7)); p.gline(12, (g) => g.arc(c, c, 372, 0, 7));
  [...'唵嘛呢叭咪吽'].forEach((ch, i) => { const a = -Math.PI / 2 + i / 6 * 6.283, x = c + Math.cos(a) * 214, y = c + Math.sin(a) * 214; p.fill([C.red2, C.green2][i % 2], (g) => g.arc(x, y, 98, 0, 7)); p.fill('#cdb98c', (g) => g.arc(x, y, 80, 0, 7)); p.gline(7, (g) => g.arc(x, y, 98, 0, 7)); p.gline(4, (g) => g.arc(x, y, 80, 0, 7)); p.each((g) => { g.fillStyle = g === p.x ? '#8a1c12' : p.base; g.font = `bold 104px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, x, y + 6); }); });
  p.fill(C.red, (g) => g.arc(c, c, 92, 0, 7)); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; p.fill(i % 2 ? '#d98a74' : '#cdb98c', (g) => g.ellipse(c + Math.cos(a) * 58, c + Math.sin(a) * 58, 30, 14, a, 0, 7)); p.gline(3, (g) => g.ellipse(c + Math.cos(a) * 58, c + Math.sin(a) * 58, 30, 14, a, 0, 7)); } p.gfill((g) => g.arc(c, c, 26, 0, 7)); p.gline(8, (g) => g.arc(c, c, 92, 0, 7));
  return p.out();
});
/** 棂心：三交六椀菱花 / 步步锦 */
export function lattice(kind = 'sanjiao') {
  return cached('lattice:' + kind, () => {
    const w = 768, h = 1536; const [c, x] = canvas(w, h), [o, y] = canvas(w, h); y.fillStyle = 'rgb(120,140,0)'; y.fillRect(0, 0, w, h); x.lineCap = 'round';
    const L = (col, wd, f) => { x.strokeStyle = col; x.lineWidth = wd; f(x); };
    if (kind === 'sanjiao') {
      const sp = 76; const lines = (g) => { for (const a of [0, Math.PI / 3, -Math.PI / 3]) { const dx = Math.sin(a), dy = Math.cos(a); for (let k = -34; k < 34; k++) { const ox = w / 2 + dy * k * sp, oy = h / 2 - dx * k * sp; g.beginPath(); g.moveTo(ox - dx * 2200, oy - dy * 2200); g.lineTo(ox + dx * 2200, oy + dy * 2200); g.stroke(); } } };
      L('#3a0a06', 19, lines); L('#7c1a10', 13, lines); L('#a3301f', 4, lines); const b = sp / Math.cos(Math.PI / 6);
      for (let i = -14; i < 15; i++) for (let j = -24; j < 25; j++) { const px = w / 2 + i * sp, py = h / 2 + j * b + (i % 2 ? b / 2 : 0); if (px < -40 || px > w + 40 || py < -40 || py > h + 40) continue; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; x.fillStyle = '#6d150d'; x.beginPath(); x.ellipse(px + Math.cos(a) * 19, py + Math.sin(a) * 19, 17, 10, a, 0, 7); x.fill(); x.strokeStyle = '#a3301f'; x.lineWidth = 2; x.stroke(); } x.fillStyle = GOLD; x.beginPath(); x.arc(px, py, 8, 0, 7); x.fill(); y.fillStyle = 'rgb(255,80,255)'; y.beginPath(); y.arc(px, py, 8, 0, 7); y.fill(); }
    } else { const g1 = (g) => { for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.stroke(); } for (let j = 0; j <= 16; j++) { g.beginPath(); g.moveTo(0, j * h / 16); g.lineTo(w, j * h / 16); g.stroke(); } }; L('#3a0a06', 20, g1); L('#7c1a10', 13, g1); L('#a3301f', 4, g1); }
    return { map: tex(c, { wrap: false }), orm: tex(o, { wrap: false, color: false }) };
  });
}
export function plaque(text, { w = 1536, h = 576, bg = '#0c2350', rtl = true } = {}) {
  return cached('plaque:' + text + bg, () => {
    const p = new Paint(w, h, bg, 0.35); p.gline(14, (g) => g.rect(18, 18, w - 36, h - 36)); p.gline(5, (g) => g.rect(46, 46, w - 92, h - 92)); const ch = rtl ? [...text].reverse() : [...text], n = ch.length, s = Math.min(h * 0.66, (w - 190) / n * 0.92);
    for (const g of [p.x, p.y]) { g.font = `900 ${s}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; ch.forEach((c, i) => { const X = w / 2 + (i - (n - 1) / 2) * Math.min(s * 1.14, (w - 170) / n), Y = h / 2 + s * 0.03; if (g === p.x) { g.fillStyle = '#4a2b08'; g.fillText(c, X + 5, Y + 6); g.fillStyle = GOLD; g.strokeStyle = GOLD; } else { g.fillStyle = g.strokeStyle = 'rgb(255,72,255)'; } g.lineWidth = s * 0.022; g.strokeText(c, X, Y); g.fillText(c, X, Y); }); }
    return p.out({ wrap: false });
  });
}
export function couplet(text, { w = 256, h = 1792, bg = '#0d0a08' } = {}) {
  return cached('couplet:' + text, () => { const p = new Paint(w, h, bg, 0.3); p.gline(8, (g) => g.rect(12, 12, w - 24, h - 24)); const ch = [...text], n = ch.length, s = Math.min(w * 0.72, (h - 110) / n * 0.94); for (const g of [p.x, p.y]) { g.font = `900 ${s}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = g === p.x ? GOLD : 'rgb(255,72,255)'; ch.forEach((c, i) => g.fillText(c, w / 2, 55 + (h - 110) * (i + 0.5) / n)); } return p.out({ wrap: false }); });
}
/** 碑刻文字 */
export const stoneText = (text) => cached('st:' + text, () => { const w = 512, h = 1280, [c, x] = canvas(w, h), [o, y] = canvas(w, h); x.fillStyle = '#8b867b'; x.fillRect(0, 0, w, h); y.fillStyle = '#000'; y.fillRect(0, 0, w, h); const ch = [...text], rows = 16, cols = 8, s = h / rows * 0.72; for (const g of [x, y]) { g.font = `bold ${s}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = g === x ? '#4b463d' : '#fff'; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const k = i * rows + j; if (k >= rows * cols - 5) continue; g.fillText(ch[k % ch.length], w - (i + 0.5) * w / cols, (j + 0.5) * h / rows); } } return { map: tex(c, { wrap: false }), orm: tex(o, { wrap: false, color: false }) }; });
export const brick = () => cached('brick', () => { const N = 1024, [c, x] = canvas(N, N), r = rng(41); x.fillStyle = '#4b4a47'; x.fillRect(0, 0, N, N); const bh = 64, bw = 256; for (let j = 0; j < 16; j++) for (let i = -1; i < 5; i++) { const v = 0.78 + r() * 0.36; x.fillStyle = `rgb(${86 * v | 0},${87 * v | 0},${88 * v | 0})`; x.fillRect(i * bw + (j % 2 ? bw / 2 : 0) + 3, j * bh + 3, bw - 6, bh - 6); } return tex(c); });
export const bannerCloth = (col) => cached('b' + col, () => { const w = 256, h = 1792, [c, x] = canvas(w, h); x.fillStyle = col; x.fillRect(0, 0, w, h); x.strokeStyle = '#d6a445'; x.lineWidth = 7; x.strokeRect(14, 14, w - 28, h - 28); x.fillStyle = '#e2b458'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `bold 170px ${FONT}`; const t = [...'南无本师释迦牟尼佛']; t.forEach((q, i) => x.fillText(q, w / 2, 130 + i * (h - 230) / (t.length - 1))); return tex(c, { wrap: false }); });
/** 隔扇裙板：如意云头贴金 */
export const panel = () => cached('panel', () => { const w = 512, h = 640, p = new Paint(w, h, '#5e120b', 0.45), c = w / 2; p.gline(9, (g) => g.rect(34, 34, w - 68, h - 68)); p.line('#7c2012', 20, (g) => g.rect(60, 60, w - 120, h - 120));
  const ruyi = (g, y, s, d) => { g.moveTo(c, y + d * s * 0.9); g.bezierCurveTo(c - s * 1.7, y + d * s * 0.8, c - s * 1.9, y - d * s * 0.7, c - s * 0.75, y - d * s * 0.55); g.bezierCurveTo(c - s * 0.2, y - d * s * 0.5, c - s * 0.35, y - d * s * 1.25, c, y - d * s * 1.35); g.bezierCurveTo(c + s * 0.35, y - d * s * 1.25, c + s * 0.2, y - d * s * 0.5, c + s * 0.75, y - d * s * 0.55); g.bezierCurveTo(c + s * 1.9, y - d * s * 0.7, c + s * 1.7, y + d * s * 0.8, c, y + d * s * 0.9); };
  p.gline(11, (g) => { ruyi(g, 215, 78, 1); }); p.gline(11, (g) => { ruyi(g, h - 215, 78, -1); }); p.gline(8, (g) => { g.moveTo(c, 285); g.lineTo(c, h - 285); g.arc(c, h / 2, 34, 0, 7); }); p.gfill((g) => g.arc(c, h / 2, 15, 0, 7)); for (const s of [-1, 1]) p.gline(8, (g) => { g.moveTo(c + s * 20, h / 2); g.bezierCurveTo(c + s * 90, h / 2 - 60, c + s * 160, h / 2 - 10, c + s * 120, h / 2 + 30); }); return p.out({ wrap: false }); });
/** 宝相花：三层退晕如意瓣 */
function baoxiang(p, x, y, R, pal = [['#7d1d12', '#b5492f', '#dba27c'], ['#12495a', '#2f7f86', '#a9cfc0'], ['#7d1d12', '#c0603f', '#e8c39a']]) {
  [[1, 8, 0], [0.70, 8, 0.39], [0.42, 6, 0]].forEach(([k, n, o], i) => { const r = R * k; for (let j = 0; j < n; j++) { const a = j / n * 6.283 + o, w = r * Math.sin(Math.PI / n) * 1.12; const pt = (u, v) => [x + Math.cos(a) * u - Math.sin(a) * v, y + Math.sin(a) * u + Math.cos(a) * v], path = (q) => (g) => { const P = [[r * 0.25, 0], [r * 0.45, w * 1.05 * q], [r * 0.86, w * 1.0 * q], [r * (0.62 + 0.30 * q), w * 0.28 * q], [r * (0.5 + 0.5 * q), 0]]; g.moveTo(...pt(...P[0])); g.bezierCurveTo(...pt(...P[1]), ...pt(...P[2]), ...pt(...P[3])); g.lineTo(...pt(...P[4])); g.lineTo(...pt(P[3][0], -P[3][1])); g.bezierCurveTo(...pt(P[2][0], -P[2][1]), ...pt(P[1][0], -P[1][1]), ...pt(...P[0])); }; p.fill(pal[i][2], path(1)); p.fill(pal[i][1], path(0.8)); p.fill(pal[i][0], path(0.58)); p.gline(Math.max(2, R * 0.022), path(1)); } }); p.gfill((g) => g.arc(x, y, R * 0.13, 0, 7)); for (let j = 0; j < 8; j++) p.gfill((g) => g.arc(x + Math.cos(j * 0.785) * R * 0.2, y + Math.sin(j * 0.785) * R * 0.2, R * 0.028, 0, 7)); }
/** 卷草：主藤两侧交替生出涡卷叶 */
function scroll(p, pts, s, gold = true) { const L = gold ? (w, f) => p.gline(w, f) : (w, f) => p.line(C.green2, w, f); L(s * 0.13, (g) => { g.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) { const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; g.quadraticCurveTo(...pts[i], ...m); } g.lineTo(...pts[pts.length - 1]); });
  for (let i = 1; i < pts.length - 1; i++) { const [x, y] = pts[i], dx = pts[i + 1][0] - pts[i - 1][0], dy = pts[i + 1][1] - pts[i - 1][1], a = Math.atan2(dy, dx), d = i % 2 ? 1 : -1; const T = (u, v) => [x + Math.cos(a) * u - Math.sin(a) * v * d, y + Math.sin(a) * u + Math.cos(a) * v * d]; L(s * 0.10, (g) => { g.moveTo(...T(-s * 0.4, 0)); for (let k = 0; k <= 22; k++) { const q = k / 22 * 5.4, r = s * 0.62 * (1 - k / 26); g.lineTo(...T(s * 0.35 + Math.sin(q) * r, s * 0.72 - Math.cos(q) * r)); } }); for (const [u, v, q] of [[-0.35, 0.55, -0.9], [0.1, -0.45, 0.7], [0.75, 0.25, 0.3]]) { const c = T(u * s, v * s); p.gfill((g) => g.ellipse(c[0], c[1], s * 0.27, s * 0.095, a + q * d, 0, 7)); } } }
/** 沥粉贴金缠枝宝相花柱：横轴为柱高，纵轴为周长 */
export const dragonCol = () => cached('dragonCol', () => { const w = 2048, h = 768, p = new Paint(w, h, '#5a110a', 0.4); for (const o of [0, h / 2]) { const pts = []; for (let i = 0; i <= 18; i++) pts.push([170 + i * (w - 340) / 18, o + h / 4 + Math.sin(i / 18 * Math.PI * 6 + (o ? Math.PI : 0)) * h * 0.13]); scroll(p, pts, 66); for (let i = 0; i < 6; i++) baoxiang(p, 170 + (i + 0.5) * (w - 340) / 6, o + h / 4 + Math.sin((i + 0.5) * Math.PI + (o ? Math.PI : 0)) * h * -0.09, 74); } for (const x of [0, w - 150]) { p.fill(C.blue, (g) => g.rect(x, 0, 150, h)); for (let k = 0; k < 6; k++) baoxiang(p, x + 75, (k + 0.5) * h / 6, 56); p.gline(8, (g) => { g.moveTo(x + 6, 0); g.lineTo(x + 6, h); g.moveTo(x + 144, 0); g.lineTo(x + 144, h); }); } return p.out(); });
/** 织锦：幢幡、桌围 */
export const brocade = (base = '#7a1a12') => cached('br' + base, () => { const N = 768, p = new Paint(N, N, base, 0.7); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const x = (i + 0.5) * N / 3, y = (j + 0.5) * N / 3; for (let q = 1; q >= 0; q--) for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + q * 0.39, r = 24 + q * 24; p.fill(q ? '#c98a2c' : '#e6d3a0', (g) => g.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, 22, 11, a, 0, 7)); } p.gfill((g) => g.arc(x, y, 15, 0, 7)); p.gline(5, (g) => { g.moveTo(x, y - N / 6); g.lineTo(x + N / 6, y); g.lineTo(x, y + N / 6); g.lineTo(x - N / 6, y); g.closePath(); }); } return p.out(); });

/** 屏壁：贴金缠枝宝相 */
export const dragonScreen = () => cached('dscreen', () => { const w = 1024, h = 1280, p = new Paint(w, h, '#5c120b', 0.5), cx = w / 2, cy = h / 2; for (const s of [-1, 1]) for (const t of [-1, 1]) { const Q = (a, c) => [cx + s * a, cy + t * c]; scroll(p, [Q(40, 250), Q(150, 330), Q(270, 270), Q(350, 370), Q(300, 480), Q(170, 500), Q(70, 440)], 70); scroll(p, [Q(260, 40), Q(350, 120), Q(300, 210), Q(400, 260), Q(430, 180)], 58); baoxiang(p, ...Q(330, 440), 92); baoxiang(p, ...Q(395, 40), 66); } baoxiang(p, cx, cy, 262); baoxiang(p, cx, cy - 470, 112); baoxiang(p, cx, cy + 470, 112); p.gline(10, (g) => g.rect(26, 26, w - 52, h - 52)); p.gline(4, (g) => g.rect(48, 48, w - 96, h - 96)); return p.out({ wrap: false }); });
