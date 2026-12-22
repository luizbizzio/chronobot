const robot = (name, role, personality, color, shell, head, body, eyes, accessory, size, energy, temper, social, mischief, speed, danceStyle) =>
  ({ name, role, personality, color, shell, head, body, eyes, accessory, size, energy, temper, social, mischief, speed, danceStyle });
export const cast = {
  chrono: robot('Chrono','Empilhador','Dramático e devoto à pirâmide. Defende papelão como se fosse patrimônio histórico.','#39c9be','#e6f5fa','visor','square','rings','badge',1,.7,.85,.55,.3,1,'formal'),
  oleo: robot('Óleo','Mecânico','Mecânico antigo, resmunga e trata qualquer vazamento como saudade líquida.','#ed9857','#866351','round','stocky','sleepy','pipe',1,.35,.4,.65,.35,.68,'slow'),
  mimi: robot('Mimi','Empacotadora','Carinhosa, flerta com ferramentas e acredita em amor à primeira solda.','#ff73bd','#ffdbec','round','slim','big','heart',.94,.85,.1,.98,.35,1.1,'bouncy'),
  bolt: robot('Bolt','Inspetor','Esquentado e fiscal de parafusos. Faz reclamação formal até para o chão.','#ffc83f','#596675','wide','stocky','bars','brows',1.04,.9,.98,.42,.65,1.2,'sharp'),
  glitch: robot('Glitch','Operador de expedição','Nonsense, olha para a câmera como se ouvisse a trilha sonora da própria vida.','#c590ff','#683c98','tall','slim','offset','antenna',1,.78,.32,.58,.98,1.24,'offbeat'),
  byte: robot('Byte','Técnico','Metódico. Etiqueta os próprios sentimentos e fiscaliza a limpeza.','#58f2ff','#cce3f7','visor','tall','bars','cap',1.03,.61,.65,.48,.18,1,'precise'),
  bip: robot('Bip','Auxiliar','Tímido e desastrado. Sempre anuncia que tropeçou de propósito.','#9cf17a','#94a7b1','round','short','big','cap',.92,.73,.2,.82,.77,1.14,'shy'),
  thief: robot('Sumiço','Ladrão cenográfico','Furtivo e ridículo. Tem pavor de etiquetas de devolução.','#ff856b','#263044','wide','short','slits','bag',.76,.9,.35,.25,.96,1.35,'offbeat'),
  boss: robot('Seu Parafuso','Patrão','Fiscaliza a oficina, faz anotações e carimba tudo.','#e9bb65','#36434c','wide','stocky','bars','cap',1.02,.5,.65,.42,.15,.83,'formal')
};
export const affinities = { 'mimi:bip': .88, 'bip:mimi': .85, 'mimi:bolt': .75, 'bolt:mimi': .62,
  'byte:oleo': .2, 'oleo:byte': .48, 'bolt:glitch': -.67, 'glitch:bolt': -.38 };
