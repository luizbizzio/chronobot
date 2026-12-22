import 'dotenv/config';
import {bindFinishLive,finishNeedsDelivery,advanceFinishLive} from './finish-live.js';
import {execFile} from 'node:child_process';
import os from 'node:os';
import {farewellLines} from '../public/farewell-lines.js';
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { Leaderboard, userFromEvent } from './leaderboard.js';
import { FollowerQueue } from './followers.js';
import { parseFollowers } from './follower-import.js';
import { giftThanks } from './gift-thanks.js';
import { clipProxy } from './clip-proxy.js';
import { Brain } from './ai.js';
import { VoiceEngine } from './voice.js';
import { Chatterbox } from './chatterbox.js';
import { VoiceStudio } from './voice-studio.js';
import {escapeLines} from '../public/box-escape-lines.js';
import {sceneMenu} from '../public/scene-menu.js';
import { voicePresets } from './voice-presets.js';
import { TikTokBridge } from './tiktok.js';
import { TikFinityBridge } from './tikfinity.js';
import { ambientLines, danceInvites } from '../public/ambient.js';
import { actorLines } from '../public/actor-lines.js';
import { isEpicGift, selectDance } from '../public/production.js';
import { ProductionLog } from './production-log.js';
import { settings } from '../public/settings.js';
import { alternateScripts, cast, danceTitles, scenes } from '../public/chaos-catalog.js';
import { createConfig } from './config.js';
import { acceptChat } from './chat-event.js';
import { localOperator, readRenderer } from './operations.js';
import { windowsStartup } from './windows-startup.js';
import {pollOpening,noPollVotes} from '../public/silly-polls.js';
import { AudiencePolls, parseVote } from './audience-polls.js';
import { audienceLines } from '../public/audience-lines.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const graphicSwitches = ['antialias','ambientOcclusion','bloom','reflections'];
const projectId = crypto.createHash('sha256').update(process.platform === 'win32' ? ROOT.toLowerCase() : ROOT).digest('hex');
const supervised = process.connected && process.env.CHRONO_MANAGED === '1';
const initial = supervised ? await new Promise(resolve => process.once('message', resolve)) : {};
const previous = initial.state;
const frontendRevision = initial.frontendRevision || 0;
const config = createConfig(ROOT, process.env);
const demoHandles = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'seguidores-teste.json'), 'utf8'));
const startup = windowsStartup(ROOT);
const PORT = Math.max(1, Math.min(65535, Number(process.env.PORT) || 3000));
const HOST = process.env.HOST || '127.0.0.1';
const username = (process.env.TIKTOK_USERNAME || '').trim().replace(/^@/, '');
const tikfinity = process.env.TIKTOK_PROVIDER?.trim().toLowerCase() === 'tikfinity';
const demo = settings.general.demo === 'on' || settings.general.demo === 'auto' && !username && !tikfinity;
const source = JSON.stringify([username, tikfinity, demo]);
const previousRoom = previous?.source === source ? previous : null;
const numericEnv = (name, fallback) => Math.max(1000, Number(process.env[name]) || fallback);
const board = new Leaderboard({
  file: path.join(ROOT, 'data', 'stats.json'),
  activeMs: numericEnv('ACTIVE_VIEWER_WINDOW_MS', 600000),
  reset: !previous && process.env.RESET_STATS_ON_START === 'true'
});
const followers = new FollowerQueue();
const production = new ProductionLog(path.join(ROOT, 'data'), previous?.productionId);
if (previous) {
  followers.total = previous.followCount;
  followers.seen = previous.followSeen;
}
if (previousRoom) {
  board.session = previousRoom.ranks;
  board.roomId = previousRoom.roomId;
  board.seen = previousRoom.giftsSeen;
  board.streaks = previousRoom.streaks;
}
const epicId = process.env.EPIC_PIANIST_GIFT_ID?.trim();
const brain = new Brain({
  apiKey: process.env.OPENAI_API_KEY || '',
  context: liveContext
});
const voice = new VoiceEngine({
  apiKey: process.env.OPENAI_API_KEY || '',
  remote: () => settings.audio.remoteVoice
});
const chatterbox = new Chatterbox(ROOT);
const voiceStudio = new VoiceStudio(chatterbox);
const voiceName = () => voiceStudio.light.installed ? 'Vozes naturais locais · pt-BR' : chatterbox.installed ? 'Chatterbox V3 · pt-BR' : voice.enabled ? 'OpenAI' : voice.localAvailable ? 'Windows' : 'navegador';
const state = { status: demo ? 'demo' : username || tikfinity ? 'connecting' : 'offline',
  viewers: previousRoom?.viewers ?? null, paused: previous?.paused ?? false };
const ambientAudio = new Map();
const giftCounts = previous?.giftCounts || new Map();
const avatars = new Map(previous?.avatarUrls);
const avatarByHandle = previous?.avatarByHandle || new Map();
const cachedAvatarIds = new Set();
const simulationBoard = new Leaderboard();
function registerAvatar(user) {
  const handle = user.handle?.toLowerCase();
  const source = user.avatar || (handle && avatarByHandle.get(handle));
  user.avatar = '';
  if (!source) return;
  try {
    const url = new URL(source);
    const domains = ['tiktokcdn.com', 'tiktokcdn-us.com', 'tiktokcdn-eu.com', 'ibytedtos.com', 'byteoversea.com'];
    if (url.protocol !== 'https:' || url.port || !domains.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain))) return;
    const prior = avatars.get(user.id);
    avatars.delete(user.id);
    if (prior?.url !== url.href) cachedAvatarIds.delete(user.id);
    avatars.set(user.id, prior?.url === url.href ? prior : { url: url.href });
    if (handle) avatarByHandle.set(handle, url.href);
    user.avatar = '/api/avatar/' + encodeURIComponent(user.id);
  } catch {}
}
let recentGift = previousRoom?.recentGift ?? null;
let speechId = 0;
let finishLive = previous?.finishLive || null;
let renderer = null;
const rendererSockets=new Map();
let rankTimer;
const speechRender = new Map();
const giftSpeech = previous?.giftSpeech || new Map();
const audience = new AudiencePolls();
let nextAudiencePoll=Date.now()+30000+Math.random()*60000, pollBroadcast;
const liveFollowAcks=new Map();
const emptyResponseTimes=()=>({follow:{last:null,total:0,count:0},poll:{last:null,total:0,count:0}});
let responseTimes=previousRoom?.responseTimes || emptyResponseTimes();
function measureResponse(kind,ms) {
  const sample=responseTimes[kind];
  sample.last=ms; sample.total+=ms; sample.count++;
}
function responseMetrics() {
  return Object.fromEntries(Object.entries(responseTimes).map(([kind,{last,total,count}])=>
    [kind,{last,count,average:count ? Math.round(total/count) : null}]));
}

