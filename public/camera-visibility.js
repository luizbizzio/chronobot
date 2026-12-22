import * as THREE from '/vendor/three.module.js';

export function sceneBounds(scene) {
  const staticBoxes = [];
  const bounds = new THREE.Box3();
  const matrix = new THREE.Matrix4(), instance = new THREE.Matrix4();
  scene.updateMatrixWorld(true);
  scene.traverseVisible(object => {
    if (!object.isMesh || object.material.transparent) return;
    for (let parent=object;parent;parent=parent.parent) if (parent.userData.cameraActor) return;
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    const geometry = object.geometry.boundingBox;
    const add = transform => {
      bounds.copy(geometry).applyMatrix4(transform);
      if (bounds.max.y>.28 && bounds.max.y-bounds.min.y>.12) staticBoxes.push(bounds.clone());
    };
    if (!object.isInstancedMesh) add(object.matrixWorld);
    else if (object.instanceMatrix.usage !== THREE.DynamicDrawUsage) {
      for (let i=0;i<object.count;i++) {
        object.getMatrixAt(i,instance);
        add(matrix.multiplyMatrices(object.matrixWorld,instance));
      }
    }
  });
  return staticBoxes;
}

export function createVisibility(scene) {
  const staticBoxes = sceneBounds(scene);
  const bounds = new THREE.Box3();
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), delta = new THREE.Vector3();
  const movingBoxes = [];
  function update(objects, excluded, performers) {
    movingBoxes.length=0;
    for (const object of objects) {
      if (!object.visible || object===excluded || performers.includes(object)) continue;
      bounds.setFromObject(object);
      if (!bounds.isEmpty()) movingBoxes.push(bounds.clone());
    }
  }
  function blocked(from,to) {
    delta.subVectors(to,from);
    const distance=delta.length();
    const limit=Math.max(0,distance-.26)**2;
    ray.set(from,delta.divideScalar(distance || 1));
    for (const group of [staticBoxes,movingBoxes]) for (const box of group) {
      if (ray.intersectBox(box,hit) && from.distanceToSquared(hit)<limit) return true;
    }
    return false;
  }
  const pathPoint=new THREE.Vector3();
  function travelBlocked(from,to,rise) {
    for (const t of [.12,.25,.4,.55,.7,.85,.94]) {
      pathPoint.lerpVectors(from,to,t);
      pathPoint.y+=rise*Math.sin(t*Math.PI)**2;
      for (const boxes of [staticBoxes,movingBoxes]) for (const box of boxes) {
        if (box.distanceToPoint(pathPoint)<.48) return true;
      }
    }
    return false;
  }
  return { update, blocked, travelBlocked };
}
