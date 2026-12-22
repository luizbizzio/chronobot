import { scenes, danceTitles } from './chaos-catalog.js';
import { settings } from './settings.js';
import { seasonalThemes } from './seasonal-themes.js';
import { playEpicScream, unlockSound, screamAudioState } from './speech.js';
import './voice-studio.js';
import { createCaptionControls } from './caption-controls.js';
import {sceneMenu} from './scene-menu.js';

const $ = id => document.getElementById(id);
const slider = $('fpsSlider');
const number = $('fpsNumber');
const clipInterval = $('clipInterval');
const automaticClips = $('automaticClips');
const renderWidth = $('renderWidth'), renderHeight = $('renderHeight'), windowsStartup = $('windowsStartup');
const seasonalTheme = $('seasonalTheme');
const splitCamera = $('splitCamera'), repairEnabled = $('repairEnabled');
const captionPanel = createCaptionControls((enabled, style) => {
  updateDraft('general', 'captions', enabled);
  for (const [key, value] of Object.entries(style)) updateDraft('captions', key, value);
});
const graphicControls = [...document.querySelectorAll('[data-graphic]')];
for (const [id, title] of Object.entries(seasonalThemes)) seasonalTheme.add(new Option(title, id));
let baseline, fpsTimer, savingFps = false, savingStartup = false, resolutionDirty = false, frontendRevision;
const states = { ready: 'IA disponível', checking: 'Verificando provedor', unavailable: 'Provedor indisponível, fallback limitado',
  'missing-key': 'Chave ausente, fallback limitado', 'missing-model': 'Modelo local não instalado', rules: 'Regras locais, capacidade limitada' };

