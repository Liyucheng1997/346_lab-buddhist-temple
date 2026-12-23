// 造像色调：材质由部件的 cls 决定（见 core/materials.js），这里只给出各部位的 tint（0 暗哑 … 1 光润）
export const tones = (over = {}) => Object.entries({ skin: 0.86, robe: 0.58, robeIn: 0.64, robeEdge: 0.7, armor: 0.4, leather: 0.2, trim: 0.85, hair: 0.15, rock: 0.05, ...over }).map(([name, tint]) => ({ name, tint }));
