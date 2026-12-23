// 天光系统：按时辰插值的天空、日月、环境光与色调。天空与雾、云共用同一个辐射函数，保证远山自然融进天色。
import * as THREE from 'three';
import { G, NOISE_GLSL } from './globals.js';

const c = (r, g, b) => new THREE.Vector3(r, g, b);
// 关键时刻（线性辐射值）。sun: 主光颜色×强度；amb: 环境光倍率；fog: 近地薄雾；cl/cs: 云受光/背光；ex: 曝光
const KEYS = [
  { t: 0,    zen: c(.0052, .0092, .024), mid: c(.012, .020, .042), hor: c(.030, .042, .068), glow: c(.05, .07, .11), sun: c(.52, .70, 1.10), cl: c(.12, .16, .25), cs: c(.018, .026, .05), fog: .9, ex: 2.7, night: 1, sat: .92 },
  { t: 4.6,  zen: c(.010, .018, .048), mid: c(.030, .042, .080), hor: c(.13, .10, .12), glow: c(.30, .16, .12), sun: c(.22, .28, .44), cl: c(.12, .13, .20), cs: c(.03, .036, .07), fog: 1.15, ex: 2.3, night: .9, sat: .96 },
  { t: 5.9,  zen: c(.050, .095, .215), mid: c(.21, .20, .29), hor: c(.80, .42, .26), glow: c(1.9, .74, .30), sun: c(2.6, 1.05, .42), cl: c(1.0, .52, .38), cs: c(.13, .13, .21), fog: 1.35, ex: 1.12, night: .35, sat: 1.05 },
  { t: 6.9,  zen: c(.095, .195, .42), mid: c(.33, .39, .50), hor: c(1.02, .70, .46), glow: c(2.5, 1.25, .55), sun: c(8.6, 4.9, 2.35), cl: c(1.75, 1.12, .76), cs: c(.27, .29, .40), fog: 1.2, ex: .74, night: .04, sat: 1.05 },
  { t: 9,    zen: c(.115, .27, .62), mid: c(.32, .50, .78), hor: c(.86, .90, .92), glow: c(1.4, 1.1, .8), sun: c(9.6, 7.9, 5.9), cl: c(1.75, 1.62, 1.45), cs: c(.42, .50, .62), fog: .75, ex: .62, night: 0, sat: 1.0 },
  { t: 12.5, zen: c(.105, .27, .68), mid: c(.30, .52, .86), hor: c(.80, .92, 1.0), glow: c(1.1, 1.0, .85), sun: c(10.2, 9.2, 7.6), cl: c(1.8, 1.76, 1.66), cs: c(.48, .57, .70), fog: .5, ex: .56, night: 0, sat: 1.0 },
  { t: 16,   zen: c(.11, .25, .58), mid: c(.33, .47, .70), hor: c(.98, .84, .66), glow: c(1.9, 1.2, .65), sun: c(9.8, 7.2, 4.5), cl: c(1.8, 1.5, 1.15), cs: c(.40, .45, .57), fog: .8, ex: .64, night: 0, sat: 1.02 },
  { t: 17.35, zen: c(.082, .15, .34), mid: c(.33, .30, .38), hor: c(1.15, .60, .30), glow: c(3.0, 1.15, .36), sun: c(8.4, 3.7, 1.35), cl: c(1.75, .88, .50), cs: c(.23, .21, .32), fog: 1.15, ex: .82, night: .12, sat: 1.07 },
  { t: 18.3, zen: c(.032, .055, .14), mid: c(.13, .11, .19), hor: c(.62, .27, .19), glow: c(1.3, .42, .18), sun: c(1.5, .62, .34), cl: c(.55, .28, .27), cs: c(.075, .08, .15), fog: 1.2, ex: 1.6, night: .62, sat: 1.04 },
  { t: 19.6, zen: c(.0085, .015, .040), mid: c(.022, .031, .063), hor: c(.060, .058, .085), glow: c(.08, .07, .10), sun: c(.34, .46, .74), cl: c(.10, .12, .20), cs: c(.02, .026, .052), fog: 1.05, ex: 2.6, night: 1, sat: .95 },
];
KEYS.push({ ...KEYS[0], t: 24 });

