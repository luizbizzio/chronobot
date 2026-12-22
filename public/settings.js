import { seasonalThemes } from './seasonal-themes.js';
import { affinities, cast, danceTitles, scenes } from './chaos-catalog.js';
const number = (value, min, max, doc, integer = false) => ({
  value, doc: doc + ' (' + min + '–' + max + ')', valid: n => Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n))
});
const count = (value, min, max, doc) => number(value, min, max, doc, true);
const flag = (value, doc) => ({ value, doc: doc + ' (true/false)', valid: x => typeof x === 'boolean' });
const choice = (value, options, doc) => ({ value, doc: doc + ' (' + options.join(', ') + ')', valid: x => options.includes(x) });
const words = (value, max, doc) => ({ value, doc: doc + ' (até ' + max + ' caracteres)', valid: x => typeof x === 'string' && x.trim().length > 0 && x.length <= max });
const color = x => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);
const list = (value, doc, valid) => ({ value, doc, valid });
const volume = (value, doc) => number(value, 0, 1, doc + ', ganho linear');
const seconds = (value, min, max, doc) => number(value, min, max, doc + ', segundos');
export const dances = Object.keys(danceTitles);
const styles = ['classic', 'tech', 'workshop', 'experimental'];

const keyed = (value, doc, valid) => list(value, doc, x => x && typeof x === 'object' && !Array.isArray(x) &&
  Object.entries(x).every(([key, item]) => valid(key, item)));
const scalar = (x, min, max) => Number.isFinite(x) && x >= min && x <= max;
const profileField = (key, value) => {
  if (['energy','temper','social','mischief'].includes(key)) return scalar(value, 0, 1);
  if (['speed','size'].includes(key)) return scalar(value, .6, 1.5);
  if (['color','shell'].includes(key)) return color(value);
  const options = { head:['visor','round','wide','tall'], body:['square','stocky','slim','tall','short'],
    eyes:['rings','sleepy','big','bars','offset','slits'], accessory:['badge','pipe','heart','brows','antenna','cap','bag'],
    danceStyle:['formal','slow','bouncy','sharp','offbeat','precise','shy'] };
  return Object.hasOwn(options,key) && options[key].includes(value) ||
    ['name','role','personality'].includes(key) && typeof value === 'string' && value.length > 0 && value.length <= 240;
};
const rarity = (weight, cooldown, doc) => list({ weight, cooldown }, doc, x => x && Object.keys(x).length === 2 &&
  scalar(x.weight, 0, 2) && scalar(x.cooldown, 0, 3600));

