import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createCrew, assistantPose } from '../web/crew.js';
import { createMixer } from '../public/audio-mix.js';
import { playlists } from '../web/music.js';
import { selectVideoFormat } from '../web/video.js';
import { musicVideos } from '../web/video-catalog.js';
import { voicePath, clipPath } from '../public/media-paths.js';
import { catalog, stories } from '../web/catalog.js';
import { viewport, readHud, saveHud } from '../web/panel.js';
import { validateSettings } from '../public/settings.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import demoFollowers from '../config/seguidores-teste.json' with { type: 'json' };
import { createSchedule, createSimulation } from '../web/simulation.js';
import { demo, label } from '../web/demo.js';
import { demo as hosted, label as original } from '../public/mode.js';
import { isStageGift } from '../public/donate-routines.js';
import { shortGiftShow } from '../public/show-clock.js';

test('HUD preferences merge across controls and survive storage errors', () => {
  let stored = '{';
  const storage = { getItem:()=>stored, setItem:(_,value)=>{ stored=value; } };
  assert.deepEqual(readHud(storage),{});
  saveHud({frameLimit:'120',mobile:true},storage);
  saveHud({ambient:false},storage);
  assert.deepEqual(readHud(storage),{frameLimit:'120',mobile:true,ambient:false});
  storage.setItem = () => { throw Error('Storage disabled'); };
  assert.doesNotThrow(()=>saveHud({tab:'play'},storage));
});

test('web keeps the server defaults and signage isolated', () => {
  assert.equal(hosted,null);
  assert.equal(original('EXPEDIÇÃO'),'EXPEDIÇÃO');
  assert.equal(label('EXPEDIÇÃO'),'SHIPPING');
  assert.equal(label('Chrono'),'Chrono');
});

test('web creates unique visitors and refreshes gift points without network identities', () => {
  const events = [];
  const random = () => .5;
  const sim = createSimulation(e=>events.push(e),random);
  for (let i=0;i<demoFollowers.length;i++) sim.follow();
  assert.equal(new Set(events.map(e=>e.user.id)).size,demoFollowers.length);
  assert.deepEqual(new Set(events.map(e=>e.user.name)),new Set(demoFollowers.map(entry=>'@'+entry.handle)));
  assert.ok(events.every(e=>e.user.live && !e.user.avatar && e.user.simulated));
  sim.rank();
  const before = events.at(-1).users;
  sim.gift('spark');
  const spark = events.at(-2);
  assert.equal(spark.gift.user.id,events[0].user.id);
  assert.ok(shortGiftShow(spark,isStageGift(spark.gift)));
  assert.equal(events.at(-1).users[0].points,before[0].points+25);
  sim.gift('disco');
  assert.ok(isStageGift(events.at(-2).gift));
  assert.equal(events.at(-2).gift.manualDance,false);
  sim.gift('disco',true);
  assert.equal(events.at(-2).gift.manualDance,true);
  sim.gift('epic');
  assert.ok(events.at(-2).epic);
  assert.equal(events.at(-1).users.length,5);
  assert.equal(events.at(-1).users[0].name,events.at(-2).gift.user.name);
  const fresh = createSimulation(e=>events.push(e),random);
  fresh.rank();
  assert.deepEqual(events.at(-1).users,before);
});

test('web comments always produce canned responses in Brazilian Portuguese', () => {
  const events = [];
  const sim = createSimulation(e=>events.push(e));
  sim.comment('   ');
  sim.comment('<img src=x> How do I pack a box?');
  assert.equal(events.length,1);
  assert.equal(events[0].kind,'chat');
  assert.match(events[0].reply,/seguidor/);
  assert.doesNotMatch(events[0].reply,/img/);
  sim.comment('Como embalo uma caixa?');
  assert.match(events.at(-1).reply,/seguidor/);
});

test('auto demo limits catch-up and stops producing on demand', () => {
  const log = [];
  const schedule = createSchedule(id=>log.push(id),()=>log.push('follow'),()=>0);
  schedule.update(90000,{busy:true,waiting:14});
  assert.deepEqual(log,[]);
  schedule.update(91000,{busy:false,waiting:0});
  assert.deepEqual(log,['follow','disco']);
  assert.equal(schedule.toggle(92000),false);
  schedule.update(200000,{busy:false,waiting:0});
  assert.equal(log.length,2);
  assert.equal(schedule.toggle(201000),true);
  schedule.update(211000,{busy:false,waiting:0});
  assert.deepEqual(log.slice(-2),['follow','spark']);
});

