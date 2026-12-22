
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { EventEmitter } from 'node:events';
import { defaults, settings, applySettings, validateSettings, epicTimeline, celebrationTimeline } from '../public/settings.js';
import { createConfig, readSettings } from '../src/config.js';
import { Brain } from '../src/ai.js';
import { acceptChat } from '../src/chat-event.js';
import { TikTokBridge } from '../src/tiktok.js';
import { WebcastEvent } from 'tiktok-live-connector';
import { rotatedBounds, keepAboveSurface, dissolveCrate, sealedCrate } from '../public/debris.js';
import { advanceShow } from '../public/show-clock.js';
import { createMixer, mixLevels, nextTrack } from '../public/audio-mix.js';
import { eventShot, limitDistance } from '../public/camera-policy.js';
import { Dialogue } from '../public/ambient.js';
import { planPacking, fillHeight } from '../public/packing-plan.js';
import { ProductionLog } from '../src/production-log.js';
import { localOperator, readRenderer } from '../src/operations.js';
import { VoiceEngine } from '../src/voice.js';

function temporary(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chrono-v3-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}
function reset(t) {
  const saved = structuredClone(settings);
  t.after(() => applySettings(saved));
}

test('configuração valida todas as categorias e rejeita parâmetros ou segredos desconhecidos', () => {
  const source = JSON.parse(fs.readFileSync(new URL('../config/config.json', import.meta.url), 'utf8'));
  assert.equal(validateSettings(source).issues.length, 0);
  const { value, issues } = validateSettings({ audio: { master: -1, apiKey: 'segredo' }, camera: { fov: 'cinquenta' }, extra: {} });
  assert.equal(value.audio.master, defaults().audio.master);
  assert.equal(value.camera.fov, defaults().camera.fov);
  assert.equal(issues.length, 4);
  assert.ok(!JSON.stringify(value).includes('segredo'));
  assert.equal(value.gifts.defaultCelebrationDurationSeconds, 36);
});

test('recarga aplica volumes e retém geometria de pirâmide até reiniciar', t => {
  reset(t);
  const root = temporary(t), folder = path.join(root, 'config');
  fs.mkdirSync(folder);
  const file = path.join(folder, 'config.json');
  fs.writeFileSync(file, JSON.stringify({ factory: { pyramidBase: 4 } }));
  const config = createConfig(root, {});
  fs.writeFileSync(file, JSON.stringify({ factory: { pyramidBase: 5 }, audio: { background: .07 } }));
  const result = config.reload();
  assert.equal(settings.factory.pyramidBase, 4);
  assert.equal(settings.audio.background, .07);
  assert.deepEqual(result.restart, ['factory.pyramidBase']);
  assert.equal(config.publicConfig().chat.provider, undefined);
  fs.writeFileSync(file, '{');
  const revision = config.status().revision;
  config.reload();
  assert.equal(config.status().revision, revision);
  assert.equal(settings.audio.background, .07);
  const legacy = readSettings(file, {});
  assert.ok(legacy.issues.length);
});

test('opções explícitas do JSON prevalecem sobre variáveis legadas', t => {
  const file = path.join(temporary(t), 'config.json');
  fs.writeFileSync(file, JSON.stringify({ chat: { provider: 'rules' }, audio: { remoteVoice: false } }));
  const config = readSettings(file, { AI_PROVIDER: 'openai', VOICE_ENABLED: 'true', OLLAMA_MODEL: 'modelo-legado' });
  assert.equal(config.value.chat.provider, 'rules');
  assert.equal(config.value.chat.ollamaModel, 'modelo-legado');
  assert.equal(config.value.audio.remoteVoice, false);
  assert.deepEqual(config.environmentOverrides, ['OLLAMA_MODEL']);
});

