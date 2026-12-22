import test from 'node:test';
import assert from 'node:assert/strict';
import { cast, danceTitles, scenes } from '../public/chaos-catalog.js';
import { defaults, settings, validateSettings } from '../public/settings.js';
import { Brain, fitReply } from '../src/ai.js';
import { voiceProfile } from '../public/voice-profiles.js';
import { chooseScene, seededRandom } from '../public/event-policy.js';
import { selectDance } from '../public/production.js';
import { eventShot } from '../public/camera-policy.js';
import { synthesizeScream } from '../public/scream.js';

test('elenco tem nove perfis válidos e catálogo com 26 danças acessíveis', () => {
  assert.equal(Object.keys(cast).length,9);
  assert.equal(new Set(Object.values(cast).map(robot=>robot.name)).size,9);
  assert.deepEqual(validateSettings(defaults()).issues,[]);
  const dances = new Set();
  for (const points of [1,50,500,2500]) for (let id=0;id<200;id++) dances.add(selectDance({giftId:id,points}).name);
  assert.deepEqual([...dances].sort(),Object.keys(danceTitles).sort());
  assert.equal(Object.keys(scenes).length,37);
  assert.equal(validateSettings({robots:{profiles:{bip:{head:'unknown'}}}}).issues.length,1);
});

test('as vozes mantêm o tom por personagem e o texto termina em palavra inteira', () => {
  assert.equal(new Set(Object.keys(cast).map(actor=>voiceProfile(actor).pitch)).size,9);
  assert.equal(voiceProfile('oleo'),voiceProfile('oleo'));
  assert.equal(voiceProfile(null),voiceProfile('chrono'));
  assert.equal(fitReply('A esteira funciona. A máquina já imprimiu a etiqueta.',29),'A esteira funciona.');
  assert.equal(fitReply('A esteira está quase terminando de movimentar a caixa.',28),'A esteira está quase.');
});

test('seed reproduz sorteio e histórico, seguidores e raridade filtram cenas', () => {
  function sample(seed) {
    const random = seededRandom(seed), history = [], played = new Map(), config = defaults().events;
    const result = [];
    for (let i=0;i<32;i++) {
      const now = 7+i*26;
      const id = chooseScene({config,now,history,played,activity:1,recentFollow:false,available:()=>true,random});
      if (!id) continue;
      assert.ok(!history.slice(-config.history).includes(id));
      assert.notEqual(id,'follow');
      if (id==='thief') assert.ok(now-(played.get(id)??0)>=config.thief.cooldown);
      result.push(id); history.push(id); played.set(id,now);
    }
    return result;
  }
  assert.deepEqual(sample(17),sample(17));
  assert.notDeepEqual(sample(17),sample(18));
});

test('câmera mantém Epic e chat acima da cena espontânea', () => {
  const config=defaults().camera, scene={id:'oil',frames:[{id:'byte'}],priority:66};
  assert.equal(eventShot(config,null,null,null,null,false,scene),'scene:oil:byte');
  assert.equal(eventShot(config,null,{},null,null,false,scene),'speech');
  assert.equal(eventShot(config,{epic:true,time:0,timeline:{blast:2}},null,null,null,false,scene),'warning');
});

test('grito produz PCM com duração, energia e margem de volume', () => {
  for (const duration of [.15,.84,3]) {
    const wave = synthesizeScream(48000,duration);
    assert.equal(wave.length,Math.round(duration*48000));
    let peak=0, energy=0;
    for (const sample of wave) { peak=Math.max(peak,Math.abs(sample)); energy+=sample*sample; }
    assert.ok(peak>.5 && peak<1);
    assert.ok(Math.sqrt(energy/wave.length)>.2);
    assert.equal(Math.abs(wave[0]),0);
    assert.ok(Math.abs(wave.at(-1))<.001);
  }
});

test('improviso no Ollama cede ao chat e conserva roteiro local durante falha', async t => {
  const previous = settings.dialogue.ollamaScenes;
  settings.dialogue.ollamaScenes = true;
  t.after(()=>{settings.dialogue.ollamaScenes=previous;});
  let calls=0, now=50000;
  const brain=new Brain({provider:'ollama',now:()=>now,fetcher:async()=>{
    calls++;
    return calls===1 ? Response.json({response:JSON.stringify({lines:['Meu fusível tem sentimentos.','Vou abrir um chamado.']})}) : new Response(null,{status:503});
  }});
  brain.markHealth(brain.readConfig(),'ready');
  const signal=new AbortController().signal;
  brain.busy=true;
  assert.deepEqual(await brain.improvise('argument',['bip','byte'],signal),[]);
  assert.equal(calls,0);
  brain.busy=false;
  assert.equal((await brain.improvise('argument',['bip','byte'],signal)).length,2);
  now+=50000;
  assert.deepEqual(await brain.improvise('argument',['bip','byte'],signal),[]);
  assert.equal(calls,2);
});
