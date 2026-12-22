
import { demo } from './mode.js';
import * as THREE from '/vendor/three.module.js';
import { cube, buildRobot } from './factory.js';
import { animateStationHardware, createLane, insertJob, runLane, priceTag, updateConveyors } from './industrial.js';
import { buildWorkshop, graphite, lightMaterial, refreshWorkshopLighting } from './workshop.js';
import { laneSpecs } from './layout.js';
import { leastLoaded, nextShow } from './production.js';
import { createStacker } from './stacker.js';
import { resolveSpeechActor } from './speech-identity.js';
import { startFrameLoop } from './frame-loop.js';
import { createShows, setFace } from './show.js';
import { createDirector } from './director.js';
import { Dialogue, stockRequest } from './ambient.js';
import { prepareSpeech, playSpeech, playGiftChime, playEpicScream, unlockSound, getAudioContext, refreshEffectsVolume, refreshVoiceVolume, screamAudioState, muteFactorySpeech, stopEpicScream } from './speech.js';
import { createEvents } from './events.js';
import { createUpgrade } from './software-upgrade.js';
import { settings, applySettings } from './settings.js';
import { createMixer } from './audio-mix.js';
import { createPackingFX } from './packing.js';
import { createVideoclips } from './videoclips.js';
import { createSeasonal } from './seasonal.js';
import { createLeisure } from './leisure.js';
import { addCartoonMotion, animateRobotFaces, keepFeetAboveFloor, smoothRobotPoses } from './robot-motion.js';
import { createConveyorRepair } from './conveyor-repair.js';
import { createSplitView, eventViewHeight } from './split-view.js';
import { createRenderEffects } from './render-effects.js';
import { createLiveAudience } from './live-audience.js';
import { audienceLines } from './audience-lines.js';
import { isStageGift } from './donate-routines.js';
import { createWorkshopAutomation } from './workshop-automation.js';
import { createCaptions } from './captions.js';
import { createMaintenance } from './maintenance.js';
import {interruptForFarewell} from './farewell-policy.js';
import {createFarewell} from './farewell.js';
import { createBoxEscape } from './box-escape.js';

const $ = id => document.getElementById(id);
const caption = $('caption');
const captions = createCaptions(caption, $('stage'), settings);
let useChatterbox = false;
async function loadSettings() {
  try {
    const response = await fetch('/api/config', { signal: AbortSignal.timeout(2500) });
    if (response.ok) {
      const { chatterbox, ...value } = await response.json();
      useChatterbox = chatterbox === true;
      applySettings(value);
    }
  } catch {}
}
if (demo) applySettings(demo.settings());
else await loadSettings();
const renderer = new THREE.WebGLRenderer({ canvas: $('world'), powerPreference: 'high-performance', antialias:false });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;
let appliedWidth, appliedHeight;
function updateResolution() {
  const { width, height } = settings.graphics;
  if (width === appliedWidth && height === appliedHeight) return;
  appliedWidth = width;
  appliedHeight = height;
  document.documentElement.style.setProperty('--stage-aspect', width / height);
  renderer.setSize(width, height, false);
}
updateResolution();

const scene = new THREE.Scene();
scene.background = new THREE.Color('#202530');
scene.fog = new THREE.Fog('#202530', 122, 200);
const roomLight = new THREE.HemisphereLight('#d9eeff','#64637d',1.44);
scene.add(roomLight);
const sun = new THREE.DirectionalLight('#ffe4c1', 2.85);
sun.position.set(6, 23, 9);
scene.add(sun);
const rim = new THREE.DirectionalLight('#a7d9ff', 1.54);
rim.position.set(-12, 10, -13);
scene.add(rim);
buildWorkshop(scene);
const lanes = laneSpecs.map((spec, index) => createLane(scene, spec, index));
const animateWorkshop = createWorkshopAutomation(scene);
animateWorkshop(0);
const repair = createConveyorRepair(scene, lanes);
const renderEffects = createRenderEffects(renderer, scene, { multisample:Boolean(demo) });
const splitView = createSplitView(renderer, $('splitDivider'), renderEffects, lanes,scene);
let splitActive = false;
const stacker = createStacker(scene);
const assistants = [-1, 1].map(side => {
  const robot = buildRobot(scene, side < 0 ? 'byte' : 'bip');
  robot.group.position.set(13.05 + side * 1.36, 0, 3.6);
  robot.group.rotation.y = -side * .7;
  robot.group.scale.setScalar(.77 * robot.profile.size);
  const wrist = robot.limbs[side < 0 ? 0 : 1].elbow;
  cube(wrist, graphite, 0, -.38, .18, .32, .39, .075);
  cube(wrist, lightMaterial(side < 0 ? '#6defff' : '#fa77c1'), 0, -.38, .222, .24, .27, .012);
  return robot;
});
const robots = [...lanes.map(lane => lane.robot), ...assistants, stacker.robot];
const leisure = createLeisure(scene, assistants);
let requestedLeisure=null;
let nextGameAt = 2.4, gamesSinceSocial = 0;
const audioButton = $('audioEnable');
let musicContext;
const mixer = createMixer({
  dynamicDuck: Boolean(demo),
  media: demo ? demo.musicElement : undefined,
  unlock: () => { audioButton.hidden = false; },
  output: demo ? audio => {
    const context = musicContext ??= getAudioContext();
    if (!context) return;
    const gain = context.createGain();
    gain.gain.value = 0;
    context.createMediaElementSource(audio).connect(gain).connect(context.destination);
    return gain;
  } : undefined
});
let webMusicLoaded = false;
function updateWebSound() {
  mixer.setMuted(!demo.sound || clips.playing);
  muteFactorySpeech(!demo.sound || clips.playing);
  if (!demo.sound) return;
  if (webMusicLoaded) mixer.unlock();
  else {
    webMusicLoaded = true;
    mixer.setPlaylists(demo.playlists());
    if (shows.current?.onTrack && shows.current.time < shows.current.musicDuration) {
      mixer.startDonation(shows.current);
    }
  }
}
const clips = createVideoclips($('videoLayer'), $('videoclip'), {
  onPlaying(playing) {
    if (playing) activeSpeech?.controller.abort();
    mixer.setMuted(playing || Boolean(demo && !demo.sound));
    muteFactorySpeech(playing || Boolean(demo && !demo.sound));
  },
  unlock() { audioButton.hidden = false; },
  volume: () => settings.audio.master
});
audioButton.addEventListener('click', () => {
  mixer.unlock();
  clips.resume();
  void unlockSound().catch(() => { audioButton.hidden = false; });
  audioButton.hidden = true;
});
async function refreshPlaylists() {
  try {
    const response = await fetch('/api/playlists', { signal: AbortSignal.timeout(2500) });
    if (response.ok) mixer.setPlaylists(await response.json());
  } catch {}
}
if (!demo) {
  void refreshPlaylists();
  setInterval(refreshPlaylists, 15000);
}
const shows = createShows(scene,sun,stacker,robots,$('giftAlert'),playGiftChime,mixer,[sun,rim,roomLight]);
const upgrade = createUpgrade(stacker.robot, queueSpeech);
const packingFX = createPackingFX(scene);
const dialogue = new Dialogue();
let readyChrono = [], nextChrono = 8, nextAddress = 25, lastChronoUrl, lastAddress=-1;
async function refreshChronoVoice() {
  try {
    const response = await fetch('/api/voice/chrono-ready', { signal: AbortSignal.timeout(2500) });
    if (response.ok) readyChrono = await response.json();
  } catch {}
}
if (!demo) {
  void refreshChronoVoice();
  setInterval(refreshChronoVoice, 20000);
}
const events = createEvents(scene, robots, {
  onLine: queueSpeech,
  async improvise(id, actors, signal) {
    if (demo) return;
    const response = await fetch('/api/scene-dialogue', { method:'POST', signal, headers:{'Content-Type':'application/json'},
      body:JSON.stringify({id,actors}) });
    if (response.ok) return response.json();
  }
});
const seasonal = createSeasonal(scene, events.robots);
const maintenance = createMaintenance(scene,events.robots,()=>[...activeJobs(),...shows.looseCrates],()=>stacker.pads);
const boxEscape = createBoxEscape(scene,stacker,renderer,queueSpeech);
const smoothPoses = smoothRobotPoses(events.robots);
const director = createDirector(lanes,scene,()=>[
  ...events.occluders, ...robots.map(robot=>robot.group), ...activeJobs().map(job=>job.root)
]);
const followers = [];
const specials = [];
const playedEpics = new Set();
const epicLoadedAt = Date.now();
function epicKey(gift) {
  return 'chrono-epic:' + JSON.stringify([gift.showId ?? [gift.at, gift.user?.id, gift.giftId]]);
}
const giftStreams = ['gift', 'gift1', 'gift2', 'gift3'].map(kind => ({ kind, queue: [] }));
const inputs = [{ kind: 'follow', queue: followers }, { kind: 'special', queue: specials }, ...giftStreams];
const speechQueue = [];
const recentGifts = new Map();
const query = new URLSearchParams(location.search);
let received = 0, serial = 0, turn = 0, clock = 0, realClock = 0;
let productionResume = 0, previous, frameDeadline, frameLimit, activeSpeech = null, speaker = null, mouth = () => 0;
let focus = null, focusUntil = 0, nextFocus = 0, nextCongestion = 0, nextMilestone = 1;
let hasDemo = false, paused = false, voiceKind = null, lastExplosionAt = 0, staleGifts = 0;
let stockArmed = false, stockLinePending = false, nextStockLine = 0;
let testDance = null;
const rendererId = demo ? 'local' : crypto.randomUUID();
const farewell=createFarewell({scene,robots:events.robots,renderer,captions,settings,stage:$('stage'),black:$('farewellBlack'),rendererId});
const acknowledgements=new Map();
const audience=createLiveAudience({card:$('followNotice'),pollCard:$('audiencePoll'),rank:$('liveRank')},
  demo ? () => {} : (kind,id)=>acknowledgements.set(kind+':'+id,{kind,id,at:Date.now()}));
