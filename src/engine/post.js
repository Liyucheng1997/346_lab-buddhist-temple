// 自研后期管线：HDR 场景 → GTAO → 体积光与云海（半分辨率光线步进）→ 合成 → TAA → 泛光 → 电影调色
import * as THREE from 'three';
import { G, NOISE_GLSL, ROOM_GLSL } from './globals.js';
import { S, SKY_GLSL } from './sky.js';
import { makeNoise3D } from './noise3d.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HF = THREE.HalfFloatType;
const rtOpt = (o = {}) => ({ type: HF, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });

export const QUALITY = {
  ultra: { px: 1.5, vol: 0.5, cloud: 64, cloudLight: 3, fog: 28, ao: 7, cull: 1.2, trees: 1, label: '极致' },
  high: { px: 1.25, vol: 0.5, cloud: 44, cloudLight: 2, fog: 18, ao: 5, cull: 2.2, trees: 0.8, label: '高' },
  medium: { px: 1.0, vol: 0.4, cloud: 30, cloudLight: 1, fog: 12, ao: 4, cull: 4.5, trees: 0.55, label: '中' },
  low: { px: 0.8, vol: 0.33, cloud: 18, cloudLight: 1, fog: 0, ao: 0, cull: 9, trees: 0.35, label: '低' },
};

