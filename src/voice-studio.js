import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { cast } from '../public/chaos-catalog.js';
import { voicePresets } from './voice-presets.js';
import { naturalVoices, naturalCast } from '../public/natural-voices.js';
import { LightVoice } from './light-voice.js';
import { wordsInAudio, withWordTimes } from './timed-audio.js';
import { robotFilterDefaults, validateRobotFilters } from '../public/robot-voice-filters.js';

const defaults = { pitch: 0, speed: 100, volume: 100, reference: null, expression: null };
const baseline = { reference: null, expression: null };
const sameVoice = (a, b) => JSON.stringify([a.reference, a.expression, a.engine, a.voice]) ===
  JSON.stringify([b.reference, b.expression, b.engine, b.voice]);
const maxUpload = 10 * 1024 * 1024;
const sample = 'Caixa pronta! Ainda tenho bateria pra rebolar.';

function ffmpeg(input, options, maxBytes, formats = 'wav') {
  return new Promise((resolve, reject) => {
    const source = typeof input === 'string' ? input : 'pipe:0';
    const child = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-format_whitelist', formats,
      '-protocol_whitelist', source === 'pipe:0' ? 'pipe' : 'file', '-i', source, ...options, 'pipe:1'], { windowsHide: true });
    const chunks = [];
    let bytes = 0;
    const timeout = setTimeout(() => child.kill(), 15000);
    child.on('error', reject);
    child.stdin.on('error', () => {});
    child.stderr.resume();
    child.stdout.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBytes) child.kill();
      else chunks.push(chunk);
    });
    child.on('close', code => {
      clearTimeout(timeout);
      if (code === 0 && bytes <= maxBytes) resolve(Buffer.concat(chunks));
      else reject(new Error('O FFmpeg não conseguiu processar o áudio.'));
    });
    child.stdin.end(source === 'pipe:0' ? input : undefined);
  });
}

function options(profile, fallbackEffects) {
  if (!profile || typeof profile !== 'object') throw new Error('Ajustes de voz inválidos.');
  const { pitch, speed, volume, expression } = profile;
  if (![pitch, speed, volume].every(Number.isInteger) || Math.abs(pitch) > 5 ||
      speed < 75 || speed > 125 || volume < 0 || volume > 120 ||
      (expression !== null && (!Number.isFinite(expression) || expression < 0 || expression > 1))) {
    throw new Error('Ajustes de voz fora da faixa.');
  }
  const effects = profile.effects === undefined ? fallbackEffects : profile.effects;
  if (!validateRobotFilters(effects)) throw new Error('Filtros de voz inválidos.');
  return { pitch, speed, volume, expression, effects };
}

function wav(audio) {
  const header = Buffer.alloc(44);
  header.write('RIFF');
  header.writeUInt32LE(36 + audio.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24);
  header.writeUInt32LE(48000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(audio.length, 40);
  return Buffer.concat([header, audio]);
}

async function writeAtomic(file, contents) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, contents);
    await rename(temporary, file);
  } finally { await rm(temporary, { force: true }).catch(() => {}); }
}

export class VoiceStudio {
  constructor(engine) {
    this.engine = engine;
    this.light = new LightVoice(engine.root);
    this.file = path.join(engine.directory, 'studio.json');
    this.references = path.join(engine.directory, 'references');
    this.jobs = new Map();
    this.writes = Promise.resolve();
    this.mixing = new Map();
    this.loaded = readFile(this.file, 'utf8').then(JSON.parse).catch(error => {
      if (error.code !== 'ENOENT') console.warn('[Voz] Ajustes do painel:', error.message);
      return {};
    }).then(profiles => { this.profiles = profiles; });
  }

  profile(actor) {
    const saved = this.profiles?.[actor];
    return saved ? { ...defaults, effects:robotFilterDefaults(actor), ...saved } :
      { ...defaults, effects:robotFilterDefaults(actor), source: this.light.installed ? naturalCast[actor] : null };
  }

  desired(profile) {
    const source = naturalVoices[profile.source];
    return source ? { reference: null, expression: null, engine: source.engine, voice: source.voice } :
      { reference: profile.reference, expression: profile.expression };
  }

  synthesis = actor => {
    const profile = this.profile(actor);
    return profile.active || this.desired(profile);
  };

  engineFor(synthesis) { return synthesis?.engine ? this.light : this.engine; }

  async cached(actor, text, synthesis = this.synthesis(actor)) {
    return this.engineFor(synthesis).cached(actor, text, synthesis);
  }

