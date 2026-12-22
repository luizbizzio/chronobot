import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareFarewellVoices,playFarewellChorus} from '../public/farewell-audio.js';

test('preparação bloqueada tem prazo e falha de uma voz não prende as demais',async()=>{
  const ready=[];
  await prepareFarewellVoices([{id:'slow'},{id:'bad'},{id:'ok'}],{
    prepare:url=>url.includes('/slow.')?new Promise(()=>{}):url.includes('/bad.')?Promise.reject(Error('worker')):Promise.resolve({url:'ok'}),
    media:url=>({url}),onReady:item=>ready.push(item.robot.id),timeoutMs:100,perVoiceMs:15});
  assert.deepEqual(ready,['ok']);
});

test('resume pendente e falha no filtro de áudio não bloqueiam o coro',async()=>{
  for(const running of [false,true]){
    let played=0,paused=0,caption=false,failures=0;
    const singer={audio:{play(){played++;queueMicrotask(()=>this.onended?.());return Promise.resolve();},pause(){paused++;}}};
    await playFarewellChorus([singer],{getContext:()=>({state:running?'running':'suspended',resume:()=>new Promise(()=>{}),
      createDynamicsCompressor(){throw Error('audio device');}}),level:.3,onPlaying:()=>{caption=true;},onError:()=>failures++,timeoutMs:50});
    assert.equal(played,1);assert.equal(paused,1);assert.ok(caption);assert.equal(failures,running?1:0);
  }
});

test('áudio que nunca termina é interrompido no prazo e libera a cena',async()=>{
  let stopped=false;
  await playFarewellChorus([{audio:{play:()=>new Promise(()=>{}),pause(){stopped=true;}}}],{
    getContext:()=>null,level:.3,onPlaying:()=>{},timeoutMs:15});
  assert.ok(stopped);
});
