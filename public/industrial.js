import { label } from './mode.js';
import * as THREE from '/vendor/three.module.js';
import { cube, buildRobot, buildAvatar, buildCrate, makePlate, releaseVisual, shadow } from './factory.js';
import { stageZ, entryZ, separation, advanceLane, rushRate } from './production.js';
import { trackZ, dockTrack, dockPoint } from './layout.js';
import { steel, shell, graphite, dark, yellow, green, metal, lightMaterial, pipe, joint, floorGlow, wallScreen, batchStatic } from './workshop.js';
import { settings } from './settings.js';
import { planPacking } from './packing.js';
import { makeInlet } from './infeed.js';
import { easeAction,pressStroke,springRelease } from './animation-curves.js';

const rubber = new THREE.MeshStandardMaterial({ color: '#25313c', roughness: .93 });
const rollers = new THREE.MeshStandardMaterial({ color: '#687581', metalness: .49, roughness: .53 });
const tape = new THREE.MeshStandardMaterial({ color: '#ca9954', roughness: .74 });
const paper = new THREE.MeshStandardMaterial({ color: '#d1ab7f', roughness: .85 });
const laser = new THREE.MeshBasicMaterial({ color: '#64ffb4', transparent: true, opacity: .38, depthWrite: false });
const roller = new THREE.CylinderGeometry(.108, .108, 1.42, 10);
const straightSlat = new THREE.BoxGeometry(1.36, .032, .073);
const slatTransform = new THREE.Matrix4();
const inletPoint = new THREE.Vector3(), inletDirection = new THREE.Vector3();
const textureLoader = new THREE.TextureLoader();
const stages = ['ENTRADA', 'FUNIL', 'PAPELÃO', 'EMPACOTAR', 'SELAGEM', 'IMPRESSÃO', 'INSPEÇÃO', 'EXPEDIÇÃO'];

function sign(parent, text, x, y, z, scale = 1, foreground, background) {
  const plate = makePlate(text, foreground, background);
  plate.position.set(x, y, z);
  plate.scale.setScalar(scale);
  parent.add(plate);
  return plate;
}

function belt(group, start, end, y, accent) {
  const length = end - start;
  const center = (start + end) / 2;
  shadow(group, 0, .013, center, 2.34, length + .55);
  cube(group, steel, 0, y - .22, center, 1.66, .31, length);
  cube(group, rubber, 0, y - .028, center, 1.44, .045, length);
  for (const side of [-1, 1]) {
    cube(group, shell, side * .79, y + .01, center, .105, .15, length);
    cube(group, dark, side * .8, y - .32, center, .13, .1, length);
    for (let z = start + .36; z < end; z += 2.55) {
      cube(group, steel, side * .64, (y - .25) / 2, z, .18, y - .25, .2);
      cube(group, graphite, side * .64, .055, z, .36, .1, .38);
      cube(group, yellow, side * .81, y - .08, z, .098, .1, .25);
    }
  }
  for (const z of [start + .13, end - .13]) {
    const wheel = new THREE.Mesh(roller, rollers);
    wheel.position.set(0, y - .135, z);
    wheel.rotation.z = Math.PI / 2;
    group.add(wheel);
    cube(group, dark, -.92, y - .22, z, .32, .32, .35);
    cube(group, accent, -1.1, y - .17, z, .034, .1, .14);
  }
  const count = Math.ceil(length / .24);
  const slats = new THREE.InstancedMesh(straightSlat, rollers, count);
  slats.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  slats.frustumCulled = false;
  group.add(slats);
  return offset => {
    for (let i = 0; i < count; i++) {
      slatTransform.makeTranslation(0, y + .004, start + (i * length / count + offset) % length);
      slats.setMatrixAt(i, slatTransform);
    }
    slats.instanceMatrix.needsUpdate = true;
  };
}