function activeRenderer() {
  return renderer && Date.now() - renderer.at < 12000 ? renderer : null;
}

function syncFinishLive(deliver=false) {
  const live=activeRenderer();
  if(!finishLive || !live)return;
  const previous=finishLive;
  finishLive=bindFinishLive(finishLive,live.id);
  if(deliver || previous!==finishLive || finishNeedsDelivery(finishLive))broadcast({type:'finish-live',...finishLive});
}
function liveContext() {
  const live = activeRenderer();
  return {
    seguidoresRecebidos: followers.total,
    caixasNaPiramide: live?.pyramid ?? null,
    caixasEmpilhadas: live?.total ?? null,
    empilhamento: live?.phase ?? null,
    eventoAtual: live?.event ?? null,
    explosaoRecente: live ? live.explosionAt > Date.now() - 90000 : null,
    presenteRecente: recentGift && recentGift.at > Date.now() - 90000 ? { nome: recentGift.name, pontos: recentGift.points } : null,
    publico: state.viewers,
    linhas: live?.lines?.map((line, i) => ({ linha: i+1, aguardando: line.input, emProcessamento: line.belt, prontas: line.output, quebrada: line.broken })),
    robos: Object.entries(settings.robots.profiles).map(([id, profile]) => ({id,nome:profile.name,papel:profile.role})),
    pausada: state.paused
  };
}

function snapshot() {
  const leaderboard = demo ? [] : board.liveTop();
  for (const user of leaderboard) registerAvatar(user);
  return {
    type: 'snapshot', status: state.status, viewers: state.viewers,
    leaderboard, totals: board.totals(), poll:audience.current,
    finishLive, followCount: followers.total, productionSession: production.id, frontendRevision,
    aiEnabled: brain.enabled, voiceEnabled: voice.enabled, demo, username, recentGift, paused: state.paused
  };
}
const server = http.createServer(request);
const sockets = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
function broadcast(value) {
  const packet = JSON.stringify(value);
  for (const client of sockets.clients)
    if (client.readyState === WebSocket.OPEN && client.bufferedAmount < 200000) client.send(packet);
}
function refresh() { broadcast(snapshot()); }
function refreshRanking() {
  rankTimer ??= setTimeout(() => { rankTimer = null; refresh(); }, 400);
  rankTimer.unref();
}
function publishPoll() { broadcast({type:'audience-poll',poll:audience.current}); }
function receiveVote(event,simulated) {
  const key=parseVote(event.comment);
  if (!key) return false;
  const user=userFromEvent(event);
  const result=audience.vote(user?.id,key,simulated);
  if (result==='counted') {
    if (!simulated) { board.interact(user); refreshRanking(); }
    pollBroadcast ??= setTimeout(()=>{ pollBroadcast=null; publishPoll(); },200);
    pollBroadcast.unref();
  }
  return Boolean(result);
}
function chat(event) {
  if (receiveVote(event,false)) return;
  return acceptChat(event, brain, user => { board.interact(user); refreshRanking(); });
}
function gift(event, simulated = false) {
  const received = (simulated ? simulationBoard : board).addGift(event);
  if (!received) return;
  registerAvatar(received.user);
  recentGift = { ...received, simulated, at: Date.now(), showId: crypto.randomUUID(), thanks:giftThanks(received) };
  giftCounts.set(received.user.id, (giftCounts.get(received.user.id) || 0) + received.count);
  recentGift.giftCount = giftCounts.get(received.user.id);
  giftSpeech.set(recentGift.showId, {text:giftThanks(received),at:Date.now()});
  for (const [id, entry] of giftSpeech) if (Date.now()-entry.at>600000 || giftSpeech.size>200) giftSpeech.delete(id);
  const tier = selectDance(received).tier;
  production.add(isEpicGift(received, epicId) ? 'special' : 'gift' + (tier || ''), recentGift);
  broadcast({ type: 'gift', ...recentGift });
  refreshRanking();
}
function queueFollower(event, rank, avatarStyle) {
  const received = followers.add(event, avatarStyle);
  if (!received) return;
  if(rank || !avatarStyle)received.giftCount=knownGiftCount(received);
  if (rank) board.interact(received);
  registerAvatar(received);
  return received;
}
function knownGiftCount(person) {
  const handle=person.handle?.replace(/^@/,'').toLowerCase();
  const donor=board.donors.get(person.id) || (handle ? [...board.donors.values()].find(entry=>entry.handle?.replace(/^@/,'').toLowerCase()===handle) : null);
  return Math.max(giftCounts.get(person.id) || 0,Number(donor?.gifts) || (donor?.points>0 ? 1 : 0));
}
function follow(event, rank = true, avatarStyle) {
  const received = queueFollower(event, rank, avatarStyle);
  if (!received) return;
  if (rank) {
    received.live=true;
    liveFollowAcks.set(received.id,received.at);
    if (liveFollowAcks.size>128) liveFollowAcks.delete(liveFollowAcks.keys().next().value);
  } else received.simulated=true;
  production.add('follow', received);
  broadcast({ type: 'follow', user: received });
  if (rank) refreshRanking();
}
function simulateFollowers(count) {
  const pool = demoHandles.slice();
  const batch = crypto.randomUUID();
  for (let i = 0; i < count; i++) {
    const index = i + crypto.randomInt(pool.length - i);
    [pool[i], pool[index]] = [pool[index], pool[i]];
    const { handle, avatarStyle } = pool[i];
    follow({ user: { userId: batch + '-' + i, uniqueId: handle, nickname: '@' + handle } }, false, avatarStyle);
  }
}
function member(event) { board.markActive(userFromEvent(event)); }
function room(event) {
  board.updateRoomRanks(event);
  const count = Number(event?.viewerCount ?? event?.total ?? event?.totalUser);
  if (Number.isFinite(count) && count >= 0) state.viewers = count;
  refresh();
}
function like(event) {
  board.interact(userFromEvent(event));
  refreshRanking();
  broadcast({ type: 'like', count: Math.max(0, Math.min(10000, Number(event.likeCount) || 1)) });
}
function speechAudio(id, text, until, actor = 'chrono') {
  const now = Date.now();
  for (const [key, entry] of speechRender) if (entry.until <= now) speechRender.delete(key);
  while (speechRender.size >= settings.general.speechQueue * 3) speechRender.delete(speechRender.keys().next().value);
  const audioUrl = chatterbox.installed || voiceStudio.light.installed || voice.enabled || voice.localAvailable ? '/api/voice/render/' + id : null;
  if (audioUrl) speechRender.set(id, { text, until, actor });
  return audioUrl;
}
function deliverSpeech(data) {
  if (finishLive) return;
  const id = ++speechId;
  broadcast({ type:'speech', id, ...data, actor:data.actor || 'chrono', audioUrl:speechAudio(id,data.reply,Math.max(data.expiresAt, Date.now() + 240000),data.actor || 'chrono') });
}

