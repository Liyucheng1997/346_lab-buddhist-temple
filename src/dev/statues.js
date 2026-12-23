// 造像工作台：?id=造像 id（读烘焙文件） | ?s=预设名&q=质量（浏览器内实时雕塑） | ?bin=预览文件名 | ?all=id,id | &clay=1 素模 | &light=flat
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SculptPool, assembleStatue } from '../sculpt/pool.js';
import { loadBin, loadStatue, STATUE_LIST } from '../sculpt/load.js';
import { statueMaterials } from '../core/materials.js';
import { lotusThrone } from '../temple/throne.js';
import { buddhaMandorla } from '../temple/mandorla.js';

const PRESETS = Object.fromEntries(STATUE_LIST.map((s) => [s.name, [s.type, s.params, s.id]]));
const qs = new URLSearchParams(location.search), clay = qs.get('clay');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0907);
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 100);
const controls = new OrbitControls(camera, renderer.domElement);

// 殿堂环境：昏暗的木构大殿，正面大门透入柔和天光，两侧与供桌有烛光
function hallEnv() {
  const s = new THREE.Scene(), box = (w, h, d, x, y, z, c, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); return m; };
  const room = box(20, 12, 20, 0, 4, 0, 0x1a100a, 0.6); room.material.side = THREE.BackSide;
  box(20, 0.1, 20, 0, -2, 0, 0x2a1a10, 1.0);
  for (const x of [-4.4, 0, 4.4]) box(2.9, 5, 0.1, x, 2.2, 9.8, 0xfff0d8, 7);       // 三开间隔扇门
  for (const x of [-9.8, 9.8]) box(0.1, 1.2, 9, x, 5.5, 1, 0xffd9a8, 2.2);              // 侧高窗
  box(7, 0.2, 0.6, 0, -1.1, 6, 0xff9a48, 6);                                             // 供桌烛火
  for (const x of [-6, 6]) box(0.5, 0.5, 0.5, x, 0.5, 4, 0xffa050, 26);
  for (let i = -3; i <= 3; i++) box(0.35, 9, 0.35, i * 2.9, 3, -6, 0x3a120c, 1.2);
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0.015).texture;
}
const env = hallEnv(); scene.environment = env; scene.environmentIntensity = 1;
for (const m of Object.values(statueMaterials())) { m.envMap = env; m.envMapIntensity = 1; }
const H = Number(qs.get('h') || 0);
const key = new THREE.SpotLight(0xffe6c4, 60, 0, 0.5, 0.8, 2); key.position.set(1.9, 4.2, 4.2); key.target.position.set(0, 1.2, 0); key.castShadow = true;
key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -0.00015; key.shadow.normalBias = 0.004; key.shadow.radius = 5; key.shadow.camera.near = 1; key.shadow.camera.far = 14;
scene.add(key, key.target);
for (const [x, i] of [[-1.8, 5], [1.6, 3]]) { const c = new THREE.PointLight(0xff8f3c, i, 8, 2); c.position.set(x, 0.75, 2.0); scene.add(c); }
const rim = new THREE.SpotLight(0xbfd0ff, 22, 0, 0.6, 1, 2); rim.position.set(-3, 3.6, -2.6); rim.target.position.set(0, 1.4, 0); scene.add(rim, rim.target);
const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ color: 0x1c1511, roughness: 0.55 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

const root = new THREE.Group(); scene.add(root);
const info = document.getElementById('info'), sel = document.getElementById('type');
for (const k of Object.keys(PRESETS)) sel.add(new Option(k, k));
const countTris = (o) => { let t = 0, d = 0; o.traverse((m) => { if (m.isMesh) { t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * (m.count ?? 1); d++; } }); return `${(t / 1000) | 0}k 三角面 / ${d} 次绘制`; };
const clayMat = new THREE.MeshStandardMaterial({ color: 0xb9ada0, roughness: 0.75 });
clayMat.vertexColors = false;

function stage(g, kind) {
  root.clear();
  if (kind === 'buddha' && !qs.get('bare')) {
    const th = lotusThrone(0.95), k = 1.65 / 2.845; th.scale.setScalar(k); root.add(th);
    g.position.y = th.userData.top * k;
    if (!qs.get('nomand')) { const b = buddhaMandorla(); b.position.copy(g.position); root.add(b); }
  } else g.position.y = 0;
  root.add(g);
  if (clay) g.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) o.material = clayMat; });
  info.textContent = countTris(g) + (kind === 'buddha' ? ' + 座光 ' + countTris(root) : ''); window.__seat = g.position.y;
}
async function show() {
  const bin = qs.get('bin'), id = qs.get('id'), s = qs.get('s') || sel.value;
  try {
    let g, kind;
    if (bin) { const d = await loadBin('/node_modules/.sculpt/' + bin + '.bin?t=' + Date.now()); if (!d) throw new Error('无预览文件 ' + bin); g = assembleStatue(d); kind = qs.get('kind') || (bin.startsWith('buddha') ? 'buddha' : ''); }
    else if (id) { g = await loadStatue(id); kind = id.startsWith('buddha') ? 'buddha' : ''; }
    else { const [type, params, pid] = PRESETS[s]; const d = await new SculptPool(1).run(type, { ...params, quality: Number(qs.get('q') || 2.5) }); g = assembleStatue(d); kind = pid.startsWith('buddha') ? 'buddha' : ''; }
    stage(g, kind);
  } catch (e) { info.textContent = '出错：' + e.message; console.error(e); }
  window.__ready = true;
}
sel.onchange = () => { qs.delete('id'); qs.delete('bin'); qs.set('id', PRESETS[sel.value][2]); show(); };
const all = qs.get('all');
if (all) {
  const ids = all === '1' ? STATUE_LIST.map((s) => s.id) : all.split(','), gap = Number(qs.get('gap') || 1.5), size = Number(qs.get('size') || 1.8);
  Promise.all(ids.map(async (id, i) => { const pre = qs.get('pre') ? await loadBin('/node_modules/.sculpt/' + id + '.bin?t=' + Date.now()) : null; const g = pre ? assembleStatue(pre) : await loadStatue(id); const h = pre ? pre.height : g.userData.statue.height; g.scale.setScalar(size / h); g.position.x = (i - (ids.length - 1) / 2) * gap; root.add(g); if (clay) g.traverse((o) => { if (o.isMesh) o.material = clayMat; }); }))
    .then(() => { info.textContent = countTris(root); window.__ready = true; }).catch((e) => { info.textContent = '出错：' + e.message; window.__ready = true; });
  key.position.set(3, 6, 8); key.intensity = 260; key.angle = 0.7;
} else show();
if (H) { key.position.multiplyScalar(H / 1.6); key.intensity *= (H / 1.6) ** 2; key.target.position.y = H * 0.55; rim.position.multiplyScalar(H / 1.6); rim.intensity *= (H / 1.6) ** 2; }

const setView = (n) => { camera.position.set(n[0], n[1], n[2]); controls.target.set(n[3], n[4], n[5]); if (n[6]) { camera.fov = n[6]; camera.updateProjectionMatrix(); } controls.update(); };
setView([0.9, 1.6, 4.4, 0, 1.0, 0, 30]);
window.__app = { renderer, camera, controls, scene, setView };
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