function curvedExit(group, spec, accent) {
  const count = 15;
  const slats = new THREE.InstancedMesh(straightSlat, rollers, count);
  slats.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  slats.frustumCulled = false;
  group.add(slats);
  const pivot = new THREE.Object3D();
  const yawAt = p => {
    const a = dockTrack(spec, Math.max(0, p - .014));
    const b = dockTrack(spec, Math.min(1, p + .014));
    return Math.atan2(b.x - a.x, b.z - a.z);
  };
  for (let i = 0; i < count; i++) {
    const p = (i + .5) / count;
    const point = dockTrack(spec, p);
    const yaw = yawAt(p);
    cube(group, dark, point.x, .626, point.z, 1.52, .25, .28).rotation.y = yaw;
    for (const s of [-1, 1]) {
      if (p > .61) continue;
      cube(group, shell, point.x + Math.cos(yaw) * s * .77, .825,
        point.z - Math.sin(yaw) * s * .77, .095, .135, .29).rotation.y = yaw;
    }
    if (i === 4 || i === 8) {
      for (const s of [-1, 1]) {
        const arrow = cube(group, accent, point.x + Math.cos(yaw) * .21 * s, .815,
          point.z - Math.sin(yaw) * .21 * s, .07, .016, .29);
        arrow.rotation.y = yaw + s * .66;
      }
    }
  }
  const end = dockTrack(spec, 1);
  cube(group, steel, end.x - spec.turn * .13, .54, end.z, 1.21, .46, 2.54);
  cube(group, rubber, end.x - spec.turn * .13, .767, end.z, 1.18, .03, 2.49);
  for (const s of [-1, 1]) {
    cube(group, shell, end.x - spec.turn * .13, .81, end.z + s * 1.22, 1.21, .14, .1);
    cube(group, yellow, end.x + spec.turn * .48, .762, end.z + s * .57, .1, .042, .23);
  }
  return offset => {
    for (let i = 0; i < count; i++) {
      const p = (i / count + offset) % 1;
      const point = dockTrack(spec, p);
      pivot.position.set(point.x, .785, point.z);
      pivot.rotation.y = yawAt(p);
      pivot.updateMatrix();
      slats.setMatrixAt(i, pivot.matrix);
    }
    slats.instanceMatrix.needsUpdate = true;
  };
}

function inletBelt(group, inlet, accent) {
  const { curve, length } = inlet;
  const count = Math.ceil(length/.21);
  const slats = new THREE.InstancedMesh(straightSlat,rollers,count);
  slats.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  slats.frustumCulled = false;
  group.add(slats);
  for (let i=0;i<count;i++) {
    const p=(i+.5)/count;
    curve.getPointAt(p,inletPoint);
    curve.getTangentAt(p,inletDirection);
    const {x,z}=inletPoint, angle=Math.atan2(inletDirection.x,inletDirection.z);
    cube(group,steel,x,2.48,z,1.61,.32,.29).rotation.y=angle;
    cube(group,rubber,x,2.672,z,1.45,.045,.275).rotation.y=angle;
    for (const side of [-1,1]) {
      cube(group,shell,x+Math.cos(angle)*side*.79,2.71,z-Math.sin(angle)*side*.79,.09,.15,.32).rotation.y=angle;
    }
    if (i%9===2) {
      cube(group,graphite,x,1.18,z,.31,2.37,.34);
      cube(group,accent,x,2.32,z,.57,.115,.36);
    }
  }
  return offset => {
    for (let i=0;i<count;i++) {
      const p=(i/count+offset/length)%1;
      curve.getPointAt(p,inletPoint);
      curve.getTangentAt(p,inletDirection);
      slatTransform.makeRotationY(Math.atan2(inletDirection.x,inletDirection.z)).setPosition(inletPoint.x,2.704,inletPoint.z);
      slats.setMatrixAt(i,slatTransform);
    }
    slats.instanceMatrix.needsUpdate=true;
  };
}

