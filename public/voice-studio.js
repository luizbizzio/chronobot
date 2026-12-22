import { naturalVoices } from './natural-voices.js';
import { robotFilterFields } from './robot-voice-filters.js';
const $ = id => document.getElementById(id);
const studio = $('voiceStudio');
const robot = $('voiceRobot');
const controls = $('voiceControls');
const reference = $('voiceReference');
const useDefault = $('voiceDefaultReference');
const player = $('voiceSample');
const result = $('voiceResult');
const prepare = $('voicePrepare');
const source = $('voiceSource');
for (const [id, voice] of Object.entries(naturalVoices)) source.add(new Option(voice.name, id));
source.add(new Option('Gravação de referência · Chatterbox', ''));
const sliders = {};
const effectSliders = {};
const fields = [
  ['pitch', 'Tom', -5, 5, n => n + (Math.abs(n) === 1 ? ' semitom' : ' semitons')],
  ['speed', 'Velocidade', 75, 125, n => n + '%'],
  ['volume', 'Volume', 0, 120, n => n + '%'],
  ['expression', 'Expressividade', -1, 100, n => n < 0 ? 'Original' : n + '%']
];
for (const [key, name, min, max, format] of fields) {
  const input = document.createElement('input');
  Object.assign(input, { id: 'voice-' + key, type: 'range', min, max, step: 1 });
  const label = document.createElement('label');
  label.htmlFor = input.id;
  label.id = 'voice-label-' + key;
  const output = document.createElement('output');
  label.append(name, output);
  $('voiceSliders').append(label, input);
  const display = () => { output.textContent = format(input.valueAsNumber); };
  input.addEventListener('input', display);
  sliders[key] = { input, display };
}
for (const [key,name,min,max] of robotFilterFields) {
  const input=document.createElement('input'), label=document.createElement('label'), output=document.createElement('output');
  Object.assign(input,{id:'voice-fx-'+key,type:'range',min,max,step:1});
  label.htmlFor=input.id;
  label.append(name,output);
  $('voiceEffects').append(label,input);
  const display=()=>{output.textContent=input.value+(key==='carrier' ? ' Hz' : '%');};
  input.addEventListener('input',display);
  effectSliders[key]={input,display};
}

let profiles, timer, sampleUrl, busy = false, loading = false;
async function request(payload) {
  const response = await fetch('/api/operator/voices', payload ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  } : {});
  if (!response.ok) throw new Error((await response.json()).error);
  return payload?.action === 'preview' ? response.blob() : response.json();
}

function showProgress() {
  const profile = profiles[robot.value];
  const job = profile.job;
  prepare.hidden = false;
  prepare.disabled = Object.values(profiles).some(item => item.job?.running);
  $('voicePreparation').textContent = job?.running ? `Preparando ${job.ready} de ${job.total} falas…` :
    job?.error || (profile.pending ? 'Nova voz salva. Prepare as falas para ativá-la na live.' :
    job ? 'Pacote pronto para a live.' : '');
}

function clearSample() {
  player.pause();
  player.removeAttribute('src');
  player.hidden = true;
  if (sampleUrl) URL.revokeObjectURL(sampleUrl);
  sampleUrl = null;
}

function showProfile() {
  const profile = profiles[robot.value];
  source.value = profile.source;
  for (const [key, { input, display }] of Object.entries(sliders)) {
    input.value = key === 'expression' ? profile.expression === null ? -1 : Math.round(profile.expression * 100) : profile[key];
    display();
  }
  for (const [key,{input,display}] of Object.entries(effectSliders)) {
    input.value=profile.effects[key]; display();
  }
  $('voiceReferenceInfo').textContent = profile.customReference ? 'Referência importada' : 'Referência original';
  reference.value = '';
  useDefault.checked = false;
  useDefault.disabled = !profile.customReference;
  clearSample();
  showProgress();
  updateSource();
}

function updateSource() {
  const clone = !source.value;
  reference.disabled = !clone;
  useDefault.disabled = !clone || !profiles[robot.value].customReference;
  sliders.expression.input.disabled = !clone;
  sliders.expression.input.hidden = !clone;
  $('voice-label-expression').hidden = !clone;
  $('voiceCloneControls').hidden = !clone;
}
source.addEventListener('change', () => { clearSample(); updateSource(); });

async function refresh() {
  if (busy || loading) return;
  loading = true;
  try {
    const data = await request();
    if (busy) return;
    if (!data.installed) {
      result.textContent = 'Instale as vozes locais para usar o editor.';
      return;
    }
    const first = !profiles;
    profiles = data.robots;
    if (first) {
      for (const [id, profile] of Object.entries(profiles)) robot.add(new Option(profile.name, id));
      showProfile();
    } else showProgress();
    controls.disabled = false;
  } catch (error) { result.textContent = error.message; }
  finally { loading = false; }
}

studio.addEventListener('toggle', () => {
  clearInterval(timer);
  if (studio.open) {
    void refresh();
    timer = setInterval(refresh, 3000);
  }
});
if (studio.open) void refresh();
robot.addEventListener('change', () => {
  result.textContent = '';
  showProfile();
});
reference.addEventListener('change', () => { if (reference.files.length) useDefault.checked = false; });
useDefault.addEventListener('change', () => { if (useDefault.checked) reference.value = ''; });

function readAudio(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Não foi possível ler a gravação.'));
    reader.readAsDataURL(file);
  });
}

async function run(action) {
  if (busy || !profiles) return;
  controls.disabled = busy = true;
  result.textContent = action === 'preview' ? 'Preparando amostra…' : 'Salvando…';
  try {
    const actor = robot.value;
    const payload = { actor, action };
    if (action !== 'prepare') {
      for (const [key, { input }] of Object.entries(sliders)) payload[key] = input.valueAsNumber;
      payload.source = source.value;
      payload.effects=Object.fromEntries(Object.entries(effectSliders).map(([key,{input}])=>[key,input.valueAsNumber]));
      payload.expression = payload.expression < 0 ? null : payload.expression / 100;
      const file = reference.files[0];
      if (file?.size > 10 * 1024 * 1024) throw new Error('A gravação deve ter até 10 MB.');
      payload.referenceAudio = source.value ? null : useDefault.checked ? 'default' : file ? await readAudio(file) : null;
    }
    if (action === 'preview') {
      payload.text = $('voiceText').value.trim();
      payload.generate = Boolean(payload.text);
      if (!source.value && (payload.generate || payload.referenceAudio || payload.expression !== profiles[actor].expression || profiles[actor].pending)) {
        result.textContent = 'Gerando amostra. Uma fala nova pode levar mais de um minuto na CPU.';
      }
      clearSample();
      sampleUrl = URL.createObjectURL(await request(payload));
      player.src = sampleUrl;
      player.hidden = false;
      await player.play().catch(() => {});
      result.textContent = 'Amostra pronta.';
    } else {
      profiles = (await request(payload)).robots;
      if (action === 'save') {
        $('voiceReferenceInfo').textContent = profiles[actor].customReference ? 'Referência importada' : 'Referência original';
        reference.value = '';
        useDefault.checked = false;
        useDefault.disabled = !profiles[actor].customReference;
      }
      showProgress();
      result.textContent = action === 'save' ? 'Ajustes salvos.' : '';
    }
  } catch (error) { result.textContent = error.message; }
  finally { controls.disabled = busy = false; updateSource(); }
}

$('voiceForm').addEventListener('submit', event => {
  event.preventDefault();
  void run('save');
});
$('voicePreview').addEventListener('click', () => void run('preview'));
prepare.addEventListener('click', () => void run('prepare'));
