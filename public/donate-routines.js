const moves = {
  // x, lift, roll, turn, head, left/right arm, elbow bend, left/right leg
  stepLeft: [-.31,.04,-.16,.17,-.11,-.65,.25,.55,-.42,.26],
  stepRight: [.31,.04,.16,-.17,.11,.25,-.65,.55,.26,-.42],
  heel: [.09,.12,-.17,-.34,.25,-.78,-1.55,.62,-.78,.27],
  hat: [-.06,.04,.21,.33,.26,-.65,-2.11,1.28,.3,-.34],
  kick: [.02,.22,-.23,.36,-.15,-1.7,.3,.65,.47,-.85],
  pawLeft: [-.17,.11,-.22,.26,.37,-1.44,-.91,1.17,-.3,.16],
  pawRight: [.17,.11,.22,-.26,-.37,-.91,-1.44,1.17,.16,-.3],
  bow: [0,-.12,0,.02,.57,-.67,-.67,.69,-.43,-.43],
  heart: [0,.17,.04,0,-.22,-1.61,-1.61,1.28,-.32,.22],
  reach: [.09,.14,.28,-.52,-.17,-2.58,-.35,.42,.31,-.64],
  glide: [-.32,.02,.14,.43,-.36,-.24,-1.69,.8,-.49,.55],
  punch: [.19,.08,-.19,-.45,-.13,-1.7,-.35,.21,.49,-.53],
  disco: [.26,.13,.26,.45,.26,-.58,-2.48,.44,.21,-.46],
  sweep: [-.24,.15,-.26,-.36,-.31,-2.36,-.58,.65,-.52,.3],
  lock: [0,.04,.13,-.24,.35,-1.53,.25,1.38,.1,-.2],
  recoil: [.1,-.08,-.17,.49,-.28,.32,-1.45,.96,-.36,.34],
  shuffle: [-.32,.09,.22,-.22,-.19,-.6,-1.1,.66,-.53,.4],
  slide: [.33,.05,-.26,.38,.22,-1.2,-.44,.74,.4,-.47],
  jump: [0,.26,.14,-.11,-.28,-1.98,-1.82,.46,-.5,.35],
  finish: [0,0,0,0,-.2,-2.25,-2.25,.44,-.12,.12],
  ready: [0,-.02,0,0,.08,-.34,-.34,.42,0,0],
  dip: [-.09,-.19,.14,-.25,.29,-1.17,-.46,1.16,-.49,-.32],
  pivot: [.18,.09,-.24,1.03,-.23,-.7,-1.37,.83,.57,-.48],
  cross: [-.25,.03,.22,.37,.13,-1.38,-1.26,1.12,-.34,.43],
  knee: [.11,.17,-.17,-.24,-.1,-1.89,-.76,.84,.29,-1.01],
  clap: [0,.095,0,.1,.11,-1.37,-1.37,.24,-.21,.21],
  coast: [.21,-.065,.2,-.42,.09,-.43,-.87,.62,.32,-.28],
  pose: [.13,.03,.18,-.37,-.21,-.58,-2.1,1.17,.19,-.4]
};

const library = {
  sertanejo: { name:'Dois pra lá', style:'country', bpm:146, sections:[
    ['stepLeft','cross','heel','hat','stepRight','cross','heel','clap'],
    ['stepLeft','stepRight','kick','coast','heel','pivot','hat','clap'],
    ['dip','hat','glide','heel','cross','kick','pivot','reach'],
    ['stepRight','heel','stepLeft','clap','hat','kick','coast','pose']
  ] },
  kawaii_pop: { name:'Passos de gatinho', style:'kawaii', bpm:150, sections:[
    ['pawLeft','pawRight','clap','bow','pawRight','pawLeft','knee','heart'],
    ['pawRight','jump','pawLeft','dip','pawLeft','jump','pawRight','heart'],
    ['bow','pawLeft','sweep','pivot','pawRight','clap','pawLeft','reach'],
    ['pawLeft','knee','pawRight','jump','bow','pawRight','heart','jump']
  ] },
  pop: { name:'Linha de neon', style:'pop', bpm:133, sections:[
    ['glide','lock','punch','recoil','stepRight','pivot','dip','lock'],
    ['punch','cross','jump','sweep','glide','knee','punch','pose'],
    ['reach','coast','slide','pivot','recoil','dip','punch','lock'],
    ['glide','lock','sweep','cross','punch','jump','knee','reach']
  ] },
  bubblegum_electropop: { name:'Disco chiclete', style:'bubblegum', bpm:133, sections:[
    ['disco','sweep','stepLeft','clap','disco','cross','stepRight','jump'],
    ['disco','heart','sweep','pivot','reach','clap','disco','pose'],
    ['slide','coast','jump','dip','disco','knee','bow','heart'],
    ['disco','cross','sweep','pivot','heart','jump','disco','reach']
  ] },
  default: { name:'Funk de fábrica', style:'utility', bpm:134, sections:[
    ['lock','recoil','lock','glide','dip','punch','cross','coast'],
    ['punch','lock','knee','sweep','recoil','pivot','lock','clap'],
    ['recoil','dip','bow','lock','reach','recoil','glide','pose'],
    ['glide','lock','recoil','dip','punch','cross','lock','finish']
  ] },
  1: { name:'Shuffle de expedição', style:'shuffle', bpm:134, sections:[
    ['shuffle','slide','heel','kick','cross','shuffle','heel','coast'],
    ['slide','shuffle','reach','knee','shuffle','pivot','slide','jump'],
    ['kick','stepLeft','slide','heel','cross','coast','shuffle','pivot'],
    ['shuffle','jump','slide','kick','heel','shuffle','cross','reach']
  ] }
};
export function songRoutine(url) {
  if (!url) return null;
  let file = url.split('/').at(-1);
  try { file = decodeURIComponent(file); } catch {}
  const key = file.replace(/\.[^.]+$/,'').toLowerCase().replace(/[\s-]+/g,'_');
  const named = ['bubblegum_electropop','kawaii_pop','sertanejo','pop'].find(style=>key.includes(style));
  return { key, ...(Object.hasOwn(library,key) ? library[key] : library[named] ?? library.default) };
}

