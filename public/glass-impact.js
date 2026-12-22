export function glassImpactWave(sampleRate) {
  const wave=new Float32Array(Math.ceil(sampleRate*.62));
  const partials=[392,837,1431,2267,3719];
  let previousNoise=0,peak=0;
  for(let i=0;i<wave.length;i++) {
    const t=i/sampleRate,noise=Math.random()*2-1;
    const tap=(noise-previousNoise)*Math.exp(-t*95)*.22;
    previousNoise=noise;
    const body=Math.sin(2*Math.PI*92*t)*Math.exp(-t*29)*.28;
    let ring=0;
    for(let j=0;j<partials.length;j++)ring+=Math.sin(2*Math.PI*partials[j]*t)*Math.exp(-t*(9+j*3))*.085;
    const attack=Math.min(1,t/.0015),tail=Math.min(1,(wave.length-i)/(sampleRate*.025));
    wave[i]=(tap+body+ring)*attack*tail;
    peak=Math.max(peak,Math.abs(wave[i]));
  }
  if(peak>0)for(let i=0;i<wave.length;i++)wave[i]*=.72/peak;
  wave[0]=0;
  return wave;
}
