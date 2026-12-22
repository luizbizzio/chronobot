import test from 'node:test';
import assert from 'node:assert/strict';
import {interruptForFarewell,chorusVoiceLevel} from '../public/farewell-policy.js';

test('despedida interrompe imediatamente ações ativas e cancela diálogos depois de limpar a cena',()=>{
  const calls=[],action=name=>()=>calls.push(name);
  const work={speech:{controller:{abort:action('speech')}},
    escape:{active:true,cancel:action('escape')},shows:{current:{epic:true},stop:action('show')},
    upgrade:{active:true,cancel:action('upgrade')},maintenance:{current:{phase:'charging'},stop:action('maintenance')},
    clips:{playing:true,stop:action('clip')},events:{finish:action('events')},leisure:{stop:action('game')},repair:{stop:action('repair')},
    mixer:{stopDonation:action('music'),setMuted:value=>{assert.equal(value,true);calls.push('mute');}},
    clearQueue:action('queue'),stopScream:action('scream')};
  interruptForFarewell(work);
  assert.deepEqual(calls,['speech','escape','show','upgrade','maintenance','queue','clip','events','game','repair','music','scream','mute']);
});

test('nove vozes mantêm potência comparável a uma fala, sem dividir amplitude nove vezes',()=>{
  const normal=.86*.8,level=chorusVoiceLevel(.86,.8,9);
  assert.ok(Math.abs(level*level*9-normal*normal)<1e-10);
  assert.ok(level>normal*.9/9*3);
  assert.equal(chorusVoiceLevel(0,1,9),0);
  assert.equal(chorusVoiceLevel(1,1,0),1);
});
