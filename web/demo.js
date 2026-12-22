import { createCrew, assistantPose } from './crew.js';
import { songRoutine } from '../public/donate-routines.js';
import { scenes } from '../public/chaos-catalog.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { catalog, sceneSelector } from './catalog.js';
import { mountShowcase } from './showcase.js';
import { mountPanel, viewport, readHud, saveHud } from './panel.js';
import { playlists } from './music.js';
import { mountVideo } from './video.js';
import { createSimulation, createSchedule } from './simulation.js';

const labels = new Map(Object.entries({
  ENTRADA:'INTAKE', FUNIL:'HOPPER', 'PAPELÃO':'CARTON', EMPACOTAR:'PACK', SELAGEM:'SEAL',
  'IMPRESSÃO':'PRINT', 'INSPEÇÃO':'INSPECT', 'EXPEDIÇÃO':'SHIPPING', 'PRODUÇÃO':'PRODUCTION',
  'RESERVA 0':'STORAGE 0', 'LINHA 0':'LINE 0', ABASTECIMENTO:'FEED', EMPACOTAMENTO:'PACKING',
  'Pedra, papel e tesoura':'Rock, paper, scissors', 'Melhor de três':'Best of three',
  'Jogo da velha':'Tic-tac-toe', 'Cubo mágico':'Puzzle cube',
  'Byte venceu':'Byte wins', 'Bip venceu':'Bip wins', 'Vez de Byte':'Byte’s turn', 'Vez de Bip':'Bip’s turn',
  'Empate. Dois gênios.':'Tie. Two geniuses.', 'Empate. Culpa do Wi-Fi.':'Tie. Blame the Wi-Fi.',
  'Calma, foi aquecimento.':'Just warming up.', 'Cadê o VAR da esteira?':'Can we get a replay?',
  'O papel veio com garantia.':'Paper wins again.'
}));
export const label = text => labels.get(text) ?? text;

const audioPreferenceKey = 'chronobot.audio.v1';

function restoreAudioPreferences() {
  try { return JSON.parse(localStorage.getItem(audioPreferenceKey)) ?? {}; }
  catch { return {}; }
}