async function generateVoice(text) {
  try {
    const remote = await voice.synthesize(text);
    if (remote) return remote;
  } catch {
    console.warn('[Voz] Falha na síntese remota');
  }
  try {
    const local = await voice.localSpeech(text);
    return local ? voice.store(local, 'wav') : null;
  } catch { return null; }
}

async function staticVoice(res, actor, line) {
  if (chatterbox.installed || voiceStudio.light.installed) {
    await voiceStudio.loaded;
    const synthesis = voiceStudio.synthesis(actor);
    res.setHeader('X-Chrono-Voice-Actor', actor);
    res.setHeader('X-Chrono-Voice-Processed', '1');
    const audio = await voiceStudio.cached(actor, line, synthesis) ||
      (synthesis.engine ? await voiceStudio.render(actor, line, synthesis) : null);
    return sendAudio(res, await mixVoice(actor, audio), 'wav', false);
  }
  if (!ambientAudio.has(line)) ambientAudio.set(line, voice.localSpeech(line));
  const audio = await ambientAudio.get(line);
  if (!audio) ambientAudio.delete(line);
  return sendAudio(res, audio, 'wav');
}
async function mixVoice(actor, audio) {
  try { return await voiceStudio.mix(audio, voiceStudio.profile(actor)); }
  catch (error) {
    console.warn('[Voz] Ajustes de reprodução:', error.message);
    return null;
  }
}
brain.onReply = deliverSpeech;
brain.onHealth = health => {
  if (settings.general.debug) console.debug('[IA]', health.provider, health.state);
};
const liveHandlers = {
  chat, gift, follow, member, room, like,
  status(next, roomId) {
    if (next === 'live') {
      const roomChanged=roomId!=null && board.roomId!==String(roomId);
      if (roomChanged || audience.current?.simulated) {
        audience.clear();
        liveFollowAcks.clear();
        responseTimes=emptyResponseTimes();
        nextAudiencePoll=Date.now()+30000+Math.random()*60000;
        state.viewers=null;
      }
      board.enterRoom(roomId);
    }
    state.status = next;
    refresh();
  }
};
const bridge = demo ? null : tikfinity ? new TikFinityBridge(liveHandlers) :
  username ? new TikTokBridge(username, liveHandlers, { signApiKey: process.env.EULER_SIGN_API_KEY || '' }) : null;

const MIME = {
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.ogv': 'video/ogg',
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8'
};
const videosDirectory = path.join(PUBLIC, 'videoclipes');
let previousClip = previous?.clip?.file, clipStartedAt = previous?.clip?.startedAt ?? 0, clipAcknowledged = previous?.clip?.acknowledged ?? false;
let nextClipAt = previous?.clip?.nextAt ?? Date.now() + settings.videos.intervalMinutes * 60000;
let clipScanAt = 0;

function videoFiles() {
  try {
    return fs.readdirSync(videosDirectory, { withFileTypes: true })
      .filter(file => file.isFile() && MIME[path.extname(file.name).toLowerCase()]?.startsWith('video/'))
      .map(file => file.name);
  } catch { return []; }
}

function clipPlaying() {
  return Boolean(activeRenderer()?.clip || (!clipAcknowledged && Date.now() - clipStartedAt < 10000));
}

function scheduleNextClip() {
  nextClipAt = Date.now() + settings.videos.intervalMinutes * 60000;
}

function playRandomClip(files) {
  const options = files.length > 1 ? files.filter(file => file !== previousClip) : files;
  if (!options.length) return null;
  previousClip = options[crypto.randomInt(options.length)];
  clipStartedAt = Date.now();
  clipAcknowledged = false;
  scheduleNextClip();
  const clip = { type: 'videoclip', file: previousClip, url: '/videoclipes/' + encodeURIComponent(previousClip) };
  broadcast(clip);
  return clip;
}

function checkClipSchedule() {
  const now = Date.now();
  if (finishLive || !settings.videos.automatic || now < nextClipAt || now < clipScanAt || !activeRenderer() || clipPlaying() || audience.current) return;
  clipScanAt = now + 10000;
  playRandomClip(videoFiles());
}

function openAudiencePoll(kind,simulated=false) {
  if(!audience.open(kind,{simulated}))return false;
  publishPoll();
  const poll=audience.current;
  deliverSpeech({kind:'poll',actor:'chrono',reply:pollOpening(poll),expiresAt:Date.now()+20000});
  nextAudiencePoll=Date.now()+180000+Math.random()*180000;
  return true;
}
function checkAudience() {
  if(finishLive)return;
  const now=Date.now(),previous=audience.current;
  const wasVoting=previous?.phase==='voting';
  if (audience.tick()) {
    publishPoll();
    if(wasVoting && audience.current?.kind.startsWith('silly-')) {
      const reply=audience.current.winner?.reply || noPollVotes;
      deliverSpeech({kind:'poll-result',actor:'chrono',reply,expiresAt:Date.now()+25000});
    }
  }
  if (audience.current || now<nextAudiencePoll || state.status!=='live' || state.viewers===0 ||
      !settings.events.enabled || state.paused || clipPlaying()) return;
  const live=activeRenderer();
  if (!live?.audienceReady || live.pendingGifts>0 || live.waiting>3 || live.audio.speaking) return;
  openAudiencePoll('random');
}

function sendFile(req, res, target, size) {
  const type = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream';
  const headers = { 'Content-Type': type, 'Content-Length': size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
  let start = 0, end = size - 1, status = 200;
  if (type.startsWith('audio/') || type.startsWith('video/')) {
    headers['Accept-Ranges'] = 'bytes';
    if (req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if (match && (match[1] || match[2])) {
        start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
        end = match[1] && match[2] ? Math.min(end, Number(match[2])) : end;
      }
      if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end) || start > end) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + size });
        return res.end();
      }
      status = 206;
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
      headers['Content-Length'] = end - start + 1;
    }
  }
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !size) return res.end();
  const file = fs.createReadStream(target, { start, end });
  file.on('error', () => res.destroy());
  res.on('close', () => file.destroy());
  file.pipe(res);
}

