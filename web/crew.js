// Short exchanges tied to completed jobs. Keep only the latest incident in memory.
const scripts = {
  box: [
    [['bip','Chrono, a primeira caixa ficou reta?'],
     ['chrono','Ficou. Agora pode parar de segurar a mesa.']],
    [['byte','Conferi a pilha. Já são {n} caixas.'],
     ['bip','Ah, então a que eu contei duas vezes era a minha sombra.']],
    [['chrono','Byte, quantas caixas você contou da última vez?'],
     ['byte','{n}. E uma tentativa de empilhar o Bip.']]
  ],
  dance: [
    [['bip','Byte, você viu meu giro no final?'],
     ['byte','Vi. Marquei o chão pra você pousar aqui da próxima vez.']],
    [['chrono','Quem deixou a esteira no ritmo da música?'],
     ['bip','Eu só queria ensaiar mais um pouquinho.']]
  ],
  piano: [
    [['byte','Achei mais uma tecla do piano na esteira.'],
     ['chrono','Guarda. Daqui a pouco a gente monta outro.']],
    [['bip','O piano caiu de novo. Posso pedir um capacete?'],
     ['byte','Já pedi três. Um deles é pro piano.']]
  ]
};

export function createCrew() {
  let memory, reply, next = 6;
  const counts = {box:0,dance:0,piano:0};
  function line([actor,pt],count) {
    return {kind:'ambient',actor,reply:pt.replace('{n}',count)};
  }
  return {
    notice(topic,now,count) {
      if (topic === 'box' && memory?.until > now) return;
      memory = {topic,count,until:now+36};
    },
    take(now) {
      if (reply) {
        if (now < reply.at) return;
        const pending = reply;
        reply = null;
        if (now <= pending.at+3) return pending.item;
      }
      if (!memory || now < next || now > memory.until) return;
      const {topic,count} = memory;
      memory = null;
      const options = scripts[topic];
      const index = counts[topic]++;
      const pair = options[topic === 'box' && index ? 1+(index-1)%2 : index%options.length];
      next = now+30;
      return {...line(pair[0],count),response:line(pair[1],count)};
    },
    answered(item,now) {
      if (item.response) reply = {at:now+.38,item:item.response};
    }
  };
}

// The two assistants share a workbench. Let their attention follow the speaker.
export function assistantPose(robot,speaker,dt,time) {
  const bip = robot.id === 'bip';
  const other = speaker && speaker !== robot ? speaker.group.position : null;
  const p = robot.group.position;
  const angle = other ? Math.atan2(other.x-p.x,other.z-p.z)-robot.group.rotation.y : 0;
  const glance = Math.sin(time*.67+(bip ? 2 : 0));
  const yaw = other ? Math.max(-.82,Math.min(.82,Math.atan2(Math.sin(angle),Math.cos(angle)))) :
    .28*glance + .1*Math.sin(time*1.6);
  robot.attention = (robot.attention ?? 0)+(yaw-(robot.attention ?? 0))*(1-Math.exp(-dt*5));
  const nod = other ? Math.max(0,Math.sin(time*2.35))**6 : 0;
  const check = !speaker ? Math.max(0,glance)**12 : 0;
  robot.head.rotation.y = robot.attention;
  robot.head.rotation.x = .08+.14*nod+.25*check+.05*Math.sin(time*1.4);
  robot.limbs[bip ? 1 : 0].arm.rotation.x = -.52-.35*check+.07*Math.sin(time*2);
}
