import { scenes, danceTitles } from '../public/chaos-catalog.js';

// English titles for the web scene picker. Dialogue and animation definitions stay shared.
export const stories = {
  thief:'The box thief',
  disguise:'Box in disguise',
  oil:'Oil leak',
  inspection:'Boss inspection',
  hideBox:'Hide the evidence',
  throw:'Express delivery',
  argument:'Shift dispute',
  flower:'Workshop flower',
  laugh:'Floor inspection',
  affection:'Circuit crush',
  choir:'Robot choir',
  pet:'Antenna pat',
  prank:'Air kick',
  hugMachine:'Machine hug',
  wall:'Staring at a wall',
  tool:'Mop dispute',
  nap:'Power nap',
  wake:'Wake-up call',
  impress:'Show off',
  declaration:'Electric love',
  scare:'Box scare',
  oversize:'Heavy lifting',
  victory:'Small victories',
  quit:'Taking a break',
  blink:'Staring contest',
  teach:'Dance lesson',
  hat:'Hat heist',
  boxTalk:'Talking to cardboard',
  tower:'Box tower',
  machine:'Printer impression',
  chase:'Break room chase',
  trip:'Deliberate stumble',
  camera:'Camera stare',
  follow:'Welcome party',
  balance:'Box balancing',
  solo:'Solo concert',
  parcel:'Mistaken delivery'
};
const dances = {
  nod:'Head nod',salute:'Salute',shuffle:'Shuffle',robot:'Robot dance',twist:'Twist',
  floss:'Floss',gangnam:'Industrial Gangnam',macarena:'Factory Macarena',breakdance:'Breakdance',
  victory:'Victory dance',npc:'NPC dance',romance:'Robot romance',chicken:'Chicken dance',
  shame:'Dance of shame',screw:'Loose screw',boss:'Boss moves',wifi:'Bad Wi-Fi',treadmill:'Treadmill',
  drama:'Drama',tax:'Tax season',pigeon:'Pigeon',printer:'Printer',late:'Out of sync',
  microwave:'Microwave',error404:'Error 404',banana:'Banana'
};
const jobs = {repair:'Conveyor repair',upgrade:'Software update',rps:'Rock, paper, scissors',tic:'Tic-tac-toe',rubik:'Puzzle cube'};
export const catalog = {
  Stories:Object.keys(scenes).map(id=>({id,type:'scene-test',title:stories[id]})),
  Dances:Object.keys(danceTitles).map(id=>({id,type:'dance-test',title:dances[id]})),
  Activities:Object.entries(jobs).map(([id,title])=>({id,type:'action-test',title}))
};

export function sceneSelector(category, select) {
  function load() {
    select.replaceChildren(...catalog[category.value].map(item=>new Option(item.title,item.type+':'+item.id)));
  }
  for (const name of ['Stories','Activities']) category.add(new Option(name+' · '+catalog[name].length,name));
  category.onchange = load;
  load();
  return () => select.value;
}
