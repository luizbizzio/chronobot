import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { VoiceStudio } from '../src/voice-studio.js';
import { voicePresets } from '../src/voice-presets.js';

async function studioFor(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'chrono-voice-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const engine = { root, directory: path.join(root, 'data', 'chatterbox'), installed: true };
  const studio = new VoiceStudio(engine);
  await studio.loaded;
  return studio;
}

test('áudio ajustado é processado uma vez em chamadas simultâneas e entre reinícios', async t => {
  const studio = await studioFor(t);
  let calls = 0;
  studio.processMix = async () => {
    calls++;
    await new Promise(resolve => setTimeout(resolve, 20));
    return Buffer.alloc(100, 1);
  };
  const original = Buffer.alloc(100, 2), settings = { pitch: -1, speed: 98, volume: 90 };
  const results = await Promise.all(Array.from({ length: 8 }, () => studio.mix(original, settings)));
  assert.equal(calls, 1);
  assert.ok(results.every(result => result.equals(results[0])));
  const reopened = new VoiceStudio(studio.engine);
  reopened.processMix = () => { throw new Error('Cache persistente não foi reutilizado'); };
  assert.deepEqual(await reopened.mix(original, settings), results[0]);
  await studio.mix(original, { ...settings, volume: 91 });
  assert.equal(calls, 2);
});

test('cada robô ganha um timbre local fixo e perfis antigos são preservados', async t => {
  const studio = await studioFor(t);
  studio.light.installed = true;
  assert.equal(studio.synthesis('chrono').voice, 'pt_BR-cadu-medium');
  assert.equal(studio.synthesis('mimi').voice, 'pf_dora');
  assert.notDeepEqual(studio.synthesis('mimi'), studio.synthesis('bip'));
  studio.profiles.chrono = { pitch: 2, speed: 100, volume: 85, reference: 'gravacao', expression: .4 };
  assert.deepEqual(studio.synthesis('chrono'), { reference: 'gravacao', expression: .4 });
});

test('troca de voz ativa somente após concluir o catálogo e persiste para o robô escolhido', async t => {
  const studio = await studioFor(t);
  studio.mix = async audio => audio;
  const old = studio.synthesis('chrono');
  await studio.save('chrono', { pitch: 0, speed: 100, volume: 100, expression: null, source: 'cadu' });
  assert.deepEqual(studio.synthesis('chrono'), old);
  studio.light.available = async () => [];
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  studio.light.render = async () => { await blocked; return Buffer.alloc(100, 1); };
  studio.prepare('chrono');
  assert.deepEqual(studio.synthesis('chrono'), old);
  assert.throws(() => studio.prepare('mimi'), /preparação/);
  release();
  while ((await studio.describe()).robots.chrono.job.running) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(studio.synthesis('chrono').voice, 'pt_BR-cadu-medium');
  assert.equal((await studio.describe()).robots.chrono.job.ready, voicePresets.filter(line => line.actor === 'chrono').length);
  const reopened = new VoiceStudio(studio.engine);
  await reopened.loaded;
  assert.equal(reopened.synthesis('chrono').voice, 'pt_BR-cadu-medium');
  assert.equal(reopened.synthesis('mimi').engine, undefined);
});

test('falha de preparação permite continuar e mantém a voz anterior', async t => {
  const studio = await studioFor(t);
  await studio.save('chrono', { pitch: 0, speed: 100, volume: 100, expression: null, source: 'jeff' });
  studio.light.available = async () => [];
  studio.light.render = async () => null;
  studio.prepare('chrono');
  while ((await studio.describe()).robots.chrono.job.running) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(studio.synthesis('chrono').engine, undefined);
  assert.ok((await studio.describe()).robots.chrono.job.error);
  assert.equal((await studio.describe()).robots.chrono.pending, true);
  await assert.rejects(() => studio.save('chrono', { pitch: 0, speed: 100, volume: 100, expression: null, source: '../../voz' }));
});

test('pesos robóticos são distintos, persistem e rejeitam valores fora da faixa', async t => {
  const studio=await studioFor(t);
  assert.notDeepEqual(studio.profile('chrono').effects,studio.profile('mimi').effects);
  const effects={...studio.profile('chrono').effects,metal:95,carrier:110};
  await studio.save('chrono',{pitch:0,speed:100,volume:100,expression:null,effects});
  const reopened=new VoiceStudio(studio.engine);
  await reopened.loaded;
  assert.deepEqual(reopened.profile('chrono').effects,effects);
  await assert.rejects(()=>studio.save('chrono',{pitch:0,speed:100,volume:100,expression:null,
    effects:{...effects,metal:200}}),/Filtros/);
});
