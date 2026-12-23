// 云顶禅寺 · 主程序
import './engine/globals.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { G, enlistScene } from './engine/globals.js';
import { SkySystem } from './engine/sky.js';
import { Pipeline, QUALITY } from './engine/post.js';
import { buildTerrain } from './world/terrain.js';
import { buildForest, fallingLeaves } from './world/trees.js';
import { DetailCull } from './engine/lod.js';
import { smoke } from './world/smoke.js';
import { Cranes, skyLanterns } from './world/life.js';
import { buildNav } from './world/nav.js';
import { buildTemple } from './temple/arch/layout.js';
import { furnishTemple } from './temple/furnish.js';
import { statueMaterials } from './core/materials.js';
import { Soundscape } from './ui/audio.js';
import { SCENES, TOUR } from './ui/tour.js';

const $ = (s) => document.querySelector(s), V = THREE.Vector3, qs = new URLSearchParams(location.search), lerp = (a, b, t) => a + (b - a) * t, clamp = THREE.MathUtils.clamp;
const progress = (f, t) => { $('#bar i').style.width = (f * 100).toFixed(0) + '%'; if (t !== undefined) $('#status').textContent = t; }; const breathe = () => new Promise((r) => setTimeout(r));

// ---------- 渲染 ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.3, 6000), controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.06, minDistance: 0.6, maxDistance: 420, maxPolarAngle: Math.PI * 0.62, zoomSpeed: 0.8, rotateSpeed: 0.6 });
const mobile = matchMedia('(pointer: coarse)').matches; const sky = new SkySystem(renderer, scene); if (mobile || renderer.capabilities.maxTextureSize < 8192) sky.sun.shadow.mapSize.set(4096, 4096);
const pipe = new Pipeline(renderer, scene, camera, sky, qs.get('q') || (mobile ? 'low' : 'ultra')); const snd = new Soundscape();

// ---------- 营造 ----------
progress(0.02, '开山'); await breathe(); scene.add(buildTerrain()); progress(0.10, '植木'); await breathe(); const forest = buildForest(mobile ? 2600 : 7500); scene.add(forest);
const temple = await buildTemple({ progress: (f, t) => progress(0.14 + f * 0.36, t) }); scene.add(temple.group);
const labels = []; if (!qs.has('nofig')) await furnishTemple(scene, temple, { onProgress: (f) => progress(0.5 + f * 0.3, '恭请圣像'), onStatue: (g) => labels.push(g) });
scene.add(fallingLeaves(), smoke({ pos: [0, temple.group.getObjectByName('香炉').userData.ashY + 0.3, 20], n: 70, h: 10, r: 0.8, size: 1.15, op: 0.30 }));
for (const [x, y, z] of [[0, 4.35, -13.8], [0, 3.4, 44.9]]) scene.add(smoke({ pos: [x, y, z], n: 22, h: 2.2, r: 0.05, size: 0.22, op: 0.07, drift: 0.25, speed: 0.10 }));
const cranes = new Cranes(), kongming = skyLanterns(); scene.add(cranes.mesh, kongming);
const cull = new DetailCull(temple.group), nav = buildNav(temple), box3 = new THREE.Box3(); for (const g of labels) { box3.setFromObject(g); g.userData.c = box3.getCenter(new V()); g.userData.r = box3.getSize(new V()).y; }

// ---------- 灯光池：随相机把有限的点光源分配给最近的灯火 ----------
const NL = mobile ? 3 : 6, pool = Array.from({ length: NL }, () => { const l = new THREE.PointLight(0xffb066, 0, 18, 1.7); scene.add(l); return { l, a: -1, k: 0 }; }); const anchors = temple.lights;
function updateLights(dt, inside) { const p = camera.position, nt = G.gNight.value, order = anchors.map((a, i) => [(a[4] && nt < 0.25 ? 1e6 : 0) + Math.hypot(a[0] - p.x, a[1] - p.y, a[2] - p.z), i]).sort((a, b) => a[0] - b[0]).slice(0, NL).map((x) => x[1]); const used = new Set(); for (const s of pool) { if (order.includes(s.a)) { used.add(s.a); s.k = Math.min(1, s.k + dt * 2.5); } else if (s.a >= 0) { s.k -= dt * 2.5; if (s.k <= 0) { s.a = -1; s.k = 0; } } } for (const i of order) if (!used.has(i)) { const s = pool.find((q) => q.a < 0); if (!s) break; s.a = i; s.k = snap ? 1 : 0; const a = anchors[i]; s.l.position.set(a[0], a[1], a[2]); } const T = G.gTime.value; for (const s of pool) { const a = anchors[s.a]; s.l.intensity = a ? a[3] * (a[4] ? clamp((nt - 0.25) * 1.8, 0, 1) : 1) * s.k * (0.92 + 0.08 * Math.sin(T * 7.3 + s.a * 2.1) * Math.sin(T * 4.1 + s.a)) * 0.62 : 0; } void inside; }

