// 建筑共享材质：Canvas 彩绘（带贴金金属度）+ 世界坐标风化
import * as THREE from 'three';
import * as T from './textures.js';
import { weather } from './weather.js';
import { G } from '../../engine/globals.js';

const cache = new Map();
const m = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const Std = (o) => new THREE.MeshStandardMaterial(o);
/** 彩画类：gold 蒙版同时控制金属度与粗糙度 */
const painted = (t, o = {}) => Std({ map: t.map, metalnessMap: t.orm, roughnessMap: t.orm, metalness: 1, roughness: 1, bumpMap: t.orm, bumpScale: 0.6, ...o });

const GLAZE = { yellow: [0xb87414, 0xa8640f, 0x9a5a0e], green: [0x1d5a3a, 0x17492f, 0x143f29], grey: [0x33363a, 0x2c2f33, 0x282a2e], blue: [0x1c3f63, 0x17324f, 0x132a44] };
export const AM = {
  /** 琉璃瓦面 */
  tile: (c = 'yellow') => m('tile:' + c, () => {
    const mt = Std({ color: GLAZE[c][1], roughness: c === 'grey' ? 0.78 : 0.42, metalness: 0, vertexColors: false });
    mt.onBeforeCompile = (sh) => { // 板瓦：沿坡层层叠压的弧形凹面
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvT = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vT; float tH(vec2 u){ float a = fract(u.x) - 0.5; float b = fract(u.y * 9.0); return a * a * 1.6 + (1.0 - b) * 0.16; }')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 u = vT; float fw = max(fwidth(u.x), fwidth(u.y * 9.0)); float k = 1.0 - smoothstep(0.25, 0.9, fw); float b = fract(u.y * 9.0);
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float h = tH(u); float hx = tH(u + dFdx(u)) - h, hy = tH(u + dFdy(u)) - h; if (abs(hx) > 0.08) hx = 0.0; if (abs(hy) > 0.08) hy = 0.0; vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1); normal = normalize(abs(det) * normal - 0.32 * k * sign(det) * (hx * r1 + hy * r2));
  diffuseColor.rgb *= mix(1.0, 0.45 + 0.55 * smoothstep(0.0, 0.18, b), k); }`);
    }; mt.customProgramCacheKey = () => 'tile';
    return weather(mt, { vary: 0.42, s: 0.8, moss: c === 'grey' ? 0.6 : 0.38, rough: 0.2, dust: 0.3 });
  }),
  tube: (c = 'yellow') => m('tube:' + c, () => weather(Std({ color: GLAZE[c][0], roughness: c === 'grey' ? 0.72 : 0.27 }), { vary: 0.38, s: 1.7, moss: c === 'grey' ? 0.42 : 0.16, rough: 0.16, dust: 0.12 })),
  ridge: (c = 'yellow') => m('ridge:' + c, () => weather(Std({ color: GLAZE[c][2], roughness: c === 'grey' ? 0.75 : 0.33 }), { vary: 0.34, s: 1.2, moss: 0.25, rough: 0.16, dust: 0.25 })),
  /** 琉璃瑞兽：顶点色为遮蔽 */
  beast: (c = 'yellow') => m('beast:' + c, () => weather(Std({ color: GLAZE[c][0], roughness: c === 'grey' ? 0.72 : 0.3, vertexColors: true }), { vary: 0.25, s: 3, moss: 0.12, rough: 0.15 })),
  carved: () => m('carved', () => weather(Std({ color: 0xb9b1a2, roughness: 0.72, vertexColors: true }), { vary: 0.16, s: 1.4, moss: 0.24, streak: 0.0, bump: 0.0096, bs: 9, dust: 0.1 })),
  carvedGrey: () => m('carvedGrey', () => weather(Std({ color: 0x77736a, roughness: 0.82, vertexColors: true }), { vary: 0.22, s: 1.3, moss: 0.42, bump: 0.0121, bs: 11, dust: 0.15 })),
  caihua: (kind = 'xuanzi') => m('caihua:' + kind, () => weather(painted(T.caihua(kind)), { vary: 0.10, s: 1.1, rough: 0.08 })),
  redWood: () => m('redWood', () => weather(Std({ color: 0x5e120b, roughness: 0.42 }), { vary: 0.20, s: 0.9, streak: 0.18, rough: 0.16 })),
  redWall: () => m('redWall', () => weather(Std({ color: 0x74190e, roughness: 0.93 }), { vary: 0.20, s: 0.42, streak: 0.42, bump: 0.0192, bs: 3.2, rough: 0.05, fade: 60 })),
  brick: () => m('brick', () => weather(Std({ map: T.brick(), roughness: 0.92 }), { vary: 0.22, s: 0.7, moss: 0.35, bump: 0.0192, bs: 9 })),
  marble: () => m('marble', () => weather(Std({ color: 0xb7afa0, roughness: 0.66 }), { vary: 0.16, s: 0.9, streak: 0.26, moss: 0.26, bump: 0.0081, bs: 8, dust: 0.12 })),
  stone: () => m('stone', () => weather(Std({ color: 0x78736a, roughness: 0.86 }), { vary: 0.24, s: 0.9, moss: 0.42, streak: 0.2, bump: 0.0123, bs: 7 })),
  floor: () => m('floor', () => weather(Std({ color: 0x2b2826, roughness: 0.30 }), { vary: 0.14, s: 0.8, rough: 0.16, pave: 0.62 })),
  paving: () => m('paving', () => weather(Std({ color: 0x6b665d, roughness: 0.86 }), { vary: 0.20, s: 0.35, bump: 0.0192, bs: 7, pave: 0.72, fade: 70 })),
  path: () => m('path', () => weather(Std({ color: 0x8b8475, roughness: 0.78 }), { vary: 0.16, s: 0.5, bump: 0.0092, bs: 6, pave: 1.15, fade: 70 })),
  earth: () => m('earth', () => weather(Std({ color: 0x3a2f20, roughness: 1 }), { vary: 0.4, s: 1.2, moss: 0.6, bump: 0.0769, bs: 8 })),
  rafter: () => m('rafter', () => weather(Std({ color: 0x174838, roughness: 0.62 }), { vary: 0.22, s: 1.4 })),
  rafterEnd: () => m('rafterEnd', () => Std({ color: 0x8f6a2c, roughness: 0.55, metalness: 0.5 })),
  board: () => m('board', () => weather(Std({ color: 0x4c170e, roughness: 0.8, side: THREE.DoubleSide }), { vary: 0.2, s: 1 })),
  darkWood: () => m('darkWood', () => weather(Std({ color: 0x24140b, roughness: 0.6 }), { vary: 0.25, s: 1.2 })),
  gold: () => m('gold', () => weather(Std({ color: 0xcf9434, metalness: 1, roughness: 0.34 }), { vary: 0.22, s: 3, rough: 0.2 })),
  bronze: () => m('bronze', () => weather(Std({ color: 0x5a4022, metalness: 0.92, roughness: 0.42, vertexColors: false }), { vary: 0.35, s: 2.2, rough: 0.25 })),
  darkBronze: () => m('darkBronze', () => { const x = weather(Std({ color: 0x3b2d1c, metalness: 0.85, roughness: 0.5 }), { vary: 0.4, s: 2.4, rough: 0.2 }); return x; }),
  vcolor: () => m('vcolor', () => weather(Std({ vertexColors: true, roughness: 0.62 }), { vary: 0.26, s: 1.6, dust: 0.45 })),
  white: () => m('white', () => weather(Std({ color: 0xaaa295, roughness: 0.92 }), { vary: 0.16, s: 0.8, streak: 0.35, moss: 0.2 })),
  dianban: () => m('dianban', () => weather(painted(T.dianban()), { vary: 0.12, s: 1 })),
  tianhua: () => m('tianhua', () => painted(T.tianhua())),
  panel: () => m('panel', () => weather(painted(T.panel()), { vary: 0.15, s: 1 })),
  dragonCol: () => m('dragonCol', () => weather(painted(T.dragonCol()), { vary: 0.12, s: 0.8 })),
  brocade: (c) => m('brocade:' + c, () => painted(T.brocade(c), { side: THREE.DoubleSide })),
  caihuaRed: () => m('caihuaRed', () => weather(Std({ color: 0x7a1d12, roughness: 0.45 }), { vary: 0.2, s: 2 })),
  dragonScreen: () => m('dragonScreen', () => weather(painted(T.dragonScreen()), { vary: 0.14, s: 0.9 })),
  bark: () => m('bark', () => Std({ color: 0x4a3626, roughness: 1 })),
  plaque: (text, o) => m('plaque:' + text, () => painted(T.plaque(text, o))),
  couplet: (text, o) => m('couplet:' + text, () => painted(T.couplet(text, o))),
  carvedText: (text) => m('ct:' + text, () => { const t = T.stoneText(text); return weather(Std({ map: t.map, bumpMap: t.orm, bumpScale: -3, roughness: 0.85 }), { vary: 0.2, s: 1.4, moss: 0.3 }); }),
  lattice: (kind = 'sanjiao') => m('lattice:' + kind, () => { const t = T.lattice(kind); return Std({ map: t.map, metalnessMap: t.orm, metalness: 1, roughness: 0.5, alphaTest: 0.5, side: THREE.DoubleSide, bumpMap: t.orm, bumpScale: 1 }); }),
  /** 窗纸：白日透天光，入夜透烛光 */
  paper: () => m('paper', () => {
    const p = Std({ color: 0xc9b48c, roughness: 1, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 1 });
    p.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `float fl_ = 0.88 + 0.12 * sin(gTime * 3.1 + floor(vWPos.x * 0.4) * 2.0) * sin(gTime * 1.7 + vWPos.z);
  float outs_ = gl_FrontFacing ? 1.0 : 0.0; float lamp_ = smoothstep(0.1, 0.8, gNight);
  totalEmissiveRadiance = mix(gSunCol * 0.012 + vec3(0.05, 0.045, 0.035), vec3(0.95, 0.43, 0.13) * fl_ * (0.62 + 0.3 * exp(-pow((vWPos.y - 3.2) * 0.35, 2.0))), lamp_);`); };
    p.customProgramCacheKey = () => 'paper'; return p;
  }),
  banner: (hex) => m('banner:' + hex, () => Std({ map: T.bannerCloth(hex), side: THREE.DoubleSide, roughness: 0.9 })),
  ember: () => m('ember', () => Std({ color: 0xff4a10, emissive: 0xff3000, emissiveIntensity: 6 })),
  flame: () => m('flame', () => { const f = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.2, 1.1) }); return f; }),
  /** 灯笼罩：夜里点亮 */
  lantern: () => m('lantern', () => { const p = Std({ color: 0x9c1a0e, roughness: 0.7, emissive: 0xffffff }); p.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `float lk_ = smoothstep(0.08, 0.7, gNight); totalEmissiveRadiance = vec3(2.3, 0.42, 0.09) * (0.08 + lk_ * 1.05) * (0.9 + 0.1 * sin(gTime * 2.3 + vWPos.x + vWPos.z * 1.7));`); }; p.customProgramCacheKey = () => 'lantern'; return p; }),
  greyStone: () => m('greyStone', () => weather(Std({ color: 0x716d64, roughness: 0.86 }), { vary: 0.24, s: 1.3, moss: 0.45, bump: 0.0115, bs: 9 })),
  candle: () => m('candle', () => Std({ color: 0x8c130b, roughness: 0.5 })),
  drumSkin: () => m('drumSkin', () => weather(Std({ color: 0x9c8258, roughness: 0.8 }), { vary: 0.2, s: 2 })),
  pine: () => m('pine', () => Std({ color: 0x1f4a2a, roughness: 0.9 })),
};
void G;
