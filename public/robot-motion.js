import * as THREE from '/vendor/three.module.js';

const smooth = THREE.MathUtils.smootherstep;
const tau = Math.PI*2;
const upperLeg=.30, lowerLeg=.37;
const foot = new THREE.Vector3();
const variations = new WeakMap();
function variation(robot) {
  let value=variations.get(robot);
  if (!value) {
    value={cadence:.92+Math.random()*.16,amplitude:.88+Math.random()*.24,phase:Math.random()*tau,
      blinkIn:1+Math.random()*5,blinkAge:1,gazeIn:2+Math.random()*5,gaze:0,gazeTarget:0};
    variations.set(robot,value);
  }
  return value;
}

export function walkCycle(robot, distance, effort, {loaded=false, hurry=false}={}) {
  const power=THREE.MathUtils.clamp(effort,0,1);
  const stride=(hurry ? 1.38 : 1.08)*(robot.profile?.size ?? 1);
  const cycle=distance/stride*variation(robot).cadence;
  const sway=Math.sin(cycle*tau);
  const spring=Math.cos(cycle*tau*2);
  robot.body.position.y=((loaded ? -.032 : -.055)-.032*spring)*power;
  robot.body.position.x=.063*sway*power;
  robot.body.rotation.z=-.085*sway*power;
  robot.body.rotation.y=.12*sway*power;
  robot.body.rotation.x=(hurry ? .17 : .075)*power;
  robot.head.rotation.z=.062*Math.sin(cycle*tau-.39)*power;
  robot.head.rotation.x=-robot.body.rotation.x*.65;
  for (const [i,{leg,knee,arm,elbow}] of robot.limbs.entries()) {
    const phase=(cycle+i*.5)%1;
    const swing=phase>=.60;
    const swingPhase=(phase-.60)/.40;
    const z=(swing ? -.29+.58*smooth(swingPhase,0,1) : .29-.58*phase/.60)*power;
    const y=.67+robot.body.position.y-(swing ? Math.sin(swingPhase*Math.PI)**2*(loaded ? .16 : .23)*power : 0);
    const bend=Math.acos(THREE.MathUtils.clamp((y*y+z*z-upperLeg**2-lowerLeg**2)/(2*upperLeg*lowerLeg),-1,1));
    leg.rotation.x=-Math.atan2(z,y)-Math.atan2(lowerLeg*Math.sin(bend),upperLeg+lowerLeg*Math.cos(bend));
    knee.rotation.x=bend;
    const counter=Math.cos((phase-.06)*tau)*power;
    arm.rotation.x=(loaded ? -1.20 : -.14)+counter*(loaded ? .055 : .57);
    elbow.rotation.x=(loaded ? -.30 : -.17)-Math.max(0,-counter)*.30;
  }
}

export function addCartoonMotion(robots,dt,time,danceBeat) {
  for (const [i,robot] of robots.entries()) {
    if (!robot.group.visible) continue;
    const traits=variation(robot);
    const movement=robot.state;
    const previous=robot.animationState;
    if (previous!==movement) {
      robot.animationState=movement;
      robot.recoilTime=0;
      robot.recoilStrength=movement==='SURPRISED' || movement==='REACTING' ? .95 : .35;
    }
    robot.recoilTime=Math.min(1.1,robot.recoilTime+dt);
    const beat=danceBeat===undefined ? time*(3.1+robot.profile.energy*2.8)*traits.cadence+traits.phase : danceBeat*Math.PI+i*.07;
    const walking=movement==='WALKING' || movement==='WORKING';
    const dancing=movement==='DANCING';
    const quiet=movement==='IDLE' || movement==='TALKING';
    const impulse=Math.sin(robot.recoilTime*18)*Math.exp(-robot.recoilTime*6)*robot.recoilStrength;
    const swing=Math.sin(beat)*traits.amplitude;
    const lift=(.5-.5*Math.cos(beat*2))**2;
    robot.head.position.y=robot.headHomeY+impulse*.10+lift*(quiet ? .055 : .027);
    robot.head.rotation.z+=impulse*.14+swing*(walking ? .033 : .063);
    robot.head.rotation.x+=Math.cos(beat-.52)*(quiet ? .046 : .018);
    traits.gazeIn-=dt;
    if (traits.gazeIn<=0) {
      traits.gazeIn=1.7+Math.random()*6.5;
      traits.gazeTarget=Math.random()<.35 ? 0 : (Math.random()-.5)*.58;
    }
    traits.gaze+=(traits.gazeTarget-traits.gaze)*(1-Math.exp(-dt*2.4));
    if (movement==='IDLE') robot.head.rotation.y+=traits.gaze;
    if (quiet) {
      robot.body.position.y+=lift*.055;
      robot.body.rotation.z+=swing*.035;
      for (const {arm,s} of robot.limbs) arm.rotation.z+=s*(.045+lift*.07);
    }
    if (dancing) {
      robot.body.position.y+=lift*.105;
      robot.body.rotation.z+=swing*.04;
    }
    const stretch=(quiet ? .023 : dancing ? .046 : .021)*swing+impulse*.068;
    robot.head.scale.set(1-stretch*.65,1+stretch,1-stretch*.32);
    if (robot.antenna) robot.antenna.rotation.z=-swing*.13-impulse*.37-robot.head.rotation.z*.42;
    for (const [side,brow] of robot.brows.entries()) {
      const energy=robot.speechOpening ?? 0;
      brow.position.y=.278+lift*.024+energy*.036+impulse*.025;
      brow.rotation.z=brow.userData.restAngle+(side ? 1 : -1)*(.075*swing+energy*.11);
    }
  }
}