// ---------- 编译与殿内反射 ----------
for (const m of Object.values(statueMaterials())) if (m.isMaterial) { m.defines = { ...(m.defines || {}), INTERIOR_ENV: '' }; m.needsUpdate = true; }
enlistScene(scene); sky.setTime(+(qs.get('t') || 6.5)); progress(0.84, '点灯'); await breathe();
sky.update(renderer, true); renderer.setRenderTarget(pipe.rtS); await renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); progress(0.95, '开光'); await breathe();
const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cubeCam = new THREE.CubeCamera(0.2, 300, cubeRT); let probeT = -9, probe; let snap = true;
/** 在佛前拍一张立方体环境图，让金身映出殿内烛火与门外天光 */
function captureProbe() { probeT = sky.t; const st = (temple.statues ||= new THREE.Group()), vis = st.visible; st.visible = false; cubeCam.position.set(0, 6.4, -12.5); const sv = camera.position.clone(); camera.position.copy(cubeCam.position); snap = true; pool.forEach((s) => { s.a = -1; s.k = 0; }); updateLights(1, 1); cubeCam.update(renderer, scene); camera.position.copy(sv); st.visible = vis; const rt = sky.pmrem.fromCubemap(cubeRT.texture); probe?.dispose(); probe = rt; for (const m of Object.values(statueMaterials())) if (m.isMaterial) { m.envMap = rt.texture; m.envMapIntensity = 1.35; } }
captureProbe();

// ---------- 状态 ----------
let started = false, targetTime2 = null, mode = 'orbit', flight = null, tourI = 0, tourT = 0, flow = false, inside = 0, idleT = 0, targetTime = null, ex = sky.exposure; const vel = new V(), keys = new Set(); let yaw = 0, pitch = 0, feet = 0, bob = 0;
const roomAt = (p) => { for (let i = 0; i < G.gRoomN.value; i++) { const c = G.gRoomC.value[i], h = G.gRoomH.value[i]; if (G.gRoomP.value[i].w > 0.8 && Math.abs(p.x - c.x) < h.x && Math.abs(p.y - c.y) < h.y && Math.abs(p.z - c.z) < h.z) return 1; } return 0; };
const setQuiet = (q) => document.body.classList.toggle('quiet', q); const act = (n, on) => $(`[data-act=${n}]`)?.classList.toggle('on', on);
let capTimer; function caption(title, text, hold = 5200) { const c = $('#caption'); c.classList.remove('show'); clearTimeout(capTimer); capTimer = setTimeout(() => { c.querySelector('h2').textContent = title; c.querySelector('p').textContent = text; c.classList.add('show'); capTimer = setTimeout(() => c.classList.remove('show'), hold); }, 380); }
let hintTimer; const hint = (t, ms = 5000) => { const h = $('#hint'); h.textContent = t; h.classList.add('show'); clearTimeout(hintTimer); hintTimer = setTimeout(() => h.classList.remove('show'), ms); };
const SHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
function showTime() { const t = sky.t; $('#time').value = t; $('#hour').textContent = `${SHI[Math.floor(((t + 1) % 24) / 2)]}时 ${String(Math.floor(t)).padStart(2, '0')}:${String(Math.floor((t % 1) * 60)).padStart(2, '0')}`; }

