import test from 'node:test';
import assert from 'node:assert/strict';
import {bindFinishLive,advanceFinishLive,finishNeedsDelivery} from '../src/finish-live.js';

test('pedido preso no visualizador anterior é reenviado ao atual e aguarda confirmação real',()=>{
  const stale={id:'ending',rendererId:'old',phase:'farewell',blackAt:null};
  const current=bindFinishLive(stale,'new');
  assert.equal(current.rendererId,'new');assert.equal(current.phase,'requested');
  assert.ok(finishNeedsDelivery(current));
  assert.equal(advanceFinishLive(current,{id:'ending',rendererId:'old',phase:'started'},100).status,409);
  const ack=advanceFinishLive(current,{id:'ending',rendererId:'new',phase:'started'},100);
  assert.equal(ack.next.phase,'farewell');assert.equal(ack.next.startedAt,100);
  assert.equal(finishNeedsDelivery(ack.next),false);
  assert.equal(bindFinishLive(ack.next,'new'),ack.next);
});

test('recarregar a janela reinicia a confirmação, e a tela preta sempre dura três segundos',()=>{
  const old={id:'ending',rendererId:'old',phase:'black',startedAt:100,blackAt:200};
  const current=bindFinishLive(old,'new');assert.equal(current.blackAt,null);
  const message={id:'ending',rendererId:'new',phase:'complete'};
  assert.equal(advanceFinishLive(current,message,99999).status,409);
  const black=advanceFinishLive(current,{...message,phase:'black'},1000).next;
  assert.equal(advanceFinishLive(black,message,3999).status,409);
  assert.equal(advanceFinishLive(black,message,4000).status,202);
  assert.equal(advanceFinishLive(black,{...message,phase:'black'},5000).next.blackAt,1000);
});
