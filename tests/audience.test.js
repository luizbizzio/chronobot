import test from 'node:test';
import assert from 'node:assert/strict';
import { AudiencePolls,parseVote } from '../src/audience-polls.js';
import { isStageGift } from '../public/donate-routines.js';
import { shortGiftShow } from '../public/show-clock.js';

test('voto válido é único por pessoa e produz a cena vencedora uma vez', () => {
  let time=1000;
  const poll=new AudiencePolls({now:()=>time,random:()=>0});
  assert.equal(poll.open('inspection'),true);
  assert.equal(parseVote('!voto a'),'A');
  assert.equal(parseVote('acho que A'),null);
  assert.equal(poll.vote('one','A'),'counted');
  assert.equal(poll.vote('one','B'),'duplicate');
  assert.equal(poll.vote('two','C'),false);
  assert.equal(poll.vote('sim','B',true),false);
  time=poll.current.endsAt;
  assert.equal(poll.vote('two','B'),false);
  assert.equal(poll.tick(),true);
  assert.equal(poll.current.winner.action,'hideBox');
  assert.equal(poll.played('wrong'),false);
  assert.equal(poll.played(poll.current.id),true);
  assert.equal(poll.played(poll.current.id),false);
});

test('modo de teste tem voto separado e votação vazia encerra sem cena', () => {
  let time=0;
  const poll=new AudiencePolls({now:()=>time});
  assert.equal(poll.open('rps',{simulated:true}),true);
  assert.equal(poll.vote('real','C'),false);
  time=poll.current.endsAt;
  poll.tick();
  assert.equal(poll.current.winner,null);
  assert.equal(poll.current.phase,'finished');
  time=poll.current.expiresAt;
  poll.tick();
  assert.equal(poll.current,null);
});

test('agradecimento curto exclui palco, Epic e testes explícitos de dança', () => {
  for (const gift of [{points:1,count:1},{points:500,count:10},{points:400,count:1}]) {
    assert.equal(shortGiftShow({gift},isStageGift(gift)),true);
  }
  assert.equal(shortGiftShow({},isStageGift({points:401,count:1})),false);
  assert.equal(shortGiftShow({epic:true},false),false);
  assert.equal(shortGiftShow({dance:'chicken'},false),false);
});


test('enquetes aleatórias duram um minuto e não repetem perguntas antes de percorrer o catálogo',()=>{
  let now=0;
  const polls=new AudiencePolls({now:()=>now,random:()=>.37});
  const kinds=[];
  for(let i=0;i<60;i++){
    assert.ok(polls.open('random'));
    const poll=polls.current;
    assert.equal(poll.endsAt-now,60000);
    assert.ok(poll.choices.every(c=>c.action==='opinion' && typeof c.reply==='string'));
    assert.equal(new Set(poll.choices.map(c=>c.key)).size,3);
    kinds.push(poll.kind);
    now=poll.endsAt-1;assert.equal(polls.vote('late','A'),'counted');
    now++;assert.equal(polls.vote('too-late','A'),false);
    polls.tick();assert.equal(polls.current.winner.action,'opinion');
    polls.played(poll.id);now=polls.current.expiresAt;polls.tick();
  }
  assert.equal(new Set(kinds.slice(0,30)).size,30);
  assert.equal(new Set(kinds.slice(30)).size,30);
  assert.notEqual(kinds[29],kinds[30]);
  for(const kind of ['inspection','rps']){polls.clear();polls.open(kind);assert.equal(polls.current.endsAt-now,60000);}
});