function placeOnFeed(lane, job) {
  const { z, root } = job;
  if (z < stageZ[0]) {
    const p = lane.inlet.progress(z);
    lane.inlet.curve.getPointAt(p,inletPoint);
    lane.inlet.curve.getTangentAt(p,inletDirection);
    root.position.x = inletPoint.x;
    root.position.z = inletPoint.z;
    root.rotation.y = Math.atan2(inletDirection.x,inletDirection.z);
  } else {
    root.position.x=0;
    root.position.z=trackZ(z);
    root.rotation.y=0;
  }
}

let nozzleGeometry;
const lipGeometry = new THREE.TorusGeometry(1.015, .064, 8, 36);
const steelInside = steel.clone();
steelInside.side = THREE.DoubleSide;
const shaft = new THREE.Vector3();

function funnel(group, accent, color) {
  cube(group, graphite, 0, .195, 0, 2.36, .39, 1.83);
  cube(group, yellow, 0, .42, .86, 2.26, .14, .12);
  nozzleGeometry ??= new THREE.CylinderGeometry(1.01, .44, 1.5, settings.graphics.geometry === 'low' ? 16 : 28, 1, true, .46, Math.PI * 2 - .92);
  const bin = new THREE.Mesh(nozzleGeometry, steelInside);
  bin.position.set(0, 2.02, 0);
  group.add(bin);
  const lip = new THREE.Mesh(lipGeometry, accent);
  lip.position.set(0, 2.79, 0);
  lip.rotation.x = -Math.PI / 2;
  group.add(lip);
  for (const side of [-1, 1]) {
    cube(group, shell, side * .68, 1.24, 0, .24, 1.63, .49);
    cube(group, yellow, side * 1.07, .91, .37, .08, .15, 1.07);
  }
  floorGlow(group, 0, 0, 3.8, 2.9, color);
}

function mechanicalArm(group, accent, housing, style) {
  const baseX = .96, baseY = 1.29;
  const z = -.28;
  cube(group, housing, baseX, .54, z, .74, 1.08, .69);
  const armMaterial = style === 'classic' ? yellow : housing;
  cube(group, accent, baseX, 1.12, z, .73, .10, .68);
  const shoulder = new THREE.Group();
  shoulder.position.set(baseX, baseY, z);
  group.add(shoulder);
  const elbow = new THREE.Group();
  elbow.position.x = .79;
  shoulder.add(elbow);
  joint(shoulder, dark, 0, 0, 0, .23);
  joint(elbow, dark, 0, 0, 0, .195);
  const profile = { classic: [.25, .22], tech: [.155, .14], workshop: [.2, .16], experimental: [.31, .12] }[style];
  cube(shoulder, armMaterial, .395, 0, 0, .8, profile[0], .24);
  cube(elbow, armMaterial, .395, 0, 0, .8, profile[1], .2);
  if (style === 'tech' || style === 'experimental') {
    cube(shoulder, accent, .4, .02, .129, .54, .038, .02);
    cube(elbow, accent, .36, .02, .109, .45, .036, .02);
  }
  joint(elbow, steel, .79, 0, 0, .125);
  for (const s of [-1, 1]) cube(elbow, dark, .9, s * .102, 0, .23, .064, .16);
  const length = .79;
  return {
    shoulder,
    target(x, y) {
      const dx = x - baseX, dy = y - baseY;
      const angle = Math.acos(THREE.MathUtils.clamp((dx * dx + dy * dy - 2 * length * length) / (2 * length * length), -.98, .98));
      shoulder.rotation.z = Math.atan2(dy, dx) - Math.atan2(length * Math.sin(angle), length + length * Math.cos(angle));
      elbow.rotation.z = angle;
    }
  };
}