async function request(url, payload) {
  const response = await fetch(url, payload === undefined ? { signal: AbortSignal.timeout(8000), cache: 'no-store' } : {
    signal: AbortSignal.timeout(30000), method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) throw new Error([data.error, ...(data.issues || [])].filter(Boolean).join('\n'));
  return data;
}

function field(parent, label, value) {
  const p = document.createElement('p');
  const strong = document.createElement('strong');
  strong.textContent = label + ' ';
  p.append(strong, document.createTextNode(String(value)));
  parent.append(p);
}

function updateVideos({count,playing,nextAt,intervalMinutes,automatic}, live, audience) {
  if (!automaticClips.disabled) automaticClips.checked = automatic;
  if (document.activeElement !== clipInterval && !clipInterval.disabled) clipInterval.value = intervalMinutes;
  const left = Math.max(0, Math.ceil((nextAt - Date.now()) / 1000));
  const time = Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  $('clipState').textContent = live?.clip ? 'Tocando '+live.clip : playing ? 'Abrindo videoclipe…' :
    count ? count+(count===1 ? ' vídeo' : ' vídeos')+(automatic ? ' · Próximo em '+time : ' · Reprodução manual') : 'Pasta vazia · adicione vídeos em public/videoclipes';
  $('playClip').disabled = playing || !count || ['voting','result'].includes(audience?.poll?.phase);
}
let loadingVideos = false;
async function refreshVideos() {
  if (loadingVideos) return;
  loadingVideos = true;
  try { const data = await request('/api/operator/videos'); updateVideos(data, data.renderer, data.audience); }
  catch { $('clipState').textContent = 'Sem conexão com o servidor. Tentando novamente…'; }
  finally { loadingVideos = false; }
}
$('finishLive').addEventListener('click', async () => {
  $('finishLive').disabled=true;
  $('finishLiveState').textContent='Preparando a despedida…';
  try { await request('/api/operator/finish-live',{}); $('finishLiveState').textContent='Chrono vai se despedir. O aplicativo e as duas janelas fecharão ao terminar.'; }
  catch(error) { $('finishLiveState').textContent=error.message; $('finishLive').disabled=false; }
});
async function refresh() {
  try {
    const data = await request('/api/operator');
    frontendRevision = data.frontendRevision;
    if(data.finishLive){$('finishLive').disabled=true;$('finishLiveState').textContent=data.finishLive.phase==='requested' || !data.finishLive.startedAt && data.finishLive.phase!=='black' ? 'Enviando despedida ao visualizador…' : data.finishLive.phase==='black' ? 'Despedida concluída. Encerrando…' : 'Despedida em andamento…';}
    if (!seasonalTheme.disabled && document.activeElement !== seasonalTheme) seasonalTheme.value = data.theme;
    if (!splitCamera.disabled) splitCamera.value = data.split;
    if (!repairEnabled.disabled) repairEnabled.checked = data.beltRepair;
    captionPanel.sync(data.captions, data.captionStyle);
    for (const control of graphicControls) if (!control.disabled) control.checked = data.graphics?.[control.dataset.graphic] === true;
    if (!fpsTimer && !savingFps && ![slider, number].includes(document.activeElement)) setFpsFields(data.fps);
    if (!resolutionDirty && ![renderWidth, renderHeight].includes(document.activeElement)) {
      renderWidth.value = data.resolution.width;
      renderHeight.value = data.resolution.height;
    }
    if (!savingStartup) {
      windowsStartup.disabled = data.windowsStartup === null;
      windowsStartup.checked = data.windowsStartup === true;
    }
    $('connection').textContent = (data.demo ? 'Simulador' : 'TikTok · ' + data.tiktok) + (data.paused ? ' · Pausado' : ' · Em execução');
    $('pause').hidden = data.paused;
    $('resume').hidden = !data.paused;
    $('demoSpeed').hidden = !data.demo;
    const live = data.renderer;
    $('metricTotal').textContent = live?.total ?? '—';
    $('metricWaiting').textContent = live?.waiting ?? '—';
    $('metricFps').textContent = live?.fps ?? '—';
    const preparing = live?.speechPreparing || 0;
    const voiceState = preparing ? preparing + (preparing === 1 ? ' fala em preparação' : ' falas em preparação') :
      live?.audio.speaking ? 'Falando' : 'Ociosa';
    $('voiceState').textContent = data.voice + ' · ' + voiceState;
    $('voiceCache').hidden = !data.chatterbox;
    if (data.chatterbox) {
      $('voiceProgress').max = data.chatterbox.total;
      $('voiceProgress').value = data.chatterbox.ready;
      $('voiceCacheText').textContent = data.chatterbox.ready + ' de ' + data.chatterbox.total + ' áudios de roteiro prontos';
    }
    if (data.videos) updateVideos(data.videos, live, data.audience);
    const poll=data.audience?.poll;
    $('startAudiencePoll').disabled=Boolean(poll);
    $('audienceState').textContent=poll ? poll.phase==='voting' ? poll.question :
      poll.winner ? 'Resultado · '+poll.winner.label : 'Votação encerrada sem votos' : '';
    for (const [kind,element] of [['follow','followLatency'],['poll','pollLatency']]) {
      const metric=data.audience?.metrics[kind];
      const time=ms=>(ms/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' s';
      $(element).textContent=metric?.count ? time(metric.last)+' · média '+time(metric.average)+' ('+metric.count+')' : '—';
    }
    const panel = $('dashboard');
    panel.replaceChildren();
    field(panel, 'IA', (states[data.ai.state] || data.ai.state) + ' · ' + data.ai.provider + ' · ' + (data.ai.model || 'sem modelo'));
    field(panel, 'Chat', data.ai.received + ' recebidos · ' + data.ai.replies + ' respostas · ' + data.ai.pending + ' pendentes · ' + data.ai.errors + ' erros');
    field(panel, 'Comentários ignorados', Object.entries(data.ai.ignored).map(([reason, count]) => reason + ' ' + count).join(' · ') || 'Nenhum');
    field(panel, 'Voz', data.voice + ' · ' + (data.chatterbox?.state || data.renderer?.audio.voice || 'ociosa'));
    field(panel, 'Síntese', data.voiceStats.localRequests + ' locais, ' + data.voiceStats.localFailures + ' falhas · ' +
      data.voiceStats.remoteRequests + ' remotas, ' + data.voiceStats.remoteFailures + ' falhas');
    field(panel, 'Volumes', ['master','background','donations','voice','effects'].map(key => key + ' ' + Math.round(data.volumes[key] * 100) + '%').join(' · '));
    if (live) {
      field(panel, 'Produção', live.total + ' empilhadas · ' + live.waiting + ' aguardando · ' + live.pyramid + ' na pirâmide central');
      field(panel, 'Linhas', live.lines.map((line, i) => 'L' + (i + 1) + (line.broken ? ' em reparo' : '') +
        ' · entrada ' + line.input + ', esteira ' + line.belt + ', docas ' + line.output).join(' | '));
      field(panel, 'Cena', (live.event || 'Produção') + ' · câmera ' + live.shot + ' · empilhador ' + live.phase);
      field(panel, 'Presentes', live.pendingGifts + ' em memória · ' + live.staleGifts + ' antigos registrados sem repetir dança');
      field(panel, 'FPS', live.fps);
      field(panel, 'Música ambiente', (live.audio.background || 'Sem faixa') + ' · ' + (live.audio.status || 'indisponível'));
      field(panel, 'Comemoração', live.audio.donation || 'Sem faixa');
      field(panel, 'Grito 8-bit na fábrica', live.audio.scream || 'Aguardando');
    } else field(panel, 'Cena', 'Aguardando a página da fábrica. Abra a fonte para receber diagnóstico.');
    const config = data.config;
    field(panel, 'Configuração', 'Revisão ' + config.revision +
      (config.restart.length ? ' · Requer reinício e recarga da fonte para ' + config.restart.join(', ') : ' · Aplicada'));
    if (config.issues.length) field(panel, 'Validação', config.issues.join(' · '));
    if (config.environmentOverrides.length) field(panel, 'Parâmetros legados do .env', config.environmentOverrides.join(', '));
  } catch (error) { $('connection').textContent = error.message; }
}

for (const action of ['pause','resume','reload']) $(action).addEventListener('click', async () => {
  try {
    await request('/api/operator', { action });
    $(action === 'reload' ? 'configResult' : 'result').textContent = 'Comando aplicado.';
    void refresh();
  } catch (error) { $('result').textContent = error.message; }
});

for (const button of document.querySelectorAll('[data-event]')) button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    await request('/api/demo', {
      type: button.dataset.event, user: $('user').value, message: $('message').value,
      count: button.dataset.event === 'gift' ? Number($('count').value) : 100
    });
    $('result').textContent = 'Evento enviado · ' + button.textContent;
  } catch (error) { $('result').textContent = error.message; }
  finally { button.disabled = false; }
});

