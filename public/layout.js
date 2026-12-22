
export const floorWidth = 37.4;
export const floorLength = 32.8;
export const trackScale = .64;
export const centerAisle = 4.65;
export const cargoOffset = 1.34;
export const dockProgress = 4.48;
export const padSize = 6.1;
export const padTop = .28;
export const auxiliaryCells = [{x:-14.7,z:-13.45},{x:14.7,z:-13.45}];
export const laneSpecs = [
  { x: -6.12, z: -9.55, yaw: Math.PI / 2, turn: -1, role: 'ABASTECIMENTO' },
  { x: 6.12, z: -9.55, yaw: -Math.PI / 2, turn: 1, role: 'EMPACOTAMENTO' },
  { x: -6.12, z: 9.55, yaw: Math.PI / 2, turn: 1, role: 'INSPEÇÃO' },
  { x: 6.12, z: 9.55, yaw: -Math.PI / 2, turn: -1, role: 'EXPEDIÇÃO' }
];

export const storage = [{ x: 0, z: 0 }, { x: -7.12, z: 0 }, { x: 7.12, z: 0 }];
export const trackZ = progress => progress * trackScale;

export function worldPoint(spec, x, y, z) {
  const cos = Math.cos(spec.yaw), sin = Math.sin(spec.yaw);
  return { x: spec.x + x * cos + z * sin, y, z: spec.z + z * cos - x * sin };
}

export function dockPoint(spec, slot) {
  const { x, z } = dockTrack(spec, 1, slot);
  return worldPoint(spec, x, .8, z);
}

export function dockTrack(spec, p, slot = 0) {
  const q = 1 - p;
  const end = dockProgress + slot * .63;
  return {
    x: spec.turn * (3 * q * p * p * .93 + p * p * p * 2.3),
    z: q * q * q * trackZ(6) + 3 * q * q * p * 4.75 + (3 * q * p * p + p * p * p) * end
  };
}

// The bypass is only needed when the robot changes halves. It goes around
// both reserve platforms and stays inside the shipping sector.
export function aisleRoute(from, pickup, side, platformXs) {
  const z = side * centerAisle;
  if (Math.sign(from.z) === side) return [{ x: pickup.x, z }];
  const edge = pickup.x < 0 ? -1 : 1;
  const bypassX = edge * (Math.max(...platformXs.map(x => x * edge)) + padSize / 2 + 1.08);
  return [{ x: bypassX, z: from.z }, { x: bypassX, z }, { x: pickup.x, z }];
}

export const blastBounds = {
  x: Math.min(floorWidth / 2 - .7, Math.max(...storage.map(pad => Math.abs(pad.x))) + padSize / 2 + 2.8),
  z: Math.min(...laneSpecs.map(spec => Math.abs(dockPoint(spec, 0).z))) - 1
};
