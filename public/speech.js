import { voicePath } from './media-paths.js';
import { demo } from './mode.js';
import { settings } from './settings.js';
import { mixLevels } from './audio-mix.js';
import { synthesizeScream } from './scream.js';
import { voiceProfile } from './voice-profiles.js';
import { readWordTimes } from './caption-timing.js';
import {glassImpactWave} from './glass-impact.js';

let audioContext;
let currentVoice;
let effectsBus, factoryMuted = false;
let pendingScream, screamBuffer, activeScream;
let glassBuffer;
let screamStatus = 'idle', screamStarts = 0;
export const screamAudioState = () => ({ context: audioContext?.state ?? 'uninitialized', status: screamStatus, starts: screamStarts });
const AudioContextClass = window.AudioContext || window.webkitAudioContext;
const voiceLevel = () => factoryMuted ? 0 : mixLevels(settings.audio, {}).voice;
function wait(ms, signal) {
  return new Promise(resolve => {
    const timeout = setTimeout(done, ms);
    function done() {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    if (signal?.aborted) done();
    else signal?.addEventListener('abort', done, { once: true });
  });
}

export function getAudioContext() {
  if (demo && !demo.sound) return;
  if (AudioContextClass) audioContext ??= new AudioContextClass();
  return audioContext;
}

function effectsOutput(context) {
  if (!effectsBus) {
    effectsBus = context.createGain();
    effectsBus.connect(context.destination);
    refreshEffectsVolume();
  }
  return effectsBus;
}

export function refreshEffectsVolume() {
  if (effectsBus) {
    effectsBus.gain.value = factoryMuted ? 0 : demo ? settings.audio.effects : 1;
  }
}

export function muteFactorySpeech(value) {
  factoryMuted = value;
  refreshEffectsVolume();
  if (value) pendingScream = null;
  refreshVoiceVolume();
}

addEventListener('pointerdown', () => { void unlockSound().catch(() => {}); }, { passive: true });

export function playGiftChime(kind = 'gift', intensity = 1) {
  if (factoryMuted) return;
  const context = getAudioContext();
  if (context?.state !== 'running') return;
  const start = context.currentTime;
  const level = (demo ? settings.audio.master : mixLevels(settings.audio, {}).effects) * intensity;
  const notes = {
    gift: [[523, 0, .14], [659, .16, .16], [784, .34, .18], [1047, .54, .34]],
    warning: [[116, 0, .55], [116, .62, .55], [156, 1.3, .55]],
    impact: [[76, 0, .58], [44, .02, .72], [160, .13, .16]],
    stomp: [[61, 0, .21], [115, 0, .08]],
    laser: [[1080,0,.08],[510,.06,.12],[190,.15,.12]],
    chorus: [[262,0,.21],[330,.25,.2],[392,.5,.24],[349,.82,.18],[262,1.06,.37]],
    slip: [[730,0,.09],[435,.085,.15],[187,.2,.15]]
  }[kind];
  for (const [frequency, offset, length] of notes) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = kind === 'impact' ? 'sawtooth' : 'triangle';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0001, .10 * level), start + offset + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, start + offset + length);
    oscillator.connect(gain).connect(effectsOutput(context));
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(start + offset);
    oscillator.stop(start + offset + length + .05);
  }
}

export function playGlassImpact() {
  if(factoryMuted)return false;
  const context=getAudioContext();
  if(context?.state!=='running')return false;
  if(!glassBuffer || glassBuffer.sampleRate!==context.sampleRate) {
    const wave=glassImpactWave(context.sampleRate);
    glassBuffer=context.createBuffer(1,wave.length,context.sampleRate);
    glassBuffer.copyToChannel(wave,0);
  }
  const source=context.createBufferSource(),gain=context.createGain();
  source.buffer=glassBuffer;
  gain.gain.value=(demo ? settings.audio.master : mixLevels(settings.audio,{}).effects)*.65;
  source.connect(gain).connect(effectsOutput(context));
  source.onended=()=>{source.disconnect();gain.disconnect();};
  source.start();
  return true;
}