export function keepFeetAboveFloor(robot) {
  const floor=robot.group.getWorldPosition(foot).y;
  let lowest=floor;
  for (const {knee} of robot.limbs) {
    knee.updateWorldMatrix(true,false);
    for (const x of [-.19,.19]) for (const z of [-.15,.33]) {
      lowest=Math.min(lowest,foot.set(x,-.397,z).applyMatrix4(knee.matrixWorld).y);
    }
  }
  if (lowest<floor) robot.body.position.y+=(floor-lowest)/robot.group.getWorldScale(foot).y;
}

export function smoothRobotPoses(robots) {
  // Draw eased transforms, then restore the simulation's pose before its next step.
  const transforms = robots.flatMap(robot => [
    [robot.body, 13], [robot.head, 15],
    ...robot.limbs.flatMap(limb => [[limb.arm, 16], [limb.elbow, 17], [limb.leg, 23], [limb.knee, 22]])
  ]).map(([object, speed]) => ({
    object, speed, smoothRotation: object.quaternion.clone(), targetRotation: new THREE.Quaternion(),
    smoothPosition: object.position.clone(), targetPosition: new THREE.Vector3()
  }));
  return {
    apply(dt) {
      for (const joint of transforms) {
        const { object, speed, targetRotation, smoothRotation, targetPosition, smoothPosition } = joint;
        const amount = 1 - Math.exp(-speed * dt);
        targetRotation.copy(object.quaternion);
        targetPosition.copy(object.position);
        object.quaternion.copy(smoothRotation.slerp(targetRotation, amount));
        object.position.copy(smoothPosition.lerp(targetPosition, amount));
      }
    },
    restore() {
      for (const { object, targetRotation, targetPosition } of transforms) {
        object.quaternion.copy(targetRotation);
        object.position.copy(targetPosition);
      }
    }
  };
}

export function animateRobotFaces(robots, dt, time, speaker, sample) {
  for (const [i, robot] of robots.entries()) {
    if (!robot.group.visible) {
      robot.speechOpening = 0;
      if (robot.monitorGlow) robot.monitorGlow.material.opacity=0;
      continue;
    }
    const talking = robot === speaker;
    const desired = talking ? Math.max(0, Math.min(1, (sample - .033) * 1.34)) : 0;
    const opening = robot.speechOpening ?? 0;
    robot.speechOpening = opening + (desired - opening) * (1 - Math.exp(-(desired > opening ? 21 : 12) * dt));
    const power = robot.speechOpening;
    if (robot.monitorGlow) robot.monitorGlow.material.opacity=Math.min(.10,power*.10);
    robot.mouth.scale.y = .038 + power * .105;
    robot.mouth.scale.x = .055 + power * .02;
    const traits=variation(robot);
    traits.blinkIn-=dt;traits.blinkAge+=dt;
    if (traits.blinkIn<=0) {
      traits.blinkAge=0;
      traits.blinkIn=Math.random()<.12 ? .24 : 2+Math.random()*5.5;
    }
    const blink=traits.blinkAge<.17 ? Math.sin(Math.PI*traits.blinkAge/.17)**2 : 0;
    for (const eye of robot.eyes) eye.mesh.scale.y = eye.height * (1 - blink * .88 + power * .12);
    if (robot.face?.visible) {
      robot.expressionAmount = Math.min(1, robot.expressionAmount + dt * 7.5);
      const age=robot.expressionAmount;
      const pop = .77 + .23 * THREE.MathUtils.smootherstep(age, 0, .83)+.085*Math.sin(age*Math.PI)**2;
      robot.face.scale.set(robot.expressionScale * pop, robot.expressionScale * pop, 1);
    }
    if (talking) {
      const walking = robot.state === 'WALKING';
      robot.state = 'TALKING';
      robot.head.rotation.x -= power * .072;
      if (!walking) {
        robot.head.rotation.z += Math.sin(time * 3.1 + i) * .043 * power;
        robot.body.rotation.x += power*.026;
      }
    }
  }
}
