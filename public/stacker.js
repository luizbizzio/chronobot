import { InstancedMesh, Matrix4, MathUtils } from '/vendor/three.module.js';
import { vec, cube, buildRobot, releaseVisual } from './factory.js';
import { buildPlatform, steel } from './workshop.js';
import { boxStep, pyramidSlots, rushRate } from './production.js';
import { dockTime } from './industrial.js';
import { aisleRoute, cargoOffset, centerAisle, padSize, padTop, storage } from './layout.js';
import { settings } from './settings.js';
import { createNavigation } from './navigation.js';
import { walkCycle } from './robot-motion.js';
import { springRelease } from './animation-curves.js';

const easing = p => p * p * (3 - 2 * p);
const liftingPhases = new Set(['grab','turn-load','raise','extend','lower','release','retract']);
const walkingPhases = new Set(['walk', 'approach', 'retreat', 'carry','extend']);

export function createStacker(scene) {
  const base = settings.factory.pyramidBase;
  const reachY = Math.max(3.6, padTop + base * .75 + .35);
  const robot = buildRobot(scene);
  robot.group.position.set(0, 0, centerAisle);
  robot.group.scale.setScalar(1.13 * robot.profile.size);
  const extensions=robot.limbs.map(({arm})=>cube(arm,steel,0,-.51,0,.115,1,.13));
  const pads = [];
  let padIndex = 0;
  let turn = 0;
  let move = null;
  let job = null;
  let placed=null;
  let phase = 'idle';
  let side = 1;
  let total = 0;
  let escaped = 0;
  let lastStored = null;
  let archiveCount = 0;
  let archiveTime = 0;
  const origin = vec();
  const destination = vec();
  const unloadedGrip = vec();
  const position = robot.group.position;
  const route = [];
  const inverse = new Matrix4();
  const transform = new Matrix4();
  const hand=vec(), down=vec(0,-1,0);
  let pace=1;

  function addPad(index) {
    const { x, z } = storage[index];
    const group = buildPlatform(scene, x, z, index);
    const pad = { group, slots: pyramidSlots(base, x, z, padTop + .011), boxes: [], batches: [] };
    pads.push(pad);
    return pad;
  }
  addPad(0);
  const navigation = createNavigation(scene);

  function setFrontVisibility(load, visible) {
    load.frontHidden = !visible;
    load.crate.identity.visible = visible;
    if (load.valuePlate) load.valuePlate.visible = visible;
  }

  function writeInstances(pad, parts, index) {
    for (const [i, part] of parts.entries()) {
      part.updateWorldMatrix(true, false);
      const batch = pad.batches[i];
      batch.setMatrixAt(index, transform.multiplyMatrices(inverse, part.matrixWorld));
      if (i === 0) {
        batch.setColorAt(index, part.material.color);
        batch.instanceColor.needsUpdate = true;
      }
      batch.instanceMatrix.needsUpdate = true;
    }
  }

  function storeBox(pad, slot, load) {
    const parts = load.crate.storedParts;
    if (!pad.batches.length) {
      pad.batches = parts.map((part,index) => {
        const mat = index === 0 ? part.material.clone() : part.material;
        if (index === 0) mat.color.set('#ffffff');
        const batch = new InstancedMesh(part.geometry, mat, pad.slots.length);
        batch.count = 0;
        batch.frustumCulled = false;
        pad.group.add(batch);
        return batch;
      });
    }
    pad.group.updateWorldMatrix(true, false);
    inverse.copy(pad.group.matrixWorld).invert();
    const index = pad.boxes.length;
    writeInstances(pad, parts, index);
    for (const batch of pad.batches) batch.count = index + 1;
    for (const part of parts) part.visible = false;
    const behind = pad.slots.findIndex((candidate, i) => i < index && candidate.x === slot.x &&
      candidate.y === slot.y && Math.abs(slot.z - candidate.z - boxStep) < .001);
    if (behind >= 0) setFrontVisibility(pad.boxes[behind], false);
    pad.boxes.push(load);
  }

  function clearBatches(pad) {
    for (const batch of pad.batches) batch.count = 0;
  }

  function segment(name, object, target, duration, complete) {
    route.push({ name, object, target, duration, complete });
  }

  function reserve() {
    let pad = pads[padIndex];
    if (pad.boxes.length < pad.slots.length) return pad;
    padIndex = (padIndex + 1) % storage.length;
    pad = pads[padIndex] || addPad(padIndex);
    if (pad.boxes.length) {
      phase = 'archive';
      archiveTime = 0;
      return null;
    }
    return pad;
  }

  let desiredYaw = robot.group.rotation.y, gait = 0, stridePhase = 0;
  function face(dx, dz) {
    if (Math.hypot(dx, dz) > .01) desiredYaw = Math.atan2(dx, dz);
  }

  function prepareTrip(lane, dock, pad) {
    const pickup = lane.pickup(dock.slot);
    side = Math.sign(pickup.z);
    const crossZ = side * centerAisle;
    const slot = pad.slots[pad.boxes.length];
    const load = dock.job;
    const box = load.root.position;
    const walk = aisleRoute(position,pickup,side,storage.map(item=>item.x));
    const grabPosition = {x:pickup.x,z:pickup.z-side*cargoOffset};
    const placeZ=side*(padSize/2+.72);
    const walkingPoints = [...walk,grabPosition,{x:pickup.x,z:crossZ},{x:slot.x,z:crossZ},{x:slot.x,z:placeZ}];
    if (!walkingPoints.every((point,i)=>navigation.clear(i ? walkingPoints[i-1] : position,point,.59))) return false;
    for (const point of walk) {
      segment('walk', position, point, null);
    }
    segment('approach', position, grabPosition, null, () => {
      dock.reserved = true;
      job = load;
      scene.attach(load.root);
    });
    segment('grab', box, { x: pickup.x, y: 1.15, z: pickup.z }, .39);
    segment('retreat', position, { x: pickup.x, z: crossZ }, null, () => { lane.output.shift(); });
    segment('carry', position, { x: slot.x, z: crossZ }, null);
    segment('turn-load',box,{x:slot.x,y:1.15,z:crossZ-side*cargoOffset},.59);
    segment('raise', box, { x: slot.x, y: reachY, z: crossZ - side * cargoOffset }, .58);
    segment('extend', box, { x: slot.x, y: reachY, z: slot.z }, .52 + Math.abs(slot.z - placeZ) / 8);
    segment('lower', box, slot, .54, () => {
      storeBox(pad, slot, job);
      lastStored = job;
      placed=job;
      unloadedGrip.copy(box);
      job = null;
      total++;
    });
    segment('release', unloadedGrip, { ...slot, y: Math.max(slot.y+.32,reachY-.45) }, .29);
    segment('retract', unloadedGrip, { x: slot.x, y: reachY-.36, z: placeZ-side*.78 }, .62,()=>{placed=null;});
    segment('walk',position,{x:slot.x,z:crossZ},.39);
    return true;
  }

  function dispatch(lanes) {
    for (let offset = 0; offset < lanes.length; offset++) {
      const index = (turn + offset) % lanes.length;
      const lane = lanes[index];
      const dock = lane.output[0];
      if (!dock || dock.time < dockTime) continue;
      const pad = reserve();
      if (!pad) return;
      if (!prepareTrip(lane,dock,pad)) continue;
      turn = (index + 1) % lanes.length;
      beginSegment();
      return;
    }
  }

  function beginSegment() {
    const segment = route.shift();
    if (!segment) {
      phase = 'idle';
      return;
    }
    phase = segment.name;
    origin.copy(segment.object);
    destination.set(segment.target.x, segment.target.y ?? 0, segment.target.z);
    if (phase === 'walk' || phase === 'approach') face(destination.x - origin.x, destination.z - origin.z);
    if (phase === 'turn-load') face(0,-side);
    if (phase === 'retreat' || phase === 'carry') face(destination.x-origin.x,destination.z-origin.z);
    move = { ...segment, duration: segment.duration ?? (.14 + origin.distanceTo(destination) / settings.factory.stackerSpeed),
      elapsed: 0, initialYaw: job?.root.rotation.y ?? 0,
      cargoAngle:job ? Math.atan2(job.root.position.x-position.x,job.root.position.z-position.z) : 0 };
  }

  function pose(clock, dt, distance) {
    const moving = walkingPhases.has(phase);
    if (moving || liftingPhases.has(phase) && phase!=='turn-load') {
      const delta = desiredYaw - robot.group.rotation.y;
      robot.group.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-9 * dt));
    }
    gait += ((moving ? Math.min(1, distance / Math.max(dt, .001) / 2.5) : 0) - gait) * (1 - Math.exp(-10 * dt));
    stridePhase += distance;
    const loaded = Boolean(job) && !liftingPhases.has(phase);
    walkCycle(robot,stridePhase,gait,{loaded,hurry:phase==='retreat'});
    robot.head.rotation.y = phase === 'idle' ? Math.sin(clock * 1.85) * .24 : 0;
    if(job && (phase==='retreat' || phase==='carry')) {
      job.root.position.set(position.x+Math.sin(robot.group.rotation.y)*cargoOffset,1.15,
        position.z+Math.cos(robot.group.rotation.y)*cargoOffset);
    }
    if (liftingPhases.has(phase)) {
      const lift=Math.sin(Math.PI*Math.min(1,(move?.elapsed ?? 0)/(move?.duration || 1)));
      const recoil=springRelease(Math.min(1,(move?.elapsed ?? 0)/(move?.duration || 1)));
      robot.head.rotation.x=-.12-lift*.18;
      robot.body.rotation.x=-lift*.085;
      robot.body.position.y-=.065*lift;
      robot.head.rotation.z+=.11*recoil;
    }
  }

  function drawGrip() {
    const gripping=Boolean(job) || phase==='release' || phase==='retract';
    const target=job?.root.position ?? unloadedGrip;
    const amount=phase==='grab' ? MathUtils.smoothstep(move.elapsed/move.duration,0,.32) :
      phase==='retract' ? 1-MathUtils.smoothstep(move.elapsed/move.duration,.46,1) : 1;
    for (const [i,{arm,elbow,s}] of robot.limbs.entries()) {
      const sleeve=extensions[i];
      sleeve.visible=false;
      if (!gripping || amount<=0) continue;
      const opening=phase==='release' ? .18*(move.elapsed/move.duration) : phase==='retract' ? .18 : 0;
      const sideOffset=s*(.53+opening);
      const yaw=job?.root.rotation.y ?? 0;
      hand.set(target.x+sideOffset*Math.cos(yaw),target.y+.43,target.z-sideOffset*Math.sin(yaw));
      robot.body.worldToLocal(hand).sub(arm.position);
      const length=Math.max(.02,hand.length());
      arm.quaternion.slerp(transformRotation.setFromUnitVectors(down,hand.divideScalar(length)),amount);
      elbow.rotation.x*=1-amount;
      const extension=Math.max(0,length-.98)*amount;
      elbow.position.y=-.51-extension;
      sleeve.position.y=-.43-extension/2;
      sleeve.scale.y=.17+extension;
      sleeve.visible=extension>.04;
    }
  }
  const transformRotation=robot.group.quaternion.clone();

  function step(lanes, dt, clock, allowDispatch) {
    const { x, z } = position;
    let targetPace=1;
    for (const lane of lanes) {
      targetPace=Math.max(targetPace,lane.output.length>=settings.factory.outputCapacity ? settings.factory.rushMultiplier : rushRate(lane));
    }
    pace=MathUtils.damp(pace,targetPace,2.5,dt);
    if (phase === 'archive') {
      const pad = pads[padIndex];
      archiveTime += dt;
      const sink = Math.min(1, archiveTime / 1.1) * dt * 5.7;
      pad.group.position.y -= sink;
      for (const box of pad.boxes) box.root.position.y -= sink;
      if (archiveTime >= 1.1) {
        for (const box of pad.boxes) releaseVisual(box.root);
        pad.boxes.length = 0;
        clearBatches(pad);
        pad.group.position.y = 0;
        archiveCount++;
        phase = 'idle';
      }
    } else if (move) {
      const current = move;
      if(walkingPhases.has(phase)) {
        const error=Math.atan2(Math.sin(desiredYaw-robot.group.rotation.y),Math.cos(desiredYaw-robot.group.rotation.y));
        if(Math.abs(error)>.32) { pose(clock,dt,0);return; }
      }
      current.elapsed += dt*pace;
      const p = Math.min(1, current.elapsed / current.duration);
      current.object.lerpVectors(origin, destination, easing(p));
      if (phase==='extend') position.z=side*MathUtils.lerp(centerAisle,padSize/2+.72,easing(p));
      if (job && phase==='turn-load') {
        const target=side>0 ? Math.PI : 0;
        const delta=Math.atan2(Math.sin(target-current.cargoAngle),Math.cos(target-current.cargoAngle));
        const angle=current.cargoAngle+delta*easing(p);
        current.object.x=position.x+Math.sin(angle)*cargoOffset;
        current.object.z=position.z+Math.cos(angle)*cargoOffset;
        current.object.y=1.15+Math.sin(angle)*.30;
        robot.group.rotation.y=angle;
        job.root.rotation.y=current.initialYaw*(1-easing(p));
      }
      if (p === 1) {
        move = null;
        current.complete?.();
        beginSegment();
      }
    } else if (allowDispatch) dispatch(lanes);
    pose(clock, dt, Math.hypot(position.x - x, position.z - z));
  }

  return {
    robot, pads, step,drawGrip,
    resetGrip() { for (const {elbow} of robot.limbs) elbow.position.y=-.51; },
    get phase() { return phase; },
    get escaped() { return escaped; },
    releaseEscaped() {
      if(!job)return;
      releaseVisual(job.root);job=null;placed=null;move=null;route.length=0;phase='idle';escaped++;
    },
    get pace() { return pace; },
    get job() { return job; },
    get placement() { return job ?? placed; },
    get activePad() { return pads[padIndex]; },
    get total() { return total; },
    get lastStored() { return lastStored; },
    get archiveCount() { return archiveCount; },
    get safe() { return phase === 'idle'; },
    shake(angle) {
      for (const pad of pads) {
        if (!pad.boxes.length) continue;
        pad.group.updateWorldMatrix(true, false);
        inverse.copy(pad.group.matrixWorld).invert();
        for (const [index, load] of pad.boxes.entries()) {
          load.root.rotation.z = angle;
          writeInstances(pad, load.crate.storedParts, index);
        }
      }
    },
    detach() {
      lastStored = null;
      const boxes = pads.flatMap(pad => {
        clearBatches(pad);
        return pad.boxes.splice(0);
      });
      for (const load of boxes) {
        for (const part of load.crate.storedParts) part.visible = true;
        setFrontVisibility(load, true);
      }
      padIndex = 0;
      return boxes;
    }
  };
}