const $ = id => document.getElementById(id);
function mount({buildRobot,animateRobotFaces,receive,settings,status,unlockSound,updateWebSound,refreshEffectsVolume,clips,director,updateResolution}) {
  const sim = createSimulation(receive);
  const hud = readHud();
  const video = $('videoclip');
  let mobile = false, orbit;
  mountPanel();
  mountShowcase(buildRobot,animateRobotFaces);
  const actions = Object.values(catalog).flat();
  const choice = sceneSelector($('category'),$('scene'));
  const clipChoice = $('clipChoice');
  const player = mountVideo({clips,video,button:$('clip'),picker:$('clipPicker'),choice:clipChoice,
    initialClip:hud.clipChoice,sound:()=>demo.sound});
  function resize() {
    const stage = $('stage');
    const size = viewport(stage.clientWidth,stage.clientHeight,Number($('quality').value));
    Object.assign(settings.graphics,size);
    updateResolution();
    $('resolution').textContent = size.width + ' × ' + size.height;
    if (orbit) {
      demo.camera.aspect = size.width/size.height;
      demo.camera.updateProjectionMatrix();
    }
  }
  // Moving between displays or changing zoom can affect density without a CSS resize.
  function watchDensity() {
    resize();
    matchMedia('(resolution: ' + devicePixelRatio + 'dppx)').addEventListener('change',watchDensity,{once:true});
  }
  watchDensity();
  new ResizeObserver(resize).observe($('stage'));
  $('quality').onchange = resize;
  const backgroundRatio = settings.audio.background / settings.audio.donations;
  const musicVolume = $('musicVolume');
  const effectsVolume = $('effectsVolume');
  const voiceSpeed = $('voiceSpeed');
  const saved = restoreAudioPreferences();

  function setSlider(slider, restored, fallback) {
    slider.value = Number.isFinite(restored) ? restored : fallback;
  }

  function applyAudioPreferences() {
    settings.audio.donations = musicVolume.valueAsNumber / 100;
    settings.audio.background = settings.audio.donations * backgroundRatio;
    settings.audio.effects = effectsVolume.valueAsNumber / 100;
    demo.speechRate = voiceSpeed.valueAsNumber;
    $('voiceSpeedValue').value = demo.speechRate.toFixed(1) + '×';
    refreshEffectsVolume();
  }

  setSlider(musicVolume,saved.music,Math.round(settings.audio.donations * 100));
  setSlider(effectsVolume,saved.effects,Math.round(settings.audio.effects * 100));
  setSlider(voiceSpeed,saved.voice,demo.speechRate);
  applyAudioPreferences();
  for (const slider of [musicVolume,effectsVolume,voiceSpeed]) {
    slider.oninput = () => {
      applyAudioPreferences();
      try {
        localStorage.setItem(audioPreferenceKey,JSON.stringify({
          music:musicVolume.valueAsNumber, effects:effectsVolume.valueAsNumber, voice:demo.speechRate
        }));
      } catch { /* Audio controls still work when browser storage is unavailable. */ }
    };
  }
  for (const url of playlists.donations) {
    for (const id of ['discoTrack','danceTrack']) $(id).add(new Option(songRoutine(url).name,url));
  }
  $('frameLimit').onchange = e => { settings.general.fps = Number(e.target.value); };
  $('theme').onchange = e => { settings.events.theme = e.target.value; };
  $('speed').onchange = e => { settings.general.simulationSpeed = Number(e.target.value); };
  $('subtitles').onchange = e => { settings.general.captions = e.target.checked; };
  $('aa').checked = settings.graphics.antialias;
  $('aa').onchange = e => { settings.graphics.antialias = e.target.checked; };
  $('glow').checked = settings.graphics.bloom;
  $('glow').onchange = e => { settings.graphics.bloom = e.target.checked; };
  $('ambient').checked = settings.graphics.ambientOcclusion;
  $('ambient').onchange = e => { settings.graphics.ambientOcclusion = e.target.checked; };
  const announce = text => { $('notice').textContent = text; };
  function reset() {
    orbit.target.set(0,1,0);
    demo.camera.position.set(6,19,24);
    orbit.update();
  }
  function saveCamera() {
    if (orbit) saveHud({eye:demo.camera.position.toArray(),target:orbit.target.toArray()});
  }
  $('reset').onclick = () => { reset(); saveCamera(); };
  $('camera').onclick = () => {
    if (orbit) {
      orbit.dispose();
      orbit = demo.camera = null;
    } else {
      const cam = demo.camera = director.camera.clone();
      const target = cam.getWorldDirection(cam.position.clone()).multiplyScalar(director.distance).add(cam.position);
      cam.aspect = settings.graphics.width / settings.graphics.height;
      cam.updateProjectionMatrix();
      orbit = new OrbitControls(cam,$('world'));
      orbit.target.copy(target);
      orbit.minDistance = 1.5;
      orbit.maxDistance = 62;
      orbit.maxPolarAngle = Math.PI * .49;
      orbit.screenSpacePanning = false;
      orbit.update();
      orbit.addEventListener('end',saveCamera);
    }
    if (orbit) saveCamera();
    $('stage').classList.toggle('free',Boolean(orbit));
    $('camera').setAttribute('aria-pressed',String(!orbit));
    $('reset').hidden = Boolean(!orbit);
    $('view').hidden = Boolean(orbit);
    updateHelp();
  };

  function updateHelp() {
    $('help').textContent = player.active ? (demo.sound ? 'Sound on' : 'Enable Sound to listen') :
      orbit ? 'Drag to orbit · Scroll or pinch to zoom · Right-drag or use two fingers to pan' : 'Camera follows the action.';
  }

  $('stopDance').onclick = () => receive({type:'stop-dance'});
  $('clip').onclick = () => player.toggle(mobile);
  clipChoice.addEventListener('change',() => {
    saveHud({clipChoice:clipChoice.value});
    if (player.active) player.play(mobile);
  });
  function changeFormat(portrait) {
    if (portrait === mobile) return;
    mobile = portrait;
    document.body.classList.toggle('desktop', !mobile);
    $('desktop').setAttribute('aria-pressed',String(!mobile));
    $('mobile').setAttribute('aria-pressed',String(mobile));
    player.switchTo(mobile);
  }
  $('desktop').onclick = () => changeFormat(false);
  $('mobile').onclick = () => changeFormat(true);
  let elapsed = 0, last;
  const action = (id,message,manual) => {
    if (id === 'chat') return announce(sim.comment(message));
    if (['spark','disco','epic'].includes(id)) return announce(sim.gift(id,manual,id === 'disco' && manual ? message : undefined));
    const selected = actions.find(item=>item.type+':'+item.id===id || item.id===id);
    if (!selected) return;
    receive({type:selected.type,id:selected.id,manualDance:manual && selected.type === 'dance-test',track:message});
    announce(selected.title + ' requested');
  };
  const schedule = createSchedule(action,sim.follow);
  function request(id,message) {
    const hidePanel = () => {
      if (matchMedia('(max-width:640px)').matches && !$('dock').classList.contains('collapsed')) $('fold').click();
    };
    if (id==='burst') {
      const n = Math.min(5,24-status().waiting);
      if (n>0) hidePanel();
      for (let i=0;i<n;i++) sim.follow();
      return announce(n ? n+' visitors joined the line' : 'All lines are full.');
    }
    if (id==='follow') {
      if (status().waiting >= 24) return announce('All lines are full. Try again shortly.');
      hidePanel();
      return announce(sim.follow() + ' joined the line');
    }
    const queued = schedule.request(elapsed,status().busy,id,message);
    if (queued === 0) hidePanel();
    if (queued < 0) announce('Three actions queued. Let one finish first.');
    if (queued > 0) announce('Queued · ' + queued + ' waiting');
    return queued >= 0;
  }
  $('auto').onclick = () => {
    const auto = schedule.toggle(elapsed);
    settings.events.enabled = settings.chat.ambientEnabled = auto;
    $('auto').setAttribute('aria-pressed',String(auto));
    announce(auto ? 'Auto demo running' : 'Auto off · Current jobs will finish');
  };
  function setSound(enabled) {
    demo.sound = enabled;
    if (demo.sound) {
      void unlockSound().catch(() => announce('Audio unavailable on this device'));
    } else {
      window.speechSynthesis?.cancel();
    }
    video.muted = !demo.sound;
    updateWebSound();
    $('sound').setAttribute('aria-pressed',String(demo.sound));
    $('sound').title = demo.sound ? 'Mute sound' : 'Enable sound';
    updateHelp();
  }
  function resumeSound(event) {
    if (event.target.closest?.('#sound')) return;
    if (event.type === 'keydown' && !['Enter',' '].includes(event.key)) return;
    if (!demo.sound) setSound(true);
    cancelResume();
  }
  function cancelResume() {
    document.removeEventListener('pointerdown',resumeSound);
    document.removeEventListener('keydown',resumeSound);
  }
  if (hud.sound === true) {
    document.addEventListener('pointerdown',resumeSound);
    document.addEventListener('keydown',resumeSound);
    $('sound').title = 'Tap to resume sound';
  }
  $('sound').onclick = () => {
    cancelResume();
    setSound(!demo.sound);
    saveHud({sound:demo.sound});
  };
  $('view').onclick = () => {
    const split = settings.camera.split === 'off';
    settings.camera.split = split ? 'on' : 'off';
    $('view').setAttribute('aria-pressed',String(split));
  };
  for (const button of document.querySelectorAll('[data-action]')) button.onclick = () => {
    const id = button.dataset.action;
    const track = id === 'disco' ? $('discoTrack').value : '';
    if (request(id,track) && track && !demo.sound) setSound(true);
  };
  const danceButtons = catalog.Dances.map(dance => {
    const button = document.createElement('button');
    button.textContent = dance.title;
    button.value = dance.id;
    button.onclick = () => selectDance(button);
    $('danceList').append(button);
    return button;
  });
  let selectedDance;
  function selectDance(button) {
    selectedDance = button;
    for (const item of danceButtons) item.setAttribute('aria-pressed',String(item === button));
    $('playDance').textContent = 'Play · ' + button.textContent;
  }
  selectDance(danceButtons.find(button=>button.value===hud.dance) ?? danceButtons[0]);
  $('danceList').addEventListener('click',()=>saveHud({dance:selectedDance.value}));
  $('shuffleDance').onclick = () => {
    const options = danceButtons.filter(item=>item!==selectedDance);
    selectDance(options[Math.floor(Math.random()*options.length)]);
    saveHud({dance:selectedDance.value});
    selectedDance.scrollIntoView({block:'nearest'});
  };
  $('playDance').onclick = () => {
    const track = $('danceTrack').value;
    if (request('dance-test:'+selectedDance.value,track) && track && !demo.sound) setSound(true);
  };
  $('random').onclick = () => {
    const list = $('scene');
    list.selectedIndex = (list.selectedIndex + 1 + Math.floor(Math.random()*(list.length-1)))%list.length;
    saveHud({scene:list.value});
  };
  $('run').onclick = () => request(choice());
  $('chat').onsubmit = event => {
    event.preventDefault();
    const text = $('message').value.trim();
    if (text && request('chat',text)) {
      $('message').blur();
      $('message').value='';
    }
  };
  for (let i=0;i<8;i++) sim.follow(false);
  sim.rank();
  function restoreHud() {
    for (const id of ['frameLimit','theme','speed','quality','category','scene','danceTrack','discoTrack',
      'subtitles','aa','glow','ambient']) {
      const field = $(id);
      const checkbox = field.type === 'checkbox';
      const value = hud[id];
      if (checkbox && typeof value === 'boolean') field.checked = value;
      else if (!checkbox && Array.from(field.options).some(option=>option.value===value)) field.value = value;
      field.dispatchEvent(new Event('change'));
      field.addEventListener('change',()=>saveHud({[id]:checkbox ? field.checked : field.value}));
    }
    if (hud.mobile === true) changeFormat(true);
    for (const id of ['desktop','mobile']) $(id).addEventListener('click',()=>saveHud({mobile}));
    for (const id of ['auto','view','camera']) {
      const button = $(id);
      if (typeof hud[id] === 'boolean' && hud[id] !== (button.getAttribute('aria-pressed') === 'true')) button.click();
      button.addEventListener('click',()=>saveHud({[id]:button.getAttribute('aria-pressed') === 'true'}));
    }
    if (orbit) {
      const vector = v => Array.isArray(v) && v.length===3 && v.every(Number.isFinite);
      if (vector(hud.eye) && vector(hud.target)) {
        demo.camera.position.fromArray(hud.eye);
        orbit.target.fromArray(hud.target);
        orbit.update();
      } else reset();
      saveCamera();
    }
    resize();
  }
  let nextStats = 0;
  demo.update = now => {
    if (!player.active) elapsed += Math.min(120,now-(last ?? now));
    last = now;
    if (now < nextStats) return;
    nextStats = now+150;
    const state = status();
    if ($('toolbar').disabled) {
      $('loading').hidden = true;
      setTimeout(() => player.preload(mobile), 600);
      $('toolbar').disabled = $('sound').disabled = $('mobile').disabled = $('desktop').disabled = false;
      $('controls').disabled = false;
      restoreHud();
      $('loading').dispatchEvent(new Event('ready'));
    }
    const watching = player.active;
    $('stopDance').hidden = watching || !state.dancing;
    $('stopDance').disabled = state.danceEnding;
    const rate = (watching || !state.fps ? '—' : Math.round(state.fps)) + ' FPS';
    if ($('fps').textContent !== rate) $('fps').textContent = rate;
    if ($('controls').disabled !== watching || $('clip').getAttribute('aria-pressed') !== String(watching)) {
      document.body.classList.toggle('watching',watching);
      $('controls').disabled = $('camera').disabled = $('reset').disabled = $('view').disabled = watching;
      updateHelp();
      $('clip').setAttribute('aria-pressed',String(watching));
      $('clip').querySelector('span').textContent = watching ? 'Stop video' : 'Play video';
    }
    if (watching) return;
    $('packed').textContent = state.total;
    $('visitors').textContent = state.received;
    schedule.update(elapsed,state);
  };
}

