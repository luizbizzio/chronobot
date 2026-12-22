
import { settings } from './settings.js';

export function mixLevels(config, { speaking, celebrating, epic }) {
  const duck = speaking ? config.voiceDucking : 1;
  return {
    background: config.master * config.background * duck * (epic ? 0 : celebrating ? config.giftDucking : 1),
    donations: config.master * config.donations * duck,
    voice: config.master * config.voice,
    effects: config.master * config.effects
  };
}

export function nextTrack(files, previous, order, random = Math.random) {
  if (!files.length) return null;
  if (files.length === 1) return files[0];
  if (order === 'sequential') return files[(files.indexOf(previous) + 1) % files.length];
  const eligible = files.filter(file => file !== previous);
  return eligible[Math.floor(random() * eligible.length)];
}

export function donationEnvelope(elapsed, duration, config) {
  return Math.max(0, Math.min(1, elapsed / config.fadeInSeconds, (duration - elapsed) / config.fadeOutSeconds));
}

function nameOf(url) {
  try { return decodeURIComponent(url.split('/').at(-1)); }
  catch { return url; }
}

export function createMixer({ dynamicDuck = false, media = () => new Audio(), unlock = () => {}, config = () => settings.audio, output } = {}) {
  let playlist = { background: [], donations: [] };
  let active = null, outgoing = null, donation = null;
  let previousBackground, previousDonation;
  let status = 'loading', speaking = false, paused = false, backgroundGain = 0;
  let muted = false, duck = 1;
  let lastRetry = 0;
  const failed = new Map();

  function available(category, now) {
    return playlist[category].filter(url => (failed.get(url) || 0) <= now);
  }

  function reportError(error) {
    if (error?.name === 'NotAllowedError') {
      status = 'blocked';
      unlock();
      return true;
    }
    return false;
  }

  function stop(track) {
    if (!track) return;
    track.audio.onended = track.audio.onerror = track.audio.onplaying = null;
    track.audio.pause();
    track.output?.disconnect();
    track.audio.removeAttribute?.('src');
    track.audio.load?.();
  }

  function play(track) {
    const attempt = track.audio.play();
    attempt?.catch(error => {
      if (active !== track && donation !== track && outgoing !== track) return;
      if (!reportError(error)) fail(track);
    });
  }

  function load(url, kind, loop) {
    const audio = media(url);
    audio.preload = 'auto';
    audio.loop = loop;
    audio.volume = 0;
    audio.muted = muted;
    // Reassigning src would discard a preloaded track.
    if (audio.getAttribute?.('src') !== url) audio.src = url;
    const track = { audio, url, kind, fade: 0, started: false, output: output?.(audio) };
    if (track.output) audio.volume = 1;
    audio.onplaying = () => {
      if (!track.started) track.show?.onTrackPlaying?.(audio.duration);
      track.started = true;
      if (kind === 'background') status = 'playing';
    };
    audio.onerror = () => fail(track);
    if (kind === 'background') audio.onended = () => { if (track === active) advanceBackground(); };
    return track;
  }

  function fail(track) {
    failed.set(track.url, Date.now() + 60000);
    if (track === active) {
      stop(active);
      active = null;
      status = 'error';
    } else if (track === outgoing) {
      stop(outgoing);
      outgoing = null;
    } else if (track === donation) {
      const show = track.show;
      stop(donation);
      donation = null;
      if (show.requestedTrack) show.onTrackEnded?.();
      else startDonation(show);
    }
  }

  function advanceBackground() {
    const url = nextTrack(available('background', Date.now()), previousBackground, config().order);
    if (!url) { status = playlist.background.length ? 'error' : 'empty'; return; }
    stop(outgoing);
    outgoing = active?.started && !active.audio.ended ? active : null;
    if (!outgoing) stop(active);
    previousBackground = url;
    active = load(url, 'background', playlist.background.length === 1);
    status = 'loading';
    play(active);
  }

  function setPlaylists(files) {
    const next = { background: files.background || [], donations: files.donations || [] };
    for (const key of Object.keys(next)) next[key] = next[key].filter(url => typeof url === 'string' && url.startsWith('/music/'));
    playlist = next;
    for (const [url, until] of failed) {
      if (until <= Date.now() || !next.background.includes(url) && !next.donations.includes(url)) failed.delete(url);
    }
    if (active && !playlist.background.includes(active.url)) {
      stop(active);
      active = null;
    }
    if (active) active.audio.loop = playlist.background.length === 1;
    if (!active) advanceBackground();
  }

  function startDonation(show) {
    if (donation?.show === show) return;
    stop(donation);
    donation = null;
    const tracks = available('donations', Date.now());
    const url = show.requestedTrack
      ? tracks.find(track => track === show.requestedTrack)
      : nextTrack(tracks, previousDonation, config().order);
    if (!url || show.epic) {
      if (show.trackPlaying || show.requestedTrack) show.onTrackEnded?.();
      return;
    }
    previousDonation = url;
    donation = load(url, 'donation', !show.fullTrack);
    donation.show = show;
    if (show.fullTrack) donation.audio.onended = () => show.onTrackEnded?.();
    donation.previousTime = 0;
    donation.loopTime = 0;
    show.onTrack?.(url);
    if (!paused) play(donation);
  }

  function setVolume(track, volume) {
    track.volume = volume;
    if (track.output) track.output.gain.value = muted ? 0 : volume;
    else track.audio.volume = volume;
  }

  function update(dt, show, freeze) {
    const prefs = config();
    if (freeze !== paused) {
      paused = freeze;
      if (donation) {
        if (paused) donation.audio.pause();
        else play(donation);
      }
    }
    if (donation && (donation.show !== show || !show.trackPlaying && show.time >= show.musicDuration)) {
      stop(donation);
      donation = null;
    }
    const gains = mixLevels(prefs, { speaking: speaking && !dynamicDuck, celebrating: Boolean(show), epic: show?.epic });
    if (dynamicDuck) {
      // Speech needs a faster attack than a song crossfade.
      const target = speaking ? prefs.voiceDucking : 1;
      duck += (target-duck)*(1-Math.exp(-dt/(speaking ? .055 : .38)));
      gains.donations *= duck;
    }
    const fadeSeconds = gains.background < backgroundGain ? prefs.fadeOutSeconds : prefs.fadeInSeconds;
    const amount = dynamicDuck ? 1-Math.exp(-dt/(show ? .09 : .36)) : Math.min(1, dt / fadeSeconds);
    backgroundGain += (gains.background - backgroundGain) * amount;
    if (active?.started && !active.audio.loop && Number.isFinite(active.audio.duration) &&
        active.audio.duration - active.audio.currentTime <= prefs.fadeOutSeconds && !outgoing) advanceBackground();
    if (active?.started) {
      active.fade = Math.min(1, active.fade + dt / prefs.fadeInSeconds);
      setVolume(active, backgroundGain * duck * active.fade);
    }
    if (outgoing) {
      const fading = active?.started || !active;
      if (fading) outgoing.fade = Math.max(0, outgoing.fade - dt / prefs.fadeOutSeconds);
      setVolume(outgoing, backgroundGain * duck * outgoing.fade);
      if (!outgoing.fade || outgoing.audio.ended) { stop(outgoing); outgoing = null; }
    }
    if (donation) {
      const elapsed = show.trackPlaying ? donation.audio.currentTime : show.time;
      const duration = show.trackPlaying ? donation.audio.duration : show.musicDuration;
      setVolume(donation, gains.donations * donationEnvelope(elapsed, duration, prefs));
    }
    if (!active && status === 'error' && Date.now() - lastRetry >= 5000) {
      lastRetry = Date.now();
      advanceBackground();
    }
  }

  return {
    setPlaylists, startDonation, update,
    stopDonation(){stop(donation);donation=null;},
    setMuted(value) {
      muted = value;
      for (const track of [active, outgoing, donation]) {
        if (!track) continue;
        track.audio.muted = value;
        if (track.output) setVolume(track, track.volume ?? 0);
      }
    },
    setSpeaking(value) { speaking = value; },
    donationTime(show) {
      if (donation?.show !== show || !donation.started) return null;
      const {currentTime,duration} = donation.audio;
      if (currentTime < donation.previousTime-.2 && Number.isFinite(duration)) donation.loopTime += duration;
      donation.previousTime = currentTime;
      return donation.loopTime + currentTime;
    },
    unlock() {
      if (active?.audio.paused) play(active);
      else if (!active) advanceBackground();
      if (donation?.audio.paused && !paused) play(donation);
    },
    status: () => ({
      status, speaking,
      background: active?.started ? nameOf(active.url) : null,
      donation: donation?.started ? nameOf(donation.url) : null
    })
  };
}