async function loadEditor() {
  const data = await request('/api/operator/config');
  baseline = data.defaults;
  $('configEditor').value = JSON.stringify(data.value, null, 2);
}

$('followerImport').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('importFollowers');
  button.disabled = true;
  $('followerResult').textContent = 'Importando…';
  try {
    const file = $('followerFile').files[0];
    const source = file ? await file.text() : $('followerNames').value;
    const result = await request('/api/operator/followers', { source });
    $('followerResult').textContent = result.added + ' de ' + result.total + ' seguidores adicionados à fila.';
  } catch (error) { $('followerResult').textContent = error.message; }
  finally { button.disabled = false; }
});

function setFpsFields(fps) {
  slider.value = number.value = fps;
}

for (const input of [renderWidth, renderHeight]) input.addEventListener('input', () => { resolutionDirty = true; });
$('resolutionForm').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('saveResolution');
  button.disabled = true;
  const width = renderWidth.valueAsNumber, height = renderHeight.valueAsNumber;
  try {
    await request('/api/operator', { action: 'resolution', width, height });
    updateDraft('graphics', 'width', width);
    updateDraft('graphics', 'height', height);
    resolutionDirty = renderWidth.valueAsNumber !== width || renderHeight.valueAsNumber !== height;
    $('resolutionResult').textContent = width + ' × ' + height + ' px salvos.';
  } catch (error) { $('resolutionResult').textContent = error.message; }
  finally { button.disabled = false; }
});
windowsStartup.addEventListener('change', async () => {
  const enabled = windowsStartup.checked;
  savingStartup = windowsStartup.disabled = true;
  try {
    await request('/api/operator', { action: 'windows-startup', enabled });
    $('startupResult').textContent = enabled ? 'Início automático ativado.' : 'Início automático desativado.';
  } catch (error) {
    windowsStartup.checked = !enabled;
    $('startupResult').textContent = error.message;
  } finally { savingStartup = windowsStartup.disabled = false; }
});
seasonalTheme.addEventListener('change', async () => {
  seasonalTheme.disabled = true;
  const theme = seasonalTheme.value;
  try {
    await request('/api/operator', { action: 'seasonal-theme', theme });
    updateDraft('events', 'theme', theme);
    $('seasonalResult').textContent = 'Tema aplicado.';
  } catch (error) { $('seasonalResult').textContent = error.message; }
  finally { seasonalTheme.disabled = false; void refresh(); }
});
for (const [control, action, section, key, field, result] of [
  [splitCamera, 'camera-split', 'camera', 'split', 'value', 'splitResult'],
  [repairEnabled, 'belt-repair', 'events', 'beltRepair', 'checked', 'repairResult'],
  [automaticClips, 'clip-automatic', 'videos', 'automatic', 'checked', 'clipResult']
]) control.addEventListener('change', async () => {
  const value = control[field];
  control.disabled = true;
  try {
    await request('/api/operator', { action, [field === 'checked' ? 'enabled' : 'split']: value });
    updateDraft(section, key, value);
    $(result).textContent = 'Configuração salva.';
  } catch (error) { $(result).textContent = error.message; }
  finally { control.disabled = false; void refresh(); }
});
for (const [id,action] of [['startAudiencePoll','audience-poll'],['audienceAddress','audience-address']]) {
  $(id).addEventListener('click',async()=>{
    $(id).disabled=true;
    try {
      await request('/api/operator',{action,kind:$('audienceChoice').value});
      $('audienceResult').textContent=action==='audience-poll' ? 'Votação aberta.' : 'Fala solicitada.';
    } catch (error) { $('audienceResult').textContent=error.message; }
    finally { $(id).disabled=false; void refresh(); }
  });
}
for (const control of graphicControls) control.addEventListener('change', async () => {
  const effect = control.dataset.graphic, enabled = control.checked;
  control.disabled = true;
  try {
    await request('/api/operator', { action:'graphic-effect', effect, enabled });
    updateDraft('graphics',effect,enabled);
    $('graphicsResult').textContent = 'Configuração salva.';
  } catch (error) {
    $('graphicsResult').textContent = error.message;
  } finally { control.disabled = false; void refresh(); }
});
$('testRepair').addEventListener('click', async () => {
  try {
    await request('/api/operator', { action:'repair-test' });
    $('repairResult').textContent = 'Pane solicitada.';
  } catch (error) { $('repairResult').textContent = error.message; }
});