test('dança e música usam 36 segundos por padrão no mesmo relógio', () => {
  assert.deepEqual(celebrationTimeline(), { duration: 36, musicDuration: 36 });
  assert.deepEqual(celebrationTimeline({ defaultCelebrationDurationSeconds: 22, syncDanceWithMusic: true }), { duration: 22, musicDuration: 22 });
  const show = { epic: false, duration: 15, time: 0 };
  for (let i = 0; i < 149; i++) assert.equal(advanceShow(show, .1), null);
  advanceShow(show, .11);
  assert.equal(show.time, 15);
});

test('câmera mantém limites de distância e prioridades em funcionamento', () => {
  const config = defaults().camera;
  assert.equal(limitDistance(100, config), config.maxDistance);
  assert.equal(limitDistance(100, config, true), 100);
  assert.equal(limitDistance(1, config), config.minDistance);
  const normal = { epic: false, routine: { tier: 0 } };
  assert.equal(eventShot(config, normal, {}, {}, { stage: 1 }, true), 'speech');
  assert.equal(eventShot(config, { ...normal, routine: { tier: 3 } }, {}, {}, null, false), 'dance');
  const epic = { epic: true, time: 4, timeline: epicTimeline() };
  assert.equal(eventShot(config, epic, {}, {}, null, false), 'reaction');
  assert.equal(eventShot({ ...config, dynamic: false }, null, {}, {}, null, false), 'pyramid');
});

test('IA mantém continuação da mesma pessoa sem vazar memória de outro espectador', async () => {
  const calls = [];
  let response = 0;
  const config = () => ({ ...defaults().chat, provider: 'ollama', cooldownMs: 0, viewerCooldownMs: 0 });
  const brain = new Brain({ config, context: () => ({ caixasNaPiramide: 13, eventoAtual: 'produção' }), fetcher: async (_, options) => {
    calls.push(JSON.parse(JSON.parse(options.body).prompt));
    return { ok: true, json: async () => ({ response: JSON.stringify({ relevant: true, reply: ['Gosto do trabalho, mas o RH é uma torradeira.', 'Ela nunca responde meus pedidos.', 'Oi, pessoa nova.'][response++] }) }) };
  } });
  const replies = [];
  brain.onReply = reply => replies.push(reply);
  const send = async (id, message, eventId) => {
    brain.busy = true;
    assert.ok(brain.enqueue({ user: { id, name: id }, message, id: eventId }));
    brain.busy = false;
    await brain.drain();
  };
  await send('Ana', 'Você gosta do seu trabalho?', '1');
  await send('Ana', 'Então por que você não pede demissão?', '2');
  await send('Bia', 'Como funciona um arco-íris?', '3');
  assert.equal(calls[1].conversaComEspectador[0].comentário, 'Você gosta do seu trabalho?');
  assert.equal(calls[1].conversaComEspectador[0].resposta, replies[0].reply);
  assert.equal(calls[2].conversaComEspectador.length, 0);
  assert.equal(calls[1].fábrica.caixasNaPiramide, 13);
  assert.ok(replies.every(reply => reply.ai && reply.expiresAt > Date.now()));
  assert.equal(brain.status().state, 'ready');
});

test('OpenAI envia esquema estruturado e lê a resposta sem persistência pela API', async () => {
  const brain = new Brain({ provider: 'openai', apiKey: 'teste-local', fetcher: async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(options.headers.Authorization, 'Bearer teste-local');
    const body = JSON.parse(options.body);
    assert.equal(body.store, false);
    assert.equal(body.text.format.type, 'json_schema');
    assert.equal(body.text.format.strict, true);
    assert.equal(body.text.format.schema.additionalProperties, false);
    assert.equal(JSON.parse(body.input).comentárioAtual, 'Qual é sua cor favorita?');
    assert.equal(body.input.includes('id-privado'), false);
    return { ok: true, json: async () => ({ output: [{ content: [{ text: '{"relevant":true,"reply":"Ciano de sinalização."}' }] }] }) };
  } });
  const reply = await brain.decideAI('Qual é sua cor favorita?', { id: 'id-privado', name: 'Lia' });
  assert.deepEqual(reply, { relevant: true, reply: 'Ciano de sinalização.' });
});

