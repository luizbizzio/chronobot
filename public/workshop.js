
import { demo, label } from './mode.js';
import * as THREE from '/vendor/three.module.js';
import { settings } from './settings.js';
import { batchStatic, cube, shadow } from './factory.js';
import { floorWidth, floorLength, padSize, padTop } from './layout.js';
export { batchStatic };

export const metal = (color, metalness = .25, roughness = .63) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
export const steel = metal('#778491', .37, .53);
export const graphite = metal('#303946');
export const dark = metal('#1c2530', .16, .72);
export const shell = metal('#b1bac1', .31, .46);
export const yellow = metal('#ffc431', .23, .46);
export const amber = new THREE.MeshBasicMaterial({ color: '#ffe39a' });
export const green = new THREE.MeshBasicMaterial({ color: '#6bf1a1' });
const wallInset = metal('#293c50',.27,.64);
const wallFace = metal('#5b7087',.29,.53);
const edgeAlloy = metal('#99aab8',.40,.42);
const pipeMetal = metal('#a0a9b3', .45, .43);
const pipeJoint = metal('#505966', .45, .51);
const pale = metal('#e2ded7', .03, .8);
const leaf = [metal('#439549', .02, .82), metal('#75b049', .02, .8)];
const cardboard = metal('#ba865b', .02, .88);
const tread = metal('#af752d', .05, .8);
const concrete = metal('#b1aeb9', .05, .93);
const safety = metal('#efb431', .04, .84);
const pipeGeometry = new THREE.CylinderGeometry(1, 1, 1, 12);
const elbowGeometry = new THREE.SphereGeometry(1, 12, 8);
const direction = new THREE.Vector3();
const vertical = new THREE.Vector3(0, 1, 0);
const lights = new Map();

export function lightMaterial(color) {
  if (!lights.has(color)) {
    const lamp = new THREE.MeshBasicMaterial({ color });
    lamp.color.multiplyScalar(1.65);
    lights.set(color, lamp);
  }
  return lights.get(color);
}

export function pipe(parent, material, a, b, radius) {
  const mesh = new THREE.Mesh(pipeGeometry, material);
  direction.subVectors(b, a);
  mesh.position.copy(a).lerp(b, .5);
  mesh.scale.set(radius, direction.length(), radius);
  mesh.quaternion.setFromUnitVectors(vertical, direction.normalize());
  parent.add(mesh);
  return mesh;
}

export function joint(parent, material, x, y, z, radius) {
  const mesh = new THREE.Mesh(elbowGeometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(radius);
  parent.add(mesh);
  return mesh;
}

function canvasPanel(group, width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  draw(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture, transparent: true }));
  group.add(surface);
  return surface;
}

export function wallScreen(parent, x, y, z, width, height, accent, draw) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  cube(group, graphite, 0, 0, 0, width + .14, height + .14, .24);
  cube(group, lightMaterial(accent), 0, 0, .126, width + .045, height + .045, .024);
  const surface = canvasPanel(group, 768, 300, (context, w, h) => {
    context.fillStyle = '#101925';
    context.fillRect(0, 0, w, h);
    draw(context, w, h);
  });
  surface.position.z = .147;
  surface.scale.set(width, height, 1);
  return group;
}

function wallBrand(parent, z) {
  const accent = demo ? settings.robots.profiles.chrono?.color || '#39c9be' : '#ff74b7';
  const group = wallScreen(parent, 0, 3.83, z, 10.8, 2.65, accent, (ctx, w, h) => {
    ctx.textAlign = 'center';
    ctx.font = '900 97px system-ui';
    ctx.fillStyle = '#f3f8ff';
    if (demo) {
      ctx.textAlign = 'left';
      const x = (w - ctx.measureText('CHRONOBOT').width) / 2;
      ctx.fillStyle = '#e6f5fa';
      ctx.fillText('CHRONO', x, 128);
      ctx.fillStyle = accent;
      ctx.fillText('BOT', x + ctx.measureText('CHRONO').width, 128);
      ctx.textAlign = 'center';
    } else ctx.fillText('CHRONO.BOT', w / 2, 128);
    ctx.font = '750 49px system-ui';
    ctx.fillStyle = '#8cf4ff';
    ctx.fillText('R O B O T   F A C T O R Y', w / 2, 218);
    ctx.fillStyle = demo ? accent : '#ff78be';
    ctx.fillRect(w / 2 - 59, 245, 118, 5);
  });
  group.rotation.x = -.34;
}

