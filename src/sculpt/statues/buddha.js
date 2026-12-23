// 三世佛：结跏趺坐，通身贴金，石青螺发，双领下垂式袈裟。局部单位：座面 y=0，肉髻顶约 y=1.17，面朝 +z。
import { Sculpt } from '../sdf.js';
import { Frame } from '../anatomy.js';
import { buddhaHead } from '../buddhaHead.js';
import { buddhaBody } from '../buddhaBody.js';
import { tones } from './palette.js';
import { V } from '../anatomy.js';
import { grid, lathe, sphere } from '../core/kit.js';
import { attr } from '../core/attributes.js';

const NAMES = { earth: '释迦牟尼佛', bowl: '药师琉璃光佛', lotus: '阿弥陀佛' };
// 手中莲台：三重仰莲 + 莲蓬
function lotus(c, k = 1) {
  const out = [lathe('buddhaGold', [[0, 0.0], [0.03, 0.002], [0.036, 0.012], [0.026, 0.02], [0.034, 0.034], [0, 0.036]].map((p) => p.map((v) => v * k)), { at: c, seg: 28, tint: 0.6 }), lathe('oldGold', [[0.02, 0.04], [0.036, 0.07], [0.036, 0.078], [0, 0.08]].map((p) => p.map((v) => v * k)), { at: c, seg: 28, tint: 0.7 })];
  for (const [n, r, h, off, t] of [[10, 0.074, 0.05, 0, 1], [10, 0.064, 0.072, 0.5, 0.95], [9, 0.05, 0.088, 0.2, 1]]) for (let i = 0; i < n; i++) { const a = (i + off) / n * Math.PI * 2; for (const fl of [0, 1]) out.push(grid('buddhaGold', 8, 10, (q, v) => { const u = q * 2 - 1, R = k * (0.018 + r * Math.sin(v * 1.5) ** 0.75 - 0.01 * (1 - u * u) * Math.sin(v * 3) + 0.006 * v ** 4 + (fl ? -0.0022 : 0)), w = 0.42 * Math.sin(Math.PI * Math.min(1, 0.14 + v * 0.86)) ** 0.65; return [c[0] + Math.sin(a + u * w) * R, c[1] + k * (0.026 + h * v ** 1.7), c[2] + Math.cos(a + u * w) * R, 0.5 + 0.22 * Math.abs(u) ** 6]; }, { tint: t, flip: !!fl })); }
  return out;
}
export function seatedBuddha(p = {}) {
  const mudra = p.mudra || 'earth', S = new Sculpt(tones()), F = new Frame(S);
  const body = buddhaBody(F, mudra), HF = F.child([0, 0.905, 0.035], 0.33, [0.09, 0, 0]), head = buddhaHead(HF, { face: p.face });
  const faceBox = [[-0.17, 0.692, -0.03], [0.17, 1.0, 0.22]], headBox = [[-0.2, 0.68, -0.22], [0.2, 1.2, 0.23]], chest = [[-0.17, 0.3, 0.03], [0.17, 0.692, 0.22]], g = 'buddhaGold';
  const hold = [], [hl, hr] = body.hands;
  if (mudra === 'bowl') { const c = V.add(hl.at([0.01, -0.09, 0.42]), [0, 0.052, 0]); hold.push(...attr.bowl(c, 0.075, [0, 1, 0])); for (let i = 0; i < 19; i++) { const r = i ? (i < 7 ? 0.026 : 0.05) : 0, a = i < 7 ? i / 6 * 6.283 : (i - 7) / 12 * 6.283; hold.push(sphere('jewel', [c[0] + Math.cos(a) * r, c[1] + 0.03 - r * r * 4, c[2] + Math.sin(a) * r], 0.0135, { seg: 12, tint: 0 })); } const t = V.lerp(hr.tips[0], hr.tips[4], 0.5); hold.push(sphere('jewel', t, 0.0105, { seg: 16, tint: 0 })); }
  if (mudra === 'lotus') hold.push(...lotus([0, 0.318, 0.29], 1.15));
  const parts = [
    { bmin: [-0.6, -0.004, -0.36], bmax: [0.6, 0.72, 0.56], h: 0.0029, cls: g, exclude: [headBox, chest, ...body.boxes] },
    { bmin: chest[0], bmax: chest[1], h: 0.0016, cls: g, exclude: [headBox, ...body.boxes] },
    { bmin: faceBox[0], bmax: faceBox[1], h: 0.0008, cls: g, eps: 0.0006, tol: 0.05 },
    { bmin: headBox[0], bmax: headBox[1], h: 0.0028, cls: g, exclude: [faceBox] },
    { S: head.hairS, bmin: headBox[0], bmax: headBox[1], h: 0.003, cls: 'hair' },
    ...body.boxes.map((b) => ({ bmin: b[0], bmax: b[1], h: 0.0014, cls: g })),
  ];
  if (p.part === 'head') parts.splice(0, 2), parts.length = 3;
  return { S, parts, meshes: [...head.meshes, ...hold], props: [head.curls], height: 1.17, budget: 9e5, name: NAMES[mudra] };
}