export function playEpicScream(config = settings.epicPianist) {
  if (factoryMuted) return false;
  if (!config.screamEnabled || !config.screamVolume || !settings.audio.master) { screamStatus = 'muted'; return false; }
  const context = getAudioContext();
  if (!context) { screamStatus = 'unavailable'; return false; }
  if (context.state !== 'running') {
    screamStatus = 'blocked';
    pendingScream = { config: { ...config }, expires: performance.now() + 1800 };
    const button = document.getElementById('audioEnable');
    if (button) button.hidden = false;
    void unlockSound().catch(() => {});
    return false;
  }
  if (screamBuffer?.duration !== config.screamSeconds) {
    const wave = synthesizeScream(context.sampleRate, config.screamSeconds);
    const buffer = context.createBuffer(1, wave.length, context.sampleRate);
    buffer.copyToChannel(wave, 0);
    screamBuffer = { duration: config.screamSeconds, buffer };
  }
  activeScream?.stop();
  const source = context.createBufferSource(), gain = context.createGain();
  source.buffer = screamBuffer.buffer;
  gain.gain.value = Math.min(1, config.screamVolume * settings.audio.master * 1.35);
  source.connect(gain).connect(effectsOutput(context));
  source.onended = () => {
    source.disconnect(); gain.disconnect();
    if (activeScream === source) { activeScream = null; screamStatus = 'played'; }
  };
  activeScream = source;
  source.start();
  screamStarts++;
  screamStatus = 'playing';
  return true;
}

export function stopEpicScream() {
  pendingScream=null;
  activeScream?.stop();activeScream=null;screamStatus='idle';
}
export function refreshVoiceVolume() {
  if (!currentVoice) return;
  if (currentVoice.gain) currentVoice.gain.gain.value = voiceLevel();
  else currentVoice.audio.volume = voiceLevel();
}

function estimatedMouth(start) {
  const t = (performance.now() - start) / 1000;
  return Math.max(0, Math.sin(t * 28)) * (.48 + .32 * Math.sin(t * 8));
}

function playAudio(url, onStart, signal, voice) {
  return new Promise(resolve => {
    const audio = new Audio();
    audio.defaultPlaybackRate = voice.pitch;
    audio.playbackRate = voice.pitch;
    audio.preservesPitch = false;
    let started = false;
    let source;
    let analyser;
    let finished = false;
    currentVoice = { audio };
    refreshVoiceVolume();
    let timeout = setTimeout(() => finish(started), settings.audio.voiceLoadSeconds * 1000);
    const cancel = () => finish(false);
    function finish(success) {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      signal?.removeEventListener('abort', cancel);
      audio.onended = audio.onerror = audio.onplaying = audio.ontimeupdate = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      source?.disconnect();
      analyser?.disconnect();
      currentVoice?.gain?.disconnect();
      currentVoice = null;
      resolve(success);
    }
    audio.onplaying = () => {
      if (started) return;
      audio.playbackRate = voice.pitch;
      started = true;
      clearTimeout(timeout);
      const monitor = () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => finish(true), 8000);
      };
      audio.ontimeupdate = monitor;
      monitor();
      const context = getAudioContext();
      const start = performance.now();
      if (context?.state !== 'running') {
        onStart(() => estimatedMouth(start), () => ({time:audio.currentTime, duration:audio.duration}));
        return;
      }
      source = context.createMediaElementSource(audio);
      analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      const gain = context.createGain();
      currentVoice.gain = gain;
      audio.volume = 1;
      refreshVoiceVolume();
      source.connect(analyser).connect(gain).connect(context.destination);
      const samples = new Float32Array(analyser.fftSize);
      onStart(() => {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const value of samples) sum += value * value;
        return Math.min(1, Math.sqrt(sum / samples.length) * 8);
      }, () => ({time:audio.currentTime, duration:audio.duration}));
    };
    audio.onerror = () => finish(started);
    audio.onended = () => finish(true);
    if (signal?.aborted) { cancel(); return; }
    signal?.addEventListener('abort', cancel, { once: true });
    audio.src = url;
    audio.play().catch(error => {
      if (finished) return;
      if (error.name === 'NotAllowedError') document.getElementById('audioEnable').hidden = false;
      finish(started);
    });
  });
}

