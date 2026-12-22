import { isEpicGift } from '../public/production.js';

import demoFollowers from '../config/seguidores-teste.json' with { type: 'json' };
const gifts = {
  spark: ['Spark', 25],
  disco: ['Disco ball', 500],
  epic: ['Epic pianist', 2500]
};

export function answer(text) {
  if (/caixa|embal|envi|segui|box|pack|ship|follow/i.test(text)) return 'Todo seguidor vira uma caixa. Até os mais altos.';
  if (/dan[çc]|m[uú]sica|dance|music|song/i.test(text)) return 'Manda um globo de discoteca. Acabei de lubrificar os joelhos.';
  if (/quem|nome|who|name|chrono/i.test(text)) return 'Eu sou o Chrono. Empilho caixas e, de vez em quando, perco uma.';
  if (/ol[áa]|oi\b|hello|hi\b|hey/i.test(text)) return 'Bem-vindo ao meu turno! Tire as mãos da esteira.';
  return 'Vou falar com o chefe. Ele adora papelada.';
}

export function createSimulation(emit, random = Math.random) {
  let serial = 0, turn = 0;
  const pool = demoFollowers.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const startingPoints = [320,180,90,60,35];
  const viewers = startingPoints.map((_,i) => newViewer(i));

  function newViewer(index) {
    const { handle, avatarStyle } = pool[index % pool.length];
    const cycle = Math.floor(index / pool.length);
    return {
      id:'visitor-' + index, name:'@' + handle + (cycle ? '_' + (cycle + 1) : ''),
      avatarStyle, points:startingPoints[index] ?? 0, giftCount:0
    };
  }
  function rank() {
    emit({type:'ranking', users:viewers.filter(v=>v.points).sort((a,b)=>b.points-a.points).slice(0,5).map(v=>({...v}))});
  }
  function follow(live = true) {
    const index = serial++;
    const viewer = viewers[index] ??= newViewer(index);
    const user = {...viewer, live, simulated:true, at:Date.now()};
    emit({type:'follow', user});
    return user.name;
  }
  function gift(key, manual = false, requestedTrack) {
    const [name,points] = gifts[key];
    const viewer = viewers[turn++ % (serial || 1)];
    viewer.points += points;
    viewer.giftCount++;
    emit({type:'gift', epic:isEpicGift({name}), gift:{
      giftId:key, name, points, count:1, manualDance:manual && key === 'disco', requestedTrack, user:{...viewer}, giftCount:viewer.giftCount, at:Date.now()
    }});
    rank();
    return viewer.name + ' sent ' + name;
  }
  function comment(text) {
    const message = text.trim().slice(0,100);
    if (!message) return;
    emit({type:'speech',kind:'chat',actor:'chrono',reply:answer(message)});
    return 'You · ' + message;
  }
  return {follow, gift, comment, rank};
}

// One clock for both queues. Browser tabs can resume after long gaps, so
// never try to replay every missed follower or performance.
export function createSchedule(action, follow, random = Math.random) {
  const cycle = ['disco','spark','repair','shuffle','epic','rps'];
  let auto = true, lastAction, nextAction = 26000, nextFollow = 3500;
  let choices = [];
  function pickAction() {
    if (!choices.length) choices = cycle.slice();
    const available = choices.filter(id => id !== lastAction);
    lastAction = available[Math.floor(random() * available.length)];
    choices.splice(choices.indexOf(lastAction), 1);
    return lastAction;
  }
  const pending = [];
  return {
    toggle(now) {
      auto = !auto;
      nextAction = now + 10000;
      return auto;
    },
    request(now, busy, id, message) {
      nextAction = now + 18000;
      if (!busy && !pending.length) {
        action(id,message,true);
        return 0;
      }
      if (pending.length >= 3) return -1;
      return pending.push([id,message]);
    },
    update(now, {busy,waiting}) {
      if (auto && now >= nextFollow && waiting < 14) {
        follow();
        nextFollow = now + 2400 + random() * 4400;
      }
      if (busy) return;
      if (pending.length) {
        nextAction = now + 18000;
        const [id,message] = pending.shift();
        action(id,message,true);
      } else if (auto && now >= nextAction) {
        action(pickAction());
        nextAction = now + 19000 + random() * 10000;
      }
    }
  };
}