export function isStageGift(gift) {
  return (gift.points / Math.max(1,gift.count || 1)) > 400;
}

export function danceShots(robots, random = Math.random) {
  const angles = [-.48,.035,.52];
  const dancers=robots.map(robot=>({robot,position:robot.group.getWorldPosition(robot.group.position.clone())}));
  const anchors=[...dancers];
  return angles.map(yaw => {
    const index=Math.floor(random()*anchors.length);
    const anchor=anchors.splice(index,1)[0] ?? dancers[0];
    const count=Math.min(robots.length,2+Math.floor(random()*4));
    return {
      yaw,
      actors:[...dancers].sort((a,b)=>a.position.distanceToSquared(anchor.position)-
        b.position.distanceToSquared(anchor.position)).slice(0,count).map(dancer=>dancer.robot)
    };
  });
}

export function danceShotIndex(time,duration) {
  return Math.max(0,Math.min(2,Math.floor(3*time/duration)));
}

const tau = 2*Math.PI;
const clamp = value => Math.max(0,Math.min(1,value));
const mix = (a,b,t) => a+(b-a)*t;
const ease = value => {
  const p=clamp(value);
  return p*p*(3-2*p);
};

function keyframes(sequence, count) {
  const step=Math.floor(count);
  const a=moves[sequence[step%sequence.length]];
  const b=moves[sequence[(step+1)%sequence.length]];
  return [a,b,ease(count-step)];
}

const endings = {
  country:'hat', kawaii:'heart', pop:'reach', bubblegum:'disco', utility:'finish', shuffle:'pose'
};

export function trackPose(robot, routine, elapsed, songTime, duration, index) {
  const beat = songTime*routine.bpm/60;
  const sectionLength=duration/routine.sections.length;
  const section=Math.min(routine.sections.length-1,Math.floor(elapsed/sectionLength));
  const row=index>=4 ? 1 : 0;
  const side=index%4<2 ? -1 : 1;
  const intro=ease(elapsed/.65);
  const finale=ease((elapsed-duration+1.45)/.94);
  const energy=(.82+(robot.profile?.energy??.6)*.25)*(section===2 ? .9 : 1);
  const phrase=beat/8;
  const reply=section===2 ? Math.sin(phrase*tau)**2 : 0;
  const count=Math.max(0,beat*(routine.style==='shuffle' ? 1.25 : 1)-row*.22-reply*(side+1)*.45);
  const [a,b,phase]=keyframes(routine.sections[section],count);
  const [prevA,prevB,prevPhase]=keyframes(routine.sections[Math.max(0,section-1)],count);
  const transition=section===0 ? 1 : ease((elapsed-section*sectionLength)/.6);
  const ending=moves[endings[routine.style]];
  const v=channel=>mix(
    mix(moves.ready[channel],mix(mix(prevA[channel],prevB[channel],prevPhase),mix(a[channel],b[channel],phase),transition),intro),
    ending[channel],finale)*energy;
  const direction=side*mix(Math.cos(Math.PI*phrase),1,finale);
  const pulse=Math.sin(count*Math.PI);
  const swing=Math.sin(count*tau)*intro*(1-finale);
  const weight=v(0)*direction;
  const lift=v(1);
  const turn=v(3)*direction;
  const roll=v(2)*direction;
  robot.body.position.x=weight;
  robot.body.position.y=lift+Math.abs(swing)*.04;
  robot.body.position.z=lift*.35+weight*.17;
  robot.body.rotation.z=roll;
  robot.body.rotation.y=turn;
  robot.body.rotation.x=-lift*.77+swing*.068;
  robot.head.rotation.x=v(4)+swing*.1;
  robot.head.rotation.y=-turn*.7+reply*side*.21*(1-finale);
  robot.head.rotation.z=-roll*.67;
  const [left,right]=robot.limbs;
  const handedness=(1-direction)/2;
  const armLeft=v(5), armRight=v(6);
  const clap=mix(Number(a===moves.clap),Number(b===moves.clap),phase)*intro*(1-finale);
  left.arm.rotation.x=mix(armLeft,armRight,handedness)+swing*.23;
  right.arm.rotation.x=mix(armRight,armLeft,handedness)-swing*.23;
  left.arm.rotation.z=-.16-roll*.9-swing*.15+clap*.34;
  right.arm.rotation.z=.16-roll*.9+swing*.15-clap*.34;
  left.arm.rotation.y=turn*.25+clap*.47;
  right.arm.rotation.y=turn*.25-clap*.47;
  left.elbow.rotation.x=-v(7)-swing*.17;
  right.elbow.rotation.x=-v(7)*.9+swing*.17;
  const legLeft=v(8), legRight=v(9);
  left.leg.rotation.x=mix(legLeft,legRight,handedness)+swing*.28;
  right.leg.rotation.x=mix(legRight,legLeft,handedness)-swing*.28;
  left.leg.rotation.z=-.05+roll*.41;
  right.leg.rotation.z=.05+roll*.41;
  left.knee.rotation.x=Math.max(0,-left.leg.rotation.x)*.71+Math.max(0,-lift)*1.8;
  right.knee.rotation.x=Math.max(0,-right.leg.rotation.x)*.71+Math.max(0,-lift)*1.8;
  return { section, pulse };
}
