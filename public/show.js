
import { demo } from './mode.js';
import * as THREE from '/vendor/three.module.js';
import { vec, releaseVisual } from './factory.js';
import { selectDance } from './production.js';
import { blastBounds, padSize, padTop, storage } from './layout.js';
import { settings, epicTimeline, celebrationTimeline } from './settings.js';
import { advanceShow, shortGiftShow } from './show-clock.js';
import { dissolveCrate, keepAboveSurface, rotatedBounds, supportHeight } from './debris.js';
import { playEpicScream } from './speech.js';
import { danceTitles } from './chaos-catalog.js';
import { dancePose } from './cringe-dances.js';
import { songRoutine, isStageGift, danceShots, trackPose } from './donate-routines.js';
import { createConcert, dress } from './concert.js';
import { addCartoonMotion, animateRobotFaces, keepFeetAboveFloor, smoothRobotPoses } from './robot-motion.js';

const faces = [':)', ':D', ':O', '-_-', '>:(', 'T_T'];
const faceGeometry = new THREE.PlaneGeometry(.87, .32);
const faceMaterials = new Map();

function faceMaterial(expression) {
  if (!faceMaterials.has(expression)) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 96 });
    const context = canvas.getContext('2d');
    context.fillStyle = expression === '>:(' ? '#ff967b' : '#d8fff2';
    context.font = '700 76px system-ui, "Segoe UI Emoji", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(expression, 128, 48, 220);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    faceMaterials.set(expression, new THREE.MeshBasicMaterial({ map, alphaTest: .32 }));
  }
  return faceMaterials.get(expression);
}

export function setFace(robot, expression) {
  if (robot.expression === expression) return;
  robot.expression = expression;
  for (const { mesh } of robot.eyes) mesh.visible = !expression;
  for (const brow of robot.brows) brow.visible = !expression;
  if (!expression) {
    if (robot.face) robot.face.visible = false;
    return;
  }
  if (!robot.face) {
    robot.face = new THREE.Mesh(faceGeometry, faceMaterial(expression));
    robot.face.position.set(0, .103, .525);
    robot.head.add(robot.face);
  }
  robot.face.material = faceMaterial(expression);
  robot.face.visible = true;
  robot.expressionScale = settings.robots.expressionScale;
  robot.expressionAmount = 0;
  robot.face.scale.set(robot.expressionScale * .77, robot.expressionScale * .77, 1);
}

