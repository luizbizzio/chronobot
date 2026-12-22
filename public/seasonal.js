import * as THREE from '/vendor/three.module.js';
import { batchStatic } from './workshop.js';
import { floorWidth, floorLength } from './layout.js';

const sphere = new THREE.SphereGeometry(1, 12, 8);
const mat = color => new THREE.MeshStandardMaterial({ color, roughness: .74 });
const light = color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
const ring = new THREE.TorusGeometry(.36, .043, 8, 22);
const cone = new THREE.ConeGeometry(1, 1, 18);

function mesh(parent, geometry, material, x, y, z, sx = 1, sy = sx, sz = sx) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.scale.set(sx, sy, sz);
  parent.add(object);
  return object;
}
function group(parent, x = 0, y = 0, z = 0) {
  const object = new THREE.Group();
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function easter(root) {
  const eggs = group(root);
  const colors = ['#ff9ebe', '#ffdb65', '#9ee6ac', '#a5d9ff', '#c7a3ff'].map(mat);
  const spots = [[-16, -12], [16, -12], [-15.7, 5.8], [16, 6], [-12.7, 12.7], [11.7, 13.2],
    [-7.4, 4.3], [7.9, -4.2], [-4, -3.9], [4, 4.5], [-1.7, -13.5], [1.6, 13.5]];
  const ribbon = light('#fff4dc');
  for (const [j, [x,z]] of spots.entries()) for (let i = 0; i < 7; i++) {
    const angle = i * 2.4 + j, spread = .36 + i * .22;
    const scale = .24 + (i % 4) * .048;
    const egg = group(eggs, x + Math.sin(angle) * spread, scale * 1.24, z + Math.cos(angle) * spread);
    egg.rotation.z = Math.sin(i * 9 + j) * .44;
    mesh(egg, sphere, colors[(i + j) % colors.length], 0, 0, 0, scale, scale * 1.28, scale);
    const stripe = mesh(egg, ring, ribbon, 0, -.04, 0, scale * 2.58, scale * 2.58, .58);
    stripe.rotation.x = Math.PI / 2;
  }
  batchStatic(eggs);
  const white = mat('#f7eadf'), pink = mat('#ff9ab0'), black = light('#332533');
  const routes = [
    [[-16,-7],[-16,7]], [[16,-7],[16,7]], [[-14,13.8],[-3,13.8]],
    [[4,13.8],[15,13.8]], [[-13,-13.9],[-3,-13.9]], [[3,-13.9],[13,-13.9]]
  ];
  const rabbits = routes.map(([[x,z]], i) => {
    const rabbit = group(root, x, 0, z);
    rabbit.rotation.y = (i - 2) * .5;
    mesh(rabbit, sphere, white, 0, .31, 0, .3, .34, .25);
    mesh(rabbit, sphere, white, 0, .64, .14, .24);
    mesh(rabbit, sphere, white, 0, .21, -.26, .12);
    for (const side of [-1, 1]) {
      mesh(rabbit, sphere, white, side * .135, .98, .1, .095, .27, .07).rotation.z = side * -.15;
      mesh(rabbit, sphere, pink, side * .135, .99, .158, .048, .19, .018).rotation.z = side * -.15;
      mesh(rabbit, sphere, black, side * .095, .68, .349, .026);
    }
    const paws = [-1, 1].flatMap(side => [-1, 1].map(back => mesh(rabbit, sphere, white,
      side * .159, .12, back * .22, .10, .095, .18)));
    mesh(rabbit, sphere, pink, 0, .625, .377, .042, .034, .025);
    return { rabbit, paws, route: routes[i] };
  });
  return time => rabbits.forEach(({rabbit,paws,route:[[x,z],[endX,endZ]]}, i) => {
    const phase = time * (.52 + i * .034) + i * 1.7;
    const progress = .5 + .5 * Math.sin(phase), pace = Math.abs(Math.cos(phase));
    const bounce = Math.abs(Math.sin(time * 9 + i));
    rabbit.position.set(THREE.MathUtils.lerp(x, endX, progress), .28 * bounce * pace, THREE.MathUtils.lerp(z, endZ, progress));
    const direction = Math.atan2(endX - x, endZ - z);
    rabbit.rotation.set(-.14 * pace * Math.sin(time * 9 + i), direction + Math.PI * THREE.MathUtils.smoothstep(-Math.cos(phase), -.25, .25), 0);
    paws.forEach((paw, j) => { paw.rotation.x = Math.sin(time * 18 + i + j * Math.PI / 2) * .5 * pace; });
  });
}

function halloween(root) {
  const pumpkins = group(root), orange = mat('#fa7d1d'), stem = mat('#50632e'), ember = light('#ffdc61');
  const triangle = new THREE.Shape().moveTo(-.10, 0).lineTo(.10, 0).lineTo(0, .19).closePath();
  const eye = new THREE.ShapeGeometry(triangle);
  for (let i = 0; i < 16; i++) {
    const pumpkin = group(pumpkins, (i % 2 ? -1 : 1) * (15.7 + .52 * (i % 3)), .34, -13 + i * 1.65);
    for (let lobe = 0; lobe < 8; lobe++) {
      mesh(pumpkin, sphere, orange, Math.sin(lobe * Math.PI / 4) * .19, 0, Math.cos(lobe * Math.PI / 4) * .19, .23, .34, .23);
    }
    mesh(pumpkin, sphere, stem, 0, .37, 0, .08, .12, .07);
    for (const side of [-1, 1]) mesh(pumpkin, eye, ember, side * .105, .035, .391, .7);
    mesh(pumpkin, sphere, ember, 0, -.113, .401, .15, .053, .012);
  }
  batchStatic(pumpkins);
  const wing = new THREE.Shape().moveTo(0, 0).lineTo(.22, .22).lineTo(.66, .38)
    .quadraticCurveTo(.51, .08, .46, -.12).quadraticCurveTo(.38, .05, .27, -.2).lineTo(0, 0);
  const wings = new THREE.ShapeGeometry(wing), ink = light('#292039'), ghost = light('#d9d6fa');
  const bats = Array.from({ length: 23 }, () => {
    const bat = group(root);
    mesh(bat, sphere, ink, 0, 0, 0, .13, .17, .09);
    const right = mesh(bat, wings, ink, .04, 0, 0);
    const left = mesh(bat, wings, ink, -.04, 0, 0);
    left.scale.x = -1;
    return { bat, left, right };
  });
  const ghosts = [-16.4, 16.4].map(x => {
    const figure = group(root, x, .65, 11);
    mesh(figure, sphere, ghost, 0, .23, 0, .32, .48, .25);
    for (const side of [-1, 1]) mesh(figure, sphere, ink, side * .092, .35, .223, .034, .064, .016);
    return figure;
  });
  const graveyard = group(root), stone = mat('#4b435b');
  const block = new THREE.BoxGeometry(1, 1, 1);
  for (const [i, x] of [-16.6, -13.4, 13.5, 16.6].entries()) {
    const grave = group(graveyard, x, 0, 13.9 + (i % 2) * .7);
    grave.rotation.y = (i - 1) * .19;
    mesh(grave, block, stone, 0, .36, 0, .61, .72, .20);
    mesh(grave, sphere, stone, 0, .72, 0, .305, .24, .105);
    mesh(grave, block, ember, 0, .42, .107, .045, .29, .015);
    mesh(grave, block, ember, 0, .48, .107, .19, .045, .015);
  }
  batchStatic(graveyard);
  const flames = [[-14.8, 3], [16.6, -2], [-3.8, 12.9]].map(([x,z], i) => {
    const glow = new THREE.PointLight(i === 2 ? '#a956f2' : '#d86432', 27, 8, 2);
    glow.position.set(x, 1.1, z);
    root.add(glow);
    return glow;
  });
  return time => {
    bats.forEach(({bat,left,right}, i) => {
      const angle = time * (.37 + i * .014) + i * 2.4;
      bat.position.set(Math.sin(angle) * (7 + i * .64), 3.2 + (i % 4) * .52 + Math.sin(time * 2 + i) * .24,
        Math.cos(angle) * (4 + i * .55));
      bat.rotation.y = -angle;
      right.rotation.y = Math.sin(time * 12 + i) * .7;
      left.rotation.y = -right.rotation.y;
    });
    ghosts.forEach((figure, i) => { figure.position.y = .65 + Math.sin(time * 2 + i) * .22; });
    flames.forEach((flame, i) => { flame.intensity = 24 + 5 * Math.sin(time * 4 + i) + 3 * Math.sin(time * 13 + i); });
  };
}

const heart = new THREE.Shape().moveTo(0, -.42)
  .bezierCurveTo(-.27, -.19, -.66, .06, -.47, .34).bezierCurveTo(-.34, .55, -.09, .44, 0, .27)
  .bezierCurveTo(.09, .44, .34, .55, .47, .34).bezierCurveTo(.66, .06, .27, -.19, 0, -.42);

function particles(root, snow) {
  const count = snow ? 260 : 126;
  const swarm = new THREE.InstancedMesh(snow ? sphere : new THREE.ShapeGeometry(heart), light(snow ? '#eff9ff' : '#ffffff'), count);
  swarm.frustumCulled = false;
  root.add(swarm);
  const transform = new THREE.Object3D();
  const specs = Array.from({ length: count }, (_, i) => ({
    x: ((i * .618) % 1 - .5) * (floorWidth - 2),
    z: ((i * .427) % 1 - .5) * (floorLength - 2),
    phase: (i * .789) % 1, size: (snow ? .038 : .32) + (i % 5) * (snow ? .009 : .089)
  }));
  if (!snow) for (let i = 0; i < count; i++) swarm.setColorAt(i, new THREE.Color(i % 3 ? '#ffabc7' : '#ff4f8e'));
  return (time, camera) => {
    for (const [i, particle] of specs.entries()) {
      const progress = (particle.phase + time * (.105 + i % 5 * .007)) % 1;
      transform.position.set(particle.x + Math.sin(time + i) * .4, snow ? 7.6 * (1 - progress) : .25 + 4.7 * progress, particle.z);
      if (!snow && camera) {
        transform.quaternion.copy(camera.quaternion);
        transform.rotateZ(Math.sin(time * 1.1 + i) * .24);
      }
      transform.scale.setScalar(particle.size * (snow ? 1 : Math.min(1, progress * 7, (1 - progress) * 7)));
      transform.updateMatrix();
      swarm.setMatrixAt(i, transform.matrix);
    }
    swarm.instanceMatrix.needsUpdate = true;
  };
}

function valentines(layer) {
  const geometry = new THREE.ShapeGeometry(heart);
  const frame = mat('#f66d9e'), shine = light('#ffb5d5');
  const ornaments = [[-10.6,4.9], [9.8,-4.5], [-.3,13.8], [16.1,8.2]].map(([x,z], i) => {
    const stand = group(layer,x,1.4,z);
    mesh(stand,geometry,frame,0,.58,0,1.85 + i * .18);
    mesh(stand,geometry,shine,-.66,.99,.05,.5);
    mesh(stand,new THREE.CylinderGeometry(.025,.025,1.28,8),frame,0,-.38,0);
    return stand;
  });
  const drift = particles(layer, false);
  return (time, camera) => {
    drift(time, camera);
    ornaments.forEach((stand, i) => {
      if (camera) stand.quaternion.copy(camera.quaternion);
      stand.position.y = 1.5 + Math.sin(time * 1.7 + i) * .23;
    });
  };
}

function christmasTree(layer) {
  const tree = group(layer, -.15, 0, -7.15);
  tree.scale.set(1.36, 1.62, 1.36);
  const trunk = mat('#69493c'), greens = ['#155d4c','#1c8059','#369b63'].map(mat);
  mesh(tree,new THREE.CylinderGeometry(.2,.28,.84,12),trunk,0,.43,0);
  for (const [i, color] of greens.entries()) mesh(tree,cone,color,0,1.05+i*.79,0,1.65-i*.4,2.1-i*.32,1.65-i*.4);
  const bulbs = ['#ffa35e','#ffd96c','#73efff','#ff82a7'].map(light);
  for (let i = 0; i < 36; i++) {
    const h = .75 + i * .065, radius = 1.35 - (h - .75) * .42, angle = i * 1.66;
    mesh(tree,sphere,bulbs[i % 4],Math.sin(angle)*radius,h,Math.cos(angle)*radius,.079+(i % 3)*.014);
  }
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + i * Math.PI / 5, radius = i % 2 ? .21 : .43;
    star[i ? 'lineTo' : 'moveTo'](Math.cos(angle)*radius,Math.sin(angle)*radius);
  }
  star.closePath();
  const top = mesh(tree,new THREE.ShapeGeometry(star),bulbs[1],0,3.69,0);
  const wrap = new THREE.BoxGeometry(1,1,1);
  for (const [i, [x,z]] of [[.96,.77],[-.92,.49],[.49,-.96]].entries()) {
    const parcel = group(tree,x,.23,z);
    mesh(parcel,wrap,bulbs[(i+2)%4],0,0,0,.49,.46,.45);
    mesh(parcel,wrap,bulbs[1],0,.015,0,.082,.477,.47);
  }
  return time => { top.rotation.y = time * .8; };
}

