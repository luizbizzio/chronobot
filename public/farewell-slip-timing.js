export const slipDurations=Object.freeze({slip:.28,fall:.38,hold:1,plant:.28,push:.55,rise:.65,settle:.16});
export function slipFrame(time) {
  let start=0;
  for(const [phase,duration] of Object.entries(slipDurations)){
    if(time<start+duration-1e-9)return {phase,progress:Math.max(0,(time-start)/duration)};
    start+=duration;
  }
  return {phase:'done',progress:1};
}
export function slipAreaContains(point,origin,tip,radius=.95) {
  const dx=tip.x-origin.x,dz=tip.z-origin.z,length=dx*dx+dz*dz;
  const t=length ? Math.max(0,Math.min(1,((point.x-origin.x)*dx+(point.z-origin.z)*dz)/length)) : 0;
  return Math.hypot(point.x-origin.x-dx*t,point.z-origin.z-dz*t)<radius;
}