export class Pipeline {
  constructor(renderer, scene, camera, sky, quality = 'high') {
    Object.assign(this, { renderer, scene, camera, sky });
    this.noise = makeNoise3D(renderer);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad);
    this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.frame = 0; this.exposure = 0; this.fade = 1; this.dof = 0;
    this.cam = {
      uIVP: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() },
      uCam: { value: new THREE.Vector3() }, uNF: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2() }, uF: { value: 0 },
      uP: { value: new THREE.Vector4() }, uView: { value: new THREE.Matrix4() },
    };
    this.setQuality(quality);
  }
  mat(fs, uniforms = {}, defines = {}) {
    return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fs, uniforms: { ...this.cam, ...uniforms }, defines, depthTest: false, depthWrite: false, toneMapped: false });
  }
  setQuality(q) {
    this.quality = q; const Q = this.Q = QUALITY[q];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) >= 1.5 ? Math.min(Q.px, devicePixelRatio) : Math.min(Q.px, 1.25));
    this.mats?.forEach((m) => m.dispose());
    const COMMON = /* glsl */ `varying vec2 vUv; uniform mat4 uIVP, uVP, uPrevVP, uView; uniform vec3 uCam; uniform vec2 uNF, uRes; uniform float uF; uniform vec4 uP;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float linZ(float d){ return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
vec3 wpos(vec2 uv, float d){ vec4 p = uIVP * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
`;
    // ---------------- GTAO（半分辨率，视空间） ----------------
    this.aoMat = this.mat(COMMON + /* glsl */ `uniform sampler2D tDepth;
vec3 vp(vec2 uv){ float z = linZ(texture2D(tDepth, uv).r); return vec3((uv * 2.0 - 1.0 + uP.zw) * z / uP.xy, -z); }
void main(){
  float d = texture2D(tDepth, vUv).r; if (d >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 P = vp(vUv); vec2 px = 1.0 / uRes;
  vec3 r = vp(vUv + vec2(px.x, 0.0)) - P, l = P - vp(vUv - vec2(px.x, 0.0));
  vec3 t = vp(vUv + vec2(0.0, px.y)) - P, b = P - vp(vUv - vec2(0.0, px.y));
  vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
  vec3 V = normalize(-P);
  float ao = 0.0; const float R = 1.7;
  float ph = ign(gl_FragCoord.xy + 5.588238 * mod(uF, 64.0)); float jit = fract(ph * 7.13 + uF * 0.618034);
  float rad = min(R * uP.y * 0.5 / -P.z, 0.22);
  for (int s = 0; s < 2; s++) {
    float a = (float(s) + ph) * 1.5707963; vec2 o = vec2(cos(a), sin(a));
    vec3 sd = vec3(o, 0.0); vec3 od = sd - dot(sd, V) * V; vec3 ax = cross(sd, V); vec3 pn = N - ax * dot(N, ax) / max(dot(ax, ax), 1e-5);
    float pl = length(pn); float cn = clamp(dot(pn, V) / max(pl, 1e-5), -1.0, 1.0); float n = sign(dot(od, pn)) * acos(cn);
    vec2 h = vec2(-1.0);
    for (int k = 0; k < 2; k++) { float sg = k == 0 ? 1.0 : -1.0; float ch = cos(n + sg * 1.5707963);
      for (int i = 0; i < AO_STEPS; i++) {
        float q = (float(i) + jit) / float(AO_STEPS); vec2 uv = vUv + sg * o * vec2(uRes.y / uRes.x, 1.0) * (q * q * rad + px.y * 1.2);
        vec3 D = vp(uv) - P; float L = length(D); float c = dot(D / L, V);
        c = mix(ch, c, clamp(1.35 - L * L / (R * R) * 1.35, 0.0, 1.0)); ch = max(ch, c);
      }
      if (k == 0) h.x = acos(clamp(ch, -1.0, 1.0)); else h.y = -acos(clamp(ch, -1.0, 1.0));
    }
    float h1 = n + clamp(h.y - n, -1.5707963, 1.5707963), h2 = n + clamp(h.x - n, -1.5707963, 1.5707963);
    ao += pl * 0.25 * (cn + 2.0 * h1 * sin(n) - cos(2.0 * h1 - n) + cn + 2.0 * h2 * sin(n) - cos(2.0 * h2 - n));
  }
  gl_FragColor = vec4(clamp(ao * 0.5, 0.0, 1.0), -P.z, 0.0, 1.0);
}`, { tDepth: { value: null } }, { AO_STEPS: Math.max(Q.ao, 1) });
    // ---------------- 体积：近处薄雾光束 + 云海 ----------------
    this.volMat = this.mat(COMMON + 'precision highp sampler3D; precision highp sampler2DShadow;\n' + ROOM_GLSL + SKY_GLSL + /* glsl */ `
uniform sampler2D tDepth; uniform sampler3D tN; uniform sampler2DShadow tSh; uniform mat4 uShM; uniform float uSmoke;
float hg(float c, float g){ float k = 1.0 - g * g; return k / (12.566 * pow(max(1.0 + k - 1.0 - 2.0 * g * c + 2.0 * g * g, 1e-4), 1.5)); }
float shadowAt(vec3 p){ vec4 s = uShM * vec4(p, 1.0); if (any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0)))) return 1.0; return texture(tSh, vec3(s.xy, s.z - 0.0004)); }
const float YT = -5.0, YB = -92.0;
float cloudD(vec3 p, bool hi){
  float h = (p.y - YB) / (YT - YB); if (h > 1.0 || h < 0.0) return 0.0;
  vec3 w = vec3(gTime * 0.9, 0.0, gTime * 0.35);
  float lo = texture(tN, (p + w) * vec3(0.00135, 0.0009, 0.00135)).r;
  float md = texture(tN, (p + w * 1.6) * vec3(0.0070, 0.0078, 0.0070)).r;
  // 云海上表面：大尺度起伏 + 团块
  float top = 0.44 + 0.46 * smoothstep(0.28, 0.72, lo) + 0.62 * (md - 0.5);
  // 让开寺院所在的山顶
  float dc = length((p.xz - vec2(0.0, -8.0)) / vec2(58.0, 110.0)); top -= 0.32 * (1.0 - smoothstep(0.75, 1.5, dc));
  float d = clamp((top - h) * 5.5, 0.0, 1.0);
  if (d <= 0.0) return 0.0;
  if (hi) { vec3 q = (p + w * 2.6) * 0.019; float e = texture(tN, q).g * 0.65 + texture(tN, q * 2.7 + 0.3).g * 0.35; d = clamp(d - (1.0 - e) * 0.95 * (1.0 - d * 0.62), 0.0, 1.0); }
  return d;
}
void main(){
  float dep = texture2D(tDepth, vUv).r;
  vec3 W = wpos(vUv, min(dep, 0.9999999)); vec3 rd = W - uCam; float dist = length(rd); rd /= dist;
  bool isSky = dep >= 0.99999; if (isSky) dist = 1e6;
  float ph = fract(ign(gl_FragCoord.xy) + uF * 0.61803399);
  vec3 L = gSunDir; float mu = dot(rd, L);
  vec3 S = vec3(0.0); float T = 1.0;
  vec3 hz = skyRad(normalize(vec3(rd.x, 0.035, rd.z)));
  // —— 近处：薄雾中的光束 ——
  float phase = hg(mu, 0.62) * 0.75 + hg(mu, -0.2) * 0.25;
#if FOG_STEPS > 0
  float maxF = min(dist, 170.0); float prev = 0.0;
  for (int i = 0; i < FOG_STEPS; i++) {
    float q = (float(i) + ph) / float(FOG_STEPS); float t = maxF * q * q; float dt = maxF * (2.0 * q) / float(FOG_STEPS); 
    vec3 p = uCam + rd * t;
    vec3 rl = roomLight(p);
    float n = texture(tN, (p + vec3(gTime * 0.55, -gTime * 0.05, gTime * 0.2)) * vec3(0.011, 0.02, 0.011)).b;
    float den = 0.0019 * sFog * exp(-max(p.y - 1.0, 0.0) / 11.0) * (0.25 + 1.75 * smoothstep(0.3, 0.75, n));
    den += 0.010 * rl.z * (0.5 + n);
    float sh = shadowAt(p);
    vec3 li = gSunCol * sh * phase * 1.6 + sMid * 0.42 * rl.x + gWarm * rl.y * rl.z * gWarmI * 0.20;
    float a = 1.0 - exp(-den * dt);
    S += T * a * li; T *= 1.0 - a;
  }
#endif
  // —— 云海 ——
  float t0 = (YT - uCam.y) / rd.y, t1 = (YB - uCam.y) / rd.y; if (t0 > t1) { float x = t0; t0 = t1; t1 = x; }
  if (uCam.y < YT && uCam.y > YB) t0 = 0.0;
  t0 = max(t0, 0.0); t1 = min(t1, min(dist, 3200.0));
  float cT = 1.0; vec3 cS = vec3(0.0); float cz = 0.0, cw = 0.0;
  if (t1 > t0) {
    float span = min(t1 - t0, 1500.0);
    float t = t0, stp = max(span / float(CLOUD_STEPS), 1.6 + t0 * 0.006); 
    t += stp * ph;
    float cph = mix(hg(mu, 0.72) * 5.5, hg(mu, -0.12) * 7.0, 0.55) ;
    for (int i = 0; i < CLOUD_STEPS; i++) {
      if (t > t1 || cT < 0.015) break;
      vec3 p = uCam + rd * t; float d = cloudD(p, true);
      if (d > 0.004) {
        float od = 0.0, ls = 5.0; vec3 q = p;
        for (int j = 0; j < CLOUD_LIGHT; j++) { q += L * ls; od += cloudD(q, false) * ls; ls *= 2.3; }
        float h = clamp((p.y - YB) / (YT - YB), 0.0, 1.0);
        float bt = exp(-od * 0.085) * 0.78 + exp(-od * 0.016) * 0.22;
        vec3 lit = sCl * bt * (0.72 + cph * 0.62) * (0.45 + 0.55 * h) + sCs * (0.22 + 0.80 * h * h) + sMid * 0.10 * h;
        float a = 1.0 - exp(-d * 0.085 * stp);
        cS += cT * a * lit; cz += cT * a * t; cw += cT * a; cT *= 1.0 - a;
      }
      t += stp * (d > 0.0 ? 1.0 : 1.5); stp *= 1.028;
    }
    // 云的大气透视：远处融进天色
    if (cw > 0.0) { float z = cz / cw; float f = 1.0 - exp(-pow(z / 1250.0, 1.35)); cS = mix(cS, hz * cw, f); }
    if (isSky && rd.y < 0.0) { float f = smoothstep(1500.0, 3000.0, t0); cS = mix(cS, hz, f); cT *= 1.0 - f; }
  }
  // —— 远景大气透视（作用于实体）——
  float aT = 1.0; vec3 aS = vec3(0.0);
  if (!isSky) {
    float hAvg = exp(-max((uCam.y + W.y) * 0.5, -20.0) / 160.0);
    float f = 1.0 - exp(-pow(dist * mix(0.6, 1.0, sFog) / 1450.0 * hAvg, 1.2)); aT = 1.0 - f; aS = (hz * 0.80 + gSunCol * hg(mu, 0.7) * 0.12) * f;
  }
  // 顺序：近雾 → (云 → 大气 → 物体)
  float tot = T * cT * aT;
  vec3 col = S + T * (cS + cT * aS);
  gl_FragColor = vec4(col, tot);
}`, { tDepth: { value: null }, tN: { value: this.noise }, tSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uSmoke: { value: 0 }, ...S, ...G },
      { FOG_STEPS: Q.fog, CLOUD_STEPS: Q.cloud, CLOUD_LIGHT: Q.cloudLight });
    // ---------------- 合成 ----------------
    this.compMat = this.mat(COMMON + /* glsl */ `uniform sampler2D tCol, tDepth, tVol, tAO; uniform vec2 uVR;
void main(){
  float d = texture2D(tDepth, vUv).r, z = linZ(d);
  vec3 c = texture2D(tCol, vUv).rgb; c = max(c, 0.0); c = min(c, vec3(60.0));
  // 深度感知上采样
  vec2 p = vUv * uVR - 0.5, f = fract(p), b = (floor(p) + 0.5) / uVR; vec4 V = vec4(0.0); float A = 0.0, w = 0.0, wa = 0.0;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1); vec2 u = b + o / uVR; float zz = linZ(texture2D(tDepth, u).r);
    float k = (mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) + 0.02) / (0.02 + abs(z - zz) / max(z, 0.1)); V += texture2D(tVol, u) * k; w += k; }
  V /= w;
#ifdef USE_AO
  vec2 ar = uRes * 0.5; p = vUv * ar - 0.5; f = fract(p); b = (floor(p) + 0.5) / ar;
  for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) { vec2 u = b + vec2(x, y) / ar; vec2 a = texture2D(tAO, u).rg; float k = 1.0 / (0.03 + abs(z - a.y) / max(z, 0.1) * 4.0); A += a.x * k; wa += k; }
  A = d >= 1.0 ? 1.0 : A / wa; A = mix(A, 1.0, smoothstep(120.0, 400.0, z));
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722)); 
  vec3 ma = mix(vec3(A), pow(vec3(max(A, 0.001)), vec3(0.85, 1.05, 1.15)), 0.6);   // 暖色渗透的遮蔽
  c *= mix(ma * ma * 0.35 + ma * 0.65, vec3(1.0), smoothstep(1.2, 9.0, lum) * 0.55);
#endif
  gl_FragColor = vec4(c * V.a + V.rgb, 1.0);
}`, { tCol: { value: null }, tDepth: { value: null }, tVol: { value: null }, tAO: { value: null }, uVR: { value: new THREE.Vector2() } }, Q.ao ? { USE_AO: 1 } : {});
    // ---------------- TAA ----------------
    this.taaMat = this.mat(COMMON + /* glsl */ `uniform sampler2D tCur, tHist, tDepth; uniform float uReset;
vec3 tm(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); } vec3 itm(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
vec3 yc(vec3 c){ return vec3(dot(c, vec3(.25,.5,.25)), dot(c, vec3(.5,0.,-.5)), dot(c, vec3(-.25,.5,-.25))); }
vec3 iyc(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 hist(vec2 uv){ vec2 s = uv * uRes, c = floor(s - .5) + .5, f = s - c; vec2 w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f);
  vec2 w12 = w1+w2, t0 = (c-1.)/uRes, t3 = (c+2.)/uRes, t12 = (c+w2/w12)/uRes; vec4 r = vec4(0.);
  r += vec4(texture2D(tHist, vec2(t12.x,t0.y)).rgb,1.)*w12.x*w0.y; r += vec4(texture2D(tHist, vec2(t0.x,t12.y)).rgb,1.)*w0.x*w12.y;
  r += vec4(texture2D(tHist, t12).rgb,1.)*w12.x*w12.y; r += vec4(texture2D(tHist, vec2(t3.x,t12.y)).rgb,1.)*w3.x*w12.y; r += vec4(texture2D(tHist, vec2(t12.x,t3.y)).rgb,1.)*w12.x*w3.y;
  return max(r.rgb / r.a, 0.0); }
void main(){
  vec2 px = 1.0 / uRes; vec3 m1 = vec3(0.0), m2 = vec3(0.0), cur = vec3(0.0); float md = 1.0; vec2 mo = vec2(0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 o = vec2(x, y) * px; vec3 c = yc(tm(texture2D(tCur, vUv + o).rgb)); m1 += c; m2 += c * c; if (x == 0 && y == 0) cur = c;
    float d = texture2D(tDepth, vUv + o).r; if (d < md) { md = d; mo = o; } }
  m1 /= 9.0; vec3 sg = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
  vec3 W = wpos(vUv + mo, min(md, 0.999999)); vec4 pc = uPrevVP * vec4(W, 1.0); vec2 pv = pc.xy / pc.w * 0.5 + 0.5 - mo;
  vec2 vel = (vUv - pv) * uRes; float sp = length(vel);
  if (uReset > 0.5 || any(lessThan(pv, vec2(0.0))) || any(greaterThan(pv, vec2(1.0)))) { gl_FragColor = vec4(itm(iyc(cur)), 1.0); return; }
  vec3 h = yc(tm(hist(pv))); float g = mix(2.2, 1.15, clamp(sp * 0.25, 0.0, 1.0));
  vec3 lo = m1 - g * sg, hi = m1 + g * sg; vec3 c = 0.5 * (lo + hi), e = 0.5 * (hi - lo) + 1e-4; vec3 q = (h - c) / e; float mx = max(abs(q.x), max(abs(q.y), abs(q.z))); if (mx > 1.0) h = c + (h - c) / mx;
  float a = mix(0.06, 0.13, clamp(sp * 0.12, 0.0, 1.0));
  gl_FragColor = vec4(max(itm(iyc(mix(h, cur, a))), 0.0), 1.0);
}`, { tCur: { value: null }, tHist: { value: null }, tDepth: { value: null }, uReset: { value: 1 } });
    // ---------------- 泛光（13 点下采样 + 帐篷上采样） ----------------
    this.downMat = this.mat(/* glsl */ `varying vec2 vUv; uniform sampler2D tT; uniform vec2 uS; uniform float uFirst;
vec3 s(float x, float y){ return texture2D(tT, vUv + vec2(x, y) * uS).rgb; }
float k(vec3 c){ return uFirst > 0.5 ? 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 0.35) : 1.0; }
void main(){ vec3 a = (s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.))*.25, tl=(s(-2.,2.)+s(0.,2.)+s(-2.,0.)+s(0.,0.))*.25, tr=(s(2.,2.)+s(0.,2.)+s(2.,0.)+s(0.,0.))*.25, bl=(s(-2.,-2.)+s(0.,-2.)+s(-2.,0.)+s(0.,0.))*.25, br=(s(2.,-2.)+s(0.,-2.)+s(2.,0.)+s(0.,0.))*.25;
  float wa=.5*k(a), w1=.125*k(tl), w2=.125*k(tr), w3=.125*k(bl), w4=.125*k(br); gl_FragColor = vec4((a*wa+tl*w1+tr*w2+bl*w3+br*w4)/(wa+w1+w2+w3+w4), 1.0); }`, { tT: { value: null }, uS: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.upMat = this.mat(/* glsl */ `varying vec2 vUv; uniform sampler2D tT, tB; uniform vec2 uS; uniform float uMix;
void main(){ vec3 c = vec3(0.0); for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) c += texture2D(tT, vUv + vec2(x,y)*uS).rgb * float((2-abs(x))*(2-abs(y))); c /= 16.0; gl_FragColor = vec4(mix(texture2D(tB, vUv).rgb, c, uMix), 1.0); }`, { tT: { value: null }, tB: { value: null }, uS: { value: new THREE.Vector2() }, uMix: { value: 0.62 } });
    // ---------------- 出片 ----------------
    this.outMat = this.mat(COMMON + /* glsl */ `uniform sampler2D tCol, tBloom, tDepth; uniform float uEx, uFade, sSat, gTime, uDof, uFocus;
vec3 aces(vec3 c){ const mat3 A = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), B = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  c = A * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(B * c, 0.0, 1.0); }
void main(){
  vec2 px = 1.0 / uRes; vec3 c = texture2D(tCol, vUv).rgb;
  if (uDof > 0.0) { float z = linZ(texture2D(tDepth, vUv).r); float co = clamp(abs(1.0 / uFocus - 1.0 / z) * uDof * 14.0, 0.0, 11.0); if (co > 0.6) { vec3 s = c; float w = 1.0; 
      for (int i = 1; i < 44; i++) { float r = sqrt(float(i) / 44.0) * co, a = float(i) * 2.39996; vec2 u = vUv + vec2(cos(a), sin(a)) * r * px * (uRes.y / 900.0); float zz = linZ(texture2D(tDepth, u).r); float cc = clamp(abs(1.0 / uFocus - 1.0 / zz) * uDof * 14.0, 0.0, 11.0); float k = zz < z ? smoothstep(r - 1.0, r + 1.0, cc) : 1.0; s += texture2D(tCol, u).rgb * k; w += k; } c = s / w; } }
  else { vec3 n = texture2D(tCol, vUv + vec2(0., px.y)).rgb + texture2D(tCol, vUv - vec2(0., px.y)).rgb + texture2D(tCol, vUv + vec2(px.x, 0.)).rgb + texture2D(tCol, vUv - vec2(px.x, 0.)).rgb;
    vec3 lc = log2(1.0 + c), ln = log2(1.0 + n * 0.25); c = max(exp2(lc + clamp((lc - ln) * 0.38, -0.12, 0.12)) - 1.0, 0.0); }
  c = mix(c, texture2D(tBloom, vUv).rgb, 0.075);
  c *= uEx;
  vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * 0.42;
  c = aces(c * 1.55);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, sSat * 1.04);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.10);                                   // 轻微反差
  c = c * mix(vec3(0.985, 0.995, 1.03), vec3(1.015, 1.0, 0.97), smoothstep(0.1, 0.8, l)); // 冷影暖光
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); c += (ign(gl_FragCoord.xy + mod(gTime * 60.0, 64.0)) - 0.5) / 180.0;
  gl_FragColor = vec4(c * uFade, 1.0);
}`, { tCol: { value: null }, tBloom: { value: null }, tDepth: { value: null }, uEx: { value: 1 }, uFade: { value: 1 }, sSat: S.sSat, gTime: G.gTime, uDof: { value: 0 }, uFocus: { value: 8 } });
    this.mats = [this.aoMat, this.volMat, this.compMat, this.taaMat, this.downMat, this.upMat, this.outMat];
    this.resize();
  }
  resize() {
    const r = this.renderer; r.setSize(innerWidth, innerHeight);
    const s = r.getDrawingBufferSize(new THREE.Vector2()), w = s.x, h = s.y, Q = this.Q;
    for (const k of ['rtS', 'rtAO', 'rtV', 'rtC', 'rtH0', 'rtH1']) this[k]?.dispose();
    this.rtS = new THREE.WebGLRenderTarget(w, h, rtOpt({ depthBuffer: true }));
    this.rtS.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
    this.rtS.depthTexture.minFilter = this.rtS.depthTexture.magFilter = THREE.NearestFilter;
    this.rtAO = new THREE.WebGLRenderTarget(w >> 1, h >> 1, rtOpt({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    const vw = Math.round(w * Q.vol), vh = Math.round(h * Q.vol);
    this.rtV = new THREE.WebGLRenderTarget(vw, vh, rtOpt());
    this.rtC = new THREE.WebGLRenderTarget(w, h, rtOpt()); this.rtH0 = new THREE.WebGLRenderTarget(w, h, rtOpt()); this.rtH1 = new THREE.WebGLRenderTarget(w, h, rtOpt());
    this.bl?.forEach((t) => t.dispose()); this.bu?.forEach((t) => t.dispose()); this.bl = []; this.bu = [];
    for (let i = 1; i <= 7; i++) { const a = Math.max(2, w >> i), b = Math.max(2, h >> i); this.bl.push(new THREE.WebGLRenderTarget(a, b, rtOpt())); this.bu.push(new THREE.WebGLRenderTarget(a, b, rtOpt())); }
    this.cam.uRes.value.set(w, h); this.compMat.uniforms.uVR.value.set(vw, vh); this.w = w; this.h = h; this.reset = true;
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
  }
  pass(mat, rt) { this.quad.material = mat; this.renderer.setRenderTarget(rt); this.renderer.render(this.qs, this.qc); }
  render(dt) {
    const { renderer: r, camera: c, cam: u } = this; const f = this.frame++; G.gFrame.value = f;
    c.updateMatrixWorld();
    // 抖动（Halton 2,3）
    const hal = (i, b) => { let k = 1, x = 0; while (i > 0) { k /= b; x += k * (i % b); i = Math.floor(i / b); } return x; };
    c.updateProjectionMatrix(); const P = c.projectionMatrix;
    const clean = new THREE.Matrix4().multiplyMatrices(P, c.matrixWorldInverse);
    const jx = (hal((f % 16) + 1, 2) - 0.5) * 2 / this.w, jy = (hal((f % 16) + 1, 3) - 0.5) * 2 / this.h;
    P.elements[8] += jx; P.elements[9] += jy; c.projectionMatrixInverse.copy(P).invert();
    u.uVP.value.multiplyMatrices(P, c.matrixWorldInverse); u.uIVP.value.copy(u.uVP.value).invert(); u.uView.value.copy(c.matrixWorldInverse);
    u.uCam.value.setFromMatrixPosition(c.matrixWorld); u.uNF.value.set(c.near, c.far); u.uF.value = f % 1024; u.uP.value.set(P.elements[0], P.elements[5], P.elements[8], P.elements[9]);
    if (!this.prevVP) { this.prevVP = clean.clone(); }
    u.uPrevVP.value.copy(this.prevVP);
    r.setRenderTarget(this.rtS); r.setClearColor(0x000000, 1); r.clear(); r.render(this.scene, c);
    this.info = { calls: r.info.render.calls, tris: r.info.render.triangles };
    const D = this.rtS.depthTexture;
    if (this.Q.ao) { this.aoMat.uniforms.tDepth.value = D; this.pass(this.aoMat, this.rtAO); }
    const V = this.volMat.uniforms; V.tDepth.value = D; V.tSh.value = this.sky.sun.shadow.map?.depthTexture || null; V.uShM.value.copy(this.sky.sun.shadow.matrix);
    if (V.tSh.value) this.pass(this.volMat, this.rtV);
    const C = this.compMat.uniforms; C.tCol.value = this.rtS.texture; C.tDepth.value = D; C.tVol.value = this.rtV.texture; C.tAO.value = this.rtAO.texture; this.pass(this.compMat, this.rtC);
    const T = this.taaMat.uniforms; T.tCur.value = this.rtC.texture; T.tHist.value = this.rtH0.texture; T.tDepth.value = D; T.uReset.value = this.reset ? 1 : 0; this.pass(this.taaMat, this.rtH1); this.reset = false;
    [this.rtH0, this.rtH1] = [this.rtH1, this.rtH0]; this.prevVP.copy(clean);
    let src = this.rtH0; const d = this.downMat.uniforms;
    for (let i = 0; i < 7; i++) { d.tT.value = src.texture; d.uS.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i === 0 ? 1 : 0; this.pass(this.downMat, this.bl[i]); src = this.bl[i]; }
    const U = this.upMat.uniforms; let up = this.bl[6];
    for (let i = 5; i >= 0; i--) { U.tT.value = up.texture; U.tB.value = this.bl[i].texture; U.uS.value.set(1 / up.width, 1 / up.height); this.pass(this.upMat, this.bu[i]); up = this.bu[i]; }
    const O = this.outMat.uniforms; O.tCol.value = this.rtH0.texture; O.tBloom.value = up.texture; O.tDepth.value = D; O.uEx.value = this.exposure; O.uFade.value = this.fade; O.uDof.value = this.dof; O.uFocus.value = this.focus || 8;
    this.pass(this.outMat, null);
  }
}
