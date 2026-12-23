// 总体布局（中轴 x=0，南为 +z）：云梯 → 牌坊 → 山门 → 放生池·钟鼓楼 → 天王殿 → 大院（香炉）→ 大雄宝殿 → 藏经楼 → 塔院木塔
import * as THREE from 'three';
import { mergeGroups, box, mat4, PartBuilder, shadowed, BEASTS, rectProfile } from './util.js';
import { AM } from './materials.js';
import { buildHall } from './hall.js';
import { buildGate } from './gate.js';
import { buildTower } from './tower.js';
import { buildEnclosure } from './wall.js';
import { buildPagoda } from './pagoda.js';
import { buildCorridor, buildPaifang, buildMountainStair, buildCliffRail, buildPagodaCourt, buildBackGate, buildPond } from './structures.js';
import { buildIncenseBurner, buildFlagPole, buildStoneLantern, buildStele, buildAltarTable, buildCandleStand, buildHuabiao } from './details.js';
import { buildPine, buildBroad } from '../../world/trees.js';
import { heightAt, SITE } from '../../world/terrain.js';
import { addRoom } from '../../engine/globals.js';
import { loadBeast, BEAST_LIST } from '../../sculpt/beasts/load.js';

export const HALL_SPECS = {
  tianwang: { name: '天王殿', bays: 5, bayWidth: 4.8, depthBays: 3, bayDepth: 4.2, columnHeight: 5.2, platformHeight: 1.1, plaqueText: '天王殿', coupletText: ['大肚能容容天下难容之事', '开口便笑笑世间可笑之人'], backDoor: true, z: 42, rails: true },
  daxiong: { name: '大雄宝殿', bays: 7, bayWidth: 5.0, depthBays: 5, bayDepth: 4.1, columnHeight: 5.8, doubleEave: true, platformHeight: 2.3, rails: true, yuetai: { w: 23, d: 8 }, plaqueText: '大雄宝殿', coupletText: ['佛日增辉法轮常转', '风调雨顺国泰民安'], backDoor: true, doorBays: 5, openBays: 3, z: -15 },
  cangjing: { name: '藏经楼', bays: 5, bayWidth: 4.4, depthBays: 3, bayDepth: 3.8, columnHeight: 4.3, doubleEave: true, storeys: 2, platformHeight: 1.0, plaqueText: '藏经楼', coupletText: ['经藏三千世界', '慧灯万古常明'], tileColor: 'green', caihuaKind: 'xuanzi', openBays: 0, z: -51 },
  peidian: { bays: 3, bayWidth: 4.3, depthBays: 3, bayDepth: 2.9, columnHeight: 3.9, roofStyle: 'xieshan', platformHeight: 0.8, tileColor: 'grey', openBays: 0, beasts: 3 },
};
export const AXIS = { paifangZ: 84.5, gateZ: 72, towerZ: 57, towerX: 23, burnerZ: 20, enclosure: { width: 79, depth: 138, centerZ: 3 } };

