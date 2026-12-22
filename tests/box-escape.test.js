import test from 'node:test';
import assert from 'node:assert/strict';
import {followerHasGift} from '../public/box-escape-lines.js';
import {sceneMenu} from '../public/scene-menu.js';
import {scenes,danceTitles} from '../public/chaos-catalog.js';

test('a resposta do seguidor real e importado usa os presentes registrados',()=>{
  assert.equal(followerHasGift({live:true,giftCount:3},'no'),true);
  assert.equal(followerHasGift({live:true,giftCount:0},'yes'),false);
  assert.equal(followerHasGift({giftCount:0},'yes'),false);
  assert.equal(followerHasGift({simulated:true,giftCount:0},'yes'),true);
  assert.equal(followerHasGift({simulated:true,giftCount:2},'fact'),true);
});
test('cartões incluem cenas e danças, sem IDs repetidos e em ordem alfabética',()=>{
  assert.equal(new Set(sceneMenu.map(entry=>entry.id)).size,sceneMenu.length);
  assert.deepEqual(sceneMenu.map(entry=>entry.name),sceneMenu.map(entry=>entry.name).toSorted((a,b)=>a.localeCompare(b,'pt-BR')));
  for(const id of Object.keys(scenes))assert.ok(sceneMenu.some(entry=>entry.type==='scene' && entry.value===id));
  for(const id of Object.keys(danceTitles))assert.ok(sceneMenu.some(entry=>entry.type==='dance' && entry.value===id));
});
