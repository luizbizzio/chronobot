import { scenes, specialScenes } from './chaos-catalog.js';

export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let n = Math.imul(state ^ state >>> 15, 1 | state);
    n ^= n + Math.imul(n ^ n >>> 7, 61 | n);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}

export function chooseScene({ config, now, history, played, activity, recentFollow, available, random }) {
  const candidates = [];
  let total = 0;
  for (const [id, scene] of Object.entries(scenes)) {
    if (scene.weight<=0) continue;
    const special = specialScenes.includes(id);
    if (history.slice(-config.history).includes(id) || id === 'follow' && !recentFollow) continue;
    const last = played.get(id) ?? 0;
    const cooldown = special ? config[id].cooldown : config.cooldown;
    if (now - last < cooldown && (special || played.has(id))) continue;
    const rarity = special ? config[id].weight : 1;
    const activityWeight = special ? (activity > 3 ? .2 : 1) : 1 + Math.min(activity, 10) * .025;
    const weight = scene.weight * rarity * activityWeight * (config.weights[id] ?? 1);
    if (weight <= 0 || !available(id)) continue;
    total += weight;
    candidates.push([id, total]);
  }
  const draw = random() * total;
  return candidates.find(([, edge]) => draw < edge)?.[0];
}