function mechanism(group, style, housing, accent) {
  const height = style === 'experimental' ? 1.04 : 1.55;
  cube(group, housing, -.99, height / 2, -.38, .34, height, .55);
  if (style === 'classic') {
    const gear = joint(group, steel, -1.16, .96, -.04, .235);
    gear.scale.z = .069;
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      cube(group, yellow, -1.16 + Math.cos(angle) * .22, .96 + Math.sin(angle) * .22, .013, .13, .082, .06).rotation.z = angle;
    }
  } else if (style === 'workshop') {
    for (const z of [-.48, -.26]) {
      pipe(group, housing, new THREE.Vector3(-1.2, .27, z), new THREE.Vector3(-1.2, 1.35, z), .095);
      pipe(group, steel, new THREE.Vector3(-1.2, 1.28, z), new THREE.Vector3(-1.2, 1.76, z), .048);
    }
  } else if (style === 'tech') {
    cube(group, dark, -.98, 1.32, -.086, .29, .28, .037);
    cube(group, accent, -.98, 1.34, -.061, .23, .064, .012);
  } else {
    for (let i = 0; i < 3; i++) cube(group, accent, -1.12 + i * .11, .91, -.093, .065, .14 - i * .025, .025);
  }
}

function station(parent, index, accent, theme, housing) {
  const group = new THREE.Group();
  group.position.z = trackZ(stageZ[index]);
  parent.add(group);
  const head = new THREE.Group();
  group.add(head);
  const y = index === 0 ? 4.92 : 2.39;
  const status = joint(group, green, -.91, index < 2 ? 3.35 : 2.61, .32, .10);
  status.visible = false;
  const standby = joint(group, lightMaterial('#ffb85f'), -.91, index < 2 ? 3.17 : 2.43, .32, .058);
  let scanner;
  let arm;
  let spool;
  shadow(group, 0, .014, 0, 2.96, 1.92);
  if (index === 0) {
    for (const s of [-1, 1]) cube(group, graphite, s * .9, 2.43, -.17, .19, 4.86, .25);
    cube(group, steel, 0, 4.91, -.17, 2.08, .3, .43);
    cube(group, accent, 0, 4.88, .061, 1.35, .093, .025);
  } else if (index === 1) {
    funnel(group, accent, theme.accent);
  } else if (index === 2) {
    cube(group, housing, -.95, .73, 0, .54, 1.44, 1.25);
    cube(group, shell, -.95, 1.5, 0, .62, .13, 1.25);
    for (let i = 0; i < 5; i++) cube(group, paper, -.95, 1.61 + i * .064, 0, .56, .045, .93);
    cube(group, yellow, -.95, 2.02, -.18, .61, .12, .86);
    cube(head, steel, -.78, .05, .05, .42, .15, .5);
  } else if (index === 3) {
    arm = mechanicalArm(group, accent, housing, theme.style);
    arm.target(.48, 2.58);
    cube(group, housing, -.87, 1.39, .24, .29, 2.3, .33);
    cube(group, housing, -.44, 2.47, .24, 1.11, .28, .43);
    pipe(group, shell, new THREE.Vector3(-.04, 2.01, .24), new THREE.Vector3(-.04, 2.42, .24), .135);
    cube(head, accent, -.16, -.01, .473, .28, .072, .02);
  } else if (index === 4) {
    for (const s of [-1, 1]) cube(group, graphite, s * .96, 1.21, -.21, .27, 2.42, .42);
    cube(group, housing, 0, 2.52, -.21, 2.22, .27, .46);
    spool = new THREE.Group();
    spool.position.set(-.64,2.61,.14);
    group.add(spool);
    const reel = joint(spool, yellow, 0,0,0, .26);
    reel.scale.z = .099;
    joint(spool, graphite, 0,0,.084, .102).scale.z = .043;
    for (let i=0;i<5;i++) {
      const angle=i*Math.PI*2/5;
      cube(spool,graphite,Math.cos(angle)*.177,Math.sin(angle)*.177,.102,.057,.079,.025).rotation.z=angle;
    }
    cube(head, steel, 0, .11, 0, .14, .74, .18);
    cube(head, yellow, 0, -.17, .03, .71, .16, .57);
    cube(head, tape, 0, -.27, .21, .16, .12, .29);
  } else if (index === 5) {
    cube(group, steel, -.96, 1.23, -.07, .37, 2.46, .99);
    cube(group, graphite, -.32, 2.38, -.14, 1.61, .49, .8);
    cube(group, housing, -.34, 2.65, -.14, 1.55, .13, .8);
    cube(group, dark, -.26, 2.39, .277, 1.07, .19, .032);
    for (let i = 0; i < 7; i++) cube(group, accent, -.58 + i * .105, 2.39, .298, .033, .104, .012);
    cube(head, shell, 0, -.02, 0, .62, .12, .52);
  } else if (index === 6) {
    for (const s of [-1, 1]) {
      cube(group, graphite, s * .92, 1.25, -.05, .32, 2.5, .68);
      cube(group, lightMaterial('#52b58a'), s * .77, 1.55, .29, .04, 1.46, .033);
    }
    cube(group, housing, 0, 2.63, -.05, 2.19, .28, .72);
    cube(group, dark, 0, 2.67, .322, .59, .23, .035);
    cube(group, green, -.095, 2.65, .347, .054, .11, .02).rotation.z = .72;
    cube(group, green, .04, 2.69, .347, .055, .23, .02).rotation.z = -.78;
    cube(head, green, 0, .01, 0, 1.26, .053, .14);
    scanner = cube(head, laser, 0, -.41, 0, 1.17, .82, .026);
    scanner.visible = false;
  } else {
    for (const s of [-1, 1]) {
      cube(group, yellow, s * .93, .47, -.12, .21, .93, .2);
      cube(group, graphite, s * .93, 1.06, -.12, .27, .26, .24);
      cube(group, accent, s * .93, 1.06, .009, .11, .08, .016);
    }
  }
  if (index === 2 || index === 4 || index === 6) mechanism(group, theme.style, housing, accent);
  const labelY = index === 0 ? 5.06 : index === 1 ? 3.22 : index === 7 ? 1.33 : 2.91;
  const plate = sign(group, label(stages[index]), 0, labelY, index === 1 ? -.63 : .39, 1.14, '#f0f9ff', '#263341');
  plate.rotation.x = -.65;
  if (index>=2 && index<=6) {
    const panelX=index===3 ? -.89 : -.97;
    cube(group,graphite,panelX,.65,.54,.32,.27,.044);
    for (let slot=0;slot<3;slot++) {
      cube(group,shell,panelX,.58+slot*.066,.568,.23,.027,.017);
    }
    cube(group,accent,panelX,.836,.54,.26,.041,.039);
  }
  head.position.y = y;
  if (index === 3) head.visible = false;
  return { head, status, standby, y, arm, scanner, spool, dispenser: index === 3 };
}

