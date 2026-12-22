import { settings, celebrationTimeline } from './settings.js';

export const stageZ = [-15, -12, -9, -6, -3, 0, 3, 6];
export const entryZ = -17.1;
export const separation = 1.65;

export function leastLoaded(lanes, nextIndex) {
  let selected;
  for (let i = 0; i < lanes.length; i++) {
    const lane = lanes[(nextIndex + i) % lanes.length];
    if (lane.input.length >= settings.factory.inputCapacity) continue;
    if (!selected || workload(lane) < workload(selected)) selected = lane;
  }
  return selected;
}

function workload(lane) {
  return lane.input.length + lane.belt.length + lane.output.length * 1.5;
}

export function rushRate(lane, config=settings.factory) {
  const occupancy=lane.belt.length/config.beltCapacity;
  const pressure=Math.min(1,Math.max(0,(occupancy-.45)/.45,lane.input.length/Math.max(2,config.inputCapacity)));
  return 1+pressure*(config.rushMultiplier-1);
}

export function advanceLane(lane, dt, process, release, onMove = null) {
  let limit = Infinity;
  let movement = 0;
  for (const job of lane.belt) {
    const target = stageZ[job.stage];
    const before = job.z;
    job.z = Math.max(before, Math.min(target, limit, before + dt * lane.speed));
    movement += job.z - before;
    if (job.z > before) onMove?.(before, job.z);
    limit = job.z - separation;
    if (job.z !== target) continue;
    if (job.stage === stageZ.length - 1 && (lane.output.length >= settings.factory.outputCapacity || lane.exitBusy)) continue;
    if (job.duration === undefined) {
      job.workSeconds = settings.factory.stageSeconds[job.stage] + settings.factory.stageDelaySeconds;
      job.duration = job.workSeconds + (job.stage === 3 ? job.fill?.seconds || 0 : 0);
    }
    const duration = job.duration;
    job.elapsed = Math.min(duration, job.elapsed + dt*(lane.workRate ?? 1));
    process(job, job.elapsed / duration);
    if (job.elapsed < duration) continue;
    job.elapsed = 0;
    job.duration = undefined;
    if (++job.stage === stageZ.length) {
      release(job);
      break; // The leading item moved to the output buffer. Resume the belt on the next step.
    }
  }
  return movement;
}

export const boxStep = 1.03;
export const layerHeight = .75;

export function pyramidSlots(base, centerX, centerZ, floorY) {
  const slots = [];
  for (let side = base; side >= 1; side--) {
    for (let row = 0; row < side; row++) {
      for (let column = 0; column < side; column++) {
        slots.push({
          x: centerX + (column - (side - 1) / 2) * boxStep,
          y: floorY + (base - side) * layerHeight,
          z: centerZ + (row - (side - 1) / 2) * boxStep
        });
      }
    }
  }
  return slots;
}

export function isEpicGift(gift, configuredId = '') {
  return (configuredId && String(gift.giftId) === configuredId) ||
    String(gift.name).trim().toLowerCase().replace(/\s+/g, ' ') === 'epic pianist';
}

const routines = [
  ['nod','salute','npc','wifi','printer'],
  ['shuffle','robot','twist','chicken','shame','treadmill','tax','pigeon'],
  ['floss','gangnam','macarena','romance','screw','boss','late','microwave','banana'],
  ['breakdance','victory','drama','error404']
];

export function selectDance({ giftId, points }) {
  const [medium, high, extreme] = settings.gifts.tiers;
  const tier = points >= extreme ? 3 : points >= high ? 2 : points >= medium ? 1 : 0;
  const id = [...String(giftId)].reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0, 0);
  const chosen = Object.hasOwn(settings.gifts.choreography, giftId) ? settings.gifts.choreography[giftId] : null;
  return { tier, name: chosen || routines[tier][id % routines[tier].length], duration: celebrationTimeline().duration };
}

export function nextShow(special, gifts) {
  if (special.length) return { gift: special.shift(), epic: true };
  let index = -1;
  let tier = -1;
  for (let i = 0; i < gifts.length; i++) {
    const candidate = selectDance(gifts[i]).tier;
    if (candidate > tier) { tier = candidate; index = i; }
  }
  if (index >= 0) return { gift: gifts.splice(index, 1)[0], epic: false };
  return null;
}

