import * as THREE from '/vendor/three.module.js';
import { RoundedBoxGeometry } from '/vendor/RoundedBoxGeometry.js';
import { settings } from './settings.js';
import { cast } from './chaos-catalog.js';

export const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const material = (color, metalness = .13, roughness = .66) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });

const palette = {
  steel: material('#749298', .55, .4),
  teal: material('#3a9994', .35),
  gold: material('#e6b556', .25),
  cardboard: material('#bf8753', .06, .88),
  tape: material('#815639', .03, .82),
  shell: material('#e8eef0', .26, .36),
  panel: material('#14232c', .29, .38),
  black: material('#233138', .2),
  light: new THREE.MeshBasicMaterial({ color: '#94f6ff' }),
  amber: new THREE.MeshBasicMaterial({ color: '#ffce79' }),
  ink: new THREE.MeshBasicMaterial({ color: '#30283a' })
};

const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
let sphereGeometry;
const cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 20);
const ringGeometry = new THREE.RingGeometry(.69, 1, 32);
const visorReflection = new THREE.MeshBasicMaterial({ color: '#a8dbe5' });
const visorGlass = material('#162b3c',.18,.26);
const lightAlloy=material('#ddebf2',.36,.31);
const robotAlloy = material('#9aaebc', .43, .46);
const robotRubber = material('#222c3f', .19, .6);
let roundedGeometry;

export function cube(parent, material, x, y, z, sx, sy, sz) {
  return block(boxGeometry, parent, material, x, y, z, sx, sy, sz);
}

function rounded(parent, material, x, y, z, sx, sy, sz) {
  roundedGeometry ??= new RoundedBoxGeometry(1, 1, 1, settings.graphics.geometry === 'low' ? 1 : 2, .079);
  return block(roundedGeometry, parent, material, x, y, z, sx, sy, sz);
}