const glowCanvas = document.createElement('canvas');
glowCanvas.width = glowCanvas.height = 64;
const glowContext = glowCanvas.getContext('2d');
const gradient = glowContext.createRadialGradient(32, 32, 0, 32, 32, 32);
gradient.addColorStop(0, '#ffffffc0');
gradient.addColorStop(.36, '#ffffff65');
gradient.addColorStop(1, '#ffffff00');
glowContext.fillStyle = gradient;
glowContext.fillRect(0, 0, 64, 64);
const glowTexture = new THREE.CanvasTexture(glowCanvas);
const glowPlane = new THREE.PlaneGeometry(1, 1);
const glows = new Map();
export function floorGlow(parent, x, z, sizeX, sizeZ, color, y = .017) {
  if (!glows.has(color)) glows.set(color, new THREE.MeshBasicMaterial({
    color, map: glowTexture, transparent: true, opacity: .78 * settings.graphics.lightEffects, depthWrite: false, toneMapped: false
  }));
  const glow = new THREE.Mesh(glowPlane, glows.get(color));
  glow.position.set(x, y, z);
  glow.rotation.x = -Math.PI / 2;
  glow.scale.set(sizeX, sizeZ, 1);
  parent.add(glow);
  return glow;
}

export function refreshWorkshopLighting() {
  for (const material of glows.values()) material.opacity = .78 * settings.graphics.lightEffects;
}

function floorTiles(group) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const grain = context.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const x = i % 128, y = Math.floor(i / 128);
    const noise = Math.imul(i + 167, 1103515245) >>> 25;
    const cloud=4*Math.sin(x*.103+y*.045)+3*Math.cos(x*.041-y*.077);
    const edge=Math.min(x,y,127-x,127-y);
    const value = 225 + (noise % 13) + Math.round(cloud)+(edge===1 ? 12 : edge<1 ? -15 : 0);
    grain.data.set([value, value, Math.min(255,value+3), 255], i * 4);
  }
  context.putImageData(grain, 0, 0);
  concrete.map = new THREE.CanvasTexture(canvas);
  concrete.map.colorSpace = THREE.SRGBColorSpace;
  concrete.map.anisotropy = 4;
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const columns = 18, rows = 16;
  const tileX = floorWidth / columns, tileZ = floorLength / rows;
  const tiles = new THREE.InstancedMesh(geometry, concrete, columns * rows);
  const matrix = new THREE.Matrix4();
  const tone = new THREE.Color();
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = (col + .5) * tileX - floorWidth / 2;
      const z = (row + .5) * tileZ - floorLength / 2;
      const shade = .83 + ((Math.imul(col + 13, 71) ^ Math.imul(row + 39, 61)) & 15) * .011;
      matrix.makeScale(tileX - .026, .1, tileZ - .026).setPosition(x, -.05, z);
      tiles.setMatrixAt(row * columns + col, matrix);
      tiles.setColorAt(row * columns + col, tone.setRGB(shade, shade, shade));
    }
  }
  group.add(tiles);
}

function floorChevrons(group,x,z,yaw,accent) {
  const marker=new THREE.Group();
  marker.position.set(x,.015,z);
  marker.rotation.y=yaw;
  group.add(marker);
  for (let row=0;row<3;row++) for (const side of [-1,1]) {
    cube(marker,accent,side*.16,0,row*.43,.09,.012,.44).rotation.y=side*.73;
  }
}

function stripeArea(group, x, z, width, length) {
  const frame = new THREE.Group();
  frame.position.set(x, .012, z);
  group.add(frame);
  for (const side of [-1, 1]) {
    cube(frame, safety, side * width / 2, 0, 0, .075, .012, length);
    cube(frame, safety, 0, 0, side * length / 2, width, .012, .075);
  }
  for (let q = -length / 2 + .38; q < length / 2 - .29; q += .46) {
    cube(frame, safety, 0, 0, q, width * .82, .013, .13).rotation.y = -.36;
  }
}

function line(group, a, b, width = .07) {
  const mesh = cube(group, safety, (a[0] + b[0]) / 2, .012, (a[1] + b[1]) / 2,
    width, .013, Math.hypot(b[0] - a[0], b[1] - a[1]));
  mesh.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
}

