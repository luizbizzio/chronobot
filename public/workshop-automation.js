import * as THREE from '/vendor/three.module.js';
import { cube, batchStatic, shadow } from './factory.js';
import { dark, graphite, steel, shell, yellow, lightMaterial, metal } from './workshop.js';
import { auxiliaryCells } from './layout.js';
import { springRelease } from './animation-curves.js';

const card = metal('#bb916e',.04,.72);
const teal = lightMaterial('#77e7ee');
const amber = lightMaterial('#ffce72');
const smooth = THREE.MathUtils.smootherstep;
const slatGeometry = new THREE.BoxGeometry(.13,.043,1.48);

export function createWorkshopAutomation(scene) {
  const stations=[];
  for (const {x,z} of auxiliaryCells) {
    const group=new THREE.Group();
    group.position.set(x,0,z);
    group.rotation.y=-Math.sign(x)*.12;
    scene.add(group);
    shadow(group,0,.018,0,6.1,3.25);
    cube(group,graphite,0,.37,0,5.4,.71,2.12);
    cube(group,steel,0,.73,0,5.4,.15,2.07);
    cube(group,dark,0,.81,0,4.9,.045,1.48);
    for (const end of [-1,1]) {
      cube(group,shell,end*2.4,1.53,-.74,.31,1.58,.43);
      cube(group,yellow,end*2.4,.83,0,.36,.24,1.96);
    }
    cube(group,steel,0,2.37,-.74,5.16,.31,.46);
    cube(group,teal,0,2.43,-.495,4.94,.062,.018);
    for (let x=-2.53;x<2.6;x+=.29) {
      cube(group,yellow,x,.74,1.066,.12,.12,.022).rotation.z=-.54;
    }
    const carriage=new THREE.Group(), gripper=new THREE.Group(), load=new THREE.Group();
    const rollers=new THREE.InstancedMesh(slatGeometry,steel,16);
    rollers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    rollers.frustumCulled=false;
    group.add(rollers);
    group.add(carriage,load);
    carriage.add(gripper);
    cube(carriage,shell,0,2.25,-.67,.63,.36,.77);
    cube(carriage,amber,0,2.25,-.276,.28,.086,.022);
    cube(gripper,graphite,0,.07,0,.59,.14,.61);
    const jaws=[-1,1].map(sign=>cube(gripper,yellow,sign*.29,-.06,0,.14,.31,.45));
    const piston=cube(carriage,steel,0,1.64,-.16,.12,1,.13);
    cube(carriage,steel,0,2.12,-.40,.27,.17,.66);
    cube(load,card,0,0,0,.55,.41,.66);
    cube(load,shell,0,.211,0,.09,.025,.66);
    cube(load,shell,0,0,.338,.24,.11,.014);
    batchStatic(group,new Set([carriage,load]));
    stations.push({carriage,gripper,piston,jaws,load,rollers,offset:0,previousTravel:0});
  }

  let clock=0;
  const transform=new THREE.Matrix4();
  return function animate(dt) {
    clock+=dt;
    for (const [i,station] of stations.entries()) {
      const {carriage,gripper,piston,jaws,load,rollers}=station;
      const phase=(clock+i*4.6)%10.4;
      const lift=smooth(phase,2,3.15);
      const crossing=smooth(phase,3.35,6.05);
      const lowering=smooth(phase,6.05,7.13);
      const returnLift=smooth(phase,7.65,8.25);
      const returning=smooth(phase,8.3,10.37);
      const down=smooth(phase,1.05,1.75)-lift+lowering-returnLift;
      const hold=smooth(phase,1.72,1.98)-smooth(phase,7.14,7.45);
      carriage.position.x=-1.57+3.14*(crossing-returning);
      const settle=springRelease(THREE.MathUtils.clamp((phase-1.75)/.42,0,1))+
        springRelease(THREE.MathUtils.clamp((phase-7.13)/.46,0,1));
      gripper.position.set(0,1.85-down*.63-.055*settle,.57);
      piston.position.y=(gripper.position.y+2.09)/2;
      piston.scale.y=2.11-gripper.position.y;
      for (const [j,jaw] of jaws.entries()) jaw.position.x=(j ? 1 : -1)*(.405-hold*.10);
      const delivered=smooth(phase,7.55,8.85);
      const incoming=smooth(phase,0,1.06);
      load.position.set(-2.61+incoming*1.04+crossing*3.14+delivered*1.04,.995+(lift-lowering)*.63,-.10);
      load.visible=phase>.065 && phase<8.85;
      const travel=(incoming+delivered)*1.04;
      if (travel<station.previousTravel) station.offset+=2.08;
      if (travel!==station.previousTravel || !station.ready) {
        for (let j=0;j<rollers.count;j++) {
          const x=-2.45+(j*4.9/rollers.count+station.offset+travel)%4.9;
          rollers.setMatrixAt(j,transform.makeTranslation(x,.825,0));
        }
        rollers.instanceMatrix.needsUpdate=true;
        station.previousTravel=travel;
        station.ready=true;
      }
    }
  };
}
