import * as THREE from '/vendor/three.module.js';
import { trackZ, worldPoint } from './layout.js';
import { stageZ } from './production.js';
import { cameraMotion } from './camera-motion.js';
import { createVisibility } from './camera-visibility.js';

const productionShare=.35;
const overviewHold=11;
const detailHold=3.2;
const interesting=[4,5,3,6,2];

export function createSplitView(renderer, divider, effects, lanes, scene) {
  const camera=new THREE.PerspectiveCamera(44,1,.25,115);
  const aim=new THREE.Vector3(), target=new THREE.Vector3(), eye=new THREE.Vector3();
  const onScreen=new THREE.Vector3();
  const motion=cameraMotion(camera,aim);
  const visibility=createVisibility(scene);
  let clock=0, serial=0, since=0, side=-1, lane=null, stage=null, follow=null, initialized=false;
  let subject='overview';

  function select(nextLane,nextStage,nextFollow) {
    lane=nextLane;
    stage=nextStage;
    follow=nextFollow;
    subject=follow ? 'follow' : lane ? 'process' : 'overview';
    since=clock;
    serial++;
  }

  function frame(dt,highlight,hold,excluded) {
    if (!hold || !initialized) clock+=dt;
    if (!hold || !initialized) {
      const open=lanes.filter(item=>!item.broken && item!==excluded);
      const job=highlight?.stage>=3 && highlight.stage<=7 && open.includes(highlight.lane) ? highlight : null;
      if (job && follow!==job) select(job.lane,null,job);
      else if (!job && follow) {
        // Return to the same row after the personalized box leaves the line.
        side=Math.sign(follow.lane.spec.z);
        select(null,null,null);
      } else if (lane && !follow && (lane.broken || lane===excluded ||
          clock-since>=detailHold && (!lane.stations[stage].status.visible || clock-since>=6))) {
        side=Math.sign(lane.spec.z);
        select(null,null,null);
      } else if (!lane && clock-since>=overviewHold) {
        const active=open.flatMap(item=>interesting.flatMap(index=>item.stations[index].status.visible ? [{item,index}] : []));
        const choice=active.find(({item})=>Math.sign(item.spec.z)!==side) ?? active[0];
        if (choice) select(choice.item,choice.index,null);
        else {
          if (!initialized) side=Math.sign(open[0]?.spec.z ?? -1);
          since=clock-overviewHold+2;
        }
      }
    }

    const drift=Math.sin(clock*.25)*.78;
    if (lane) {
      const sign=Math.sign(lane.spec.z);
      if (follow) {
        follow.root.getWorldPosition(target);
        target.y+=follow.stage<=4 ? .76 : .43;
      } else {
        const point=worldPoint(lane.spec,0,1.48,trackZ(stageZ[stage]));
        target.set(point.x,point.y,point.z);
      }
      const xOffset=(lane.spec.x<0 ? 1 : -1)*2.15;
      eye.set(target.x+xOffset+drift*.56,target.y+4.1,target.z-sign*(follow ? 7.3 : 8.3));
    } else {
      target.set(drift*.44,1.28,side*9.4);
      eye.set(drift+1.85,9.8,side*-9.8);
    }
    if (!initialized) {
      motion.reset(eye,target,serial);
      initialized=true;
    } else if (!hold) motion.step(dt,serial,eye,target,{seconds:1.65,tracking:6,blocked:visibility.travelBlocked});
  }

  return {
    get lane() { return lane?.index; },
    get subject() { return subject; },
    get featured() {
      if (!motion.settled || !follow?.root.parent || follow.stage<3 || follow.stage>7) return null;
      follow.root.getWorldPosition(onScreen).project(camera);
      return Math.abs(onScreen.x)<.9 && Math.abs(onScreen.y)<.9 && onScreen.z<1 ? follow : null;
    },
    render(main,enabled,dt,graphics,highlight,hold,excluded) {
      const {width,height}=renderer.domElement;
      divider.hidden=!enabled;
      if (!enabled) {
        initialized=false;
        lane=stage=follow=null;
        since=clock;
        subject='overview';
        effects.render(width,height,main,null,0,graphics);
        return false;
      }
      const top=Math.round(height*productionShare);
      const aspect=width/top;
      if (camera.aspect!==aspect) {
        camera.aspect=aspect;
        camera.updateProjectionMatrix();
      }
      const seam=(top/height*100)+'%';
      if (divider.style.top!==seam) divider.style.top=seam;
      frame(dt,highlight,hold,excluded);
      effects.render(width,height,main,camera,top,graphics);
      return true;
    }
  };
}

export function eventViewHeight(height,split) {
  return split ? height-Math.round(height*productionShare) : height;
}
