import test from 'node:test';
import assert from 'node:assert/strict';
import { songRoutine, isStageGift, danceShotIndex, trackPose } from '../public/donate-routines.js';

test('as seis faixas de doação têm figurinos e sequências diferentes', () => {
  const files=['sertanejo.wav','kawaii_pop.wav','pop.wav','bubblegum_electropop.wav','default.wav','1.wav'];
  const songs=files.map(file=>songRoutine('/music/'+file));
  assert.equal(new Set(songs.map(song=>song.style)).size,6);
  assert.equal(new Set(songs.map(song=>JSON.stringify(song.sections))).size,6);
  assert.equal(songRoutine('/music/kawaii%20pop.wav').style,'kawaii');
});

test('o palco exige presente unitário acima de 400 e o show tem três posições', () => {
  assert.equal(isStageGift({points:400,count:1}),false);
  assert.equal(isStageGift({points:401,count:1}),true);
  assert.equal(isStageGift({points:500,count:10}),false);
  assert.deepEqual([0,12,24,36].map(time=>danceShotIndex(time,36)),[0,1,2,2]);
});

test('coreografias atravessam as quatro seções com poses válidas e encerram sem oscilação', () => {
  const joint=()=>({rotation:{x:0,y:0,z:0},position:{x:0,y:0,z:0}});
  const limb=()=>({arm:joint(),elbow:joint(),leg:joint(),knee:joint()});
  const robot={body:joint(),head:joint(),limbs:[limb(),limb()]};
  for (const file of ['sertanejo','kawaii_pop','pop','bubblegum_electropop','default','1']) {
    const song=songRoutine(file+'.wav');
    const sections=new Set(), poses=new Set();
    for (let frame=0;frame<36*30;frame++) {
      const time=frame/30;
      sections.add(trackPose(robot,song,time,time,36,5).section);
      const pose=[robot.body.rotation.y,robot.limbs[0].arm.rotation.x,robot.limbs[0].knee.rotation.x];
      assert.ok(pose.every(Number.isFinite),file);
      poses.add(pose.map(value=>value.toFixed(2)).join(','));
    }
    assert.equal(sections.size,4,file);
    assert.ok(poses.size>100,file);
    trackPose(robot,song,35.9,35.9,36,5);
    const ending=robot.body.position.y;
    trackPose(robot,song,36,36,36,5);
    assert.equal(robot.body.position.y,ending,file);
  }
});
