import * as THREE from '/vendor/three.module.js';
import { settings } from './settings.js';
import { fillHeight } from './packing-plan.js';
export { planPacking } from './packing-plan.js';

export function createPackingFX(scene) {
  const limit = settings.packing.maxParticles;
  const material = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const ball = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), material, limit);
  const foam = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), material, limit);
  for (const mesh of [ball, foam]) {
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
  }
  const helper = new THREE.Object3D();
  const world = new THREE.Matrix4();
  const color = new THREE.Color();

  return lanes => {
    let ballCount = 0, foamCount = 0;
    for (const lane of lanes) for (const job of lane.belt) {
      const fill = job.fill;
      if (!fill?.pieces || fill.progress <= 0) continue;
      job.crate.group.updateWorldMatrix(true, false);
      for (const piece of fill.pieces) {
        if (ballCount + foamCount >= limit || fill.progress < piece.release) continue;
        const mesh = piece.foam ? foam : ball;
        const index = piece.foam ? foamCount++ : ballCount++;
        helper.position.set(piece.x, fillHeight(piece, fill.progress), piece.z);
        helper.rotation.set(piece.angle, fill.progress * .7, piece.angle * .7);
        helper.scale.set(piece.size * (piece.foam ? .84 : 1), piece.size, piece.size);
        helper.updateMatrix();
        mesh.setMatrixAt(index, world.multiplyMatrices(job.crate.group.matrixWorld, helper.matrix));
        mesh.setColorAt(index, color.set(piece.foam ? '#f5f3e9' : piece.color));
      }
    }
    if (!ballCount && !foamCount && !ball.count && !foam.count) return;
    ball.count = ballCount;
    foam.count = foamCount;
    for (const mesh of [ball, foam]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
}

