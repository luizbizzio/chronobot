import * as THREE from '/vendor/three.module.js';
import { cube } from './factory.js';
import { resetPose, setFace } from './show.js';
import { playGiftChime } from './speech.js';
import { walkCycle } from './robot-motion.js';

export function createConveyorRepair(scene, lanes, random = Math.random) {
  const sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(.13,.13,.13),
    new THREE.MeshBasicMaterial({color:'#ffb043'}), 36);
  sparks.frustumCulled = false;
  sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const flare = new THREE.PointLight('#ff7742', 0, 7);
  const flashMaterial = new THREE.MeshBasicMaterial({color:'#ffc765',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  flashMaterial.color.multiplyScalar(2.7);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(1,12,8),flashMaterial);
  const ringMaterial = new THREE.MeshBasicMaterial({color:'#ff9f62',transparent:true,opacity:0,depthWrite:false,
    side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
  const ring = new THREE.Mesh(new THREE.RingGeometry(.82,1,32),ringMaterial);
  ring.rotation.x = -Math.PI/2;
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),
    new THREE.MeshStandardMaterial({color:'#312c38',transparent:true,opacity:0,depthWrite:false,roughness:1}),16);
  smoke.frustumCulled = false;
  smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const fragments = new THREE.InstancedMesh(new THREE.BoxGeometry(.24,.18,.32),
    new THREE.MeshStandardMaterial({color:'#665358',roughness:.64,metalness:.35}),12);
  fragments.frustumCulled = false;
  fragments.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const target = new THREE.Vector3();
  const transform = new THREE.Object3D();
  const toolMaterial = new THREE.MeshStandardMaterial({color:'#a9c9d8', metalness:.58, roughness:.32});
  const tools = lanes.map(({robot}) => {
    const tool = new THREE.Group();
    robot.limbs[1].elbow.add(tool);
    tool.position.set(0,-.4,.16);
    cube(tool, toolMaterial, 0,0,0,.10,.39,.09);
    cube(tool, toolMaterial, 0,-.22,0,.25,.12,.09);
    tool.visible = false;
    return tool;
  });
  scene.add(sparks, flare, flash, ring, smoke, fragments);
  sparks.visible = flash.visible = ring.visible = smoke.visible = fragments.visible = false;
  const blastAt = 1.75;
  const duration = blastAt + 10.77;
  let current, nextAt = 70, requested = false, lastLane = -1;

  function start(lane, time) {
    const robot = lane.robot, home = robot.group.position.clone();
    const destination = home.clone();
    destination.z += home.z > .35 ? -1.28 : 1.28;
    lane.group.localToWorld(target.set(lane.spec.turn * .82, .93, destination.z));
    flare.position.copy(target);
    current = { id:'beltRepair', definition:{name:'Pane na esteira ' + (lane.index + 1)}, frames:[robot],
      focus:target, front: Math.atan2(Math.cos(lane.spec.yaw)*lane.spec.turn,
        -Math.sin(lane.spec.yaw)*lane.spec.turn), lane, robot, home, destination,
      yaw:robot.group.rotation.y, time:0, blastAt, lastPulse:-1, exploded:false };
    lane.broken = true;
    nextAt = time + 95 + random()*75;
    lastLane = lane.index;
    playGiftChime('warning', .4);
  }

  function stop() {
    if (!current) return;
    const { lane, robot, home, yaw } = current;
    lane.broken = false;
    robot.group.position.copy(home);
    robot.group.rotation.y = yaw;
    resetPose(robot);
    setFace(robot, null);
    robot.state = 'IDLE';
    tools[lane.index].visible = sparks.visible = false;
    flash.visible = ring.visible = smoke.visible = fragments.visible = false;
    flare.intensity = 0;
    current = null;
  }

  function update(dt, time, { allowed, automatic, cameraReady }) {
    if (!allowed) return;
    if (!current) {
      if (!requested && (!automatic || time < nextAt)) return;
      const active = lanes.filter(lane => lane.belt.length > 0);
      const pool = active.length ? active : requested ? lanes : [];
      if (!pool.length) return;
      const others = pool.filter(lane => lane.index !== lastLane);
      const candidates = others.length ? others : pool;
      requested = false;
      start(candidates[Math.floor(random()*candidates.length)], time);
    }
    const { robot, lane, home, destination, yaw } = current;
    current.time += dt;
    if (current.time >= duration) { stop(); return; }
    if (!current.exploded && current.time>=.72 && (cameraReady || current.time>=blastAt)) {
      current.blastAt=current.time;
      current.exploded = true;
      playGiftChime('impact', .95);
    }
    const t = Math.max(0,current.time-current.blastAt);
    updateBlast(t);
    const smooth = (a,b) => THREE.MathUtils.smootherstep(t,a,b);
    const trip = smooth(.6,2.75) * (1-smooth(8.65,10.6));
    const fixing = smooth(2.65,3.2) * (1-smooth(7.45,8.2));
    const startled = (1-smooth(.04,.85)) * smooth(0,.18);
    const walking = Math.max(smooth(.6,.95) * (1-smooth(2.4,2.75)), smooth(8.65,9) * (1-smooth(10.2,10.6)));
    resetPose(robot);
    robot.group.position.lerpVectors(home, destination, trip);
    const walkYaw = destination.z > home.z ? 0 : Math.PI;
    const wanted = t > 8.65 ? walkYaw + Math.PI : walkYaw;
    const targetYaw = fixing > .15 ? -lane.spec.turn * Math.PI / 2 : wanted;
    const mix = t > 9.95 ? 1-smooth(9.95,10.6) : smooth(.52,1.1);
    const turn = targetYaw - yaw;
    const angle = yaw + Math.atan2(Math.sin(turn),Math.cos(turn))*mix;
    const delta = angle - robot.group.rotation.y;
    robot.group.rotation.y += Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-8*dt));
    walkCycle(robot,(t>8.65 ? 2-trip : trip)*home.distanceTo(destination),walking);
    robot.body.rotation.x += .13*fixing - .18*startled;
    robot.head.rotation.x += .31*fixing - .23*startled;
    robot.head.rotation.z += .13 * Math.sin(t*2.4) * fixing;
    robot.limbs[0].arm.rotation.x -= startled*.85;
    robot.limbs[1].arm.rotation.x -= startled*.9 + fixing*(.98+Math.sin(t*11)*.19);
    robot.limbs[1].elbow.rotation.x += fixing*(-.54+Math.sin(t*11)*.17);
    tools[lane.index].visible = fixing > .1;
    robot.state = fixing > .15 ? 'REPAIRING' : walking > .15 ? 'WALKING' : 'REACTING';
    setFace(robot, !current.exploded ? '🤨' : t < 1.2 ? '😱' : t < 3 ? '🤨' : t < 7.6 ? '😬' : '😎');
    const pulse = Math.floor((t-3.05) / .82);
    if (pulse >= 0 && t < 7.4 && pulse !== current.lastPulse) {
      current.lastPulse = pulse;
      playGiftChime('laser', .42);
    }
    if (t > 7.6) lane.broken = false;
    const age = !current.exploded ? 1.2 : t < 1.1 ? t : t >= 3.05 && t < 7.5 ? (t-3.05)% .82 : 1.2;
    sparks.visible = age < .67;
    flare.intensity = sparks.visible ? (1-age/.67) * (t < 1.1 ? 56 : 13) : 0;
    if (sparks.visible) {
      for (let i=0;i<sparks.count;i++) {
        const theta = i * 2.39996;
        const speed = (t < 1.1 ? 2.9 : 1.4) + (i%5)*.21;
        transform.position.copy(target);
        transform.position.x += Math.cos(theta)*age*speed;
        transform.position.z += Math.sin(theta)*age*speed;
        transform.position.y = Math.max(.13, target.y + age*(1.25+i%6*.24) - age*age*3.3);
        transform.rotation.set(age*10+i, age*7, theta);
        transform.scale.setScalar((1-age/.67)*(.55+i%4*.24));
        transform.updateMatrix();
        sparks.setMatrixAt(i,transform.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    }
  }

  function updateBlast(age) {
    const blasted = current.exploded;
    flash.visible = blasted && age < .28;
    ring.visible = blasted && age < .72;
    smoke.visible = blasted && age < 3.3;
    fragments.visible = blasted && age < 3.45;
    if (flash.visible) {
      flash.position.copy(target).y += .15;
      flash.scale.setScalar(.20+age*7.8);
      flashMaterial.opacity = .87 * (1-age/.28);
    }
    if (ring.visible) {
      ring.position.set(target.x,.10,target.z);
      ring.scale.setScalar(.44+age*5.5);
      ringMaterial.opacity = .56*(1-age/.72);
    }
    if (smoke.visible) {
      smoke.material.opacity = .42*Math.min(1,age*4,(3.3-age)/1.15);
      for (let i=0;i<smoke.count;i++) {
        const angle=i*2.39996;
        transform.position.set(target.x+Math.cos(angle)*age*(.26+i%4*.14),target.y+age*(.65+i%3*.28),
          target.z+Math.sin(angle)*age*.5);
        transform.rotation.set(angle,age*.5,age*.3+i);
        transform.scale.setScalar((.14+age*.35)*(.65+i%4*.2));
        transform.updateMatrix();
        smoke.setMatrixAt(i,transform.matrix);
      }
      smoke.instanceMatrix.needsUpdate=true;
    }
    if (fragments.visible) {
      for (let i=0;i<fragments.count;i++) {
        const angle=i*2.39996, air=Math.min(age,.93+i%3*.15);
        const spread=air*(2.1+i%4*.23);
        transform.position.set(target.x+Math.cos(angle)*spread,Math.max(.10,target.y+(2+i%4*.62)*air-4.9*air*air),
          target.z+Math.sin(angle)*spread);
        transform.rotation.set(air*9+i,air*5,air*7);
        transform.scale.setScalar(Math.min(1,(3.45-age)*1.7)*(.67+i%4*.18));
        transform.updateMatrix();
        fragments.setMatrixAt(i,transform.matrix);
      }
      fragments.instanceMatrix.needsUpdate=true;
    }
  }

  return { update, stop, request() { requested = true; }, get current() { return current; }, has: robot => current?.robot === robot };
}
