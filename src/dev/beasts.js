// 瑞兽工作台：?id=lion_m&mat=stone|glaze|clay
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadBeast, BEAST_LIST } from '../sculpt/beasts/load.js';

const Q = new URLSearchParams(location.search), id = Q.get('id') || 'lion_m', glazeIds = /^(chiwen|beast_|chuishou)/;
const matName = Q.get('mat') || (glazeIds.test(id) ? 'glaze' : 'stone');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1d1814);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.05).texture; scene.environmentIntensity = 0.32;
const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.01, 200), controls = new OrbitControls(camera, renderer.domElement);
const mats = {
  stone: new THREE.MeshStandardMaterial({ color: 0xc9c3b4, roughness: 0.72, vertexColors: true }),
  glaze: new THREE.MeshPhysicalMaterial({ color: 0xd98a12, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.18, vertexColors: true }),
  clay: new THREE.MeshStandardMaterial({ color: 0xb0aca6, roughness: 0.85 }),
};
const key = new THREE.DirectionalLight(0xffe6c4, 3.1); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004;
const rim = new THREE.DirectionalLight(0x9fb4d8, 1.1), fill = new THREE.DirectionalLight(0xffd0a0, 0.35);
scene.add(key, key.target, rim, rim.target, fill, fill.target);
const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

const sel = document.getElementById('id'), ms = document.getElementById('mat');
for (const b of BEAST_LIST) sel.add(new Option(b.name + ' ' + b.id, b.id)); sel.value = id; ms.value = matName;
sel.onchange = ms.onchange = () => { location.search = '?id=' + sel.value + '&mat=' + ms.value; };

const setView = (n) => { controls.enableDamping = false; camera.position.set(n[0], n[1], n[2]); controls.target.set(n[3], n[4], n[5]); camera.fov = n[6] || 28; camera.updateProjectionMatrix(); controls.update(); };
window.__app = { renderer, camera, controls, scene, setView };
const all = Q.get('row'); // ?row=a,b,c 并排看
(async () => {
  const ids = all ? all.split(',') : [id]; const grp = new THREE.Group(); let tris = 0, x = 0;
  for (const i of ids) { const g = await loadBeast(i); if (!g) continue; tris += g.index.count / 3; const m = new THREE.Mesh(g, mats[matName]); m.castShadow = m.receiveShadow = true; const w = g.boundingBox.max.x - g.boundingBox.min.x; if (all) { m.position.x = x - g.boundingBox.min.x; x += w + 0.25; } grp.add(m); }
  if (id === 'danbi' && !all && !Q.has('flat')) grp.rotation.x = -Math.PI / 2 + 0.52;
  scene.add(grp); if (all) { grp.position.x = -x / 2; }
  const box = new THREE.Box3().setFromObject(grp), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), r = s.length() / 2 || 1;
  floor.position.y = box.min.y - 0.002; floor.scale.setScalar(r * 5);
  const L = Q.get('light') === 'l' ? -1 : 1;
  key.position.set(c.x + L * r * 1.6, c.y + r * 2.1, c.z + r * 1.9); key.target.position.copy(c); Object.assign(key.shadow.camera, { left: -r * 1.2, right: r * 1.2, top: r * 1.2, bottom: -r * 1.2, near: 0.1 * r, far: r * 7 }); key.shadow.camera.updateProjectionMatrix();
  rim.position.set(c.x - L * r * 2, c.y + r * 1.2, c.z - r * 1.6); rim.target.position.copy(c); fill.position.set(c.x - L * r * 2, c.y + r * 0.3, c.z + r * 2); fill.target.position.copy(c);
  setView([c.x + r * 1.8, c.y + r * 0.7, c.z + r * 3.6, c.x, c.y, c.z]); window.__app.box = [box.min.toArray(), box.max.toArray()];
  document.getElementById('stats').textContent = (tris | 0).toLocaleString() + ' 面';
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); }); requestAnimationFrame(() => requestAnimationFrame(() => { window.__ready = true; }));
})();
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
