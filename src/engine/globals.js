// 全局着色注入：所有内置材质共享同一组 uniform，用于
//   · 天光可见度：殿内、檐下按世界坐标衰减环境光（避免“室内一片惨白”）
//   · 殿内烛火的暖色环境光、夜间灯火
// 通过改写 THREE.ShaderChunk 实现，必须在任何材质编译之前导入。
import * as THREE from 'three';

export const MAX_ROOMS = 8;
const v4 = () => Array.from({ length: MAX_ROOMS }, () => new THREE.Vector4());

export const G = {
  gTime: { value: 0 },
  gFrame: { value: 0 },
  gWind: { value: 1 },
  gNight: { value: 0 },                                  // 0 白昼 → 1 深夜
  gSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.7) },
  gSunCol: { value: new THREE.Color(1, 1, 1) },
  gWarm: { value: new THREE.Color(1.0, 0.60, 0.29) },    // 烛火色
  gWarmI: { value: 0.42 },
  gRoomN: { value: 0 },
  gRoomC: { value: v4() },                               // xyz 中心，w 开门方向（+1 朝南）
  gRoomH: { value: v4() },                               // xyz 半尺寸，w 纵深衰减长度
  gRoomP: { value: v4() },                               // x 门前亮度 y 最深处亮度 z 檐口外扩 w 烛光强度
};

/** 登记一座殿宇的室内盒 */
export function addRoom({ min, max, front = 1, falloff = 4, open = 0.5, deep = 0.05, eave = 2.4, warm = 1 }) {
  const i = G.gRoomN.value;
  if (i >= MAX_ROOMS) return;
  G.gRoomC.value[i].set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2, front);
  G.gRoomH.value[i].set((max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2, falloff);
  G.gRoomP.value[i].set(open, deep, eave, warm);
  G.gRoomN.value = i + 1;
}

export const ROOM_GLSL = /* glsl */ `
#define MAX_ROOMS ${MAX_ROOMS}
uniform float gTime, gNight, gWarmI, gWind;
uniform vec3 gWarm, gSunDir, gSunCol;
uniform int gRoomN;
uniform vec4 gRoomC[MAX_ROOMS];
uniform vec4 gRoomH[MAX_ROOMS];
uniform vec4 gRoomP[MAX_ROOMS];
// 返回 x: 天光可见度  y: 烛光环境强度  z: 室内程度
vec3 roomLight(vec3 p) {
  float vis = 1.0, warm = 0.0, ins = 0.0;
  for (int i = 0; i < MAX_ROOMS; i++) {
    if (i >= gRoomN) break;
    vec3 q = p - gRoomC[i].xyz; vec3 h = gRoomH[i].xyz; vec4 pr = gRoomP[i];
    vec3 a = abs(q) - h;
    float inside = -max(a.x, max(a.y, a.z));
    // 室内：离门越远越暗
    float dz = h.z - q.z * gRoomC[i].w;
    float inV = mix(pr.y, pr.x, exp(-max(dz, 0.0) / gRoomH[i].w));
    float k = smoothstep(-0.25, 0.35, inside);
    // 檐下：离檐口越近越亮
    float eo = max(a.x, a.z);
    float under = (1.0 - smoothstep(h.y * 0.9, h.y * 1.35, q.y)) ;
    float ev = mix(0.42, 1.0, smoothstep(0.0, pr.z, eo));
    ev = mix(1.0, ev, under * (1.0 - smoothstep(0.0, 1.0, a.y)));
    float v = mix(ev, inV, k);
    vis = min(vis, v);
    warm = max(warm, gNight * 0.70 * pr.w * under * (1.0 - k) * (1.0 - smoothstep(-0.2, pr.z * 1.9, eo)) * (0.45 + 0.55 * smoothstep(-0.2, 0.6, (q.z * gRoomC[i].w - h.z))));
    ins = max(ins, k);
    warm = max(warm, k * pr.w * (0.35 + 0.65 * (1.0 - exp(-max(dz, 0.0) / (h.z * 0.9)))));
  }
  { float pd = length(p.xz - vec2(0.0, -108.0)); warm += gNight * 0.30 * step(9.0, p.y) * (1.0 - smoothstep(9.0, 14.5, pd)) * (0.7 + 0.3 * sin(p.y * 0.99)); }
  return vec3(vis, warm, ins);
}
`;

// ---------- 注入 ----------
const C = THREE.ShaderChunk;
C.fog_pars_vertex = 'varying vec3 vWPos;\n' + C.fog_pars_vertex;
C.fog_vertex = C.fog_vertex + /* glsl */ `
{ vec4 wp_ = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  wp_ = batchingMatrix * wp_;
#endif
#ifdef USE_INSTANCING
  wp_ = instanceMatrix * wp_;
#endif
  vWPos = (modelMatrix * wp_).xyz; }
`;
C.fog_pars_fragment = 'varying vec3 vWPos;\n' + C.fog_pars_fragment;
C.lights_pars_begin = '#ifndef ROOM_GLSL_\n#define ROOM_GLSL_\n' + ROOM_GLSL + '\n#endif\n' + C.lights_pars_begin;
C.aomap_fragment = C.aomap_fragment + /* glsl */ `
#if defined( STANDARD )
{
  vec3 rl_ = roomLight(vWPos);
  #ifndef INTERIOR_ENV
    reflectedLight.indirectDiffuse *= rl_.x;
    float so_ = mix(rl_.x * rl_.x, rl_.x, material.roughness);
    reflectedLight.indirectSpecular *= so_;
    reflectedLight.indirectSpecular += rl_.y * gWarmI * gWarm * material.specularColorBlended * 0.55;
  #endif
  // 烛火环境：来自佛坛方向，略带上下明暗
  vec3 wn_ = inverseTransformDirection(normal, viewMatrix);
  float wl_ = 0.62 + 0.38 * wn_.z * 0.4 - 0.12 * wn_.y;
  reflectedLight.indirectDiffuse += rl_.y * gWarmI * gWarm * wl_ * material.diffuseContribution * RECIPROCAL_PI * 2.4;
}
#endif
`;

THREE.Material.prototype.onBeforeCompile = function gCompile(sh) { Object.assign(sh.uniforms, G); };
/** 给自定义 onBeforeCompile 的材质补挂全局 uniform（保留原有钩子） */
export function enlist(m) {
  if (m.__g || !Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) return m;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = function (sh, r) { Object.assign(sh.uniforms, G); prev.call(this, sh, r); };
  m.__g = true;
  return m;
}
export function enlistScene(root) {
  root.traverse((o) => { if (!o.material) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(enlist); });
}

// ---------- 公用 GLSL 噪声 ----------
export const NOISE_GLSL = /* glsl */ `
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float vn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm2(vec2 p){ float s = 0., a = .52; for (int i = 0; i < 4; i++) { s += a * vn2(p); p = mat2(1.6,1.2,-1.2,1.6) * p + 7.3; a *= .5; } return s; }
vec3 bumpW(vec3 N, vec3 P, float h, float k){ vec3 dx = dFdx(P), dy = dFdy(P); float hx = dFdx(h), hy = dFdy(h); vec3 r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1); return normalize(abs(det) * N - k * sign(det) * (hx * r1 + hy * r2)); }
float fbm3(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vn3(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
`;