function cabinet(group, x, z, tall, accent) {
  shadow(group, x, .013, z, 2, 1.8);
  cube(group, steel, x, tall / 2, z, 1.35, tall, .85);
  cube(group, shell, x, tall / 2, z + .435, 1.17, tall - .17, .052);
  cube(group, dark, x, tall * .79, z + .467, .81, .28, .035);
  for (let i = 0; i < 5; i++) cube(group, pipeJoint, x, tall * .79 + (i - 2) * .044, z + .493, .72, .019, .013);
  cube(group, dark, x + .39, tall * .38, z + .479, .06, .23, .052);
  cube(group, lightMaterial(accent), x - .37, tall * .43, z + .476, .1, .055, .026);
}

function pallet(group, x, z, boxes) {
  cube(group, graphite, x, .12, z, 2.45, .16, 1.46);
  for (const s of [-1, 1]) cube(group, tread, x, .235, z + s * .47, 2.42, .12, .23);
  for (let i = 0; i < boxes; i++) {
    const column = i % 3;
    const level = Math.floor(i / 3);
    const cx = x + (column - 1) * .74, y = .29 + level * .58;
    cube(group, cardboard, cx, y + .28, z, .69, .56, 1.05);
    cube(group, tread, cx, y + .563, z, .084, .014, 1.06);
    cube(group, pale, cx + .13, y + .18, z + .53, .23, .12, .014);
  }
}

function plant(group, x, z) {
  const pot = new THREE.Mesh(pipeGeometry, pale);
  pot.position.set(x, .24, z);
  pot.scale.set(.28, .46, .28);
  group.add(pot);
  joint(group, graphite, x, .48, z, .235).scale.y = .043;
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.4, r = .14 + i % 3 * .06;
    const frond = joint(group, leaf[i % 2], x + Math.cos(angle) * r, .56 + (i % 4) * .11, z + Math.sin(angle) * r, .12);
    frond.scale.set(.25, .058, .105);
    frond.rotation.y = -angle;
    frond.rotation.z = .29 + i % 3 * .18;
  }
}

