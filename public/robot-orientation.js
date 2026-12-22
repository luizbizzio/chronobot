const targets=new WeakMap();
function localTarget(group,worldPoint) {
  let point=targets.get(group);
  if(!point){point=group.position.clone();targets.set(group,point);}
  point.copy(worldPoint);
  if(group.parent)group.parent.worldToLocal(point);
  return point;
}
export function uprightHeading(group) {
  const {x,y,z,w}=group.quaternion;
  return Math.atan2(2*(x*z+w*y),1-2*(x*x+y*y));
}
export function standUpright(group) {
  group.rotation.set(0,uprightHeading(group),0);
}
export function facingError(group,worldPoint) {
  const point=localTarget(group,worldPoint);
  const desired=Math.atan2(point.x-group.position.x,point.z-group.position.z);
  const delta=desired-uprightHeading(group);
  return Math.atan2(Math.sin(delta),Math.cos(delta));
}
export function facePoint(group,worldPoint,dt,speed=8) {
  const heading=uprightHeading(group),delta=facingError(group,worldPoint);
  group.rotation.set(0,heading+delta*(1-Math.exp(-speed*dt)),0);
}
