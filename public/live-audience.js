import { label } from './mode.js';
export function createLiveAudience({card,pollCard,rank},acknowledge) {
  const queue=[];
  const followed=new Set();
  const played=new Set();
  const pollTitle=pollCard.querySelector('strong');
  const pollOptions=pollCard.querySelector('span');
  const pollTime=pollCard.querySelector('small');
  let active, shownUntil=0, poll=null, resultRequested;

  function follow(person) {
    if (!card || !person?.live || followed.has(person.id) || Date.now()-person.at>20000) return;
    followed.add(person.id);
    if (followed.size>256) followed.delete(followed.values().next().value);
    if (queue.length===32) queue.shift();
    queue.push(person);
  }

  function setPoll(value) {
    const previous=poll?.id;
    poll=value;
    if (previous!==value?.id) resultRequested=undefined;
    return previous!==value?.id ? previous : undefined;
  }

  function takeResult() {
    if (poll?.phase!=='result' || resultRequested===poll.id || played.has(poll.id)) return null;
    resultRequested=poll.id;
    return poll;
  }

  function play(id) {
    if (!id || played.has(id)) return;
    played.add(id);
    if (played.size>32) played.delete(played.values().next().value);
    acknowledge('poll',id);
  }

  function update({now,shot,productionSpot,blocked,focused,line}) {
    const voting=poll?.phase==='voting';
    const result=poll?.winner && poll?.phase!=='voting';
    pollCard.hidden=!poll || blocked && !voting;
    if (poll && !pollCard.hidden) {
      const title=(poll.simulated ? 'Teste · ' : '')+(voting ? poll.question :
        result ? (poll.tied ? 'Desempate · ' : 'O chat escolheu ')+poll.winner.label.toLowerCase() : 'Votação encerrada sem votos');
      const options=voting ? poll.choices.map(({key,label},i)=>key+' · '+label+' ('+poll.counts[i]+')').join('  /  ') : '';
      const timer=voting ? 'Vote '+poll.choices.map(choice=>choice.key).join(', ')+' no chat · '+Math.max(0,Math.ceil((poll.endsAt-Date.now())/1000))+' s' :
        result && poll.phase==='result' ? poll.winner.action==='opinion' ? 'Chrono vai comentar o resultado' : 'Aguardando a cena' : '';
      if (pollTitle.textContent!==title) pollTitle.textContent=title;
      if (pollOptions.textContent!==options) pollOptions.textContent=options;
      if (pollTime.textContent!==timer) pollTime.textContent=timer;
    }
    const focusShot=productionSpot || shot;
    const spotlight=focusShot==='follow-transform' || focusShot==='follow-box';
    rank.classList.toggle('rank-recess',blocked || spotlight || !pollCard.hidden ||
      !['overview','pyramid','sector','lane'].includes(shot));
    if (!card) return;
    if (now>=shownUntil && queue.length) {
      active=queue.shift();
      shownUntil=now+2.15;
      acknowledge('follow',active.id);
    }
    const visible=active && now<shownUntil;
    if (!visible && spotlight && focused?.person.live) {
      const person=focused.person;
      const name=person.handle ? '@'+person.handle.replace(/^@/,'') : person.name;
      const text=name+' · '+label(focusShot==='follow-box' ? 'Caixa pronta' : 'Virando caixa');
      if (card.textContent!==text) card.textContent=text;
      card.hidden=false;
    } else {
      if (visible) {
        const lane=line(active.id);
        const name=active.handle ? '@'+active.handle.replace(/^@/,'') : active.name;
        const text=name+(lane ? label(' · Entrou na Linha ')+lane : label(' · Entrou na fila'));
        if (card.textContent!==text) card.textContent=text;
      } else if (!blocked && pollCard.hidden && now%32<3.5) {
        const text=label('Seguiu? Você vira caixa na fábrica.');
        if (card.textContent!==text) card.textContent=text;
      }
      card.hidden=!visible && (blocked || !pollCard.hidden || now%32>=3.5);
    }
    card.classList.toggle('production-spot',Boolean(productionSpot && !visible));
  }

  return {follow,setPoll,takeResult,play,update,get poll(){return poll;}};
}