test('evento CHAT do conector percorre o adaptador e chega à resposta da IA', async () => {
  let connector;
  const brain = new Brain({ provider: 'ollama', globalMs: 0, userMs: 0, fetcher: async () =>
    ({ ok: true, json: async () => ({ response: '{"relevant":true,"reply":"Dá para conversar sobre isso."}' }) }) });
  const response = new Promise(resolve => { brain.onReply = resolve; });
  const bridge = new TikTokBridge('teste', { chat: event => acceptChat(event, brain, () => {}), status: () => {} }, {
    createConnection: () => {
      connector = new EventEmitter();
      connector.connect = async () => {};
      connector.disconnect = async () => {};
      return connector;
    }
  });
  bridge.start();
  connector.emit(WebcastEvent.CHAT, { user: { userId: '7', nickname: 'Ana' }, comment: 'Como funciona um arco-íris?', common: { msgId: 'real-123' } });
  const reply = await response;
  assert.equal(reply.kind, 'chat');
  assert.ok(reply.ai);
  connector.emit(WebcastEvent.CHAT, { user: { userId: '7', nickname: 'Ana' }, comment: 'Como funciona um arco-íris?', common: { msgId: 'real-123' } });
  assert.equal(brain.metrics.ignored.duplicado, 1);
  await bridge.stop();
  connector.emit(WebcastEvent.CHAT, { user: { userId: '8' }, comment: 'mensagem antiga' });
  assert.equal(brain.metrics.received, 2);
});

test('falha de IA gera fallback explícito e voz paga fica desativada por padrão', async () => {
  const brain = new Brain({ provider: 'ollama', globalMs: 0, userMs: 0, fetcher: async () => { throw new Error('offline'); } });
  const reply = new Promise(resolve => { brain.onReply = resolve; });
  brain.enqueue({ user: { id: '1' }, message: 'Você gosta de música?' });
  const result = await reply;
  assert.equal(result.ai, false);
  assert.match(result.reply, /modo de regras/);
  assert.equal(brain.status().state, 'unavailable');
  let called = false;
  const voice = new VoiceEngine({ apiKey: 'sentinela', fetcher: () => { called = true; } });
  assert.equal(await voice.synthesize('Teste'), null);
  assert.equal(called, false);
});

test('respostas antigas são descartadas quando o provedor demora', async () => {
  let now = 10000;
  const brain = new Brain({ provider: 'ollama', globalMs: 0, userMs: 0, now: () => now, fetcher: async () => {
    now += 100000;
    return { ok: true, json: async () => ({ response: '{"relevant":true,"reply":"Muito atrasada"}' }) };
  } });
  let replied = false;
  brain.onReply = () => { replied = true; };
  brain.busy = true;
  brain.enqueue({ user: { id: '1' }, message: 'Como funciona a fábrica?' });
  brain.busy = false;
  await brain.drain();
  assert.equal(replied, false);
  assert.equal(brain.metrics.ignored['resposta-expirada'], 1);
});

function quaternion(a, b, c) {
  const x = Math.sin(a/2), y = Math.sin(b/2), z = Math.sin(c/2);
  const cx = Math.cos(a/2), cy = Math.cos(b/2), cz = Math.cos(c/2);
  return { x: x*cy*cz+cx*y*z, y: cx*y*cz-x*cy*z, z: cx*cy*z+x*y*cz, w: cx*cy*cz-x*y*z };
}

function lowestCorner(body) {
  let min = Infinity;
  const { x: qx, y: qy, z: qz, w } = body.quaternion;
  for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]) {
    const p = [
      (sealedCrate.cx+x*sealedCrate.hx)*body.scale.x,
      (sealedCrate.cy+y*sealedCrate.hy)*body.scale.y,
      (sealedCrate.cz+z*sealedCrate.hz)*body.scale.z
    ];
    const cross = [qy*p[2]-qz*p[1],qz*p[0]-qx*p[2],qx*p[1]-qy*p[0]];
    const vy = p[1] + 2 * (w*cross[1] + qz*cross[0] - qx*cross[2]);
    min = Math.min(min, body.position.y + vy);
  }
  return min;
}

