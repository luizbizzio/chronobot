import * as THREE from '/vendor/three.module.js';
import { buildRobot, cube } from './factory.js';
import { lightMaterial, metal, graphite } from './workshop.js';

const leather=metal('#73422c',.12);
const pale=metal('#fff0df',.06);
const black=metal('#23243e',.12);
const pink=metal('#ff7ab9',.1);
const violet=metal('#654ee1',.24);
const cyan=lightMaterial('#55e8ff');
const orange=lightMaterial('#ffd16e');
const hotPink=lightMaterial('#ff6ecc');
const yAxis=new THREE.Vector3(0,1,0);

function cylinder(parent,material,top,bottom,height,y,segments=18) {
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(top,bottom,height,segments),material);
  mesh.position.y=y;
  parent.add(mesh);
  return mesh;
}

function costume(robot,style) {
  robot.wardrobe ??= new Map();
  if (robot.wardrobe.has(style)) return robot.wardrobe.get(style);
  const head=new THREE.Group(), body=new THREE.Group();
  robot.head.add(head);
  robot.body.add(body);
  const pieces=[head,body];
  switch(style) {
    case 'country':
      cylinder(head,leather,.81,.81,.078,.49).scale.z=.76;
      cylinder(head,leather,.42,.48,.32,.65).scale.z=.74;
      cylinder(head,black,.46,.47,.075,.55).scale.z=.75;
      cube(body,leather,0,.86,0,1.03,.15,.78);
      cube(body,orange,0,.86,.405,.24,.16,.05);
      cube(body,pale,0,1.36,.407,.22,.21,.047).rotation.z=Math.PI/4;
      break;
    case 'kawaii':
      for(const side of [-1,1]) {
        const ear=cylinder(head,black,0,.27,.5,.54,3);
        ear.position.x=side*.39;
        ear.rotation.y=Math.PI;
        ear.rotation.z=-side*.26;
        cube(head,pink,side*.39,.52,.13,.13,.17,.037).rotation.z=side*.23;
      }
      cylinder(body,black,.43,.68,.48,.79,12);
      cube(body,pale,0,1.06,.438,.59,.57,.065);
      cube(body,pale,0,.72,.59,.49,.29,.035).rotation.x=-.42;
      for(const side of [-1,1]) cube(body,pink,side*.12,1.39,.431,.23,.13,.05).rotation.z=side*.37;
      break;
    case 'bubblegum':
      cylinder(head,pink,.52,.53,.083,.4).scale.z=.83;
      for(const side of [-1,1]) cube(head,hotPink,side*.37,.286,.547,.22,.057,.061).rotation.z=-side*.24;
      cylinder(body,violet,.52,.65,.32,.81,14);
      cube(body,hotPink,0,1.2,.42,.56,.2,.08);
      break;
    case 'pop':
      for(const side of [-1,1]) {
        cube(body,violet,side*.36,1.12,.39,.32,.72,.15);
        cube(body,cyan,side*.57,1.34,.31,.14,.23,.29);
        cube(head,cyan,side*.59,.04,0,.15,.3,.37);
      }
      cube(head,black,0,.314,.51,.91,.08,.06);
      cube(head,cyan,0,.314,.55,.69,.026,.022);
      break;
    case 'shuffle':
      cylinder(head,violet,.52,.53,.13,.48).scale.z=.83;
      cube(head,violet,0,.43,.48,.89,.07,.44);
      for(const {knee} of robot.limbs) {
        const shoe=cube(knee,cyan,0,-.30,.13,.38,.12,.48);
        pieces.push(shoe);
      }
      cube(body,hotPink,0,1.18,.43,.73,.12,.07).rotation.z=.43;
      break;
    default:
      for(const side of [-1,1]) cube(body,orange,side*.32,1.12,.409,.15,.61,.047);
      cylinder(head,leather,.37,.63,.18,.51);
      cube(head,orange,0,.53,.34,.31,.14,.05);
  }
  robot.wardrobe.set(style,pieces);
  return pieces;
}

export function dress(robots,style) {
  for (const robot of robots) {
    for (const pieces of robot.wardrobe?.values() || []) for(const item of pieces) item.visible=false;
    if (style) for(const item of costume(robot,style)) item.visible=true;
  }
}

