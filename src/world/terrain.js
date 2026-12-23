// 孤峰与群山：寺院坐落的山顶台地、登山脊、后山塔台、四周奇峰与远岭（单张极坐标高度场）
import * as THREE from 'three';
import { NOISE_GLSL } from '../engine/globals.js';

// ---------- CPU 噪声 ----------
const P = new Uint8Array(512); { let s = 20261223; const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const GX = [1, -1, 1, -1, 1.414, -1.414, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1.414, -1.414];
export function gnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const g = (h, a, b) => GX[h & 7] * a + GY[h & 7] * b;
  const a = g(P[P[X] + Y], xf, yf), b = g(P[P[X + 1] + Y], xf - 1, yf), c = g(P[P[X] + Y + 1], xf, yf - 1), d = g(P[P[X + 1] + Y + 1], xf - 1, yf - 1);
  const m = a + (b - a) * u, n = c + (d - c) * u; return (m + (n - m) * v) * 0.72;
}
const fbm = (x, y, o = 5) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * gnoise(x, y); const t = x * 1.6 + y * 1.2; y = -x * 1.2 + y * 1.6 + 5.3; x = t + 3.1; a *= 0.5; } return s; };
const ridge = (x, y, o = 5) => { let s = 0, a = 0.55, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(gnoise(x, y)) * 1.9; n = Math.max(0, n); n *= n; s += a * n * w; w = Math.min(1, n * 1.6); const t = x * 1.6 + y * 1.2; y = -x * 1.2 + y * 1.6 + 1.7; x = t + 9.2; a *= 0.5; } return s; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- 台地 ----------
export const SITE = { halfW: 47, zS: 88, zN: -72, r: 14, pagoda: { x: 0, z: -108, y: 9, r: 27 }, stair: { z0: 88, z1: 176, y1: -48, w: 7 } };
const rbox = (x, z, cx, cz, hw, hd, r) => { const qx = Math.abs(x - cx) - hw + r, qz = Math.abs(z - cz) - hd + r; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r; };

