// 衣袍构件：空心垂袖、裁口外壳、手臂求解
import { V } from '../anatomy.js';
import { ss, smin, smax, capsule } from './math.js';
export function elbowIK(sh, wr, Lu, Lf, pole) {
  let d = V.sub(wr, sh), L = V.len(d); if (L > (Lu + Lf) * 0.998) { const k = L / ((Lu + Lf) * 0.998); Lu *= k; Lf *= k; }
  const a = (Lu * Lu - Lf * Lf + L * L) / (2 * L), h = Math.sqrt(Math.max(Lu * Lu - a * a, 0)), dn = V.norm(d); let p = V.norm(pole); p = V.norm(V.sub(p, V.mul(dn, V.dot(p, dn))));
  return V.add(V.add(sh, V.mul(dn, a)), V.mul(p, h));
}
/**
 * 垂袖：沿前臂 a→b 的筒，截面向重力方向拖出 drop(t)；袖口处中空、有厚度。
 * r0/r1 肘端/口端半径；drop 口端下垂；back 垂片向肘侧回收
 */
export function sleeve(a, b, { r0 = 0.07, r1 = 0.075, drop = 0.1, th = 0.009, g = [0, -1, 0], hollow = 0.62, flare = 0.0, tail = 0.35, end = 1 } = {}) {
  const u = V.sub(b, a), l2 = V.dot(u, u), L = Math.sqrt(l2), n = V.mul(u, 1 / L); let G = V.sub(g, V.mul(n, V.dot(g, n))); G = V.norm(V.len(G) > 0.05 ? G : [0, 0, 1]);
  const core = (x, y, z, ins) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2]; let t = (px * u[0] + py * u[1] + pz * u[2]) / l2; const tc = t < 0 ? 0 : t > 1.15 ? 1.15 : t;
    const qx = px - u[0] * tc, qy = py - u[1] * tc, qz = pz - u[2] * tc, D = drop * ss(-0.1, 1, tc) * (1 - tail * ss(0.6, 0, tc)), v = qx * G[0] + qy * G[1] + qz * G[2], h = v < 0 ? 0 : v > D ? D : v;
    const r = r0 + (r1 - r0) * tc + flare * tc * tc - Math.min(h * 0.12, r1 * 0.38) - ins, ex = qx - G[0] * h, ey = qy - G[1] * h, ez = qz - G[2] * h; return [Math.sqrt(ex * ex + ey * ey + ez * ez) - r, t];
  };
  const cut = (x, y, z) => { const px = x - b[0], py = y - b[1], pz = z - b[2]; return px * n[0] + py * n[1] + pz * n[2]; };
  return {
    solid: (x, y, z) => core(x, y, z, 0)[0], n, G,
    cutPlane: (x, y, z) => { const v = (x - b[0]) * G[0] + (y - b[1]) * G[1] + (z - b[2]) * G[2]; return cut(x, y, z) + 0.25 * Math.max(v, 0) * 0; },
    inner: (x, y, z) => { const [d, t] = core(x, y, z, th); return Math.max(d, (hollow - t) * L); },
  };
}
export { ss, smin, smax, capsule };

/** 环绕肢体的衣纹控制点：a→b 为肢体轴，out 为外侧方向；θ 0=外侧、90=前；t 沿轴 */
export function wrap(a, b, r, out, front, seq) {
  const u = V.norm(V.sub(b, a)); let o = V.norm(V.sub(out, V.mul(u, V.dot(out, u)))), f = V.norm(V.sub(V.sub(front, V.mul(u, V.dot(front, u))), V.mul(o, V.dot(front, o))));
  return seq.map(([t, deg]) => { const q = deg * Math.PI / 180; return V.add(V.lerp(a, b, t), V.add(V.mul(o, Math.cos(q) * r), V.mul(f, Math.sin(q) * r))); });
}