export function createLane(scene, spec, index) {
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);
  group.rotation.y = spec.yaw;
  scene.add(group);
  const theme = settings.factory.lines[index];
  const accent = lightMaterial(theme.accent);
  const housing = metal(theme.housing, theme.style === 'workshop' ? .42 : .3, theme.style === 'tech' ? .36 : .64);
  const inlet = makeInlet(index);
  const feeds = [inletBelt(group,inlet,accent),belt(group,trackZ(-15),trackZ(-12)-.57,2.7,accent),
    belt(group, trackZ(-12) - .49, trackZ(6) + .06, .78, accent)];
  const turn = curvedExit(group, spec, accent);
  const stations = stageZ.map((_, i) => station(group, i, accent, theme, housing));
  const robot = buildRobot(group, ['oleo','mimi','bolt','glitch'][index]);
  const operatorStage = [2, 3, 6, 5][index];
  robot.group.position.set(spec.turn * 2.15, 0, trackZ(stageZ[operatorStage]));
  robot.group.rotation.y = -spec.turn * .76;
  robot.group.scale.setScalar(.83 * robot.profile.size);
  const badge = wallScreen(group, -spec.turn * 2.72, 1.06, -6.83, 2.69, .78, theme.accent, (ctx, w, h) => {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f3fcff'; ctx.font = '850 89px system-ui';
    ctx.fillText(label('LINHA 0') + (index + 1), w / 2, 137);
    ctx.fillStyle = theme.accent; ctx.font = '700 44px system-ui';
    ctx.fillText(label(spec.role)+' · '+inlet.shape, w / 2, 218);
  });
  badge.rotation.order = 'YXZ';
  badge.rotation.y = -spec.yaw;
  badge.rotation.x = -.62;
  for (const u of [-8.3, -5.8, -3.3, -.8, 1.7]) {
    pipe(group, yellow, shaft.set(-spec.turn * 1.32, .25, u), new THREE.Vector3(-spec.turn * 1.32, .25, u + 2.48), .065);
  }
  const moving = new Set([robot.group]);
  for (const station of stations) {
    moving.add(station.head);
    moving.add(station.status);
    moving.add(station.standby);
    if (station.spool) moving.add(station.spool);
    if (station.arm) moving.add(station.arm.shoulder);
  }
  batchStatic(group, moving);
  for (const update of [...feeds, turn]) update(0);
  return { spec, theme, group, index, inlet, input: [], belt: [], output: [], stations, robot, operatorStage,
    speed: settings.factory.beltSpeed, offsets: [0,0,0], travel: [0,0,0], turnOffset: 0, feeds, turn, completed: 0, pickup: slot => dockPoint(spec, slot) };
}