export function createSeasonal(scene, robots) {
  const root = group(scene), assets = new Map();
  const costumes = new Map();
  function dress(theme, create) {
    costumes.set(theme, robots.map((robot, i) => {
      const head = group(robot.head, 0, robot.profile.head === 'tall' ? .65 : .57, .035);
      const body = group(robot.body);
      create(head, body, i);
      return [head, body];
    }).flat());
  }
  function christmas(layer) {
    const red = mat('#e7354b'), white = mat('#fff5e7');
    const brim = new THREE.CylinderGeometry(.39, .42, .14, 18);
    const cone = new THREE.ConeGeometry(.36, .65, 18);
    dress('christmas', hat => {
      mesh(hat, brim, white, 0, 0, 0);
      mesh(hat, cone, red, -.09, .31, 0).rotation.z = .32;
      mesh(hat, sphere, white, -.2, .61, 0, .12);
    });
    const tree = christmasTree(layer), snow = particles(layer, true);
    return time => { tree(time); snow(time); };
  }
  function easterTheme(layer) {
    const white = mat('#fff1de'), pink = mat('#f88fb8');
    dress('easter', head => {
      mesh(head,ring,pink,0,.04,0,1.32,1.04,1);
      for (const side of [-1,1]) {
        mesh(head,sphere,white,side*.28,.43,0,.125,.36,.085).rotation.z = -.19 * side;
        mesh(head,sphere,pink,side*.28,.44,.072,.067,.267,.022).rotation.z = -.19 * side;
      }
    });
    return easter(layer);
  }
  function halloweenTheme(layer) {
    const purple = mat('#332342'), maroon = mat('#5c173d'), gold = light('#ffc36a'), ink = mat('#181524');
    const brim = new THREE.CylinderGeometry(.56,.60,.09,20);
    dress('halloween', (head, body, i) => {
      if (i % 3 === 0) {
        mesh(head,brim,ink,0,0,0);
        mesh(head,cone,purple,-.12,.28,0,.38,.63,.38).rotation.z = .34;
        mesh(head,ring,gold,0,.07,0,.84).rotation.x = Math.PI / 2;
      } else {
        for (const side of [-1,1]) mesh(head,cone,i % 3 === 1 ? maroon : purple,side*.33,.17,0,.16,.48,.16).rotation.z = -.41*side;
      }
      const cape = new THREE.Shape().moveTo(-.39, .5).lineTo(.39,.5).lineTo(.65,-.48).quadraticCurveTo(0,-.32,-.65,-.48).closePath();
      const cloth = mesh(body,new THREE.ShapeGeometry(cape),new THREE.MeshStandardMaterial({
        color: i % 2 ? '#67173c' : '#332142', side: THREE.DoubleSide }),0,1.04,-.42);
      cloth.rotation.x = -.19;
      mesh(body,sphere,gold,0,1.41,.388,.10,.078,.034);
    });
    return halloween(layer);
  }
  const build = { easter: easterTheme, halloween: halloweenTheme, christmas, valentine: valentines };
  let active;
  return {
    update(theme, time, camera) {
      if (theme !== active) {
        active = theme;
        if (Object.hasOwn(build, theme) && !assets.has(theme)) {
          const layer = group(root);
          assets.set(theme, { layer, tick: build[theme](layer) });
        }
        for (const [name, { layer }] of assets) layer.visible = name === theme;
        for (const [name, pieces] of costumes) for (const piece of pieces) piece.visible = name === theme;
      }
      assets.get(active)?.tick(time, camera);
    }
  };
}