let pollGame, addressRequested=false, audienceSpot, featuredKind;
let audienceOnline=false, nextFollowSpot=0;

function applyPoll(poll) {
  const previous=audience.setPoll(poll);
  if (previous) events.cancelPoll(previous);
  if (previous && pollGame?.id===previous) pollGame=null;
}

function laneForFollower(id) {
  for (const lane of lanes) {
    if (lane.input.some(person=>person.id===id) || lane.belt.some(job=>job.person.id===id) ||
        lane.output.some(dock=>dock.job.person.id===id)) return lane.index+1;
  }
}
function trace(category, message, detail) {
  if (settings.general.debug) console.debug('[' + category + '] ' + message, detail);
}

function activeJobs() {
  return [
    ...lanes.flatMap(lane => [...lane.belt, ...lane.output.map(dock => dock.job)]),
    ...stacker.pads.flatMap(pad => pad.boxes),
    ...(stacker.job ? [stacker.job] : [])
  ];
}

function updateGiftCount(gift) {
  const { id } = gift.user;
  const count = Math.max(gift.giftCount || 0, recentGifts.get(id) || 0);
  recentGifts.delete(id);
  recentGifts.set(id, count);
  if (recentGifts.size > 256) recentGifts.delete(recentGifts.keys().next().value);
  for (const person of [...followers, ...lanes.flatMap(lane => lane.input)]) {
    if (person.id === id) person.giftCount = Math.max(person.giftCount || 0, count);
  }
  for (const job of new Set(activeJobs())) {
    if (job.person.id !== id || (job.person.giftCount || 0) >= count) continue;
    job.person.giftCount = count;
    if (job.priced) priceTag(job);
  }
}

async function pull(stream) {
  const limit = stream.kind === 'follow' ? settings.general.followerBuffer
    : stream.kind === 'special' ? settings.gifts.pendingEpic : settings.gifts.pendingPerTier;
  const capacity = limit - stream.queue.length;
  if (capacity <= 0 || stream.loading) return;
  stream.loading = true;
  try {
    const params = new URLSearchParams({ session: stream.session || '', offset: stream.offset || 0, limit: Math.min(capacity, 32) });
    const response = await fetch('/api/production/' + stream.kind + '?' + params);
    if (!response.ok) return;
    const page = await response.json();
    if (stream.kind === 'follow') {
      stream.queue.push(...page.events);
      for (const person of page.events) audience.follow(person);
      if (page.events.length) { dialogue.observe(page.events.length >= 5 ? 'burst' : 'follow', realClock); events.observe(true); }
    } else for (const gift of page.events) {
      updateGiftCount(gift);
      if (stream.kind === 'special') {
        if (!Number.isFinite(gift.at) || gift.at < epicLoadedAt) continue;
        const key = epicKey(gift);
        let played = playedEpics.has(key);
        try { played ||= localStorage.getItem(key) === '1'; } catch {}
        if (!played && !specials.some(queued => epicKey(queued) === key)) specials.push(gift);
      } else if (!giftExpired(gift)) stream.queue.push(gift);
      else staleGifts++;
    }
    stream.session = page.session;
    stream.offset = page.offset;
  } catch {
    // Keep the last cursor. The next poll retries without skipping the batch.
  } finally { stream.loading = false; }
}

