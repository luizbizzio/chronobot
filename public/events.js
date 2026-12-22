import * as THREE from '/vendor/three.module.js';
import { buildRobot, cube, vec } from './factory.js';
import { demo } from './mode.js';
import { settings } from './settings.js';
import { alternateScripts, scenes, specialScenes } from './chaos-catalog.js';
import { chooseScene, seededRandom } from './event-policy.js';
import { dance, resetPose, setFace } from './show.js';
import { playGiftChime } from './speech.js';
import { createNavigation } from './navigation.js';
import { actorLine, LineRotation } from './actor-lines.js';
import { walkCycle } from './robot-motion.js';

const clamp = n => Math.min(1, Math.max(0, n));
const ease = n => { const p = clamp(n); return p * p * (3 - 2 * p); };
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const spots = [[-12.3,-4.4],[12.3,-4.4],[-11.7,5],[7.3,5],[13.6,3.75],[-12.3,-5.5],[11.5,4.9]];
const gestures = { argue:'>:(', laugh:'>_<', kiss:'UwU', pet:'^_^', throw:'O_O', kick:'>:(',
  sing:':D', hug:'^_^', stare:'-_-', sleep:'-_-', wake:'O_O', love:'UwU', flower:'^_^',
  scare:'O_O', lift:'>_<', cheer:':D', sit:'T_T', blink:'-_-', hat:':P', box:'?_?', tower:':)',
  machine:'-_-', chase:'>:(', trip:'>_<', camera:':P', balance:'?_?', parcel:'?_?', tool:'>:(' };

