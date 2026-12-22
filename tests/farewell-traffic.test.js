import test from 'node:test';
import assert from 'node:assert/strict';
import {formationQueueBlocked} from '../public/farewell-traffic.js';
const member=(start,target,x,z=4.1)=>({previous:{x:start},target:{x:target,z},robot:{group:{position:{x}}},arrived:false});

test('Bip não ocupa sua vaga enquanto o patrão caído ainda precisa atravessá-la',()=>{
  const byte=member(11.69,-.69,-.69);byte.arrived=true;
  const boss=member(14,.69,5),bip=member(14.41,2.07,6.2),all=[byte,boss,bip];
  assert.ok(formationQueueBlocked(bip,all,{x:6.0}));
  assert.equal(formationQueueBlocked(boss,all,{x:4.8}),false);
  boss.arrived=true;boss.robot.group.position.x=.69;
  assert.equal(formationQueueBlocked(bip,all,{x:6.0}),false);
});

test('fluxos opostos e fileiras diferentes não criam dependências circulares',()=>{
  const left=member(-14,-2.07,-3),right=member(12,-.69,-1),front=member(6,1.38,2,5.8);
  assert.equal(formationQueueBlocked(left,[left,right,front],{x:-2.9}),false);
  assert.equal(formationQueueBlocked(right,[left,right,front],{x:-1.1}),false);
});