const PEAKS = [ // x, z, 顶高, 半径, 陡峭
  [-150, -95, 34, 46, 2.6], [-190, 30, 12, 34, 3.2], [168, -140, 52, 58, 2.4], [150, 20, 6, 30, 3.4], [-105, -230, 88, 78, 2.2], [95, -260, 70, 60, 2.6], [215, -40, 26, 38, 3.0],
  [-250, -170, 74, 70, 2.3], [-125, 150, -2, 30, 3.0], [140, 135, 2, 34, 3.0], [262, 90, 20, 44, 2.7], [-285, 95, 30, 50, 2.6], [20, -330, 120, 96, 2.0], [-60, 285, 8, 44, 2.6], [85, 300, 4, 38, 2.8],
  [330, -220, 96, 92, 2.1], [-380, -60, 70, 80, 2.3], [-210, 260, 14, 46, 2.7], [250, 255, 18, 52, 2.6], [390, 40, 52, 66, 2.5],
];
// 每座峰由主峰与若干附峰簇成
const SPIRES = []; { let q = 77; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (const [px, pz, ph, pr, pk] of PEAKS) { SPIRES.push([px, pz, ph, pr * 0.62, 3.4 + r() * 1.6, r() * 9]); const n = 4 + Math.floor(r() * 4); for (let i = 0; i < n; i++) { const a = r() * 6.283, d = pr * (0.35 + r() * 0.55); SPIRES.push([px + Math.cos(a) * d, pz + Math.sin(a) * d, ph * (0.35 + r() * 0.6) - 14 - r() * 34, pr * (0.22 + r() * 0.24), 4.2 + r() * 2.4, r() * 9]); } } }
export function heightAt(x, z) {
  const R = Math.hypot(x, z + 10);
  // 谷底与远岭
  let h = -118 + 26 * fbm(x * 0.006, z * 0.006, 4);
  const far = ss(420, 1100, R);
  if (far > 0) h += far * (ridge(x * 0.00125 + 4, z * 0.00125, 6) * 420 - 95) * (0.72 + 0.4 * ss(-0.35, 0.35, gnoise(x * 0.0009, z * 0.0009))) * (z < 0 ? 1.12 : 0.74);
  // 奇峰：群柱攒立，陡壁垂直节理
  if (R < 640) {
    const w1 = fbm(x * 0.016, z * 0.016, 4), w2 = fbm(x * 0.016 + 9, z * 0.016 + 4, 4), v1 = fbm(x * 0.075, z * 0.075, 3), v2 = fbm(x * 0.075 + 7, z * 0.075, 3), wx = x + 22 * w1 + 6.5 * v1, wz = z + 22 * w2 + 6.5 * v2, crag = ridge(x * 0.028, z * 0.028, 5);
    for (const [px, pz, ph, pr, pk, sd] of SPIRES) {
      const dx = wx - px, dz = wz - pz, d = Math.hypot(dx, dz) / pr; if (d > 3.2) continue; const top = ph + 122, y = -122 + top * (1 - 0.30 * Math.min(d, 1.1)) / (1 + Math.pow(d, pk)) + (12 * crag - 6 + sd * 0.3) * ss(1.9, 0.6, d); if (y > h) h = y;
    }
  }
  // 寺院主峰
  const jag = 10 * fbm(x * 0.022 + 3, z * 0.022, 4) + 5.5 * ridge(x * 0.045, z * 0.045 + 2, 4) - 3.4 + 1.6 * fbm(x * 0.16, z * 0.16, 3);
  const cz = (SITE.zS + SITE.zN) / 2, hd = (SITE.zS - SITE.zN) / 2;
  let d = rbox(x, z, 0, cz, SITE.halfW, hd, SITE.r);
  const dp = Math.hypot(x - SITE.pagoda.x, z - SITE.pagoda.z) - SITE.pagoda.r;
  const st = SITE.stair; // 登山脊
  const tz = Math.min(1, Math.max(0, (z - st.z0) / (st.z1 - st.z0)));
  const ySt = st.y1 * tz, ds = Math.max(Math.abs(x) - (st.w + 1.2 + 9 * tz), z < st.z0 - 6 ? 99 : 0, z - 230);
  const drop = (d, j) => { const e = Math.max(0, d - 1.4 + Math.min(j, 6) * -ss(0, 7, d) * 0.9); return e < 5 ? e * e * 0.22 : 5.5 + (e - 5) * 2.35 + 5 * ss(8, 26, e); };
  let m = 0 - drop(d, jag) + Math.max(0, jag) * 0.32 * ss(1.5, 7, d);
  if (dp < 80) { let y = SITE.pagoda.y - drop(dp, jag) + Math.max(0, jag) * 0.32 * ss(1.5, 7, dp); if (z > -78) y -= ss(-78, -72.5, z) * 40; if (d < 0) y = Math.min(y, 0); m = Math.max(m, y); }
  if (z > st.z0 - 6 && ds < 90) m = Math.max(m, ySt - 0.55 - drop(ds, jag * 1.2) * 0.9 + Math.max(0, jag) * 0.22 * ss(1, 6, ds));
  // 后山延伸的石脊（托住塔台后方）
  if (z < -120) { const b = Math.hypot((x - 6) / 40, (z + 168) / 52); m = Math.max(m, 30 - 150 * Math.pow(b, 2.4) * 0.62 + jag * 1.5); if (dp < 5) m = Math.min(m, SITE.pagoda.y + ss(0, 5, dp) * 8); }
  if (z > st.z0 && z < st.z1 + 4 && Math.abs(x) < st.w / 2 + 1.6) m = ySt - 0.75; else if (z > st.z0 && z < st.z1 && Math.abs(x) < st.w / 2 + 5) m = Math.min(m, ySt - 0.5 + ss(st.w / 2 + 1.6, st.w / 2 + 5, Math.abs(x)) * 2.4);
  if (z < -68 && z > -86 && Math.abs(x) < 7) { const yl = 9 * Math.min(1, Math.max(0, (-69.1 - z) / 13.2)), cap = yl - 0.8 + ss(3.6, 7, Math.abs(x)) * 7; if (z > -84.5) m = Math.min(m, cap); }
  if (d <= 0) m = Math.max(m, 0) * (z < -70 ? 0 : 1);
  return Math.max(h, m);
}

