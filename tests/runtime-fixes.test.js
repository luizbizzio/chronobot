import test from 'node:test';
import assert from 'node:assert/strict';
import { startFrameLoop } from '../public/frame-loop.js';
import { giftThanks } from '../src/gift-thanks.js';

test('renderização continua quando o Chrome suspende requestAnimationFrame', () => {
  let now=0, timer, raf, frames=0;
  const runtime={performance:{now:()=>now},document:{hidden:true},
    requestAnimationFrame:callback=>{raf=callback;},
    setTimeout:callback=>{timer=callback;return 1;},clearTimeout:()=>{timer=null;}};
  const stop=startFrameLoop(()=>frames++,()=>30,runtime);
  for(let i=1;i<=30;i++){now=i*1000/30;timer();}
  assert.equal(frames,30);
  runtime.document.hidden=false;
  for(let i=31;i<=60;i++){now=i*1000/30;raf(now);timer();}
  assert.equal(frames,60,'o timer não duplica frames quando rAF está saudável');
  stop();assert.equal(timer,null);
});

test('agradecimento preserva usuário e presente reais com limite para síntese', () => {
  const text=giftThanks({user:{name:'@Maria'},name:'Rosa'});
  assert.match(text,/Obrigado, Maria, pelo presente Rosa!/);
  assert.ok(giftThanks({user:{name:'x'.repeat(1000)},name:'y'.repeat(1000)}).length<=240);
  assert.doesNotMatch(giftThanks({user:{name:'<b>João\n'},name:'<x>'}),/[<>\n]/);
});

test('um erro de cena não cancela definitivamente o próximo frame nem o relógio alternativo', () => {
  let now=0, timer, raf, frames=0, fail=true;
  const runtime={performance:{now:()=>now},document:{hidden:false},
    requestAnimationFrame:callback=>{raf=callback;},
    setTimeout:callback=>{timer=callback;return 1;},clearTimeout:()=>{timer=null;}};
  const stop=startFrameLoop(()=>{if(fail){fail=false;throw Error('falha isolada');}frames++;},()=>30,runtime);
  const first=raf;raf=null;
  assert.throws(()=>first(0),/falha isolada/);
  assert.equal(typeof raf,'function');raf(34);assert.equal(frames,1);
  runtime.document.hidden=true;now=100;fail=true;
  const backup=timer;timer=null;
  assert.throws(()=>backup(),/falha isolada/);
  assert.equal(typeof timer,'function');now=134;timer();assert.equal(frames,2);
  stop();
});