function updateDraft(section, key, value) {
  const editor = $('configEditor');
  if (!editor.value) return;
  try {
    const draft = JSON.parse(editor.value);
    draft[section] = { ...draft[section], [key]: value };
    editor.value = JSON.stringify(draft, null, 2);
  } catch { /* Preserve an unfinished JSON draft. */ }
}

function changeFps(event) {
  const fps = event.target.valueAsNumber;
  if (!Number.isInteger(fps) || fps < 15 || fps > 60) return;
  setFpsFields(fps);
  settings.general.fps = fps;
  clearTimeout(fpsTimer);
  fpsTimer = setTimeout(() => {
    fpsTimer = null;
    void saveFps(fps);
  }, 250);
}

async function saveFps(fps) {
  savingFps = true;
  try {
    await request('/api/operator', { action: 'fps', fps });
    $('fpsResult').textContent = fps + ' FPS salvos.';
    updateDraft('general', 'fps', fps);
  } catch (error) {
    $('fpsResult').textContent = error.message;
  } finally {
    savingFps = false;
    void refresh();
  }
}

slider.addEventListener('input', changeFps);
number.addEventListener('change', event => {
  if (!number.checkValidity()) {
    number.reportValidity();
    return;
  }
  changeFps(event);
});
number.addEventListener('keydown', event => {
  if (event.key === 'Enter') number.blur();
});
clipInterval.addEventListener('change', async () => {
  if (!clipInterval.reportValidity()) return;
  const intervalMinutes = clipInterval.valueAsNumber;
  clipInterval.disabled = true;
  try {
    await request('/api/operator', { action: 'clip-interval', intervalMinutes });
    $('clipResult').textContent = 'Intervalo salvo.';
    updateDraft('videos', 'intervalMinutes', intervalMinutes);
  } catch (error) { $('clipResult').textContent = error.message; }
  finally { clipInterval.disabled = false; void refresh(); }
});
clipInterval.addEventListener('keydown', event => {
  if (event.key === 'Enter') clipInterval.blur();
});
$('playClip').addEventListener('click', async () => {
  $('playClip').disabled = true;
  try {
    await unlockSound();
    const clip = await request('/api/operator', { action: 'clip-play' });
    $('clipResult').textContent = 'Enviado para reprodução: ' + clip.file;
  } catch (error) { $('clipResult').textContent = error.message; }
  finally { void refresh(); }
});

