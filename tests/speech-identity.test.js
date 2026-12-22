import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveSpeechActor} from '../public/speech-identity.js';

test('a identidade da fala do servidor resolve o mesmo robô do áudio, sem substituir atores de cenas',()=>{
  const chrono={id:'chrono'},mimi={id:'mimi'},robots=[chrono,mimi];
  assert.equal(resolveSpeechActor('chrono',robots,chrono),chrono);
  assert.equal(resolveSpeechActor('mimi',robots,chrono),mimi);
  const person={id:'mimi',profile:{name:'Visitante'}};
  assert.equal(resolveSpeechActor(person,robots,chrono),person);
  assert.equal(resolveSpeechActor(undefined,robots,chrono),chrono);
});

test('áudio processado informa identidade e não volta à voz genérica quando a síntese falha', async()=>{
  globalThis.window={};
  globalThis.addEventListener=()=>{};
  globalThis.document={getElementById:()=>({hidden:true})};
  const {playSpeech}=await import('../public/speech.js');
  let browserCalls=0,started=false;
  window.speechSynthesis={getVoices:()=>[],speak:()=>browserCalls++};
  window.SpeechSynthesisUtterance=class{};
  await playSpeech({reply:'Oi',actor:{id:'chrono'},requireActorVoice:true},()=>{started=true;},new AbortController().signal);
  assert.equal(browserCalls,0);assert.equal(started,false);
  delete globalThis.window;delete globalThis.document;delete globalThis.addEventListener;
});