function addProfile(job) {
  const url = job.person.avatar;
  if (!url || !url.startsWith('/api/avatar/') || job.profileLoading) return;
  job.profileLoading=true;
  textureLoader.load(url, texture => {
    if (!job.crate.group.parent) { texture.dispose(); return; }
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture });
    const photos = new THREE.Group();
    photos.visible=job.stage>=6;
    const geometry = new THREE.PlaneGeometry(.48, .48);
    for (const side of [-1, 1]) {
      const photo = new THREE.Mesh(geometry, material);
      photo.position.set(side * .505, .39, 0);
      photo.rotation.y = side * Math.PI / 2;
      photos.add(photo);
    }
    const front = new THREE.Mesh(geometry, material);
    front.scale.setScalar(.55);
    front.position.set(0, .195, .505);
    photos.add(front);
    photos.userData.dispose = () => { geometry.dispose(); material.dispose(); texture.dispose(); };
    job.photos=photos;
    job.crate.group.add(photos);
  }, undefined, () => { job.profileLoading=false; });
}

export function priceTag(job) {
  job.valuePlate && releaseVisual(job.valuePlate);
  const count = job.person.giftCount || 0;
  const tier = count >= 1000 ? 3 : count >= 100 ? 2 : count > 0 ? 1 : 0;
  const colors = ['#9bb3bc', '#6bdba8', '#b3aaff', '#ffce60'];
  job.valuePlate = sign(job.crate.group, ['📦', '⭐', '💎', '👑'][tier] + ' ' + count * 10 + ' PTS',
    0, .66, .508, .64, colors[tier], '#162733');
  job.valuePlate.visible = !job.frontHidden;
}

export function insertJob(lane, serial) {
  if (lane.broken || !lane.input.length || lane.belt.length >= settings.factory.beltCapacity || lane.belt.at(-1)?.z < entryZ + separation) return null;
  const person = lane.input.shift();
  const root = new THREE.Group();
  root.position.set(0, 2.73, trackZ(entryZ));
  lane.group.add(root);
  const avatar = buildAvatar(person, serial);
  const crate = buildCrate(person, 'follow', true, serial);
  crate.fold(1);
  const crateYaw = crate.group.rotation.y;
  crate.group.visible = false;
  root.add(avatar.group, crate.group);
  const identity = sign(avatar.group, person.handle ? '@' + person.handle.replace(/^@/, '') : person.name, 0, 2.04, .18, 1.4);
  const incident = settings.factory.incidentsEnabled && Math.random() < settings.factory.incidentChance
    ? (lane.theme.style === 'workshop' || Math.random() < .48 ? 'seal' : 'scan') : null;
  const job = { person, serial, root, avatar, identity, crate, crateYaw, lane, stage: 0, elapsed: 0, z: entryZ, fill: planPacking(settings.packing), incident };
  if (person.live) addProfile(job);
  placeOnFeed(lane,job);
  lane.belt.push(job);
  return job;
}