// 两点之间若隔着殿墙则以暗场切换，否则平滑飞行
function goTo(s) { stopTour(); exitWalk(); [...$('#scenes').children].forEach((b) => b.classList.toggle('on', b.dataset.id === s.id)); const p1 = new V(...s.cam), t1 = new V(...s.tgt); const hop = roomAt(p1) || roomAt(camera.position) || camera.position.distanceTo(p1) > 130; flight = { hop, p0: camera.position.clone(), t0: controls.target.clone(), f0: camera.fov, p1, t1, f1: s.fov, k: 0, d: hop ? 1.3 : clamp(camera.position.distanceTo(p1) / 22, 2.2, 5), cut: false }; caption(s.title, s.text); }
SCENES.forEach((s) => { const b = document.createElement('button'); b.textContent = s.name; b.dataset.id = s.id; b.onclick = () => { b.blur(); goTo(s); }; $('#scenes').append(b); });
function startTour(i = 0) { targetTime2 = null; exitWalk(); flight = null; mode = 'tour'; tourI = i - 1; tourT = 1e9; act('tour', true); setQuiet(true); hint('按任意键结束巡礼', 4000); } function stopTour() { if (mode !== 'tour') return; mode = 'orbit'; pipe.fade = 1; act('tour', false); setQuiet(false); const d = new V(); camera.getWorldDirection(d); controls.target.copy(camera.position).addScaledVector(d, 8); $('#caption').classList.remove('show'); }
function enterWalk() { if (mobile) return; stopTour(); flight = null; const p = camera.position; let y = nav.ground(p.x, p.z, p.y); if (y < -900 || p.y - y > 7 || nav.blocked(p.x, p.z, y)) { p.set(...nav.start); y = 0; } feet = y; p.y = y + 1.68; const d = new V(); camera.getWorldDirection(d); if (Math.abs(d.y) > 0.8) d.set(0, 0, -1); yaw = Math.atan2(-d.x, -d.z); pitch = clamp(Math.asin(d.y), -0.6, 0.6); mode = 'walk'; camera.fov = 58; controls.enabled = false; document.body.classList.add('walking'); act('walk', true); setQuiet(true); renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); hint('W A S D 行走　鼠标环顾　Shift 快行　Esc 返回', 6000); }
function exitWalk() { if (mode !== 'walk') return; mode = 'orbit'; controls.enabled = true; document.body.classList.remove('walking'); act('walk', false); setQuiet(false); camera.fov = 48; const d = new V(); camera.getWorldDirection(d); controls.target.copy(camera.position).addScaledVector(d, 5); if (document.pointerLockElement) document.exitPointerLock(); }
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'walk') exitWalk(); }); addEventListener('mousemove', (e) => { if (mode === 'walk' && document.pointerLockElement) { yaw -= e.movementX * 0.0021; pitch = clamp(pitch - e.movementY * 0.0021, -1.35, 1.35); } });
addEventListener('keydown', (e) => { if (e.target.id === 'time') return; if (mode === 'tour' && e.key !== 'F12') { e.preventDefault(); stopTour(); return; } if (mode === 'walk' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); keys.add(e.code); if (e.code === 'KeyH') setQuiet(!document.body.classList.contains('quiet')); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear()); renderer.domElement.addEventListener('pointerdown', () => { if (mode === 'tour') stopTour(); flight = null; pipe.fade = 1; idleT = 0; });
renderer.domElement.addEventListener('wheel', () => { idleT = 0; }, { passive: true });
$('#time').oninput = (e) => { flow = false; targetTime2 = null; act('flow', false); targetTime = +e.target.value; };
const Qk = Object.keys(QUALITY); const setQ = (q) => { pipe.setQuality(q); $('[data-act=quality]').textContent = '画质 ' + QUALITY[q].label; forest.traverse((o) => { if (o.isInstancedMesh) { o.userData.n ??= o.count; o.count = Math.round(o.userData.n * QUALITY[q].trees); } }); sky.sun.shadow.needsUpdate = true; };
document.querySelectorAll('.tools button').forEach((b) => { b.onclick = () => { b.blur(); ({ tour: () => (mode === 'tour' ? stopTour() : startTour()), walk: enterWalk, flow: () => { flow = !flow; act('flow', flow); }, sound: () => { if (!snd.ctx) snd.start(); else snd.set(!snd.on); act('sound', snd.on); }, quality: () => { autoQ = false; setQ(Qk[(Qk.indexOf(pipe.quality) + 1) % Qk.length]); }, photo: () => { shot = true; } })[b.dataset.act](); }; }); let shot = false, autoQ = !qs.get('q');

// ---------- 每帧 ----------
const timer = new THREE.Timer(); let fA = 0, fN = 0, slow = 0; const mouse = new THREE.Vector2(-9, -9), tmp = new V(); addEventListener('pointermove', (e) => mouse.set(e.clientX, e.clientY));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
function step(dt) {
  if (mode === 'walk') { const f = (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown')), s = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft')), sp = keys.has('ShiftLeft') ? 7.2 : 2.9, sn = Math.sin(yaw), cs = Math.cos(yaw), l = Math.hypot(f, s) || 1; tmp.set((-sn * f + cs * s) / l * sp, 0, (-cs * f - sn * s) / l * sp); vel.lerp(tmp, 1 - Math.exp(-dt * 9)); const p = camera.position, n = Math.max(1, Math.ceil(vel.length() * dt / 0.15)); for (let i = 0; i < n; i++) for (const [dx, dz] of [[vel.x * dt / n, 0], [0, vel.z * dt / n]]) { const x = p.x + dx, z = p.z + dz, g = nav.ground(x, z, feet); if (g > -900 && !nav.blocked(x, z, g) && g > feet - 1.4) { p.x = x; p.z = z; feet = g; } } bob += vel.length() * dt * 1.9; p.y += (feet + 1.68 + Math.sin(bob * 2) * 0.022 * Math.min(1, vel.length() / 3) - p.y) * (1 - Math.exp(-dt * 11)); camera.rotation.set(pitch, yaw, 0, 'YXZ'); }
  else if (mode === 'tour') { let s = TOUR[tourI]; tourT += dt; if (!s || tourT > s.d) { tourI = (tourI + 1) % TOUR.length; s = TOUR[tourI]; tourT = 0; pipe.reset = true; snap = true; if (Math.abs(sky.t - s.h) > 0.02) { sky.setTime(s.h); showTime(); } targetTime = null; caption(...s.c.split('|'), (s.d - 2.4) * 1000); if (s.h > 17 && s.h < 18) snd.drum?.call(snd.ctx ? snd : { ctx: null }); } const k = tourT / s.d, q = k + (k * k * (3 - 2 * k) - k) * 0.5; for (let i = 0; i < 3; i++) { tmp.setComponent(i, lerp(s.t[0][i], s.t[1][i], q)); camera.position.setComponent(i, lerp(s.p[0][i], s.p[1][i], q)); } camera.fov = lerp(s.fov[0], s.fov[1], q); camera.lookAt(tmp); pipe.fade = clamp(Math.min(tourT / 0.9, (s.d - tourT) / 0.7), 0, 1); }
  else { if (flight) { const F = flight; F.k = Math.min(1, F.k + dt / F.d); if (F.hop) { pipe.fade = clamp(Math.abs(F.k - 0.5) * 2.6 - 0.3, 0, 1); if (F.k >= 0.5 && !F.cut) { F.cut = true; pipe.reset = snap = true; camera.position.copy(F.p1); controls.target.copy(F.t1); camera.fov = F.f1; } } else { const e = ease(F.k); camera.position.lerpVectors(F.p0, F.p1, e); camera.position.y += Math.sin(e * Math.PI) * Math.min(18, F.p0.distanceTo(F.p1) * 0.12); controls.target.lerpVectors(F.t0, F.t1, e); camera.fov = lerp(F.f0, F.f1, e); } if (F.k >= 1) { flight = null; pipe.fade = 1; } } controls.autoRotate = !flight && idleT > 14 && !roomAt(camera.position); controls.autoRotateSpeed = 0.22; controls.update(dt); idleT += dt; }
}
function frame(now) {
  timer.update(now); const dt = Math.min(0.1, timer.getDelta()); G.gTime.value += dt; step(dt);
  if (targetTime2 !== null) { sky.setTime(Math.min(targetTime2, sky.t + dt * 0.11)); showTime(); if (sky.t >= targetTime2) targetTime2 = null; }
  if (flow) { sky.setTime(sky.t + dt * 0.22); showTime(); } else if (targetTime !== null) { let d = targetTime - sky.t; const s = Math.abs(d) < 0.01 ? d : d * (1 - Math.exp(-dt * 5)); sky.setTime(sky.t + s); if (Math.abs(targetTime - sky.t) < 0.01 || (targetTime >= 24)) targetTime = null; showTime(); }
  const r = roomAt(camera.position), a = snap ? 1 : 1 - Math.exp(-dt * 1.7); inside = lerp(inside, r, a); const want = lerp(sky.exposure, lerp(1.75, 2.0, G.gNight.value), inside); ex = lerp(ex, want, snap ? 1 : 1 - Math.exp(-dt * 2.4)); pipe.exposure = ex; const near = inside > 0.5 || mode === 'walk' ? 0.1 : camera.position.y > 45 ? 1 : 0.3; if (camera.near !== near) { camera.near = near; }
  cranes.update(G.gTime.value + 60, G.gNight.value); kongming.visible = G.gNight.value > 0.74; updateLights(dt, inside); snap = false; if (Math.abs(probeT - sky.t) > 1.6 && targetTime === null && !flow) captureProbe(); sky.update(renderer); cull.update(camera, pipe.h, pipe.Q.cull, sky.sun.shadow.needsUpdate); pipe.render(dt); snd.update(G.gTime.value, { inside, night: G.gNight.value, nearPagoda: camera.position.z < -60 });
  if (shot) { shot = false; renderer.domElement.toBlob((b) => { const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = `云顶禅寺_${$('#hour').textContent.replace(/[ :]/g, '')}.png`; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000); }, 'image/png'); }
  // 造像名号
  if (pipe.frame % 6 === 0) { let best = null, bd = 1e9; if (inside > 0.5 && mode !== 'tour') for (const g of labels) { tmp.copy(g.userData.c); const d = tmp.distanceTo(camera.position); if (d > 15) continue; tmp.project(camera); if (tmp.z > 1) continue; const x = (tmp.x + 1) / 2 * innerWidth, y = (1 - tmp.y) / 2 * innerHeight, mx = mode === 'walk' ? innerWidth / 2 : mouse.x, my = mode === 'walk' ? innerHeight / 2 : mouse.y, R = g.userData.r * 0.42 / d * innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360)); const q = Math.hypot(x - mx, y - my) / R; if (q < 1 && q * d < bd) { bd = q * d; best = [g, x, y - R]; } } const L = $('#label'); if (best) { L.textContent = best[0].userData.statue.name; L.style.left = best[1] + 'px'; L.style.top = Math.max(44, best[2]) + 'px'; } L.style.opacity = best ? 1 : 0; }
  fA += dt; fN++; if (fA > 1) { const fps = fN / fA; $('#stats').textContent = `${Math.round(fps)} fps`; if (autoQ && started && !document.hidden) { slow = fps < 34 ? slow + 1 : 0; const i = Qk.indexOf(pipe.quality); if (slow >= 4 && i < Qk.length - 1) { setQ(Qk[i + 1]); slow = 0; } } fA = fN = 0; }
}
const S0 = SCENES[0]; camera.position.set(-150, 20, -20); controls.target.set(60, 17, 12); camera.fov = 45; showTime(); setQ(pipe.quality); frame(performance.now()); renderer.setAnimationLoop(frame);
progress(1, ''); $('#veil').classList.add('open'); $('#bar').style.opacity = 0; $('#enter').hidden = false;
function enter(sound = true) { if (started) return; started = true; if (sound) { snd.start(); act('sound', true); } $('#veil').classList.add('gone'); $('#hud').classList.remove('hidden'); setTimeout(() => $('#veil').remove(), 1800); goTo(S0); flight.hop = false; flight.d = 10; if (!qs.has('t')) targetTime2 = 7.7; }
$('#enter').onclick = () => enter(); if (qs.has('auto')) enter(false);
addEventListener('resize', () => pipe.resize());
window.__app = { cranes, scene, camera, controls, renderer, temple, sky, pipe, G, nav, enter, startTour, goTo, enterWalk, TOUR, SCENES, frame, setTime: (t) => { targetTime = null; sky.setTime(t); showTime(); }, setView: (n) => { stopTour(); exitWalk(); flight = null; idleT = -1e9; snap = true; pipe.reset = true; pipe.fade = 1; Object.assign(controls, { minDistance: 0.01, maxDistance: 1e5, maxPolarAngle: Math.PI }); camera.position.set(n[0], n[1], n[2]); controls.target.set(n[3], n[4], n[5]); if (n[6]) camera.fov = n[6]; controls.update(); }, state: () => ({ mode, inside, ex, feet, p: camera.position.toArray(), q: pipe.quality }) };