export const S = {
  sZen: { value: c(0, 0, 0) }, sMid: { value: c(0, 0, 0) }, sHor: { value: c(0, 0, 0) }, sGlow: { value: c(0, 0, 0) },
  sCl: { value: c(0, 0, 0) }, sCs: { value: c(0, 0, 0) }, sFog: { value: 1 },
  sSunPos: { value: c(0, 1, 0) }, sMoonPos: { value: c(0, 1, 0) }, sSat: { value: 1 },
};
export const SKY_GLSL = /* glsl */ `
uniform vec3 sZen, sMid, sHor, sGlow, sCl, sCs, sSunPos, sMoonPos; uniform float sFog;
vec3 skyRad(vec3 d) {
  float y = max(d.y, 0.0);
  vec3 col = mix(sHor, sMid, 1.0 - exp(-y * 7.5));
  col = mix(col, sZen, 1.0 - exp(-max(y - 0.02, 0.0) * 2.4));
  float mu = max(dot(d, normalize(vec3(sSunPos.x, sSunPos.y * 0.6, sSunPos.z))), 0.0);
  float low = exp(-abs(d.y) * 5.0);
  col += sGlow * (0.42 * pow(mu, 5.0) * low + 0.55 * pow(mu, 28.0) * mix(0.4, 1.0, low));
  { float opp = 0.5 - 0.5 * dot(normalize(d.xz + 1e-4), normalize(sSunPos.xz + 1e-4)); col = mix(col, vec3(dot(col, vec3(0.3, 0.5, 0.2))) * vec3(0.80, 0.92, 1.20), 0.62 * low * opp * smoothstep(1.02, 1.6, sHor.x / max(sHor.z, 1e-3))); }
  // 背日一侧略冷（地影带）
  col *= 1.0 - 0.18 * low * pow(max(-dot(normalize(d.xz + 1e-4), normalize(sSunPos.xz + 1e-4)), 0.0), 2.0);
  return col;
}`;