let frontendRevision;
function connect() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(protocol + '//' + location.host + '/ws');
  socket.onopen = () => { socket.send(JSON.stringify({type:'renderer-register',id:rendererId})); void loadSettings().then(() => { updateResolution(); refreshVoiceVolume(); refreshWorkshopLighting(); }); };
  socket.onmessage = event => {
    let data;
    try { data = JSON.parse(event.data); } catch { return; }
    receive(data);
  };
  socket.onclose = () => setTimeout(connect, 2200);
  socket.onerror = () => socket.close();
}

function receive(data) {
    if (demo && data.type === 'ranking') updateRanking(data.users);
    else if (demo && data.type === 'gift') {
      updateGiftCount(data.gift);
      (data.epic ? specials : giftStreams[0].queue).push(data.gift);
    } else if (data.type === 'snapshot') {
      frontendRevision = data.frontendRevision;
      if(data.finishLive)farewell.request(data.finishLive);
      hasDemo = data.demo;
      audienceOnline=data.status==='live';
      paused = data.paused === true;
      received = data.followCount;
      updateRanking(data.leaderboard || []);
      applyPoll(data.poll);
    } else if(data.type==='finish-live')farewell.request(data);
    else if (data.type === 'follow') {
      received++;
      audience.follow(data.user);
      if (demo) {
        followers.push(data.user);
        events.observe(true);
        if (data.user.live) dialogue.observe('follow',realClock);
      }
      else if (data.user?.live) void pull(inputs[0]);
    } else if (data.type==='audience-poll') applyPoll(data.poll);
    else if (data.type==='audience-address') addressRequested=true;
    else if (!demo && data.type === 'settings') {
      applySettings(data.value);
      updateCaption();
      updateResolution();
      refreshVoiceVolume();
      refreshWorkshopLighting();
      void refreshPlaylists();
    } else if (data.type === 'operator') paused = data.paused === true;
    else if (data.type === 'scene-test') events.request(data.id);
    else if (data.type === 'dance-test') {
      testDance = {id:data.id, manualDance:Boolean(demo && data.manualDance), track:demo && data.track};
    } else if (demo && data.type === 'stop-dance') {
      shows.endDance();
    }
    else if (data.type === 'repair-test') repair.request();
    else if(data.type==='escape-test')boxEscape.request(data.branch);
    else if(data.type==='action-test') {
      if(data.id==='repair')repair.request();
      else if(['rps','tic','rubik'].includes(data.id))requestedLeisure=data.id;
      else if(data.id.startsWith('charge-'))maintenance.request(data.id.slice(7));
      else if(data.id==='upgrade')upgrade.request();
      else if(data.id==='audience')addressRequested=true;
      else if(data.id==='scream')playEpicScream();
    }
    else if (data.type === 'videoclip') clips.play(data);
    else if (data.type === 'speech') {
      if (!data.expiresAt || data.expiresAt > Date.now()) {
        dialogue.observe('activity', realClock);
        queueSpeech(data);
      }
    } else if (data.type === 'like') {
      dialogue.observe('activity', realClock);
      events.observe();
      if (data.count >= 100) lanes[serial % lanes.length].cheerUntil = clock + 1.5;
    }
}

if (!demo) {
  connect();
  for (const stream of inputs) void pull(stream);
  setInterval(() => { for (const stream of inputs) void pull(stream); }, settings.general.pollMs);
}

let rankingKey;
function updateRanking(users) {
  const key = JSON.stringify(users);
  if (rankingKey === key) return;
  rankingKey = key;
  const ranking = $('liveRank');
  ranking.hidden = !users.length;
  const formatter = new Intl.NumberFormat(demo ? 'en' : 'pt-BR');
  const rows = users.slice(0, 7).map((user, index) => {
    const row = document.createElement('li');
    const position = document.createElement('span');
    position.className = 'rank-position';
    position.textContent = index + 1;
    const avatar = document.createElement('span');
    avatar.className = 'rank-avatar';
    avatar.textContent = user.name.trim().slice(0, 1).toUpperCase();
    if (user.avatar?.startsWith('/api/avatar/')) {
      const photo = new Image();
      photo.alt = '';
      photo.src = user.avatar;
      photo.onerror = () => photo.remove();
      avatar.append(photo);
    }
    const details = document.createElement('span');
    const name = document.createElement('strong');
    name.textContent = user.name;
    const score = document.createElement('small');
    score.textContent = user.points > 0 ? formatter.format(user.points) + ' pts' :
      formatter.format(user.interactions) + (user.interactions === 1 ? ' interação' : ' interações');
    details.append(name, score);
    row.append(position, avatar, details);
    return row;
  });
  $('rankList').replaceChildren(...rows);
}

function discardSpeech(index) {
  const [entry] = speechQueue.splice(index, 1);
  entry.controller.abort();
  entry.item.onComplete?.();
  if (entry.prepared) URL.revokeObjectURL(entry.prepared);
}

function queueSpeech(item) {
  if(farewell.active){item.onComplete?.();return;}
  if (demo) item = {...item, audioUrl:null};
  if (typeof item.actor === 'string') item = {...item, actor:resolveSpeechActor(item.actor, events.robots, stacker.robot)};
  while (speechQueue.length >= settings.general.speechQueue) discardSpeech(0);
  const controller = new AbortController();
  const preset = /^\/api\/(?:ambient|scene|actor|audience)-voice\//.test(item.audioUrl || '');
  const entry = { item, preset, controller, state: demo ? 'ready' : 'waiting', prepared: null, until: ['poll','poll-result'].includes(item.kind) ? item.expiresAt : Date.now() + 240000 };
  speechQueue.push(entry);
  if (!demo) prepareQueuedSpeech();
}

function prepareQueuedSpeech() {
  const running = speechQueue.filter(entry => !entry.preset && entry.state === 'preparing').length;
  let free = 2 - running;
  for (const entry of speechQueue) {
    if (entry.state !== 'waiting' || (!entry.preset && free <= 0)) continue;
    if (!entry.preset) free--;
    entry.state = 'preparing';
    const renderedVoice = useChatterbox;
    void prepareSpeech(entry.item.audioUrl, entry.controller.signal, renderedVoice && entry.preset ? 4000 : 190000)
      .then(prepared => {
        const url = prepared?.url;
        if (entry.controller.signal.aborted) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        entry.prepared = url;
        entry.words = prepared?.words;
        entry.renderedVoice = Boolean(url && (prepared.processed || renderedVoice));
        if (prepared?.actor && !entry.item.actor) entry.item.actor=resolveSpeechActor(prepared.actor, events.robots, stacker.robot);
        if (!url && renderedVoice && entry.item.audioUrl && !entry.controller.signal.aborted && (entry.attempts || 0)<2) {
          entry.attempts=(entry.attempts || 0)+1;
          entry.state='retrying';
          setTimeout(()=>{if(!entry.controller.signal.aborted){entry.state='waiting';prepareQueuedSpeech();}},entry.attempts*1200);
          return;
        }
        entry.state = renderedVoice && !url ?
          'missing' : 'ready';
      }).finally(prepareQueuedSpeech);
  }
}

