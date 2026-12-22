import test from 'node:test';
import assert from 'node:assert/strict';
import { circleBlocksSegment, rectangleBlocksSegment } from '../public/ground-collision.js';

test('robôs bloqueiam um trajeto que os atravessa mesmo se o destino estiver distante', () => {
  assert.equal(circleBlocksSegment({x:2,z:0},{x:-6,z:0},{x:0,z:0},1),true);
  assert.equal(circleBlocksSegment({x:2,z:2},{x:-6,z:2},{x:0,z:0},1),false);
  assert.equal(circleBlocksSegment({x:.5,z:0},{x:1,z:0},{x:0,z:0},1),false);
  assert.equal(circleBlocksSegment({x:.5,z:0},{x:.3,z:0},{x:0,z:0},1),true);
});

test('plataformas novas bloqueiam a passagem e permitem sair de uma sobreposição', () => {
  assert.equal(rectangleBlocksSegment({x:-6,z:0},{x:6,z:0},{x:0,z:0},3),true);
  assert.equal(rectangleBlocksSegment({x:-6,z:4},{x:6,z:4},{x:0,z:0},3),false);
  assert.equal(rectangleBlocksSegment({x:2.5,z:0},{x:4,z:0},{x:0,z:0},3),false);
});