test('both immediate and queued manual dances are marked as manual', () => {
  const calls = [];
  const schedule = createSchedule((id,message,manual)=>calls.push([id,manual]),()=>{},()=>0);
  schedule.request(0,false,'disco');
  schedule.request(100,true,'shuffle');
  schedule.update(200,{busy:false,waiting:0});
  schedule.update(19000,{busy:false,waiting:0});
  assert.deepEqual(calls,[['disco',true],['shuffle',true],['disco',undefined]]);
});

test('auto demo covers all activities before repeating and avoids adjacent repeats', () => {
  const log = [];
  const schedule = createSchedule(id=>log.push(id),()=>{},()=>.999);
  for (let i=1;i<=12;i++) schedule.update(i*30000,{busy:false,waiting:14});
  assert.equal(new Set(log.slice(0,6)).size,6);
  assert.equal(new Set(log.slice(6)).size,6);
  assert.notEqual(log[5],log[6]);
});

test('manual actions take priority and never overwrite a queued scene', () => {
  const log = [];
  const schedule = createSchedule(id=>log.push(id),()=>{});
  for (const id of ['repair','thief','epic']) schedule.request(0,true,id);
  assert.equal(schedule.request(0,true,'chat'),-1);
  schedule.update(1,{busy:true});
  assert.deepEqual(log,[]);
  for (const t of [50,70,90,100]) schedule.update(t,{busy:false});
  assert.deepEqual(log,['repair','thief','epic']);
});

test('crew remembers completed jobs, responds in turn and drops stale replies', () => {
  const crew = createCrew();
  crew.notice('box',4,1);
  assert.equal(crew.take(5),undefined);
  const first = crew.take(6);
  assert.equal(first.actor,'bip');
  assert.match(first.reply,/primeira caixa/);
  crew.answered(first,9);
  assert.equal(crew.take(9.2),undefined);
  assert.equal(crew.take(9.5).actor,'chrono');
  crew.notice('box',25,5);
  assert.equal(crew.take(26),undefined);
  const counted = crew.take(37);
  assert.match(counted.reply,/5 caixas/);
  crew.answered(counted,40);
  assert.equal(crew.take(45),undefined);
  crew.notice('piano',65);
  crew.notice('box',66,9);
  assert.match(crew.take(68).reply,/piano/);
  crew.notice('dance',72);
  assert.equal(crew.take(110),undefined);
});

test('idle assistants turn gradually toward either side of the bench', () => {
  const robot = {id:'byte',group:{position:{x:0,z:0},rotation:{y:0}},
    head:{rotation:{}},limbs:[{arm:{rotation:{}}}]};
  const speaker = {group:{position:{x:2,z:1}}};
  assistantPose(robot,speaker,.016,2);
  assert.ok(robot.attention>0 && robot.attention<.1);
  speaker.group.position.x=-2;
  for(let i=0;i<60;i++) assistantPose(robot,speaker,1/60,2+i/60);
  assert.ok(robot.attention<-.7 && robot.attention>=-.82);
});

test('web music dips quickly for dialogue and recovers gradually', () => {
  const audio = {play(){this.onplaying();}};
  const mixer = createMixer({dynamicDuck:true,media:()=>audio});
  mixer.setPlaylists(playlists);
  const tick = n=>{for(let i=0;i<n;i++) mixer.update(.01,null,false);};
  tick(300);
  const full = audio.volume;
  mixer.setSpeaking(true);
  tick(15);
  assert.ok(audio.volume<full*.4 && audio.volume>0);
  mixer.setSpeaking(false);
  tick(15);
  assert.ok(audio.volume>full*.4 && audio.volume<full*.7);
  tick(200);
  assert.ok(audio.volume>full*.98);
});

test('enabling sound reuses the buffered music without resetting its source', () => {
  const url = playlists.background[0];
  let plays = 0;
  const audio = {
    muted:true,
    getAttribute:key=>key==='src' ? url : null,
    set src(value) { assert.fail('Unexpected reload of '+value); },
    play() { plays++; this.onplaying(); }
  };
  const mixer = createMixer({media:requested=>{
    assert.equal(requested,url);
    return audio;
  }});
  mixer.setPlaylists(playlists);
  assert.equal(audio.muted,false);
  mixer.setMuted(true);
  assert.equal(audio.muted,true);
  mixer.setMuted(false);
  assert.equal(plays,1);
});