export const rockMat = () => {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE_GLSL + /* glsl */ `
vec3 vR; // 所在棱块的随机倾角
vec2 vor(vec3 p){ vec3 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; vec3 id, rr; for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++) { vec3 g = vec3(x,y,z), o = vec3(h31(i+g), h31(i+g+31.7), h31(i+g+67.3)); vec3 r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = i + g; rr = r; } else if (d < b) b = d; }
  vR = vec3(dot(rr, vec3(h31(id+3.0), h31(id+11.0), h31(id+19.0)) - 0.5), h31(id+27.0), 0.0); return vec2(sqrt(a), sqrt(b)); }
// 花岗岩：竖向节理切出的倾斜棱块 + 风化面；返回 高度、裂缝
vec2 rockH(vec3 p){ vec3 w = p + (vec3(fbm3(p * 0.17), fbm3(p * 0.15 + 5.0), fbm3(p * 0.17 + 9.0)) - 0.5) * vec3(7.0, 12.0, 7.0) + (fbm3(p * 0.9) - 0.5) * 1.1;
  vec2 v = vor(w * vec3(0.17, 0.055, 0.17)); vec3 r1 = vR; vec2 v2 = vor(w * vec3(0.62, 0.30, 0.62) + 3.0); vec3 r2 = vR; float e = v.y - v.x, br = smoothstep(0.35, 0.6, fbm3(p * 0.23 + 2.0));
  float h = r1.x * 9.5 + r1.y * 0.9 + r2.x * 2.6 + r2.y * 0.24 + smoothstep(0.0, 0.10, e) * 0.35 + 1.3 * fbm3(p * vec3(0.8, 0.45, 0.8)) + 0.30 * fbm3(p * 3.4); return vec2(h, (1.0 - smoothstep(0.0, 0.05, e)) * br); }`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
vec3 wn = inverseTransformDirection(normal, viewMatrix); float dist_ = length(vViewPosition);
float detail = 1.0 - smoothstep(160.0, 700.0, dist_);
float steep = 1.0 - smoothstep(0.52, 0.80, wn.y + (fbm2(vWPos.xz * 0.09) - 0.5) * 0.34);
{ vec2 rk = rockH(vWPos); float h0 = rk.x; vec3 bn = bumpW(wn, vWPos, h0, 0.50 * steep * detail + 0.04); wn = bn; normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  float strata = fbm3(vec3(vWPos.x * 0.03, vWPos.y * 0.22 + fbm2(vWPos.xz * 0.04) * 4.0, vWPos.z * 0.03));
  vec3 rock = mix(vec3(0.115, 0.108, 0.104), vec3(0.330, 0.305, 0.272), clamp(strata * 1.35 + (vR.y - 0.5) * 0.35 - 0.12, 0.0, 1.0));
  rock = mix(rock, vec3(0.34, 0.235, 0.15), smoothstep(0.52, 0.78, fbm3(vWPos * vec3(0.06, 0.02, 0.06) + 9.0)) * 0.45);
  rock *= 1.0 - 0.60 * rk.y * mix(0.35, 1.0, detail); { float wst = fbm2(vec2(vWPos.x * 0.21 + vWPos.z * 0.17, vWPos.y * 0.018)); rock *= mix(1.0, 0.42, smoothstep(0.50, 0.68, wst)); } rock *= mix(0.72, 1.14, smoothstep(-70.0, 60.0, vWPos.y));
  float mossN = fbm2(vWPos.xz * 0.5) * 0.6 + fbm2(vWPos.xz * 2.6) * 0.4;
  vec3 veg = mix(vec3(0.030, 0.050, 0.020), vec3(0.105, 0.120, 0.040), mossN); veg = mix(veg, vec3(0.20, 0.135, 0.05), smoothstep(0.55, 0.78, fbm2(vWPos.xz * 0.045 + 3.0)) * 0.55);
  // 远处山林的绒毛感
  float fr = fbm2(vWPos.xz * 0.16) ; veg *= mix(1.0, 0.55 + 0.9 * fr, smoothstep(120.0, 400.0, dist_));
  vec3 moss = vec3(0.060, 0.085, 0.030); rock = mix(rock, moss, smoothstep(0.35, 0.75, wn.y + (mossN - 0.5)) * 0.75);
  diffuseColor.rgb = mix(veg, rock, steep); }`);
  };
  m.customProgramCacheKey = () => 'rockMat';
  return m;
};

export function buildTerrain() {
  const NA = 900, NR = 520, R0 = 6, R1 = 3300;
  const pos = new Float32Array((NA + 1) * NR * 3), idx = new Uint32Array(NA * (NR - 1) * 6);
  // 径向分布：60–420 m 内密，远处疏
  const rad = (j) => { const t = j / (NR - 1); return t < 0.62 ? R0 + (330 - R0) * Math.pow(t / 0.62, 0.92) : 330 * Math.pow(R1 / 330, (t - 0.62) / 0.38); };
  for (let j = 0; j < NR; j++) { const r = rad(j); for (let i = 0; i <= NA; i++) { const a = (i / NA) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r - 10, k = (j * (NA + 1) + i) * 3; pos[k] = x; pos[k + 1] = heightAt(x, z); pos[k + 2] = z; } }
  let q = 0; for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
  // 隐去台地正下方（铺装另做），略沉
  for (let k = 0; k < pos.length; k += 3) if (Math.abs(pos[k]) < 45 && pos[k + 2] < 86 && pos[k + 2] > -70) pos[k + 1] = -0.4;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, rockMat()); m.receiveShadow = true; m.castShadow = false; m.name = '群山'; m.frustumCulled = false;
  return m;
}
export { fbm as fbmJS, ridge as ridgeJS, ss as sstep };
