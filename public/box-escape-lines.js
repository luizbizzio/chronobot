export const escapeLines = {
  question:'Opa! Antes de sair... você já deu um presentinho pra gente?',
  yes:'Já dei sim! Pode conferir aí no seu sistema.',
  no:'Ainda não dei, Chrono. Eu só vim dar uma olhadinha.',
  happy:'Então vem cá! Você ganhou um abraço com garantia de fábrica!',
  sad:'Ah, não... vou ter que ativar a entrega expressa!'
};
export function followerHasGift(person,testBranch) {
  const simulated=person.simulated===true || !person.live && Boolean(person.avatarStyle);
  if(simulated && ['yes','no'].includes(testBranch))return testBranch==='yes';
  return Number(person.giftCount)>0;
}
