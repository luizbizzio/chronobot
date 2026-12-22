import {sillyPolls,pollDurationMs} from '../public/silly-polls.js';

export const audiencePolls = {
  ...sillyPolls,
  inspection: {
    question:'O patrão tá chegando. Qual é o plano?',
    choices:[{key:'A',label:'Esconder a caixa',action:'hideBox'},{key:'B',label:'Fingir que é a caixa',action:'disguise'}]
  },
  rps: {
    question:'Qual jogada o Bip faz contra o Byte?',
    choices:[{key:'A',label:'Pedra',action:'rps:0'},{key:'B',label:'Papel',action:'rps:1'},{key:'C',label:'Tesoura',action:'rps:2'}]
  }
};

export function parseVote(message) {
  return String(message ?? '').trim().toUpperCase().match(/^(?:!VOTO\s+)?([ABC])$/)?.[1] ?? null;
}

export class AudiencePolls {
  constructor({ now=Date.now, random=Math.random }={}) {
    this.now=now;
    this.random=random;
    this.current=null;
    this.voters=new Set();
    this.remaining=[];this.lastKind=null;
  }

  open(kind,{simulated=false,duration=pollDurationMs}={}) {
    if(this.current)return false;
    if(kind==='random') {
      if(!this.remaining.length){
        this.remaining=Object.keys(sillyPolls);
        for(let i=this.remaining.length-1;i>0;i--){const j=Math.floor(this.random()*(i+1));[this.remaining[i],this.remaining[j]]=[this.remaining[j],this.remaining[i]];}
        if(this.remaining.at(-1)===this.lastKind)[this.remaining[0],this.remaining[this.remaining.length-1]]=[this.remaining.at(-1),this.remaining[0]];
      }
      kind=this.remaining.pop();
    }
    if(!Object.hasOwn(audiencePolls,kind))return false;
    this.lastKind=kind;
    this.voters.clear();
    this.current={...audiencePolls[kind],id:crypto.randomUUID(),kind,simulated,phase:'voting',
      counts:audiencePolls[kind].choices.map(()=>0),endsAt:this.now()+duration};
    return true;
  }

  vote(userId,key,simulated=false) {
    const poll=this.current;
    if (!poll || poll.phase!=='voting' || this.now()>=poll.endsAt || simulated!==poll.simulated || !userId) return false;
    const index=poll.choices.findIndex(choice=>choice.key===key);
    if (index<0) return false;
    if (!this.voters.has(userId) && this.voters.size<100000) {
      this.voters.add(userId);
      poll.counts[index]++;
      return 'counted';
    }
    return 'duplicate';
  }

  tick() {
    const poll=this.current, now=this.now();
    if (!poll) return false;
    if (poll.phase==='voting' && now>=poll.endsAt) {
      const high=Math.max(...poll.counts);
      const tied=poll.choices.filter((_,i)=>poll.counts[i]===high);
      poll.winner=high ? tied[Math.floor(this.random()*tied.length)] : null;
      poll.tied=high>0 && tied.length>1;
      poll.phase=poll.winner ? 'result' : 'finished';
      poll.closedAt=now;
      poll.expiresAt=now+(poll.winner ? 60000 : 4200);
      return true;
    }
    if (poll.expiresAt && now>=poll.expiresAt) {
      this.current=null;
      this.voters.clear();
      return true;
    }
    return false;
  }

  played(id) {
    const poll=this.current;
    if (poll?.id!==id || poll.phase!=='result') return false;
    poll.phase='finished';
    poll.startedAt=this.now();
    poll.expiresAt=poll.startedAt+(poll.winner.action==='opinion'?8000:4800);
    return true;
  }

  clear() {
    this.current=null;
    this.voters.clear();
  }
}
