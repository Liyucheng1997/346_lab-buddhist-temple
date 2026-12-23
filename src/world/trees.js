// 树木：黄山松（盘曲主干、水平云片状针叶层）、银杏、枫树，以及漫山的林木（实例化）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from '../engine/globals.js';
import { heightAt, gnoise, SITE } from './terrain.js';

const V = THREE.Vector3;
export const rng = (s) => { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------- 叶片贴图 ----------
function leafTex(kind) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const r = rng(kind.length * 77 + 5);
  if (kind === 'needle') { // 一簇簇松针：短枝上辐射的细针
    for (let k = 0; k < 34; k++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * N * 0.40, cx = N / 2 + Math.cos(a) * d, cy = N / 2 + Math.sin(a) * d;
      x.strokeStyle = '#3a2a1a'; x.lineWidth = 4; x.beginPath(); x.moveTo(N / 2, N / 2); x.lineTo(cx, cy); x.stroke();
      const n = 40; for (let i = 0; i < n; i++) { const b = (i / n) * 6.283 + r() * 0.2, L = N * (0.055 + r() * 0.045); const g = 62 + r() * 110; x.strokeStyle = `rgb(${g * 0.62 | 0},${g | 0},${g * 0.42 | 0})`; x.lineWidth = 2.2 + r() * 1.2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(b) * L, cy + Math.sin(b) * L); x.stroke(); }
    }
  } else if (kind === 'conifer') { // 侧视的一枝：供远处林木
    for (let k = 0; k < 9; k++) { const y0 = N * (0.12 + k * 0.095), w = N * (0.10 + k * 0.042); for (let i = 0; i < 90; i++) { const u = r() * 2 - 1, g = 70 + r() * 110; x.strokeStyle = `rgb(${g * 0.6 | 0},${g | 0},${g * 0.5 | 0})`; x.lineWidth = 3 + r() * 2.5; x.beginPath(); const px = N / 2 + u * w; const py = y0 + Math.abs(u) * N * 0.05 + r() * N * 0.05; x.moveTo(px, py); x.lineTo(px + u * 22 + (r() - 0.5) * 14, py + 10 + r() * 22); x.stroke(); } }
  } else { // 银杏扇叶 / 枫叶簇
    const n = kind === 'ginkgo' ? 88 : 80;
    for (let k = 0; k < n; k++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * N * 0.41, cx = N / 2 + Math.cos(a) * d, cy = N / 2 + Math.sin(a) * d, s = N * (0.05 + r() * 0.03), t = r() * 6.283, l = 0.62 + r() * 0.38;
      x.save(); x.translate(cx, cy); x.rotate(t); x.fillStyle = `rgb(${255 * l | 0},${235 * l | 0},${215 * l | 0})`; x.beginPath();
      if (kind === 'ginkgo') { x.moveTo(0, s * 0.9); x.quadraticCurveTo(-s * 0.5, 0, -s * 1.05, -s * 0.35); x.quadraticCurveTo(-s * 0.6, -s, -s * 0.06, -s * 0.72); x.lineTo(0, -s * 0.3); x.lineTo(s * 0.06, -s * 0.72); x.quadraticCurveTo(s * 0.6, -s, s * 1.05, -s * 0.35); x.quadraticCurveTo(s * 0.5, 0, 0, s * 0.9); }
      else for (let i = 0; i <= 10; i++) { const b = -Math.PI / 2 + (i - 5) * 0.46, q = i % 2 ? s * 1.15 * (1 - Math.abs(i - 5) * 0.06) : s * 0.38; i ? x.lineTo(Math.cos(b) * q, Math.sin(b) * q) : x.moveTo(Math.cos(b) * q, Math.sin(b) * q); }
      x.fill(); x.restore();
    }
  }
  // 颜色外扩，避免半透明边缘发黑
  const im = x.getImageData(0, 0, N, N), D = im.data; let sr = 0, sg = 0, sb = 0, n = 0;
  for (let i = 0; i < D.length; i += 4) if (D[i + 3] > 200) { sr += D[i]; sg += D[i + 1]; sb += D[i + 2]; n++; }
  for (let i = 0; i < D.length; i += 4) if (D[i + 3] < 200) { const k = D[i + 3] / 255; D[i] = D[i] * k + (sr / n) * (1 - k); D[i + 1] = D[i + 1] * k + (sg / n) * (1 - k); D[i + 2] = D[i + 2] * k + (sb / n) * (1 - k); }
  // DataTexture 保留透明处的颜色（canvas 会预乘丢失）
  const t = new THREE.DataTexture(new Uint8Array(D.buffer.slice(0)), N, N); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const mats = {};
