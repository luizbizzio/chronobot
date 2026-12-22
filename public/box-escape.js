import * as THREE from '/vendor/three.module.js';
import {buildAvatar,cube,releaseVisual} from './factory.js';
import {resetPose,setFace} from './show.js';
import {escapeLines,followerHasGift} from './box-escape-lines.js';
import {playGlassImpact,playGiftChime} from './speech.js';
import {keepFeetAboveFloor} from './robot-motion.js';

export function createBoxEscape(scene,stacker,renderer,onLine) {
  let current=null,next=25,requested=null,count=0;
  const stageElement=document.getElementById('stage');
  const point=new THREE.Vector3(),front=new THREE.Vector3(),cameraUp=new THREE.Vector3(),cameraRight=new THREE.Vector3();
  const impactScene=new THREE.Scene();
  const impactCamera=new THREE.OrthographicCamera(-.22,.22,.39,-.39,.1,10);
  impactCamera.position.set(0,0,3);impactCamera.lookAt(0,0,0);
  impactScene.add(new THREE.HemisphereLight('#ffffff','#77778e',2));
  const light=new THREE.DirectionalLight('#fff2dd',2.2);light.position.set(-2,3,4);impactScene.add(light);
  const viewport=new THREE.Vector4(),scissor=new THREE.Vector4();
  let impacts=0,glassSounds=0;
  function kickPose(event,age) {
    const wind=THREE.MathUtils.smootherstep(age,0,.12);
    const strike=THREE.MathUtils.smootherstep(age,.12,.21);
    const recover=THREE.MathUtils.smootherstep(age,.29,.58);
    const force=1-recover,robot=event.robot;
    robot.body.position.y=-.11*wind*force;
    robot.body.position.z=.14*strike*force;
    robot.body.rotation.y=(-.35*wind+.66*strike)*force;
    robot.body.rotation.x=(-.10*wind-.19*strike)*force;
    robot.body.rotation.z=-.11*strike*force;
    robot.limbs[1].leg.rotation.x=(.72*wind-2.48*strike)*force;
    robot.limbs[1].knee.rotation.x=.86*wind*(1-strike)*force;
    robot.limbs[0].knee.rotation.x=.65*wind*force;
    robot.limbs[0].arm.rotation.x=-.65*wind*force;
    robot.limbs[1].arm.rotation.x=.65*strike*force;
    robot.head.rotation.x=-.12*strike*force;
    keepFeetAboveFloor(robot);
  }
  function hitGlass(event) {
    impactScene.add(event.avatar.group);
    event.avatar.group.quaternion.identity();
    event.avatar.group.position.set(0,-1.42,0);
    event.frames=[event.robot];
    impacts++;
    if(playGlassImpact())glassSounds++;
    phase('impact');
  }
  function phase(name) {current.phase=name;current.time=0;}
  function speak(key,actor,after) {
    const event=current;
    event.waiting=true;
    onLine({kind:'scene',actor,scene:event,lineKey:key,reply:escapeLines[key],
      audioUrl:'/api/escape-voice/'+key+'.wav?actor='+actor.id,
      onComplete:()=>{if(current===event){event.waiting=false;phase(after);}}});
  }
  function finish() {
    const event=current;
    releaseVisual(event.avatar.group);
    for(const bit of event.bits)releaseVisual(bit);
    stageElement?.classList.remove('glass-impact');
    if(event.given) {
      event.job.crate.group.visible=true;event.job.root.rotation.set(0,event.yaw,0);
    } else stacker.releaseEscaped();
    resetPose(stacker.robot);setFace(stacker.robot,null);
    current=null;
  }
  return {
    cancel(){
      requested=null;
      if(!current)return;
      const event=current;current=null;
      releaseVisual(event.avatar.group);
      for(const bit of event.bits)releaseVisual(bit);
      stageElement?.classList.remove('glass-impact');
      event.job.crate.group.visible=true;event.job.root.rotation.set(0,event.yaw,0);
      resetPose(stacker.robot);setFace(stacker.robot,null);
    },
    request(kind='fact'){requested=kind;next=0;},
    get current(){return current;},
    get active(){return Boolean(current);},
    update(dt,now,allowed,camera,speaker,amplitude) {
      if(!current && allowed && stacker.phase==='carry' && stacker.job && now>=next) {
        if(!requested && Math.random()>.055){next=now+6;return;}
        const job=stacker.job,robot=stacker.robot;
        const avatar=buildAvatar(job.person,job.serial || 0);
        scene.add(avatar.group);
        front.set(Math.sin(robot.group.rotation.y),0,Math.cos(robot.group.rotation.y));
        const origin=robot.group.position.clone().addScaledVector(front,1.12);
        avatar.group.position.copy(origin);avatar.group.scale.setScalar(.01);
        const voice=job.person.avatarStyle==='feminine' ? 'mimi' : 'byte';
        const actor={...avatar,id:voice,profile:{name:job.person.handle ? '@'+job.person.handle : job.person.name,color:avatar.hairColor},body:avatar.group};
        current={id:'boxEscape',job,robot,avatar,actor,origin,bits:[],phase:'shake',time:0,waiting:false,
          given:false,forced:requested,yaw:job.root.rotation.y,frames:[robot,actor],focus:origin.clone().setY(1),priority:86,front:robot.group.rotation.y+.75};
        requested=null;next=now+75+Math.random()*70;count++;
      }
      if(!current)return;
      const event=current,robot=event.robot;
      event.time+=dt;
      resetPose(robot);
      if(event.waiting) {
        if(speaker===event.actor)event.avatar.mouth.scale.y=.018+amplitude*.055;
        return;
      }
      const t=event.time;
      if(event.phase==='shake') {
        event.job.root.rotation.z=Math.sin(t*32)*(.08+t*.055);
        robot.head.rotation.z=Math.sin(t*23)*.08;
        robot.limbs[0].arm.rotation.x=robot.limbs[1].arm.rotation.x=-1.1;
        robot.body.rotation.z=-Math.sin(t*32)*.045;setFace(robot,'?!');
        if(t>2.2)phase('tear');
      } else if(event.phase==='tear') {
        if(!event.bits.length) {
          event.job.crate.group.visible=false;
          const material=event.job.crate.storedParts[0]?.material;
          for(let i=0;i<8;i++) {
            const bit=cube(scene,material,0,0,0,.35,.40,.035);
            bit.position.copy(event.job.root.position);
            event.bits.push(bit);
          }
        }
        event.avatar.group.scale.setScalar(Math.min(1,t*2));
        event.avatar.group.position.copy(event.origin);event.avatar.group.position.y=Math.sin(Math.min(1,t)*Math.PI)*1.4;
        event.avatar.group.rotation.y=Math.atan2(robot.group.position.x-event.origin.x,robot.group.position.z-event.origin.z);
        for(const [i,bit] of event.bits.entries()) {
          const angle=i*Math.PI/4;
          bit.position.copy(event.job.root.position).add(point.set(Math.cos(angle)*t,.2+Math.sin(t*Math.PI)*.6,Math.sin(angle)*t));
          bit.position.y=Math.max(.035,bit.position.y-t*1.3);
          bit.rotation.set(i+t*4,t*3,angle);bit.scale.setScalar(Math.max(0,1-t*.6));
        }
        if(t>1.4)speak('question',robot,'answer');
      } else if(event.phase==='answer') {
        // Tests select a branch on a simulated follower. Real followers use their registered gift count.
        event.given=followerHasGift(event.job.person,event.forced);
        speak(event.given ? 'yes' : 'no',event.actor,'response');
      } else if(event.phase==='response') {
        setFace(robot,event.given ? '^_^' : 'T_T');
        speak(event.given ? 'happy' : 'sad',robot,event.given ? 'hug' : 'kick');
      } else if(event.phase==='hug') {
        const close=Math.min(1,t*1.5);
        event.avatar.group.position.copy(event.origin).lerp(robot.group.position,close*.55);
        for(const limb of robot.limbs){limb.arm.rotation.x=-1.35;limb.elbow.rotation.x=-1;}
        for(const limb of event.avatar.limbs)limb.arm.rotation.x=-1.4;
        setFace(robot,'^_^');
        if(t>2.6) {
          event.avatar.group.scale.setScalar(Math.max(.01,1-(t-2.6)*2));
          if(t>3.2)finish();
        }
      } else if(event.phase==='kick') {
        event.frames=[robot];setFace(robot,'T_T');
        kickPose(event,t);
        front.set(Math.sin(robot.group.rotation.y),0,Math.cos(robot.group.rotation.y));
        event.avatar.group.position.copy(event.origin).addScaledVector(front,-.24*THREE.MathUtils.smootherstep(t,0,.12));
        event.avatar.head.rotation.x=-.14*THREE.MathUtils.smootherstep(t,.12,.21);
        if(t>=.21) {
          event.flightStart=event.avatar.group.position.clone();
          event.flightRotation=event.avatar.group.quaternion.clone();
          playGiftChime('impact',.28);
          phase('fly');
        }
      } else if(event.phase==='fly') {
        const p=Math.min(1,t/.28),travel=.12*p+.88*p*p;
        kickPose(event,.21+t);
        camera.getWorldDirection(front);
        cameraUp.set(0,1,0).applyQuaternion(camera.quaternion);
        cameraRight.set(1,0,0).applyQuaternion(camera.quaternion);
        point.copy(camera.position).addScaledVector(front,.75).addScaledVector(cameraUp,-1.42);
        event.avatar.group.position.lerpVectors(event.flightStart,point,travel)
          .addScaledVector(cameraUp,Math.sin(p*Math.PI)*.55)
          .addScaledVector(cameraRight,Math.sin(p*Math.PI)*.22);
        event.avatar.group.quaternion.slerpQuaternions(event.flightRotation,camera.quaternion,THREE.MathUtils.smootherstep(p,0,.85));
        event.avatar.group.rotateZ(Math.sin(p*Math.PI)*.85);
        for(const limb of event.avatar.limbs) {
          limb.arm.rotation.x=-1.9;limb.arm.rotation.z=limb.s*(.65+Math.sin(t*32)*.25);
          limb.leg.rotation.x=limb.s*.85;
        }
        if(p===1)hitGlass(event);
      } else if(event.phase==='impact') {
        kickPose(event,.49+t);
        const squash=Math.exp(-t*15),vibration=Math.sin(t*62)*Math.exp(-t*12);
        event.avatar.head.scale.set(1.04+.18*squash,1.34+.21*squash,.46-.18*squash);
        event.avatar.head.rotation.set(.04*vibration,.06*vibration,-.025*vibration);
        event.avatar.group.position.set(vibration*.018,-1.42+vibration*.015,0);
        for(const limb of event.avatar.limbs){limb.arm.rotation.z=-limb.s*2.55;limb.arm.rotation.x=-.25;}
        if(t>.55)phase('slide');
      } else if(event.phase==='slide') {
        const p=Math.min(1,t/1.1);
        event.avatar.group.position.set(Math.sin(t*9)*.025,-1.42-p*p*2.6,0);
        event.avatar.group.rotation.z=p*.17;
        event.avatar.head.scale.set(1.04,1.34,.46);
        for(const limb of event.avatar.limbs)limb.arm.rotation.z=-limb.s*(2.55-p*.6);
        if(p===1)finish();
      }
    },
    renderImpact() {
      const impacting=Boolean(current && ['impact','slide'].includes(current.phase));
      stageElement?.classList.toggle('glass-impact',impacting);
      if(!impacting)return;
      const aspect=renderer.domElement.width/renderer.domElement.height;
      impactCamera.left=-.39*aspect;impactCamera.right=.39*aspect;impactCamera.updateProjectionMatrix();
      const target=renderer.getRenderTarget(),autoClear=renderer.autoClear,test=renderer.getScissorTest();
      renderer.getViewport(viewport);renderer.getScissor(scissor);
      try {
        renderer.setRenderTarget(null);renderer.setScissorTest(false);
        renderer.setViewport(0,0,renderer.domElement.width,renderer.domElement.height);
        renderer.autoClear=false;renderer.clearDepth();renderer.render(impactScene,impactCamera);
      } finally {
        renderer.autoClear=autoClear;renderer.setRenderTarget(target);
        renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(test);
      }
    },
    diagnostics(){return {count,phase:current?.phase || null,given:current?.given ?? null,impacts,glassSounds};}
  };
}