test('web starts in landscape with a single camera and valid factory settings', () => {
  const values = demo.settings();
  assert.equal(values.graphics.width/values.graphics.height,16/9);
  assert.equal(values.general.fps,60);
  assert.equal(values.events.enabled,true);
  assert.equal(values.chat.ambientEnabled,true);
  assert.equal(values.graphics.antialias,true);
  assert.equal(values.graphics.ambientOcclusion,true);
  assert.equal(values.camera.split,'off');
  assert.equal(values.dialogue.ollamaScenes,false);
  assert.equal(demo.sound,false);
  assert.equal(demo.speechRate,1.4);
  assert.deepEqual(validateSettings(values).issues,[]);
});

test('video selection respects orientation and codec support', () => {
  const [rei,reboladinho,deuMatch] = musicVideos;
  const all = () => true;
  const h264Only = codec => codec.startsWith('avc1');
  assert.equal(selectVideoFormat(rei,false,all),rei.landscape);
  assert.equal(selectVideoFormat(rei,true,all),rei.portrait);
  assert.equal(selectVideoFormat(rei,false,h264Only),rei.portrait);
  assert.equal(selectVideoFormat(reboladinho,true,all),reboladinho.portrait);
  assert.equal(selectVideoFormat(reboladinho,false,all),reboladinho.landscape);
  assert.equal(selectVideoFormat(deuMatch,true,all),deuMatch.portrait);
  assert.equal(selectVideoFormat(deuMatch,true,h264Only),undefined);
  assert.equal(selectVideoFormat(deuMatch,false,h264Only),undefined);
});

