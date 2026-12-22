
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProductionLog } from '../src/production-log.js';
import { advanceLane, entryZ, leastLoaded, nextShow, pyramidSlots, separation, isEpicGift, rushRate } from '../public/production.js';
import { settings } from '../public/settings.js';
import { aisleRoute, centerAisle, dockPoint, dockTrack, laneSpecs, padSize, storage, trackScale } from '../public/layout.js';

test('esteira cheia acelera uma estação em andamento sem reiniciar seu progresso', () => {
  const config={beltCapacity:6,inputCapacity:3,rushMultiplier:1.3};
  assert.equal(rushRate({belt:[{}],input:[]},config),1);
  assert.equal(rushRate({belt:Array(6),input:[]},config),1.3);
  const job={z:-15,stage:0,elapsed:.2,duration:.5};
  const lane={belt:[job],speed:2,workRate:1.3,output:[]};
  advanceLane(lane,.1,()=>{},()=>{});
  assert.ok(Math.abs(job.elapsed-.33)<1e-8);
  assert.equal(job.duration,.5);
});

test('o registro entrega uma rajada inteira por páginas sem misturar presentes', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chrono-production-'));
  t.after(() => {
    for (const file of fs.readdirSync(directory)) fs.unlinkSync(path.join(directory, file));
    fs.rmdirSync(directory);
  });
  const journal = new ProductionLog(directory);
  for (let i = 0; i < 100; i++) journal.add('follow', { id: i, name: 'João ' + i });
  journal.add('special', { giftId: 'real-id', name: 'Epic Pianist' });
  const delivered = [];
  let offset = 0;
  do {
    const page = journal.page('follow', offset, 13);
    offset = page.offset;
    delivered.push(...page.events);
  } while (delivered.length < 100);
  assert.deepEqual(delivered.map(person => person.id), Array.from({ length: 100 }, (_, i) => i));
  assert.deepEqual(journal.page('follow', offset, 13).events, []);
  assert.equal(journal.page('special', 0, 1).events[0].name, 'Epic Pianist');
});

function simulateLanes(count, batch = count) {
  const lanes = laneSpecs.map((_, index) => ({ index, input: [], belt: [], output: [], speed: 3.1 }));
  const queue = [];
  const placed = [];
  const processed = new Map();
  let turn = 0, sent = 0, frame = 0;
  for (; frame < count * 90 + 10000 && placed.length < count; frame++) {
    if (frame % 9600 === 0) {
      const end = Math.min(count, sent + batch);
      while (sent < end) queue.push(sent++);
    }
    while (queue.length) {
      const lane = leastLoaded(lanes, turn);
      if (!lane) break;
      lane.input.push(queue.shift());
      turn = (lane.index + 1) % lanes.length;
    }
    for (const lane of lanes) {
      if (lane.input.length && lane.belt.length < settings.factory.beltCapacity && !(lane.belt.at(-1)?.z < entryZ + separation)) {
        lane.belt.push({ id: lane.input.shift(), z: entryZ, stage: 0, elapsed: 0 });
      }
      advanceLane(lane, .05, () => {}, job => {
        lane.output.push(lane.belt.shift());
        processed.set(lane.index, (processed.get(lane.index) || 0) + 1);
        assert.equal(job.stage, 8);
      });
      assert.ok(lane.output.length <= settings.factory.outputCapacity);
      for (let i = 1; i < lane.belt.length; i++) assert.ok(lane.belt[i - 1].z - lane.belt[i].z >= separation - 1e-8);
    }
    // A expedição é propositalmente mais lenta que a esteira para exercer contrapressão.
    if (frame % 85 === 0) {
      const dock = lanes[(frame / 85) % 4].output;
      if (dock.length) placed.push(dock.shift().id);
    }
  }
  assert.equal(placed.length, count);
  assert.equal(new Set(placed).size, count);
  assert.equal(processed.size, 4);
  return frame * .05;
}

test('quatro linhas escoam 100 seguidores com buffers e separação', () => {
  simulateLanes(100);
});

test('mais de duas horas simuladas com rajadas, sem perda nem acúmulo permanente', () => {
  assert.ok(simulateLanes(1800, 120) > 7200);
});

test('pirâmide de quatro camadas, prioridade especial e FIFO dentro de cada faixa', () => {
  const slots = pyramidSlots(4, 0, 13, .2);
  assert.deepEqual([...new Set(slots.map(slot => slot.y))].map(y => slots.filter(slot => slot.y === y).length), [16, 9, 4, 1]);
  const gifts = [{ giftId: '1', points: 1 }, { giftId: '2', points: 300 }, { giftId: '3', points: 300 }];
  const specials = [{ giftId: '99', name: ' EPIC  Pianist ' }];
  assert.ok(isEpicGift(specials[0]));
  assert.ok(isEpicGift({ giftId: 99, name: 'Pianista' }, '99'));
  assert.equal(nextShow(specials, gifts).gift.giftId, '99');
  assert.equal(nextShow(specials, gifts).gift.giftId, '2');
  assert.equal(nextShow(specials, gifts).gift.giftId, '3');
  assert.equal(nextShow(specials, gifts).gift.giftId, '1');
});

test('os quatro quadrantes convergem para docas acessíveis sem atravessar plataformas', () => {
  assert.ok(separation * trackScale > 1);
  const quadrants = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  for (const [index, lane] of laneSpecs.entries()) {
    const dock = dockPoint(lane, 0);
    assert.deepEqual([Math.sign(dock.x), Math.sign(dock.z)], quadrants[index]);
    assert.ok(Math.abs(dock.z) < Math.abs(lane.z));
    const side = Math.sign(dock.z);
    const route = aisleRoute({ x: 0, z: -side * centerAisle }, dock, side, storage.map(pad => pad.x));
    assert.deepEqual(route.at(-1), { x: dock.x, z: side * centerAisle });
    const platformEdge = Math.max(...storage.map(pad => Math.abs(pad.x))) + padSize / 2;
    assert.ok(Math.abs(route[0].x) > platformEdge + .8);
    for (const slot of [-1, 1]) {
      const parked = dockTrack(lane, 1, -slot);
      for (let i = 0; i <= 100; i++) {
        const p = i / 100;
        const moving = dockTrack(lane, p, slot);
        const yaw = lane.turn * Math.PI / 2 * p * (2 - p);
        const a = [Math.sin(yaw), Math.cos(yaw)];
        const b = [a[1], -a[0]];
        const delta = [moving.x - parked.x, moving.z - parked.z];
        const dot = (u, v) => u[0] * v[0] + u[1] * v[1];
        const separatingAxis = [[1, 0], [0, 1], a, b].some(axis => {
          const radius = .5 * (Math.abs(axis[0]) + Math.abs(axis[1]) + Math.abs(dot(axis, a)) + Math.abs(dot(axis, b)));
          return Math.abs(dot(delta, axis)) >= radius;
        });
        assert.ok(separatingAxis, 'A caixa em movimento deve passar pela vaga ocupada');
      }
    }
  }
});
