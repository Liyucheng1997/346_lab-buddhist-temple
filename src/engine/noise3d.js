// 在 GPU 上生成可平铺的三维噪声：R = Perlin-Worley 低频团块，G = Worley 细节，B = 平滑噪声
import * as THREE from 'three';
export function makeNoise3D(renderer, N = 80) {
  const rt = new THREE.WebGL3DRenderTarget(N, N, N, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false });
  const t = rt.texture;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter;
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { z: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `varying vec2 v; uniform float z;
vec3 h33(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float worley(vec3 p, float per){ vec3 i = floor(p), f = fract(p); float d = 1e9;
  for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int k=-1;k<=1;k++){ vec3 g = vec3(x,y,k); vec3 o = h33(mod(i+g, per)+7.0); vec3 r = g+o-f; d = min(d, dot(r,r)); } return 1.0 - sqrt(d); }
float perlin(vec3 p, float per){ vec3 i = floor(p), f = fract(p); vec3 u = f*f*f*(f*(f*6.-15.)+10.); float s = 0.;
  for (int k=0;k<8;k++){ vec3 g = vec3(k&1, (k>>1)&1, (k>>2)&1); vec3 r = h33(mod(i+g, per)+31.0)*2.-1.; vec3 w = mix(1.-u, u, g); s += w.x*w.y*w.z*dot(r, f-g); } return s; }
void main(){ vec3 p = vec3(v, z);
  float pf = 0., a = .5; float q = 4.; for (int i=0;i<4;i++){ pf += a*perlin(p*q, q); q*=2.; a*=.5; }
  float w1 = worley(p*4.,4.)*.625 + worley(p*8.,8.)*.25 + worley(p*16.,16.)*.125;
  float w2 = worley(p*8.,8.)*.55 + worley(p*16.,16.)*.3 + worley(p*28.,28.)*.15;
  float pn = clamp(pf*1.25+.5, 0., 1.);
  gl_FragColor = vec4(clamp(pn*.55 + w1*.6 - .12, 0., 1.), clamp(w2,0.,1.), pn, 1.); }`,
  });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const old = renderer.getRenderTarget();
  for (let i = 0; i < N; i++) { mat.uniforms.z.value = (i + 0.5) / N; renderer.setRenderTarget(rt, i); renderer.render(scene, cam); }
  renderer.setRenderTarget(old); mat.dispose();
  return t;
}