export function resetPose(robot) {
  robot.body.position.set(0, 0, 0);
  robot.body.rotation.set(0, 0, 0);
  robot.head.rotation.set(0, 0, 0);
  robot.head.position.z = 0;
  for (const { arm, elbow, leg, knee } of robot.limbs) {
    arm.rotation.set(0, 0, 0);
    elbow.rotation.x = 0;
    leg.rotation.set(0, 0, 0);
    knee.rotation.x = 0;
  }
}
export function dance(robot, time, routine, animateFace = true) {
  resetPose(robot);
  robot.state = 'DANCING';
  const variant = routine.variant || 0;
  const expression = dancePose(robot, routine.name, time, variant, settings.dance);
  if (expression) { if (animateFace) setFace(robot, expression); return expression; }
  time *= 1 + (variant + ((robot.profile?.energy ?? .7) - .7)) * settings.dance.variation * .22;
  const t = time * Math.PI * 2 * (routine.tier < 2 ? 1.7 : 2.2);
  const wave = Math.sin(t);
  const tick = Math.floor(time * 4) % 4;
  const [left, right] = robot.limbs;
  switch (routine.name) {
    case 'nod':
      robot.head.rotation.x = wave * .32;
      right.arm.rotation.x = -Math.max(0, wave) * 1.45;
      break;
    case 'salute':
      right.arm.rotation.x = -1.5;
      right.elbow.rotation.x = -.9 + wave * .28;
      robot.body.position.y = Math.max(0, wave) * .11;
      break;
    case 'shuffle':
      robot.body.rotation.z = wave * .22;
      left.leg.rotation.x = wave * .54;
      right.leg.rotation.x = -wave * .54;
      break;
    case 'robot':
      left.arm.rotation.x = tick % 2 ? -1.6 : -.24;
      right.arm.rotation.x = tick % 2 ? -.24 : -1.6;
      left.elbow.rotation.x = right.elbow.rotation.x = -1.35;
      robot.head.rotation.y = tick < 2 ? -.36 : .36;
      break;
    case 'twist':
      robot.body.rotation.y = wave * .78;
      left.arm.rotation.x = right.arm.rotation.x = -.75;
      left.elbow.rotation.x = right.elbow.rotation.x = -.75;
      robot.body.position.y = Math.abs(wave) * .12;
      break;
    case 'floss':
      robot.body.rotation.y = -wave * .51;
      robot.body.rotation.z = wave * .2;
      left.leg.rotation.x = wave * .4; right.leg.rotation.x = -wave * .4;
      left.arm.rotation.z = right.arm.rotation.z = wave * .76;
      left.arm.rotation.x = right.arm.rotation.x = -.47 + Math.cos(t * 2) * .72;
      break;
    case 'gangnam':
      left.arm.rotation.x = right.arm.rotation.x = -1.37;
      left.arm.rotation.z = .51;
      right.arm.rotation.z = -.51;
      left.elbow.rotation.x = right.elbow.rotation.x = -.38 - wave * .43;
      robot.body.position.y = Math.abs(wave) * .22;
      left.leg.rotation.x = -wave * .4;
      right.leg.rotation.x = wave * .4;
      break;
    case 'macarena': {
      const beat = Math.floor(time * 5) % 8;
      const gestures = [-1.55, -1.55, -1.65, -1.65, -2.65, -2.65, -.55, -.55];
      left.arm.rotation.x = gestures[beat];
      right.arm.rotation.x = gestures[(beat + 7) % 8];
      left.elbow.rotation.x = right.elbow.rotation.x = beat >= 4 && beat <= 5 ? -1.1 : -.12;
      robot.body.rotation.y = beat >= 6 ? wave * .56 : 0;
      break;
    }
    case 'breakdance':
      robot.body.rotation.z = time % 5 > 3.5 ? 1.42 : .81 + wave * .22;
      robot.body.rotation.y = time * 5.2;
      robot.body.position.y = .43 + wave * .14;
      left.arm.rotation.x = -2.55;
      right.arm.rotation.x = -.9;
      left.leg.rotation.x = wave * 1.05;
      right.leg.rotation.x = -wave * 1.05;
      break;
    case 'victory':
      robot.body.rotation.y = Math.sin(t * .48) * 1.28;
      robot.body.position.y = Math.abs(wave) * .37;
      left.arm.rotation.x = -2.3 - wave * .42;
      right.arm.rotation.x = -2.3 + wave * .42;
      break;
  }
  const mood = routine.tier > 1 ? faces[1] : faces[0];
  if (animateFace) setFace(robot, mood);
  return mood;
}

function blendSignature(robot, time, routine, weight) {
  robot.signatureJoints ??= [robot.body,robot.head,...robot.limbs.flatMap(({arm,elbow,leg,knee})=>[arm,elbow,leg,knee])]
    .map(joint=>({joint,rotation:new THREE.Quaternion(),position:new THREE.Vector3()}));
  for (const {joint,rotation,position} of robot.signatureJoints) {
    rotation.copy(joint.quaternion);
    position.copy(joint.position);
  }
  const mood=dance(robot,time,routine,false);
  for (const {leg,knee} of robot.limbs) knee.rotation.x=Math.max(0,-leg.rotation.x)*.63;
  for (const {joint,rotation,position} of robot.signatureJoints) {
    joint.quaternion.copy(rotation.slerp(joint.quaternion,weight));
    joint.position.copy(position.lerp(joint.position,weight));
  }
  return mood;
}

const colors = [0xffc46d, 0x69dfd5, 0xee8ab4, 0xe9f5ff];