function playable(entry, index) {
  const { item } = entry;
  if(boxEscape.active && item.scene!==boxEscape.current)return false;
  if (entry.state !== 'ready' || item.actor?.group.visible === false) return false;
  if (['audience','gift'].includes(item.kind) && (events.current || leisure.has(item.actor) || repair.has(item.actor) ||
      item.actor===stacker.robot && !stacker.safe)) return false;
  if (events.current && item.scene !== events.current && (item.kind !== 'ambient' || events.current.speak)) return false;
  return !item.scene || !speechQueue.slice(0, index).some(prior => prior.item.scene === item.scene);
}

function playQueuedSpeech() {
  for (let i = speechQueue.length - 1; i >= 0; i--) {
    const { item, state, until } = speechQueue[i];
    if (state === 'missing' || Date.now() >= until || (item.scene && item.scene !== events.current && ['boss','thief'].includes(item.actor.id))) discardSpeech(i);
  }
  if (activeSpeech || clips.active || shows.current && !shows.current.short || upgrade.active ||
      pendingFeatureShow() && !events.current?.pollId && !boxEscape.active) return;
  const chat = speechQueue.findIndex((entry, index) => ['chat','poll','poll-result'].includes(entry.item.kind) && playable(entry, index));
  const index = chat >= 0 ? chat : speechQueue.findIndex(playable);
  if (index >= 0) void say(speechQueue.splice(index, 1)[0]);
}

async function say(entry) {
  const { item, prepared, renderedVoice, controller } = entry;
  activeSpeech = entry;
  voiceKind = item.kind;
  const robot = item.actor || stacker.robot;
  try {
    speaker = robot;
    const cameraReady=!demo?.camera && ['chat','audience','scene'].includes(item.kind) ? ()=>director.settled &&
      (item.scene ? director.shot.startsWith('scene:'+item.scene.id+':') :
        director.shot===(item.kind==='audience' ? 'audience' : 'speech')) : null;
    await playSpeech({ ...item, audioUrl: prepared, actor: robot, renderedVoice,cameraReady,requireActorVoice:useChatterbox },
      (sample, playback) => {
        mouth = sample;
        captions.start(item.reply, robot.profile.name, entry.words, playback, robot.hairColor || robot.profile.color);
        updateCaption();
        mixer.setSpeaking(true);
      }, controller.signal);
  } catch (error) {
    trace('Voz', 'Reprodução interrompida', error.message);
  } finally {
    activeSpeech = null;
    voiceKind = null;
    if (prepared) URL.revokeObjectURL(prepared);
    speaker = null;
    mouth = () => 0;
    captions.clear();
    updateCaption();
    mixer.setSpeaking(false);
    if (!controller.signal.aborted) demo?.crew.answered(item,realClock);
    item.onComplete?.();
  }
}

function updateCaption() {
  captions.style();
}

function giftExpired(gift) {
  return Number.isFinite(gift.at) && Date.now() - gift.at > settings.gifts.maxAgeSeconds * 1000;
}

function pendingShow() {
  return specials.length || testDance || giftStreams.some(stream => stream.queue.length);
}
function pendingFeatureShow() {
  return specials.length || testDance || giftStreams.some(stream=>stream.queue.some(isStageGift));
}

function selectShow() {
  if (specials.length) {
    const show = nextShow(specials, []);
    const key = epicKey(show.gift);
    if (!demo) {
      playedEpics.add(key);
      try { localStorage.setItem(key, '1'); } catch {}
    }
    return show;
  }
  if (testDance) {
    const {id:dance, manualDance, track} = testDance;
    testDance = null;
    return { dance, manualDance, epic:false, gift:{ simulated:true, requestedTrack:track, name:'Coreografia', giftId:'test', points:500 } };
  }
  for (let i=giftStreams.length-1;i>=0;i--) {
    const queue=giftStreams[i].queue;
    const index=queue.findIndex(isStageGift);
    if (index>=0) return {gift:queue.splice(index,1)[0],epic:false};
  }
  const stream = giftStreams.findLast(item => item.queue.length);
  return stream ? nextShow([], stream.queue) : null;
}