export const demo = {
  crew:createCrew(), assistantPose,
  sound:false, speechRate:1.4, mount,
  playlists: () => playlists,
  musicElement(url) {
    const prepared = $('backgroundMusic');
    return prepared?.getAttribute('src') === url ? prepared : new Audio();
  },
  banner({gift,epic,dance},routine) {
    if (dance) return 'Dance · ' + routine.name.toUpperCase();
    return gift.user.name + (epic ? ' · Piano drop!' : ' · ' + gift.name);
  },
  settings() {
    const size = viewport(globalThis.innerWidth || 1152,globalThis.innerHeight || 648,1);
    const small = globalThis.matchMedia?.('(max-width: 700px)').matches ?? false;
    return {
      general:{fps:60,simulationSpeed:1.7}, camera:{split:'off',transitionSeconds:1.85,damping:5,idleShotSeconds:8},
      graphics:{...size,antialias:true,ambientOcclusion:true,bloom:!small,
        geometry:small ? 'low' : 'normal',particles:.6},
      dialogue:{spontaneousFrequency:1,ollamaScenes:false},
      chat:{ambientEnabled:true,ambientIntervalSeconds:10},events:{
        enabled:true,intervalSeconds:8,actorCooldown:6,
        weights:Object.fromEntries(Object.entries(scenes).map(([id,scene]) => [
          id, (Array.isArray(scene.actors) ? scene.actors.length : scene.actors) > 1 ? 3 : .65
        ]))
      },gifts:{defaultCelebrationDurationSeconds:10,resumeDelaySeconds:.6}
    };
  }
};