/** 叶片材质：随风摆动、逆光透射、mip 透明度补偿 */
export function leafMat(kind) {
  if (mats[kind]) return mats[kind];
  const m = new THREE.MeshStandardMaterial({ map: leafTex(kind), alphaTest: 0.5, side: THREE.DoubleSide, roughness: kind === 'ginkgo' || kind === 'maple' ? 0.62 : 0.72, vertexColors: true });
  const trans = kind === 'ginkgo' ? 0.95 : kind === 'maple' ? 0.85 : 0.32;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { gTime: G.gTime, gWind: G.gWind });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float gTime, gWind;')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
{ vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz;
#ifdef USE_INSTANCING
  wp0 += instanceMatrix[3].xyz;
#endif
  float a_ = clamp(position.y * 0.09, 0.0, 1.0); float w_ = sin(gTime * 0.9 + wp0.x * 0.13 + wp0.z * 0.11) * 0.6 + sin(gTime * 2.1 + wp0.x * 0.7 + wp0.y * 0.5) * 0.25;
  transformed += gWind * a_ * vec3(w_ * 0.10, sin(gTime * 3.0 + wp0.x * 2.0 + wp0.z * 1.7) * 0.022, w_ * 0.05); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <alphatest_fragment>', /* glsl */ `{ vec2 ts = vMapUv * 512.0; float ml = max(0.0, 0.5 * log2(max(dot(dFdx(ts), dFdx(ts)), dot(dFdy(ts), dFdy(ts))))); diffuseColor.a *= 1.0 + ml * 0.17; diffuseColor.a = clamp((diffuseColor.a - 0.5) / max(fwidth(diffuseColor.a), 0.0001) + 0.5, 0.0, 1.0); }
#include <alphatest_fragment>`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;') // 使用球化法线，双面一致
      .replace('#include <lights_fragment_begin>', /* glsl */ `#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
{ vec3 Lv = directionalLights[0].direction; float bk = max(dot(-normalize(vViewPosition), -Lv) * -1.0, 0.0); float ndl = dot(normal, Lv);
  float sh_ = 1.0;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  DirectionalLightShadow s_ = directionalLightShadows[0]; sh_ = getShadow(directionalShadowMap[0], s_.shadowMapSize, s_.shadowIntensity, s_.shadowBias, s_.shadowRadius, vDirectionalShadowCoord[0]);
#endif
  float vdl = max(dot(normalize(-vViewPosition), Lv), 0.0);
  reflectedLight.directDiffuse += directionalLights[0].color * material.diffuseColor * RECIPROCAL_PI * sh_ * float(${trans.toFixed(2)}) * (0.45 * clamp(-ndl * 0.8 + 0.35, 0.0, 1.0) + 1.4 * pow(vdl, 5.0)); }
#endif`);
  };
  m.customProgramCacheKey = () => 'leaf|' + kind;
  return (mats[kind] = m);
}
export function barkMat() {
  if (mats.bark) return mats.bark;
  const m = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.95 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvB = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vB;
float bh1(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float bn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(bh1(i), bh1(i+vec2(1,0)), f.x), mix(bh1(i+vec2(0,1)), bh1(i+vec2(1,1)), f.x), f.y); }
float barkH(vec2 u){ vec2 q = u * vec2(9., 3.2) + vec2(bn(u*vec2(4.,3.))*1.2, 0.); vec2 i = floor(q), f = fract(q); float d1 = 9., d2 = 9.; for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++){ vec2 g = vec2(x,y); vec2 o = vec2(bh1(i+g), bh1(i+g+17.)); float d = length(g+o-f); if (d<d1){ d2=d1; d1=d; } else if (d<d2) d2=d; } return smoothstep(0.02, 0.32, d2-d1) * (0.75 + 0.25*bn(u*30.)); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float h = barkH(vB); vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(h), hy = dFdy(h); vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1); normal = normalize(abs(det) * normal - 0.02 * sign(det) * (hx * r1 + hy * r2));
  diffuseColor.rgb *= mix(0.32, 1.25, h); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.17, 0.10), h * 0.35 * bn(vB * 2.0)); }`);
  };
  m.customProgramCacheKey = () => 'bark2';
  return (mats.bark = m);
}

/** 沿折线生成锥形管 */
function tube(pts, r0, r1, seg = 9, sub = 3) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); const n = (pts.length - 1) * sub; const fr = curve.computeFrenetFrames(n, false);
  const pos = [], nor = [], uv = [], idx = []; const p = new V(), q = new V(); const L = curve.getLength();
  for (let j = 0; j <= n; j++) { const t = j / n; curve.getPointAt(t, p); const r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; q.copy(fr.normals[j]).multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[j], Math.sin(a)); const f = 1 + 0.10 * Math.sin(a * 3 + t * 9); pos.push(p.x + q.x * r * f, p.y + q.y * r * f, p.z + q.z * r * f); nor.push(q.x, q.y, q.z); uv.push(i / seg * Math.max(1, Math.round(r0 * 5)), t * L * 0.6); } }
  for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** 叶片卡集合 */
class Cards {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  add(c, ax, ay, s, nor, col) {
    const b = this.p.length / 3; for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.p.push(c.x + (ax.x * a + ay.x * d) * s, c.y + (ax.y * a + ay.y * d) * s, c.z + (ax.z * a + ay.z * d) * s); this.n.push(nor.x, nor.y, nor.z); this.u.push(a * 0.5 + 0.5, d * 0.5 + 0.5); this.c.push(col.r, col.g, col.b); }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
const mk = (wood, leaves, mat) => { const g = new THREE.Group(); const a = new THREE.Mesh(wood, barkMat()), b = new THREE.Mesh(leaves, leafMat(mat)); for (const o of [a, b]) { o.castShadow = o.receiveShadow = true; g.add(o); } return g; };

/** 黄山松：h 高，lean 倾斜方向（迎客松式的长枝） */
export function buildPine(seed, { h = 9, lean = null, spread = 1 } = {}) {
  const r = rng(seed * 131 + 7), wood = [], cards = new Cards(); const la = lean ?? r() * 6.283, ld = new V(Math.sin(la), 0, Math.cos(la));
  const pts = [new V(0, -0.5, 0)]; let p = new V(), wob = r() * 6;
  const N = 7; for (let i = 1; i <= N; i++) { const t = i / N; p = new V(Math.sin(wob + i * 1.25) * h * 0.055, h * Math.pow(t, 0.93), Math.cos(wob * 1.3 + i * 1.1) * h * 0.055).addScaledVector(ld, h * 0.16 * t * t); pts.push(p); }
  const R = h * 0.034; wood.push(tube(pts, R * 1.45, R * 0.32, 11, 4)); const tc = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const pad = (c, rad, thick) => { // 云片：扁椭球上下两层针簇
    const n = Math.round(74 * rad * rad + 26); const cr = new THREE.Color();
    for (let k = 0; k < n; k++) { const a = r() * 6.283, q = Math.sqrt(r()), u = q * rad * (0.86 + 0.2 * Math.sin(a * 3 + c.x * 5)); const up = r() < 0.72; const y = (up ? 1 : -0.35) * thick * Math.sqrt(Math.max(0, 1 - q * q)) * (0.55 + 0.45 * r());
      const pt = new V(c.x + Math.cos(a) * u, c.y + y - q * q * thick * 0.35, c.z + Math.sin(a) * u); const nor = new V(Math.cos(a) * q * 0.75, 0.75 + (up ? 0.3 : -0.8), Math.sin(a) * q * 0.75).normalize();
      const ay = new V(r() - 0.5, (r() - 0.5) * 0.9, r() - 0.5).normalize(), ax = new V().crossVectors(ay, new V(r() - 0.5, 1.4, r() - 0.5).normalize()).normalize(); ay.crossVectors(new V(r() * 0.8 - 0.4, 1, r() * 0.8 - 0.4).normalize(), ax).normalize();
      const l = (up ? 0.86 : 0.45) + r() * 0.3 - (1 - q) * 0.18; cr.setRGB(0.40 * l + 0.05 * r(), 0.56 * l, 0.27 * l); cards.add(pt, ax, ay, 0.40 + r() * 0.24, nor, cr); }
  };
  const nb = 8 + Math.floor(r() * 4); for (let i = 0; i < nb; i++) {
    const t = 0.34 + 0.6 * (i / (nb - 1)); const b = tc.getPointAt(t); let a = la + (i % 2 ? 1 : -1) * (0.5 + r() * 1.5) + (i % 3 === 0 ? 0 : (r() - 0.5) * 2.4); const L = h * (0.52 - 0.34 * t) * (0.75 + r() * 0.5) * spread * (Math.cos(a - la) > 0 ? 1.18 : 0.88);
    const d = new V(Math.sin(a), 0, Math.cos(a)), s = new V(d.z, 0, -d.x); const w = (r() - 0.5) * 0.5;
    const e1 = b.clone().addScaledVector(d, L * 0.35).addScaledVector(s, L * w * 0.4).add(new V(0, -L * 0.05 + r() * 0.1, 0)), e2 = b.clone().addScaledVector(d, L * 0.7).addScaledVector(s, L * w).add(new V(0, L * 0.02, 0)), e3 = b.clone().addScaledVector(d, L).addScaledVector(s, L * w * 0.7).add(new V(0, L * 0.10, 0));
    const br = R * (0.55 - 0.28 * t); wood.push(tube([b, e1, e2, e3], br, br * 0.28, 7, 3));
    const rp = L * 0.36 + 0.35; pad(e3.clone().add(new V(0, 0.28, 0)), rp, 0.42); pad(e2.clone().addScaledVector(s, L * 0.20).add(new V(0, 0.34, 0)), rp * 0.82, 0.38); if (L > 2) { pad(e2.clone().addScaledVector(s, -L * 0.22).add(new V(0, 0.22, 0)), rp * 0.75, 0.34); wood.push(tube([e1, e2.clone().addScaledVector(s, -L * 0.2)], br * 0.4, br * 0.2, 5, 2), tube([e1, e2.clone().addScaledVector(s, L * 0.2)], br * 0.4, br * 0.2, 5, 2)); }
  }
  const top = pts[N]; pad(top.clone().add(new V(0, 0.15, 0)), h * 0.16 + 0.3, 0.5); pad(top.clone().addScaledVector(ld, h * 0.09).add(new V(0, -0.35, 0)), h * 0.15, 0.4);
  return mk(mergeGeometries(wood), cards.geo(), 'needle');
}

/** 阔叶树：递归分枝，枝端叶簇 */
export function buildBroad(seed, { h = 12, kind = 'ginkgo' } = {}) {
  const r = rng(seed * 977 + 3), wood = [], cards = new Cards(); const tips = []; const C = new V(0, h * 0.66, 0);
  const grow = (from, dir, len, rad, lv) => {
    const side = new V(r() - 0.5, 0, r() - 0.5).multiplyScalar(len * 0.22); const m = from.clone().addScaledVector(dir, len * 0.5).add(side), e = from.clone().addScaledVector(dir, len).add(new V(0, len * 0.05, 0));
    wood.push(tube([from, m, e], rad, rad * 0.62, lv > 2 ? 9 : 5, lv > 2 ? 3 : 2)); if (lv <= 2) tips.push([m, len], [e, len]); if (lv === 0) return;
    const n = lv > 3 ? 4 : 3; const base = r() * 6.283; for (let i = 0; i < n; i++) { const a = base + (i / n) * 6.283 + (r() - 0.5) * 0.7, sp = kind === 'ginkgo' ? 0.42 + r() * 0.35 : 0.65 + r() * 0.4; const d = dir.clone().multiplyScalar(Math.cos(sp)).add(new V(Math.cos(a) * Math.sin(sp), Math.sin(sp) * 0.22, Math.sin(a) * Math.sin(sp))).normalize(); grow(e, d, len * (0.70 + r() * 0.14), rad * 0.58, lv - 1); }
  };
  grow(new V(0, -0.4, 0), new V((r() - 0.5) * 0.12, 1, (r() - 0.5) * 0.12).normalize(), h * 0.30, h * 0.030, 4);
  const cr = new THREE.Color(), hsl = kind === 'ginkgo' ? [0.128, 0.92, 0.44] : [0.018, 0.82, 0.30];
  for (const [t, len] of tips) for (let k = 0; k < (kind === 'ginkgo' ? 5 : 4); k++) {
    const o = new V((r() - 0.5), (r() - 0.5) * 0.8, (r() - 0.5)).multiplyScalar(len * 1.5 + 0.7); const p = t.clone().add(o), nor = p.clone().sub(C).normalize().add(new V(0, 0.35, 0)).normalize();
    const ax = new V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), ay = new V(r() - 0.5, r() - 0.5, r() - 0.5).cross(ax).normalize(); const q = p.distanceTo(C) / (h * 0.42); const l = hsl[2] * (0.62 + 0.45 * Math.min(1, q)) + (r() - 0.5) * 0.08;
    cr.setHSL(hsl[0] + (r() - 0.5) * (kind === 'ginkgo' ? 0.022 : 0.05), hsl[1], l); cards.add(p, ax, ay, 0.42 + r() * 0.26, nor, cr);
  }
  return mk(mergeGeometries(wood), cards.geo(), kind);
}

/** 漫山林木：近处针叶树若干变体实例化，点缀红叶 */
export function buildForest(count = 7000) {
  const grp = new THREE.Group(); grp.name = '山林'; const r = rng(4242); const variants = [];
  for (let v = 0; v < 4; v++) { // 小松：扁平层次
    const q = rng(900 + v), c = new Cards(), col = new THREE.Color(); const H = 1, layers = 5 + (v % 2);
    for (let k = 0; k < layers; k++) { const t = k / (layers - 1), y = 0.30 + 0.68 * t, R = 0.34 * (1 - 0.72 * t) * (0.8 + q() * 0.4), ox = (q() - 0.5) * 0.12, oz = (q() - 0.5) * 0.12; const n = 20 + Math.round(26 * (1 - t)); for (let i = 0; i < n; i++) { const a = q() * 6.283, u = Math.sqrt(q()) * R; const p = new V(ox + Math.cos(a) * u, (y + (q() - 0.5) * 0.05) * H, oz + Math.sin(a) * u); const nor = new V(Math.cos(a) * u / R * 0.8, 0.8, Math.sin(a) * u / R * 0.8).normalize(); const ax = new V(Math.cos(a + 1.57), (q() - 0.5) * 0.6, Math.sin(a + 1.57)).normalize(), ay = new V(q() - 0.5, 0.9, q() - 0.5).normalize().cross(ax).normalize(); const l = (0.42 + 0.42 * t + q() * 0.25) * (0.55 + 0.45 * u / R); col.setRGB(0.40 * l, 0.50 * l, 0.30 * l); c.add(p, ax, ay, 0.062 + q() * 0.034, nor, col); } }
    variants.push(c.geo());
  }
  const trunk = new THREE.CylinderGeometry(0.008, 0.02, 0.95, 5); trunk.translate(0, 0.42, 0);
  const M = [[], [], [], [], []], cols = [[], [], [], [], []]; const m = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new V(), E = new THREE.Euler();
  const maple = (() => { const q = rng(77), c = new Cards(), col = new THREE.Color(); for (let i = 0; i < 150; i++) { const d = new V(q() - 0.5, q() - 0.5, q() - 0.5).normalize().multiplyScalar(0.33 * Math.cbrt(q())); const p = new V(d.x, 0.62 + d.y * 0.85, d.z); const ax = new V(q() - 0.5, q() - 0.5, q() - 0.5).normalize(), ay = new V(q() - 0.5, q() - 0.5, q() - 0.5).cross(ax).normalize(); const l = 0.6 + 0.6 * q(); col.setRGB(l, l, l); c.add(p, ax, ay, 0.075, d.clone().normalize().add(new V(0, 0.4, 0)).normalize(), col); } return c.geo(); })();
  let made = 0, guard = 0; const cc = new THREE.Color();
  while (made < count && guard++ < count * 14) {
    const near = r() < 0.5; const a = r() * 6.283, d = near ? 40 + Math.pow(r(), 0.7) * 150 : 120 + Math.pow(r(), 0.8) * 620; const x = Math.sin(a) * d, z = Math.cos(a) * d - 14;
    if (Math.abs(x) < SITE.halfW + 3.0 && z < SITE.zS + 2 && z > SITE.zN - 4) continue; if (Math.hypot(x, z - SITE.pagoda.z) < SITE.pagoda.r + 2) continue; if (Math.abs(x) < 7.5 + r() * 3 && z > 80 && z < 190) continue; if (Math.abs(x) < 9 && z < -66 && z > -84) continue;
    const y = heightAt(x, z); if (y < -44) continue; const e = 1.6, sl = Math.hypot(heightAt(x + e, z) - y, heightAt(x, z + e) - y) / e; if (sl > 2.3 + r() * 1.3) continue; if (gnoise(x * 0.035, z * 0.035) + (1.8 - sl) * 0.28 < r() * 0.5 - 0.22) continue;
    const red = r() < 0.07 + 0.14 * Math.max(0, gnoise(x * 0.02 + 5, z * 0.02)); const k = red ? 4 : Math.floor(r() * 4); const s = (red ? 5.0 : 6.2) * (0.6 + r() * 0.75) * (sl > 1.4 ? 0.72 : 1);
    E.set((r() - 0.5) * 0.16, r() * 6.283, (r() - 0.5) * 0.16); Q.setFromEuler(E); S.set(s * (0.9 + r() * 0.35), s, s * (0.9 + r() * 0.35)); m.compose(new V(x, y - 0.25, z), Q, S); M[k].push(m.clone());
    if (red) cc.setHSL(0.012 + r() * 0.075, 0.78, 0.20 + r() * 0.12); else { const l = 0.72 + r() * 0.5; cc.setRGB(l * (0.95 + r() * 0.2), l, l * 0.92); } cols[k].push(cc.clone()); made++;
  }
  const add = (geo, mat, ms, cs) => { if (!ms.length) return; const im = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((a, i) => { im.setMatrixAt(i, a); if (cs) im.setColorAt(i, cs[i]); }); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; grp.add(im); };
  for (let k = 0; k < 4; k++) add(variants[k], leafMat('needle'), M[k], cols[k]); add(maple, leafMat('maple'), M[4], cols[4]); add(trunk, barkMat(), M.flat(), null);
  return grp;
}

/** 满院飘落的银杏叶 */
export function fallingLeaves(n = 260) {
  const g = new THREE.PlaneGeometry(0.09, 0.09); const im = new THREE.InstancedMesh(g, null, n); const seeds = new Float32Array(n * 4); const r = rng(9); for (let i = 0; i < n * 4; i++) seeds[i] = r(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(seeds, 4));
  const m = new THREE.MeshStandardMaterial({ color: 0xe8b024, side: THREE.DoubleSide, roughness: 0.6 });
  m.onBeforeCompile = (sh) => { sh.uniforms.gTime = G.gTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aS; uniform float gTime;').replace('#include <begin_vertex>', /* glsl */ `
float tt = gTime * (0.035 + 0.03 * aS.w) + aS.y; float cy = fract(tt); float a1 = gTime * (1.2 + aS.x * 2.0) + aS.z * 40.0; vec3 q = position; float c1 = cos(a1), s1 = sin(a1); q.yz = mat2(c1, -s1, s1, c1) * q.yz; float c2 = cos(a1 * 0.7), s2 = sin(a1 * 0.7); q.xz = mat2(c2, -s2, s2, c2) * q.xz;
vec3 transformed = q + vec3((aS.x - 0.5) * 84.0 + sin(a1 * 0.5) * 1.2 + cy * 5.0, 17.0 * (1.0 - cy) + 0.05, (aS.z - 0.5) * 140.0 + cos(a1 * 0.4) * 1.0); { float ax = abs(transformed.x), z = transformed.z; if (ax < 19.0 && ((z > -29.0 && z < 7.0) || (z > 32.0 && z < 52.0) || (z > -60.0 && z < -42.0) || (z > 68.0 && z < 76.0))) transformed = vec3(0.0, -500.0, 0.0); }`); };
  m.customProgramCacheKey = () => 'fall'; im.material = m; im.frustumCulled = false; im.castShadow = false; return im;
}