export const schema = {
  captions: {
    highlight: flag(true, 'Destaca a palavra que está sendo falada'),
    speakerColor: flag(true, 'Usa a cor do robô ou do cabelo da pessoa no destaque'),
    highlightColor: list('#ffdf32', 'Cor da palavra falada em #RRGGBB', color),
    textColor: list('#ffffff', 'Cor do texto em #RRGGBB', color),
    strokeColor: list('#101522', 'Cor do contorno em #RRGGBB', color),
    strokeWidth: number(3, 0, 6, 'Espessura do contorno, proporcional à resolução'),
    fontSize: number(4.6, 3, 7, 'Tamanho da fonte em porcentagem da largura')
  },
  robots: {
    profiles: keyed(cast, 'Atributos de aparência, função e comportamento por personagem', (id, fields) =>
      Object.hasOwn(cast, id) && fields && typeof fields === 'object' && !Array.isArray(fields) &&
      Object.entries(fields).every(([key, value]) => profileField(key, value))),
    relationships: keyed(affinities, 'Afinidade dirigida por par no formato mimi:bip, de -1 a 1', (pair, value) =>
      pair.split(':').length === 2 && pair.split(':').every(id => Object.hasOwn(cast, id)) && scalar(value, -1, 1)),
    expressionScale: number(1, .8, 1.1, 'Ampliação das expressões')
  },
  events: {
    theme: choice('none', Object.keys(seasonalThemes), 'Decoração sazonal da fábrica'),
    beltRepair: flag(true, 'Pane e reparo ocasionais das esteiras'),
    enabled: flag(true, 'Ativa acontecimentos espontâneos'),
    chaos: flag(false, 'Encurta os intervalos e aumenta a frequência de eventos raros'),
    seed: count(0, 0, 4294967295, 'Seed de depuração. Zero usa uma seed automática'),
    intervalSeconds: seconds(20, 4, 180, 'Intervalo médio entre cenas'),
    maxDurationSeconds: seconds(13, 7, 20, 'Limite de tempo de uma cena'),
    cooldown: seconds(125, 0, 900, 'Intervalo por tipo de cena'),
    actorCooldown: seconds(18, 0, 180, 'Descanso por robô após a cena'),
    history: count(5, 1, 16, 'Quantidade de tipos recentes evitados'),
    weights: keyed({}, 'Multiplicador de peso por ID de cena, de 0 a 5', (id, value) => Object.hasOwn(scenes, id) && scalar(value, 0, 5)),
    disguise: rarity(.28, 160, 'Disfarce. Peso 0–2 e intervalo mínimo 0–3600 s'),
    oil: rarity(.24, 190, 'Vazamento. Peso 0–2 e intervalo mínimo 0–3600 s'),
    thief: rarity(.09, 480, 'Ladrão. Peso 0–2 e intervalo mínimo 0–3600 s'),
    inspection: rarity(.7, 210, 'Inspeção do patrão. Peso 0–2 e intervalo mínimo 0–3600 s'),
    closeUps: number(.6, 0, 1, 'Chance de usar close dramático em cenas especiais'),
    socialPriority: count(57, 0, 100, 'Prioridade de câmera para cenas sociais'),
    rarePriority: count(66, 0, 100, 'Prioridade de câmera para cenas raras')
  },
  dance: {
    cringeLevel: number(.85, 0, 1, 'Exagero das poses'),
    variation: number(.35, 0, 1, 'Variação por execução e personagem')
  },
  dialogue: {
    robotsEnabled: flag(true, 'Ativa diálogos entre robôs'),
    ollamaScenes: flag(false, 'Permite improvisos locais ocasionais em cenas sociais'),
    nonsenseLevel: number(.76, 0, 1, 'Intensidade de nonsense em situações cômicas'),
    spontaneousFrequency: number(.85, 0, 1, 'Chance de uma cena ter fala')
  },
  general: {
    fps: count(30, 15, 60, 'Limite da renderização em FPS'),
    simulationSpeed: number(1, .25, 4, 'Multiplicador de tempo da produção'),
    demo: choice('auto', ['auto', 'on', 'off'], 'Fonte de eventos'),
    debug: flag(false, 'Publica diagnóstico detalhado da cena'),
    maxActiveObjects: count(32, 4, 36, 'Cargas em movimento, incluindo docas e empilhador'),
    followerBuffer: count(96, 8, 512, 'Seguidores no buffer do navegador'),
    speechQueue: count(15, 2, 64, 'Falas na fila do navegador'),
    captions: flag(true, 'Legendas das falas na transmissão'),
    pollMs: count(680, 200, 5000, 'Intervalo de leitura dos eventos em ms')
  },
  videos: {
    automatic: flag(false, 'Agenda a reprodução automática de videoclipes'),
    intervalMinutes: count(15, 1, 180, 'Intervalo entre videoclipes em minutos')
  },
  camera: {
    split: choice('on', ['off', 'on'], 'Tela dividida fixa'),
    dynamic: flag(true, 'Alterna planos conforme a atividade'),
    fov: number(43, 30, 65, 'Campo de visão vertical em graus'),
    minDistance: number(3.2, 2, 8, 'Distância mínima em unidades da cena'),
    maxDistance: number(39, 20, 65, 'Distância máxima dos planos de trabalho em unidades da cena'),
    presentationDistance: number(112, 65, 160, 'Teto do plano geral de apresentação em unidades'),
    distanceScale: number(1, .72, 1.25, 'Multiplicador padrão de distância dos planos de trabalho'),
    presentationSeconds: seconds(2, .5, 5, 'Duração do plano geral'),
    presentationIntervalSeconds: seconds(96, 20, 600, 'Intervalo mínimo entre planos gerais'),
    idleShotSeconds: seconds(7, 3, 20, 'Permanência por plano de repouso'),
    closeIntervalSeconds: seconds(8, 2, 30, 'Intervalo mínimo entre novos closes de produção'),
    focusSeconds: seconds(7.5, 2, 20, 'Duração máxima do close em uma carga'),
    transitionSeconds: seconds(1.55, .2, 4, 'Tempo de transição entre planos'),
    damping: number(6, 1, 15, 'Suavização exponencial, coeficiente por segundo'),
    margin: number(.86, .7, .98, 'Fração do quadro ocupada no enquadramento por limites'),
    priorities: list({ speech: 70, dance: 60, premium: 90, stacking: 50, production: 40 },
      'Pesos 1–99 de speech, dance, premium, stacking e production. Epic tem precedência fixa',
      x => x && typeof x === 'object' && ['speech','dance','premium','stacking','production'].every(key => Number.isInteger(x[key]) && x[key] >= 1 && x[key] <= 99) && Object.keys(x).length === 5)
  },
  factory: {
    beltSpeed: number(2.55, .5, 7, 'Velocidade base em unidades lógicas por segundo'),
    rushMultiplier: number(1.3, 1, 2, 'Aceleração máxima de esteiras, estações e empilhador sob carga'),
    blockedMultiplier: number(.51, .15, 1, 'Redução com a saída cheia'),
    inputCapacity: count(3, 1, 12, 'Capacidade da entrada por linha'),
    beltCapacity: count(6, 1, 9, 'Capacidade da esteira por linha'),
    outputCapacity: count(2, 1, 2, 'Capacidade física das docas por linha'),
    stageSeconds: list([.65,.88,.62,.95,.88,.65,.66,.24], 'Oito durações das estações em segundos, cada uma entre 0,15 e 6',
      x => Array.isArray(x) && x.length === 8 && x.every(n => Number.isFinite(n) && n >= .15 && n <= 6)),
    stageDelaySeconds: seconds(.05, 0, .75, 'Pausa adicional entre operações'),
    robotSpeed: number(1, .4, 2.4, 'Multiplicador das microanimações dos operadores'),
    stackerSpeed: number(5.3, 2, 10, 'Velocidade de deslocamento do empilhador em unidades por segundo'),
    pyramidBase: count(4, 2, 5, 'Lado da base da pirâmide em caixas'),
    decorationDensity: number(1, 0, 1, 'Fração de adereços opcionais do cenário'),
    incidentsEnabled: flag(true, 'Ativa gestos e incidentes leves'),
    incidentChance: number(.2, 0, 1, 'Probabilidade de incidente por caixa'),
    idleGestureSeconds: seconds(12, 3, 60, 'Intervalo dos gestos em repouso'),
    lines: list([
      { style:'classic', accent:'#ffca42', housing:'#353942' },
      { style:'tech', accent:'#56efff', housing:'#e3eef3' },
      { style:'workshop', accent:'#ff9d52', housing:'#935d44' },
      { style:'experimental', accent:'#ff68bd', housing:'#693d8c' }
    ], 'Quatro objetos com style (classic, tech, workshop, experimental), accent e housing (#RRGGBB)',
      x => Array.isArray(x) && x.length === 4 && x.every(v => v && Object.keys(v).length === 3 && styles.includes(v.style) && color(v.accent) && color(v.housing)))
  },
  gifts: {
    shortCelebrationSeconds: seconds(7, 5, 8, 'Duração do agradecimento por presente comum'),
    defaultCelebrationDurationSeconds: seconds(36, 3, 60, 'Duração comum da dança'),
    musicDurationSeconds: seconds(36, 1, 60, 'Duração da música com sincronização desativada, limitada à duração da dança'),
    syncDanceWithMusic: flag(true, 'Dança e música usam o mesmo relógio'),
    pauseProductionDuringDance: flag(true, 'Pausa a produção durante o show completo'),
    resumeDelaySeconds: seconds(3.2, .5, 30, 'Janela de produção entre eventos'),
    pendingPerTier: count(32, 2, 128, 'Máximo por fila em memória. Excedentes continuam no registro'),
    pendingEpic: count(16, 1, 64, 'Máximo de Epic em memória'),
    maxAgeSeconds: seconds(240, 15, 3600, 'Presente comum acima desta idade deixa de gerar dança. Registro preservado'),
    tiers: list([30,300,2000], 'Três limiares crescentes em pontos, de 1 a 1000000',
      x => Array.isArray(x) && x.length === 3 && x.every((v,i) => Number.isInteger(v) && v >= 1 && v <= 1e6 && (!i || v > x[i-1]))),
    choreography: list({}, 'Mapa opcional de ID do presente para nome de coreografia',
      x => x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length <= 200 &&
        Object.entries(x).every(([key, value]) => /^\d{1,24}$/.test(key) && dances.includes(value)))
  },
  epicPianist: {
    force: number(1, .2, 2.5, 'Multiplicador da força da explosão'),
    gravity: number(14, 4, 35, 'Gravidade em unidades por segundo²'),
    restitution: number(.34, 0, .8, 'Fração da velocidade vertical devolvida no impacto'),
    shake: number(.018, 0, .08, 'Amplitude base do tremor em radianos'),
    anticipationSeconds: seconds(2.1, .4, 8, 'Tempo antes da explosão'),
    blastShotSeconds: seconds(1.28, .4, 6, 'Duração do plano da explosão'),
    angrySeconds: seconds(3.48, .8, 12, 'Duração da reação de raiva'),
    aftermathSeconds: seconds(1.54, .4, 8, 'Plano da área atingida antes da limpeza'),
    recoverySeconds: seconds(2.5, .5, 8, 'Tempo de desmaterialização'),
    screamEnabled: flag(true, 'Ativa o grito digital'),
    screamSeconds: seconds(.84, .15, 3, 'Duração do grito'),
    screamVolume: volume(.18, 'Volume independente do grito')
  },
  audio: {
    master: volume(.86, 'Volume geral'),
    background: volume(.19, 'Música ambiente'),
    donations: volume(.44, 'Músicas de presente'),
    voice: volume(.88, 'Voz do Chrono'),
    effects: volume(.65, 'Efeitos de som'),
    fadeInSeconds: seconds(.45, .05, 5, 'Entrada suave'),
    fadeOutSeconds: seconds(2.2, .05, 5, 'Saída suave'),
    voiceDucking: volume(.28, 'Fração da música preservada durante a fala'),
    giftDucking: volume(.15, 'Fração da música ambiente durante presentes'),
    order: choice('shuffle', ['shuffle','sequential'], 'Ordem de reprodução'),
    voiceLoadSeconds: seconds(4, 1, 15, 'Espera pela versão em áudio da resposta antes de usar síntese do navegador'),
    remoteVoice: flag(false, 'Ativa TTS remoto quando a chave estiver configurada'),
    ttsModel: words('gpt-4o-mini-tts', 100, 'Modelo de síntese remota'),
    ttsVoice: words('echo', 60, 'Voz de síntese remota'),
    localVoiceTimeoutSeconds: seconds(30, 5, 60, 'Prazo para geração da voz do Windows')
  },
  chat: {
    provider: choice('rules', ['rules','ollama','openai'], 'Provedor conversacional'),
    model: words('gpt-4.1-mini', 100, 'Modelo da OpenAI'),
    ollamaModel: words('llama3.2:3b', 100, 'Modelo local'),
    temperature: number(.72, 0, 2, 'Criatividade do modelo. Para OpenAI, só é enviada com gpt-4.1 ou gpt-4o'),
    personality: words('Operário orgulhoso, curioso e desastrado. Faz humor seco, leva o trabalho a sério e é apegado à pirâmide.', 600, 'Personalidade do Chrono'),
    memoryTurns: count(4, 1, 12, 'Trocas recentes guardadas por espectador'),
    memoryUsers: count(160, 8, 1000, 'Espectadores mantidos em memória'),
    memoryMinutes: count(20, 1, 120, 'Expiração das conversas em minutos'),
    messageChars: count(240, 16, 600, 'Limite de caracteres do comentário'),
    replyChars: count(112, 32, 240, 'Limite de caracteres da resposta falada'),
    cooldownMs: count(3500, 0, 60000, 'Intervalo entre respostas em ms'),
    viewerCooldownMs: count(2000, 0, 120000, 'Intervalo por espectador em ms'),
    maxPending: count(30, 2, 128, 'Comentários aguardando análise'),
    spamFilter: flag(true, 'Filtra spam, links e repetições longas'),
    questionWeight: count(6, 0, 20, 'Peso adicional de perguntas na fila'),
    timeoutMs: count(14000, 1000, 60000, 'Espera máxima pela IA em ms'),
    messageAgeSeconds: seconds(40, 8, 180, 'Idade máxima para analisar ou falar uma resposta'),
    ambientEnabled: flag(true, 'Ativa falas espontâneas da fábrica'),
    ambientIntervalSeconds: seconds(17, 6, 240, 'Intervalo médio entre falas contextuais'),
    recentLines: count(14, 4, 48, 'Falas recentes excluídas dos sorteios')
  },
  packing: {
    enabled: flag(true, 'Ativa o dispensador de proteção'),
    foamChance: volume(.48, 'Probabilidade de isopor'),
    ballsChance: volume(.68, 'Probabilidade de bolinhas'),
    minPieces: count(6, 1, 24, 'Quantidade mínima por caixa'),
    maxPieces: count(13, 1, 32, 'Quantidade máxima por caixa'),
    colors: list(['#ff525a','#48a9ff','#67db75','#ffcf48','#ff79ba','#a275ff'],
      'De uma a doze cores de bolinhas em #RRGGBB', x => Array.isArray(x) && x.length >= 1 && x.length <= 12 && x.every(color)),
    intensity: number(1, .25, 2.5, 'Altura relativa da queda pelo dispensador'),
    maxParticles: count(120, 12, 256, 'Limite de enchimento visível em todas as linhas'),
    fillSeconds: seconds(.62, .2, 2.5, 'Tempo reservado para encher depois de acomodar o avatar')
  },
  graphics: {
    ambientOcclusion: flag(true, 'Oclusão ambiental em tempo real'),
    bloom: flag(true, 'Brilho suave de luzes intensas'),
    reflections: flag(false, 'Reflexos nos materiais metálicos'),
    width: count(1080, 320, 3840, 'Largura da fábrica em pixels'),
    height: count(1920, 320, 3840, 'Altura da fábrica em pixels'),
    antialias: flag(true, 'Suavização de serrilhado'),
    shadows: choice('contact', ['contact','off'], 'Sombras de contato procedural'),
    particles: number(1, 0, 1, 'Fração das partículas de presente'),
    maxParticles: count(120, 12, 240, 'Capacidade do lote de partículas de presente'),
    geometry: choice('normal', ['low','normal'], 'Segmentação de esferas e funis'),
    materials: choice('normal', ['low','normal'], 'Materiais da oficina'),
    lightEffects: number(.65, 0, 1, 'Intensidade do bloom e da iluminação decorativa')
  }
};

