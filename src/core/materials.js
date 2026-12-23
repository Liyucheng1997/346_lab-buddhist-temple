// 共享材质库
import * as THREE from 'three';

/*
 * 造像材质：旧漆贴金。顶点色携带三个雕塑量（不是颜色）：
 *   r 遮蔽 AO · g 曲率（>0.5 凸棱，<0.5 凹缝）· b 色调 tint（0 暗哑 … 1 光润，用于区分衣与肤、甲与袍）
 * 片元里按这些量把“亮金 → 旧金 → 红褐漆 → 积尘”连续地混合，并叠加物体空间的金箔磨损噪声。
 */
const NOISE = /* glsl */`
varying vec3 vSculptP;
float sHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), f.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float sFbm(vec3 p){ return sNoise(p) * 0.5 + sNoise(p * 2.03 + 7.1) * 0.27 + sNoise(p * 4.1 + 3.7) * 0.15 + sNoise(p * 8.3 + 1.3) * 0.08; }
`;
function sculptMaterial(key, params, body) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.4, ...params.std });
  const U = {}; for (const [k, v] of Object.entries(params.u || {})) U[k] = { value: typeof v === 'string' ? new THREE.Color(v) : v };
  const decl = Object.entries(U).map(([k, v]) => `uniform ${v.value.isColor ? 'vec3' : 'float'} ${k};`).join('\n');
  m.userData.uniforms = U;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSculptP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSculptP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE + decl)
      .replace('#include <color_fragment>', 'float sAO = vColor.r, sCv = (vColor.g - 0.5) * 2.0, sTint = vColor.b; float sRough = roughness, sMetal = metalness; vec3 sBump = vec3(0.0);\n' + body)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(sBump, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= sAO;
        { float sNV = saturate(dot(geometryNormal, geometryViewDir));
          reflectedLight.indirectSpecular *= saturate(pow(sNV + sAO, exp2(-6.0 * sRough - 1.0)) - 1.0 + sAO) * mix(0.55, 1.0, sAO); }
        reflectedLight.directSpecular *= mix(0.25, 1.0, smoothstep(0.1, 0.75, sAO));
        reflectedLight.directDiffuse *= mix(0.45, 1.0, sAO);`);
  };
  m.customProgramCacheKey = () => 'sculpt-' + key;
  return m;
}

// 贴金配方：bright 高光金、gold 主色、deep 暗金、lac 底漆、wear 磨损量、lift 光润度
const GILD = /* glsl */`
  vec3 sp = vSculptP * uScale;
  float nBig = sFbm(sp * 3.1), nMid = sFbm(sp * 17.0 + 11.0), nFine = sNoise(sp * 95.0);
  float crev = smoothstep(0.02, 0.62, (1.0 - sAO) * 0.95 - sCv * 0.55 + (nMid - 0.5) * 0.35);
  float edge = smoothstep(0.10, 0.75, sCv + (nMid - 0.5) * 0.25);
  // 斑驳磨损：低频决定哪里旧，中频决定边缘形状；凸棱磨得更多
  float worn = smoothstep(0.60 - uWear * 0.22, 0.86 - uWear * 0.22, nMid * 0.62 + nBig * 0.42 + edge * 0.10 * uWear + (nFine - 0.5) * 0.10);
  worn *= mix(1.0, 0.45, smoothstep(0.55, 0.85, sTint));
  float leaf = nBig * 0.55 + nMid * 0.45;
  vec3 g = mix(uDeep, uGold, smoothstep(0.28, 0.62, leaf + (sTint - 0.5) * 0.5));
  g = mix(g, uBright, clamp(edge * 0.75 + smoothstep(0.5, 1.0, sTint) * 0.35, 0.0, 1.0));
  float lac = clamp(crev * uCrev + worn * 0.62, 0.0, 1.0);
  diffuseColor.rgb = mix(g, uLac * (0.75 + 0.5 * nMid), lac);
  diffuseColor.rgb *= mix(1.0, 0.45, smoothstep(0.45, 1.0, crev));
  sMetal = mix(0.93, 0.1, smoothstep(0.15, 0.95, lac));
  sRough = uRough + (0.5 - sTint) * 0.16 + (nMid - 0.5) * 0.16 + (nFine - 0.5) * 0.05 + lac * 0.22 - edge * 0.06;
  sRough = clamp(sRough, 0.16, 0.95);
  { vec3 q = sp * 34.0; float e0 = sNoise(q); vec3 b1 = vec3(sNoise(q + vec3(0.35,0,0)), sNoise(q + vec3(0,0.35,0)), sNoise(q + vec3(0,0,0.35))) - e0;
    sBump = -b1 * uBump; }
`;
const gild = (key, u, std) => sculptMaterial(key, { std, u: { uScale: 1, uWear: 0.5, uCrev: 0.9, uRough: 0.34, uBump: 0.05, uGold: '#d9a24a', uBright: '#f2cd86', uDeep: '#a86c28', uLac: '#4a1a0e', ...u } }, GILD);

let _statue = null;
export function statueMaterials() {
  if (_statue) return _statue;
  _statue = {
    // 旧接口（顶点色即颜色）：仍供动物等模型使用
    gold: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1.0, roughness: 0.36, envMapIntensity: 1.0 }),
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.0, roughness: 0.72 }),
    gloss: new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.0, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.42 }),
    // 贴金造像
    buddhaGold: gild('gild', { uWear: 0.0, uRough: 0.4, uBump: 0.03, uCrev: 0.8, uDeep: '#b87a30' }),
    oldGold: gild('gild', { uWear: 0.15, uRough: 0.41, uBump: 0.045, uCrev: 0.7, uGold: '#c79140', uBright: '#f0c67c', uDeep: '#94602a', uLac: '#42190e' }),
    darkGold: gild('gild', { uWear: 0.3, uRough: 0.43, uBump: 0.045, uCrev: 0.75, uGold: '#b9853c', uBright: '#f3cd86', uDeep: '#7d4d22', uLac: '#34160d' }),
    // 岩石、兽座：旧漆为主，残金隐现
    rockLac: gild('gild', { uWear: 0.75, uRough: 0.52, uBump: 0.08, uCrev: 0.75, uGold: '#a57a38', uBright: '#dcae62', uDeep: '#6b4422', uLac: '#4a3020' }),
    // 石青螺发
    hair: sculptMaterial('hair', { std: { metalness: 0, roughness: 0.62 }, u: { uA: '#16305f', uB: '#070e22' } }, `
      float n1 = sFbm(vSculptP * 23.0), n2 = sNoise(vSculptP * 120.0);
      diffuseColor.rgb = mix(uB, uA, clamp(sAO * (0.55 + 0.7 * n1), 0.0, 1.0)) * (0.85 + 0.3 * n2); sRough = 0.5 + 0.3 * n1; sMetal = 0.0;`),
    // 嵌睛：tint 0 黑瞳 · 0.35 琥珀虹膜 · 1 牙白
    eye: sculptMaterial('eye', { std: { metalness: 0, roughness: 0.12 } }, `
      vec3 iris = vec3(0.11, 0.035, 0.008), wh = vec3(0.40, 0.29, 0.15);
      diffuseColor.rgb = mix(mix(vec3(0.004), iris, smoothstep(0.05, 0.3, sTint)), wh, smoothstep(0.55, 0.9, sTint)) * mix(0.35, 1.0, sAO); sRough = 0.1; sMetal = 0.0;`),
    // 宝石镶嵌：tint 0 朱红珊瑚 · 0.5 松绿 · 1 青金
    jewel: sculptMaterial('jewel', { std: { metalness: 0, roughness: 0.15 } }, `
      vec3 a = vec3(0.30, 0.018, 0.012), b = vec3(0.02, 0.16, 0.13), c = vec3(0.015, 0.03, 0.18);
      diffuseColor.rgb = (sTint < 0.5 ? mix(a, b, smoothstep(0.2, 0.5, sTint)) : mix(b, c, smoothstep(0.5, 0.9, sTint))) * mix(0.4, 1.0, sAO); sRough = 0.16; sMetal = 0.0;`),
  };
  return _statue;
}

const cache = new Map();
// 简单的命名材质缓存（建筑、器物共享）
export function mat(name, make) {
  if (!cache.has(name)) cache.set(name, make());
  return cache.get(name);
}

export const M = {
  gold: () => mat('gold', () => new THREE.MeshStandardMaterial({ color: 0xe0ac4a, metalness: 1, roughness: 0.3 })),
  bronze: () => mat('bronze', () => new THREE.MeshStandardMaterial({ color: 0x6b5232, metalness: 0.9, roughness: 0.48 })),
  darkBronze: () => mat('darkBronze', () => new THREE.MeshStandardMaterial({ color: 0x3d3326, metalness: 0.85, roughness: 0.55 })),
  steel: () => mat('steel', () => new THREE.MeshStandardMaterial({ color: 0xcfd3d6, metalness: 1, roughness: 0.22 })),
  iron: () => mat('iron', () => new THREE.MeshStandardMaterial({ color: 0x2b2a28, metalness: 0.7, roughness: 0.6 })),
  jade: () => mat('jade', () => new THREE.MeshPhysicalMaterial({ color: 0xd8efe4, roughness: 0.15, transmission: 0.0, clearcoat: 1 })),
  pearl: () => mat('pearl', () => new THREE.MeshPhysicalMaterial({ color: 0xf6f0e6, roughness: 0.12, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color(0xffe6c0) })),
  lacquerRed: () => mat('lacquerRed', () => new THREE.MeshStandardMaterial({ color: 0x6e1a12, roughness: 0.4 })),
  green: () => mat('green', () => new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 0.6 })),
  wood: () => mat('wood', () => new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 })),
  cloth: (hex) => mat('cloth' + hex, () => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, side: THREE.DoubleSide })),
  paint: (hex, r = 0.7) => mat('paint' + hex + r, () => new THREE.MeshStandardMaterial({ color: hex, roughness: r })),
};