export async function buildTemple({ progress = () => {} } = {}) {
  const ids = (BEAST_LIST || []).map((x) => (typeof x === 'string' ? x : x.id)); await Promise.all(ids.map(async (id) => { BEASTS[id] = await loadBeast(id); }));
  const tick = async (f, t) => { progress(f, t); await new Promise((r) => setTimeout(r)); };
  const group = new THREE.Group(); group.name = '寺院'; const halls = {}, lights = [], small = [], b = new PartBuilder(), enc = AXIS.enclosure;
  // ---------- 地面 ----------
  await tick(0.05, '铺石为径');
  const flat = (w, d, x, z, y, m) => { const q = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m)); q.castShadow = false; q.position.set(x, y, z); group.add(q); };
  flat(91, 158.6, 0, 8.2, 0, AM.paving()); const path = AM.path(); flat(6.4, 16, 0, 80, 0.02, path); flat(6.4, 17, 0, 59.5, 0.02, path); flat(6.4, 22, 0, 24, 0.02, path); flat(5, 14, 0, -35.5, 0.02, path); flat(5, 12, 0, -65, 0.02, path); flat(46, 3, 0, 57, 0.015, path); flat(46, 3.4, 0, 20, 0.015, path);
  buildMountainStair(b); buildCliffRail(b); buildPagodaCourt(b); buildBackGate(b, -66);
  buildPond(group, b, { x: 12.2, z: 62.6, w: 12, d: 6, seed: 1 }); buildPond(group, b, { x: -12.2, z: 62.6, w: 12, d: 6, seed: 2 });
  for (const s of [-1, 1]) { buildCorridor(b, { x: s * 35.6, z0: 46, z1: 30.5, side: s }); buildCorridor(b, { x: s * 35.6, z0: 9, z1: -58, side: s }); }
  b.build(group);
  // ---------- 围墙、牌坊、山门、钟鼓楼 ----------
  await tick(0.15, '起山门，立钟鼓');
  const wall = buildEnclosure({ width: enc.width, depth: enc.depth, height: 3.5, thickness: 0.8, gap: 23, backGap: 5.4 }); wall.position.z = enc.centerZ; group.add(wall);
  const pf = buildPaifang(); pf.position.z = AXIS.paifangZ; group.add(pf);
  const gate = buildGate({ plaqueText: '云顶禅寺', width: 20, height: 7.2, thickness: 3.4 }); gate.position.z = AXIS.gateZ; group.add(gate); halls.gate = { group: gate, userData: gate.userData, z: AXIS.gateZ }; addRoom({ min: [-10, 0.5, AXIS.gateZ - 1.7], max: [10, 6, AXIS.gateZ + 1.7], falloff: 3, open: 0.55, deep: 0.4, eave: 2, warm: 0 });
  for (const s of [-1, 1]) { const id = s < 0 ? 'lion_f' : 'lion_m', g = BEASTS[id]; for (const [z, k] of [[AXIS.gateZ + 5.4, 1.0], [34.0 + 0, 0]]) if (g && k) { const m = shadowed(new THREE.Mesh(g, AM.carved())); m.position.set(s * 6.4, 0, z); m.scale.setScalar(1.12); group.add(m); } }
  const bell = buildTower({ kind: 'bell' }); bell.position.set(AXIS.towerX, 0, AXIS.towerZ - 5); const drum = buildTower({ kind: 'drum' }); drum.position.set(-AXIS.towerX, 0, AXIS.towerZ - 5); group.add(bell, drum); halls.bellTower = { group: bell, userData: bell.userData, z: AXIS.towerZ - 5 }; halls.drumTower = { group: drum, userData: drum.userData, z: AXIS.towerZ - 5 };
  // ---------- 殿堂 ----------
  let pr = 0.25; for (const key of ['tianwang', 'daxiong', 'cangjing']) {
    await tick(pr, `营造${HALL_SPECS[key].name}`); pr += 0.15; const spec = HALL_SPECS[key], hall = buildHall(spec); hall.position.z = spec.z; group.add(hall); const u = hall.userData, I = u.interior; halls[key] = { group: hall, userData: u, z: spec.z };
    addRoom({ min: [I.xMin, u.floorY - 0.2, I.zMin + spec.z], max: [I.xMax, (key === 'daxiong' ? I.yMaxInner + 1.8 : I.yMax) + 0.1, I.zMax + spec.z], falloff: key === 'daxiong' ? 3.6 : 3.2, open: key === 'cangjing' ? 0.2 : 0.42, deep: 0.035, eave: u.over + 1.2, warm: key === 'daxiong' ? 1 : 0.85 });
  }
  await tick(0.7, '配殿与木塔');
  for (const [s, nm, cp] of [[1, '伽蓝殿', ['护法安僧', '山门永镇']], [-1, '祖师殿', ['一花五叶', '法脉千秋']]]) { const h = buildHall({ ...HALL_SPECS.peidian, name: nm, plaqueText: nm, coupletText: cp }); h.position.set(s * 28.4, 0, 20); h.rotation.y = -s * Math.PI / 2; group.add(h); halls[s > 0 ? 'qielan' : 'zushi'] = { group: h, userData: h.userData, z: 20 }; const w = h.userData.span; addRoom({ min: [s * 28.4 - w.d / 2, 0.6, 20 - w.w / 2], max: [s * 28.4 + w.d / 2, 5, 20 + w.w / 2], falloff: 2, open: 0.12, deep: 0.05, eave: 2.6, warm: 0.6 }); }
  const pg = buildPagoda(); pg.position.set(SITE.pagoda.x, SITE.pagoda.y, SITE.pagoda.z); group.add(pg); halls.pagoda = { group: pg, userData: pg.userData, z: SITE.pagoda.z };
  // ---------- 院内陈设 ----------
  await tick(0.85, '植松种杏');
  const burner = buildIncenseBurner({ scale: 1.25 }); burner.position.set(0, 0, AXIS.burnerZ); group.add(burner);
  for (const s of [-1, 1]) {
    const fp = buildFlagPole({ height: 15.5 }); fp.position.set(s * 14.6, 0, 14.2); small.push(fp); for (const z of [30.5, 25.5, 14.6]) { const l = buildStoneLantern(); l.position.set(s * 4.9, 0, z); small.push(l); } for (const z of [54.5, 50.6]) { const l = buildStoneLantern(); l.position.set(s * 4.9, 0, z + 0.2); small.push(l); } for (const z of [-31.5, -38.5]) { const l = buildStoneLantern(); l.position.set(s * 4.0, 0, z); small.push(l); } for (const z of [90, 100, 110, 120, 130]) { const l = buildStoneLantern(); l.position.set(s * 4.9, SITE.stair.y1 * (z - 88) / 88 - 0.35, z); small.push(l); } for (const a of [0.35, 1.0]) { const l = buildStoneLantern(); l.position.set(s * Math.sin(a) * 20.5, SITE.pagoda.y, SITE.pagoda.z + Math.cos(a) * 20.5); small.push(l); }
    const hb = buildHuabiao(-s); hb.position.set(s * 12.4, 0, 81); group.add(hb);
    const st = buildStele(); st.position.set(s * 11.6, 0, 27.6); small.push(st);
  }
  const bed = (x, z, r = 1.7) => { const q = new THREE.Group(), p = new PartBuilder(); p.add(rectProfile([[0, 0], [0, 0.42], [0.05, 0.46], [0.34, 0.46], [0.34, 0.3]], r * 2, r * 2, { top: false }), AM.stone(), mat4(0, 0, 0)); p.add(box(r * 2 - 0.6, 0.02, r * 2 - 0.6), AM.earth(), mat4(0, 0.32, 0)); p.build(q); q.position.set(x, 0, z); small.push(q); };
  const plant = (t, x, z, y = 0, s = 1) => { t.position.set(x, y, z); t.scale.setScalar(s); group.add(t); }; let k = 1;
  for (const [x, z, h, l] of [[17.8, 30.4, 8.2, 2.2], [-17.8, 30.4, 8.8, -2.4], [20.5, 10, 9.5, 2.9], [-20.5, 9, 9, -2.9], [31, 63, 8.5, 0.6], [-31.5, 63, 9, -0.8], [21, -36, 10, 2.4], [-21, -36, 9.4, -2.4]]) { bed(x, z); plant(buildPine(k++, { h, lean: l }), x, z, 0.3); }
  for (const [x, z, h, kd] of [[23.5, -9, 15.5, 'ginkgo'], [-23.5, -9, 16.5, 'ginkgo'], [27.5, 41.5, 11.5, 'maple'], [-27.5, 41.5, 12, 'ginkgo'], [14, -60, 11, 'maple'], [-15, -60.5, 12, 'ginkgo'], [-18, -101, 11, 'maple'], [18.5, -100, 12, 'ginkgo']]) { const y = z < -80 ? SITE.pagoda.y : 0; if (!y) bed(x, z, 2); plant(buildBroad(k++, { h, kind: kd }), x, z, y + (y ? 0 : 0.3)); }
  // 崖边迎客松
  for (const [x, z, h, l] of [[42.6, 79, 10, 1.4], [-42.8, 78, 11.5, -1.5], [13.5, 92, 8.5, 1.3], [-13.6, 97, 9.5, -1.4], [42.8, 22, 9, 1.6], [-42.8, 14, 10, -1.6], [42.6, -30, 10, 1.7], [-42.5, -44, 9, -1.7], [22, -121, 9, 2.0], [-22.5, -118, 10, -2.0]]) plant(buildPine(k++, { h, lean: l, spread: 1.25 }), x, z, (Math.abs(x) < 15 || z < -80 ? heightAt(x, z) : 0) - 0.15);
  // 殿内供桌（造像由 furnish.js 安放）
  for (const key of ['tianwang', 'daxiong']) { const u = halls[key].userData, w = key === 'daxiong' ? 6 : 3.4, a = buildAltarTable({ width: w, depth: 1.15 }), z = halls[key].z + u.innerRows.back + (key === 'daxiong' ? 7.4 : 5.0); a.position.set(0, u.floorY, z); small.push(a); for (const s of [-1, 1]) { const c = buildCandleStand({ height: 1.35 }); c.position.set(s * (w / 2 + 0.7), u.floorY, z + 0.4); small.push(c); } halls[key].altar = { z, top: u.floorY + 0.95, width: w }; }
  await tick(0.95, '合龙'); const mg = mergeGroups(small, '小品'); group.add(mg);
  // 夜间户外灯火（第 5 项为 1：只在入夜后点亮）
  for (const s of [-1, 1]) { for (const z of [30.5, 14.6, 52, -35]) lights.push([s * 4.9, 2.6, z, 10, 1]); lights.push([s * 6, 4.6, -1.5, 16, 1], [s * 5, 4.2, 51.2, 14, 1], [s * 1.6, 4.4, 86.5, 12, 1], [s * 4.9, SITE.stair.y1 * 12 / 88 + 2.3, 100, 10, 1], [s * 4.9, SITE.stair.y1 * 32 / 88 + 2.3, 120, 10, 1], [s * 12, SITE.pagoda.y + 3, SITE.pagoda.z + 14, 22, 1], [s * 31.5, 2.8, 0, 9, 1], [s * 31.5, 2.8, -28, 9, 1]); }
  return { group, halls, lights };
}
