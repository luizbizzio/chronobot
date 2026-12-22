import { clipPath } from './media-paths.js';

export function clipFade(time, duration, seconds = 1.3) {
  const length = Number.isFinite(duration) && duration > 0 ? Math.min(seconds, duration / 3) : seconds;
  const remaining = Number.isFinite(duration) ? duration - time : length;
  return Math.max(0, Math.min(1, time / length, remaining / length));
}

export function createVideoclips(layer, video, { onPlaying, unlock, volume }) {
  let current = null, playing = false, timeout;
  let lastFade, lastVolume, objectURL;
  function finish() {
    clearTimeout(timeout);
    current = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (objectURL) URL.revokeObjectURL(objectURL);
    objectURL = null;
    layer.hidden = true;
    if (playing) onPlaying(false);
    playing = false;
  }
  video.addEventListener('playing', () => {
    if (!current || playing) return;
    clearTimeout(timeout);
    playing = true;
    layer.hidden = false;
    onPlaying(true);
    update();
  });
  video.addEventListener('ended', finish);
  video.addEventListener('error', () => { if (current) finish(); });

  function resume() {
    if (!current || !video.paused) return;
    const request = current;
    video.play().catch(error => {
      if (request !== current) return;
      if (error.name !== 'NotAllowedError') return finish();
      if (!objectURL) return unlock();
      // A lengthy download can outlive user activation. Show native playback controls.
      clearTimeout(timeout);
      layer.hidden = false;
      layer.style.opacity = 1;
    });
  }

  function update() {
    if (!playing) return;
    const fade = clipFade(video.currentTime, video.duration);
    const level = volume() * fade;
    if (fade !== lastFade) layer.style.opacity = lastFade = fade;
    if (level !== lastVolume) video.volume = lastVolume = level;
  }

  return {
    play(clip) {
      if (current) return;
      if (clip.blob instanceof Blob && clip.blob.type === 'video/mp4') {
        objectURL = URL.createObjectURL(clip.blob);
        video.src = objectURL;
      } else {
        const path = clipPath(clip.file);
        if (!path || path !== clip.url) return;
        video.src = path;
      }
      current = clip;
      video.volume = 0;
      layer.style.opacity = 0;
      lastFade = lastVolume = 0;
      timeout = setTimeout(finish, 15000);
      resume();
    },
    resume, update, stop:finish,
    get playing() { return playing; },
    get active() { return current?.file ?? null; }
  };
}
