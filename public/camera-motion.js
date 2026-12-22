import { MathUtils, Vector3 } from '/vendor/three.module.js';

export function cameraMotion(camera, aim) {
  const positionVelocity=new Vector3(), aimVelocity=new Vector3();
  const origin=new Vector3(), originAim=new Vector3();
  const desiredPosition=new Vector3(), desiredAim=new Vector3();
  const delta=new Vector3(), impulse=new Vector3();
  let key, progress=1, duration=1, rise=0;

  // Keep the current velocity even if the director changes its mind mid-move.
  function damp(value,velocity,goal,dt,rate) {
    delta.subVectors(value,goal);
    impulse.copy(delta).multiplyScalar(rate).add(velocity);
    const decay=Math.exp(-rate*dt);
    value.copy(goal).addScaledVector(delta,decay).addScaledVector(impulse,dt*decay);
    velocity.addScaledVector(impulse,-rate*dt).multiplyScalar(decay);
  }

  return {
    reset(position,target,plan) {
      camera.position.copy(position);
      aim.copy(target);
      desiredPosition.copy(position);
      desiredAim.copy(target);
      camera.lookAt(aim);
      positionVelocity.set(0,0,0);
      aimVelocity.set(0,0,0);
      progress=1;
      key=plan;
    },
    step(dt,plan,position,target,{seconds=1.55,tracking=6,clearance=1,blocked,deadline=false}={}) {
      if (key!==undefined && plan!==key) {
        origin.copy(camera.position);
        originAim.copy(aim);
        const gap=origin.distanceTo(position);
        progress=0;
        duration=seconds+Math.min(1.05,Math.max(0,gap-10)*.028);
        rise=gap>8 && Math.max(origin.y,position.y)<23 ? Math.min(9,gap*.22)*clearance : 0;
        if (blocked?.(origin,position,rise)) {
          rise=Math.max(5,rise+3);
          if (blocked(origin,position,rise)) {
            this.reset(position,target,plan);
            return;
          }
        }
        if (deadline && duration>1.55) {
          this.reset(position,target,plan);
          return;
        }
      }
      key=plan;
      progress=Math.min(1,progress+dt/duration);
      const blend=MathUtils.smootherstep(progress,0,1);
      desiredPosition.lerpVectors(origin,position,blend);
      desiredPosition.y+=rise*Math.sin(Math.PI*blend)**2;
      desiredAim.lerpVectors(originAim,target,blend);
      damp(camera.position,positionVelocity,desiredPosition,dt,tracking);
      damp(aim,aimVelocity,desiredAim,dt,tracking);
      camera.lookAt(aim);
    },
    get settled() {
      return progress>=.90 && camera.position.distanceToSquared(desiredPosition)<2.25 &&
        aim.distanceToSquared(desiredAim)<.64;
    }
  };
}