export function buildWorkshop(scene) {
  const group = new THREE.Group();
  const decoration = settings.factory.decorationDensity;
  scene.add(group);
  const X = floorWidth / 2, Z = floorLength / 2;
  cube(group, dark, 0, -.6, 0, 210, .3, 210);
  cube(group, graphite, 0, -.26, 0, floorWidth + .42, .46, floorLength + .42);
  floorTiles(group);
  for (const side of [-1, 1]) {
    const x = side * X;
    cube(group, steel, x, .53, 0, .27, 1.04, floorLength);
    cube(group, shell, x, 1.03, 0, .42, .13, floorLength);
    for (const [i, z] of [-12.7, -7.4, -2.1, 3.2, 8.5, 13.8].entries()) {
      const color = (i + (side > 0 ? 1 : 0)) % 2 ? '#ff78bf' : '#5aefff';
      cube(group, graphite, x - side * .1, 1.12, z, .36, .43, 1.16);
      cube(group, lightMaterial(color), x - side * .31, 1.15, z, .085, .15, .96);
      floorGlow(group, x - side * .67, z, 2.7, 2.9, color);
    }
    const tubeX = x - side * .34;
    pipe(group, yellow, new THREE.Vector3(tubeX, 1.64, -Z + .56), new THREE.Vector3(tubeX, 1.64, Z - .53), .18);
    for (let z = -Z + 1.2; z < Z; z += 2.7) {
      pipe(group, pipeJoint, new THREE.Vector3(tubeX, 1.64, z - .08), new THREE.Vector3(tubeX, 1.64, z + .08), .223);
      cube(group, graphite, tubeX + side * .11, 1.37, z, .18, .53, .13);
    }
    for (const z of [-Z + .56, Z - .53]) joint(group, yellow, tubeX, 1.64, z, .2);
    pipe(group, pipeMetal, new THREE.Vector3(tubeX, 1.25, -Z + .7), new THREE.Vector3(tubeX, 1.25, Z - .56), .09);
    for (const z of [-12.9, 0, 12.9].slice(0, Math.round(decoration * 3))) plant(group, side * 16.8, z);
    if (decoration >= .3) pallet(group, side * 12.6, -Z + 1.07, side < 0 ? 6 : 5);
    if (decoration >= .65) pallet(group, side * 12.6, Z - 1.08, side < 0 ? 4 : 6);
    cabinet(group, side * 15.2, -Z + .7, 1.65, '#74eafa');
    cube(group, steel, side * 14.88, 2.67, -Z + .31, 3.18, .46, .56);
    cube(group, graphite, side * 14.88, 2.68, -Z + .606, 1.78, .34, .055);
    for (let i = 0; i < 5; i++) {
      cube(group, shell, side * 14.88, 2.68 + (i - 2) * .057, -Z + .645, 1.57, .025, .023);
    }
    stripeArea(group, side * 16.4, .5, 1.8, 3.4);
    stripeArea(group, side * 15, Z - 1.62, 1.45, 2.02);
    for (const row of [-1, 1]) {
      const points = [[side * 17.2, row * 12.48], [side * 5.8, row * 12.48], [side * 4.9, row * 11.6], [side * 4.9, row * 10.7]];
      for (let i = 1; i < points.length; i++) line(group, points[i - 1], points[i]);
    }
  }
  cube(group, steel, 0, 2.14, -Z, floorWidth, 4.28, .28);
  cube(group, shell, 0, 4.23, -Z + .09, floorWidth, .24, .48);
  cube(group, graphite, 0, .37, Z, floorWidth, .74, .28);
  for (const x of [-15, -10, -5, 5, 10, 15]) {
    cube(group, pipeJoint, x, 2.11, -Z + .19, .075, 4.13, .11);
    cube(group, lightMaterial(x % 2 ? '#ff76bf' : '#62edff'), x, .53, Z - .18, 1.33, .13, .1);
  }
  for (const side of [-1, 1]) {
    for (const x of [4.5,7.8,11.1,14.4,17.15]) {
      const at=side*x;
      cube(group,wallInset,at,2.09,-Z+.157,3.04,3.68,.095);
      cube(group,wallFace,at,2.12,-Z+.204,2.91,3.51,.068);
      cube(group,edgeAlloy,at,3.85,-Z+.246,2.88,.045,.029);
      cube(group,wallInset,at,.43,-Z+.25,2.83,.073,.034);
      for (const screw of [-1,1]) cube(group,edgeAlloy,at+screw*1.31,3.72,-Z+.254,.074,.074,.045).rotation.z=.78;
    }
    for (const x of [5.4,11.7,16.6]) {
      const at=side*x;
      cube(group,wallInset,at,4.37,-Z+.31,2.19,.23,.62);
      cube(group,lightMaterial(side<0 ? '#9df7ff' : '#ffc1db'),at,4.30,-Z+.62,1.88,.085,.10);
      floorGlow(group,at,-Z+1.3,4,3,side<0 ? '#63a8e8' : '#ec88b0');
    }
    pipe(group, yellow, new THREE.Vector3(side * 11.45, 3.75, -Z + .36), new THREE.Vector3(side * 18.22, 3.75, -Z + .36), .23);
    pipe(group, yellow, new THREE.Vector3(side * 18.22, 1.64, -Z + .36), new THREE.Vector3(side * 18.22, 3.75, -Z + .36), .23);
    joint(group, yellow, side * 18.22, 3.75, -Z + .36, .245);
    pipe(group, pipeMetal, new THREE.Vector3(side * 11.5, 3.12, -Z + .4), new THREE.Vector3(side * 17.65, 3.12, -Z + .4), .14);
    for (const x of [12.4, 14.2, 16.1]) pipe(group, pipeJoint,
      new THREE.Vector3(side * (x - .09), 3.75, -Z + .36), new THREE.Vector3(side * (x + .09), 3.75, -Z + .36), .27);
    const screen = wallScreen(group, side * 8.45, 3.02, -Z + .29, 4.4, 1.56, side < 0 ? '#60eaf9' : '#ff79c0', (ctx, w, h) => {
      ctx.fillStyle = '#83eff9';
      ctx.font = '700 39px system-ui';
      ctx.fillText(label(side < 0 ? 'PRODUÇÃO' : 'EXPEDIÇÃO'), 43, 65);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i < 3 ? '#64e2f6' : '#f685c1';
        ctx.fillRect(51 + i * 112, 232 - i * 21, 63, 28 + i * 21);
      }
    });
    screen.rotation.x = -.24;
    for (let i = 0; i < 3; i++) cube(group, metalGlass, side * (5.55 + i * 1.57), 1.26, -Z + .2, 1.44, .88, .085);
    if (decoration >= .45) plant(group, side * 3.52, -Z + .8);
  }
  cube(group, dark, 0, 1.16, -Z + .26, 5.17, 2.47, .25);
  for (const s of [-1, 1]) {
    cube(group, shell, s * 1.17, 1.14, -Z + .41, 2.28, 2.23, .14);
    cube(group, dark, s * .22, 1.12, -Z + .51, .08, .42, .07);
    cube(group, lightMaterial('#62edff'), s * 2.47, 1.27, -Z + .43, .12, 1.19, .11);
  }
  cube(group, lightMaterial('#72eaff'), 0, 2.42, -Z + .42, 3.12, .12, .1);
  wallBrand(group, -Z + 1.16);
  for (const s of [-1, 1]) {
    const monitor = wallScreen(group, s * 13.85, 1.78, -.85, 2.66, 1.48, s > 0 ? '#72f0ff' : '#ffc753', (ctx, w, h) => {
      ctx.strokeStyle = s > 0 ? '#7ff3ff' : '#ffdf74';
      ctx.lineWidth = 7;
      for (let level = 0; level < 4; level++) for (let i = 0; i <= level; i++) {
        ctx.strokeRect(w / 2 + (i - level / 2) * 98 - 48, 46 + level * 52, 94, 48);
      }
    });
    monitor.rotation.x = -.3;
    cube(group, steel, s * 13.85, .63, -1, .26, 1.35, .27);
    cube(group, dark, s * 13.85, .07, -.98, 1.37, .14, .89);
    line(group, [s * 2.8, s * 4.05], [s * 10.7, s * 4.05]);
    floorChevrons(group,s*5.7,4.15,Math.PI/2*s,safety);
    floorChevrons(group,s*5.7,-4.15,Math.PI/2*s,safety);
    floorChevrons(group,s*12.1,4.98,-Math.PI/2*s,wallFace);
    const bay = lightMaterial(s < 0 ? '#ff75bf' : '#68eeff');
    for (const dx of [-1.01, 1.01]) {
      for (const z of [1.45, 2.02, 2.59, 3.16]) cube(group, bay, s * 14.18 + dx, .017, z, .046, .018, .34);
    }
    for (const z of [1.15, 3.46]) {
      for (const dx of [-.68, 0, .68]) cube(group, bay, s * 14.18 + dx, .017, z, .44, .018, .044);
    }
  }
  batchStatic(group);
  return group;
}