export function createShows(scene, lighting, stacker, robots, banner, chime, mixer, houseLights=[lighting]) {
  const concert = createConcert(scene,robots,houseLights);
  const houseIntensity = lighting.intensity;
  const houseColor = lighting.color.clone();
  const fallbackSong = songRoutine('/music/default.wav');
  let danceSmoothing;
  const confetti = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.11, 0),
    new THREE.MeshBasicMaterial(), settings.graphics.maxParticles);
  confetti.frustumCulled = false;
  confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(confetti);
  confetti.count = 0;
  const floorConfetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(.17,.087),
    new THREE.MeshBasicMaterial({side:THREE.DoubleSide,toneMapped:false}),620);
  const paper = new THREE.Object3D();
  const paperColors = [0xff4f91,0xffdb30,0x34dcdf,0x9864ff,0x65e454,0xff853b,0x3c9dff];
  const patches=Array.from({length:17},()=>({x:(Math.random()-.5)*28,z:(Math.random()-.5)*24,r:.6+Math.random()*2.8}));
  for (let i=0;i<floorConfetti.count;i++) {
    const patch=patches[Math.floor(Math.random()*patches.length)];
    const clustered=Math.random()<.43;
    const angle=Math.random()*Math.PI*2, radius=Math.sqrt(Math.random())*patch.r;
    paper.position.set(clustered ? patch.x+Math.cos(angle)*radius : (Math.random()-.5)*35,
      .022+Math.random()*.004,clustered ? patch.z+Math.sin(angle)*radius : (Math.random()-.5)*30);
    paper.rotation.set(-Math.PI/2,0,Math.random()*Math.PI*2);
    const size=.45+Math.random()*1.1;
    paper.scale.set(size*(.55+Math.random()*.8),size,1);
    paper.updateMatrix();
    floorConfetti.setMatrixAt(i,paper.matrix);
    floorConfetti.setColorAt(i,new THREE.Color(paperColors[Math.floor(Math.random()*paperColors.length)]));
  }
  scene.add(floorConfetti);
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  const position = vec();
  const relativeVelocity = vec();
  const bounds = {};
  const localBox = new THREE.Box3(), partBox = new THREE.Box3();
  const relative = new THREE.Matrix4(), inverseRoot = new THREE.Matrix4();
  function crateCollider(root) {
    root.updateWorldMatrix(true,true);
    inverseRoot.copy(root.matrixWorld).invert();
    localBox.makeEmpty();
    root.traverseVisible(part => {
      if (!part.isMesh) return;
      if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
      relative.multiplyMatrices(inverseRoot,part.matrixWorld);
      localBox.union(partBox.copy(part.geometry.boundingBox).applyMatrix4(relative));
    });
    localBox.getCenter(position);
    localBox.getSize(relativeVelocity).multiplyScalar(.5).addScalar(.018);
    return { cx:position.x,cy:position.y,cz:position.z,hx:relativeVelocity.x,hy:relativeVelocity.y,hz:relativeVelocity.z };
  }
  const particles = [];
  const debris = [];
  let current = null;
  let surfaces = [];
  let blasts = 0, screams = 0, stomps = 0;

  function scatter(x, y, z, amount, strength, dust = false) {
    const count = Math.round(amount * settings.graphics.particles);
    for (let i = 0; i < count && particles.length < settings.graphics.maxParticles; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = strength * (.2 + Math.random() * .8);
      particles.push({ x, y, z, vx: Math.cos(angle) * speed, vy: .8 + Math.random() * strength,
        vz: Math.sin(angle) * speed, life: .9 + Math.random() * 1.7, dust, color: colors[i % colors.length] });
    }
  }

  function start(show) {
    const routine = selectDance(show.gift);
    routine.variant = Math.random() * 2 - 1;
    if (Object.hasOwn(danceTitles, show.dance)) routine.name = show.dance;
    const physics = { ...settings.epicPianist };
    const timeline = epicTimeline(physics);
    const onStage=isStageGift(show.gift);
    const short=shortGiftShow(show,onStage);
    const fullTrack = demo && !show.epic && !short && (show.manualDance || show.gift.manualDance);
    const celebration = short ? {duration:settings.gifts.shortCelebrationSeconds,musicDuration:0} : celebrationTimeline();
    if (fullTrack) celebration.duration = celebration.musicDuration = 60;
    current = { ...show, routine, fullTrack, requestedTrack:demo ? show.gift.requestedTrack : undefined, time: 0, ...celebration, duration: show.epic ? timeline.end : celebration.duration,
      timeline, physics, short,onStage:!show.epic && onStage,exploded: false, stomp: -1, reaction: Math.floor(Math.random() * 3),
      pausesProduction: !short && (show.epic || settings.gifts.pauseProductionDuringDance) };
    const title = (show.gift.simulated ? 'Teste' : show.gift.user.name) + ' · ' + show.gift.name;
    banner.textContent = demo ? demo.banner(show, routine) : short ? (show.gift.simulated ? 'Teste de agradecimento · ' + show.gift.name : 'Valeu, ' + title + '!') :
      title + (show.epic ? ' · ALERTA NA EXPEDIÇÃO' : ' · ' + danceTitles[routine.name]);
    banner.classList.toggle('epic', show.epic);
    banner.hidden = false;
    chime(show.epic ? 'warning' : 'gift');
    if (short) {
      current.actor=robots.find(robot=>robot.id==='bip');
      return;
    }
    if (!show.epic) {
      const danceShow=current;
      danceShow.performers=concert.start(danceShow.onStage);
      danceShow.shots=danceShots(danceShow.performers);
      danceSmoothing=smoothRobotPoses(danceShow.performers);
      concert.update(0,0,danceShow.duration);
      danceShow.onTrack=url=>{
        danceShow.song=songRoutine(url);
        dress(danceShow.performers,danceShow.song.style);
        if (demo) return;
        banner.textContent=title+' · '+(show.dance ? danceTitles[routine.name] : danceShow.song.name);
      };
      if (fullTrack) {
        danceShow.onTrackPlaying = seconds => {
          if (!Number.isFinite(seconds) || seconds <= 0 || danceShow.endingDance) return;
          danceShow.trackPlaying = true;
          danceShow.duration = danceShow.musicDuration = danceShow.time + seconds;
        };
      }
      if (fullTrack) danceShow.onTrackEnded = () => {
        danceShow.trackPlaying = false;
        if (current === danceShow) endDance();
      };
      mixer.startDonation(danceShow);
      if (!danceShow.song) dress(danceShow.performers,'utility');
    }
    if (!show.epic && routine.tier >= 2) {
      for (const robot of current.performers) {
        robot.group.getWorldPosition(position);
        scatter(position.x,position.y+2.2,position.z,18,3.4);
      }
    }
  }

  function explode() {
    blasts++;
    surfaces = stacker.pads.map(pad => ({ x: pad.group.position.x, z: pad.group.position.z, half: padSize / 2, y: padTop + .031 }));
    const forceScale = current.physics.force;
    for (const box of stacker.detach()) {
      const angle = Math.random() * Math.PI * 2;
      const force = (2.8 + Math.random() * 5.7) * forceScale;
      debris.push({ box, collider:crateCollider(box.root), velocity: vec(Math.cos(angle) * force, (3.4 + Math.random() * 5.1) * forceScale, Math.sin(angle) * force),
        spin: vec(2 + Math.random() * 5, -4 + Math.random() * 8, 2 + Math.random() * 4) });
    }
    scatter(storage[0].x, .5, storage[0].z, 105, 8, true);
    chime('impact', .32);
    if (playEpicScream(current.physics)) screams++;
  }

  function stepDebris(dt, recovering) {
    for (const fragment of debris) {
      const body = fragment.box.root;
      const p = body.position;
      if (recovering) {
        dissolveCrate(body, dt, surfaces, bounds, fragment.collider);
        continue;
      }
      const v = fragment.velocity;
      v.y -= current.physics.gravity * dt;
      p.addScaledVector(v, dt);
      body.rotation.x += fragment.spin.x * dt;
      body.rotation.y += fragment.spin.y * dt;
      body.rotation.z += fragment.spin.z * dt;
      const impact = keepAboveSurface(body, surfaces, bounds, current.physics.restitution, v, fragment.collider);
      if (impact > 2.4) scatter(p.x, bounds.y - bounds.ry + .04, p.z, 3, 1.1, true);
      if (impact) fragment.spin.multiplyScalar(.76);
      if (Math.abs(p.z) > blastBounds.z) { p.z = Math.sign(p.z) * blastBounds.z; v.z *= -.63; }
      if (Math.abs(p.x) > blastBounds.x) { p.x = Math.sign(p.x) * blastBounds.x; v.x *= -.63; }
    }
    if (recovering) return;
    for (let i = 0; i < debris.length; i++) {
      for (let j = i + 1; j < debris.length; j++) {
        const a = debris[i], b = debris[j];
        const pa = a.box.root.position, pb = b.box.root.position;
        position.subVectors(pb, pa);
        if (position.lengthSq() >= .72 || position.lengthSq() < .0001) continue;
        const length = position.length();
        position.multiplyScalar(1 / length);
        const impulse = relativeVelocity.subVectors(b.velocity, a.velocity).dot(position) * .51;
        pa.addScaledVector(position, -( .85 - length) / 2);
        pb.addScaledVector(position, (.85 - length) / 2);
        if (impulse < 0) { a.velocity.addScaledVector(position, impulse); b.velocity.addScaledVector(position, -impulse); }
      }
    }
    for (const fragment of debris) {
      keepAboveSurface(fragment.box.root, surfaces, bounds, current.physics.restitution, fragment.velocity, fragment.collider);
    }
  }

  function stepParticles(dt) {
    if (!particles.length) return;
    let count = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      particles[count] = p;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= dt * (p.dust ? 3 : 6);
      p.y = Math.max(.16, p.y);
      count++;
    }
    particles.length = count;
  }

  function poseParticles() {
    if (!particles.length && !confetti.count) return;
    for (const [i,p] of particles.entries()) {
      transform.position.set(p.x, p.y, p.z);
      transform.rotation.set(p.life * 4, i, p.life * 3);
      transform.scale.setScalar(Math.min(1, p.life) * (p.dust ? 1.55 : 1));
      transform.updateMatrix();
      confetti.setMatrixAt(i, transform.matrix);
      confetti.setColorAt(i, color.set(p.color));
    }
    confetti.count = particles.length;
    confetti.instanceMatrix.needsUpdate = true;
    if (confetti.instanceColor) confetti.instanceColor.needsUpdate = true;
  }

  function step(dt) {
    stepParticles(dt);
    if (!current) return;
    const show = current;
    const cue = advanceShow(show, dt);
    if (show.epic) {
      const t = show.time;
      const timing = show.timeline;
      lighting.intensity = t < timing.blast ? houseIntensity + settings.graphics.lightEffects * (.5 + Math.sin(t * 22) * .5) : houseIntensity;
      lighting.color.set(t < timing.blast ? '#ffbc87' : '#fff0d3');
      for (const [index, robot] of robots.entries()) {
        if (robot === stacker.robot) continue;
        resetPose(robot);
        robot.state = t < timing.blast ? 'SPECIAL_EVENT' : 'SURPRISED';
        robot.group.getWorldPosition(position);
        const ramp=THREE.MathUtils.smootherstep;
        const delay=index*.055;
        const impact=ramp(t,timing.blast+delay,timing.blast+delay+.19)*
          (1-ramp(t,timing.blast+delay+.31,timing.blast+delay+1.45));
        const concern=ramp(t,timing.blast*.45,timing.blast);
        robot.head.rotation.y = Math.sign(-position.x) * (.20+.31*concern);
        robot.head.rotation.x = .08+.31*impact;
        robot.body.position.y=-.15*impact;
        robot.body.rotation.x=-.21*impact;
        robot.body.rotation.z=(index%2 ? 1 : -1)*impact*.23;
        for (const [side,{arm,elbow,knee}] of robot.limbs.entries()) {
          arm.rotation.x=-.14-impact*((side+index+show.reaction)%2 ? 1.44 : .92);
          elbow.rotation.x=-impact*.75;
          knee.rotation.x=impact*.44;
        }
        setFace(robot,impact>.32 ? faces[2] : t<timing.blast ? '?_?' : '-_-');
      }
      if (t < timing.blast) {
        stacker.robot.state = 'SPECIAL_EVENT';
        stacker.shake(Math.sin(t * 35) * show.physics.shake * t);
        setFace(stacker.robot, faces[2]);
      } else {
        if (cue === 'blast') explode();
        stepDebris(dt, t >= timing.cleanup);
        const robot = stacker.robot;
        robot.state = t < timing.reaction ? 'SURPRISED' : t < timing.aftermath ? 'ANGRY' : 'SPECIAL_EVENT';
        resetPose(robot);
        const outward = robot.group.position.z < 0 ? Math.PI : 0;
        robot.group.rotation.y = t < timing.aftermath ? outward + .1 : .28;
        setFace(robot, t < timing.reaction ? faces[2] : t < timing.aftermath ? faces[4] : faces[5]);
        if (t >= timing.reaction && t < timing.aftermath) {
          const beat = Math.floor((t - timing.reaction) / .47);
          const stomp = Math.max(0, Math.sin((t - timing.reaction) * Math.PI / .47));
          robot.body.rotation.x = -.16;
          robot.limbs[0].leg.rotation.x = -.87 * stomp;
          for (const { arm, elbow } of robot.limbs) { arm.rotation.x = -.47; elbow.rotation.x = -1; }
          if (beat > show.stomp) {
            show.stomp = beat;
            if (beat % 2 === 0) { stomps++; chime('stomp'); }
          }
        } else robot.head.rotation.x = .24;
      }
    }
    if (show.time >= show.duration && (!show.trackPlaying || show.endingDance)) stop();
  }

  function endDance() {
    if (!current || current.epic || current.short || current.endingDance) return;
    current.endingDance = true;
    current.trackPlaying = false;
    current.duration = Math.min(current.duration, current.time + 0.9);
    current.musicDuration = Math.min(current.musicDuration, current.duration);
  }

  function stop() {
    if(!current)return;
    const show=current;
      for (const fragment of debris) releaseVisual(fragment.box.root);
      debris.length = 0;
      particles.length = 0;
      confetti.count = 0;
      concert.stop();
      for (const robot of show.short ? [show.actor] : robots) { resetPose(robot); setFace(robot, null); robot.state = 'IDLE'; }
      lighting.intensity = houseIntensity;
      lighting.color.copy(houseColor);
      banner.hidden = true;
      current = null;
  }

  function posePerformance(dt) {
    poseParticles();
    const show=current;
    if (!show || show.epic || show.short) return;
    const song=show.song ?? fallbackSong;
    const audioTime=mixer.donationTime(show);
    const elapsed=Math.max(0,show.time-(show.poseAt ?? 0));
    show.poseAt=show.time;
    show.beatTime=(show.beatTime ?? 0)+elapsed;
    if (audioTime!==null && elapsed>0) {
      const drift=audioTime-show.beatTime;
      show.beatTime+=THREE.MathUtils.clamp(drift,-elapsed*.65,elapsed*.65);
    }
    const beat=show.beatTime*song.bpm/60;
    const hasSignature=show.dance || !show.song || Object.hasOwn(settings.gifts.choreography,show.gift.giftId);
    const count=beat%8;
    const takeSpotlight=THREE.MathUtils.smoothstep(count,1,2.2)*(1-THREE.MathUtils.smoothstep(count,6,7.4));
    const finale=1-THREE.MathUtils.smoothstep(show.time,show.duration-1.45,show.duration-.53);
    for (const [index,robot] of show.performers.entries()) {
      resetPose(robot);
      const {section,pulse}=trackPose(robot,song,show.time,show.beatTime,show.duration,index);
      robot.state='DANCING';
      let mood=show.time<.55 ? 'O_O' : section===2 ? (index%2 ? ':P' : '>_<') : song.style==='kawaii'?'UwU':':D';
      const featured=hasSignature && index%2===Math.floor(beat/8)%2;
      if (featured && takeSpotlight>.035 && finale>.025) {
        const mix=takeSpotlight*finale;
        const signature=blendSignature(robot,show.beatTime-index*.038,show.routine,mix*.85);
        if (mix>.64) mood=signature;
        robot.body.position.y+=Math.max(0,pulse)*.043*mix;
      }
      setFace(robot,mood);
    }
    concert.update(beat,show.time,show.duration);
    if (!show.onStage && show.routine.tier>=2) {
      lighting.color.setHSL((show.time*.11)%1,.43,.87);
      lighting.intensity=houseIntensity+settings.graphics.lightEffects*(.29+Math.sin(beat*Math.PI)*.18);
    }
    animateRobotFaces(show.performers,dt,show.time,null,0);
    danceSmoothing.apply(dt);
    addCartoonMotion(show.performers,dt,show.time,beat);
    for (const robot of show.performers) keepFeetAboveFloor(robot);
    return danceSmoothing.restore;
  }

  function poseThanks() {
    const show=current;
    if (!show?.short) return;
    const robot=show.actor, time=show.time;
    const ease=THREE.MathUtils.smoothstep;
    const wave=ease(time,.32,.90)*(1-ease(time,3.15,4.02));
    const bow=ease(time,4.0,4.63)*(1-ease(time,5.0,5.72));
    resetPose(robot);
    robot.state='INTERACTING';
    const {arm,elbow}=robot.limbs[1];
    arm.rotation.x=-1.65*wave;
    arm.rotation.z=.28*wave;
    elbow.rotation.x=(-.67+Math.sin(time*10)*.26)*wave;
    robot.body.rotation.x=.27*bow;
    robot.head.rotation.x=.23*bow;
    setFace(robot,':D');
  }

  function diagnostics() {
    let clearance = Infinity;
    for (const fragment of debris) {
      rotatedBounds(fragment.box.root, bounds, fragment.collider);
      clearance = Math.min(clearance, bounds.y - bounds.ry - supportHeight(bounds, surfaces));
    }
    return { blasts, screams, stomps, fragments: debris.length, clearance: debris.length ? clearance : null };
  }

  return { start, step, stop, endDance, posePerformance, poseThanks, diagnostics, get current() { return current; },
    get looseCrates() { return debris.map(fragment=>fragment.box); } };
}
