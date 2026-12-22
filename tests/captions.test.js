import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { withWordTimes, wordsInAudio } from '../src/timed-audio.js';
import { VoiceStudio } from '../src/voice-studio.js';
import { validateSettings } from '../public/settings.js';
import { robotFilterDefaults } from '../public/robot-voice-filters.js';

function silence() {
  const wav = Buffer.alloc(44+48000);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(24000,24); wav.writeUInt32LE(48000,28);
  wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34);
  wav.write('data',36); wav.writeUInt32LE(48000,40);
  return wav;
}

test('marcas de palavra preservam acentos, pausas e integridade do WAV', () => {
  const words = [{word:'Olha,',start:.1,end:.3},{word:'aí!',start:.5,end:.9}];
  const original = silence(), audio = withWordTimes(original,words);
  assert.deepEqual(wordsInAudio(audio),words);
  assert.deepEqual(audio.subarray(44,original.length),original.subarray(44));
  assert.equal(audio.readUInt32LE(4),audio.length-8);
  assert.deepEqual(wordsInAudio(audio.subarray(0,audio.length-4)),[]);
  assert.deepEqual(wordsInAudio(withWordTimes(original,[{word:'Inválido',start:1,end:.5}])),[]);
});

test('a velocidade do áudio ajustado também ajusta o tempo das palavras', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(),'chrono-caption-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  const studio = new VoiceStudio({root,directory:root});
  const original = withWordTimes(silence(),[{word:'Caixa!',start:.2,end:.7}]);
  const mixed = await studio.mix(original,{pitch:0,speed:80,volume:100});
  const [word] = wordsInAudio(mixed);
  assert.equal(word.start,.25);
  assert.ok(Math.abs(word.end-.875)<.0001);
  assert.deepEqual(wordsInAudio(await studio.mix(original,{pitch:0,speed:80,volume:100})),[word]);
});

test('estilo de legenda aceita cores válidas e mantém compatibilidade com configurações anteriores', () => {
  const config=validateSettings({general:{captions:false}});
  assert.deepEqual(config.issues,[]);
  assert.equal(config.value.captions.highlightColor,'#ffdf32');
  assert.equal(config.value.general.captions,false);
  assert.ok(validateSettings({captions:{strokeColor:'url(erro)'}}).issues.length);
  assert.ok(validateSettings({captions:{fontSize:900}}).issues.length);
});

test('filtros robóticos mantêm marcas de legenda e produzem áudio válido com cada perfil', async t => {
  const root=await mkdtemp(path.join(os.tmpdir(),'chrono-robot-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const studio=new VoiceStudio({root,directory:root});
  const source=silence();
  for(let i=44;i<source.length;i+=2)source.writeInt16LE(Math.round(Math.sin((i-44)*Math.PI*220/24000)*4000),i);
  const words=[{word:'Robô!',start:.1,end:.8}];
  const original=withWordTimes(source,words);
  for(const actor of ['chrono','oleo','mimi','bolt','glitch','byte','bip','thief','boss']) {
    const output=await studio.mix(original,{pitch:0,speed:100,volume:100,effects:robotFilterDefaults(actor)});
    assert.deepEqual(wordsInAudio(output),words);
    assert.notDeepEqual(output.subarray(44,2000),source.subarray(44,2000));
    assert.equal(output.readUInt32LE(4),output.length-8);
  }
});