const metalGlass = metal('#597f9a', .29, .34);

export function buildPlatform(scene, x, z, index) {
  const platform = new THREE.Group();
  platform.position.set(x, 0, z);
  scene.add(platform);
  const half = padSize / 2;
  cube(platform, graphite, 0, padTop / 2, 0, padSize, padTop, padSize);
  cube(platform, steel, 0, padTop + .004, 0, padSize - .49, .014, padSize - .49);
  for (const side of [-1, 1]) {
    cube(platform, lightMaterial('#ffc75e'), side * (half - .29), padTop + .021, 0, .048, .018, padSize - .55);
    cube(platform, lightMaterial('#ffc75e'), 0, padTop + .021, side * (half - .29), padSize - .55, .018, .048);
    for (let t = -half + .26; t < half - .18; t += .34) {
      cube(platform, safety, t, padTop + .013, side * (half - .11), .17, .022, .18).rotation.y = .49;
      cube(platform, safety, side * (half - .11), padTop + .013, t, .18, .022, .17).rotation.y = -.49;
    }
    for (const across of [-1, 1]) {
      const px = side * (half - .21), pz = across * (half - .21);
      cube(platform, dark, px, .32, pz, .32, .32, .32);
      joint(platform, amber, px, .54, pz, .145);
      floorGlow(platform, px, pz, 1.75, 1.75, '#ffbd58', padTop + .031);
    }
  }
  const plate = wallScreen(platform, 0, .17, half + .02, 1.88, .27, '#ffcb6e', (ctx, w, h) => {
    ctx.textAlign = 'center'; ctx.font = '800 113px system-ui'; ctx.fillStyle = '#ffe5a6';
    ctx.fillText(index ? label('RESERVA 0') + (index + 1) : label('EXPEDIÇÃO'), w / 2, h * .65);
  });
  plate.rotation.x = -.2;
  batchStatic(platform);
  return platform;
}