  async render(actor, text, synthesis = this.synthesis(actor)) {
    return this.engineFor(synthesis).render(actor, text, true, { synthesis });
  }

  async available(presets) {
    const ready = await Promise.all([this.engine.available(presets, this.synthesis), this.light.available(presets, this.synthesis)]);
    const keys = new Set(ready.flat().map(line => line.actor + '\0' + line.text));
    return presets.filter(line => keys.has(line.actor + '\0' + line.text));
  }

  async progress(presets) {
    return { ready: (await this.available(presets)).length, total: presets.length };
  }

  async describe() {
    await this.loaded;
    return { installed: this.engine.installed || this.light.installed, light: this.light.installed,
      robots: Object.fromEntries(Object.entries(cast).map(([actor, robot]) => {
      const profile = this.profile(actor);
      return [actor, { name: robot.name, pitch: profile.pitch, speed: profile.speed, volume: profile.volume,
        expression: profile.expression, effects:profile.effects, customReference: Boolean(profile.reference),
        source: profile.source || '', pending: !sameVoice(this.desired(profile), this.synthesis(actor)), job: this.jobs.get(actor) }];
    })) };
  }

  async reference(actor, upload) {
    await this.loaded;
    if (!upload) return this.profile(actor).reference;
    if (upload === 'default') return null;
    if (typeof upload !== 'string' || upload.length > Math.ceil(maxUpload / 3) * 4) {
      throw new Error('Envie um arquivo de áudio de até 10 MB.');
    }
    const input = Buffer.from(upload, 'base64');
    if (input.length > maxUpload) throw new Error('Envie um arquivo de áudio de até 10 MB.');
    await mkdir(this.references, { recursive: true });
    const temporary = await mkdtemp(path.join(this.references, '.upload-'));
    let audio;
    try {
      const source = path.join(temporary, 'source');
      await writeFile(source, input);
      audio = await ffmpeg(source,
        ['-map', '0:a:0', '-t', '30', '-ac', '1', '-ar', '24000', '-f', 's16le'], 30 * 48000,
        'wav,mp3,mov,ogg,flac,matroska,webm,aac');
    } catch {
      throw new Error('Use um arquivo WAV, MP3, M4A, OGG ou FLAC com voz.');
    } finally { await rm(temporary, { recursive: true, force: true }).catch(() => {}); }
    if (audio.length < 6 * 48000 || !audio.some((value, index) =>
      index % 2 === 0 && Math.abs(audio.readInt16LE(index)) >= 256)) {
      throw new Error('A referência precisa ter pelo menos 6 segundos e conter voz audível.');
    }
    const id = createHash('sha256').update(audio).digest('hex');
    await writeAtomic(path.join(this.references, id + '.wav'), wav(audio));
    return id;
  }

  write(update) {
    const operation = this.writes.then(async () => {
      await this.loaded;
      const next = update();
      await mkdir(this.engine.directory, { recursive: true });
      await writeAtomic(this.file, JSON.stringify(next, null, 2) + '\n');
      this.profiles = next;
    });
    this.writes = operation.catch(() => {});
    return operation;
  }

  async save(actor, body) {
    const settings = options(body, this.profile(actor).effects);
    if (body.source && !Object.hasOwn(naturalVoices, body.source)) throw new Error('Voz inválida.');
    const reference = body.referenceAudio ? await this.reference(actor, body.referenceAudio) : undefined;
    await this.write(() => ({ ...this.profiles, [actor]: { ...settings,
      source: body.source === undefined ? this.profile(actor).source : body.source || null,
      reference: reference === undefined ? this.profile(actor).reference : reference, active: this.synthesis(actor) } }));
  }

  async mix(audio, settings) {
    const robotic = ['metal','chorus','radio','digital'].some(key=>settings.effects?.[key]>0);
    if (!audio || !robotic && settings.pitch === 0 && settings.speed === 100 && settings.volume === 100) return audio;
    const key = createHash('sha256').update('mix-v3').update(audio)
      .update(JSON.stringify([settings.pitch, settings.speed, settings.volume, settings.effects])).digest('hex');
    const file = path.join(this.engine.directory, 'mixed', key + '.wav');
    const cached = await readFile(file).catch(() => null);
    if (cached?.length > 44) return cached;
    if (this.mixing.has(key)) return this.mixing.get(key);
    const operation = this.processMix(audio, settings).then(async result => {
      await mkdir(path.dirname(file), { recursive: true });
      await writeAtomic(file, result);
      return result;
    });
    this.mixing.set(key, operation);
    try { return await operation; }
    finally { this.mixing.delete(key); }
  }

