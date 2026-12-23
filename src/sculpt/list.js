// 寺院中所有造像的清单：id → 生成器与参数（烘焙与运行时共用）
export const STATUE_LIST = [
  { id: 'maitreya', name: '弥勒佛', type: 'maitreya', params: {} },
  { id: 'weituo', name: '韦驮菩萨', type: 'heavenlyKing', params: { which: 'weituo' } },
  { id: 'king_east', name: '东方持国天王', type: 'heavenlyKing', params: { which: 'east' } },
  { id: 'king_south', name: '南方增长天王', type: 'heavenlyKing', params: { which: 'south' } },
  { id: 'king_west', name: '西方广目天王', type: 'heavenlyKing', params: { which: 'west' } },
  { id: 'king_north', name: '北方多闻天王', type: 'heavenlyKing', params: { which: 'north' } },
  { id: 'buddha_sakyamuni', name: '释迦牟尼佛', type: 'seatedBuddha', params: { mudra: 'earth' } },
  { id: 'buddha_bhaisajya', name: '药师琉璃光佛', type: 'seatedBuddha', params: { mudra: 'bowl' } },
  { id: 'buddha_amitabha', name: '阿弥陀佛', type: 'seatedBuddha', params: { mudra: 'lotus' } },
  { id: 'kasyapa', name: '迦叶尊者', type: 'monk', params: { which: 'kasyapa' } },
  { id: 'ananda', name: '阿难尊者', type: 'monk', params: { which: 'ananda' } },
  { id: 'guanyin', name: '观世音菩萨', type: 'guanyin', params: {} },
  ...Array.from({ length: 18 }, (_, i) => ({ id: 'arhat_' + (i + 1), type: 'arhat', params: { index: i } })),
];