function processStation(job, p, clock) {
  const { stage, lane, root, avatar, crate } = job;
  const station = lane.stations[stage];
  station.status.visible = true;
  if (stage === 0) avatar.pose(clock, 0);
  if (stage === 1) {
    root.position.y = 2.73 - 1.93 * p * p;
    avatar.group.rotation.x = Math.sin(p * Math.PI) * .54;
    avatar.group.rotation.z = springRelease(p)*.14;
  }
  if (stage === 2) {
    avatar.group.rotation.x = 0;
    avatar.group.rotation.z = 0;
    avatar.pose(clock, .45 * p);
    avatar.group.position.y = 1.12 * p;
    crate.group.visible = true;
    crate.group.position.set(0, -.18 * (1 - p), 0);
    crate.fold(1 - p);
    station.head.position.y = station.y - .57 * pressStroke(p);
  }
  if (stage === 3) {
    const pack = Math.min(1, job.elapsed / job.workSeconds);
    avatar.pose(clock, .45 + .55 * pack);
    avatar.group.position.y = 1.12 - 1.04 * easeAction(pack)+.12*springRelease(pack);
    avatar.group.rotation.z=.19*springRelease(pack);
    const reach = THREE.MathUtils.smoothstep(pack, 0, .48);
    const lower = THREE.MathUtils.smoothstep(pack, .4, 1);
    station.arm.target(.46 - .41 * reach, 2.61 - .99 * lower);
    if (pack > .48) job.identity.visible = false;
    if (job.fill && pack === 1) {
      job.fill.progress = Math.min(1, Math.max(0, (job.elapsed - job.workSeconds) / job.fill.seconds));
      station.head.visible = job.fill.progress < 1;
    }
  }
  if (stage === 4) {
    const retry = job.incident === 'seal';
    if (retry && p > .5 && !job.reported) { job.reported = true; lane.incidentAt = clock; }
    const closure = retry && p < .62 ? .72 * Math.sin(p / .62 * Math.PI * .83) : p;
    crate.fold(closure);
    if (p === 1) {
      crate.compact();
      releaseVisual(avatar.group);
      job.avatar = null;
      if (job.fill) {
        job.fill.count = job.fill.pieces.length;
        job.fill.pieces = null;
      }
    }
    const pulses = retry ? pressStroke(p*2%1) : pressStroke(p);
    const vibration = lane.theme.style === 'workshop' ? Math.sin(clock * 53) * .026 : 0;
    station.head.position.y = station.y - .48 * pulses + vibration;
    station.head.position.z = -.34 + p * .68;
  }
  if (stage === 5) {
    station.head.position.y = station.y - .57 * pressStroke(p);
    if (p === 1) {
      crate.identify();
      if (job.photos) job.photos.visible=true;
      addProfile(job);
    }
  }
  if (stage === 6) {
    const retry = job.incident === 'scan';
    if (retry && p > .52 && !job.reported) { job.reported = true; lane.incidentAt = clock; }
    station.scanner.visible = true;
    station.head.position.y = station.y - .45 * pressStroke(p);
    station.head.position.z = -.45 + (retry ? 1 - Math.abs(p * 4 % 2 - 1) : p) * .9;
    crate.group.rotation.y = job.crateYaw + (p === 1 ? 0 : Math.sin(p * Math.PI) * .024);
    if (p === 1) { job.priced = true; priceTag(job); }
  }
}