  async processMix(audio, settings) {
    const pitch = 2 ** (settings.pitch / 12);
    const speed = settings.speed / 100;
    const filters = [];
    if (pitch !== 1 || speed !== 1) filters.push(`rubberband=pitch=${pitch}:tempo=${speed}:formant=preserved:pitchq=quality`);
    const fx = settings.effects || {};
    if (fx.metal) filters.push(`tremolo=f=${fx.carrier}:d=${fx.metal*.0085}`);
    if (fx.chorus) {
      const strength=fx.chorus/100;
      filters.push(`chorus=0.85:0.85:11|17:${strength*.30}|${strength*.22}:0.7|1.1:0.8|1.2`);
    }
    if (fx.radio) filters.push(`highpass=f=${90+fx.radio*3},lowpass=f=${9500-fx.radio*62}`);
    if (fx.digital) filters.push(`acrusher=bits=10:mode=log:aa=1:mix=${fx.digital*.0038}`);
    if (['metal','chorus','radio','digital'].some(key=>fx[key]>0)) filters.push('loudnorm=I=-21:TP=-3:LRA=7');
    if (settings.volume !== 100) filters.push(`volume=${settings.volume / 100}`);
    if (settings.volume > 100 || pitch !== 1 || speed !== 1 || Object.keys(fx).length) filters.push('alimiter=limit=0.89:level=0:latency=1');
    const pcm = await ffmpeg(audio, ['-af', filters.join(','),
      '-ac', '1', '-ar', '24000', '-f', 's16le'], 4_000_000);
    const words = wordsInAudio(audio).map(item => ({ ...item, start: item.start / speed, end: item.end / speed }));
    return withWordTimes(wav(pcm), words);
  }

  async preview(actor, body) {
    const settings = options(body, this.profile(actor).effects);
    const reference = await this.reference(actor, body.referenceAudio);
    const source = body.source === undefined ? this.profile(actor).source : body.source;
    if (source && !Object.hasOwn(naturalVoices, source)) throw new Error('Voz inválida.');
    const synthesis = this.desired({ source, reference, expression: settings.expression });
    const engine = this.engineFor(synthesis);
    let audio;
    if (!body.generate && sameVoice(synthesis, this.synthesis(actor))) {
      const preset = voicePresets.find(line => line.actor === actor);
      if (preset) audio = await engine.cached(actor, preset.text, synthesis);
    }
    if (!audio) {
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 180) || sample : sample;
      audio = await engine.render(actor, text, true, { synthesis, timeoutMs: 150000 });
    }
    if (!audio) throw new Error('A síntese não concluiu a amostra. Tente uma frase mais curta.');
    return this.mix(audio, settings);
  }

  prepare(actor) {
    if ([...this.jobs.values()].some(job => job.running)) throw new Error('Já existe uma voz em preparação.');
    const profile = this.profile(actor);
    const synthesis = this.desired(profile);
    const presets = voicePresets.filter(line => line.actor === actor);
    const job = { running: true, ready: 0, total: presets.length, failed: 0 };
    this.jobs.set(actor, job);
    void this.preparePresets(actor, presets, synthesis, job).catch(error => { job.error = error.message; })
      .finally(() => { job.running = false; });
  }

  async preparePresets(actor, presets, synthesis, job) {
    const engine = this.engineFor(synthesis);
    const ready = await engine.available(presets, () => synthesis);
    const cached = new Set(ready.map(line => line.text));
    job.ready = ready.length;
    for (const { text } of presets) {
      if (!sameVoice(synthesis, this.desired(this.profile(actor)))) throw new Error('A voz mudou. Inicie a preparação novamente.');
      const audio = cached.has(text) ? await engine.cached(actor, text, synthesis) :
        await engine.render(actor, text, true, { synthesis, timeoutMs: 180000 }) ||
        await engine.render(actor, text, true, { synthesis, attemptOffset: 4, timeoutMs: 180000 });
      if (audio) {
        await this.mix(audio, this.profile(actor));
        if (!cached.has(text)) job.ready++;
      }
      else job.failed++;
    }
    if (job.failed) throw new Error('Algumas falas falharam. Use Preparar voz para tentar as que faltam.');
    await this.write(() => {
      const profile = this.profile(actor);
      if (!sameVoice(synthesis, this.desired(profile))) throw new Error('A voz mudou. Inicie a preparação novamente.');
      return { ...this.profiles, [actor]: { ...profile, active: synthesis } };
    });
  }
}