export function defaults() {
  return Object.fromEntries(Object.entries(schema).map(([section, fields]) => [
    section, Object.fromEntries(Object.entries(fields).map(([key, spec]) => [key, structuredClone(spec.value)]))
  ]));
}

export function validateSettings(input) {
  const value = defaults();
  const issues = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { value, issues: ['Configuração deve ser um objeto JSON'] };
  for (const [section, fields] of Object.entries(input)) {
    if (section === '$comment' && typeof fields === 'string') continue;
    if (!Object.hasOwn(schema, section) || !fields || typeof fields !== 'object' || Array.isArray(fields)) {
      issues.push(section + ': seção desconhecida ou inválida');
      continue;
    }
    for (const [key, candidate] of Object.entries(fields)) {
      if (section==='camera' && key==='split' && candidate==='auto') {
        value.camera.split='on';
        continue;
      }
      if (section === 'graphics' && key === 'cinematic' && typeof candidate === 'boolean') {
        if (!Object.hasOwn(fields,'bloom')) value.graphics.bloom = candidate;
        continue;
      }
      const spec = Object.hasOwn(schema[section], key) ? schema[section][key] : null;
      if (spec?.valid(candidate)) value[section][key] = structuredClone(candidate);
      else issues.push(section + '.' + key + ': valor inválido ou chave desconhecida');
    }
  }
  if (value.packing.minPieces > value.packing.maxPieces) {
    issues.push('packing: mínimo acima do máximo');
    value.packing.minPieces = schema.packing.minPieces.value;
    value.packing.maxPieces = schema.packing.maxPieces.value;
  }
  if (value.camera.minDistance >= value.camera.maxDistance) {
    issues.push('camera: distância mínima acima do máximo');
    value.camera.minDistance = schema.camera.minDistance.value;
    value.camera.maxDistance = schema.camera.maxDistance.value;
  }
  return { value, issues };
}

export const settings = defaults();

export function applySettings(value) {
  for (const section of Object.keys(schema)) {
    if (value[section]) Object.assign(settings[section], value[section]);
  }
}

export function epicTimeline(config = settings.epicPianist) {
  const blast = config.anticipationSeconds;
  const reaction = blast + config.blastShotSeconds;
  const aftermath = reaction + config.angrySeconds;
  const cleanup = aftermath + config.aftermathSeconds;
  return { blast, reaction, aftermath, cleanup, end: cleanup + config.recoverySeconds };
}

export function celebrationTimeline(config = settings.gifts) {
  const duration = config.defaultCelebrationDurationSeconds;
  return { duration, musicDuration: config.syncDanceWithMusic ? duration : Math.min(duration, config.musicDurationSeconds) };
}