export function createEvents(scene, workers, { onLine, improvise }) {
  const navigation = createNavigation(scene);
  const thief = buildRobot(scene, 'thief');
  thief.group.scale.setScalar(thief.profile.size);
  thief.group.visible = false;
  const boss = buildRobot(scene,'boss');
  boss.group.scale.setScalar(boss.profile.size*.83);
  boss.group.position.set(16,0,-4);
  boss.group.visible = false;
  const clipboard=boss.limbs[1].elbow;
  cube(clipboard,new THREE.MeshBasicMaterial({color:'#846344'}),0,-.39,.2,.35,.47,.054);
  cube(clipboard,new THREE.MeshBasicMaterial({color:'#fff4d4'}),0,-.39,.233,.28,.38,.013);
  const robots = [...workers, thief, boss];
  const actors = Object.fromEntries(robots.map(robot => [robot.id, robot]));
  const played = new Map(), rested = new Map(), history = [];
  const relationshipChanges = new Map();
  const recentPartners = new Map();
  function relation(a,b) {
    const key = a.id + ':' + b.id;
    return Math.min(1,Math.max(-1,(settings.robots.relationships[key] ?? 0)+(relationshipChanges.get(key) ?? 0)));
  }
  const seed = settings.events.seed || crypto.getRandomValues(new Uint32Array(1))[0];
  const random = seededRandom(seed);
  const lineRotation = new LineRotation(random);
  let current = null, pending = null, next = 7, followAt = -Infinity, activityAt = -Infinity, now = 0;
  let completed = 0, interrupted = 0, last = null;
  const world = vec(), local = vec(), target = vec(), beamEnd = vec(), previousPosition=vec();
  const up = vec(0,1,0);

  const prop = (color, width, height, depth) => {
    const object = cube(scene, new THREE.MeshBasicMaterial({ color }), 0,0,0,width,height,depth);
    object.visible = false;
    return object;
  };
  const boxes = [prop('#d4a061',1.16,.88,1.05), prop('#bd8549',1.03,.84,.98), prop('#e6b778',.95,.74,.92)];
  const tape = cube(boxes[0], new THREE.MeshBasicMaterial({color:'#fff1b4'}), 0,.51,0,.22,.025,1.025);
  tape.rotation.y = 0;
  const puddle = prop('#211e29',1,.013,1);
  const drop = prop('#392e3a',.12,.16,.12);
  const handle = prop('#72c5db',.061,1.4,.061);
  cube(handle, new THREE.MeshBasicMaterial({color:'#ef9a54'}), 0,-.49,0,5,.11,4);
  const heart = prop('#ff568d',.26,.26,.14);
  for (const sign of [-1,1]) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(.5,8,6), heart.material);
    lobe.position.set(sign * .32,.3,0);
    lobe.scale.z = .85;
    heart.add(lobe);
  }
  const hat = prop('#fcda67',.62,.22,.62);
  const pedestal = prop('#536776',.79,1.62,.57);
  cube(pedestal,new THREE.MeshBasicMaterial({color:'#5df0d2'}),0,.35,-.5,.7,.19,.07);
  const flower = prop('#6fc65c',.047,.51,.047);
  const petals = new THREE.MeshBasicMaterial({color:'#ff87b2'});
  for (let i=0;i<5;i++) {
    const angle = i*Math.PI*2/5;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(.055,8,6),petals);
    petal.position.set(Math.cos(angle)*.078/.047,(.24+Math.sin(angle)*.078)/.51,0);
    petal.scale.set(1/.047,1/.51,1/.047);
    flower.add(petal);
  }
  const toy = prop('#54f4ff',.23,.19,.38);
  const ray = prop('#aefcff',.072,1,.072);
  const belt = prop('#233842',3.1,.53,.96);
  const slats = Array.from({length:10}, () => prop('#a0aeba',.075,.038,.88));
  const props = [...boxes,puddle,drop,handle,heart,hat,pedestal,flower,toy,ray,belt,...slats];
  const featuredProps = {
    throw:boxes[0], scare:boxes[0], box:boxes[0], balance:boxes[0], lift:boxes[0], tower:boxes[2],
    disguise:boxes[0], hideBox:boxes[0], thief:boxes[0], oil:puddle, flower, kiss:heart, love:heart
  };
  const hideProps = () => { for (const object of props) object.visible = false; };
  function place(object, x, y, z) { object.visible = true; object.position.set(x,y,z); }
  function move(member, to, t, face, from=member.home) {
    const { robot, yaw } = member;
    const progress=clamp(t);
    if(member.travelTo!==to){member.travelTo=to;member.travelYaw=robot.group.rotation.y;}
    const journey=THREE.MathUtils.smootherstep(clamp((progress-.15)/.85),0,1);
    world.lerpVectors(from,to,journey);
    position(robot, world);
    const heading = yawTo(from,to);
    const desired=heading-member.parentYaw;
    const delta=Math.atan2(Math.sin(desired-member.travelYaw),Math.cos(desired-member.travelYaw));
    robot.group.rotation.y = from.distanceToSquared(to) < .001 ? yaw :
      member.travelYaw+delta*THREE.MathUtils.smootherstep(progress,0,.15);
    robot.state = 'WALKING';
    const distance = from.distanceTo(to) * journey;
    const contact = Math.min(1, progress * 7, (1 - progress) * 7);
    walkCycle(robot,distance,contact);
  }
  function position(robot, point) {
    if (!robot.group.visible || navigation.clear(robot.group.getWorldPosition(previousPosition),point)) {
      robot.group.position.copy(robot.group.parent.worldToLocal(local.copy(point)));
    }
  }
  const getPosition = robot => robot.group.getWorldPosition(vec());
  function membersFor(id, env, forced) {
    const scene = scenes[id];
    const canUse = robot => (robot.id !== 'chrono' || env.stackerSafe) &&
      (forced || (rested.get(robot.id) ?? 0) <= now && env.available(robot));
    if (Array.isArray(scene.actors)) {
      const group = scene.actors.map(id => actors[id]);
      return group.every(canUse) ? group : null;
    }
    const pool = workers.filter(robot => robot.id !== 'chrono' && canUse(robot));
    const candidates = [];
    for (const a of pool) {
      const weight = scene.action === 'argue' || scene.action === 'kick' ? a.profile.temper + .15 : a.profile.social + a.profile.mischief + .2;
      if (scene.actors === 1) { candidates.push({ group:[a], score:weight * random() }); continue; }
      const near = pool.filter(b => b !== a && getPosition(a).distanceTo(getPosition(b)) < 13 &&
        (scene.action !== 'kiss' && scene.action !== 'pet' || relation(a,b) >= .5 && relation(b,a) >= .5));
      if (near.length < scene.actors - 1) continue;
      for (const b of near) {
        const c = scene.actors === 3 ? near.find(item => item !== b) : null;
        const group = c ? [a,b,c] : [a,b];
        const affinityWeight = scene.action === 'argue' ? -.6 : .6;
        const familiar = recentPartners.get(a.id) === b.id || recentPartners.get(b.id) === a.id;
        const variety = demo && familiar && !forced ? .4 : 1;
        candidates.push({ group, score:random() * variety * Math.max(.1,weight + affinityWeight * relation(a,b)) });
      }
    }
    candidates.sort((a,b) => b.score - a.score);
    return candidates.find(candidate => staging(candidate.group))?.group;
  }
  function staging(group) {
    const homes = group.map(getPosition);
    if (group.length === 1) return homes;
    const order = homes.map((_,i)=>i).sort((a,b)=>homes[a].x-homes[b].x || homes[a].z-homes[b].z);
    const options = spots.map(([baseX,baseZ]) => {
      const x=baseX+(random()-.5)*.6, z=baseZ+(random()-.5)*.6;
      const points = [];
      for (const [slot,i] of order.entries()) {
        points[i] = vec(x+(slot-(homes.length-1)/2)*1.62,0,z+(slot===2?.85:0));
      }
      return points;
    });
    options.sort((a,b) => distance(a) - distance(b));
    function distance(points) { return points.reduce((sum,p,i) => sum + p.distanceToSquared(homes[i]),0); }
    const valid=options.filter(points => points.every((p,i) => p.distanceTo(homes[i]) < 12 && navigation.clear(homes[i],p)) &&
      separated(homes,points));
    return valid[Math.floor(random()**1.5*Math.min(3,valid.length))];
  }

  function separated(homes,points) {
    for (let i=0;i<homes.length;i++) for (let j=i+1;j<homes.length;j++) {
      const x = homes[i].x-homes[j].x, z = homes[i].z-homes[j].z;
      const dx = points[i].x-points[j].x-x, dz = points[i].z-points[j].z-z;
      const motion = dx*dx+dz*dz;
      const p = motion ? clamp(-(x*dx+z*dz)/motion) : 0;
      if ((x+p*dx)**2+(z+p*dz)**2 < 1.18**2) return false;
    }
    return true;
  }
  function start(id, group, request) {
    const definition = scenes[id], special = specialScenes.includes(id);
    if (id==='disguise' && request?.pollId) group=[...group,boss];
    const destinations = id==='inspection' ? [vec(13,0,-4)]
      : id==='hideBox' ? [getPosition(group[0]),vec(14.5,0,.55)]
      : id==='disguise' && request?.pollId ? [getPosition(group[0]),getPosition(group[1]),vec(15.2,0,2.15)]
      : ['thief','disguise'].includes(id) ? group.map(getPosition) : staging(group);
    if (!destinations) return false;
    const members = group.map((robot,i) => {
      const parentYaw = robot.group.parent.rotation.y;
      const home = getPosition(robot);
      return { robot, home, yaw:robot.group.rotation.y, parentYaw, destination:destinations[i] };
    });
    const travelSeconds = Math.max(...members.map(member =>
      member.home.distanceTo(member.destination) / (member.robot.profile.speed * 4)));
    const duration = Math.min(settings.events.maxDurationSeconds, Math.max(
      (special ? 13 : group.length > 1 ? 11 : 8) * (.83 + random() * .39),5.5+travelSeconds*2));
    const approach = id === 'oil' ? .5 : Math.min(.42, Math.max(.18, travelSeconds / duration));
    const returnAt = 1-Math.min(.29,Math.max(.17,travelSeconds/duration));
    const scripts = alternateScripts[id] || [];
    const script = lineRotation.pick('scene:' + id, scripts.length + 1);
    const scene = { id, definition, members, duration, time:0, variant:random(), beat:-1,
      close:Boolean(request?.pollId) || random() < settings.events.closeUps, pollId:request?.pollId,
      turn:0, actors:group, frames:group, priority:special ? settings.events.rarePriority : settings.events.socialPriority,
      lines:script ? scripts[script - 1] : definition.lines, script,
      speak:settings.dialogue.robotsEnabled && (Boolean(request?.pollId) || random() < settings.dialogue.spontaneousFrequency),
      approach, returnAt, previousYaw:group.map(robot=>robot.group.rotation.y) };
    if (demo && id === 'thief') scene.observers = [actors.bip,actors.byte];
    current = scene;
    if (group.includes(boss)) boss.group.visible=true;
    for (const member of members) member.robot.state = special ? 'SPECIAL_EVENT' : 'INTERACTING';
    if (scene.speak && !scene.pollId && group.length > 1 && !special && settings.dialogue.ollamaScenes && random() < .23) {
      scene.abort = new AbortController();
      void improvise(id, group.map(robot => robot.id), scene.abort.signal).then(result => {
        if (current === scene && !scene.turn && result?.lines?.length) {
          scene.lines = result.lines;
          scene.audioUrls = result.audioUrls;
        }
      }).catch(() => {});
    }
    return true;
  }
  function finish(cancelled) {
    if (!current) return;
    const ended = current;
    current = null;
    ended.abort?.abort();
    if (ended.observers) {
      for (const robot of ended.observers) {
        resetPose(robot);
        setFace(robot,null);
        robot.state = 'IDLE';
      }
    }
    for (const member of ended.members) {
      member.robot.group.position.copy(member.robot.group.parent.worldToLocal(local.copy(member.home)));
      member.robot.group.rotation.y = member.yaw;
      resetPose(member.robot);
      setFace(member.robot,null);
      member.robot.state = 'IDLE';
      rested.set(member.robot.id, now + settings.events.actorCooldown);
    }
    thief.group.visible = false;
    boss.group.visible = false;
    hideProps();
    played.set(ended.id, now);
    history.push(ended.id);
    if (history.length > 16) history.shift();
    last = ended.id;
    if (cancelled) interrupted++; else completed++;
    if (!cancelled && ended.actors.length === 2 && !specialScenes.includes(ended.id)) {
      const [a,b] = ended.actors;
      if (demo) {
        recentPartners.set(a.id,b.id);
        recentPartners.set(b.id,a.id);
      }
      const delta = ['argue','kick','hat'].includes(ended.definition.action) ? -.06 : .035;
      for (const key of [a.id+':'+b.id,b.id+':'+a.id]) {
        relationshipChanges.set(key,Math.min(.3,Math.max(-.3,(relationshipChanges.get(key) ?? 0)+delta)));
      }
    }
    const interval = settings.events.intervalSeconds * (settings.events.chaos ? .45 : 1);
    next = now + interval * (.45 + random() * 1.13);
    if (!cancelled && settings.events.enabled && ended.id === 'laugh' && random() < .32 && !pending) {
      const after = now + Math.max(4,settings.events.actorCooldown);
      pending = { id:'argument', group:ended.actors, after, expires:after+17, forced:false };
    }
  }
  function facePair(m, n) {
    m.robot.group.rotation.y = yawTo(m.destination,n.destination) - m.parentYaw;
  }
  function poseSocial(s, p, camera) {
    const { members, definition } = s;
    const [m,n] = members, a = m.robot, b = n?.robot, action = definition.action;
    for (const actor of members) {
      const partner = members.find(item => item !== actor);
      if (p < s.approach && actor.home.distanceToSquared(actor.destination) > .04) {
        move(actor, actor.destination, p/s.approach, actor.destination);
      } else if (p >= s.returnAt && actor.home.distanceToSquared(actor.destination) > .04) {
        move(actor,actor.home,(p-s.returnAt)/(1-s.returnAt),actor.home,actor.destination);
      } else if (partner) facePair(actor,partner);
    }
    if (p < s.approach || p >= s.returnAt) {
      for (const {robot} of members) setFace(robot,null);
      return;
    }
    const q = clamp((p-s.approach)/(s.returnAt-s.approach));
    const wave = Math.sin(q * (15.5+s.variant*7) + s.variant * 6), bounce = Math.abs(wave);
    const [l,r] = a.limbs;
    const x = m.destination.x, z = m.destination.z;
    const forwardX = Math.sin(a.group.rotation.y + m.parentYaw), forwardZ = Math.cos(a.group.rotation.y + m.parentYaw);
    const reach = ease(q*3);
    let expressionA=gestures[action] || ':D';
    let expressionB=action === 'kiss' || action === 'love' ? '>_<' : action === 'laugh' ? ':D' : '?_?';
    switch (action) {
      case 'argue': case 'tool': case 'parcel': {
        const exchange = Math.sin(q*Math.PI*3);
        r.arm.rotation.x = -.63 - Math.max(0,exchange)*1.18;
        l.arm.rotation.x = -.54 + wave*.26;
        b.limbs[0].arm.rotation.x = -.34 + Math.min(0,exchange)*1.03;
        b.limbs[0].elbow.rotation.x = -.38 + Math.min(0,exchange)*.9;
        a.head.rotation.z = wave*.15;
        b.head.rotation.z = -.18*exchange;
        expressionB=q < .75 ? '>:(' : 'UwU';
        if (action === 'tool') {
          place(handle,(x+n.destination.x)/2,1.05,(z+n.destination.z)/2);
          handle.rotation.z = wave*.51;
        }
        if (q > .82) expressionB=dance(b,s.time,{name:'chicken',tier:1,variant:s.variant},false);
        break;
      }
      case 'kiss': case 'pet': case 'love': case 'flower': case 'hug': {
        const offer=ease((q-.09)/.3)*(1-ease((q-.78)/.22));
        const answer=ease((q-.46)/.21)*(1-ease((q-.84)/.16));
        r.arm.rotation.x = -.26-offer*(1.19+bounce*.16);
        r.elbow.rotation.x = -.24-offer*.61;
        l.arm.rotation.x = action === 'hug' || action === 'kiss' ? -.26-1.1*offer : -.35;
        a.body.rotation.x = offer*.23;
        a.head.rotation.x = -offer*.17;
        if (b) {
          b.body.rotation.x = action === 'kiss' ? answer*.24 : -answer*.11;
          b.head.rotation.z = -answer*.23;
          b.limbs[0].arm.rotation.x -= answer*(action==='flower' ? .87 : .33);
          expressionB=q<.44 ? '?_?' : q<.77 ? 'UwU' : '^_^';
        }
        if (action === 'kiss' || action === 'love') {
          if (q>.28 && q<.91) {
            const rise=ease((q-.28)/.63);
            place(heart,x+forwardX*.7,1.87+rise*.83,z+forwardZ*.7);
            heart.rotation.z=.78+wave*.12;
            heart.scale.set(.26,.26,.14).multiplyScalar(.65+offer*.75);
          }
        }
        if (action === 'flower') place(flower,x+forwardX*(.48+offer*.4),.77+offer*.36,z+forwardZ*(.48+offer*.4));
        if (action === 'hug') {
          place(pedestal,x+forwardX*.94,.81,z+forwardZ*.94);
          pedestal.rotation.y = a.group.rotation.y + m.parentYaw;
        }
        break;
      }
      case 'throw': case 'kick': case 'laugh': case 'trip': case 'scare':
        if (s.beat < 1 && q > (action==='throw' ? .67 : .38)) { s.beat = 1; playGiftChime('slip'); }
        if (action === 'throw') {
          const windup=ease(q/.29);
          const flight=clamp((q-.29)/.38);
          const catchBox=ease((q-.67)/.14);
          const along=.27+.46*flight;
          const arc=Math.sin(Math.PI*flight);
          const cameraSide=z>0 ? -1 : 1;
          place(boxes[0],x+(n.destination.x-x)*along,.66+windup*.29+arc*.55-catchBox*.24,
            z+(n.destination.z-z)*along+cameraSide*arc*.58);
          boxes[0].rotation.z=flight*Math.PI*2;
          r.arm.rotation.x=-windup*(1.48-1.05*flight);
          r.elbow.rotation.x=-windup*(1.16-.96*flight);
          a.body.rotation.y=-windup*.29+flight*.48;
          b.head.rotation.x=-Math.sin(Math.PI*flight)*.41;
          b.limbs[0].arm.rotation.x=b.limbs[1].arm.rotation.x=-ease((flight-.28)*2.1)*(1.5-catchBox*.56);
          b.body.position.y=-catchBox*.13;
          expressionB=q>.67 ? ':D' : 'O_O';
        } else if (action === 'kick') {
          const windup=ease(q/.29)*(1-ease((q-.29)/.17));
          const strike=ease((q-.29)/.17)*(1-ease((q-.50)/.24));
          r.leg.rotation.x=.53*windup-1.09*strike;
          r.knee.rotation.x=.7*windup+.17*strike;
          a.body.rotation.x=.17*windup-.29*strike;
          a.body.rotation.z=.15*strike;
          l.arm.rotation.x=-.68*strike;
        } else {
          const flinch=ease((q-.29)/.14)*(1-ease((q-.59)/.30));
          const stumble=action==='trip' || action==='laugh';
          a.body.rotation.z = flinch*(stumble ? .73 : -.22);
          a.body.rotation.x=flinch*(stumble ? .33 : -.28);
          a.body.position.y=-flinch*(stumble ? .15 : .055);
          l.arm.rotation.z=-flinch*.87; r.arm.rotation.z=flinch*.81;
          l.knee.rotation.x=flinch*.43;
          r.leg.rotation.x=-flinch*.57;
          if (action === 'scare') place(boxes[0],x+forwardX*1.18,.43,z+forwardZ*1.18);
        }
        if (b && q > .45 && action !== 'throw') {
          const reaction=ease((q-.45)*12)*(1-ease((q-.79)*5));
          b.body.rotation.x = action === 'laugh' ? wave*.28*reaction : -.58*reaction;
          b.body.position.y = (action === 'laugh' ? bounce*.14 : -.29)*reaction;
          b.limbs[0].arm.rotation.x = -1.58*reaction;
          expressionB=action === 'laugh' ? ':D' : 'T_T';
        }
        break;
      case 'sing': case 'sit': case 'sleep': case 'wake':
        for (const [i,{robot}] of members.entries()) {
          const settle=ease(q/.27)*(1-ease((q-(action==='wake' ? .48 : .78))/.22));
          if (action === 'wake' && i === 1) {
            const tap=Math.sin(clamp((q-.36)/.27)*Math.PI);
            robot.limbs[0].arm.rotation.x=-1.58*tap;
            robot.limbs[0].elbow.rotation.x=-.71*tap;
            robot.head.rotation.z=.23*tap;
            continue;
          }
          robot.body.position.y=-.27*settle;
          robot.head.rotation.x=action==='sleep' ? .59*settle : wave*.19*settle;
          for (const {leg,arm,knee} of robot.limbs) {
            leg.rotation.x=-.77*settle;
            knee.rotation.x=1.13*settle;
            arm.rotation.x=(-.41+wave*.26)*settle;
          }
          if (action === 'sing') {
            const mood=(q<.27 || q>.65) ? ':D' : 'O_O';
            if (!i) expressionA=mood;
            else if (i===1) expressionB=mood;
            else setFace(robot,mood);
          }
        }
        if (action === 'sing' && s.beat < 0) { s.beat = 0; playGiftChime('chorus'); }
        break;
      case 'dance': case 'teach': case 'machine': case 'cheer': {
        const routine={name:{dance:'banana',teach:'chicken',machine:'printer',cheer:'victory'}[action],tier:1,variant:s.variant};
        const tempo=action==='machine' ? .72 : 1;
        if (q>.15 && q<.84) expressionA=dance(a,s.time*tempo,routine,false);
        else {
          r.arm.rotation.x=-.86*ease(q*5);
          a.head.rotation.z=.18*(q<.15 ? -1 : 1);
        }
        if (b && action==='teach') {
          if (q>.46 && q<.85) expressionB=dance(b,s.time-.42,{...routine,variant:-s.variant},false);
          else b.head.rotation.z=-.21*ease(q*4);
        }
        break;
      }
      case 'hat': {
        const take=ease((q-.12)/.26);
        const pull=ease((q-.40)/.29);
        r.arm.rotation.x=-.21-1.6*take+pull*.67;
        r.elbow.rotation.x=-.33-pull*.69;
        place(hat,n.destination.x+(x-n.destination.x)*pull,2.39+Math.sin(pull*Math.PI)*.35,n.destination.z+(z-n.destination.z)*pull);
        b.head.rotation.x=-.29*take*(1-pull);
        b.head.rotation.z=.22*pull;
        expressionB=q<.40 ? '?_?' : '>:(';
        break;
      }
      case 'box': case 'balance': case 'lift': case 'tower':
        place(boxes[0],x+forwardX*(action === 'balance' ? .06 : 1.1),
          action === 'balance' ? 2.72 : .44+(action === 'lift' ? bounce*.22 : 0),
          z+forwardZ*(action === 'balance' ? .06 : 1.1));
        boxes[0].rotation.z = action === 'balance' ? wave*.25 : 0;
        if (action === 'lift') boxes[0].scale.set(1.6,1.24,1.5);
        if (action === 'tower') {
          place(boxes[1],boxes[0].position.x,1.26,boxes[0].position.z);
          if (q>.4) place(boxes[2],boxes[0].position.x,2.04+(1-reach)*.38,boxes[0].position.z);
        }
        a.head.rotation.x = action === 'balance' ? -.29 : .24;
        r.arm.rotation.x = -1.1-wave*.28; l.arm.rotation.x = -1.1+wave*.28;
        break;
      case 'chase':
        for (const [i,actor] of members.entries()) {
          const progress=clamp(q-i*.09);
          const sprint=Math.sin(progress*Math.PI)**2;
          target.copy(actor.destination);
          target.z += Math.sin(progress*Math.PI*2)*.86;
          position(actor.robot,target);
          walkCycle(actor.robot,progress*4,sprint,{hurry:true});
          actor.robot.group.rotation.y=(Math.cos(progress*Math.PI*2)>0 ? 0 : Math.PI)-actor.parentYaw;
          actor.robot.state='WALKING';
        }
        break;
      case 'camera':
        a.group.rotation.y = yawTo(m.destination,camera.position)-m.parentYaw;
        a.head.rotation.z = wave*.12; break;
      case 'stare': a.head.rotation.y = .74; a.head.rotation.x = -.14; break;
      case 'blink': if (q>.8) { expressionA='O_O'; expressionB=':P'; } break;
    }
    setFace(a,expressionA);
    if (b) setFace(b,expressionB);
  }

  function reactToSpeech(s, speaker, dt) {
    for (const member of s.members) {
      const {robot}=member;
      const active=speaker && robot.state!=='WALKING';
      const speaking=active && speaker===robot;
      member.reaction=(member.reaction ?? 0)+((active ? 1 : 0)-(member.reaction ?? 0))*(1-Math.exp(-dt*7));
      member.reactionTime=(member.reactionTime ?? 0)+dt;
      if (speaking && !member.wasSpeaking) member.reactionTime=0;
      member.wasSpeaking=speaking;
      const amount=member.reaction;
      const phase=member.reactionTime;
      if (speaking) {
          const gesture=Math.sin(phase*4.6)**2*amount;
          robot.body.rotation.x+=.082*gesture;
          robot.head.rotation.z+=Math.sin(phase*3.8)*.13*amount;
          robot.limbs[1].elbow.rotation.x-=gesture*.42;
      } else {
          const nod = demo ? Math.sin(phase*(3.2+robot.profile.energy*1.6)+robot.profile.temper) : Math.sin(phase*4.2);
          robot.head.rotation.x+=nod*.085*amount;
        if (active) {
          speaker.group.getWorldPosition(target);
          robot.group.getWorldPosition(world);
          const turn=yawTo(world,target)-robot.group.rotation.y-member.parentYaw;
          robot.head.rotation.y+=THREE.MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-.55,.55)*amount;
        }
      }
    }
  }

  function performBeats(s,p) {
    const start=s.approach;
    const stop=s.returnAt;
    const q=clamp((p-start)/(stop-start));
    const prepare=ease(q/.19)*(1-ease((q-.19)/.19));
    const follow=ease((q-.44)/.21)*(1-ease((q-.73)/.27));
    for (const [index,{robot}] of s.members.entries()) {
      if (robot.state==='WALKING') continue;
      const weight=(index%2 ? -.68 : 1)*(.56+robot.profile.energy*.38);
      robot.body.rotation.x+=(prepare*.10-follow*.12)*weight;
      robot.body.rotation.z+=(prepare*.14-follow*.15)*weight;
      robot.body.position.y-=prepare*.045;
      robot.head.rotation.x+=(-prepare*.11+follow*.12)*weight;
      robot.head.rotation.z-=(prepare*.15-follow*.18)*weight;
      for (const {knee} of robot.limbs) knee.rotation.x+=prepare*.18;
    }
  }
  function poseSpecial(s, p) {
    const [m,n] = s.members, a = m.robot, b = n.robot;
    const [l,r] = a.limbs;
    if (s.id==='hideBox') {
      const grab=ease(p/.19), hide=ease((p-.22)/.24), peek=ease((p-.56)/.20), release=ease((p-.82)/.14);
      const {x,z}=m.home;
      if (p<.37) move(n,n.destination,p/.37,n.destination);
      else if (p>.79) move(n,n.home,(p-.79)/.21,n.home,n.destination);
      else facePair(n,m);
      if (p<.94) {
        place(boxes[0],x-.38-hide*.56,.44+grab*.63*(1-hide*.92),z+.92-hide*1.39);
        boxes[0].rotation.y=hide*.37;
      }
      a.group.rotation.y=.12-hide*.48+peek*.35;
      a.body.rotation.x=.20*grab*(1-hide)+.16*hide*(1-release);
      a.body.position.y=-.10*hide*(1-release);
      l.arm.rotation.x=r.arm.rotation.x=-grab*(1.13+hide*.47)*(1-release);
      l.elbow.rotation.x=r.elbow.rotation.x=-grab*.57*(1-release);
      a.head.rotation.y=peek*.43;
      a.head.rotation.z=-peek*.19;
      b.head.rotation.x=.33*peek*(1-release);
      b.limbs[1].arm.rotation.x=-.67*peek*(1-release);
      setFace(a,p<.42 ? 'O_O' : p<.74 ? '•_•' : ':P');
      setFace(b,p<.64 ? '-_-' : '>:(');
      return;
    }
    if (s.id === 'oil') {
      const x = m.destination.x, z = m.destination.z;
      if (p<.27) move(m,m.destination,p/.27,m.destination);
      if (p>.24 && p<.5) move(n,n.destination,(p-.24)/.26,n.destination);
      if (p>.8) for (const actor of s.members) move(actor,actor.home,(p-.8)/.2,actor.home,actor.destination);
      if (p>.17 && p<.82) {
        place(puddle,x,.014,z+.58);
        const size = .12+ease((p-.17)/.25)*1.38*(1-ease((p-.52)/.29));
        puddle.scale.x = size; puddle.scale.z = size*.7;
        if (p<.49) place(drop,x,.12+(1-(p*18)%1)*.72,z+.54);
      }
      if (p>.49 && p<.8) {
        const sweep = Math.sin(s.time*9);
        facePair(m,n);
        facePair(n,m);
        place(handle,(n.destination.x+x)/2,.7,z+.45+sweep*.34);
        handle.rotation.x = sweep*.33; b.limbs[0].arm.rotation.x = -1.22+sweep*.28;
        b.state = 'MAINTENANCE';
      }
      setFace(a,p<.46?'?_?':'>_<'); setFace(b,'-_-');
      a.head.rotation.x = p<.49 ? .45 : .15+Math.sin(s.time*2)*.1;
      return;
    }
    if (s.id === 'disguise') {
      const inspector=s.members[2];
      if (inspector) {
        if (p<.44) move(inspector,inspector.destination,p/.44,inspector.destination);
        else if (p>.78) move(inspector,inspector.home,(p-.78)/.22,inspector.home,inspector.destination);
        else {
          boss.group.rotation.y=Math.atan2(16.6-inspector.destination.x,4.15-inspector.destination.z);
          boss.head.rotation.x=.21;
          boss.limbs[1].arm.rotation.x=-.66;
        }
        setFace(boss,p>.58 && p<.78 ? '?_?' : '-_-');
      }
      place(belt,15.72,.26,4.15);
      for (const [i,slat] of slats.entries()) place(slat,14.2+((i*.3+s.time*.83)%3),.544,4.15);
      target.set(14.25,.56,4.15);
      if (p<.28) {
        move(m,target,p/.28,target);
        a.head.rotation.y = Math.sin(s.time*6)*.54;
        const lift = ease((p-.12)/.16);
        place(boxes[0],14.25,.44+lift*1.09,4.15);
        boxes[0].scale.set(1.16+lift*.2,.88+lift*.87,1.05+lift*.22);
        r.arm.rotation.x = -lift*1.45;
      } else if (p<.69) {
        world.set(14.25+ease((p-.28)/.41)*2.87,.56,4.15);
        position(a,world); a.group.rotation.y = Math.PI/2;
        place(boxes[0],world.x,world.y+.97,world.z);
        boxes[0].scale.set(1.36,1.75,1.27); boxes[0].rotation.z = Math.sin(s.time*13)*.055;
        a.body.position.y = -.05; a.head.position.z = -.15;
        l.arm.rotation.x = -.23; r.arm.rotation.x = -.23;
      } else {
        target.set(17.12,.56,4.15);
        move(m,m.home,(p-.69)/.31,m.home,target);
        if (p<.8) place(boxes[0],17.12,.98,4.15);
        setFace(a,'>_<');
      }
      if (p>.47) {
        angry(s,n,p,.47,.79);
        if (p>.54 && s.beat < 0) { s.beat = 0; playGiftChime('stomp'); }
      }
      s.frames = inspector && p>.42 && p<.78 ? [a,boss] : p>.46 && p<.65 && s.close ? [b] : [a];
      return;
    }
    thief.group.visible = true;
    const retreat = ease((p-.44)/.56);
    const infiltration = ease(p/.29);
    position(a, world.set(p<.43 ? 17.4-infiltration*4.15 : 13.25+retreat*4.65,0,4.85));
    a.group.rotation.y = p < .43 ? -Math.PI/2 : Math.PI/2;
    const moving=p<.43 ? infiltration : retreat;
    const effort=Math.max(0,Math.sin(moving*Math.PI))**.66;
    walkCycle(a,moving*4.65,effort,{loaded:p>.34 && p<.65,hurry:p>.44});
    a.head.rotation.y = Math.sin(s.time*3.1)*.38;
    a.body.rotation.x += .09*effort;
    if (p<.3) place(boxes[0],13.25,.45,4.85);
    else if (p<.9) {
      const lift = ease((p-.3)/.13), fall = ease((p-.65)/.11);
      const dropX = 13.25+ease((.65-.44)/.56)*4.65+.24;
      place(boxes[0],p<.65 ? world.x+.24*lift : dropX,.45+.59*lift*(1-fall),4.85);
      l.arm.rotation.x = r.arm.rotation.x = -1.43*lift*(1-fall);
      boxes[0].rotation.z = fall*.31;
    }
    if (p>.41) {
      angry(s,n,p,.41,.88);
      if (p<.69) {
        const from = b.group.getWorldPosition(target);
        from.y += 1.43;
        place(toy,from.x+Math.sin(b.group.rotation.y)*.82,from.y,from.z+Math.cos(b.group.rotation.y)*.82);
        toy.rotation.y = b.group.rotation.y;
        b.limbs[1].arm.rotation.x = -1.42;
      }
      if (p>.56 && p<.655) {
        beamEnd.set(world.x,1.22,world.z);
        target.copy(toy.position);
        const length = target.distanceTo(beamEnd);
        world.copy(target).lerp(beamEnd,.5);
        place(ray,world.x,world.y,world.z);
        ray.quaternion.setFromUnitVectors(up,beamEnd.sub(target).normalize());
        ray.scale.y = length;
        if (s.beat < 0) { s.beat = 0; playGiftChime('laser'); }
      }
    }
    if (s.observers && p >= .65) {
      s.front = .32;
      const {byte} = actors;
      const attention = ease((p-.65)/.09)*(1-ease((p-.87)/.07));
      for (const [index,observer] of s.observers.entries()) {
        const response = attention * ease((p-.65-index*.035)/.06);
        observer.group.getWorldPosition(world);
        const turn = yawTo(world,boxes[0].position) - observer.group.rotation.y;
        observer.head.rotation.y = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-.8,.8) * response;
        observer.head.rotation.x = (.3 + .08*Math.sin(s.time*6)) * response;
        observer.body.rotation.x = .16 * response;
        observer.state = 'INTERACTING';
        setFace(observer,index ? '?_?' : 'O_O');
      }
      if (p >= .76 && !s.dropped) {
        s.dropped = true;
        playGiftChime('impact',.42);
      }
      if (p >= .79 && s.speak && !s.comment) {
        s.comment = true;
        onLine({kind:'scene',actor:byte,scene:s,lineKey:'dropped',
          reply:s.variant < .5 ? 'Bip, marca essa como entrega no chão.' : 'Vou precisar de outra etiqueta de frágil.'});
      }
    }
    if (p>.61 && p<.78) {
      setFace(a,'X_X'); a.body.rotation.z = Math.sin(s.time*25)*.58;
      if (s.variant > .5) a.body.rotation.y = s.time*9;
    } else setFace(a,p>.78?'>_<':':P');
    s.frames = s.observers && p >= .65 ? s.observers : p>.39 && p<.56 && s.close ? [b] : [a];
  }
  function angry(s,n,p,from,to) {
    const robot = n.robot;
    robot.group.rotation.y = yawTo(n.home,s.members[0].robot.group.getWorldPosition(target))-n.parentYaw;
    setFace(robot,p<from+.07?'O_O':'>:(');
    robot.state = 'ANGRY';
    if (p>to) return;
    const stomp = Math.max(0,Math.sin((p-from)*s.duration*8));
    robot.limbs[0].leg.rotation.x = -.74*stomp;
    robot.limbs[0].arm.rotation.x = -.87-stomp*.38;
  }
  function update(dt, time, env) {
    now = time;
    if (pending && now > pending.expires) pending = null;
    if (env.paused) return;
    if (current && !current.exit && (env.blocking || env.chat)) {
      if (env.voice) return;
      current.abort?.abort();
      current.priority = 0;
      const origins=current.members.map(member=>getPosition(member.robot));
      const distance=Math.max(...current.members.map((member,i)=>member.home.distanceTo(origins[i])));
      current.exit = {time:0,origins,duration:Math.max(.65,distance/4.1)};
      hideProps();
    }
    if (current?.exit) {
      const { exit, members } = current;
      exit.time += dt;
      for (const [i,member] of members.entries()) {
        const origin = exit.origins[i];
        resetPose(member.robot);
        setFace(member.robot,null);
        member.robot.state = 'WALKING';
        const progress=clamp(exit.time/exit.duration);
        const journey=THREE.MathUtils.smootherstep(progress,0,1);
        world.lerpVectors(origin,member.home,journey);
        position(member.robot,world);
        if (origin.distanceToSquared(member.home) > .04) {
          member.robot.group.rotation.y = yawTo(origin,member.home)-member.parentYaw;
          walkCycle(member.robot,origin.distanceTo(member.home)*journey,Math.min(1,progress*7,(1-progress)*7),{hurry:true});
        }
      }
      if (exit.time >= exit.duration) finish(true);
      return;
    }
    if (!current) {
      if (!settings.events.enabled && pending && !pending.forced) pending = null;
      if (env.blocking || env.chat || env.voice ||
        (!pending && (!settings.events.enabled || env.deferSocial || (now < next && !env.expediteSocial)))) return;
      const forced = pending?.forced === true;
      const selection = pending?.after <= now ? pending.id : chooseScene({
        config:settings.events, now:settings.events.chaos ? now*1.7 : now, history,
        played:settings.events.chaos ? new Map([...played].map(([id,at])=>[id,at*1.7])) : played,
        activity:env.load + (now-activityAt<10 ? 3 : 0), recentFollow:now-followAt<22, random,
        available:id => Boolean(membersFor(id,env,false))
      });
      const group = selection === pending?.id && pending?.group
        ? pending.group.every(env.available) && pending.group : selection && membersFor(selection,env,forced);
      const request=selection===pending?.id ? pending : null;
      if (!group || !start(selection,group,request)) { next = now+3; return; }
      if (selection === pending?.id) pending = null;
    }
    const s = current;
    const speaking = env.speakingScene === s;
    // Keep the performers together until the current exchange has finished.
    const hold = s.id === 'disguise' ? .66 : Math.min(.71,s.returnAt-.06);
    if (demo && speaking) {
      // Give a reserved listener a longer pause before answering.
      if (s.lastSpeaker !== env.speaker) {
        const listener = s.actors[s.turn % s.actors.length];
        s.responseDelay = .28 + (1-listener.profile.social)*.46 + random()*.19;
        s.lastSpeaker = env.speaker;
      }
      s.reactionUntil = now + s.responseDelay;
    }
    s.holdCamera = demo && !s.exit && (speaking || now < s.reactionUntil || s.id === 'thief' && s.time >= s.duration * .62);
    const holdAt = Math.max(s.time, s.duration * hold);
    const awaitingReply = now < s.reactionUntil && s.turn < s.lines.length;
    s.time = speaking || awaitingReply ? Math.min(holdAt, s.time + dt) : s.time + dt;
    const p = clamp(s.time/s.duration);
    if (p>=1) { finish(false); return; }
    hideProps();
    boxes[0].scale.set(1.16,.88,1.05); boxes[0].rotation.set(0,0,0);
    boxes[1].scale.y = .84;
    for (const [i,robot] of s.actors.entries()) {
      s.previousYaw[i] = robot.group.rotation.y;
      resetPose(robot);
      robot.state = 'INTERACTING';
    }
    if (s.id==='inspection') {
      const member=s.members[0];
      if(p<.28) move(member,member.destination,p/.28,member.destination);
      else if(p>.8) move(member,member.home,(p-.8)/.2,member.home,member.destination);
      else {
        const inspect=clamp((p-.28)/.52);
        const writing=ease((inspect-.24)/.17)*(1-ease((inspect-.7)/.23));
        boss.head.rotation.y=.46*Math.sin(inspect*Math.PI*1.35)*(1-writing);
        boss.head.rotation.x=.14+.36*writing;
        boss.limbs[1].arm.rotation.x=-.48-writing*.55;
        boss.limbs[1].elbow.rotation.x=-.42+Math.sin(s.time*12)*.18*writing;
        boss.limbs[0].arm.rotation.x=-.78*writing;
        setFace(boss,inspect>.83 ? '^_^' : null);
      }
    } else if (specialScenes.includes(s.id)) poseSpecial(s,p); else poseSocial(s,p,env.camera);
    const prop = s.observers && p >= .65 ? boxes[0] : featuredProps[s.id] || featuredProps[s.definition.action];
    s.focus = prop?.visible ? prop.position : null;
    s.focusObject = prop?.visible ? prop : null;
    performBeats(s,p);
    reactToSpeech(s,speaking ? env.speaker : null,dt);
    for (const [i,robot] of s.actors.entries()) {
      const delta = robot.group.rotation.y-s.previousYaw[i];
      robot.group.rotation.y = s.previousYaw[i]+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*9));
    }
    const cue = s.turn === 0 ? Math.max(s.approach, s.id==='thief' ? .42 : .26) : .54;
    if (s.speak && s.turn < s.lines.length && p >= cue && p < .78 && !env.voice && !(now < s.reactionUntil)) {
      const index = s.turn++;
      const actor = s.actors[index % s.actors.length];
      const characterLine = !s.pollId && ((s.id === 'inspection' && random() < .85) ||
        (s.id === 'thief' && actor.id === 'thief' && random() < .65) ||
        (!specialScenes.includes(s.id) && s.actors.length === 1 && random() < .45));
      const line = characterLine ? actorLine(actor, lineRotation) : {
        actor, reply: s.lines[index],
        audioUrl: s.audioUrls?.[index] ?? '/api/scene-voice/' + s.id + '/' + index + '?actor=' + actor.id + '&variant=' + s.script
      };
      onLine({ ...line, kind:'scene', scene:s });
    }
  }
  return {
    update, finish, observe(follow = false) { activityAt=now; if (follow) followAt=now; },
    request(id,pollId) {
      if (Object.hasOwn(scenes,id) && (!pending?.pollId || pollId)) {
        pending = { id, pollId, after:now, expires:now+(pollId ? 60 : 35), forced:true };
      }
    },
    cancelPoll(id) { if (pending?.pollId===id) pending=null; },
    has(robot) { return current?.actors.includes(robot) || current?.observers?.includes(robot); },
    get occluders() { return current?.id === 'disguise' ? props.slice(1) : props; },
    get awaitingChrono() { return pending?.forced && ['disguise','thief'].includes(pending.id); },
    get hasRequest() { return pending?.after <= now; },
    get robots() { return robots; },
    get current() { return current; },
    status: () => ({ scene:current?.id ?? null, time:current?.time ?? 0, duration:current?.duration ?? 0,
      actors:current?.actors.map(a=>({id:a.id,state:a.state,face:a.expression})) ?? [],
      completed, interrupted, last, seed, pending:pending?.id ?? null })
  };
}
