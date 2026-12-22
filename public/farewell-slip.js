import * as THREE from '/vendor/three.module.js';
import {resetPose,setFace} from './show.js';
import {playGiftChime} from './speech.js';
import {slipFrame,slipAreaContains,slipDurations} from './farewell-slip-timing.js';

const ease=p=>THREE.MathUtils.smootherstep(p,0,1);
export function createFarewellSlip(random=Math.random) {
  let choices=[],selected=null,current=null,completed=false,elapsed=0,count=0,minimum=Infinity;
  let lastActor=null,lastPhase=null,holdSeconds=0,handHeights=[];
  const bounds=new THREE.Box3(),scale=new THREE.Vector3(),palm=new THREE.Vector3(),shoulder=new THREE.Vector3(),bend=new THREE.Vector3(),direction=new THREE.Vector3(),elbowPoint=new THREE.Vector3();
  const down=new THREE.Vector3(0,-1,0),inverse=new THREE.Quaternion(),rotation=new THREE.Quaternion(),identity=new THREE.Quaternion();
  function handOnFloor(robot,limb,amount) {
    robot.group.getWorldScale(scale);
    palm.set(limb.s*.92,.09,1.45);robot.group.localToWorld(palm);
    limb.arm.getWorldPosition(shoulder);direction.subVectors(palm,shoulder);
    const upper=.51*scale.y,lower=.50*scale.y;
    const distance=Math.max(.03,Math.min(upper+lower-.002,direction.length()));direction.normalize();
    const along=(upper*upper-lower*lower+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,upper*upper-along*along));
    bend.set(0,1,0).addScaledVector(direction,-direction.y).normalize();
    elbowPoint.copy(shoulder).addScaledVector(direction,along).addScaledVector(bend,height);
    limb.arm.parent.getWorldQuaternion(inverse).invert();bend.subVectors(elbowPoint,shoulder).normalize().applyQuaternion(inverse);
    rotation.setFromUnitVectors(down,bend);limb.arm.quaternion.copy(identity).slerp(rotation,amount);
    limb.arm.getWorldQuaternion(inverse).invert();limb.elbow.getWorldPosition(elbowPoint);
    bend.subVectors(palm,elbowPoint).normalize().applyQuaternion(inverse);
    rotation.setFromUnitVectors(down,bend);limb.elbow.quaternion.copy(identity).slerp(rotation,amount);
  }
  function clearance(robot) {
    robot.group.getWorldScale(scale);bounds.setFromObject(robot.body);
    const floor=robot.group.position.y+.012;
    if(bounds.min.y<floor)robot.body.position.y+=(floor-bounds.min.y)/scale.y;
    bounds.setFromObject(robot.body);minimum=Math.min(minimum,bounds.min.y-robot.group.position.y);
  }
  return {
    prepare(members,navigation) {
      choices=[];
      for(const member of members) {
        const points=[member.robot.group.position,...member.route];
        const total=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.z-points[i].z),0);
        if(total<3)continue;
        for(const fraction of [.35+random()*.22,.3,.5,.65]) {
          let walked=0,found=false;
          for(let i=1;i<points.length;i++) {
            const from=points[i-1],to=points[i],length=Math.hypot(to.x-from.x,to.z-from.z);
            if(walked+length>=total*fraction && (from.y || 0)<.1 && (to.y || 0)<.1 && length>.01) {
              const offset=total*fraction-walked;
              const origin={x:from.x+(to.x-from.x)*offset/length,z:from.z+(to.z-from.z)*offset/length};
              const tip={x:origin.x+(to.x-from.x)*2.4/length,z:origin.z+(to.z-from.z)*2.4/length};
              if(navigation.clear(origin,tip,.8) && members.every(other=>other===member || !slipAreaContains(other.target,origin,tip,1.25))){choices.push({member,trigger:total*fraction,total});found=true;}
              break;
            }
            walked+=length;
          }
          if(found)break;
        }
      }
      if(choices.length)selected=choices[Math.floor(random()*choices.length)];
    },
    update(dt) {
      if(!current)return;
      const before=elapsed,previous=slipFrame(elapsed);elapsed+=dt;
      const frame=slipFrame(elapsed);
      const holdStart=slipDurations.slip+slipDurations.fall;
      holdSeconds+=Math.max(0,Math.min(elapsed,holdStart+1)-Math.max(before,holdStart));
      if(frame.phase==='done') {
        current.member.gait+=.34;resetPose(current.member.robot);setFace(current.member.robot,null);
        current.member.robot.state='WALKING';lastActor=current.member.robot.id;lastPhase='done';current=null;completed=true;
      }else if(frame.phase==='hold' && previous.phase!=='hold')playGiftChime('impact',.22);
    },
    tryStart(member,members,navigation) {
      if(completed || current || !selected)return;
      if(selected.member.arrived || selected.member.gait>selected.total*.88) {
        const next=choices.filter(item=>!item.member.arrived && item.member.gait<item.total*.8);
        selected=next.length ? next[Math.floor(random()*next.length)] : null;
      }
      if(!selected || selected.member!==member || member.gait<selected.trigger || member.robot.group.position.y>.05)return;
      member.slipWait=true;
      const origin=member.robot.group.position.clone(),next=member.route[0];
      const yaw=next ? Math.atan2(next.x-origin.x,next.z-origin.z) : member.robot.group.rotation.y;
      const front=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw)),tip=origin.clone().addScaledVector(front,2.4);
      if(!navigation.clear(origin,tip,.8)){member.slipWait=false;return;}
      if(members.some(other=>other!==member && slipAreaContains(other.robot.group.position,origin,tip,1.1)))return;
      member.slipWait=false;
      current={member,origin,front,tip,yaw};elapsed=0;count++;lastActor=member.robot.id;
    },
    has(member){return current?.member===member;},
    waiting(member){return member.slipWait===true;},
    blocks(point,member){return Boolean(current && current.member!==member && slipAreaContains(point,current.origin,current.tip));},
    pose(member) {
      if(current?.member!==member)return;
      const robot=member.robot,{phase,progress:p}=slipFrame(elapsed);lastPhase=phase;
      robot.state='SLIPPING';robot.group.rotation.set(0,current.yaw,0);
      const fall=phase==='slip'?0:phase==='fall'?ease(p):1;
      const stand=phase==='push'?.22*ease(p):phase==='rise'?.22+.78*ease(p):phase==='settle'?1:0;
      const drift=phase==='slip'?.2*ease(p):phase==='fall'?.2+.14*ease(p):.34;
      robot.group.position.copy(current.origin).addScaledVector(current.front,drift);
      robot.body.rotation.x=phase==='slip'?-.16*Math.sin(p*Math.PI):Math.PI/2*fall*(1-stand);
      robot.body.position.y=phase==='slip'?-.06*Math.sin(p*Math.PI):.02*fall*(1-stand);
      robot.head.rotation.x=phase==='fall'?.12*Math.sin(p*Math.PI):0;
      for(const [i,limb] of robot.limbs.entries()) {
        limb.arm.rotation.x=phase==='slip'?-.7*Math.sin(p*Math.PI):phase==='fall'?-.5*Math.sin(p*Math.PI):0;
        limb.arm.rotation.z=limb.s*(phase==='slip'?1.05*Math.sin(p*Math.PI):.12*fall*(1-stand));
        limb.leg.rotation.x=phase==='slip'?(i===0?-.75:.55)*Math.sin(p*Math.PI):phase==='rise'?.6*Math.sin(p*Math.PI):0;
        limb.knee.rotation.x=phase==='rise'?.85*Math.sin(p*Math.PI):0;
      }
      setFace(robot,phase==='slip' || phase==='fall'?'O_O':null);
      clearance(robot);
      if(['plant','push','rise'].includes(phase)) {
        const amount=phase==='plant'?ease(p):phase==='rise'?1-ease(Math.min(1,p*2)):1;
        for(const limb of robot.limbs)handOnFloor(robot,limb,amount);
        clearance(robot);
        handHeights=robot.limbs.map(limb=>limb.elbow.localToWorld(palm.set(0,-.50,0)).y-robot.group.position.y);
      }
    },
    get focus(){return current?.member.robot.group.position || (selected && !completed && selected.member.gait>selected.trigger-1 ? selected.member.robot.group.position : null);},
    diagnostics(){return {selected:selected?.member.robot.id || null,eligible:choices.length,actor:current?.member.robot.id || lastActor,phase:current?slipFrame(elapsed).phase:lastPhase,progress:current?slipFrame(elapsed).progress:1,count,completed,holdSeconds,handHeights,clearance:Number.isFinite(minimum)?minimum:null};}
  };
}