function step(dt) {
  clock += dt;
  if (shows.current?.pausesProduction) return;
  if (!farewell.requested && !boxEscape.active && !shows.current && !events.current && !maintenance.current && !leisure.current?.pollId && !activeSpeech && !specials.length && stacker.safe) upgrade.start();
  const showReady = !farewell.requested && !boxEscape.active && !shows.current && !events.current && !maintenance.current && !leisure.current?.pollId && !upgrade.active && pendingShow() &&
    realClock >= productionResume && !activeSpeech;
  const featureReady=showReady && pendingFeatureShow();
  if (showReady && (stacker.safe || !featureReady)) {
    const show = selectShow();
    repair.stop();
    shows.start(show);
    if (show.gift.showId && show.gift.thanks) {
      const actor=shows.current.actor || shows.current.performers?.[0] || stacker.robot;
      queueSpeech({kind:'gift',actor,reply:show.gift.thanks,expiresAt:Date.now()+240000,
        audioUrl:'/api/gift-voice/'+show.gift.showId+'?actor='+encodeURIComponent(actor.id)});
    }
    trace('Presentes', 'Evento iniciado', { epic: show.epic, tier: shows.current.routine.tier, seconds: shows.current.duration });
    if (!shows.current.short) focus = null;
    return;
  }
  while (followers.length) {
    const lane = leastLoaded(lanes, turn);
    if (!lane) break;
    const person = followers.shift();
    person.giftCount = Math.max(person.giftCount || 0, recentGifts.get(person.id) || 0);
    lane.input.push(person);
    turn = (lane.index + 1) % lanes.length;
  }
  let movingLoads = stacker.job ? 1 : 0;
  for (const lane of lanes) movingLoads += lane.belt.length + lane.output.length;
  for (const lane of lanes) {
    const entered=movingLoads < settings.general.maxActiveObjects && insertJob(lane, serial+1);
    if (entered) {
      movingLoads++;
      serial++;
      if (entered.person.live && realClock>=nextFollowSpot && (!audienceSpot || realClock>audienceSpot.expires) &&
          Date.now()-entered.person.at<120000) {
        audienceSpot={job:entered,expires:realClock+30};
        nextFollowSpot=realClock+16;
      }
    }
    runLane(lane, dt, clock);
    if (lane.incidentAt !== lane.lastIncident) {
      lane.lastIncident = lane.incidentAt;
      dialogue.observe('incident', realClock);
    }
    if (shows.current && !shows.current.short || events.has(lane.robot) || repair.has(lane.robot) || maintenance.has(lane.robot)) continue;
    const active = lane.stations[lane.operatorStage].status.visible;
    lane.robot.state = active ? 'WORKING' : 'IDLE';
    const robot=lane.robot, hand=lane.index%2;
    lane.actorTime=(lane.actorTime ?? 0)+dt*settings.factory.robotSpeed*(lane.workRate ?? 1);
    const actorTime=lane.actorTime;
    const limb=robot.limbs[hand], support=robot.limbs[1-hand];
    const idle = settings.factory.incidentsEnabled &&
      (actorTime + lane.index * 2.3) % settings.factory.idleGestureSeconds < 1.55;
    const task = lane.belt.find(job => job.stage === lane.operatorStage);
    const progress = task ? Math.min(1, task.elapsed / settings.factory.stageSeconds[lane.operatorStage]) : 0;
    const ease=THREE.MathUtils.smootherstep;
    const anticipation=active ? ease(progress,0,.20) : 0;
    const reach=anticipation*(1-ease(progress,.62,.97));
    const check=active ? ease(progress,.72,.96) : 0;
    const side=hand ? -1 : 1;
    robot.head.rotation.y = active ? -side*(.15+reach*.26) : Math.sin(actorTime*.8+lane.index)*.24;
    robot.head.rotation.x = active ? .12+reach*.21-check*.11 : idle ? .18+Math.sin(actorTime*1.7)*.12 : .04;
    robot.head.rotation.z = side*.075*check;
    robot.body.position.y = -.041*reach;
    robot.body.rotation.x = .092*reach;
    robot.body.rotation.z = side*.112*reach;
    limb.arm.rotation.x = active ? -.24-reach*1.08 : idle ? -.52 : -.1;
    limb.elbow.rotation.x = active ? -.20-reach*.59 : idle ? -.35 : 0;
    support.arm.rotation.x = -.13+reach*.22;
    support.elbow.rotation.x = -.13-check*.27;
    for (const {knee} of robot.limbs) knee.rotation.x=.22*reach;
    setFace(robot, lane.cheerUntil > clock ? ':D' : active ? (task?.incident && progress > .45 ? '😬' : progress > .84 ? '^_^' : '•_•') :
      idle && !lane.input.length ? '-_-' : null);
  }
  if (!shows.current || shows.current.short) for (const [index, robot] of assistants.entries()) {
    if (events.has(robot) || leisure.has(robot) || maintenance.has(robot)) continue;
    robot.state = 'IDLE';
    if (demo) {
      demo.assistantPose(robot,speaker,dt,realClock);
      continue;
    }
    const arm = robot.limbs[index].arm;
    arm.rotation.x = -.62 + Math.sin(clock * 2 + index) * .12;
    robot.head.rotation.x = .12 + Math.sin(clock * 1.2 + index) * .17;
    robot.head.rotation.y = Math.sin(clock * 1.7 + index * 2) * .38;
  }
  const before = stacker.total;
  if ((!shows.current || shows.current.short) && !boxEscape.active && !upgrade.active && !events.has(stacker.robot) && !maintenance.has(stacker.robot) &&
      !(voiceKind==='audience' && speaker===stacker.robot)) {
    stacker.step(lanes, dt, clock, !featureReady && !events.awaitingChrono && !upgrade.pending);
    stacker.robot.state = stacker.safe ? 'IDLE' : 'WORKING';
  }
  if (stacker.total !== before) {
    const pad = stacker.pads.find(item => item.boxes.length && item.boxes.at(-1) === stacker.lastStored);
    if (pad?.boxes.length === pad.slots.length) upgrade.request();
    else if (pad?.boxes.length === pad.slots.length - 2) dialogue.observe('capacity', realClock);
    else if (pad?.boxes.length === settings.factory.pyramidBase ** 2 + 1) dialogue.observe('height', realClock);
    else if (stacker.total >= nextMilestone) {
      nextMilestone = stacker.total + 4;
      dialogue.observe('box', realClock);
      if (settings.chat.ambientEnabled) demo?.crew.notice('box',realClock,stacker.total);
    }
    if (stacker.total % 25 === 0) trace('Produção', 'Caixas empilhadas', stacker.total);
  }
  if (focus && (clock >= focusUntil || focus.stage >= 8)) focus = null;
  if (!focus && realClock >= nextFocus) {
    let best = -1;
    for (const lane of lanes) for (const job of lane.belt) {
      const score = (job.elapsed > 0 ? 4 : 0) + (job.stage === 1 ? 4 : job.stage >= 4 ? 3 : 0);
      if (score > best) { focus = job; best = score; }
    }
    if (focus) {
      focusUntil = clock + settings.camera.focusSeconds;
      nextFocus = realClock + settings.camera.closeIntervalSeconds;
    }
  }
}

let nextTelemetry = 0, telemetryBusy = false, fps = 0, frames = 0, fpsWindow = 0;
let reportedShot, reportedAudio;

function telemetry() {
  if (demo || telemetryBusy) return;
  telemetryBusy = true;
  const snapshot = {
    id: rendererId, fps, total: stacker.total, waiting: Math.max(0, received - stacker.total),
    clip: clips.active, speechPreparing: speechQueue.filter(entry => entry.state !== 'ready').length,
    pendingGifts: specials.length + giftStreams.reduce((sum, stream) => sum + stream.queue.length, 0), staleGifts,
    pyramid: stacker.pads[0]?.boxes.length || 0, phase: stacker.phase, shot: director.shot,
    event: shows.current?.gift.name || (upgrade.active ? 'Atualização do Chrono' : (repair.current || events.current || leisure.current)?.definition.name) || null, explosionAt: lastExplosionAt,
    audienceReady:!shows.current && !repair.current && !upgrade.active && !events.current && !addressRequested,
    lines: lanes.map(lane => ({ input: lane.input.length, belt: lane.belt.length, output: lane.output.length, completed: lane.completed,
      broken: Boolean(lane.broken) })),
    audio: { ...mixer.status(), voice: voiceKind, actor:speaker?.id || null, source:activeSpeech ? activeSpeech.renderedVoice ? 'local' : 'browser' : null, scream:screamAudioState().status }
  };
  fetch('/api/renderer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snapshot),
    signal: AbortSignal.timeout(2400) }).then(async response=>{
    if(!response.ok)return;
    const status=await response.json();
    if(!status.primary)return;
    if(status.finishLive)farewell.request(status.finishLive);
    const pending=[...acknowledgements].slice(0,32);
    await Promise.allSettled(pending.map(async ([key,event])=>{
      if (Date.now()-event.at>60000) { acknowledgements.delete(key); return; }
      const result=await fetch('/api/audience/seen',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...event,rendererId}),signal:AbortSignal.timeout(1500)});
      if (result.ok) acknowledgements.delete(key);
    }));
  }).catch(() => {}).finally(() => { telemetryBusy = false; });
}