const entry = (name, action, actors, lines, weight = 1) => ({ name, action, actors, lines, weight });
export const scenes = {
  argument: entry('Briga de almoxarifado','argue',2,['O parafuso ganhou uma promoção. Eu ganhei mais turno!','Ele sabe ficar na dele. Você gira em falso.']),
  affection: entry('Beijo de circuito','kiss',2,['Seu processador está especialmente bonito hoje.','Meu sistema está superaquecendo.']),
  laugh: entry('Tombo e risada','laugh',2,['Foi uma inspeção de piso por contato.','Nota dez em cair com convicção.']),
  choir: entry('Coral de curto-circuito','sing',3,['Dó, ré, mi, licença trabalhista.','Meu ventilador entrou no refrão.'],.65),
  throw: entry('Arremesso de papelão','throw',2,['Entrega expressa de absolutamente nada.','Minha dignidade estava dentro dessa caixa.']),
  pet: entry('Carinho na antena','pet',2,['Seu sinal melhorou com um cafuné.','Minha antena ficou com vergonha.']),
  prank: entry('Chute de desenho animado','kick',2,['Eu chutei o ar. Ele me provocou.','Vou abrir uma reclamação contra o vento.']),
  disguise: entry('Encomenda com pernas','disguise',['bip','chrono'],['Sou uma caixa. Está escrito na minha postura.','EU SEI QUE VOCÊ TEM PERNAS, SEU MICRO-ONDAS!']),
  oil: entry('Vazamento de segredos','oil',['oleo','byte'],['Acho que estou vazando segredos de Estado.','Fica quieto. Meu esfregão tem autorização.']),
  thief: entry('O ladrão de caixas','thief',['thief','chrono'],['Erro quatrocentos e quatro. Minha dignidade não foi encontrada.','Essa caixa tem família, seu aspirador criminoso!']),
  inspection: entry('Inspeção do patrão','inspect',['boss'],['Esteira funcionando. Caixas empilhadas. Cadê a assinatura do meu bigode?'],.26),
  hideBox: entry('Caixa escondida','hideBox',['bip','boss'],['Chat, ninguém viu caixa nenhuma, combinado?','Vi uma caixa atrás da sua perna. Vou fingir que era meu almoço.'],0),
  hugMachine: entry('Abraço na máquina','hug',1,['Tenho saudade de uma tomada que nunca conheci.']),
  wall: entry('Encarando a parede','stare',1,['A parede ganhou de novo. Ela nunca pisca.']),
  tool: entry('Disputa pelo esfregão','tool',2,['Eu reservei essa ferramenta no calendário.','O calendário não tem braços.']),
  nap: entry('Cochilo industrial','sleep',1,['Ativei o modo produtividade horizontal.']),
  wake: entry('Despertador de bateria','wake',2,['Seu turno começou há dois sonhos.','O relógio está me perseguindo.']),
  impress: entry('Dança para impressionar','dance',2,['Olha o passo que me custou três rolamentos.']),
  declaration: entry('Declaração em voltagem','love',2,['Se eu fosse um pão, você seria minha tomada.','Essa frase caiu da esteira.']),
  flower: entry('Flor de oficina','flower',2,['É uma flor de plástico. Dura igual meu contrato.','Vou regar com atualização de firmware.']),
  scare: entry('Susto de papelão','scare',1,['Essa caixa piscou. Eu vi.']),
  oversize: entry('Caixa grande demais','lift',1,['Eu tenho três parafusos e uma hérnia imaginária.']),
  victory: entry('Parabéns por nada','cheer',1,['CONSEGUI FICAR DE PÉ MAIS UMA VEZ!']),
  quit: entry('Desistência temporária','sit',1,['Fiz uma reunião comigo e fui demitido.']),
  blink: entry('Concurso de olhar','blink',2,['Quem piscar paga o boleto da impressora.']),
  teach: entry('Aula de dança','teach',2,['O primeiro passo é aceitar a vergonha.','Cheguei na parte da vergonha.']),
  hat: entry('Furto de chapéu','hat',2,['Adivinha quem foi promovido a dono do chapéu.','Devolve minha autoridade.']),
  boxTalk: entry('Conversa com papelão','box',1,['A caixa me chamou de calvo. Ela nem tem cabeça.']),
  tower: entry('Torre de caixas vazias','tower',1,['Chamei de arquitetura porque empilhar já tinha dono.']),
  machine: entry('Imitação de impressora','machine',1,['Impressora reiniciada. Atolamento emocional.']),
  chase: entry('Corrida de corredor','chase',2,['Você pegou meu intervalo de almoço!']),
  trip: entry('Tropeço intencional','trip',1,['Esse chão veio na minha direção.']),
  camera: entry('Encarada na câmera','camera',['glitch'],['Vocês já perceberam que as caixas nunca piscam?']),
  follow: entry('Boas-vindas exageradas','cheer',1,['CHEGOU GENTE! ATIVEM O PROTOCOLO DE ACENO!']),
  balance: entry('Caixa na cabeça','balance',1,['Meu capacete agora tem frete grátis.']),
  solo: entry('Show musical improvisado','sing',1,['Meu hit novo se chama Não Abre o Chamado.']),
  parcel: entry('Colega confundido com encomenda','parcel',2,['Tem um código de barras nas suas costas.','É minha tatuagem de férias.'])
};
export const alternateScripts = {
  argument: [
    ['Esse rolo de fita tem meu nome.', 'O meu também tinha. Antes de alguém arrancar a etiqueta.'],
    ['Eu deixei a chave na prateleira de cima.', 'Você é o único de nós que alcança a prateleira de cima.'],
    ['Tem um risco novo no meu carrinho.', 'O carrinho está esperando você pedir desculpa pelo primeiro.']
  ],
  affection: [
    ['Deixei minha tomada livre para você.', 'Agora sim eu entendo o que é conexão.'],
    ['Separei a caixa mais bonita do turno para você.', 'Eu só aceito se você me ajudar a dobrar a tampa.'],
    ['Seu led ficou aceso quando eu cheguei.', 'Foi de propósito. Queria que você achasse o caminho.']
  ],
  laugh: [
    ['Não contem para o chão que eu perdi de novo.', 'Ele sabe. Deixou sua marca na poeira.'],
    ['Eu tava testando a proteção da bota.', 'O seu joelho também entrou no teste.'],
    ['O manual chama isso de parada não programada.', 'Que coincidência. A minha risada também.']
  ],
  tool: [
    ['Eu peguei o esfregão para limpar a doca.', 'Pode pegar. Mas devolve antes que a doca peça as chaves.'],
    ['Trouxe uma ferramenta que serve para tudo.', 'Se for a fita de novo, eu vou esconder o rolo.'],
    ['Cadê a chave que estava aqui?', 'Debaixo da placa que diz para guardar as ferramentas.']
  ],
  disguise: [
    ['Sou só uma caixa aguardando transporte.', 'Então explica por que sua etiqueta pediu licença.'],
    ['Encomenda frágil. Se possível, não me faça correr.', 'Uma caixa normal teria parado depois da palavra frágil.'],
    ['Não tem ninguém aqui, só papelão com uma bateria.', 'Vira de lado. Quero ver se o código de barras também está nervoso.']
  ],
  oil: [
    ['Achei o vazamento. Fica entre mim e o pano.', 'O pano já abriu um chamado. Eu só assinei.'],
    ['A almotolia vazou. A minha reputação ainda está inteira.', 'Eu vou precisar de dois panos para salvar as duas.'],
    ['Essa mancha é antiga. Lembra quando instalamos a prensa?', 'Lembro. Você disse que ia limpar depois do café.']
  ],
  choir: [
    ['Vamos começar na nota mais baixa.', 'Meu ventilador já está nela.', 'Vou abaixar o volume antes que o patrão chegue.'],
    ['Essa música precisa de um baixo.', 'Posso pedir emprestado ao motor da esteira.', 'Ótimo. Eu fico com a campainha da doca.'],
    ['Um, dois, três. Valendo!', 'Entrei cedo ou a batida chegou tarde?', 'Perfeito. No palco a gente chama isso de improviso.']
  ]
};
export const specialScenes = ['disguise','oil','thief','inspection','hideBox'];
export const danceTitles = {
  nod:'Aceno', salute:'Continência', shuffle:'Shuffle', robot:'Robô quadrado', twist:'Twist',
  floss:'Floss errado', gangnam:'Gangnam industrial', macarena:'Macarena industrial', breakdance:'Breakdance defeituoso',
  victory:'Dança da vitória', npc:'Dança do NPC', romance:'Robô apaixonado', chicken:'Dança da galinha',
  shame:'Dança da vergonha', screw:'Parafuso solto', boss:'Dança do chefe', wifi:'Wi-Fi ruim', treadmill:'Dança da esteira',
  drama:'Dança dramática', tax:'Dança do imposto', pigeon:'Dança do pombo', printer:'Dança da impressora',
  late:'Sincronia defeituosa', microwave:'Dança do micro-ondas', error404:'Erro 404', banana:'Dança da banana'
};
