import * as THREE from 'three';
import { cast } from '../public/chaos-catalog.js';

const bios = {
  chrono: ['Stacker', 'Every box is a monument. Knock one off his pyramid and he’ll remember it for the rest of the shift.'],
  bip: ['Floor assistant', 'Shy, eager to help and always one step away from a tumble. He insists every trip is part of the routine.'],
  byte: ['Technician', 'A perfectionist who labels everything, including his feelings. He keeps the tools in order and Bip out of trouble.'],
  mimi: ['Packer', 'Believes in love at first weld. She’ll flirt with a wrench and still have your parcel ready on time.'],
  oleo: ['Mechanic', 'An old hand with a soft spot for worn-out machines. He calls an oil leak a little liquid nostalgia.'],
  bolt: ['Inspector', 'Quick to lose his temper and quicker to file a complaint. Even the floor has a record with him.'],
  glitch: ['Dispatcher', 'Hears a soundtrack nobody else can hear. Catch him looking straight at the camera between deliveries.'],
  thief: ['Box thief', 'Sneaks onto the line with an empty bag and a big plan. A return label is all it takes to scare him off.'],
  boss: ['Supervisor', 'Patrols the workshop with a clipboard and a magnificent mustache. Everything needs his stamp of approval.']
};

const $ = id => document.getElementById(id);

export function mountShowcase(buildRobot, animateRobotFaces) {
  const dialog = $('crew');
  const canvas = $('portrait');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(33,1,.1,30);
  const roster = new Map();
  let renderer, selected, frame, last = 0, drag;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function select(id) {
    selected = roster.get(id).robot;
    for (const [key,{robot,button}] of roster) {
      robot.group.visible = key === id;
      button.setAttribute('aria-pressed',String(key === id));
    }
    selected.group.rotation.y = -.32;
    dialog.style.setProperty('--actor',cast[id].color);
    $('crewName').textContent = cast[id].name;
    $('crewRole').textContent = bios[id][0];
    $('personality').textContent = bios[id][1];
    canvas.setAttribute('aria-label',cast[id].name+' in 3D. Drag to rotate.');
  }

  function setup() {
    renderer = new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
    scene.add(new THREE.HemisphereLight(0xe9f9ff,0xa4adc9,1.8));
    const key = new THREE.DirectionalLight(0xfff6df,2.4);
    key.position.set(4,6,5);
    const rim = new THREE.DirectionalLight(0x86fff9,3);
    rim.position.set(-4,3,-3);
    scene.add(key,rim);
    camera.position.set(0,2.2,3.55);
    camera.lookAt(0,1.76,0);
    for (const id of Object.keys(bios)) {
      const robot = buildRobot(scene,id);
      robot.group.rotation.y = -.2;
      renderer.render(scene,camera);
      const thumbnail = document.createElement('canvas');
      thumbnail.width = thumbnail.height = 144;
      thumbnail.getContext('2d').drawImage(canvas,0,0,144,144);
      const button = document.createElement('button');
      button.append(thumbnail,cast[id].name);
      button.style.setProperty('--color',cast[id].color);
      button.onclick = () => select(id);
      $('roster').append(button);
      robot.group.visible = false;
      roster.set(id,{robot,button});
    }
    camera.position.set(0,2,5.55);
    camera.lookAt(0,1.28,0);
    select('chrono');
  }

  function draw(now) {
    if (!dialog.open) return;
    frame = requestAnimationFrame(draw);
    if (document.hidden || (now-last < 32 && !drag)) return;
    const dt = Math.min(.1,(now-last)/1000);
    last = now;
    const t = reduced.matches ? 0 : now*.001*selected.profile.speed;
    selected.head.rotation.y = Math.sin(t*1.35)*.13;
    selected.head.rotation.z = Math.sin(t*1.8)*.055;
    selected.body.position.y = .016*Math.sin(t*2.7);
    for (const limb of selected.limbs) {
      limb.arm.rotation.z = limb.s*(.13+.045*Math.sin(t*2));
      limb.elbow.rotation.x = -.35+.12*Math.sin(t*2+limb.s);
    }
    if (!reduced.matches) animateRobotFaces([selected],dt,t,null,0);
    renderer.render(scene,camera);
  }

  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    drag = {x:e.clientX,angle:selected.group.rotation.y};
  };
  canvas.onpointermove = e => {
    if (drag) selected.group.rotation.y = drag.angle+(e.clientX-drag.x)*.016;
  };
  canvas.onlostpointercapture = () => { drag = null; };
  $('showcase').onclick = () => {
    dialog.showModal();
    if (!renderer) setup();
    frame = requestAnimationFrame(draw);
  };
  $('closeCrew').onclick = () => dialog.close();
  dialog.onclose = () => cancelAnimationFrame(frame);
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
  };
}

