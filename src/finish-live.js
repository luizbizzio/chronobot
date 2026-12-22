export function bindFinishLive(session,rendererId) {
  if(!session || session.phase==='complete' || session.rendererId===rendererId)return session;
  return {...session,rendererId,phase:'requested',startedAt:null,blackAt:null};
}
export function finishNeedsDelivery(session) {
  return Boolean(session && session.phase!=='complete' && session.phase!=='black' && !session.startedAt);
}
export function advanceFinishLive(session,message,now=Date.now()) {
  if(!session || message.id!==session.id || message.rendererId!==session.rendererId)
    return {status:409,error:'Despedida de outro visualizador.'};
  if(message.phase==='started')return {status:200,next:{...session,phase:session.phase==='black'?'black':'farewell',startedAt:session.startedAt ?? now}};
  if(message.phase==='black')return {status:200,next:{...session,phase:'black',startedAt:session.startedAt ?? now,blackAt:session.blackAt ?? now}};
  if(message.phase!=='complete' || session.blackAt==null || now-session.blackAt<3000)
    return {status:409,error:'Aguarde os três segundos de tela preta.'};
  return {status:202,next:{...session,phase:'complete'}};
}
