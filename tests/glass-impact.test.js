import test from 'node:test';
import assert from 'node:assert/strict';
import {glassImpactWave} from '../public/glass-impact.js';

test('batida no vidro tem ataque curto, ressonância amortecida e volume limitado',()=>{
  for(const rate of [22050,48000]) {
    const wave=glassImpactWave(rate);
    assert.equal(wave.length,Math.ceil(rate*.62));
    let peak=0,early=0,late=0;
    for(let i=0;i<wave.length;i++) {
      assert.ok(Number.isFinite(wave[i]));
      peak=Math.max(peak,Math.abs(wave[i]));
      if(i<rate*.08)early+=wave[i]**2;
      if(i>rate*.5)late+=wave[i]**2;
    }
    assert.ok(peak<=.721 && peak>=.71);
    assert.ok(early>late*100);
    assert.equal(wave[0],0);
    assert.ok(Math.abs(wave.at(-1))<.0001);
  }
});
