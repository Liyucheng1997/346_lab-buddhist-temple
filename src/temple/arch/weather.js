// 风化：给建筑材质叠加世界坐标的岁月痕迹（色差、雨痕、苔、微起伏），以及程序化石铺地
import * as THREE from 'three';
import { NOISE_GLSL } from '../../engine/globals.js';

/** opt: vary 色差 | s 噪声尺度 | streak 雨痕 | moss 苔 | bump 起伏强度 | bs 起伏尺度 | rough 粗糙度扰动 | edge 顶点色遮蔽 | dust 朝上积尘 */
export function weather(m, opt = {}) {
  const o = { vary: 0.12, s: 0.6, streak: 0, moss: 0, bump: 0, bs: 6, rough: 0.12, dust: 0, pave: 0, tint: null, fade: 45, ...opt };
  const prev = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? m.onBeforeCompile : null, prevKey = prev ? m.customProgramCacheKey?.() ?? prev.toString().length : '';
  // 数值走 uniform、功能走开关：同类材质共用一个着色器程序，缩短首次编译
  const U = { wA: { value: new THREE.Vector4(o.vary, o.s, o.streak, o.moss) }, wB: { value: new THREE.Vector4(o.bump, o.bs, o.rough, o.dust) }, wC: { value: new THREE.Vector4(o.pave || 1, o.fade, 0, 0) } };
  m.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r); Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE_GLSL + (o.pave ? PAVE : '') + '\nuniform vec4 wA, wB, wC;')
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
float wn1, wn2; { wn1 = fbm3(vWPos * wA.y); wn2 = fbm3(vWPos * wA.y * 4.7 + 5.0); float n1 = wn1, n2 = wn2; vec3 fn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
  diffuseColor.rgb *= 1.0 + wA.x * ((n1 - 0.47) * 2.6 + (n2 - 0.47) * 1.3); roughnessFactor = clamp(roughnessFactor + wB.z * (n2 - 0.4) * 2.0, 0.05, 1.0);
  if (wA.z > 0.0) { float hx = abs(fn.x) > abs(fn.z) ? vWPos.z : vWPos.x; float st = fbm2(vec2(hx * 2.3, vWPos.y * 0.16)); float s2 = vn2(vec2(hx * 11.0, vWPos.y * 0.35 + n1));
    float k = smoothstep(0.50, 0.78, st + 0.22 * (s2 - 0.5)) * (1.0 - smoothstep(0.35, 0.7, abs(fn.y))); diffuseColor.rgb *= 1.0 - wA.z * k; float fd = smoothstep(0.55, 0.8, fbm2(vec2(hx * 0.55, vWPos.y * 0.7) + 9.0)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.32, 1.38) + 0.012, fd * wA.z * 0.9); }
  { float mk = smoothstep(0.52, 0.76, n1 * 0.6 + n2 * 0.5 + 0.10 * fn.y) * wA.w; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.070, 0.028) * (0.6 + n2), mk); roughnessFactor = mix(roughnessFactor, 0.95, mk); }
  { float dk = smoothstep(0.4, 0.95, fn.y) * smoothstep(0.3, 0.6, n2) * wB.w; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.165, 0.125), dk); roughnessFactor = mix(roughnessFactor, 0.95, dk); }
${o.pave ? `  { vec4 pv = pave(vWPos.xz, wC.x); float jn = pv.x; diffuseColor.rgb *= pv.y; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.050, 0.028) * (0.5 + n2), jn * 0.86); float worn = smoothstep(9.0, 1.0, abs(vWPos.x)) * 0.10; diffuseColor.rgb *= 1.0 + worn; float damp = smoothstep(0.56, 0.70, fbm2(vWPos.xz * 0.11 + 3.0)); diffuseColor.rgb *= 1.0 - 0.30 * damp; roughnessFactor = mix(roughnessFactor, 0.34, damp * (1.0 - jn)); }` : ''} }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.bump || o.pave ? /* glsl */ `
{ float fade = 1.0 - smoothstep(wC.y * 0.4, wC.y, length(vViewPosition)); if (fade > 0.0) { vec3 wn = inverseTransformDirection(normal, viewMatrix);
  float h0 = fbm3(vWPos * wB.y) + 0.35 * vn3(vWPos * wB.y * 5.3); wn = bumpW(wn, vWPos, h0, wB.x * fade);
${o.pave ? `  { vec4 pv = pave(vWPos.xz, wC.x); vec3 g = vec3(pv.z, 0.0, pv.w) * 0.55 * step(0.8, wn.y) * fade; g -= wn * dot(g, wn); wn = normalize(wn - g); }` : ''}
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); } }` : ''));
  };
  m.customProgramCacheKey = () => `w|${o.bump ? 1 : 0}|${o.pave ? 1 : 0}|${prevKey}`;
  return m;
}
// 错缝条石：返回 x 缝、y 每块明度、zw 倒角梯度
const PAVE = /* glsl */ `
vec4 pave(vec2 p, float s) {
  vec2 q = p / vec2(s * 1.55, s); float row = floor(q.y); float o = fract(row * 0.5) + (h11(row + 3.0) - 0.5) * 0.3; q.x += o; vec2 id = floor(q), f = fract(q);
  float split = step(0.72, h21(id + 11.0)); if (split > 0.5) { id.x += f.x > 0.5 ? 0.5 : 0.0; f.x = fract(f.x * 2.0); }
  vec2 sz = vec2(s * 1.55 * (split > 0.5 ? 0.5 : 1.0), s); vec2 e = min(f, 1.0 - f) * sz; float d = min(e.x, e.y); float fw = fwidth(p.x) + fwidth(p.y);
  float jw = 0.011 + 0.010 * vn2(p * 7.0); float jn = 1.0 - smoothstep(jw - fw * 0.6, jw + 0.008 + fw * 0.6, d); jn *= clamp(0.03 / max(fw, 0.0001), 0.0, 1.0);
  float br = 0.80 + 0.40 * h21(id * 1.7 + 5.0); vec2 b = vec2(0.0); float bw = 0.035;
  if (e.x < bw && e.x < e.y) b.x = (f.x < 0.5 ? 1.0 : -1.0) * (1.0 - e.x / bw); if (e.y < bw && e.y <= e.x) b.y = (f.y < 0.5 ? 1.0 : -1.0) * (1.0 - e.y / bw);
  b += (vec2(h21(id + 2.0), h21(id + 4.0)) - 0.5) * 0.09; return vec4(jn, br, b); }
`;
