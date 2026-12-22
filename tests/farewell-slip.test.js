import test from 'node:test';
import assert from 'node:assert/strict';
import {slipFrame,slipDurations,slipAreaContains} from '../public/farewell-slip-timing.js';

test('queda fica exatamente um segundo imóvel antes de plantar as mãos e levantar',()=>{
  const start=slipDurations.slip+slipDurations.fall;
  assert.equal(slipFrame(start-.001).phase,'fall');
  assert.equal(slipFrame(start).phase,'hold');
  assert.equal(slipFrame(start+.999).phase,'hold');
  assert.equal(slipFrame(start+1).phase,'plant');
  assert.equal(slipFrame(start+1+slipDurations.plant).phase,'push');
  assert.equal(slipFrame(Object.values(slipDurations).reduce((a,b)=>a+b,0)).phase,'done');
});

test('reserva cobre o corpo deitado e libera o corredor lateral para os colegas',()=>{
  const origin={x:1,z:2},tip={x:1,z:4.4};
  assert.ok(slipAreaContains({x:1,z:4},origin,tip));
  assert.ok(slipAreaContains({x:1.5,z:3},origin,tip));
  assert.equal(slipAreaContains({x:3,z:3},origin,tip),false);
});
