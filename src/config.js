
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { applySettings, defaults, settings, validateSettings } from '../public/settings.js';

const startupOnly = {
  robots: ['profiles'],
  general: ['demo', 'pollMs'],
  factory: ['pyramidBase', 'decorationDensity', 'lines'],
  graphics: ['shadows', 'geometry', 'materials', 'maxParticles'],
  packing: ['maxParticles'],
  gifts: ['tiers']
};

export function readSettings(file, env = {}) {
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) {
    raw = {};
    if (error.code !== 'ENOENT') return { ...validateSettings({}), issues: ['config.json ilegível ou JSON inválido'] };
  }
  const result = validateSettings(raw);
  result.environmentOverrides = [];
  // Instalações anteriores podem conservar os parâmetros no .env.
  const legacy = { AI_PROVIDER: 'provider', OPENAI_MODEL: 'model', OLLAMA_MODEL: 'ollamaModel',
    CHAT_GLOBAL_COOLDOWN_MS: 'cooldownMs', CHAT_USER_COOLDOWN_MS: 'viewerCooldownMs' };
  for (const [name, key] of Object.entries(legacy)) {
    if (!env[name] || Object.hasOwn(raw?.chat || {}, key)) continue;
    const candidate = key.endsWith('Ms') ? Number(env[name]) : env[name];
    const checked = validateSettings({ chat: { [key]: candidate } });
    if (!checked.issues.length) {
      result.value.chat[key] = checked.value.chat[key];
      result.environmentOverrides.push(name);
    }
  }
  for (const [name, key] of Object.entries({ VOICE_MODEL: 'ttsModel', VOICE_NAME: 'ttsVoice', VOICE_ENABLED: 'remoteVoice' })) {
    if (!env[name] || Object.hasOwn(raw?.audio || {}, key)) continue;
    const candidate = key === 'remoteVoice' ? env[name] === 'true' ? true : env[name] === 'false' ? false : null : env[name];
    const checked = validateSettings({ audio: { [key]: candidate } });
    if (!checked.issues.length) {
      result.value.audio[key] = checked.value.audio[key];
      result.environmentOverrides.push(name);
    }
  }
  return result;
}

export function createConfig(root, env) {
  const file = path.join(root, 'config', 'config.json');
  let revision = 0;
  let issues = [];
  let restart = [];
  let environmentOverrides = [];
  function reload() {
    const next = readSettings(file, env);
    issues = next.issues;
    // Preserve live settings if an editor has not finished writing the file.
    if (revision && issues.includes('config.json ilegível ou JSON inválido')) return { revision, issues, restart };
    environmentOverrides = next.environmentOverrides || [];
    restart = [];
    if (revision) for (const [section, keys] of Object.entries(startupOnly)) for (const key of keys) {
      if (JSON.stringify(next.value[section][key]) !== JSON.stringify(settings[section][key])) restart.push(section + '.' + key);
      next.value[section][key] = settings[section][key];
    }
    applySettings(next.value);
    return { revision: ++revision, issues, restart };
  }
  reload();
  function save(value) {
    const checked = validateSettings(value);
    if (checked.issues.length) return checked;
    return write(checked.value);
  }
  function saveFields(section, values) {
    const checked = validateSettings({ [section]: values });
    if (checked.issues.length) return checked;
    let raw;
    try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      raw = {};
    }
    return write({ ...raw, [section]: { ...raw?.[section], ...values } });
  }
  function write(value) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temporary = file + '.tmp';
    const content = JSON.stringify(value, null, 2) + '\n';
    fs.writeFileSync(temporary, content);
    fs.renameSync(temporary, file);
    const result = reload();
    if (process.connected && process.env.CHRONO_MANAGED === '1') process.send?.({ type: 'config-written',
      hash: createHash('sha256').update(content).digest('hex'), restartRequired: result.restart.length > 0 });
    return { ...result, saved: true };
  }
  function publicConfig() {
    const { chat, ...publicValues } = settings;
    return { ...publicValues, chat: {
      messageAgeSeconds: chat.messageAgeSeconds, ambientEnabled: chat.ambientEnabled, ambientIntervalSeconds: chat.ambientIntervalSeconds,
      recentLines: chat.recentLines
    } };
  }
  return {
    reload, save, saveFields, saveField: (section, key, value) => saveFields(section, { [key]: value }),
    publicConfig, editor: () => ({ value: readSettings(file, {}).value, defaults: defaults() }),
    status: () => ({ revision, issues, restart,
      environmentOverrides })
  };
}