test('static bundle only contains public assets, licensed dependencies and deferred video', t => {
  const cwd = mkdtempSync(join(tmpdir(),'chronobot-build-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const run = () => execFileSync(process.execPath,[resolve('scripts/build-web.mjs')],{cwd,stdio:'pipe',windowsHide:true});
  run();
  const out = join(cwd,'dist');
  const files = readdirSync(out,{recursive:true}).map(name=>name.replaceAll('\\','/'));
  const sourceVideos = musicVideos.flatMap(({id,landscape,portrait}) => [
    [id+'-landscape',landscape.file], ...(portrait ? [[id+'-portrait',portrait.file]] : [])
  ]);
  assert.equal(musicVideos.length,3);
  assert.deepEqual(files.sort(),[
    'manifest.webmanifest','sw.js','icon-192.png','404.html','robots.txt','sitemap.xml','favicon.png','apple-touch-icon.png','icon-512.png','chronobot.jpg',
    '_headers','index.html','start.js','factory.js','demo.css','style.css',
    'LICENSE.txt','MEDIA-RIGHTS.txt','three-LICENSE.txt','fonts','fonts/OFL-Barlow.txt','fonts/BarlowSemiCondensed-ExtraBold.ttf',
    'music','music/background','music/donations','music/1.mp3','music/background/background.mp3',
    ...['bubblegum_electropop','default','kawaii_pop','pop','sertanejo'].map(track=>'music/donations/'+track+'.mp3'),
    'videoclipes',
    ...sourceVideos.flatMap(([id,file]) => Array.from({
      length:Math.ceil(statSync(join('public/videoclipes',file)).size/(16*1024*1024))
    },(_,i)=>'videoclipes/'+id+'-'+i+'.bin'))
  ].sort());
  for (const [id,source] of sourceVideos) {
    const bytes = readFileSync(join('public/videoclipes',source));
    let offset = 0;
    for (const name of files.filter(n=>n.startsWith('videoclipes/'+id+'-'))) {
      const part = readFileSync(join(out,name));
      assert.ok(part.equals(bytes.subarray(offset,offset+part.length)));
      offset += part.length;
    }
    assert.equal(offset,bytes.length);
  }
  const html = readFileSync(join(out,'index.html'),'utf8');
  assert.match(html,/<html lang="en">/);
  assert.match(html,/<dialog id="crew"/);
  const manifest = JSON.parse(readFileSync(join(out,'manifest.webmanifest'),'utf8'));
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.start_url,'/');
  for (const icon of manifest.icons) assert.ok(files.includes(icon.src.slice(1)));
  const worker = readFileSync(join(out,'sw.js'),'utf8');
  for (const name of files.filter(name=>/\.(mp3|bin)$/.test(name))) assert.ok(worker.includes('/'+name));
  assert.match(html,/data-tab="dances"/);
  assert.match(html,/<p id="caption" lang="pt-BR"/);
  assert.doesNotMatch(html,/id="speechLanguage"/);
  assert.match(html,/<audio id="backgroundMusic" preload="auto" muted/);
  assert.ok(html.includes('src="'+playlists.background[0]+'"'));
  assert.match(html,/id="cinema" aria-label="Cinema mode"/);
  assert.match(html,/<option value="60" selected>60 FPS/);
  assert.match(html,/<option value="120">120 FPS/);
  assert.match(html,/<video [^>]+preload="none"/);
  assert.match(html,/<select id="clipChoice"/);
  assert.doesNotMatch(html,/<video [^>]*src=|<(?:script|img|link) [^>]*(?:src|href)="https?:\/\/(?!chronobot\.luizbizzio\.com\/)/);
  const base = 'https://chronobot.luizbizzio.com/';
  assert.ok(html.includes('rel="canonical" href="'+base+'"'));
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
  assert.ok(schema['@graph'].every(item=>item.url===base));
  assert.ok(readFileSync(join(out,'robots.txt'),'utf8').includes('Sitemap: '+base+'sitemap.xml'));
  assert.ok(readFileSync(join(out,'sitemap.xml'),'utf8').includes('<loc>'+base+'</loc>'));
  assert.match(readFileSync(join(out,'_headers'),'utf8'),/connect-src 'self'; media-src 'self' blob:/);
  for (const name of files) assert.ok(statSync(join(out,name)).size<=25*1024*1024);
  writeFileSync(join(out,'.env'),'placeholder');
  assert.throws(run,/Unexpected file/);
});

test('media paths only allow local voice routes and individual video filenames', () => {
  for (const path of ['voice/render/1','ambient-voice/12.wav','actor-voice/bip/2.wav','audience-voice/6.wav',
    'scene-voice/hideBox/1?actor=bip&variant=0','farewell-voice/intro/chrono.wav','escape-voice/yes.wav?actor=mimi',
    'gift-voice/12345678-1234-1234-1234-123456789abc?actor=byte']) {
    assert.equal(voicePath('/api/'+path),'/api/'+path);
  }
  for (const input of ['https://example.com','//example.com','/api/operator','/api/voice/render/../1',
    '/api/actor-voice/%2f/2.wav','/api/scene-voice/oil/0?actor=bolt&extra=1',null]) {
    assert.equal(voicePath(input),null);
  }
  assert.equal(clipPath('Edição #1.mp4'),'/videoclipes/Edi%C3%A7%C3%A3o%20%231.mp4');
  for (const file of ['folder/movie.mp4','file.html','..\\movie.mp4',null]) assert.equal(clipPath(file),null);
});

test('both layouts preserve viewport aspect across rotation and high resolution', () => {
  for (const [w,h] of [[390,844],[844,390],[320,568],[1920,1080],[3840,2160]]) {
    const {width,height} = viewport(w,h,1);
    assert.ok(Math.abs(width/height-w/h)<.003);
    assert.deepEqual([width,height],[w,h]);
  }
});

test('web uses physical display pixels and keeps quality modes distinct', () => {
  assert.deepEqual(viewport(390,844,1,3),{width:1170,height:2532});
  assert.deepEqual(viewport(2048,1280,1,1.25),{width:2560,height:1600});
  assert.deepEqual(viewport(1920,1080,1,2),{width:3840,height:2160});
  assert.deepEqual(viewport(1920,1080,1.5,1),{width:2880,height:1620});
  assert.deepEqual(viewport(1920,1080,.65,1),{width:1248,height:702});
  assert.deepEqual(viewport(7680,4320,1,1),{width:3840,height:2160});
  assert.deepEqual(viewport(2160,3840,1.5,2),{width:2160,height:3840});
});

test('all scenes and dances have distinct controls even for shared names', () => {
  const options = Object.values(catalog).flat();
  assert.equal(new Set(options.map(x=>x.type+':'+x.id)).size,options.length);
  assert.ok(options.every(x=>x.title));
  assert.ok(catalog.Stories.every(x=>stories[x.id].length>1));
  assert.equal(catalog.Stories.length,37);
  assert.equal(catalog.Dances.length,26);
});
