import * as THREE from '/vendor/three.module.js';
import { cube, drum, shadow } from './factory.js';
import { dark, graphite, shell, steel, lightMaterial } from './workshop.js';
import { floorWidth, floorLength, padSize } from './layout.js';
import { createNavigation } from './navigation.js';
import { walkCycle } from './robot-motion.js';
import { resetPose, setFace } from './show.js';
import { circleBlocksSegment, rectangleBlocksSegment } from './ground-collision.js';

const up=new THREE.Vector3(0,1,0);
const humanDock={x:3.4,z:padSize/2+1.25};
const vacuumDock={x:2.12,z:padSize/2+.67};

export function createMaintenance(scene,robots,loads,platforms=()=>[]) {
  const outlet=new THREE.Group();
  outlet.name='Tomada de recarga';
  outlet.position.set(2.12,.22,padSize/2+.075);
  scene.add(outlet);
  cube(outlet,steel,0,0,0,.65,.41,.12);
  cube(outlet,shell,0,0,.073,.50,.30,.045);
  for(const x of [-.07,.07])cube(outlet,dark,x,.015,.10,.043,.10,.016);
  cube(outlet,dark,0,-.085,.10,.042,.042,.016);
  const status=cube(outlet,lightMaterial('#5fffb9'),.20,.09,.103,.052,.052,.018);
  const vacuum=new THREE.Group();
  vacuum.name='Pózinho';
  vacuum.userData.cameraActor=true;
  vacuum.position.set(-11.7,0,2.1);
  scene.add(vacuum);
  shadow(vacuum,0,.013,0,1.22,1.22);
  drum(vacuum,dark,0,.095,0,.47,.16);
  drum(vacuum,shell,0,.185,0,.44,.15);
  drum(vacuum,graphite,0,.265,0,.34,.027);
  drum(vacuum,steel,0,.291,-.07,.095,.065);
  const indicator=lightMaterial('#6ef4ed');
  cube(vacuum,indicator,0,.286,.16,.15,.02,.07);
  const brush=new THREE.Group();
  brush.position.set(.34,.035,.32);
  vacuum.add(brush);
  for(let i=0;i<3;i++) {
    const bristle=cube(brush,dark,0,0,.09,.025,.018,.26);
    bristle.rotation.y=i*Math.PI*2/3;
  }
  const cable=new THREE.InstancedMesh(new THREE.CylinderGeometry(.026,.026,1,6),dark,15);
  cable.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cable.frustumCulled=false;
  cable.visible=false;
  scene.add(cable);
  const plug=new THREE.Group();
  cube(plug,graphite,0,0,0,.12,.16,.14);
  scene.add(plug);
  plug.visible=false;
  const navigation=createNavigation(scene), floorNavigation=createNavigation(scene,{height:.32});
  const position=new THREE.Vector3(),candidate=new THREE.Vector3(),direction=new THREE.Vector3();
  const socket=outlet.position.clone().add(new THREE.Vector3(0,0,.13));
  const end=new THREE.Vector3(),start=new THREE.Vector3(),finish=new THREE.Vector3(),middle=new THREE.Vector3();
  const transform=new THREE.Matrix4(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3(1,1,1);
  let clock=0,next=22+Math.random()*15,current=null,requested=null;
  let heading=Math.random()*Math.PI*2,turn=0,vacuumRoute=null,bumps=0,charges=0;
  let travelled=0,stalled=0;

  function dynamicClear(a,b,radius,ignore) {
    for(const pad of platforms()) {
      const p=pad.group.position,half=padSize/2+radius;
      if(rectangleBlocksSegment(a,b,p,half))return false;
    }
    for(const robot of robots) {
      if(robot===ignore || !robot.group.visible)continue;
      const p=robot.group.getWorldPosition(position),r=radius+.46*robot.group.scale.x+.10;
      if(circleBlocksSegment(a,b,p,r))return false;
    }
    for(const load of loads()) {
      load.root.getWorldPosition(position);
      if(position.y>.7 || position.y<-.1)continue;
      if(circleBlocksSegment(a,b,position,radius+.63))return false;
    }
    return true;
  }
  function vacuumClear(a,b) {
    return Math.abs(b.x)<floorWidth/2-.8 && Math.abs(b.z)<floorLength/2-.8 &&
      floorNavigation.clear(a,b,.48) && dynamicClear(a,b,.48);
  }
  function movePath(object,path,speed,dt,radius,actor) {
    if(!path)return false;
    if(!path.length)return true;
    const goal=path[0],dx=goal.x-object.position.x,dz=goal.z-object.position.z;
    const gap=Math.hypot(dx,dz),step=Math.min(gap,speed*dt);
    const yaw=Math.atan2(dx,dz);
    const error=Math.atan2(Math.sin(yaw-object.rotation.y),Math.cos(yaw-object.rotation.y));
    object.rotation.y+=error*(1-Math.exp(-dt*8));
    if(actor && Math.abs(error)>.32) {actor.state='WALKING';return false;}
    candidate.copy(object.position);
    if(gap>0) {
      candidate.x+=dx/gap*step;
      candidate.z+=dz/gap*step;
    }
    const clear=actor ? navigation.clear(object.position,candidate,radius) && dynamicClear(object.position,candidate,radius,actor) :
      vacuumClear(object.position,candidate);
    if(!clear)return false;
    object.position.copy(candidate);
    if(actor) {
      current.distance+=step;
      walkCycle(actor,current.distance,Math.min(1,gap*3));
      actor.head.rotation.y=0;
      actor.state='WALKING';
    }
    if(gap<.025 || step===gap)path.shift();
    return !path.length;
  }
  function cablePose(actor,toVacuum) {
    if(toVacuum)end.copy(vacuum.position).add(new THREE.Vector3(0,.26,-.35));
    else actor.group.localToWorld(end.set(.23,1.14,.40));
    for(let i=0;i<15;i++) {
      const point=(t,target)=>{
        target.lerpVectors(socket,end,t);
        target.y-=Math.sin(t*Math.PI)*Math.min(.18,Math.max(.02,target.y-.07));
        target.x+=Math.sin(t*Math.PI)*.13;
      };
      point(i/15,start);point((i+1)/15,finish);
      middle.copy(start).add(finish).multiplyScalar(.5);
      direction.subVectors(finish,start);
      scale.set(1,direction.length(),1);
      rotation.setFromUnitVectors(up,direction.normalize());
      cable.setMatrixAt(i,transform.compose(middle,rotation,scale));
    }
    cable.instanceMatrix.needsUpdate=true;
    plug.position.copy(end);
  }
  function walkActor(work,dt,speed) {
    const group=work.robot.group,beforeX=group.position.x,beforeZ=group.position.z;
    const arrived=movePath(group,work.path,speed,dt,work.radius,work.robot);
    work.stalled=Math.hypot(group.position.x-beforeX,group.position.z-beforeZ)<.00001 ? (work.stalled || 0)+dt : 0;
    if(!arrived && work.stalled>1.2) {
      const target=work.phase==='return' ? work.home : humanDock;
      work.path=navigation.route(group.position,target,work.radius,(a,b)=>dynamicClear(a,b,work.radius,work.robot));
      work.stalled=0;
    }
    return arrived;
  }
  function returnHome() {
    if(!current || current.phase==='return')return;
    current.phase='return';current.elapsed=0;
    current.path=navigation.route(current.robot.group.position,current.home,current.radius,
      (a,b)=>dynamicClear(a,b,current.radius,current.robot));
    cable.visible=plug.visible=false;
    if(current.kind==='vacuum')vacuumRoute=floorNavigation.route(vacuum.position,{x:vacuumDock.x,z:vacuumDock.z+1.25},.48,
      (a,b)=>dynamicClear(a,b,.48));
    heading=Math.PI*.2;
  }
  function begin(available) {
    const eligible=robots.filter(robot=>robot.group.visible && available(robot));
    const robot=eligible[Math.floor(Math.random()*eligible.length)];
    if(!robot)return;
    const home=robot.group.getWorldPosition(new THREE.Vector3());
    const radius=Math.max(.38,.50*robot.group.getWorldScale(scale).x);
    const clearance=(a,b)=>dynamicClear(a,b,radius,robot);
    const path=navigation.route(home,humanDock,radius,clearance);
    if(!path)return;
    if(!navigation.route(humanDock,home,radius,clearance))return;
    const kind=requested || (Math.random()<.42 ? 'vacuum' : 'robot');
    const route=kind==='vacuum' ? floorNavigation.route(vacuum.position,vacuumDock,.48,(a,b)=>dynamicClear(a,b,.48)) : null;
    if(kind==='vacuum' && !route)return;
    current={id:'charging',robot,kind,phase:'approach',path,home,
      parent:robot.group.parent,localHome:robot.group.position.clone(),radius,
      yaw:robot.group.rotation.y,distance:0,elapsed:0,frames:[robot],focus:socket.clone(),front:Math.PI-.8,
      priority:58,definition:{name:kind==='vacuum' ? 'Recarga do Pózinho' : 'Pausa para recarregar'}};
    scene.attach(robot.group);
    requested=null;
    if(route)vacuumRoute=route;
  }
  function stepVacuum(dt) {
    const docked=current?.kind==='vacuum' && current.phase==='charge';
    indicator.color.set(docked ? '#9fff78' : '#6ef4ed');
    if(docked)return;
    brush.rotation.y+=dt*15;
    if(vacuumRoute?.length) {
      const beforeX=vacuum.position.x,beforeZ=vacuum.position.z;
      movePath(vacuum,vacuumRoute,1.5,dt,.48);
      if(Math.hypot(beforeX-vacuum.position.x,beforeZ-vacuum.position.z)<.00001)stalled+=dt;
      else stalled=0;
      if(stalled>2) {
        vacuumRoute=floorNavigation.route(vacuum.position,vacuumRoute.at(-1),.48,(a,b)=>dynamicClear(a,b,.48));
        stalled=0;
      }
      return;
    }
    if(current?.kind==='vacuum' && current.phase==='approach') {
      if(Math.hypot(vacuum.position.x-vacuumDock.x,vacuum.position.z-vacuumDock.z)>.12) {
        stalled+=dt;
        if(stalled>1.2) {
          vacuumRoute=floorNavigation.route(vacuum.position,vacuumDock,.48,(a,b)=>dynamicClear(a,b,.48));
          stalled=0;
        }
      }
      return;
    }
    turn=Math.max(0,turn-dt);
    if(turn>0) {
      vacuum.rotation.y+=Math.atan2(Math.sin(heading-vacuum.rotation.y),Math.cos(heading-vacuum.rotation.y))*(1-Math.exp(-dt*9));
      return;
    }
    candidate.copy(vacuum.position).addScaledVector(direction.set(Math.sin(heading),0,Math.cos(heading)),dt*1.05);
    if(vacuumClear(vacuum.position,candidate)) {
      travelled+=vacuum.position.distanceTo(candidate);
      vacuum.position.copy(candidate);
    } else {
      bumps++;
      let found=false;
      const original=heading;
      for(let i=0;i<12;i++) {
        heading=original+(Math.random()<.5 ? -1 : 1)*(.6+Math.random()*2.5);
        candidate.copy(vacuum.position).addScaledVector(direction.set(Math.sin(heading),0,Math.cos(heading)),.18);
        if(vacuumClear(vacuum.position,candidate)){found=true;break;}
      }
      if(!found)heading=original+Math.PI;
      turn=.3;
    }
    const facing=vacuum.rotation.y;
    vacuum.rotation.y+=Math.atan2(Math.sin(heading-facing),Math.cos(heading-facing))*(1-Math.exp(-dt*9));
  }
  return {
    stop(){
      requested=null;vacuumRoute=null;cable.visible=plug.visible=false;
      if(current){resetPose(current.robot);setFace(current.robot,null);current.robot.state='IDLE';}
      current=null;
    },
    request(kind){if(['robot','vacuum'].includes(kind)){requested=kind;next=clock;}},
    has:robot=>current?.robot===robot,
    get current(){return current;},
    update(dt,env) {
      if(!dt)return;
      clock+=dt;
      if(!current && clock>=next && env.allowed) {
        begin(env.available);
        next=clock+45+Math.random()*65;
      }
      if(current && env.interrupt)returnHome();
      stepVacuum(dt);
      if(!current)return;
      const work=current,actor=work.robot;
      work.elapsed+=dt;
      resetPose(actor);
      if(work.phase==='approach') {
        const arrived=walkActor(work,dt,2.1);
        const vacuumArrived=Math.hypot(vacuum.position.x-vacuumDock.x,vacuum.position.z-vacuumDock.z)<.12;
        if(arrived && (work.kind==='robot' || vacuumArrived)) {
          work.phase='charge';work.elapsed=0;
        } else if(work.elapsed>35)returnHome();
      } else if(work.phase==='charge') {
        actor.state='CHARGING';
        actor.group.rotation.y=THREE.MathUtils.damp(actor.group.rotation.y,Math.PI,7,dt);
        actor.head.rotation.x=.27;
        actor.limbs[1].arm.rotation.x=-.85;
        actor.limbs[1].elbow.rotation.x=-.72;
        setFace(actor,'⚡');
        cable.visible=plug.visible=work.elapsed>.6;
        cablePose(actor,work.kind==='vacuum');
        status.visible=Math.sin(clock*5)>.1;
        if(work.elapsed>8.5){charges++;returnHome();}
      } else {
        status.visible=true;
        if(walkActor(work,dt,2.3)) {
          work.parent.attach(actor.group);
          actor.group.position.copy(work.localHome);
          actor.group.rotation.y=work.yaw;resetPose(actor);setFace(actor,null);actor.state='IDLE';current=null;
        }
      }
    },
    diagnostics(){return {vacuum:{x:vacuum.position.x,z:vacuum.position.z,bumps,distance:travelled},
      charging:current ? {actor:current.robot.id,kind:current.kind,phase:current.phase} : null,charges};}
  };
}