for (const entry of sceneMenu) {
  const button=document.createElement('button'),icon=document.createElement('span'),label=document.createElement('span');
  button.type='button';icon.textContent=entry.icon;icon.setAttribute('aria-hidden','true');label.textContent=entry.name;
  button.append(icon,label);button.dataset.search=entry.name.toLocaleLowerCase('pt-BR');
  $('sceneGrid').append(button);
  button.addEventListener('click',async()=>{
    button.disabled=true;
    try {
      if(entry.type==='operator')await request('/api/operator',{action:entry.action,kind:entry.kind});
      else await request('/api/demo',{type:entry.type,id:entry.value || entry.id,branch:entry.branch});
      $('chaosResult').textContent='Solicitado · '+entry.name+'. A ação aguarda um momento livre e os participantes necessários.';
    } catch(error) { $('chaosResult').textContent = error.message; }
    finally{button.disabled=false;}
  });
}
$('sceneSearch').addEventListener('input',()=>{
  const query=$('sceneSearch').value.toLocaleLowerCase('pt-BR');
  for(const button of $('sceneGrid').children)button.hidden=!button.dataset.search.includes(query);
});
$('screamTest').addEventListener('click',async()=>{
  try {
    await Promise.race([unlockSound(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Áudio bloqueado no navegador.')),1500))]);
    const played = playEpicScream();
    $('chaosResult').textContent = played ? 'Grito em reprodução neste painel.' : 'Grito indisponível · ' + screamAudioState().status;
  } catch(error) { $('chaosResult').textContent = error.message; }
});
$('defaults').addEventListener('click', () => {
  if (baseline) $('configEditor').value = JSON.stringify(baseline, null, 2);
  $('configResult').textContent = 'Padrões no editor. Use Validar e salvar para aplicar.';
});
$('save').addEventListener('click', async () => {
  try {
    const value = JSON.parse($('configEditor').value);
    const result = await request('/api/operator/config', value);
    $('configResult').textContent = 'Salvo. ' + (result.restart.length ? 'Reinicie e recarregue para aplicar ' + result.restart.join(', ') : 'Configuração aplicada.');
    void refresh();
  } catch (error) { $('configResult').textContent = error.message; }
});
void refreshVideos();
setInterval(refreshVideos, 5000);
void refresh();
void loadEditor().catch(error => { $('configResult').textContent = error.message; });
setInterval(refresh, 2500);