let browserVoice;
function playBrowserVoice(text, onStart, signal, voice) {
  return new Promise(resolve => {
    if ((demo && !demo.sound) || !window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      resolve(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    if (demo) {
      const local = speechSynthesis.getVoices().find(v => v.localService && /^pt[-_]?br$/i.test(v.lang));
      if (!local) return resolve(false);
      browserVoice = local;
    }
    utterance.lang = demo ? browserVoice.lang : 'pt-BR';
    utterance.rate = voice.tempo;
    utterance.pitch = voice.pitch;
    utterance.volume = voiceLevel();
    browserVoice ??= speechSynthesis.getVoices().find(voice => /^pt(-|_)?br$/i.test(voice.lang));
    utterance.voice = browserVoice ?? null;
    let started = false;
    let boundary = 0;
    let wordBoundary = 0;
    let speechStarted = 0;
    const cancel = () => { finish(started); speechSynthesis.cancel(); };
    let timeout = setTimeout(cancel, 7500);
    function finish(success) {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', cancel);
      utterance.onstart = utterance.onend = utterance.onerror = utterance.onboundary = null;
      resolve(success);
    }
    utterance.onstart = () => {
      started = true;
      clearTimeout(timeout);
      timeout = setTimeout(cancel, Math.max(30000,text.length * 190 / voice.tempo));
      boundary = performance.now();
      speechStarted = boundary;
      onStart(() => estimatedMouth(boundary), () => ({time:(performance.now()-speechStarted)/1000, boundary:wordBoundary}));
    };
    utterance.onboundary = event => { boundary = performance.now(); wordBoundary = event.charIndex; };
    utterance.onend = () => finish(started);
    utterance.onerror = () => finish(started);
    if (signal?.aborted) { finish(false); return; }
    signal?.addEventListener('abort', cancel, { once: true });
    try { speechSynthesis.speak(utterance); } catch { finish(false); }
  });
}

export async function prepareSpeech(url, signal, timeoutMs = 115000) {
  const path = voicePath(url);
  if (!path || demo) return null;
  try {
    const response = await fetch(path, { mode:'same-origin', redirect:'error', signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) });
    if (response.ok && response.headers.get('content-type')?.startsWith('audio/')) {
      const buffer = await response.arrayBuffer();
      return { url: URL.createObjectURL(new Blob([buffer], {type:response.headers.get('content-type')})), words:readWordTimes(buffer), actor:response.headers.get('X-Chrono-Voice-Actor'), processed:response.headers.get('X-Chrono-Voice-Processed') === '1' };
    }
  } catch { /* Browser speech remains available if the worker is unavailable. */ }
  return null;
}

export async function playSpeech({ reply, audioUrl, actor, renderedVoice, cameraReady, requireActorVoice }, onStart, signal) {
  const profile = voiceProfile(actor?.id);
  const rate = demo?.speechRate ?? 1;
  const voice = demo ? { ...profile, tempo:profile.tempo * rate } : profile;
  // A câmera começa a se mover antes da primeira palavra.
  const context = getAudioContext();
  context?.resume().catch(() => {});
  if (cameraReady) {
    const deadline=performance.now()+1650;
    await wait(220,signal);
    while (!signal?.aborted && performance.now()<deadline && !cameraReady()) await wait(45,signal);
  } else await wait(650, signal);
  if (signal?.aborted) return;
  if (audioUrl && await playAudio(audioUrl, onStart, signal, renderedVoice ? { pitch: 1 } : voice)) return;
  // A local character voice must never silently turn into the browser's generic voice.
  if (requireActorVoice) return;
  if (signal?.aborted || await playBrowserVoice(reply, onStart, signal, voice)) return;
  if (signal?.aborted) return;
  if (!demo) document.getElementById('audioEnable').hidden = false;
  const start = performance.now();
  const duration = Math.max(2400, Math.min(9500, reply.length * 58)) / rate;
  onStart(() => estimatedMouth(start), () => ({time:(performance.now()-start)/1000, duration:duration/1000}));
  await wait(duration, signal);
}

export async function unlockSound() {
  const context = getAudioContext();
  await context?.resume();
  const pending = pendingScream;
  pendingScream = null;
  if (pending && context?.state === 'running' && performance.now() < pending.expires) playEpicScream(pending.config);
}

