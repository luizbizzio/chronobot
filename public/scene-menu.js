import {scenes,danceTitles} from './chaos-catalog.js';
const icons={argue:'🗯️',kiss:'💕',laugh:'🤣',sing:'🎵',throw:'📦',pet:'🥰',kick:'🦶',disguise:'🥸',
  oil:'🛢️',thief:'🕵️',boss:'🧐',chase:'🏃',camera:'📸',hat:'🎩'};
export const sceneMenu=[
  ...Object.entries(scenes).map(([id,scene])=>({id:'scene:'+id,name:scene.name,icon:icons[scene.action] || '🤖',type:'scene',value:id})),
  ...Object.entries(danceTitles).map(([id,name])=>({id:'dance:'+id,name:'Dança · '+name,icon:'🕺',type:'dance',value:id})),
  {id:'escape-fact',name:'Caixa rebelde · histórico real',icon:'📦',type:'escape-test',branch:'fact'},
  {id:'escape-yes',name:'Caixa rebelde · com presente (teste)',icon:'🤗',type:'escape-test',branch:'yes'},
  {id:'escape-no',name:'Caixa rebelde · sem presente (teste)',icon:'🚀',type:'escape-test',branch:'no'},
  {id:'repair',name:'Consertar a esteira',icon:'🔧',type:'action-test'},
  {id:'rubik',name:'Cubo mágico',icon:'🧩',type:'action-test'},
  {id:'epic',name:'Epic Pianist',icon:'🎹',type:'epic'},
  {id:'tic',name:'Jogo da velha',icon:'❎',type:'action-test'},
  {id:'rps',name:'Pedra, papel e tesoura',icon:'✊',type:'action-test'},
  {id:'charge-robot',name:'Recarregar um robô',icon:'🔋',type:'action-test'},
  {id:'charge-vacuum',name:'Recarregar o aspirador',icon:'🔌',type:'action-test'},
  {id:'upgrade',name:'Software atualizado',icon:'💾',type:'action-test'},
  {id:'audience',name:'Falar com o público',icon:'💬',type:'action-test'},
  {id:'scream',name:'Grito eletrônico',icon:'📣',type:'action-test'},
  {id:'poll-inspection',name:'Votação · fiscalização',icon:'🗳️',type:'operator',action:'audience-poll',kind:'inspection'},
  {id:'poll-rps',name:'Votação · pedra, papel e tesoura',icon:'🗳️',type:'operator',action:'audience-poll',kind:'rps'}
].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
