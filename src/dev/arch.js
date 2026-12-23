// 建筑工作台：/arch.html?part=大雄宝殿&t=8  单独预览某个构件，沿用正式的天光与后期管线
import '../engine/globals.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { G, enlistScene } from '../engine/globals.js';
import { SkySystem } from '../engine/sky.js';
import { Pipeline } from '../engine/post.js';
import { BEASTS, PartBuilder } from '../temple/arch/util.js';
import { loadBeast, BEAST_LIST } from '../sculpt/beasts/load.js';
import { buildHall } from '../temple/arch/hall.js';
import { buildGate } from '../temple/arch/gate.js';
import { buildTower } from '../temple/arch/tower.js';
import { buildPagoda } from '../temple/arch/pagoda.js';
import { buildPaifang } from '../temple/arch/structures.js';
import { buildIncenseBurner, buildStoneLantern, buildStele } from '../temple/arch/details.js';
import { dougongGeometry } from '../temple/arch/dougong.js';
import { AM } from '../temple/arch/materials.js';
import { HALL_SPECS } from '../temple/arch/layout.js';
import { buildPine, buildBroad } from '../world/trees.js';

const PARTS = {
  ...Object.fromEntries(['tianwang', 'daxiong', 'cangjing'].map((k) => [HALL_SPECS[k].name, () => buildHall(HALL_SPECS[k])])),
  山门: () => buildGate({ plaqueText: '云顶禅寺' }), 牌坊: () => buildPaifang(), 钟楼: () => buildTower({ kind: 'bell' }), 鼓楼: () => buildTower({ kind: 'drum' }), 木塔: () => buildPagoda(),
  斗拱: () => new PartBuilder().add(dougongGeometry({ tiers: 4 }), AM.vcolor(), new THREE.Matrix4().makeScale(3, 3, 3)).inst(dougongGeometry({ tiers: 4 }), AM.vcolor(), [new THREE.Matrix4().makeScale(3, 3, 3)]).build(),
  香炉: () => buildIncenseBurner({ scale: 1.25 }), 石灯: () => buildStoneLantern(), 石碑: () => buildStele(), 古松: () => buildPine(3, { h: 9 }), 银杏: () => buildBroad(3, { h: 14 }), 枫树: () => buildBroad(5, { h: 11, kind: 'maple' }),
};
await Promise.all(BEAST_LIST.map(async (x) => { const id = typeof x === 'string' ? x : x.id; BEASTS[id] = await loadBeast(id); }));
const qs = new URLSearchParams(location.search), sel = document.getElementById('scene'); for (const k of Object.keys(PARTS)) sel.add(new Option(k, k)); sel.value = PARTS[qs.get('part')] ? qs.get('part') : '大雄宝殿'; sel.onchange = () => { location.search = '?part=' + encodeURIComponent(sel.value); };
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.2, 6000), controls = new OrbitControls(camera, renderer.domElement), sky = new SkySystem(renderer, scene), pipe = new Pipeline(renderer, scene, camera, sky, 'high');
const g = PARTS[sel.value](); scene.add(g); const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), AM.paving()); floor.receiveShadow = true; scene.add(floor);
const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length(); controls.target.copy(c); camera.position.copy(c).add(new THREE.Vector3(0.55, 0.18, 1).multiplyScalar(r * 0.95)); sky.setTime(+(qs.get('t') || 8.5)); enlistScene(scene); sky.update(renderer, true);
renderer.setAnimationLoop((t) => { G.gTime.value = t / 1000; controls.update(); sky.update(renderer); pipe.exposure = sky.exposure; pipe.render(0.016); }); addEventListener('resize', () => pipe.resize());
window.__app = { renderer, scene, camera, controls, pipe, setView: (n) => { camera.position.set(n[0], n[1], n[2]); controls.target.set(n[3], n[4], n[5]); if (n[6]) camera.fov = n[6]; pipe.reset = true; } };