function sendJSON(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function sendAudio(res, audio, format, cache = true) {
  if (res.destroyed) return;
  if (!audio) return sendJSON(res, 404, { error: 'Áudio indisponível' });
  res.writeHead(200, {
    'Content-Type': format === 'wav' ? 'audio/wav' : 'audio/mpeg',
    'Cache-Control': cache ? 'private, max-age=30' : 'no-store',
    'Content-Length': audio.length
  });
  res.end(audio);
}
async function readBody(req, maxBytes = 8000) {
  let raw = '';
  for await (const part of req) {
    raw += part.toString('utf8');
    if (raw.length > maxBytes) throw new Error('Payload grande demais');
  }
  return JSON.parse(raw);
}
async function request(req, res) {
  let pathname, query;
  try {
    const url = new URL(req.url, 'http://localhost');
    pathname = decodeURIComponent(url.pathname);
    query = url.searchParams;
  }
  catch { return sendJSON(res, 400, { error: 'URL inválida' }); }
  if (pathname === '/' && (req.method === 'GET' || req.method === 'HEAD') && query.has('live')) {
    query.delete('live');
    res.writeHead(308, { Location: query.size ? '/?' + query : '/' });
    return res.end();
  }
  if (pathname === '/health') return sendJSON(res, 200, { status: state.status, uptime: Math.round(process.uptime()), aiEnabled: brain.enabled, voiceEnabled: chatterbox.installed || voiceStudio.light.installed || voice.enabled, demo,
    ...(localOperator(req) ? { projectId, pid: process.pid } : {}) });
  if (pathname === '/api/config' && req.method === 'GET') return sendJSON(res, 200, { ...config.publicConfig(),
    chatterbox: (chatterbox.installed || voiceStudio.light.installed) && localOperator(req) });
  if (['/painel', '/panel.html', '/control.js'].includes(pathname) || pathname.startsWith('/api/operator')) {
    if (!localOperator(req)) return sendJSON(res, 403, { error: 'Painel disponível somente em localhost' });
  }
  if (pathname === '/api/operator/videos' && req.method === 'GET') {
    return sendJSON(res, 200, {automatic:settings.videos.automatic, intervalMinutes:settings.videos.intervalMinutes,
      count:videoFiles().length, nextAt:nextClipAt, playing:clipPlaying(), renderer:activeRenderer(), audience:{poll:audience.current}});
  }
  if (pathname === '/api/operator' && req.method === 'GET') {
    return sendJSON(res, 200, { finishLive, tiktok: state.status, demo, paused: state.paused, frontendRevision, ai: brain.status(),
      voice: voiceName(), chatterbox: chatterbox.installed || voiceStudio.light.installed ? { state: voiceStudio.light.state,
        ...await voiceStudio.progress(voicePresets) } : null,
      videos: { automatic:settings.videos.automatic, intervalMinutes: settings.videos.intervalMinutes,
        count: videoFiles().length, nextAt: nextClipAt, playing: clipPlaying() },
      audience:{poll:audience.current,metrics:responseMetrics()},
      voiceStats: voice.metrics,
      resolution: { width: settings.graphics.width, height: settings.graphics.height }, windowsStartup: await startup.get(), theme: settings.events.theme,
      split: settings.camera.split, beltRepair: settings.events.beltRepair, captions: settings.general.captions,
      captionStyle: settings.captions,
      graphics: Object.fromEntries(graphicSwitches.map(key=>[key,settings.graphics[key]])),
      renderer: activeRenderer(), followers: followers.total, fps: settings.general.fps, config: config.status(), volumes: config.publicConfig().audio });
  }
  if (pathname === '/api/operator/config' && req.method === 'GET') return sendJSON(res, 200, config.editor());
  if (pathname === '/api/operator/caption-style' && req.method === 'POST') {
    try {
      const { enabled, style } = await readBody(req);
      if (typeof enabled !== 'boolean' || !style || typeof style !== 'object') {
        return sendJSON(res, 400, { error: 'Configuração de legendas inválida.' });
      }
      const current = config.editor().value;
      const result = config.save({ ...current, general: { ...current.general, captions: enabled }, captions: style });
      if (!result.saved) return sendJSON(res, 400, { error: 'Configuração de legendas inválida.', issues: result.issues });
      broadcast({ type: 'settings', value: config.publicConfig() });
      return sendJSON(res, 200, { enabled: settings.general.captions, style: settings.captions });
    } catch (error) { return sendJSON(res, 400, { error: error.message }); }
  }
  if (pathname === '/api/operator/finish-live' && req.method === 'POST') {
    if (!finishLive) {
      const live=activeRenderer();
      if (!live) return sendJSON(res,409,{error:'Abra o visualizador antes de finalizar a live.'});
      finishLive={id:crypto.randomUUID(),rendererId:live.id,phase:'requested',startedAt:null,blackAt:null};
    }
    syncFinishLive(true);
    return sendJSON(res,202,finishLive);
  }
  if (pathname === '/api/operator/finish-live/progress' && req.method === 'POST') {
    let body;
    try {body=await readBody(req);}catch(error){return sendJSON(res,400,{error:error.message});}
    const result=advanceFinishLive(finishLive,body);
    if(result.error)return sendJSON(res,result.status,{error:result.error});
    finishLive=result.next;
    if(body.phase!=='complete')return sendJSON(res,200,{ok:true});
    res.once('finish',()=>{
      if (supervised && process.connected) process.send({type:'stop-requested'});
      else {
        if (process.platform==='win32') execFile('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',
          path.join(ROOT,'scripts','close-windows.ps1'),'-ProfilePrefix',path.join(process.env.LOCALAPPDATA || os.homedir(),'Chrono Bot','Chrome-'+projectId.slice(0,12))],{windowsHide:true});
        void shutdown();
      }
    });
    return sendJSON(res,202,{ok:true});
  }
  if (pathname === '/api/operator/shutdown' && req.method === 'POST') {
    if (req.headers['x-chrono-project'] !== projectId) return sendJSON(res, 403, { error: 'Instalação diferente.' });
    res.once('finish', () => {
      if (supervised && process.connected) {
        process.send({ type: 'stop-requested' });
        setTimeout(() => void shutdown(), 1200).unref();
      }
      else void shutdown();
    });
    return sendJSON(res, 202, { ok: true });
  }
  if (pathname === '/api/operator/voices') {
    if (req.method === 'GET') return sendJSON(res, 200, await voiceStudio.describe());
    if (req.method === 'POST') {
      if (!chatterbox.installed && !voiceStudio.light.installed) return sendJSON(res, 409, { error: 'Síntese de voz indisponível.' });
      try {
        const { actor, action, ...body } = await readBody(req, 14_000_000);
        if (!Object.hasOwn(cast, actor)) return sendJSON(res, 400, { error: 'Robô inválido.' });
        await voiceStudio.loaded;
        if (action === 'preview') return sendAudio(res, await voiceStudio.preview(actor, body), 'wav', false);
        if (action === 'save') await voiceStudio.save(actor, body);
        else if (action === 'prepare') voiceStudio.prepare(actor);
        else return sendJSON(res, 400, { error: 'Ação de voz inválida.' });
        return sendJSON(res, 200, await voiceStudio.describe());
      } catch (error) {
        return sendJSON(res, 400, { error: error.message });
      }
    }
  }
  if (pathname === '/api/operator/followers' && req.method === 'POST') {
    try {
      const { source } = await readBody(req, 12_000_000);
      const list = parseFollowers(source);
      if (!list.length) return sendJSON(res, 400, { error: 'Nenhum seguidor válido encontrado.' });
      let added = 0;
      for (let index = 0; index < list.length; index += 100) {
        const events = list.slice(index, index + 100).map(user => queueFollower({ user }, false)).filter(Boolean);
        production.addBatch('follow', events);
        added += events.length;
        await new Promise(resolve => setImmediate(resolve));
      }
      refresh();
      return sendJSON(res, 200, { added, total: list.length });
    } catch (error) { return sendJSON(res, 400, { error: error.message }); }
  }
  if (pathname === '/api/operator/config' && req.method === 'POST') {
    try {
      const oldInterval = settings.videos.intervalMinutes;
      const oldAspect = settings.graphics.width / settings.graphics.height;
      const result = config.save(await readBody(req, 64000));
      if (!result.saved) return sendJSON(res, 400, { error: 'Configuração inválida', issues: result.issues });
      if (settings.videos.intervalMinutes !== oldInterval) scheduleNextClip();
      broadcast({ type: 'settings', value: config.publicConfig() });
      if (supervised && oldAspect !== settings.graphics.width / settings.graphics.height) process.send?.({ type: 'redock' });
      void brain.probe();
      return sendJSON(res, 200, result);
    } catch { return sendJSON(res, 400, { error: 'Falha ao salvar configuração' }); }
  }
  if (pathname === '/api/operator' && req.method === 'POST') {
    try {
      const { action, fps, intervalMinutes, width, height, enabled, theme, split, effect, kind } = await readBody(req);
      if (action === 'pause' || action === 'resume') {
        state.paused = action === 'pause';
        broadcast({ type: 'operator', paused: state.paused });
      } else if (action === 'reload') {
        const oldInterval = settings.videos.intervalMinutes;
        config.reload();
        if (settings.videos.intervalMinutes !== oldInterval) scheduleNextClip();
        broadcast({ type: 'settings', value: config.publicConfig() });
        void brain.probe();
      } else if (action === 'fps') {
        if (!config.saveField('general', 'fps', fps).saved) return sendJSON(res, 400, { error: 'FPS deve ser um inteiro de 15 a 60' });
        broadcast({ type: 'settings', value: config.publicConfig() });
      } else if (action === 'resolution') {
        const oldAspect = settings.graphics.width / settings.graphics.height;
        if (!config.saveFields('graphics', { width, height }).saved) {
          return sendJSON(res, 400, { error: 'Informe largura e altura inteiras de 320 a 3840 px.' });
        }
        broadcast({ type: 'settings', value: config.publicConfig() });
        if (supervised && oldAspect !== width / height) process.send?.({ type: 'redock' });
      } else if (action === 'windows-startup') {
        if (typeof enabled !== 'boolean') return sendJSON(res, 400, { error: 'Valor inválido.' });
        try { return sendJSON(res, 200, { enabled: await startup.set(enabled) }); }
        catch { return sendJSON(res, 500, { error: 'Não foi possível atualizar a inicialização do Windows.' }); }
      } else if (action === 'seasonal-theme') {
        if (!config.saveField('events', 'theme', theme).saved) return sendJSON(res, 400, { error: 'Tema inválido.' });
        broadcast({ type: 'settings', value: config.publicConfig() });
      } else if (action === 'camera-split') {
        if (!config.saveField('camera', 'split', split).saved) return sendJSON(res, 400, { error: 'Modo de câmera inválido.' });
        broadcast({ type: 'settings', value: config.publicConfig() });
      } else if (action === 'belt-repair') {
        if (!config.saveField('events', 'beltRepair', enabled).saved) return sendJSON(res, 400, { error: 'Valor inválido.' });
        broadcast({ type: 'settings', value: config.publicConfig() });
      } else if (action === 'captions') {
        if (!config.saveField('general', 'captions', enabled).saved) return sendJSON(res, 400, { error: 'Valor inválido.' });
        broadcast({ type: 'settings', value: config.publicConfig() });
      } else if (action === 'graphic-effect') {
        if (!graphicSwitches.includes(effect) || typeof enabled !== 'boolean') {
          return sendJSON(res, 400, { error: 'Efeito gráfico ou valor inválido.' });
        }
        if (!config.saveField('graphics', effect, enabled).saved) return sendJSON(res, 400, { error: 'Valor inválido.' });
        broadcast({ type: 'settings', value: config.publicConfig() });
      } else if (action === 'repair-test') {
        broadcast({ type:'repair-test' });
      } else if (action === 'audience-poll') {
        if(finishLive)return sendJSON(res,409,{error:'A despedida já começou.'});
        if (clipPlaying()) return sendJSON(res,409,{error:'Espere o videoclipe terminar para abrir a votação.'});
        if (!openAudiencePoll(kind,state.status!=='live')) {
          return sendJSON(res,409,{error:'Escolha uma votação válida ou espere a atual terminar.'});
        }
      } else if (action === 'audience-address') {
        broadcast({type:'audience-address'});
      } else if (action === 'clip-automatic') {
        if (!config.saveField('videos','automatic',enabled).saved) return sendJSON(res,400,{error:'Valor inválido.'});
        scheduleNextClip();
        broadcast({type:'settings',value:config.publicConfig()});
      } else if (action === 'clip-interval') {
        if (!config.saveField('videos', 'intervalMinutes', intervalMinutes).saved) return sendJSON(res, 400, { error: 'Escolha de 1 a 180 minutos' });
        scheduleNextClip();
        broadcast({ type: 'settings', value: config.publicConfig() });
      } else if (action === 'clip-play') {
        if (clipPlaying()) return sendJSON(res, 409, { error: 'Já há um videoclipe em reprodução.' });
        if (audience.current?.phase==='voting' || audience.current?.phase==='result') {
          return sendJSON(res,409,{error:'Espere a votação e a cena escolhida antes de tocar um clipe.'});
        }
        const clip = playRandomClip(videoFiles());
        if (!clip) return sendJSON(res, 404, { error: 'Coloque um vídeo em public/videoclipes.' });
        return sendJSON(res, 200, { file: clip.file });
      } else return sendJSON(res, 400, { error: 'Comando inválido' });
      return sendJSON(res, 200, { paused: state.paused, config: config.status() });
    } catch { return sendJSON(res, 400, { error: 'Corpo inválido' }); }
  }
  if (pathname === '/api/scene-dialogue' && req.method === 'POST') {
    if (!localOperator(req)) return sendJSON(res, 403, { error:'Acesso local' });
    try {
      const { id, actors } = await readBody(req);
      if (!Object.hasOwn(scenes,id) || !Array.isArray(actors) || actors.length < 2 || actors.length > 3 ||
          !actors.every(actor=>Object.hasOwn(cast,actor)) || new Set(actors).size !== actors.length) {
        return sendJSON(res,400,{ error:'Cena inválida' });
      }
      const controller = new AbortController();
      res.once('close',()=>controller.abort());
      const lines = await brain.improvise(id,actors,controller.signal);
      if (!res.destroyed) {
        const until = Date.now()+180000;
        return sendJSON(res,200,{lines,audioUrls:lines.map((line, i)=>speechAudio(++speechId,line,until,actors[i % actors.length]))});
      }
    } catch { if (!res.destroyed) return sendJSON(res,400,{error:'Cena inválida'}); }
    return;
  }
  if (pathname === '/api/renderer' && req.method === 'POST') {
    if (!localOperator(req)) return sendJSON(res, 403, { error: 'Origem inválida' });
    try {
      const telemetry = readRenderer(await readBody(req));
      if (!telemetry) return sendJSON(res, 400, { error: 'Diagnóstico inválido' });
      if (!activeRenderer() || renderer.id === telemetry.id) {
        renderer = telemetry;
        if (renderer.clip && renderer.clip === previousClip) clipAcknowledged = true;
      }
      syncFinishLive();
      const primary=renderer.id===telemetry.id;
      return sendJSON(res, 200, { primary, finishLive:primary ? finishLive : null });
    } catch { return sendJSON(res, 400, { error: 'Diagnóstico inválido' }); }
  }
  if (pathname === '/api/audience/seen' && req.method === 'POST') {
    if (!localOperator(req)) return sendJSON(res,403,{error:'Origem inválida'});
    try {
      const {rendererId,kind,id,at}=await readBody(req);
      if (activeRenderer()?.id!==rendererId) return sendJSON(res,409,{error:'Renderer secundário'});
      const now=Date.now();
      if (kind==='follow') {
        const start=liveFollowAcks.get(id);
        if (start && now-start<120000) {
          liveFollowAcks.delete(id);
          measureResponse('follow',Math.max(0,Math.min(now,Number.isFinite(at) ? at : now)-start));
        }
      } else if (kind==='poll' && audience.played(id)) {
        if (!audience.current.simulated) measureResponse('poll',Math.max(0,Math.min(now,Number.isFinite(at) ? at : now)-audience.current.closedAt));
        publishPoll();
      }
      return sendJSON(res,200,{ok:true});
    } catch { return sendJSON(res,400,{error:'Confirmação inválida'}); }
  }
  if (pathname.startsWith('/api/production/') && req.method === 'GET') {
    const query = new URL(req.url, 'http://localhost').searchParams;
    const offset = query.get('session') === production.id ? Number(query.get('offset')) : 0;
    const limit = Number(query.get('limit') || 32);
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 128) {
      return sendJSON(res, 400, { error: 'Cursor inválido' });
    }
    const kind = pathname.slice('/api/production/'.length);
    const page = production.page(kind, offset, limit);
    if (!page) return sendJSON(res, 404, { error: 'Fila inválida' });
    if (kind === 'follow') for (const person of page.events) person.giftCount = Math.max(person.giftCount || 0,
      person.simulated || person.avatarStyle && !person.live ? giftCounts.get(person.id) || 0 : knownGiftCount(person));
    return sendJSON(res, 200, page);
  }
  if (['/api/music', '/api/playlists'].includes(pathname) && req.method === 'GET') {
    const playlist = category => {
      const relative = category ? 'music/' + category : 'music';
      try {
        return fs.readdirSync(path.join(PUBLIC, relative), { withFileTypes: true })
          .filter(entry => entry.isFile() && /\.(mp3|wav|ogg)$/i.test(entry.name))
          .map(entry => '/' + relative + '/' + encodeURIComponent(entry.name)).sort();
      } catch { return []; }
    };
    const donations = [...playlist('donations'), ...playlist('')];
    return sendJSON(res, 200, pathname === '/api/music' ? donations : { donations, background: playlist('background') });
  }
  if (pathname.startsWith('/api/avatar/') && req.method === 'GET') {
    const avatarId = pathname.slice('/api/avatar/'.length);
    const entry = avatars.get(avatarId);
    if (!entry) return sendJSON(res, 404, { error: 'Foto indisponível' });
    try {
      if (!entry.data) {
        const response = await fetch(entry.url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
        const mime = response.headers.get('content-type')?.split(';')[0];
        if (!response.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(mime)) throw new Error('Formato inválido');
        const chunks = [];
        let size = 0;
        for await (const chunk of response.body) {
          size += chunk.length;
          if (size > 1_000_000) throw new Error('Foto muito grande');
          chunks.push(chunk);
        }
        entry.data = Buffer.concat(chunks);
        entry.mime = mime;
      }
      cachedAvatarIds.delete(avatarId);
      cachedAvatarIds.add(avatarId);
      if (cachedAvatarIds.size > 128) {
        const oldest = cachedAvatarIds.values().next().value;
        cachedAvatarIds.delete(oldest);
        const stored = avatars.get(oldest);
        if (stored) delete stored.data;
      }
      res.writeHead(200, { 'Content-Type': entry.mime, 'Cache-Control': 'private, max-age=120', 'Content-Length': entry.data.length });
      return res.end(entry.data);
    } catch { return sendJSON(res, 404, { error: 'Foto indisponível' }); }
  }
  const audioMatch = pathname.match(/^\/api\/audio\/([0-9a-f-]{36})\.(mp3|wav)$/);
  if (audioMatch && req.method === 'GET') {
    return sendAudio(res, voice.get(audioMatch[1], audioMatch[2]), audioMatch[2]);
  }
  const farewellVoice=pathname.match(/^\/api\/farewell-voice\/(intro|chorus)\/([a-z]+)\.wav$/);
  if (farewellVoice && req.method==='GET') {
    const [,line,actor]=farewellVoice;
    if (!localOperator(req) || !Object.hasOwn(cast,actor) || line==='intro' && actor!=='chrono') return sendAudio(res,null,'wav');
    return staticVoice(res,actor,farewellLines[line]);
  }
  const giftVoice = pathname.match(/^\/api\/gift-voice\/([0-9a-f-]{36})$/);
  if (giftVoice && req.method === 'GET') {
    const entry = giftSpeech.get(giftVoice[1]), actor=query.get('actor') || 'bip';
    if (!entry || !Object.hasOwn(settings.robots.profiles,actor)) return sendJSON(res,404,{error:'Agradecimento indisponível'});
    return staticVoice(res,actor,entry.text);
  }
  const voiceMatch = pathname.match(/^\/api\/voice\/render\/(\d+)$/);
  if (voiceMatch && req.method === 'GET') {
    if (!localOperator(req)) return sendAudio(res, null, 'wav');
    const entry = speechRender.get(Number(voiceMatch[1]));
    if (!entry || entry.until <= Date.now()) return sendAudio(res, null, 'wav');
    if (chatterbox.installed || voiceStudio.light.installed) {
      await voiceStudio.loaded;
      const synthesis = voiceStudio.synthesis(entry.actor);
      res.setHeader('X-Chrono-Voice-Actor', entry.actor);
      res.setHeader('X-Chrono-Voice-Processed', '1');
      entry.pending ??= voiceStudio.render(entry.actor, entry.text, synthesis);
      const audio = await entry.pending;
      return sendAudio(res, await mixVoice(entry.actor, audio), 'wav', false);
    }
    entry.pending ??= generateVoice(entry.text);
    const url = await entry.pending;
    if (!url || entry.until <= Date.now()) return sendAudio(res, null, 'wav');
    res.writeHead(302, { Location: url, 'Cache-Control': 'no-store' });
    return res.end();
  }
  const ambientMatch = pathname.match(/^\/api\/ambient-voice\/(\d{1,3})\.wav$/);
  if (pathname === '/api/voice/chrono-ready' && req.method === 'GET') {
    if (!localOperator(req)) return sendJSON(res, 403, { error: 'Acesso local' });
    const items = [
      ...ambientLines.map((text, index) => ({ actor: 'chrono', text, invite: danceInvites.includes(index), audioUrl: '/api/ambient-voice/' + index + '.wav' })),
      ...actorLines.chrono.map((text, index) => ({ actor: 'chrono', text, audioUrl: '/api/actor-voice/chrono/' + index + '.wav' }))
    ];
    await voiceStudio.loaded;
    return sendJSON(res, 200, chatterbox.installed || voiceStudio.light.installed ? await voiceStudio.available(items) : items);
  }
  const audienceVoice = pathname.match(/^\/api\/audience-voice\/(\d+)\.wav$/);
  if (audienceVoice && req.method==='GET') {
    const line=audienceLines[Number(audienceVoice[1])];
    if (!localOperator(req) || !line) return sendAudio(res,null,'wav');
    return staticVoice(res,line.actor,line.text);
  }
  const actorVoice = pathname.match(/^\/api\/actor-voice\/([a-z]+)\/(\d{1,2})\.wav$/);
  if (actorVoice && req.method === 'GET') {
    const [,actor,index] = actorVoice;
    const line = Object.hasOwn(actorLines, actor) && actorLines[actor][Number(index)];
    if (!localOperator(req) || !line) return sendAudio(res, null, 'wav');
    return staticVoice(res, actor, line);
  }
  const sceneVoice = pathname.match(/^\/api\/scene-voice\/([a-zA-Z]+)\/(\d)$/);
  if (sceneVoice && req.method === 'GET') {
    const [,id,index] = sceneVoice;
    const actor = query.get('actor') || 'chrono';
    const variant = Number(query.get('variant') ?? 0);
    const script = Object.hasOwn(scenes, id) && (variant ? alternateScripts[id]?.[variant - 1] : scenes[id].lines);
    const line = script?.[Number(index)];
    if (!localOperator(req) || !line || !Object.hasOwn(cast, actor)) return sendAudio(res,null,'wav');
    return staticVoice(res, actor, line);
  }
  if (ambientMatch && req.method === 'GET') {
    const index = Number(ambientMatch[1]);
    if (!localOperator(req) || !ambientLines[index]) return sendAudio(res, null, 'wav');
    return staticVoice(res, 'chrono', ambientLines[index]);
  }
  if (pathname === '/api/demo' && req.method === 'POST') {
    if (!localOperator(req)) return sendJSON(res, 403, { error: 'Simulador disponível somente localmente' });
    try {
      const body = await readBody(req);
      if(body.type==='escape-test'){
        if(!['fact','yes','no'].includes(body.branch))return sendJSON(res,400,{error:'Teste inválido'});
        simulateFollowers(1);broadcast({type:'escape-test',branch:body.branch});return sendJSON(res,200,{ok:true});
      }
      if(body.type==='action-test'){
        if(!sceneMenu.some(entry=>entry.type==='action-test' && entry.id===body.id))return sendJSON(res,400,{error:'Cena inválida'});
        broadcast({type:'action-test',id:body.id});return sendJSON(res,200,{ok:true});
      }
      if (body.type === 'scene' || body.type === 'dance') {
        const choices = body.type === 'scene' ? scenes : danceTitles;
        if (!Object.hasOwn(choices,body.id)) return sendJSON(res,400,{error:'Teste inválido'});
        broadcast({type:body.type + '-test',id:body.id});
        return sendJSON(res,200,{ok:true});
      }
      const name = String(body.user || 'Visitante').trim().slice(0, 32);
      const user = { userId: 'sim-' + String(body.userId || name).slice(0, 86), nickname: name };
      const eventUser = { user };
      if (body.type === 'chat') {
        const chatEvent={...eventUser,comment:String(body.message || '').slice(0,settings.chat.messageChars)};
        if (!receiveVote(chatEvent,true)) acceptChat(chatEvent,brain,()=>{});
      }
      else if (body.type === 'follow' || body.type === 'burst') simulateFollowers(body.type === 'burst' ? 100 : 1);
      else if (body.type === 'like') {
        const count = Math.max(1, Math.min(10000, Number(body.count) || 1));
        broadcast({ type: 'like', count });
      }
      else if (['gift', 'cheap', 'medium', 'premium', 'extreme', 'epic'].includes(body.type)) {
        const options = { gift: [5655, 'Estrela', 5], cheap: [1001, 'Rosa', 1], medium: [1002, 'Confete', 50], premium: [1003, 'Fogos', 500], extreme: [1004, 'Festival', 2500], epic: ['demo-epic', 'Epic Pianist', 3000] };
        const [giftId, name, diamondCount] = options[body.type];
        gift({ ...eventUser, giftId, msgId: crypto.randomUUID(), repeatCount: body.type === 'gift' ? Math.max(1, Math.min(100, Number(body.count) || 1)) : 1, gift: { name, type: 0, diamondCount } }, true);
      }
      else return sendJSON(res, 400, { error: 'Tipo inválido' });
      return sendJSON(res, 200, { ok: true });
    } catch (error) { return sendJSON(res, 400, { error: error.message }); }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJSON(res, 405, { error: 'Método inválido' });
  if(pathname.startsWith('/api/escape-voice/')) {
    const key=pathname.slice('/api/escape-voice/'.length).replace(/\.wav$/,'');
    const actor=['yes','no'].includes(key) ? query.get('actor') : 'chrono';
    if(!localOperator(req) || !Object.hasOwn(escapeLines,key) || !['chrono','mimi','byte'].includes(actor))return sendAudio(res,null,'wav');
    return staticVoice(res,actor,escapeLines[key]);
  }
  if (pathname.startsWith('/videoclipes/') && !videoFiles().includes(pathname.slice('/videoclipes/'.length))) {
    return sendJSON(res, 404, { error: 'Videoclipe não encontrado' });
  }
  // Os módulos do Three.js não são publicados no repositório: vêm do pacote instalado.
  let target;
  if (pathname === '/vendor/three.module.js' || pathname === '/vendor/three.core.js') {
    target = path.join(ROOT, 'node_modules', 'three', 'build', path.basename(pathname));
  } else if (pathname === '/vendor/RoundedBoxGeometry.js') {
    target = path.join(ROOT, 'node_modules', 'three', 'examples', 'jsm', 'geometries', 'RoundedBoxGeometry.js');
  } else if (pathname === '/vendor/RoomEnvironment.js') {
    target = path.join(ROOT, 'node_modules', 'three', 'examples', 'jsm', 'environments', 'RoomEnvironment.js');
  } else {
    const requested = pathname === '/' ? '/index.html' : pathname === '/painel' ? '/panel.html' : pathname;
    target = path.resolve(PUBLIC, '.' + requested);
    if (!target.startsWith(PUBLIC + path.sep)) return sendJSON(res, 403, { error: 'Negado' });
  }
  try {
    let stat = fs.statSync(target);
    if (!stat.isFile()) throw new Error('not a file');
    if (pathname.startsWith('/videoclipes/')) {
      const optimized = clipProxy(ROOT, path.basename(target), stat);
      if (fs.existsSync(optimized)) {
        stat = fs.statSync(optimized);
        target = optimized;
      }
    }
    return sendFile(req, res, target, stat.size);
  } catch { return sendJSON(res, 404, { error: 'Arquivo não encontrado' }); }
}
sockets.on('connection', (ws,req) => {
  ws.send(JSON.stringify(snapshot()));
  ws.on('message',packet=>{
    if(!localOperator(req))return;
    let message;try{message=JSON.parse(packet);}catch{return;}
    if(message.type!=='renderer-register' || !/^[a-z0-9-]{8,50}$/i.test(message.id || ''))return;
    rendererSockets.set(ws,message.id);
    // A refreshed viewer must not wait for a stale, unregistered heartbeat to expire.
    if(renderer && renderer.id!==message.id && ![...rendererSockets.values()].includes(renderer.id))renderer=null;
  });
  ws.on('close',()=>{
    const id=rendererSockets.get(ws);rendererSockets.delete(ws);
    if(renderer?.id===id && ![...rendererSockets.values()].includes(id))renderer=null;
  });
  ws.on('error', e => console.warn('[socket]', e.message));
});
const pulse = setInterval(refresh, 15000);
pulse.unref();
const finishRetry=setInterval(()=>syncFinishLive(),1000);finishRetry.unref();
const clips = setInterval(checkClipSchedule, 1000);
clips.unref();
const audiencePulse=setInterval(checkAudience,350);
audiencePulse.unref();
const providerProbe = setInterval(() => { void brain.probe(); }, 60000);
providerProbe.unref();
// ws forwards the HTTP server's listen errors to its own error event.
sockets.on('error', () => {});
server.once('error', error => {
  console.error('[chrono-bot]', error.code === 'EADDRINUSE' ? `A porta ${PORT} já está em uso.` : error.message);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  console.log(`[chrono-bot] LIVE: http://${HOST}:${PORT}/ · Painel: http://${HOST}:${PORT}/painel`);
  console.log(`[chrono-bot] Fonte: ${demo ? 'SIMULADOR' : tikfinity ? 'TikFinity local' : '@' + username} · IA: ${brain.provider} · Voz: ${voiceName()}`);
  if (supervised) process.send({ type: 'ready' });
  bridge?.start();
  void brain.probe();
});
let stopping = false;
async function shutdown(restart = false) {
  if (stopping) return;
  stopping = true;
  clearInterval(finishRetry); clearInterval(pulse); clearInterval(clips); clearInterval(audiencePulse); clearInterval(providerProbe);
  clearTimeout(rankTimer); clearTimeout(pollBroadcast);
  chatterbox.close();
  voiceStudio.light.close();
  const disconnect = bridge?.stop();
  board.close();
  if (restart && process.connected) {
    const stateForRestart = {
      source, finishLive, productionId: production.id, followCount: followers.total, followSeen: followers.seen,
      paused: state.paused, viewers: state.viewers, ranks: board.session, roomId: board.roomId,
      giftsSeen: board.seen, streaks: board.streaks, recentGift, giftCounts, avatarByHandle, giftSpeech,
      responseTimes,
      avatarUrls: [...avatars].map(([id, { url }]) => [id, { url }]),
      clip: { file: previousClip, startedAt: clipStartedAt, acknowledged: clipAcknowledged, nextAt: nextClipAt }
    };
    await new Promise(resolve => process.send({ type: 'state', state: stateForRestart }, resolve));
  }
  await disconnect;
  for (const client of sockets.clients) client.terminate();
  sockets.close();
  server.close(() => process.exit(0));
  server.closeAllConnections();
}
if (supervised) {
  process.on('message', message => { if (message.type === 'shutdown') void shutdown(message.restart); });
  process.on('disconnect', () => { void shutdown(); });
}
process.on('SIGINT', () => { void shutdown(); });
process.on('SIGTERM', () => { void shutdown(); });
