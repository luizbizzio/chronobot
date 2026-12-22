import { execFile, fork } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, watch } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hash = value => createHash('sha256').update(value).digest('hex');
const projectId = hash(process.platform === 'win32' ? root.toLowerCase() : root);
const configFile = path.join(root, 'config', 'config.json');
let child, previous, writtenConfig, timer, stopping = false, restarting = false, openedUrl;
let frontendRevision = randomUUID();
const changes = new Set();
const watchers = [];
const fileHashes = new Map();
function rememberFile(file) {
  let digest=null;
  try { digest=hash(readFileSync(path.join(root,file))); } catch {}
  const previous=fileHashes.get(file);
  fileHashes.set(file,digest);
  return previous!==digest;
}
function indexFiles(directory, recursive) {
  for(const entry of readdirSync(path.join(root,directory),{withFileTypes:true})) {
    if(entry.name==='__pycache__' || entry.name.startsWith('.') && entry.name!=='.env')continue;
    const file=directory ? directory+'/'+entry.name : entry.name;
    if(entry.isDirectory()) {if(recursive)indexFiles(file,true);continue;}
    if(/(?:^\.env$|\.(?:js|mjs|css|html|json|ps1)$)/i.test(file))rememberFile(file);
  }
}
let windowMonitor;

function endpoint() {
  let config = {};
  try { config = parse(readFileSync(path.join(root, '.env'))); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const port = Math.max(1, Math.min(65535, Number(process.env.PORT ?? config.PORT) || 3000));
  const bind = (process.env.HOST ?? config.HOST) || '127.0.0.1';
  const host = bind === '0.0.0.0' ? '127.0.0.1' : bind === '::' ? '::1' : bind;
  return { host, port, url: `http://${host.includes(':') ? '[' + host + ']' : host}:${port}/` };
}

function occupied({ host, port }) {
  return new Promise(resolve => {
    const socket = net.connect({ host, port });
    const finish = result => { socket.destroy(); resolve(result); };
    socket.setTimeout(1200, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

function openChrome(url) {
  if (process.env.CHRONO_SKIP_CHROME === '1' || process.platform !== 'win32') return;
  const profile = path.join(process.env.LOCALAPPDATA || os.homedir(), 'Chrono Bot', 'Chrome-' + projectId.slice(0, 12));
  let aspect = 9 / 16;
  try {
    const { width = 1080, height = 1920 } = JSON.parse(readFileSync(configFile)).graphics ?? {};
    if ([width, height].every(value => Number.isInteger(value) && value >= 320 && value <= 3840)) aspect = width / height;
  } catch {}
  for (const [side, address] of [['stream', url], ['panel', new URL('/painel', url).href]]) {
    const monitor = side === 'stream' && child && !windowMonitor;
    const helper = execFile('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File',
      path.join(root, 'scripts', 'desktop-window.ps1'), '-Url', address, '-Profile', profile + '-' + side,
      '-Side', side, '-Aspect', String(aspect), '-WatchOwner', String(monitor ? process.pid : 0)
    ], { windowsHide: true, timeout: monitor ? 0 : 45000 }, (error, out, stderr) => {
      if (windowMonitor === helper) windowMonitor = null;
      if (stopping) return;
      if (monitor && out.split(/\r?\n/).includes('stream-closed')) void stop();
      if (error) console.warn('[Chrono] Abra ' + address + ' no Chrome. ' + (stderr.trim().split(/\r?\n/)[0] || error.message));
    });
    if (monitor) windowMonitor = helper;
  }
}

function launch() {
  const { url } = endpoint();
  const server = fork(path.join(root, 'src', 'server.js'), {
    cwd: root, env: { ...process.env, CHRONO_MANAGED: '1' },
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'], serialization: 'advanced'
  });
  child = server;
  server.on('message', message => {
    if (message.type === 'stop-requested') void stop();
    if (message.type === 'state') previous = message.state;
    if (message.type === 'config-written') {
      writtenConfig = message.restartRequired ? null : message.hash;
      if (message.restartRequired) queueRestart('config/config.json');
    }
    if (message.type === 'redock') openChrome(url);
    if (message.type === 'ready' && openedUrl !== url) {
      openedUrl = url;
      openChrome(url);
    }
  });
  server.on('error', error => console.error('[Chrono]', error.message));
  server.on('exit', code => {
    if (child === server) child = null;
    if (!stopping && !restarting && code) console.warn('[Chrono] Servidor encerrado. Salve uma alteração para tentar novamente.');
  });
  server.send({ state: previous, frontendRevision }, error => {
    if (error && !stopping) console.error('[Chrono]', error.message);
  });
}

function stopServer(restart) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  const server = child;
  return new Promise(resolve => {
    const timeout = setTimeout(() => server.kill(), 5000);
    server.once('exit', () => { clearTimeout(timeout); resolve(); });
    if (server.connected) server.send({ type: 'shutdown', restart }, error => { if (error) server.kill(); });
    else server.kill();
  });
}

function queueRestart(file) {
  changes.add(file);
  clearTimeout(timer);
  timer = setTimeout(restart, 650);
}

async function restart() {
  if (stopping || restarting) return;
  const files = [...changes];
  changes.clear();
  if (files.includes('config/config.json') && writtenConfig) {
    try {
      if (hash(readFileSync(configFile)) === writtenConfig) files.splice(files.indexOf('config/config.json'), 1);
    } catch {}
    writtenConfig = null;
  }
  if (!files.length) return;
  restarting = true;
  try {
    console.log('[Chrono] Reiniciando após alteração em ' + files.slice(0, 4).join(', '));
    if (files.some(file => /^public\/.*\.(?:js|css|html)$/i.test(file))) {
      frontendRevision = randomUUID();
    }
    await stopServer(true);
    if (!stopping) launch();
  } catch (error) {
    console.error('[Chrono]', error.message);
  } finally {
    restarting = false;
    if (changes.size && !stopping) {
      clearTimeout(timer);
      timer = setTimeout(restart, 650);
    }
  }
}

function observe(directory, recursive) {
  const fullPath = path.join(root, directory);
  indexFiles(directory,recursive);
  const watcher = watch(fullPath, { recursive }, (_event, filename) => {
    if (!filename || stopping) return;
    const relative = String(filename).replaceAll('\\', '/');
    if (relative.split('/').some(part => part.startsWith('.') && part !== '.env' || part === '__pycache__') ||
        /(?:\.tmp|\.swp|~|\.log)$/i.test(relative)) return;
    if (!directory && !/^(?:\.env|[^/]+\.(?:json|mjs|js|ps1))$/i.test(relative)) return;
    // Media, generated audio and runtime files never require a server restart.
    if (directory === 'public' && !/\.(?:js|css|html)$/i.test(relative)) return;
    if (directory === 'tests') return;
    const file=directory ? directory+'/'+relative : relative;
    if(!rememberFile(file))return;
    queueRestart(file);
  });
  watcher.on('error', error => console.warn('[Chrono] Monitor de arquivos:', error.message));
  watchers.push(watcher);
}

async function stop() {
  if (stopping) return;
  stopping = true;
  clearTimeout(timer);
  for (const watcher of watchers) watcher.close();
  windowMonitor?.kill();
  await stopServer(false);
  if (process.platform === 'win32') {
    const prefix = path.join(process.env.LOCALAPPDATA || os.homedir(), 'Chrono Bot', 'Chrome-' + projectId.slice(0,12));
    await new Promise(resolve => execFile('powershell.exe', ['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass',
      '-File',path.join(root,'scripts','close-windows.ps1'),'-ProfilePrefix',prefix],
      {windowsHide:true,timeout:10000},error=>{if(error)console.warn('[Chrono] Fechamento das janelas:',error.message);resolve();}));
  }
}

const address = endpoint();
if (process.argv.includes('--stop')) {
  if (!await occupied(address)) console.log('[Chrono] Bot já está parado.');
  else {
    try {
      const response = await fetch(new URL('/api/operator/shutdown', address.url), {
        method: 'POST', headers: { 'X-Chrono-Project': projectId }, signal: AbortSignal.timeout(2500)
      });
      if (!response.ok) throw new Error('A porta não pertence a esta instalação do Chrono.');
      const deadline = Date.now() + 8000;
      while (await occupied(address)) {
        if (Date.now() >= deadline) throw new Error('O servidor não encerrou dentro do prazo.');
        await new Promise(resolve => setTimeout(resolve, 150));
      }
      console.log('[Chrono] Bot encerrado.');
    } catch (error) {
      console.error('[Chrono]', error.message);
      process.exitCode = 1;
    }
  }
} else if (await occupied(address)) {
  const existing = await fetch(new URL('/health', address.url), { signal: AbortSignal.timeout(1800) })
    .then(response => response.ok ? response.json() : null).catch(() => null);
  if (existing?.projectId === projectId) {
    console.log('[Chrono] Servidor já aberto em ' + address.url);
    openChrome(address.url);
  } else {
    console.error('[Chrono] A porta ' + address.port + ' já está em uso. Encerre a instância anterior antes de abrir outra.');
    process.exitCode = 1;
  }
} else {
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { void stop(); });
  observe('', false);
  for (const directory of ['src', 'public', 'config', 'scripts', 'tests']) observe(directory, true);
  launch();
}
