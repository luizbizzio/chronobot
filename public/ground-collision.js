export function circleBlocksSegment(a,b,center,radius) {
  const dx=b.x-a.x,dz=b.z-a.z,length=dx*dx+dz*dz;
  const start=Math.hypot(a.x-center.x,a.z-center.z),end=Math.hypot(b.x-center.x,b.z-center.z);
  if(start<radius && end>start+.0001)return false;
  const t=length ? Math.max(0,Math.min(1,((center.x-a.x)*dx+(center.z-a.z)*dz)/length)) : 0;
  return Math.hypot(a.x+dx*t-center.x,a.z+dz*t-center.z)<radius;
}

export function rectangleBlocksSegment(a,b,center,half) {
  const depth=point=>Math.min(half-Math.abs(point.x-center.x),half-Math.abs(point.z-center.z));
  if(depth(a)>0 && depth(b)<depth(a)-.0001)return false;
  let enter=0,exit=1;
  for(const axis of ['x','z']) {
    const delta=b[axis]-a[axis],lo=center[axis]-half,hi=center[axis]+half;
    if(Math.abs(delta)<1e-8) {
      if(a[axis]<lo || a[axis]>hi)return false;
    } else {
      const first=(lo-a[axis])/delta,last=(hi-a[axis])/delta;
      enter=Math.max(enter,Math.min(first,last));exit=Math.min(exit,Math.max(first,last));
    }
  }
  return enter<=exit;
}