function tickShow(dt) {
  const show = shows.current;
  if (!show) return;
  const exploded = show.exploded;
  let remaining = dt;
  while (remaining > .00001 && shows.current) {
    const slice = Math.min(remaining, 1 / 40);
    shows.step(slice);
    remaining -= slice;
  }
  if (show.exploded && !exploded) {
    lastExplosionAt = Date.now();
    dialogue.observe('explosion', realClock);
    if (settings.general.debug) trace('Física', 'Explosão', shows.diagnostics());
  }
  if (!shows.current) {
    productionResume = realClock + settings.gifts.resumeDelaySeconds;
    if (!show.short && settings.chat.ambientEnabled) demo?.crew.notice(show.epic ? 'piano' : 'dance',realClock);
    if (show.epic) {
      dialogue.observe('recovery', realClock);
      if (settings.general.debug) trace('Física', 'Recuperação concluída', shows.diagnostics());
    }
    else {
      dialogue.observe(show.routine.tier >= 2 ? 'premium' : 'gift', realClock);
      dialogue.observe('dance', realClock);
    }
  }
}

function audienceAction() {
  const result=audience.takeResult();
  if (!result) return;
  if(result.winner.action==='opinion'){audience.play(result.id);return;}
  if (result.winner.action.startsWith('rps:')) pollGame={id:result.id,move:Number(result.winner.action.at(-1))};
  else events.request(result.winner.action,result.id);
}

function updateFollowSpotlight() {
  featuredKind=null;
  if (!audienceSpot) return focus;
  const {job,expires}=audienceSpot;
  if (realClock>expires || !job.root.parent || job.stage>7) { audienceSpot=null; return focus; }
  if (job.stage===3 || job.stage===4) featuredKind='follow-transform';
  if (job.stage===6 || job.stage===7) featuredKind='follow-box';
  return featuredKind ? job : focus;
}

function addressAudience() {
  const manual=addressRequested;
  if (!manual && (demo || !audienceOnline && !hasDemo || realClock<nextAddress || !settings.chat.ambientEnabled ||
      !settings.dialogue.robotsEnabled)) return false;
  if ((!manual && audience.poll) || audience.poll?.phase==='result' || pollGame || events.current || leisure.current || repair.current ||
      boxEscape.active || maintenance.current || pendingFeatureShow() || audienceSpot && !manual) return false;
  const choices=audienceLines.map(({actor},index)=>({actor:robots.find(robot=>robot.id===actor),index}))
    .filter(({actor,index})=>index!==lastAddress && actor.group.visible && (actor===stacker.robot ? stacker.safe :
      !['WORKING','WALKING'].includes(actor.state)));
  if (!choices.length) return false;
  const {actor,index}=choices[manual ? choices.length-1 : Math.floor(Math.random()*choices.length)];
  addressRequested=false;
  nextAddress=realClock+68+Math.random()*32;
  lastAddress=index;
  queueSpeech({kind:'audience',actor,reply:audienceLines[index].text,audioUrl:'/api/audience-voice/'+index+'.wav'});
  return true;
}

const cameraPosition=new THREE.Vector3(), lens=new THREE.Vector3();
function lookIntoCamera(robot) {
  robot.group.getWorldPosition(cameraPosition);
  lens.copy((demo?.camera ?? director.camera).position).sub(cameraPosition);
  robot.group.getWorldDirection(cameraPosition);
  const relative=Math.atan2(lens.x,lens.z)-Math.atan2(cameraPosition.x,cameraPosition.z);
  const yaw=Math.atan2(Math.sin(relative),Math.cos(relative));
  robot.body.rotation.y=THREE.MathUtils.clamp(yaw*.61,-1.35,1.35);
  robot.head.rotation.y=THREE.MathUtils.clamp(yaw-robot.body.rotation.y,-1.02,1.02);
  robot.head.rotation.x=-Math.atan2(lens.y-robot.head.position.y,Math.hypot(lens.x,lens.z))*.76;
  robot.head.rotation.z=Math.sin(realClock*3)*.044;
  robot.limbs[1].elbow.rotation.x=-.22-Math.min(1,mouth())*.44;
}

