import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { settings } from '../public/settings.js';

const windowsSpeech = Buffer.from([
  "$ErrorActionPreference = 'Stop'",
  'Add-Type -AssemblyName System.Speech',
  '[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)',
  '$text = [Console]::In.ReadToEnd()',
  '$voice = [System.Speech.Synthesis.SpeechSynthesizer]::new()',
  "$pt = $voice.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'pt-BR' } | Select-Object -First 1",
  'if (!$pt) { exit 3 }',
  '$voice.SelectVoice($pt.VoiceInfo.Name)',
  '$voice.Rate = 1',
  '$wave = [IO.MemoryStream]::new()',
  '$voice.SetOutputToWaveStream($wave)',
  '$voice.Speak($text)',
  '$voice.SetOutputToNull()',
  '$wave.Position = 0',
  '$wave.CopyTo([Console]::OpenStandardOutput())',
  '$voice.Dispose()',
  '$wave.Dispose()'
].join('\r\n'), 'utf16le').toString('base64');

// Áudio temporário em memória. A chave da API nunca vai para o browser.
export class VoiceEngine {
  constructor({ apiKey = '', remote = () => false, model, voice, now = () => Date.now(), fetcher = fetch } = {}) {
    this.apiKey = apiKey;
    this.remote = remote;
    this.model = model;
    this.voice = voice;
    this.now = now;
    this.fetcher = fetcher;
    this.audio = new Map();
    this.localActive = 0;
    this.localAvailable = process.platform === 'win32';
    this.metrics = { localRequests: 0, localFailures: 0, remoteRequests: 0, remoteFailures: 0 };
  }
  get enabled() { return Boolean(this.apiKey) && this.remote(); }
  get(id, format) {
    const item = this.audio.get(id);
    if (!item || item.until < this.now()) { this.audio.delete(id); return null; }
    if (format && item.format !== format) return null;
    return item.data;
  }
  prune() {
    for (const [id, item] of this.audio) if (item.until < this.now()) this.audio.delete(id);
    while (this.audio.size >= 30) this.audio.delete(this.audio.keys().next().value);
  }
  store(data, format) {
    const id = crypto.randomUUID();
    this.prune();
    this.audio.set(id, { data, format, until: this.now() + 3 * 60 * 1000 });
    return '/api/audio/' + id + '.' + format;
  }
  async localSpeech(text) {
    if (!this.localAvailable || this.localActive >= 2) return null;
    this.localActive++;
    this.metrics.localRequests++;
    try {
      return await new Promise(resolve => {
        const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', windowsSpeech], { windowsHide: true });
        const chunks = [];
        let length = 0;
        const timeout = setTimeout(() => child.kill(), settings.audio.localVoiceTimeoutSeconds * 1000);
        child.stderr.resume();
        child.stdin.on('error', () => {});
        child.stdout.on('data', chunk => {
          length += chunk.length;
          if (length > 2_000_000) child.kill();
          else chunks.push(chunk);
        });
        child.on('error', () => { this.localAvailable = false; });
        child.on('close', code => {
          clearTimeout(timeout);
          if (code === 3) this.localAvailable = false;
          if (code !== 0 || length <= 44 || length > 2_000_000) this.metrics.localFailures++;
          resolve(code === 0 && length > 44 && length <= 2_000_000 ? Buffer.concat(chunks) : null);
        });
        child.stdin.end(String(text).slice(0, 240), 'utf8');
      });
    } finally {
      this.localActive--;
    }
  }
  async synthesize(text) {
    if (!this.enabled) return null;
    const value = String(text || '').trim().slice(0, 240);
    if (!value) return null;
    this.metrics.remoteRequests++;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await this.fetcher('https://api.openai.com/v1/audio/speech', {
        method: 'POST', signal: controller.signal,
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: this.model || settings.audio.ttsModel, voice: this.voice || settings.audio.ttsVoice, response_format: 'mp3', input: value,
          instructions: 'Voz de robozinho carismático, levemente mecânica, animada, em português brasileiro. Fale rápido e com naturalidade.' })
      });
      if (!response.ok) throw new Error(`TTS HTTP ${response.status}`);
      const data = Buffer.from(await response.arrayBuffer());
      if (!data.length || data.length > 2_000_000) throw new Error('Áudio inválido ou muito grande');
      return this.store(data, 'mp3');
    } catch (error) {
      this.metrics.remoteFailures++;
      throw error;
    } finally { clearTimeout(timeout); }
  }
}
