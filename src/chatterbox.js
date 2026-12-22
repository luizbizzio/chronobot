import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, promises as fs } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { cast } from '../public/chaos-catalog.js';
import { withWordTimes } from './timed-audio.js';

function terminate(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    const stop = spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    stop.on('error', () => child.kill());
  } else child.kill();
}

function cacheKey(actor, text, synthesis) {
  const key = 'ptbr-v3-2\0' + actor + '\0' + String(text).trim().slice(0, 240);
  const revision = synthesis?.reference || synthesis?.expression !== undefined && synthesis.expression !== null
    ? '\0' + JSON.stringify([synthesis.reference, synthesis.expression]) : '';
  const source = synthesis?.engine ? '\0timed-v1' + JSON.stringify([synthesis.engine, synthesis.voice]) : '';
  return createHash('sha256').update(key + revision + source).digest('hex');
}

export class Chatterbox {
  constructor(root) {
    this.root = root;
    this.directory = path.join(root, 'data', 'chatterbox');
    this.python = path.join(root, '.venv-chatterbox', 'Scripts', 'python.exe');
    this.worker = path.join(root, 'scripts', 'chatterbox_worker.py');
    this.installed = [this.python,
      ...['ve.pt', 't3_pt_br.safetensors', 's3gen_v3.safetensors', 'grapheme_mtl_merged_expanded_v1.json']
        .map(file => path.join(this.directory, 'model', file)),
      ...Object.keys(cast).map(actor => path.join(this.directory, 'voices', actor + '.wav'))
    ].every(existsSync);
    this.state = this.installed ? 'aguardando' : 'não instalado';
    this.pending = new Map();
    this.tail = Promise.resolve();
    this.retryAt = 0;
  }

  start() {
    if (!this.installed || Date.now() < this.retryAt) return Promise.resolve(false);
    clearTimeout(this.idle);
    if (this.ready) return this.ready;
    this.state = 'carregando';
    const child = spawn(this.python, ['-X', 'utf8', '-u', this.worker], {
      cwd: this.root, windowsHide: true, env: { ...process.env, HF_HUB_DISABLE_PROGRESS_BARS: '1', PYTHONDONTWRITEBYTECODE: '1' }
    });
    this.child = child;
    this.ready = new Promise(resolve => {
      let diagnostics = '';
      const timeout = setTimeout(() => terminate(child), 90000);
      const fail = error => {
        clearTimeout(timeout);
        if (this.child !== child) return;
        this.child = this.ready = null;
        this.retryAt = Date.now() + 20000;
        this.state = 'indisponível';
        this.answer?.(null);
        resolve(false);
        console.warn('[Chatterbox]', error?.message || diagnostics.trim().split('\n').slice(-2).join(' '));
      };
      child.on('error', fail);
      child.once('close', () => fail());
      child.stdin.on('error', () => terminate(child));
      child.stderr.on('data', chunk => { diagnostics = (diagnostics + chunk).slice(-1800); });
      createInterface({ input: child.stdout }).on('line', line => {
        try {
          const message = JSON.parse(line);
          if (message.ready) {
            clearTimeout(timeout);
            this.state = 'pronto';
            resolve(true);
          } else if (message.audio) {
            this.answer?.(withWordTimes(Buffer.from(message.audio, 'base64'), message.words));
          } else if (message.error) {
            console.warn('[Chatterbox]', message.error);
            this.answer?.(null);
          }
        } catch { /* Protocol messages are JSON. */ }
      });
    });
    return this.ready;
  }

  async cached(actor, text, synthesis) {
    const audio = await fs.readFile(path.join(this.directory, 'cache', cacheKey(actor, text, synthesis) + '.wav')).catch(() => null);
    return audio?.length > 44 ? audio : null;
  }

  async available(presets, synthesisFor) {
    const files = new Set(await fs.readdir(path.join(this.directory, 'cache')).catch(() => []));
    return presets.filter(({ actor, text }) => files.has(cacheKey(actor, text, synthesisFor?.(actor)) + '.wav'));
  }

  async progress(presets, synthesisFor) {
    return { ready: (await this.available(presets, synthesisFor)).length, total: presets.length };
  }

  render(actor, text, cache = false, { attemptOffset = 0, timeoutMs = 100000, synthesis } = {}) {
    if (!this.installed || !Object.hasOwn(cast, actor)) return Promise.resolve(null);
    const value = String(text).trim().slice(0, 240);
    if (!value) return Promise.resolve(null);
    const key = cacheKey(actor, value, synthesis);
    if (this.pending.has(key)) return this.pending.get(key);
    const job = this.renderQueued(key, actor, value, cache, attemptOffset, timeoutMs, synthesis);
    this.pending.set(key, job);
    void job.finally(() => this.pending.delete(key));
    return job;
  }

  async renderQueued(key, actor, text, cache, attemptOffset, timeoutMs, synthesis) {
    const directory = path.join(this.directory, 'cache');
    const file = path.join(directory, key + '.wav');
    if (cache) {
      const saved = await fs.readFile(file).catch(() => null);
      if (saved?.length > 44) return saved;
    }
    if (this.pending.size > 4) return null;
    const deadline = Date.now() + 60000;
    const run = this.tail.then(async () => {
      if (Date.now() >= deadline || !await this.start() || !this.child) return null;
      return new Promise(resolve => {
        const timeout = setTimeout(() => {
          this.answer(null);
          terminate(this.child);
        }, timeoutMs);
        this.answer = audio => {
          this.answer = null;
          clearTimeout(timeout);
          resolve(audio?.length > 44 && audio.length <= 2_000_000 ? audio : null);
        };
        this.child.stdin.write(JSON.stringify({ actor, text, attemptOffset, synthesis }) + '\n');
      });
    });
    this.tail = run.catch(() => null);
    const audio = await this.tail;
    clearTimeout(this.idle);
    this.idle = setTimeout(() => {
      if (!this.answer && this.pending.size === 0) this.close();
    }, 60000);
    this.idle.unref();
    if (cache && audio) {
      const temporary = file + '.' + randomUUID() + '.tmp';
      try {
        await fs.mkdir(directory, { recursive: true });
        await fs.writeFile(temporary, audio);
        await fs.rename(temporary, file);
      } catch (error) {
        await fs.rm(temporary, { force: true }).catch(() => {});
        console.warn('[Chatterbox] Cache:', error.message);
      }
    }
    return audio;
  }

  close() {
    clearTimeout(this.idle);
    const child = this.child;
    this.child = this.ready = null;
    this.answer?.(null);
    this.state = this.installed ? 'aguardando' : 'não instalado';
    terminate(child);
  }
}