function frame(now) {
  captions.step();
  clips.update();
  const limit = clips.playing ? 20 : settings.general.fps;
  const frameMs = 1000 / limit;
  if (limit !== frameLimit || now - frameDeadline > 250) {
    frameLimit = limit;
    frameDeadline = now;
  }
  if (now + 1 < frameDeadline) return;
  const intervals = Math.floor((now + 1 - frameDeadline) / frameMs) + 1;
  frameDeadline += frameMs * intervals;
  const elapsed = previous === undefined ? 0 : (now - previous) / 1000;
  const dt = Math.min(.12, elapsed);
  previous = now;
  realClock += Math.min(.75, elapsed);
  if(farewell.requested && !farewell.active) {
    interruptForFarewell({speech:activeSpeech,escape:boxEscape,shows,upgrade,maintenance,clips,events,leisure,repair,mixer,
      clearQueue(){while(speechQueue.length)discardSpeech(0);},stopScream:stopEpicScream});
    if(stacker.job)stacker.job.root.visible=false;
    muteFactorySpeech(false);
    farewell.start(director.camera);
  }
  if(farewell.active) {
    farewell.step(dt);
    if(realClock>=nextTelemetry){nextTelemetry=realClock+1;telemetry();}
    return;
  }
  if (clips.playing) {
    if (realClock >= nextTelemetry) {
      nextTelemetry = realClock + 2.5;
      telemetry();
    }
    return;
  }
  fpsWindow += elapsed;
  frames++;
  if (fpsWindow >= 1) { fps = frames / fpsWindow; frames = 0; fpsWindow = 0; }
  if (!paused) tickShow(Math.min(.75, elapsed));
  if (!paused) upgrade.tick(dt);
  audienceAction();
  repair.update(dt, realClock, {
    allowed: !boxEscape.active && !maintenance.current && !shows.current && !upgrade.active && !events.current,
    automatic: !paused && settings.events.enabled && settings.events.beltRepair && !pendingShow() && !leisure.current,
    cameraReady:director.settled && director.shot.startsWith('scene:beltRepair:')
  });
  const quietProduction = paused || (!followers.length && !stacker.job &&
    lanes.every(lane => !lane.input.length && !lane.belt.length && !lane.output.length));
  const idlePlay = quietProduction && settings.events.enabled && !repair.current &&
    (paused || !pendingFeatureShow() && !upgrade.pending) && !shows.current && !upgrade.active;
  const playingVote=Boolean(leisure.current?.pollId);
  const addressQueued=speechQueue.some(entry=>entry.item.kind==='audience');
  const addressDue=addressRequested || !demo && (audienceOnline || hasDemo) && realClock>=nextAddress &&
    settings.chat.ambientEnabled && settings.dialogue.robotsEnabled && !audienceSpot && !audience.poll;
  if ((!idlePlay && !leisure.current?.manual || events.hasRequest || pollGame || addressDue || voiceKind==='audience') && !playingVote) {
    leisure.stop();
    nextGameAt = realClock + 1.45;
    if (!quietProduction) gamesSinceSocial = 0;
  } else if (leisure.current && !leisure.update(dt)) nextGameAt = realClock + 1.45;
  if(requestedLeisure && !boxEscape.active && !maintenance.current && !leisure.current && !events.current && !shows.current && !repair.current && !activeSpeech){
    leisure.start(null,requestedLeisure);requestedLeisure=null;
  }
  if (pollGame && !boxEscape.active && !maintenance.current && !leisure.current && !shows.current && !events.current && !repair.current && !upgrade.active &&
      !activeSpeech && !pendingFeatureShow()) {
    leisure.start(pollGame);
    pollGame=null;
  }
  const socialTurn = idlePlay && gamesSinceSocial >= 2 && realClock < nextGameAt + 2.6;
  events.update(dt, realClock, {
    camera:demo?.camera ?? director.camera, blocking:Boolean(boxEscape.active || maintenance.current || repair.current || leisure.current || shows.current && !shows.current.short ||
      upgrade.active || upgrade.pending || pendingFeatureShow() || (addressDue || addressQueued) && !events.current),
    deferSocial: idlePlay && (!socialTurn || realClock < nextGameAt),
    expediteSocial: socialTurn,
    chat:!clips.active && (voiceKind === 'chat' || speechQueue.some(entry => entry.item.kind === 'chat' && entry.state === 'ready')),
    voice:Boolean(activeSpeech), speakingScene:activeSpeech?.item.scene, speaker, paused:false, stackerSafe:stacker.safe,
    load:followers.length, available: robot => {
      const lane = lanes.find(lane => lane.robot === robot);
      return !maintenance.has(robot) && (!lane || !repair.has(robot) && !lane.stations[lane.operatorStage].status.visible);
    }
  });
  if (events.current) {
    gamesSinceSocial = 0;
    nextGameAt = realClock + 1.45;
  } else if (idlePlay && !boxEscape.active && !maintenance.current && !leisure.current && !events.hasRequest && !pollGame && !addressDue && !addressQueued && voiceKind!=='audience' &&
      audience.poll?.phase!=='voting' && realClock >= nextGameAt && !socialTurn) {
    if (gamesSinceSocial >= 2) gamesSinceSocial = 0;
    leisure.start();
    gamesSinceSocial++;
  }
  let simulation = paused ? 0 : dt * settings.general.simulationSpeed *
    (hasDemo ? THREE.MathUtils.clamp(Number(query.get('speed')) || 1, 1, 12) : 1);
  while (simulation > .00001) {
    const slice = Math.min(simulation, 1 / 40);
    step(slice);
    simulation -= slice;
  }
  const productionRunning = !paused && !shows.current?.pausesProduction;
  for (const lane of lanes) {
    updateConveyors(lane);
    animateStationHardware(lane,dt,realClock,productionRunning);
  }
  animateWorkshop(paused ? 0 : dt);
  maintenance.update(paused ? 0 : dt, {
    allowed:!boxEscape.active && quietProduction && !leisure.current && !events.current && !repair.current && !shows.current &&
      !upgrade.active && !activeSpeech && !events.hasRequest && !addressDue && !addressQueued && !pendingShow(),
    interrupt:!quietProduction || Boolean(events.hasRequest || pendingShow() || repair.current || pollGame || addressDue || addressQueued),
    available:robot=>robot!==speaker && !events.has(robot) && !leisure.has(robot) && !repair.has(robot) &&
      (robot!==stacker.robot || stacker.safe) && !['WALKING','WORKING','DANCING'].includes(robot.state)
  });
  packingFX(lanes);
  const busy = followers.length >= 5 || lanes.some(lane => lane.input.length >= settings.factory.inputCapacity);
  const remaining = Math.max(0, received-stacker.total-stacker.escaped);
  if (remaining >= 3) {
    stockArmed = true;
    stockLinePending = false;
  }
  if (stockArmed && remaining <= 2 && realClock >= nextStockLine) {
    stockArmed = false;
    stockLinePending = true;
  }
  if (realClock >= nextCongestion) {
    nextCongestion = realClock + 6;
    if (busy && lanes.filter(lane => lane.output.length >= settings.factory.outputCapacity).length >= 2) {
      dialogue.observe('congestion', realClock);
    }
    for (const { queue } of giftStreams) while (queue.length && giftExpired(queue[0])) { queue.shift(); staleGifts++; }
  }
  if (!clips.active && !shows.current && !upgrade.active && !activeSpeech && !events.current?.speak && !speechQueue.length) {
    const quiet = !busy && !stacker.job && lanes.every(lane => !lane.belt.length && !lane.output.length);
    let item;
    if (!addressAudience() && settings.chat.ambientEnabled && !pendingShow() && !events.hasRequest &&
        audience.poll?.phase!=='voting') {
      if (stockLinePending) {
        stockLinePending = false;
        nextStockLine = realClock + 75;
        item = stockRequest;
      } else {
        const exchange = demo && !events.current && !repair.current && !leisure.current &&
          !boxEscape.active && !maintenance.current && assistants.every(r=>r.group.visible) ?
          demo.crew.take(realClock) : null;
        if (exchange) dialogue.next = Math.max(dialogue.next,realClock+8);
        const contextual = exchange ?? dialogue.take(realClock,settings.chat,quiet || Boolean(demo));
        if (demo) item = contextual;
        else if (realClock >= nextChrono && readyChrono.length) {
          const options = readyChrono.filter(line => !line.invite);
          const choices = options.filter(line => line.audioUrl !== lastChronoUrl);
          const selected = (choices.length ? choices : options)[Math.floor(Math.random() * (choices.length || options.length))];
          if (selected) {
            item = { kind: 'ambient', reply: selected.text, audioUrl: selected.audioUrl };
            lastChronoUrl = selected.audioUrl;
            nextChrono = realClock + 12 + Math.random() * 5;
          }
        }
        if (!item && contextual && readyChrono.some(line => line.audioUrl === contextual.audioUrl)) item = contextual;
      }
    }
    if (item) queueSpeech(item);
  }
  playQueuedSpeech();
  mixer.update(dt, shows.current, paused);
  shows.poseThanks();
  smoothPoses.apply(dt);
  const restoreDance = shows.posePerformance(dt);
  try {
    animateRobotFaces(events.robots, dt, realClock, speaker, mouth());
    addCartoonMotion(events.robots,dt,realClock);
    for (const robot of events.robots) if (robot.group.visible && (events.has(robot) || robot===stacker.robot ||
      repair.has(robot) || robot.state==='WORKING' || robot.state==='SURPRISED')) {
      keepFeetAboveFloor(robot);
    }
    stacker.drawGrip();
    boxEscape.update(paused ? 0 : dt,realClock,!events.current && !shows.current && !repair.current &&
      !maintenance.current && !leisure.current && !upgrade.active && !activeSpeech,demo?.camera ?? director.camera,speaker,mouth());
    const sceneFocus = boxEscape.current || repair.current || events.current || leisure.current || maintenance.current;
    const featured=updateFollowSpotlight();
    const addressing=voiceKind==='audience' && speaker;
    const split=settings.camera.split!=='off' && !demo?.camera;
    director.step(dt,realClock,shows.current,stacker,upgrade.active ? stacker.robot :
      voiceKind === 'ambient' || activeSpeech?.item.scene && activeSpeech.item.scene === events.current ? null : speaker,
      split ? null : featured,busy,sceneFocus,split ? null : featuredKind,addressing,
      eventViewHeight(renderer.domElement.height,split),split);
    if (addressing) lookIntoCamera(speaker);
    if (voiceKind==='gift' && speaker && !shows.current && !events.has(speaker) && !repair.has(speaker)) {
      lookIntoCamera(speaker);
      speaker.head.rotation.z += Math.sin(realClock*5)*.09;
      speaker.limbs[1].arm.rotation.x=-1.1;
      speaker.limbs[1].elbow.rotation.z=Math.sin(realClock*8)*.22;
    }
    const camera = demo?.camera ?? director.camera;
    seasonal.update(settings.events.theme, realClock, camera);
    const shot=director.shot;
    const holdProduction=!director.settled;
    splitActive=splitView.render(camera,split,dt,settings.graphics,audienceSpot?.job,
      holdProduction,repair.current?.lane);
    boxEscape.renderImpact();
    if (sceneFocus?.pollId && director.settled && shot.startsWith('scene:'+sceneFocus.id+':')) audience.play(sceneFocus.pollId);
    const followInView=split ? splitView.featured : director.featured;
    audience.update({now:realClock,shot,productionSpot:split && followInView ?
      followInView.stage>=6 ? 'follow-box' : 'follow-transform' : null,
      blocked:Boolean(shows.current || addressing || repair.current || clips.active),
      focused:followInView,line:laneForFollower});
  }
  finally { stacker.resetGrip(); restoreDance?.(); smoothPoses.restore(); }
  if (realClock >= nextTelemetry) {
    nextTelemetry = realClock + 2.5;
    if (settings.general.debug) {
      const audio = mixer.status().status;
      if (director.shot !== reportedShot) trace('Câmera', 'Enquadramento', reportedShot = director.shot);
      if (audio !== reportedAudio) trace('Áudio', 'Estado do mixer', reportedAudio = audio);
    }
    telemetry();
  }
}
if (demo) {
  hasDemo = true;
  demo.mount({
    buildRobot, animateRobotFaces, receive, settings, unlockSound, updateWebSound, refreshEffectsVolume, clips, director, updateResolution,
    status: () => ({
      fps, received, total:stacker.total, waiting:received-stacker.total-stacker.escaped,
      dancing:Boolean(shows.current && !shows.current.epic && !shows.current.short),
      danceEnding:Boolean(shows.current?.endingDance),
      busy:Boolean(pendingShow() || shows.current || events.current || events.hasRequest || repair.current ||
        requestedLeisure || leisure.current || boxEscape.active || upgrade.pending || upgrade.active ||
        activeSpeech || speechQueue.length || maintenance.current),
    })
  });
  let lost = false;
  renderer.domElement.addEventListener('webglcontextlost', () => { lost = true; });
  renderer.domElement.addEventListener('webglcontextrestored', () => { lost = false; });
  let animation;
  function animate(now) {
    if (!lost) {
      frame(now);
      demo.update(now);
    }
    animation = requestAnimationFrame(animate);
  }
  function syncVisibility() {
    cancelAnimationFrame(animation);
    previous = frameDeadline = frameLimit = undefined;
    if (!document.hidden) animation = requestAnimationFrame(animate);
  }
  document.addEventListener('visibilitychange',syncVisibility);
  syncVisibility();
} else startFrameLoop(frame, () => settings.general.fps);