export const dockTime = .91;

export function runLane(lane, dt, clock) {
  if (lane.broken) return;
  for (const station of lane.stations) {
    station.status.visible = false;
    station.head.position.set(0, station.y, 0);
    if (station.scanner) station.scanner.visible = false;
    if (station.dispenser) station.head.visible = false;
  }
  const config = settings.factory;
  lane.workRate=THREE.MathUtils.damp(lane.workRate ?? 1,rushRate(lane,config),3,dt);
  const speed = config.beltSpeed * (lane.output.length >= config.outputCapacity ? config.blockedMultiplier : lane.workRate);
  lane.speed = THREE.MathUtils.damp(lane.speed, speed, 2, dt);
  lane.exitBusy = lane.output.some(dock => dock.time < dockTime);
  const travel = lane.travel;
  travel.fill(0);
  advanceLane(lane, dt, (job, p) => processStation(job, p, clock), job => {
    placeOnFeed(lane,job);
    lane.belt.shift();
    const slot = lane.output.some(item => item.slot === -1) ? 1 : -1;
    lane.output.push({ job, slot, time: 0 });
    lane.completed++;
  },(from,to)=>{
    travel[0]=Math.max(travel[0],lane.inlet.length*(lane.inlet.progress(to)-lane.inlet.progress(from)));
    travel[1]=Math.max(travel[1],trackZ(Math.max(0,Math.min(-12,to)-Math.max(-15,from))));
    travel[2]=Math.max(travel[2],trackZ(Math.max(0,to-Math.max(-12,from))));
  });
  if (!lane.stations[3].status.visible) lane.stations[3].arm.target(.48, 2.58);
  for (const job of lane.belt) placeOnFeed(lane,job);
  let turnTravel = 0;
  for (const dock of lane.output) {
    if (dock.reserved || dock.time >= dockTime) continue;
    const before = dock.time;
    dock.time = Math.min(dockTime, dock.time + dt*lane.workRate);
    const p = dock.time / dockTime;
    const point = dockTrack(lane.spec, p, dock.slot);
    dock.job.root.position.set(point.x, .8, point.z);
    dock.job.root.rotation.y = lane.spec.turn * Math.PI / 2 * p * (2 - p);
    turnTravel = Math.max(turnTravel,(dock.time-before)/dockTime);
  }
  for (let i=0;i<travel.length;i++) {
    if (travel[i] > 0) {
      lane.offsets[i] += travel[i];
      lane.feedDirty = (lane.feedDirty || 0) | (1<<i);
    }
  }
  if (turnTravel > 0) {
    lane.turnOffset += turnTravel;
    lane.turnDirty = true;
  }
}

export function updateConveyors(lane) {
  if (lane.feedDirty) {
    for (const [index,update] of lane.feeds.entries()) if (lane.feedDirty & (1<<index)) update(lane.offsets[index]);
    lane.feedDirty = 0;
  }
  if (lane.turnDirty) {
    lane.turn(lane.turnOffset);
    lane.turnDirty = false;
  }
}

export function animateStationHardware(lane,dt,time,productionRunning) {
  const running=productionRunning && !lane.broken;
  for (const [i,station] of lane.stations.entries()) {
    const active=station.status.visible && running;
    const phase=(time+lane.index*.83+i*.26)%4.2;
    station.standby.visible=lane.broken ? phase%1<.48 : !active && phase>3.65;
    if (station.spool && active) station.spool.rotation.z-=dt*7*(lane.workRate ?? 1);
  }
  if (!running || lane.stations[3].status.visible) return;
  const phase=(time+lane.index*2.17)%8.2;
  const step=THREE.MathUtils.smootherstep;
  const reset=step(phase,.8,1.7)*(1-step(phase,3.7,4.65));
  lane.stations[3].arm.target(.48-.34*reset,2.58-.42*reset+.045*Math.sin(phase*7)*reset);
}