function block(geometry, parent, material, x, y, z, sx, sy, sz) {
  const mesh = new THREE.Mesh(geometry, renderMaterial(material));
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

const cheapMaterials = new WeakMap();
function renderMaterial(material) {
  if (settings.graphics.materials !== 'low' || !material.isMeshStandardMaterial) return material;
  if (!cheapMaterials.has(material)) {
    cheapMaterials.set(material, new THREE.MeshLambertMaterial({ color: material.color, map: material.map }));
  }
  return cheapMaterials.get(material);
}

function ball(parent, material, x, y, z, sx, sy = sx, sz = sx) {
  const segments = settings.graphics.geometry === 'low' ? [12, 8] : [20, 14];
  sphereGeometry ??= new THREE.SphereGeometry(1, ...segments);
  const mesh = new THREE.Mesh(sphereGeometry, renderMaterial(material));
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

export function drum(parent, material, x, y, z, radius, height) {
  const mesh = new THREE.Mesh(cylinderGeometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(radius, height, radius);
  parent.add(mesh);
  return mesh;
}

function pivot(parent, x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

export function batchStatic(root, excluded = new Set()) {
  const buckets = new Map();
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  function visit(node) {
    if (excluded.has(node) || node.isInstancedMesh) return;
    if (node.isMesh && !Array.isArray(node.material) && !node.material.transparent && !node.material.map) {
      const key = node.geometry.id + ':' + node.material.id;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(node);
    }
    for (const child of node.children) visit(child);
  }
  visit(root);
  const transform = new THREE.Matrix4();
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const { geometry, material } = meshes[0];
    const batch = new THREE.InstancedMesh(geometry, material, meshes.length);
    for (const [index, mesh] of meshes.entries()) {
      transform.multiplyMatrices(inverse, mesh.matrixWorld);
      batch.setMatrixAt(index, transform);
      mesh.removeFromParent();
    }
    batch.computeBoundingSphere();
    root.add(batch);
  }
}

const shadowCanvas = document.createElement('canvas');
shadowCanvas.width = shadowCanvas.height = 64;
const shadowCtx = shadowCanvas.getContext('2d');
const shade = shadowCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
shade.addColorStop(0, '#091720bc');
shade.addColorStop(.47, '#0917207a');
shade.addColorStop(1, '#09172000');
shadowCtx.fillStyle = shade;
shadowCtx.fillRect(0, 0, 64, 64);
const shadowMaterial = new THREE.MeshBasicMaterial({
  map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false
});
const shadowGeometry = new THREE.PlaneGeometry(1, 1);
export function shadow(parent, x, y, z, sx, sz) {
  if (settings.graphics.shadows === 'off') return null;
  const mesh = new THREE.Mesh(shadowGeometry, shadowMaterial);
  mesh.position.set(x, y, z);
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.set(sx, sz, 1);
  parent.add(mesh);
  return mesh;
}

export function makePlate(text, foreground = '#243840', background = '#faf0d7', fontSize = 70) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 122;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 512, 122);
  ctx.fillStyle = '#b68c52';
  ctx.fillRect(0, 0, 16, 122);
  ctx.fillStyle = foreground;
  ctx.font = '700 ' + fontSize + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = [...text];
  ctx.fillText(chars.length > 26 ? chars.slice(0, 25).join('') + '…' : text, 264, 64, 466);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const face = new THREE.MeshBasicMaterial({ map: texture });
  const plate = new THREE.Group();
  cube(plate, palette.tape, 0, 0, 0, .93, .23, .032);
  const print = new THREE.Mesh(new THREE.PlaneGeometry(.892, .212), face);
  print.position.z = .017;
  plate.add(print);
  plate.userData.dispose = () => { print.geometry.dispose(); face.dispose(); texture.dispose(); };
  return plate;
}

const pastelCardboard = ['#ecbfcf','#a4dcd0','#b9caef','#f1d6ac','#ccbee9','#c7dfad']
  .map(color => material(color,.06,.88));
export function buildCrate(person, kind, deferIdentification = false, serial = 0) {
  const group = new THREE.Group();
  const m = kind === 'gift' ? palette.gold : pastelCardboard[serial % pastelCardboard.length];
  group.rotation.y = (Math.random() * 2 - 1) * Math.PI / 60;
  const openShell = new THREE.Group();
  group.add(openShell);
  cube(openShell, m, 0, .045, 0, 1, .09, 1);
  for (const s of [-1, 1]) {
    cube(openShell, m, s * .465, .385, 0, .07, .59, 1);
    cube(openShell, m, 0, .385, s * .465, .86, .59, .07);
  }
  const flaps = [-1, 1].map(s => {
    const hinge = pivot(openShell, s * .5, .703, 0);
    cube(hinge, m, -s * .249, 0, 0, .497, .06, 1);
    return hinge;
  });
  const seal = cube(group, palette.tape, 0, .739, 0, .14, .017, 1.014);
  let solid;
  if (person) {
    const label = String(person.handle ? '@' + person.handle.replace(/^@/, '') : person.name);
    const plate = makePlate(label);
    plate.position.set(0, .405, .51);
    seal.userData.plate = plate;
    group.add(plate);
  } else {
    cube(group, palette.tape, -.25, .35, .506, .26, .1, .018);
  }

  return {
    group,
    fold(progress) {
      const openAngle = (1 - progress) * 1.7;
      flaps[0].rotation.z = openAngle;
      flaps[1].rotation.z = -openAngle;
      seal.visible = progress === 1;
      if (seal.userData.plate) seal.userData.plate.visible = seal.visible && !deferIdentification;
    },
    identify() {
      deferIdentification = false;
      if (seal.userData.plate) seal.userData.plate.visible = seal.visible;
    },
    compact() {
      openShell.removeFromParent();
      solid = cube(group, m, 0, .366, 0, 1, .732, 1);
    },
    get storedParts() { return [solid, seal]; },
    get identity() { return seal.userData.plate; }
  };
}

function hash(value) {
  let seed = 2166136261;
  for (const char of String(value)) seed = Math.imul(seed ^ char.codePointAt(0), 16777619);
  return seed >>> 0;
}

export function buildAvatar(person, serial) {
  // Só o catálogo de teste fornece uma silhueta; seguidores reais mantêm aparência aleatória.
  const seed = hash(serial + ':' + person.id);
  const pick = (list, trait) => list[hash(seed + ':' + trait) % list.length];
  const feminine = person.avatarStyle ? person.avatarStyle === 'feminine' : pick([true, false], 'silhouette');
  const skin = material(pick(['#f2ceb1', '#d69b72', '#915e44', '#b47752', '#684233', '#efb3a2'], 'skin'));
  const hair = material(pick(['#302631', '#743e2e', '#d3a453', '#593e7e', '#244944', '#472d27'], 'hair'));
  const top = material(pick(['#f08e67', '#9b8edb', '#81c8b3', '#f2c261', '#6f9fd5', '#d57b9b'], 'top'));
  const pants = material(pick(['#35496e', '#543c65', '#385762', '#815449', '#51623f'], 'pants'));
  const outfit = pick(['jacket', 'overalls', 'tunic', 'shirt'], 'outfit');
  const hairStyle = pick(person.avatarStyle ? feminine ? ['waves', 'bun', 'long'] : ['crop', 'waves', 'part'] :
    ['crop', 'waves', 'bun', 'long', 'part'], 'hairStyle');
  const expression = pick(['smile', 'wink', 'surprise', 'calm'], 'expression');
  const avatar = new THREE.Group();
  const height = pick([.92, 1, 1.09], 'height');
  avatar.scale.setScalar(height);
  avatar.userData.dispose = () => [skin, hair, top, pants].forEach(m => {
    cheapMaterials.get(m)?.dispose();
    m.dispose();
  });
  shadow(avatar, 0, .007, 0, .92, .92);
  cube(avatar, top, 0, .91, 0, feminine ? .47 : .55, .57, .34);
  if (outfit === 'overalls') {
    cube(avatar, pants, 0, .8, .18, .38, .31, .036);
    for (const s of [-1, 1]) cube(avatar, pants, s * .155, 1.03, .181, .065, .22, .035);
  }
  if (outfit === 'jacket') {
    cube(avatar, palette.shell, 0, .94, .183, .18, .46, .028);
    for (const s of [-1, 1]) cube(avatar, pants, s * .14, .8, .185, .086, .075, .04);
  }
  if (outfit === 'tunic') cube(avatar, top, 0, .64, 0, .56, .23, .38);
  if (outfit === 'shirt') cube(avatar, palette.shell, .12, 1.015, .183, .12, .085, .026);

  const limbs = [-1, 1].map(s => {
    const leg = pivot(avatar, s * .128, .63, 0);
    cube(leg, pants, 0, -.24, 0, .18, .45, .22);
    cube(leg, palette.shell, 0, -.54, .06, .21, .16, .31);
    const arm = pivot(avatar, s * (feminine ? .295 : .33), 1.12, 0);
    cube(arm, top, 0, -.09, 0, .13, .21, .19);
    cube(arm, skin, 0, -.27, 0, .103, .18, .13);
    return { s, leg, arm };
  });
  const head = pivot(avatar, 0, 1.42, 0);
  ball(head, skin, 0, 0, 0, .273, .274, .255);
  ball(head, hair, 0, .14, -.052, .283, .184, .249);
  if (hairStyle === 'bun') ball(head, hair, 0, .28, -.14, .155);
  if (hairStyle === 'long') ball(head, hair, 0, -.073, -.17, .269, .32, .132);
  if (hairStyle === 'waves') {
    for (let i = -2; i <= 2; i++) ball(head, hair, i * .097, .18, .06, .108);
  }
  if (hairStyle === 'part') ball(head, hair, -.115, .12, .15, .15, .11, .094).rotation.z = -.42;
  for (const s of [-1, 1]) {
    const wink = expression === 'wink' && s > 0;
    ball(head, palette.ink, s * .092, .018, .239, wink ? .049 : .031, wink ? .011 : .039, .017);
    if (feminine) ball(head, palette.gold, s * .246, -.082, .04, .028);
    if (expression === 'smile') ball(head, top, s * .137, -.065, .218, .042, .021, .013);
  }
  const mouth = ball(head, palette.ink, 0, -.092, .243, .058, .018, .014);
  if (expression === 'surprise') mouth.scale.set(.032, .039, .014);
  if (expression === 'smile') {
    for (const s of [-1, 1]) ball(head, palette.ink, s * .042, -.083, .243, .022, .01, .014).rotation.z = s * .37;
  }
  {
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
    const context=canvas.getContext('2d');context.fillStyle='#e8f2f4';context.fillRect(0,0,128,128);
    context.fillStyle='#213744';context.textAlign='center';context.font='bold 68px sans-serif';
    context.fillText(String(person.name || person.handle || '?').replace(/^@/,'').slice(0,1).toUpperCase(),64,88);
    const placeholder=new THREE.CanvasTexture(canvas);placeholder.colorSpace=THREE.SRGBColorSpace;
    const print=new THREE.Mesh(new THREE.PlaneGeometry(.29,.29),new THREE.MeshBasicMaterial({map:placeholder}));
    print.name='Foto na camiseta';print.position.set(0,.94,.225);avatar.add(print);
    let alive=true;
    const dispose=avatar.userData.dispose;
    avatar.userData.dispose=()=>{alive=false;print?.geometry.dispose();print?.material.map?.dispose();print?.material.dispose();dispose();};
    if(person.avatar?.startsWith('/api/avatar/'))new THREE.TextureLoader().load(person.avatar,texture=>{
      if(!alive){texture.dispose();return;}
      texture.colorSpace=THREE.SRGBColorSpace;
      print.material.map.dispose();print.material.map=texture;print.material.needsUpdate=true;
    });
  }

  return {
    group: avatar,head,mouth,limbs,hairColor: "#" + hair.color.getHexString(),
    pose(clock, crouch) {
      const size=height*(1-.69*crouch);
      const bob=Math.sin(clock*8.5)**2*(1-crouch);
      avatar.scale.set(size*(1-bob*.025),size*(1+bob*.055),size*(1-bob*.025));
      head.rotation.y = Math.sin(clock * 2.8) * .17;
      head.rotation.z = Math.sin(clock*4.25+.32)*.083*(1-crouch);
      for (const { s, leg, arm } of limbs) {
        leg.rotation.x = Math.sin(clock * 8.5) * .23 * s - crouch * .64;
        arm.rotation.x = -Math.sin(clock * 8.5-.34) * .27 * s - crouch * .84;
      }
    }
  };
}

export function buildRobot(scene, id = 'chrono') {
  const profile = { ...cast[id], ...settings.robots.profiles[id] };
  const shell = material(profile.shell, .22, .34);
  const trim = material(profile.color, .24, .31);
  const glow = new THREE.MeshBasicMaterial({ color: profile.color });
  const group = new THREE.Group();
  group.name = profile.name;
  group.userData.cameraActor = true;
  scene.add(group);
  const contact = shadow(group, 0, .013, .03, 2, 1.75);
  const body = pivot(group, 0, 0, 0);
  const bodySize = { square:[.95,.92], stocky:[1.13,.82], slim:[.76,.92], tall:[.9,1.1], short:[.99,.7] }[profile.body];
  if (profile.body === 'slim') ball(body, shell, 0, 1.12, 0, .45, .61, .38);
  else rounded(body, shell, 0, 1.13, 0, ...bodySize, .7);
  rounded(body, trim, 0, .81, 0, bodySize[0] + .04, .12, .74);
  rounded(body,lightAlloy,0,.876,0,bodySize[0]+.008,.025,.715);
  rounded(body,robotAlloy,0,1.19,.367,.52,.31,.072);
  rounded(body, palette.panel, 0, 1.19, .37, .46, .24, .07);
  for (let i = 0; i < 3; i++) {
    rounded(body, i < 2 ? glow : trim, (i - 1) * .107, 1.19, .416, .074, .12, .018);
  }
  rounded(body, robotRubber, 0, 1.18, -.366, .54, .40, .08);
  for (let i = 0; i < 5; i++) rounded(body, i === 4 ? glow : robotAlloy, 0, 1.05 + i * .065, -.414, .35, .022, .014);
  for (const s of [-1, 1]) {
    rounded(body,lightAlloy,s*(bodySize[0]/2-.10),1.38,.349,.10,.065,.036);
    for (let i = 0; i < 3; i++) {
      rounded(body, robotRubber, s * (bodySize[0] / 2 - .11), 1.065 + i * .05, .356, .078, .017, .02);
    }
  }

  const head = pivot(body, 0, 1.87, 0);
  drum(body, palette.steel, 0, 1.62, 0, .19, .16);
  const headSize = { visor:[1.26,.8], round:[1.14,.91], wide:[1.44,.74], tall:[1.08,1.05] }[profile.head];
  if (profile.head === 'round') ball(head, shell, 0, .08, 0, headSize[0] / 2, headSize[1] / 2, .46);
  else rounded(head, shell, 0, .04, 0, ...headSize, .77);
  rounded(head, trim, 0, -.31, 0, headSize[0] + .02, .1, .8);
  rounded(head, robotRubber, 0, .06, .431, headSize[0] - .035, .65, .144);
  rounded(head, visorGlass, 0, .06, .485, headSize[0] - .115, .58, .052);
  rounded(head, visorReflection, -.135, .31, .514, .46, .015, .005);
  rounded(head, visorReflection, .174, .31, .514, .09, .015, .005);
  const eyes = [], brows = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(['bars','slits'].includes(profile.eyes) ? roundedGeometry : ringGeometry, glow);
    eye.position.set(s * .255, profile.eyes === 'offset' ? .12 + .07 * s : .12, .528);
    const width = profile.eyes === 'big' ? .167 : .14;
    eye.scale.set(width, profile.eyes === 'slits' ? .032 : profile.eyes === 'sleepy' ? .063 : width, .019);
    eyes.push({ mesh: eye, height: eye.scale.y });
    head.add(eye);
    const brow = rounded(head, glow, s * .255, .278, .528, .19, .022, .012);
    brow.rotation.z = profile.accessory === 'brows' ? s * .33 : s * .06;
    brow.userData.restAngle=brow.rotation.z;
    brows.push(brow);
    const hub = pivot(head, s * (headSize[0] / 2 + .015), .035, 0);
    drum(hub, robotRubber, 0, 0, 0, .148, .10).rotation.z = Math.PI / 2;
    drum(hub, robotAlloy, s * .056, 0, 0, .114, .035).rotation.z = Math.PI / 2;
    drum(hub, glow, s * .081, 0, 0, .079, .024).rotation.z = Math.PI / 2;
    drum(hub, palette.panel, s * .097, 0, 0, .051, .019).rotation.z = Math.PI / 2;
  }
  const mouth = ball(head, glow, 0, -.188, .538, .055, .038, .012);
  let antenna;
  if (id === 'boss') for (const side of [-1,1]) {
    ball(head,palette.black,side*.18,-.083,.579,.23,.055,.065).rotation.z = side*.24;
  }
  if (profile.accessory === 'cap') {
    rounded(head, trim, 0, .51, .06, .94, .16, .7);
    rounded(head, shell, 0, .44, .43, 1.02, .09, .42);
  } else if (profile.accessory === 'bag') {
    rounded(body, trim, 0, 1.1, -.57, .79, .65, .32);
  } else {
    antenna=pivot(head,-.25,.41,-.05);
    const mast=pivot(antenna,0,0,0);
    mast.rotation.z=profile.accessory === 'pipe' ? .7 : .23;
    drum(mast, lightAlloy, 0, .13, 0, .04, .29);
    ball(mast, glow, 0, .29, 0, profile.accessory === 'antenna' ? .134 : .082);
    ball(mast,lightAlloy,-.022,.324,.042,.023);
    if (profile.accessory === 'heart') {
      for (const s of [-1,1]) ball(body, glow, s * .063, 1.39, .44, .095, .105, .05);
      cube(body, glow, 0, 1.31, .44, .15, .15, .07).rotation.z = Math.PI / 4;
    }
  }

  const limbs = [-1, 1].map(s => {
    const arm = pivot(body, s * .64, 1.38, .012);
    ball(arm, trim, 0, 0, 0, .148);
    drum(arm,lightAlloy,s*.10,-.012,0,.108,.065).rotation.z=Math.PI/2;
    rounded(arm, shell, 0, -.28, 0, .23, .5, .23);
    for (let i = 0; i < 3; i++) rounded(arm, robotRubber, 0, -.168 - i * .077, .119, .106, .021, .018);
    const elbow = pivot(arm, 0, -.51, 0);
    ball(elbow, palette.steel, 0, 0, 0, .11);
    rounded(elbow, shell, 0, -.177, 0, .22, .33, .23);
    rounded(elbow, trim, 0, -.182, .122, .098, .045, .018);
    rounded(elbow, palette.panel, 0, -.36, .03, .23, .19, .25);
    for (const finger of [-1, 1]) rounded(elbow, trim, finger * .078, -.47, .038, .075, .16, .15);
    const leg = pivot(body, s * .245, .7, 0);
    rounded(leg, palette.steel, 0, -.154, 0, .24, .32, .26);
    const knee = pivot(leg, 0, -.30, 0);
    rounded(knee, robotAlloy, 0, -.057, 0, .221, .24, .239);
    rounded(knee, shell, 0, -.267, .091, .343, .190, .48);
    rounded(knee, robotRubber, 0, -.37, .091, .382, .056, .521);
    rounded(knee, trim, 0, -.305, .336, .142, .022, .016);
    return { s, arm, elbow, leg, knee };
  });
  // A rigid joint can share draw calls while its children and face remain independently animated.
  batchStatic(body, new Set([head,...limbs.flatMap(({arm,leg})=>[arm,leg])]));
  batchStatic(head, new Set([mouth,antenna,...eyes.map(eye=>eye.mesh),...brows]));
  for (const {arm,elbow,leg,knee} of limbs) {
    batchStatic(arm,new Set([elbow]));
    batchStatic(elbow);
    batchStatic(leg,new Set([knee]));
    batchStatic(knee);
  }
  const monitorGlow=rounded(head,new THREE.MeshBasicMaterial({
    color:profile.color,transparent:true,opacity:0,depthWrite:false,toneMapped:false
  }),0,.06,.516,headSize[0]-.125,.57,.003);
  return { id, profile, group, body, contact, head, monitorGlow, headHomeY:head.position.y, mouth, antenna, limbs, eyes, brows, state: 'IDLE' };
}

export function releaseVisual(group) {
  group.removeFromParent();
  group.traverse(child => child.userData.dispose?.());
}

