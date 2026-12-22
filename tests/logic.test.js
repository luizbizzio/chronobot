import test from 'node:test';
import assert from 'node:assert/strict';
import { Leaderboard } from '../src/leaderboard.js';
import { cheapFilter, localDecision, Brain } from '../src/ai.js';

const sample = (count, repeatEnd, overrides={}) => ({
  user: { userId: '1', uniqueId: 'tester', nickname: 'Tester' },
  giftId: 999, groupId: 'group-a', gift: { name: 'Flor', type: 1, diamondCount: 5 },
  repeatCount: count, repeatEnd, ...overrides
});

test('streak cumulativa não duplica o fechamento', () => {
  let now=1000;
  const b=new Leaderboard({ now:()=>now });
  assert.equal(b.addGift(sample(1,0)).points,5);
  assert.equal(b.addGift(sample(2,0)).points,5);
  assert.equal(b.addGift(sample(4,0)).points,10);
  assert.equal(b.addGift(sample(4,1)),null);
  assert.equal(b.totals().points,20);
  assert.equal(b.totals().gifts,4);
});

test('streak nova após fechamento, mesmo presente e sem groupId', () => {
  const b=new Leaderboard();
  const gift=(count, end)=>sample(count,end,{groupId:undefined});
  b.addGift(gift(2,1));
  assert.equal(b.addGift(gift(1,0)).points,5);
  assert.equal(b.totals().points,15);
});

test('duplicata de presente unitário por msgId é descartada', () => {
  const b=new Leaderboard();
  const e=sample(1,1,{gift:{name:'Rosa',type:0,diamondCount:1},msgId:'abc'});
  assert.equal(b.addGift(e).points,1);
  assert.equal(b.addGift(e),null);
  assert.equal(b.totals().points,1);
});

test('ranking mostra pontos apenas com atividade recente', () => {
  let now=100000;
  const b=new Leaderboard({now:()=>now,activeMs:5000});
  b.addGift(sample(1,1));
  assert.equal(b.top().length,1);
  now+=6000;
  assert.equal(b.top().length,0);
  b.updateRoomRanks({ranksList:[{user:{userId:'1',nickname:'Tester'}}]});
  assert.equal(b.top().length,1);
});

test('mensagens de spam são rejeitadas; mensagens sobre robô respondidas', () => {
  assert.equal(cheapFilter('https://spam.test'),false);
  assert.equal(cheapFilter('aaaaaaaaaaaaaaaaa'),false);
  assert.equal(localDecision('como o robô empilha as caixas?').relevant,true);
  assert.equal(localDecision('12345').relevant,false);
});

test('cooldown evita fila repetida do mesmo usuário', () => {
  const brain=new Brain({globalMs:1000,userMs:10000,now:()=>5000});
  brain.busy=true; // Não executar chamadas assíncronas no teste
  const user={id:'1',name:'Tester'};
  assert.equal(brain.enqueue({user,message:'Oi Chrono'}),true);
  assert.equal(brain.enqueue({user,message:'Oi de novo'}),false);
  assert.equal(brain.queue.length,1);
});

test('evento de follow cria uma carga e não trata entrada na sala como follow', async () => {
  const { FollowerQueue } = await import('../src/followers.js');
  const q = new FollowerQueue({ now: () => 1000 });
  const event = { user: { userId: '42', uniqueId: 'seguidor42', nickname: 'Nova pessoa' } };
  assert.equal(q.add(event).handle, 'seguidor42');
  assert.equal(q.add(event), null);
  assert.equal(q.take().name, 'Nova pessoa');
  assert.equal(q.take(), null);
});

test('Ollama local usa JSON estruturado, com modelo definido e sem chave de API', async () => {
  let request;
  const brain = new Brain({
    provider: 'ollama', ollamaModel: 'llama3.2:3b',
    fetcher: async (url, options) => {
      request = { url, ...JSON.parse(options.body) };
      return { ok: true, json: async () => ({ response: '{"relevant":true,"reply":"Vou empilhar outra!"}' }) };
    }
  });
  const answer = await brain.decideAI('Chrono, como está a torre?');
  assert.equal(brain.enabled, true);
  assert.equal(answer.relevant, true);
  assert.equal(answer.reply, 'Vou empilhar outra!');
  assert.equal(request.url, 'http://127.0.0.1:11434/api/generate');
  assert.equal(request.stream, false);
  assert.equal(request.format.type, 'object');
  assert.equal(request.model, 'llama3.2:3b');
});

test('modo regras sem API funciona sem custo externo', () => {
  const brain = new Brain({ provider: 'rules' });
  assert.equal(brain.enabled, false);
  assert.equal(brain.apiKey, '');
});
