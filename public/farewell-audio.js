export async function prepareFarewellVoices(robots,{prepare,media,onReady,onError=()=>{},signal,timeoutMs=8000,perVoiceMs=1200}) {
  const deadline=performance.now()+timeoutMs;
  for(const robot of robots) {
    if(signal?.aborted || performance.now()>=deadline)break;
    const duration=Math.max(1,Math.min(perVoiceMs,deadline-performance.now()));
    const data=await new Promise(resolve=>{
      const timeout=new AbortController(),combined=signal ? AbortSignal.any([signal,timeout.signal]) : timeout.signal;
      let finished=false;
      const timer=setTimeout(()=>timeout.abort(),duration);
      function done(value){
        if(finished){if(value?.url?.startsWith('blob:'))URL.revokeObjectURL(value.url);return;}
        finished=true;clearTimeout(timer);combined.removeEventListener('abort',cancel);resolve(value);
      }
      function cancel(){done(null);}
      combined.addEventListener('abort',cancel,{once:true});
      Promise.resolve().then(()=>prepare('/api/farewell-voice/chorus/'+robot.id+'.wav',combined,duration)).then(done,error=>{onError(error);done(null);});
    });
    if(data)try{onReady({robot,audio:media(data.url)},data);}catch(error){onError(error);}
  }
}

export async function playFarewellChorus(singers,{getContext,level,onPlaying,onError=()=>{},timeoutMs=12000}) {
  const nodes=[];let compressor,timer;
  try {
    let context;
    try {
      context=getContext();
      // Autoplay may leave resume pending indefinitely. Never await it in the scene.
      context?.resume()?.catch?.(onError);
      if(context?.state==='running'){
        compressor=context.createDynamicsCompressor();
        compressor.threshold.value=-9;compressor.knee.value=12;compressor.ratio.value=6;
        compressor.attack.value=.003;compressor.release.value=.18;
        compressor.connect(context.destination);nodes.push(compressor);
      }
    }catch(error){onError(error);compressor=null;}
    const jobs=singers.map(({audio})=>new Promise(resolve=>{
      audio.volume=level;
      if(compressor)try{
        const source=context.createMediaElementSource(audio),gain=context.createGain();
        gain.gain.value=level;source.connect(gain).connect(compressor);nodes.push(source,gain);audio.volume=1;
      }catch(error){onError(error);}
      audio.onended=audio.onerror=resolve;
      try{audio.play()?.catch?.(resolve);}catch(error){onError(error);resolve();}
    }));
    onPlaying(singers[0]);
    const timeout=new Promise(resolve=>{timer=setTimeout(resolve,singers.length?timeoutMs:Math.min(timeoutMs,3800));});
    await (jobs.length ? Promise.race([Promise.all(jobs),timeout]) : timeout);
  }catch(error){onError(error);}
  finally {
    clearTimeout(timer);
    for(const {audio} of singers){audio.onended=audio.onerror=null;try{audio.pause();}catch{}}
    for(const node of nodes)try{node.disconnect();}catch{}
  }
}
