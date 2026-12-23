// 垂兽：带双角、火焰鬣的龙首，鳞颈坐于兽座。高≈1，朝 +z
import { Carve, V, mirror, sstep } from './kit.js';
import { dragonHead, tuft } from './dragon.js';

export default function () {
  const S = new Carve();
  S.group(dragonHead({ open: 0.72, horns: 'antler', maneLen: 0.44, maneSpread: 0.7, whisker: 0, beard: 0.8 }), { pos: [0, 0.335, -0.12], scale: 0.56, rot: [-0.04, 0, 0] });
  // 颈：前腹甲后披鳞
  S.tube([[0, 0.56, -0.08], [0, 0.42, -0.13], [0, 0.26, -0.08], [0, 0.1, 0.02], [0, 0.0, 0.05]], { w: [[0, 0.12], [0.5, 0.15], [1, 0.2]], h: [[0, 0.12], [0.5, 0.16], [1, 0.21]], up: [0, 0, -1], k: 0.02, n: 24, scales: { n: 16, amp: 0.1 }, belly: { amp: 0.12, k: 3.2, width: 0.85 } });
  // 胸前两绺火焰、肩卷
  mirror((s) => {
    S.curl([s * 0.17, 0.17, 0.08], [s * 0.9, 0.2, 0.35], 0.085, { turns: 2, hand: s, k: 0.012, dome: 0.5 });
    [[0.9, 0.2], [0.45, 0.24], [0.02, 0.24], [-0.4, 0.2]].forEach(([a, l], i) => tuft(S, [s * 0.15, 0.17 + Math.sin(a) * 0.05, 0.05 - Math.cos(a) * 0.05], [s * 0.15, Math.sin(a), -Math.cos(a)], [s, 0.15, 0.1], l, 0.05, { k0: s * (i < 2 ? -2 : 2), k1: s * (i < 2 ? 16 : -16), h: 0.026 }));
  });
  // 兽座：覆瓦形座 + 起线
  S.box([0, 0.03, -0.02], [0.215, 0.045, 0.33], { round: 0.02, k: 0.01 });
  S.box([0, 0.085, -0.02], [0.19, 0.02, 0.3], { round: 0.018, k: 0.008 });
  S.box([0, -0.5, 0], [2, 0.5, 2], { op: 'sub' });
  return { S, bmin: [-0.5, -0.03, -0.75], bmax: [0.5, 1.15, 0.7], fit: 1, ao: { ground: 0 } };
}
