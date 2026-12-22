import * as THREE from '/vendor/three.module.js';
import {standUpright,facePoint,facingError} from './robot-orientation.js';
import {createFarewellSlip} from './farewell-slip.js';
import {createNavigation} from './navigation.js';
import {resetPose,setFace} from './show.js';
import {walkCycle,animateRobotFaces,keepFeetAboveFloor} from './robot-motion.js';
import {chorusVoiceLevel} from './farewell-policy.js';
import {prepareSpeech,playSpeech,getAudioContext} from './speech.js';
import {formationQueueBlocked} from './farewell-traffic.js';
import {prepareFarewellVoices,playFarewellChorus} from './farewell-audio.js';
import {farewellLines} from './farewell-lines.js';

const ease=p=>THREE.MathUtils.smootherstep(Math.min(1,Math.max(0,p)),0,1);
export function createFarewell({scene,robots,renderer,captions,settings,stage,black,rendererId,onComplete,services={prepare:prepareSpeech,play:playSpeech,getContext:getAudioContext,media:url=>new Audio(url)}}) {
  const camera=new THREE.PerspectiveCamera(50,settings.graphics.width/settings.graphics.height,.1,180);
  let navigation=createNavigation(scene);
  const eye=new THREE.Vector3(), aim=new THREE.Vector3(), originEye=new THREE.Vector3(), originAim=new THREE.Vector3();
  const slip=createFarewellSlip();
  let slipBlend=0;const slipFocus=new THREE.Vector3(),slipEye=new THREE.Vector3(),slipAim=new THREE.Vector3();
  const chrono=robots.find(robot=>robot.id==='chrono');
  let request=null,phase='idle',elapsed=0,phaseTime=0,introDone=false,chorusDone=false,choirReady=false,blackSent=false;
  let audioError=null;
  const audioFailed=error=>{audioError=String(error?.message || error).slice(0,180);console.warn('[Despedida] Áudio',error);};
  let members=[],voice=null,amplitude=()=>0,controller,blobs=[],audios=[],routesFailed=[];
  function movePhase(next){phase=next;phaseTime=0;}
  const api=(phase)=>fetch('/api/operator/finish-live/progress',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({id:request.id,rendererId,phase}),signal:AbortSignal.timeout(5000)});
  async function prepareChoir() {
    try {
      await prepareFarewellVoices(robots,{prepare:services.prepare,media:services.media,signal:controller.signal,
        onReady(item,data){blobs.push(data.url);audios.push(item);},onError:audioFailed});
    }catch(error){audioFailed(error);}
    finally{choirReady=true;}
  }
  async function intro() {
    const deadline=setTimeout(()=>controller.abort(),18000);
    try {
      const prepared=await services.prepare('/api/farewell-voice/intro/chrono.wav',controller.signal,4000);
      if(prepared)blobs.push(prepared.url);
      voice=chrono;
      await services.play({reply:farewellLines.intro,audioUrl:prepared?.url,actor:chrono,renderedVoice:true},(sample,clock)=>{
        amplitude=sample;captions.start(farewellLines.intro,chrono.profile.name,prepared?.words,clock,chrono.profile.color);
      },controller.signal);
    }catch(error){audioFailed(error);}
    finally {clearTimeout(deadline);voice=null;amplitude=()=>0;introDone=true;captions.clear();}
  }
  function plan() {
    navigation=createNavigation(scene);
    const xOf=robot=>robot.group.visible ? robot.group.getWorldPosition(new THREE.Vector3()).x : robot.id==='thief' ? -14 : 14;
    const workers=robots.filter(robot=>!['chrono','byte','bip','thief','boss'].includes(robot.id)).sort((a,b)=>xOf(a)-xOf(b));
    const support=robots.filter(robot=>['byte','bip','thief','boss'].includes(robot.id)).sort((a,b)=>xOf(a)-xOf(b));
    const ordered=[...workers.slice(0,2),chrono,...workers.slice(2),...support];
    members=ordered.map((robot,i)=>{
      const wasVisible=robot.group.visible;
      scene.attach(robot.group);standUpright(robot.group);robot.group.visible=true;resetPose(robot);setFace(robot,null);
      if(!wasVisible)robot.group.position.set(robot.id==='boss' ? 14 : -14,0,4.65);
      const target=new THREE.Vector3(i<5 ? (i-2)*1.38 : (i-6.5)*1.38,0,i<5 ? 5.8 : 4.1);
      const from=robot.group.position.clone();
      let route=navigation.route(from,target,.46);
      if(!route) {
        // Operators leave enclosed workstations with a visible hop over the equipment.
        const high={x:from.x,y:4.2,z:from.z};
        const exits=[];
        for(let radius=1;radius<=4;radius+=.75)for(let j=0;j<12;j++) {
          const point={x:from.x+Math.sin(j*Math.PI/6)*radius,y:0,z:from.z+Math.cos(j*Math.PI/6)*radius};
          if(navigation.clear(point,point,.46) && navigation.clear(high,{...point,y:4.2},.4))exits.push(point);
        }
        exits.sort((a,b)=>Math.hypot(a.x-target.x,a.z-target.z)-Math.hypot(b.x-target.x,b.z-target.z));
        for(const point of exits.slice(0,8)) {
          const rest=navigation.route(point,target,.46);
          if(rest){route=[high,{...point,y:4.2},point,...rest];break;}
        }
      }
      if(!route)routesFailed.push(robot.id);
      return {robot,target,route:route || [],arrived:false,gait:0,delay:i*.32,previous:from.clone()};
    });
    slip.prepare(members,navigation);
  }
  function gather(dt) {
    slip.update(dt);
    for(const member of members) {
      const {robot,target,route}=member;
      resetPose(robot);setFace(robot,null);
      if(phaseTime<member.delay)continue;
      slip.tryStart(member,members,navigation);
      if(slip.has(member)){slip.pose(member);continue;}
      if(slip.waiting(member))continue;
      const point=route[0];
      if(point) {
        const position=robot.group.position;
        const dx=point.x-position.x,dy=(point.y ?? 0)-position.y,dz=point.z-position.z,distance=Math.hypot(dx,dy,dz);
        const heading=Math.atan2(dx,dz),delta=Math.atan2(Math.sin(heading-robot.group.rotation.y),Math.cos(heading-robot.group.rotation.y));
        robot.group.rotation.y+=delta*(1-Math.exp(-dt*10));
        const step=Math.min(distance,dt*(2.25+(robot.profile.speed || 1)*.5));
        const next=position.clone().add(new THREE.Vector3(dx,dy,dz).multiplyScalar(step/Math.max(.001,distance)));
        const queued=formationQueueBlocked(member,members,next);
        const blocked=queued || slip.blocks(next,member) || members.some(other=>other!==member && other.robot.group.visible &&
          next.distanceTo(other.robot.group.position)<.82 && position.distanceTo(other.robot.group.position)>next.distanceTo(other.robot.group.position));
        if(blocked && !queued) {
          member.yieldTime=(member.yieldTime || 0)+dt;
          if(member.yieldTime>.5) {
            for(const side of [-1,1]) {
              const detour={x:position.x-dz/Math.max(.01,distance)*1.15*side,y:position.y,z:position.z+dx/Math.max(.01,distance)*1.15*side};
              if(!slip.blocks(detour,member) && navigation.clear(position,detour,.46) && navigation.clear(detour,point,.46) &&
                members.every(other=>other===member || Math.hypot(detour.x-other.robot.group.position.x,detour.z-other.robot.group.position.z)>.9)){
                route.unshift(detour);break;
              }
            }
            member.yieldTime=0;
          }
        } else member.yieldTime=0;
        if((Math.abs(delta)<.55 || Math.hypot(dx,dz)<.05) && !blocked) {
          position.copy(next);member.gait+=step;
          walkCycle(robot,member.gait,Math.min(1,distance*3));robot.state='WALKING';
        }
        if(distance<.065)route.shift();
      } else if(robot.group.position.distanceTo(target)<.25) {
        member.arrived=true;robot.state='IDLE';
        facePoint(robot.group,camera.position,dt,7);
        robot.head.rotation.y=Math.sin(elapsed*1.4+member.delay)*.09;
      }
      keepFeetAboveFloor(robot);
    }
    return members.every(member=>member.arrived) && !members.some(member=>slip.has(member));
  }
  async function chorus() {
    voice=null;
    const singers=audios.slice();
    try {
      await playFarewellChorus(singers,{getContext:services.getContext,
        level:chorusVoiceLevel(settings.audio.master,settings.audio.voice,singers.length),onError:audioFailed,
        onPlaying(lead){
          const clock=lead ? ()=>({time:lead.audio.currentTime,duration:lead.audio.duration || 3.8}) : ()=>({time:phaseTime,duration:3.8});
          captions.start(farewellLines.chorus,'Todos',null,clock,chrono.profile.color);
        }});
    }finally{chorusDone=true;captions.clear();}
  }
  function linkedPose(member,index,dt) {
    const {robot}=member;
    resetPose(robot);robot.state='TALKING';setFace(robot,null);
    facePoint(robot.group,camera.position,dt,7);
    const join=ease(phase==='embrace' ? phaseTime/1.4 : 1);
    const sway=Math.sin(elapsed*2.1)*.035;
    robot.body.rotation.z=sway;
    robot.head.rotation.z=-sway*.7;
    robot.body.position.y=Math.sin(elapsed*3.2+index*.25)*.012;
    const rowStart=index<5?0:5,rowEnd=index<5?4:members.length-1;
    for(const [side,limb] of robot.limbs.entries()) {
      const outer=side===0 ? index===rowStart : index===rowEnd;
      // Both arms extend toward adjacent shoulders; hands remain above the shoulder line.
      limb.arm.rotation.z=limb.s*(outer ? .9 : 1.52)*join;
      limb.arm.rotation.x=-.10*join;
      limb.elbow.rotation.x=(outer && phase==='chorus' ? -.6+Math.sin(elapsed*7)*.3 : -.15)*join;
    }
    keepFeetAboveFloor(robot);
  }
  const down=new THREE.Vector3(0,-1,0), shoulder=new THREE.Vector3(), contact=new THREE.Vector3(), direction=new THREE.Vector3(), bend=new THREE.Vector3(), elbowPoint=new THREE.Vector3(), scale=new THREE.Vector3();
  const inverse=new THREE.Quaternion(), rotation=new THREE.Quaternion(), identity=new THREE.Quaternion();
  function linkShoulders() {
    const amount=phase==='embrace' ? ease(phaseTime/1.4) : 1;
    for(const [index,member] of members.entries()) for(const [side,limb] of member.robot.limbs.entries()) {
      const neighborIndex=index+(side===0 ? -1 : 1);
      if(neighborIndex<0 || neighborIndex>=members.length || (index<5)!==(neighborIndex<5))continue;
      const neighbor=members[neighborIndex].robot;
      limb.arm.getWorldPosition(shoulder);
      neighbor.limbs[side===0?1:0].arm.getWorldPosition(contact);contact.y+=.06;contact.z-=.03;
      member.robot.group.getWorldScale(scale);
      const upper=.51*scale.y,lower=.48*scale.y;
      direction.subVectors(contact,shoulder);
      const distance=Math.max(.04,Math.min(upper+lower-.002,direction.length()));direction.normalize();
      const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
      const height=Math.sqrt(Math.max(0,upper*upper-along*along));
      bend.set(0,1,0).addScaledVector(direction,-direction.y).normalize();
      elbowPoint.copy(shoulder).addScaledVector(direction,along).addScaledVector(bend,height);
      limb.arm.parent.getWorldQuaternion(inverse).invert();
      bend.subVectors(elbowPoint,shoulder).normalize().applyQuaternion(inverse);
      rotation.setFromUnitVectors(down,bend);limb.arm.quaternion.copy(identity).slerp(rotation,amount);
      limb.arm.getWorldQuaternion(inverse).invert();
      limb.elbow.getWorldPosition(elbowPoint);
      bend.subVectors(contact,elbowPoint).normalize().applyQuaternion(inverse);
      rotation.setFromUnitVectors(down,bend);limb.elbow.quaternion.copy(identity).slerp(rotation,amount);
    }
  }
  async function blackAndClose() {
    try {
      const result=await api('black');if(!result.ok)throw Error('Não foi possível confirmar a tela preta.');
      await new Promise(resolve=>setTimeout(resolve,3000));
      for(let i=0;i<5;i++) {
        const complete=await api('complete');
        if(complete.ok){onComplete?.();return;}
        await new Promise(resolve=>setTimeout(resolve,500));
      }
      blackSent=false;
    }catch(error){console.error('[Despedida]',error);blackSent=false;}
  }
  return {
    request(data){if(!request && data.rendererId===rendererId){request=data;return true;}return false;},
    get requested(){return Boolean(request);},get active(){return phase!=='idle';},
    start(sourceCamera) {
      if(!request || phase!=='idle')return;
      controller=new AbortController();
      originEye.copy(sourceCamera.position);sourceCamera.getWorldDirection(originAim).multiplyScalar(12).add(originEye);
      camera.position.copy(originEye);camera.lookAt(originAim);
      stage.classList.add('farewell');black.hidden=false;
      movePhase('intro');
      void api('started').catch(error=>console.warn('[Despedida] Confirmação pendente',error));
      void intro();void prepareChoir();
    },
    step(dt) {
      elapsed+=dt;phaseTime+=dt;
      const chronoPosition=chrono.group.getWorldPosition(new THREE.Vector3());
      if(phase==='intro') {
        eye.copy(chronoPosition).add(new THREE.Vector3(0,3.5,8));aim.copy(chronoPosition).y+=1.25;
        camera.position.lerpVectors(originEye,eye,ease(phaseTime/2));
        const look=originAim.clone().lerp(aim,ease(phaseTime/2));camera.lookAt(look);
        resetPose(chrono);facePoint(chrono.group,camera.position,dt,7);chrono.head.rotation.z=Math.sin(elapsed*2)*.06;
        chrono.limbs[1].arm.rotation.x=-.8;chrono.limbs[1].elbow.rotation.x=-.45;
        if(introDone){plan();originEye.copy(camera.position);camera.getWorldDirection(originAim).multiplyScalar(12).add(camera.position);movePhase('gather');}
      } else {
        eye.set(0,12,18);aim.set(0,1.25,4.8);
        const focus=phase==='gather' ? slip.focus : null;
        if(focus)slipFocus.copy(focus);
        slipBlend=THREE.MathUtils.damp(slipBlend,focus?1:0,5,dt);
        slipEye.copy(slipFocus).add(new THREE.Vector3(3.5,5,7));
        slipAim.copy(slipFocus).add(new THREE.Vector3(0,.55,1));
        eye.lerp(slipEye,slipBlend);aim.lerp(slipAim,slipBlend);
        camera.position.lerpVectors(originEye,eye,ease(phaseTime/3));
        camera.lookAt(originAim.clone().lerp(aim,ease(phaseTime/3)));
        if(phase==='gather') {
          if(gather(dt)){originEye.copy(eye);originAim.copy(aim);movePhase('embrace');}
        } else {
          members.forEach((member,index)=>linkedPose(member,index,dt));
          linkShoulders();
          if(phase==='embrace' && phaseTime>1.5 && (choirReady || phaseTime>3)){movePhase('chorus');void chorus();}
          if(phase==='chorus' && (chorusDone || phaseTime>=12) && phaseTime>3){movePhase('fade');}
          if(phase==='fade') {
            black.style.opacity=ease(phaseTime/1.2);
            for(const {audio} of audios)audio.volume*=Math.max(0,1-dt*4);
            if(phaseTime>=1.2){black.style.opacity=1;stage.classList.add('farewell-black');movePhase('black');}
          }
          if(phase==='black' && !blackSent){blackSent=true;void blackAndClose();}
        }
      }
      animateRobotFaces(robots,dt,elapsed,voice,amplitude());
      if(phase==='chorus')for(const {robot,audio} of audios)robot.mouth.scale.y=.038+(audio.paused?0:Math.abs(Math.sin(audio.currentTime*23))*.095);
      renderer.setRenderTarget(null);renderer.setScissorTest(false);renderer.setViewport(0,0,renderer.domElement.width,renderer.domElement.height);
      renderer.render(scene,camera);captions.step();
    },
    diagnostics(){return {slip:slip.diagnostics(),phase,members:members.length,arrived:members.filter(m=>m.arrived).length,routesFailed,choirReady,audioError,maxYaw:members.reduce((max,m)=>Math.max(max,Math.abs(facingError(m.robot.group,camera.position))),0),positions:members.map(m=>({id:m.robot.id,at:m.robot.group.position.toArray(),target:m.target.toArray(),targetClear:navigation.clear(m.target,m.target,.46),remaining:m.route.length}))};}
  };
}