export function createConcert(scene, workers, houseLights) {
  const stage=new THREE.Group();
  stage.position.set(0,6.2,0);
  stage.visible=false;
  scene.add(stage);
  const troupe=new THREE.Group();
  troupe.visible=false;
  scene.add(troupe);
  const floor=metal('#27304f',.28,.48);
  cube(stage, floor,0,-.19,0,10.6,.38,6);
  cube(stage, graphite,0,.79,-2.91,10.4,1.6,.18);
  for (const sign of [-1,1]) {
    cube(stage,cyan,sign*5.21,.012,0,.062,.05,5.92);
    cube(stage,hotPink,0,.013,sign*2.94,10.48,.035,.057);
    cube(stage,graphite,sign*4.7,2.44,-2.55,.22,4.88,.25);
  }
  cube(stage,graphite,0,4.81,-2.55,9.56,.23,.27);
  for(let i=0;i<16;i++) {
    const height=.24+.67*Math.sin(i*.67)**2;
    cube(stage,[cyan,hotPink,orange][i%3],(i-7.5)*.57,height/2+.11,-2.79,.19,height,.05);
  }
  const cast=[];
  const fill=new THREE.HemisphereLight('#cddcff','#c592db',1.24);
  stage.add(fill);
  const palette=[0xff569f,0x62dcff,0xffdf9a];
  const beamGeometry=new THREE.ConeGeometry(1,1,20,1,true);
  const spots=palette.map((color,i)=>{
    const lamp=new THREE.SpotLight(color,125,20,.35,.65,1.35);
    const source=new THREE.Vector3((i-1)*3.25,4.65,i===1?2.48:-2.44);
    lamp.position.copy(source);
    stage.add(lamp,lamp.target);
    const beam=new THREE.Mesh(beamGeometry,new THREE.ShaderMaterial({
      uniforms:{tint:{value:new THREE.Color(color)},strength:{value:.10}},
      vertexShader:`
        varying vec3 viewNormal;
        varying vec3 viewDirection;
        varying float height;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.);
          viewDirection = -view.xyz;
          viewNormal = normalMatrix * normal;
          height = position.y + .5;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader:`
        uniform vec3 tint;
        uniform float strength;
        varying vec3 viewNormal;
        varying vec3 viewDirection;
        varying float height;
        void main() {
          float center = abs(dot(normalize(viewNormal),normalize(viewDirection)));
          float opacity = center * center * smoothstep(0.,.36,height) * strength;
          gl_FragColor = vec4(tint, opacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide
    }));
    stage.add(beam);
    return {lamp,source,beam};
  });
  const direction=new THREE.Vector3();
  const ease=THREE.MathUtils.smootherstep;
  let savedLights=null;
  let background=null;
  const dimBackground=new THREE.Color('#0a0b19');
  let originalVisibility=[];
  return {
    start(onStage) {
      if (!cast.length) for(const [i,worker] of workers.entries()) {
        const robot=buildRobot(troupe,worker.id);
        robot.group.scale.setScalar(.88*robot.profile.size);
        cast.push(robot);
      }
      for(const [i,robot] of cast.entries()) {
        const row=i>=4;
        const depth = row ? (onStage ? -1.43 : -.68) : (onStage ? .71 : .79);
        robot.group.position.set(((i%4)-(row?1:1.5))*2.08,.025,depth);
        robot.danceHome ??= new THREE.Vector3();
        robot.danceHome.copy(robot.group.position);
        robot.group.rotation.y=0;
      }
      troupe.position.set(0,onStage?6.2:0,onStage?0:4.87);
      troupe.visible=true;
      originalVisibility=workers.map(robot=>robot.group.visible);
      for(const robot of workers) robot.group.visible=false;
      if (!onStage) return cast;
      savedLights=houseLights.map(light=>light.intensity);
      houseLights.forEach((light,i)=>{light.intensity=savedLights[i]*.13;});
      background=scene.background;
      scene.background=dimBackground;
      stage.visible=true;
      return cast;
    },
    update(beat,elapsed,duration) {
      const progress=elapsed/duration;
      const spread=ease(progress,.16,.32)*(1-ease(progress,.44,.55));
      const stagger=ease(progress,.43,.56)*(1-ease(progress,.71,.82));
      const finale=ease(progress,.80,.94);
      for (const [i,robot] of cast.entries()) {
        const side=Math.sign(robot.danceHome.x);
        const row=i>=4 ? -1 : 1;
        const outer=Math.min(1,Math.abs(robot.danceHome.x)/3.2);
        const rock=Math.sin(beat*Math.PI/4-i*.24);
        const position=robot.group.position.copy(robot.danceHome);
        position.x+=side*(spread*.43+finale*.25)+stagger*.24*rock;
        position.z+=row*(spread*.21+stagger*.21*rock)+finale*(1-outer)*.52;
        robot.group.rotation.y=-side*(spread*.16+finale*.24)+stagger*.24*rock;
      }
      if (!stage.visible) return;
      const accent=(.5+.5*Math.cos(beat*Math.PI*2))**4;
      fill.intensity=1.31+accent*.20;
      for(const [i,{lamp,source,beam}] of spots.entries()) {
        const angle=beat*(.24+i*.049)+i*2.1;
        const target=lamp.target.position;
        target.set(Math.sin(angle)*3.9,.14,Math.cos(angle*.77)*1.82);
        lamp.intensity=132+35*Math.sin(angle*1.6)+accent*46+finale*30;
        beam.material.uniforms.strength.value=.09+accent*.04;
        direction.subVectors(source,target);
        const length=direction.length();
        beam.position.copy(source).lerp(target,.5);
        beam.quaternion.setFromUnitVectors(yAxis,direction.normalize());
        beam.scale.set(length*.36,length,length*.36);
      }
    },
    stop() {
      if (!troupe.visible) return;
      dress(cast,null);
      troupe.visible=false;
      workers.forEach((robot,i)=>{robot.group.visible=originalVisibility[i];});
      if(stage.visible) {
        stage.visible=false;
        houseLights.forEach((light,i)=>{light.intensity=savedLights[i];});
        scene.background=background;
      }
    }
  };
}
