
import * as THREE from '/vendor/three.module.js';
import { vec } from './factory.js';
import { floorWidth, floorLength, padSize, padTop, worldPoint } from './layout.js';
import { demo } from './mode.js';
import { settings } from './settings.js';
import { eventShot, limitDistance } from './camera-policy.js';
import { createVisibility } from './camera-visibility.js';
import { cameraMotion } from './camera-motion.js';

const up = vec(0, 1, 0);
const lift = vec();
function fit(heading, focus, width, length, height, config, aspect) {
  const tanY = Math.tan(THREE.MathUtils.degToRad(config.fov / 2));
  const outward = heading.clone().normalize();
  const right = up.clone().cross(outward).normalize();
  const vertical = outward.clone().cross(right);
  let distance = 0;
  for (const x of [-width / 2, width / 2]) for (const z of [-length / 2, length / 2]) for (const y of [0, height]) {
    const corner = vec(x, y, z).sub(focus);
    const margin = Math.max(Math.abs(corner.dot(right)) / (tanY * aspect), Math.abs(corner.dot(vertical)) / tanY) / config.margin;
    distance = Math.max(distance, corner.dot(outward) + margin);
  }
  return outward.multiplyScalar(distance);
}

export function createDirector(lanes, scene, occluders) {
  const camera = new THREE.PerspectiveCamera(settings.camera.fov, settings.graphics.width / settings.graphics.height, .32, 220);
  const overview = vec(0, 1.15, -.05);
  const factoryEye = vec();
  const danceFocus = vec(0, 1, 0);
  const danceEye = vec();
  const aim = overview.clone(), eye = vec(), target = vec();
  const motion = cameraMotion(camera,aim);
  const point = vec(), heading = vec(), viewRight = vec(), viewUp = vec(), corner = vec();
  const visibility = createVisibility(scene);
  const points = [];
  const performers = [];
  const sparePoints = Array.from({length:30},()=>vec());
  let viewYaw = 0, viewElevation = .4, nextVisibility = 0, viewKey, obstructedSince;
  function subject(point) {
    points.push(sparePoints[points.length].copy(point));
  }
  function frameRobots(actors) {
    target.set(0,0,0);
    for (const robot of actors) {
      performers.push(robot.group);
      robot.group.getWorldPosition(point);
      robot.head.getWorldPosition(heading);
      target.add(point).add(lift.set(0,1.19,0));
      subject(heading.add(lift.set(0,.23,0)));
      subject(point.add(lift.set(0,.36,0)));
    }
    target.divideScalar(actors.length);
  }
  function distanceFor(yaw,elevation,minDistance) {
    heading.set(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation));
    viewRight.crossVectors(up,heading).normalize();
    viewUp.crossVectors(heading,viewRight);
    const tan = Math.tan(camera.fov*Math.PI/360)*settings.camera.margin;
    let distance = minDistance;
    for (const point of points) {
      corner.subVectors(point,target);
      distance = Math.max(distance,corner.dot(heading)+Math.max(
        (Math.abs(corner.dot(viewRight))+.79)/(tan*camera.aspect),
        (Math.abs(corner.dot(viewUp))+.39)/tan));
    }
    return Math.min(settings.camera.maxDistance,distance);
  }
  function frameSubjects(key,yaw,elevation,distance,time,excluded) {
    if (key!==viewKey || time>=nextVisibility) {
      visibility.update(occluders(),excluded,performers);
      const previousYaw = viewYaw, previousElevation = viewElevation;
      if (key===viewKey) {
        const length=distanceFor(previousYaw,previousElevation,distance);
        point.copy(target).addScaledVector(heading,length);
        if (points.some(subject=>visibility.blocked(point,subject))) obstructedSince ??= time;
        else obstructedSince=undefined;
        if (obstructedSince===undefined || time-obstructedSince<.36) {
          nextVisibility=time+.22;
          eye.copy(heading).multiplyScalar(length);
          return;
        }
      }
      const options = [[yaw,elevation],[yaw+.63,elevation],[yaw-.63,elevation],[yaw+1.22,elevation+.14],
        [yaw-1.22,elevation+.14],[yaw+Math.PI,elevation+.22],[yaw,1.14],[yaw+Math.PI,1.27]];
      if (key===viewKey) options.unshift([previousYaw,previousElevation]);
      let best = Infinity;
      for (const [angle,pitch] of options) {
        const length = distanceFor(angle,pitch,distance);
        point.copy(target).addScaledVector(heading,length);
        const obstructions = points.filter(subject=>visibility.blocked(point,subject)).length;
        let overlap = 0;
        for (let i=0;i<performers.length;i++) for (let j=i+1;j<performers.length;j++) {
          const projected = Math.abs(corner.subVectors(points[i*2],points[j*2]).dot(viewRight));
          overlap += Math.max(0,1.2-projected)*4;
        }
        let profile=0;
        for (const actor of performers) {
          actor.getWorldDirection(corner);
          profile+=Math.max(0,.32-corner.dot(heading));
        }
        const score = obstructions*100 + overlap + profile*3.1 + length*.1 + Math.abs(Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw)))*.68
          + Math.abs(pitch-elevation)*2.9 + (angle===previousYaw && pitch===previousElevation ? -1.25 : 0);
        if (score<best) { best=score; viewYaw=angle; viewElevation=pitch; }
      }
      viewKey=key;
      obstructedSince=undefined;
      nextVisibility=time+.24;
    }
    const length=distanceFor(viewYaw,viewElevation,distance);
    eye.copy(heading).multiplyScalar(length);
  }
  let lastMargin;
  let shot = 'pyramid';
  let held, holdUntil=0, currentKey;
  let presentationAt = 0;
  let nextPresentation = settings.camera.presentationIntervalSeconds;

  function refreshLens(viewHeight=settings.graphics.height) {
    const config = settings.camera;
    const aspect = settings.graphics.width / viewHeight;
    if (lastMargin === config.margin && camera.fov === config.fov && camera.aspect === aspect) return;
    lastMargin = config.margin;
    camera.fov = config.fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    factoryEye.copy(fit(vec(.28,.72,1),overview,floorWidth+.3,floorLength+.3,5.5,config,aspect));
    danceEye.copy(fit(vec(.16, .84, .7), danceFocus, 28, 18, 3, config, aspect));
  }

  function frameShot(next, show, stacker, speaker, featured, time, scene, split) {
    points.length=0;
    performers.length=0;
    if (next.startsWith('scene:')) {
      frameRobots(scene.frames);
      if (scene.focus) {
        target.lerp(scene.focus,scene.id==='beltRepair' ? .52 : .25);
        subject(scene.focus);
      }
      scene.frames[0].group.getWorldDirection(heading);
      const front = scene.front ?? (scene.frames.length===1 && scene.id!=='camera' ? Math.atan2(heading.x,heading.z)
        : target.z>0 ? Math.PI-.28 : .28);
      const repair = scene.id === 'beltRepair';
      const emphasis=scene.focusObject;
      frameSubjects(next,front+(repair ? .6 : 0),repair ? .58 : emphasis ? .46 : .36,repair ? 6.9 : 6.1,time,emphasis);
      if (repair && scene.exploded) {
        const age=scene.time-scene.blastAt;
        const shake=Math.max(0,1-age/.45)**2;
        eye.x+=Math.sin(age*19)*shake*.13;
        eye.y+=Math.sin(age*26)*shake*.085;
      }
    } else if (next === 'pyramid') {
      const pad = split ? stacker?.activePad?.group.position : null;
      const x = pad?.x ?? 0, z = pad?.z ?? 0;
      target.set(x,1.1,z);
      if (!split && stacker) {
        frameRobots([stacker.robot]);
        target.multiplyScalar(.34).setY(1.1);
      }
      const half = padSize / 2;
      for (const dx of [-half, half]) for (const dz of [-half, half]) subject(point.set(x+dx, padTop, z+dz));
      subject(point.set(x, padTop + settings.factory.pyramidBase * .73, z));
      if (split) {
        for (const dz of [-1,1]) subject(point.set(x,2.1,z+dz*(half+1.6)));
      }
      // Fit the pyramid again as the web camera arcs around it.
      const orbit = demo && !split;
      const yaw = .4 + Math.sin(time * .16) * (orbit ? .28 : .1);
      const distance = distanceFor(yaw, orbit ? .56+.05*Math.sin(time*.23) : .56, 15.5);
      eye.copy(heading).multiplyScalar(distance);
    } else if (['warning', 'blast', 'aftermath'].includes(next)) {
      target.set(0, 1, 0);
      if (next === 'warning') {
        const zoom = 1 - .27 * show.time / show.timeline.blast;
        eye.set(5.4 * zoom, 9.6 * zoom, 12.4 * zoom);
      } else if (next === 'blast') eye.set(6.1, 11.5, 14.5);
      else eye.set(5.7, 15.4, 19.8);
    } else if (next === 'reaction' || next === 'speech' || next==='thanks' || next==='audience') {
      const robot = next === 'reaction' ? stacker.robot : next==='thanks' ? show.actor : speaker;
      frameRobots([robot]);
      robot.group.getWorldDirection(heading);
      frameSubjects(next,Math.atan2(heading.x,heading.z)+.25,next==='audience' ? .27 : .36,next==='audience' ? 5.4 : 6.1,time);
    } else if (['funnel', 'production', 'finishing','follow-transform','follow-box'].includes(next)) {
      const spec = featured.lane.spec;
      const box=next==='follow-box';
      featured.root.getWorldPosition(target).add(lift.set(0, box ? .28 : featured.stage <= 2 ? 1 : .55, 0));
      const side = Math.sign(spec.z), direction = Math.sin(spec.yaw);
      subject(target);
      const closeTransform=next==='follow-transform';
      frameSubjects(next,Math.atan2(direction*.6,-side),box ? .42 : .72,box ? 4.9 : closeTransform ? 6.6 : 8,time,featured.root);
    } else if (next === 'stacking') {
      frameRobots([stacker.robot]);
      subject(point.copy(stacker.placement.root.position).add(lift.set(0,.77,0)));
      target.lerp(points.at(-1),.45);
      stacker.robot.group.getWorldDirection(heading);
      frameSubjects(next,Math.atan2(heading.x,heading.z)+.83,.50,8.4,time,stacker.placement.root);
    } else if (next.startsWith('dance:')) {
      const angle=show.shots[Number(next.slice(6))];
      frameRobots(angle.actors);
      const orbit=Math.sin(show.time*.54)*.085;
      if (show.onStage) {
        target.y+=.24;
        const distance=distanceFor(angle.yaw+orbit,.30+Math.cos(show.time*.39)*.035,8.2);
        eye.copy(heading).multiplyScalar(distance);
      } else frameSubjects(next,angle.yaw+orbit,.54,8.2,time);
    } else if (next === 'dance') {
      target.copy(danceFocus);
      eye.copy(danceEye);
      eye.x += Math.sin(show.time * .9) * 1.65;
    } else if (next === 'lane') {
      const lane = lanes[Math.floor(time / (settings.camera.idleShotSeconds * 4)) % lanes.length];
      const p = worldPoint(lane.spec, 0, .9, -3.15);
      target.set(p.x, p.y, p.z);
      eye.set(Math.sin(lane.spec.yaw) * 10.6, 14.5, Math.sign(lane.spec.z) * 4.8);
      if (demo) eye.z += Math.sin(time*.32)*1.25;
    } else if (next === 'sector') {
      const side = Math.floor(time / (settings.camera.idleShotSeconds * 4)) % 2 ? -1 : 1;
      target.set(0, 1, side * 5.8);
      eye.set(Math.sin(time * .13) * 2.2, 24, side * 17);
    } else {
      target.copy(overview);
      eye.copy(factoryEye);
    }
    const presentation = next === 'overview';
    const config = settings.camera;
    const requested = eye.length() * (presentation ? 1 : Math.max(points.length ? 1 : .72,config.distanceScale));
    eye.setLength(limitDistance(requested, config, presentation)).add(target);
  }

  function choose(time, show, stacker, speaker, featured, busy, scene, featuredKind,addressing,split) {
    const config = settings.camera;
    const priority = eventShot(config, show, speaker, split ? null : stacker.placement, featured, busy, scene,featuredKind,addressing);
    if (config.dynamic && ['raise','extend','lower','release'].includes(stacker.phase) &&
        ['production','finishing','funnel','stacking'].includes(priority)) return 'stacking';
    if (priority) return priority;
    if (split) return 'pyramid';
    if (time >= nextPresentation) {
      presentationAt = time;
      nextPresentation = time + config.presentationIntervalSeconds;
    }
    if (time - presentationAt < config.presentationSeconds) return 'overview';
    return ['pyramid', 'lane', 'pyramid', 'sector'][Math.floor(time / config.idleShotSeconds) % 4];
  }

  refreshLens();
  frameShot(shot, null, null, null, null, 0);
  motion.reset(eye,target,shot);

  function step(dt, time, show, stacker, speaker, featured, busy, scene, featuredKind,addressing,viewHeight,split) {
    refreshLens(viewHeight);
    const config = settings.camera;
    let next = choose(time, show, stacker, speaker, featured, busy, scene,featuredKind,addressing,split);
    const urgent=show?.epic || show?.onStage || scene?.id==='beltRepair' || scene?.pollId || scene?.holdCamera;
    const valid=held && !(split && (held.featured || ['overview','lane','sector','stacking'].includes(held.shot))) &&
      (held.shot==='stacking' ? Boolean(stacker.placement) : held.scene ? held.scene===scene : held.speaker ? held.speaker===speaker :
      held.featured ? held.featured.root.parent && held.featured.stage<8 : held.show ? held.show===show : true);
    const placing=held?.shot==='stacking' && ['raise','extend','lower','release'].includes(stacker.phase);
    if (!urgent && valid && (placing || time<holdUntil) && next!==held.shot && !addressing &&
        !(featuredKind && !held.shot.startsWith('follow-'))) {
      ({shot:next,featured}=held);
    } else if (!valid || next!==held.shot || urgent && held.scene!==scene) {
      const isScene=next.startsWith('scene:');
      held={shot:next,scene:isScene ? scene : null,speaker:['speech','audience'].includes(next) ? speaker : null,
        featured:['production','funnel','finishing','follow-transform','follow-box'].includes(next) ? featured : null,
        show:next==='thanks' || next.startsWith('dance') ? show : null};
      holdUntil=time+(next.startsWith('follow-') ? 2.35 : isScene ? 2.1 : 1.8);
    }
    frameShot(next, show, stacker, speaker, featured, time, scene, split);
    const key=next.startsWith('scene:') ? scene : next;
    const repair=scene?.id==='beltRepair';
    const quick=repair || ['speech','audience','blast','reaction','follow-transform','follow-box'].includes(next);
    if (key!==currentKey) {
      visibility.update(occluders(),featured?.root,performers);
      currentKey=key;
    }
    motion.step(dt,key,eye,target,{seconds:config.transitionSeconds*(quick ? .65 : 1),tracking:config.damping+(quick ? 3 : 0),
      clearance:repair ? .5 : 1,blocked:visibility.travelBlocked,
      deadline:repair || next==='blast' || !split && ['speech','audience'].includes(next)});
    shot = next;
  }

  return { camera, step, get shot() { return shot; }, get featured() { return held?.featured; }, get settled() { return motion.settled; },
    get distance() { return camera.position.distanceTo(aim); } };
}