test('caixas inclinadas e rápidas não penetram no piso nem nas plataformas', () => {
  const surfaces = [{ x: 0, z: 0, half: 3.05, y: .291 }, { x: -7.12, z: 0, half: 3.05, y: .291 }];
  const bounds = {};
  for (const x of [0, -7.12, 14]) {
    const body = { position: { x, y: 3, z: 0 }, scale: { x: 1, y: 1, z: 1 }, quaternion: quaternion(0, 0, 0) };
    const velocity = { x: 0, y: -16, z: 0 };
    for (let tick = 0; tick < 380; tick++) {
      body.quaternion = quaternion(tick * .13, tick * -.17, tick * .19);
      velocity.y -= 14 / 40;
      body.position.y += velocity.y / 40;
      keepAboveSurface(body, surfaces, bounds, .34, velocity);
      assert.ok(lowestCorner(body) >= (x === 14 ? 0 : .291) - 1e-7);
    }
    for (let tick = 0; tick < 100; tick++) {
      dissolveCrate(body, .025, surfaces, bounds);
      assert.ok(lowestCorner(body) >= (x === 14 ? 0 : .291) - 1e-7);
    }
    assert.ok(body.scale.x < .001);
  }
});

test('Epic mantém um único disparo de explosão e grito durante a sequência', () => {
  const timeline = epicTimeline();
  const show = { epic: true, duration: timeline.end, time: 0, exploded: false, timeline };
  let screams = 0;
  for (let i=0; i<800; i++) if (advanceShow(show, .025) === 'blast') screams++;
  assert.equal(screams, 1);
  assert.equal(show.time, timeline.end);
});

class FakeMedia {
  constructor() { this.paused = true; this.ended = false; this.duration = 90; this.currentTime = 0; }
  play() { this.paused = false; this.onplaying?.(); return Promise.resolve(); }
  pause() { this.paused = true; }
  removeAttribute() {}
  load() {}
}

test('o mixer respeita a faixa escolhida e aguarda o fim real do áudio', () => {
  const tracks = [];
  const mixer = createMixer({ media: () => { const audio = new FakeMedia(); tracks.push(audio); return audio; } });
  const selected = '/music/donations/b.wav';
  mixer.setPlaylists({ donations: ['/music/donations/a.wav', selected] });
  let ended = false;
  const show = {
    fullTrack:true, requestedTrack:selected, time:90, musicDuration:90,
    onTrackPlaying() { this.trackPlaying = true; },
    onTrackEnded() { ended = true; }
  };
  mixer.startDonation(show);
  assert.equal(tracks[0].src,selected);
  assert.equal(tracks[0].loop,false);
  mixer.update(.1,show,false);
  assert.equal(tracks[0].paused,false);
  tracks[0].onended();
  assert.equal(ended,true);
});

test('mixer faz ducking, loop da faixa curta, fade de 15s e retoma música ambiente', () => {
  const tracks = [];
  const config = defaults().audio;
  const mixer = createMixer({ media: () => { const audio = new FakeMedia(); tracks.push(audio); return audio; }, config: () => config });
  mixer.setPlaylists({ background: ['/music/background/a.wav', '/music/background/b.wav'], donations: ['/music/donations/a.wav'] });
  for(let i=0;i<100;i++) mixer.update(.1, null, false);
  const music = tracks[0];
  const baseline = music.volume;
  mixer.setSpeaking(true);
  for(let i=0;i<100;i++) mixer.update(.1, null, false);
  assert.ok(music.volume < baseline * .35);
  mixer.setSpeaking(false);
  const show = { epic: false, time: 0, musicDuration: 15 };
  mixer.startDonation(show);
  const gift = tracks[1];
  assert.equal(gift.loop, true);
  for(let i=0;i<100;i++) { show.time = Math.min(12, i*.12); mixer.update(.1, show, false); }
  assert.ok(gift.volume > 0);
  show.time = 14.9; mixer.update(.1, show, false);
  assert.ok(gift.volume < config.master * config.donations * .2);
  mixer.update(.1, null, false);
  assert.ok(gift.paused);
  for(let i=0;i<100;i++) mixer.update(.1, null, false);
  assert.ok(Math.abs(music.volume - baseline) < .0001);
  const before = mixer.status().background;
  music.onended();
  assert.notEqual(mixer.status().background, before);
  assert.equal(nextTrack(['a','b'], 'a', 'shuffle', () => 0), 'b');
  assert.equal(mixLevels(config, { epic: true }).background, 0);
});

