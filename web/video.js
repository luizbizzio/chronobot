// Reassemble the original MP4 without decoding or re-encoding its bytes.
export async function assembleVideo(parts, progress, priority) {
  const chunks = [];
  let loaded = 0;
  const total = parts.reduce((sum,p)=>sum+p.size,0);
  for (const part of parts) {
    const response = await fetch(part.url,{priority,mode:'same-origin',redirect:'error'});
    if (!response.ok) throw Error('Video part unavailable');
    const blob = await response.blob();
    if (blob.size !== part.size) throw Error('Incomplete video');
    chunks.push(blob);
    loaded += blob.size;
    progress(Math.round(100*loaded/total));
  }
  return new Blob(chunks,{type:'video/mp4'});
}

export function selectVideoFormat(entry, mobile, supports) {
  const preferred = mobile ? entry.portrait ?? entry.landscape : entry.landscape;
  if (supports(preferred.codec)) return preferred;
  const alternative = preferred === entry.landscape ? entry.portrait : entry.landscape;
  return alternative && supports(alternative.codec) ? alternative : undefined;
}

export function mountVideo({clips,video,button,picker,choice,initialClip,sound}) {
  const catalog = JSON.parse(VIDEO_PARTS_JSON);
  const status = document.getElementById('videoStatus');
  picker.hidden = button.hidden = catalog.length === 0;
  for (const entry of catalog) choice.add(new Option(entry.title,entry.id));
  if (catalog.some(entry => entry.id === initialClip)) choice.value = initialClip;

  let loading, pauseOnPlay = false;
  const downloads = new Map();
  const selected = () => catalog.find(entry => entry.id === choice.value);
  const supports = codec => Boolean(video.canPlayType('video/mp4; codecs="' + codec + '"'));

  function message(text) {
    status.hidden = !text;
    status.textContent = text;
  }

  function download(format, priority) {
    const {file,parts} = format;
    const cached = downloads.get(file);
    if (cached) return cached;
    const job = {progress:0};
    job.promise = assembleVideo(parts, percent => {
      job.progress = percent;
      if (loading?.format === format) message('Loading video · ' + percent + '%');
    }, priority).catch(error => {
      if (downloads.get(file) === job) downloads.delete(file);
      throw error;
    });
    downloads.set(file,job);
    return job;
  }

  function stop() {
    loading = null;
    pauseOnPlay = false;
    if (clips.active) clips.stop();
    message('');
  }
  video.addEventListener('playing', () => {
    if (pauseOnPlay) video.pause();
    pauseOnPlay = false;
    message('');
  });
  video.addEventListener('error', () => message('This browser could not decode the selected video.'));
  async function play(mobile,time=0,paused=false) {
    const entry = selected();
    if (!entry) return;
    stop();
    const format = selectVideoFormat(entry,mobile,supports);
    if (!format) {
      message('This video requires AV1 playback support.');
      return;
    }
    for (const file of downloads.keys()) {
      if (file !== entry.landscape.file && file !== entry.portrait?.file) downloads.delete(file);
    }
    const request = loading = {format};
    const job = download(format,'high');
    if (job.progress < 100) message('Loading video · ' + job.progress + '%');
    try {
      const blob = await job.promise;
      if (loading !== request) return;
      loading = null;
      pauseOnPlay = paused;
      video.muted = !sound();
      clips.play({file:format.file,blob});
      if (time) video.currentTime = time;
      message('');
    } catch {
      if (loading !== request) return;
      loading = null;
      message('Video download failed. Select Play video to retry.');
    }
  }
  status.onclick = () => message('');
  return {
    preload(mobile) {
      const entry = selected();
      if (!entry || loading || clips.active) return;
      const formats = new Set([selectVideoFormat(entry,mobile,supports),selectVideoFormat(entry,!mobile,supports)]);
      for (const format of formats) {
        if (format) download(format,'low').promise.catch(() => {});
      }
    },
    play,
    get active() { return Boolean(loading || clips.active); },
    toggle(mobile) { if (this.active) stop(); else play(mobile); },
    switchTo(mobile) {
      if (!this.active) return;
      const entry = selected();
      const format = selectVideoFormat(entry,mobile,supports);
      if (format && (format === loading?.format || format.file === clips.active)) return;
      play(mobile,video.currentTime || 0,clips.playing && video.paused);
    }
  };
}