const smooth = (x) => x * x * (3 - 2 * x);
export class SkySystem {
  constructor(renderer, scene) {
    this.scene = scene;
    this.exposure = 1;
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.set(8192, 8192);
    sh.camera.near = 10; sh.camera.far = 620;
    sh.bias = -0.00022; sh.normalBias = 0.045; sh.radius = 1.6;
    sh.autoUpdate = false;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); // 地面与云海的反光
    scene.add(this.hemi);
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { ...S, gTime: G.gTime, gNight: G.gNight, uEnv: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */ `
varying vec3 vD; uniform float gTime, gNight, uEnv;
${NOISE_GLSL}${SKY_GLSL}
void main() {
  vec3 d = normalize(vD);
  vec3 col = skyRad(d);
  float night = smoothstep(0.3, 1.0, gNight);
  if (uEnv < 0.5) {
    // 星空与银河
    if (night > 0.0 && d.y > 0.0) {
      vec3 sd = d; float a = 0.35; sd.yz = mat2(cos(a), -sin(a), sin(a), cos(a)) * sd.yz;
      vec2 suv = vec2(atan(sd.x, sd.z), asin(clamp(sd.y, -1.0, 1.0)));
      float band = exp(-pow(dot(sd, normalize(vec3(0.75, 0.25, 0.55))) * 3.4, 2.0));
      float st = 0.0; vec3 stc = vec3(0.0);
      for (int k = 0; k < 2; k++) {
        float sc = k == 0 ? 190.0 : 420.0;
        vec3 q = sd * sc; vec3 id = floor(q); vec3 f = fract(q) - 0.5;
        float h = h31(id + float(k) * 17.0);
        float thr = k == 0 ? 0.9972 : 0.9955 - 0.006 * band;
        float s = step(thr, h) * smoothstep(0.42, 0.0, length(f)) * (0.35 + 0.65 * h31(id + 3.1));
        s *= 0.75 + 0.25 * sin(gTime * (1.5 + 3.0 * h31(id + 9.0)) + h * 900.0);
        stc += s * mix(vec3(1.0, 0.82, 0.62), vec3(0.7, 0.85, 1.25), h31(id + 5.0)) * (k == 0 ? 0.95 : 0.4);
      }
      float mw = fbm3(sd * 7.0) * fbm3(sd * 19.0 + 4.0);
      stc += band * mw * vec3(0.05, 0.055, 0.085) * 1.1;
      col += stc * night * smoothstep(0.0, 0.25, d.y);
    }
    // 太阳
    float ms = dot(d, normalize(sSunPos));
    col += sGlow * 14.0 * smoothstep(0.99985, 0.99996, ms) * step(-0.02, sSunPos.y);
    col += sGlow * 0.5 * pow(max(ms, 0.0), 700.0) * step(-0.02, sSunPos.y);
    // 月亮
    vec3 mp = normalize(sMoonPos); float mm = dot(d, mp);
    if (night > 0.0 && mm > 0.9985) {
      vec3 u = normalize(cross(vec3(0, 1, 0), mp)), v = cross(mp, u);
      vec2 q = vec2(dot(d, u), dot(d, v)) / 0.0165; float r = length(q);
      float disc = smoothstep(1.02, 0.97, r);
      float maria = smoothstep(0.35, 0.75, fbm2(q * 1.7 + 3.0));
      col = mix(col, vec3(1.45, 1.4, 1.22) * (1.0 - 0.42 * maria) * (1.0 - 0.15 * r * r), disc * night);
    }
    col += vec3(0.16, 0.2, 0.3) * night * (0.35 * pow(max(mm, 0.0), 1800.0) + 0.10 * pow(max(mm, 0.0), 60.0));
    // 高空卷云
    if (d.y > 0.015) {
      vec2 p = d.xz / (d.y + 0.11) * 1.15 + gTime * vec2(0.0022, 0.0008);
      vec2 w = vec2(fbm2(p * 0.9 + 5.0), fbm2(p * 0.9 + 11.0));
      float n = fbm2(vec2(p.x * 0.55, p.y * 1.7) + w * 1.7);
      float n2 = fbm2(p * 2.6 + w * 3.0);
      float cov = smoothstep(0.50, 0.86, n + (n2 - 0.5) * 0.34);
      float n3 = fbm2(vec2(p.x * 0.55, p.y * 1.7) + w * 1.7 + normalize(sSunPos.xz) * 0.09);
      float lit = clamp(0.55 + (n - n3) * 4.5, 0.0, 1.0);
      float mu = max(ms, 0.0);
      vec3 cc = mix(sCs * 1.25 + col * 0.25, sCl * (0.62 + 0.9 * pow(mu, 10.0)), lit);
      col = mix(col, cc, cov * 0.72 * smoothstep(0.015, 0.16, d.y));
    }
  }
  if (d.y < 0.0) { // 地平线以下：云海的平均色
    vec3 sea = mix(sCs, sCl, 0.45) * 0.8;
    col = mix(col, sea, smoothstep(0.0, uEnv > 0.5 ? 0.25 : 0.09, -d.y));
  }
  gl_FragColor = vec4(col, 1.0);
}`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.mat);
    this.dome.frustumCulled = false; this.dome.renderOrder = 10; this.dome.castShadow = false;
    scene.add(this.dome);
    // 环境贴图：由天空本身生成
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    const em = this.mat.clone();
    em.uniforms = { ...this.mat.uniforms, uEnv: { value: 1 } }; em.depthTest = false;
    const ed = new THREE.Mesh(this.dome.geometry, em); ed.frustumCulled = false;
    this.envScene.add(ed);
    this.shadowDir = new THREE.Vector3();
    this.envT = -99;
    this.setTime(6.9);
  }

  setTime(t) {
    t = ((t % 24) + 24) % 24; this.t = t;
    let i = 0; while (i < KEYS.length - 2 && t >= KEYS[i + 1].t) i++;
    const a = KEYS[i], b = KEYS[i + 1], k = smooth((t - a.t) / (b.t - a.t));
    const L = (n) => a[n] + (b[n] - a[n]) * k;
    const V = (n, u) => S[u].value.copy(a[n]).lerp(b[n], k);
    V('zen', 'sZen'); V('mid', 'sMid'); V('hor', 'sHor'); V('glow', 'sGlow'); V('cl', 'sCl'); V('cs', 'sCs');
    S.sFog.value = L('fog'); S.sSat.value = L('sat'); this.exposure = L('ex'); G.gNight.value = L('night');
    const th = ((t - 5.75) / 12.3) * Math.PI;
    S.sSunPos.value.set(Math.cos(th), Math.sin(th) * 0.95, 0.62).normalize();
    const tm = (((t + 24 - 17.8) % 24) / 12.6) * Math.PI;
    S.sMoonPos.value.set(Math.cos(tm) * 0.8, Math.sin(tm) * 0.34 + 0.06, 0.35 - 0.95 * Math.sin(tm)).normalize();
    // 主光：白昼为日，入夜转为月（月光方向取偏南，照亮殿宇正面）
    const day = t > 5.6 && t < 18.75;
    const dir = G.gSunDir.value;
    if (day) dir.copy(S.sSunPos.value); else dir.set(0.55, 0.62, 0.62).normalize();
    if (dir.y < 0.06) { dir.y = 0.06; dir.normalize(); }
    const col = new THREE.Vector3().copy(a.sun).lerp(b.sun, k);
    const edge = Math.min(Math.abs(t - 5.6), Math.abs(t - 18.75)); col.multiplyScalar(Math.min(1, 0.05 + edge * 3));
    G.gSunCol.value.setRGB(col.x, col.y, col.z);
    this.sun.color.setRGB(col.x, col.y, col.z);
    // 半球光：上为天、下为石地反照
    const z = S.sMid.value, g = S.sCs.value;
    this.hemi.color.setRGB(z.x, z.y, z.z); this.hemi.groundColor.setRGB(g.x * 1.0 + col.x * 0.02, g.y * 0.9 + col.y * 0.018, g.z * 0.8 + col.z * 0.015);
    this.hemi.intensity = 0.55;
    this.sun.target.position.set(0, 4, -8);
    this.sun.position.copy(this.sun.target.position).addScaledVector(dir, 300);
    this.dirty = true;
  }

  /** 每帧：太阳移动足够多时才重绘阴影与环境贴图 */
  update(renderer, force = false) {
    const dir = G.gSunDir.value;
    if (force || this.shadowDir.angleTo(dir) > 0.006) {
      this.shadowDir.copy(dir); this.sun.shadow.needsUpdate = true; this.shadowVersion = (this.shadowVersion || 0) + 1;
      const cam = this.sun.shadow.camera, low = 1 - dir.y; // 阴影视锥：覆盖山门广场至佛塔
      cam.left = -118; cam.right = 118; cam.top = 74 + 40 * (1 - low); cam.bottom = -60 - 60 * (1 - low);
      cam.updateProjectionMatrix();
    }
    if (force || Math.abs(this.envT - this.t) > 0.12) {
      this.envT = this.t;
      const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 10);
      this.scene.environment = rt.texture; this.scene.environmentIntensity = 0.8;
      this.envRT?.dispose(); this.envRT = rt;
    }
  }
}
