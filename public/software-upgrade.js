import * as THREE from '/vendor/three.module.js';
import { cube } from './factory.js';
import { resetPose, setFace } from './show.js';
import { softwareUpdated } from './ambient.js';

const shell=new THREE.MeshStandardMaterial({color:'#4c84df',metalness:.45,roughness:.41});
const contact=new THREE.MeshStandardMaterial({color:'#c9d6dc',metalness:.56});
const socket=new THREE.MeshBasicMaterial({color:'#152133'});
const indicator=new THREE.MeshBasicMaterial({color:'#60ecb4'});

export function createUpgrade(robot, onSpeech) {
  const drive=new THREE.Group();
  robot.body.add(drive);
  cube(drive,shell,0,0,0,.15,.10,.30);
  cube(drive,contact,0,0,-.19,.115,.072,.12);
  cube(drive,indicator,0,.053,.032,.063,.012,.15);
  const port=cube(robot.body,socket,.29,1.06,.379,.135,.09,.032);
  drive.visible=port.visible=false;
  const acquired=new THREE.Vector3(.64,.72,.47);
  const plugged=new THREE.Vector3(.29,1.06,.635);
  let pending=0, time=0, active=false, completed=0;
  function finish() {
    drive.visible=port.visible=false;
    resetPose(robot);
    setFace(robot,null);
    robot.state='IDLE';
    active=false;
    completed++;
  }
  return {
    cancel(){
      pending=0;active=false;drive.visible=port.visible=false;
      resetPose(robot);setFace(robot,null);robot.state='IDLE';
    },
    request() { pending++; },
    start() {
      if (active || !pending) return;
      pending--;
      time=0;
      active=drive.visible=port.visible=true;
    },
    tick(dt) {
      if (!active) return;
      time+=dt;
      const p=THREE.MathUtils.smoothstep(time,.34,1.2);
      drive.position.lerpVectors(acquired,plugged,p);
      drive.position.y+=Math.sin(p*Math.PI)*.14;
      drive.rotation.y=(1-p)*.31;
      resetPose(robot);
      robot.state='SPECIAL_EVENT';
      const right=robot.limbs[1];
      right.arm.rotation.x=-.23-p*.54;
      right.elbow.rotation.x=-.26-p*.58;
      robot.head.rotation.x=.27*(1-p);
      setFace(robot,time>=1.2?'⇩':':D');
      if(time>=2.7) {
        finish();
        onSpeech(softwareUpdated);
      }
    },
    get active(){ return active; },
    get pending(){ return pending; },
    status(){ return {active,pending,completed,time}; }
  };
}