window.productionState = () => (settings.general.debug || query.has('debug') && hasDemo) ? {
  total: stacker.total, received, phase: stacker.phase, stackerPace:stacker.pace,archiveCount: stacker.archiveCount, shot: director.shot,
  show: shows.current ? { epic: shows.current.epic, tier: shows.current.routine.tier, time: shows.current.time,
    short:shows.current.short,
    duration:shows.current.duration,dance:shows.current.routine.name,song:shows.current.song?.key,
    onStage:shows.current.onStage,groups:shows.current.shots?.map(shot=>shot.actors.length),
    visibleDancers:shows.current.performers?.filter(robot=>robot.group.visible).length } : null,
  expression: stacker.robot.expression, pads: stacker.pads.map(pad => pad.boxes.length),
  lanes: lanes.map(lane => ({ style: lane.theme.style, shape:lane.inlet.shape, offsets:[...lane.offsets], turnOffset:lane.turnOffset,
    completed: lane.completed, input: lane.input.length, output: lane.output.length, broken: Boolean(lane.broken),rate:lane.workRate ?? 1,
    pickup: lane.pickup(0),
    belt: lane.belt.map(job => ({ z: job.z, stage: job.stage, elapsed: job.elapsed, fill: job.fill?.progress || 0 })) })),
  pending: followers.length, speaking: Boolean(speaker), speechPreparing: speechQueue.filter(entry => entry.state === 'preparing').length,
  clip: clips.active, distance: director.distance, paused, fps, staleGifts,
  audio: { ...mixer.status(), scream:screamAudioState() }, physics: shows.diagnostics(),
  theme:settings.events.theme, splitActive, detailLane:splitActive ? splitView.lane : null,
  detailSubject:splitActive ? splitView.subject : null,poll:audience.poll,addressing:voiceKind==='audience',
  ...(demo ? {frameLimit:settings.general.fps,view:(demo.camera ?? director.camera).position.toArray(),free:Boolean(demo.camera)} : {}),
  farewell:farewell.diagnostics(),graphics:renderEffects.active, repair:repair.current ? { lane:repair.current.lane.index, time:repair.current.time,
    exploded:repair.current.exploded,
    face:repair.current.robot.expression } : null, leisure:leisure.current ? { id:leisure.current.id, time:leisure.current.time,
    actors:leisure.current.actors.map(robot=>({id:robot.id, face:robot.expression})) } : null,
  chaos:events.status(), upgrade:upgrade.status(), robots:robots.map(robot=>({ id:robot.id, name:robot.profile.name, state:robot.state })),
  maintenance:maintenance.diagnostics(),boxEscape:boxEscape.diagnostics()
} : null;