test('enchimento cai e permanece dentro da caixa sem cobrir todo o avatar', () => {
  const config = { ...defaults().packing, foamChance: 1, ballsChance: 1 };
  // Importar o planejador puro separadamente evita carregar WebGL neste teste.
  const plan = planPacking(config, () => .48);
  assert.equal(plan.foam, true);
  assert.equal(plan.balls, true);
  for (const piece of plan.pieces) {
    assert.ok(Math.abs(piece.x) + piece.size < .43);
    assert.ok(Math.abs(piece.z) + piece.size < .43);
    assert.ok(fillHeight(piece, 1) + piece.size < .32);
    assert.ok(fillHeight(piece, 0) > fillHeight(piece, 1));
  }
});

test('diálogo contextual evita repetir frases recentes e não inventa eventos', () => {
  const manager = new Dialogue(() => .3);
  const config = { ...defaults().chat, ambientIntervalSeconds: 6, recentLines: 8 };
  manager.observe('box', 0);
  const first = manager.take(10, config);
  assert.ok(first);
  assert.equal(manager.take(11, config), null);
  manager.observe('box', 30);
  const second = manager.take(31, config);
  assert.notEqual(first.reply, second.reply);
  const quiet = new Dialogue(() => .3);
  const idle = quiet.take(10, config);
  assert.equal(quiet.used.has('idle'), true);
  assert.equal(quiet.used.size, 1);
  assert.ok(idle.reply);
  assert.equal(new Dialogue(() => .3).take(10, config, false), null);
  let spoken = 0;
  for (let seconds = 15; seconds < 800; seconds += 5) if (quiet.take(seconds, config)) spoken++;
  assert.ok(spoken > 16, 'As falas em repouso continuam depois de usar todo o banco.');
});

test('identidades mecânicas são distintas e preservam oito tempos de processo', () => {
  const config = defaults();
  assert.equal(new Set(config.factory.lines.map(line=>line.style)).size,4);
  assert.equal(new Set(config.factory.lines.map(line=>line.housing)).size,4);
  assert.equal(config.factory.stageSeconds.length,8);
});

test('reiniciar o registro arquiva dados anteriores em vez de apagá-los', t => {
  const root = temporary(t);
  const first = new ProductionLog(root);
  first.add('follow', { id: 'preservado' });
  new ProductionLog(root);
  const folder = path.join(root,'production-archive');
  const archive = path.join(folder,fs.readdirSync(folder)[0],'production-follow.ndjson');
  assert.match(fs.readFileSync(archive,'utf8'), /preservado/);
});

test('operação rejeita origens remotas e só aceita telemetria sem conteúdo privado', () => {
  const base = { socket: { remoteAddress:'127.0.0.1' }, headers: { host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000' } };
  assert.ok(localOperator(base));
  assert.equal(localOperator({ ...base, headers: { ...base.headers, origin:'https://example.com' } }),false);
  assert.equal(localOperator({ ...base, socket:{remoteAddress:'8.8.8.8'} }),false);
  const live = readRenderer({id:'1234-5678',fps:31,apiKey:'sentinela',lines:[],audio:{}});
  assert.equal(live.apiKey,undefined);
});

