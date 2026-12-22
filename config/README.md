# Configuração do CHRONO.BOT V4

Edite o arquivo **config/config.json**. Para aplicar a edição manual pelo painel, abra **http://127.0.0.1:3000/painel** e use **Recarregar do arquivo** em **Configurações avançadas**.
No painel, **Validar e salvar** verifica o JSON antes de gravar e aplica a recarga. **Preencher padrões** preenche o editor para revisão.

Campos estruturais marcados **Reiniciar** precisam de reinício do Node e recarga da fonte de navegador. A recarga preserva esses valores em execução e informa quais ficaram pendentes. Etapas, danças e Epics já iniciados conservam seus tempos. Volumes e câmera respondem à recarga.

Campos ausentes usam os padrões. Na leitura do arquivo, campos inválidos usam padrões e aparecem no painel. Se o JSON estiver ilegível durante uma recarga, a configuração em execução permanece. O editor rejeita chaves desconhecidas e valores inválidos.

Segredos como OPENAI_API_KEY e EULER_SIGN_API_KEY ficam em .env. Parâmetros legados do .env para IA, voz e cooldown só são usados quando o campo correspondente está ausente no JSON. O painel identifica esses parâmetros. Uma chave sozinha não ativa o serviço pago.

Em demo auto, TIKTOK_USERNAME vazio ativa o simulador. O valor on força o simulador e off desativa os botões de teste. O painel de operação fica disponível em localhost em todos os modos. Os botões de teste enviam eventos à sessão de demonstração.

A capacidade de cada pirâmide é a soma das áreas de suas camadas. Com bases 2, 3, 4 e 5, cada plataforma guarda 5, 14, 30 e 55 caixas, respectivamente. Existem até três plataformas.

Coreografias válidas por ID em gifts.choreography são nod, salute, shuffle, robot, twist, floss, gangnam, macarena, breakdance, victory, npc, romance, chicken, shame, screw, boss, wifi, treadmill, drama, tax, pigeon, printer, late, microwave, error404, banana.

A ordem dos valores de factory.stageSeconds é recebimento, funil, preparação do papelão, empacotamento, selagem, impressão, inspeção e expedição. Os oito processos mantêm a mesma lógica nas quatro linhas.

Consulte as instruções de IA, voz, músicas e OBS no [guia da versão self-hosted](../docs/self-hosted.pt-BR.md).

## general

| Opção | Padrão | Comportamento e unidade | Aplicação |
| --- | --- | --- | --- |
| fps | 30 | Limite da renderização em FPS (15–60), ajustável no painel | Imediato pelo painel |
| simulationSpeed | 1 | Multiplicador de tempo da produção (0.25–4) | Recarga |
| demo | "auto" | Fonte de eventos (auto, on, off) | Reiniciar |
| debug | false | Publica diagnóstico detalhado da cena (true/false) | Recarga |
| maxActiveObjects | 32 | Cargas em movimento, incluindo docas e empilhador (4–36) | Recarga |
| followerBuffer | 96 | Seguidores no buffer do navegador (8–512) | Recarga |
| speechQueue | 15 | Falas na fila do navegador (2–64) | Recarga |
| captions | true | Legendas das falas na transmissão | Imediato pelo painel |
| pollMs | 680 | Intervalo de leitura dos eventos em ms (200–5000) | Reiniciar |

## camera

| Opção | Padrão | Comportamento e unidade | Aplicação |
| --- | --- | --- | --- |
| dynamic | true | Alterna planos conforme a atividade (true/false) | Recarga |
| fov | 43 | Campo de visão vertical em graus (30–65) | Recarga |
| minDistance | 3.2 | Distância mínima em unidades da cena (2–8) | Recarga |
| maxDistance | 39 | Distância máxima dos planos de trabalho em unidades da cena (20–65) | Recarga |
| presentationDistance | 112 | Teto do plano geral de apresentação em unidades (65–160) | Recarga |
| distanceScale | 1 | Multiplicador padrão de distância dos planos de trabalho (0.72–1.25) | Recarga |
| presentationSeconds | 2 | Duração do plano geral, segundos (0.5–5) | Recarga |
| presentationIntervalSeconds | 96 | Intervalo mínimo entre planos gerais, segundos (20–600) | Recarga |
| idleShotSeconds | 7 | Permanência por plano de repouso, segundos (3–20) | Recarga |
| closeIntervalSeconds | 8 | Intervalo mínimo entre novos closes de produção, segundos (2–30) | Recarga |
| focusSeconds | 7.5 | Duração máxima do close em uma carga, segundos (2–20) | Recarga |
| transitionSeconds | 1.55 | Tempo base de transição entre planos, segundos (0.2–4) | Recarga |
| damping | 6 | Suavização exponencial, coeficiente por segundo (1–15) | Recarga |
| margin | 0.86 | Fração do quadro ocupada no enquadramento por limites (0.7–0.98) | Recarga |
| priorities | {"speech":70,"dance":60,"premium":90,"stacking":50,"production":40} | Pesos 1–99 de speech, dance, premium, stacking e production. Epic tem precedência fixa | Recarga |

## factory

| Opção | Padrão | Comportamento e unidade | Aplicação |
| --- | --- | --- | --- |
| beltSpeed | 2.55 | Velocidade base em unidades lógicas por segundo (0.5–7) | Recarga |
| rushMultiplier | 1.3 | Aceleração máxima de esteiras, estações e empilhador sob carga (1–2) | Recarga |
| blockedMultiplier | 0.51 | Redução com a saída cheia (0.15–1) | Recarga |
| inputCapacity | 3 | Capacidade da entrada por linha (1–12) | Recarga |
| beltCapacity | 6 | Capacidade da esteira por linha (1–9) | Recarga |
| outputCapacity | 2 | Capacidade física das docas por linha (1–2) | Recarga |
| stageSeconds | [0.65,0.88,0.62,0.95,0.88,0.65,0.66,0.24] | Oito durações das estações em segundos, cada uma entre 0,15 e 6 | Recarga |
| stageDelaySeconds | 0.05 | Pausa adicional entre operações, segundos (0–0.75) | Recarga |
| robotSpeed | 1 | Multiplicador das microanimações dos operadores (0.4–2.4) | Recarga |
| stackerSpeed | 5.3 | Velocidade de deslocamento do empilhador em unidades por segundo (2–10) | Recarga |
| pyramidBase | 4 | Lado da base da pirâmide em caixas (2–5) | Reiniciar |
| decorationDensity | 1 | Fração de adereços opcionais do cenário (0–1) | Reiniciar |
| incidentsEnabled | true | Ativa gestos e incidentes leves (true/false) | Recarga |
| incidentChance | 0.2 | Probabilidade de incidente por caixa (0–1) | Recarga |
| idleGestureSeconds | 12 | Intervalo dos gestos em repouso, segundos (3–60) | Recarga |
| lines | [{"style":"classic","accent":"#ffca42","housing":"#353942"},{"style":"tech","accent":"#56efff","housing":"#e3eef3"},{"style":"workshop","accent":"#ff9d52","housing":"#935d44"},{"style":"experimental","accent":"#ff68bd","housing":"#693d8c"}] | Quatro objetos com style (classic, tech, workshop, experimental), accent e housing (#RRGGBB) | Reiniciar |

## gifts

| Opção | Padrão | Comportamento e unidade | Aplicação |
| --- | --- | --- | --- |
| shortCelebrationSeconds | 7 | Duração do agradecimento por presente comum (5–8 s) | Recarga |
| defaultCelebrationDurationSeconds | 36 | Duração do show completo, segundos (3–60) | Recarga |
| musicDurationSeconds | 36 | Duração da música com sincronização desativada, limitada à duração da dança, segundos (1–60) | Recarga |
| syncDanceWithMusic | true | Dança e música usam o mesmo relógio (true/false) | Recarga |
| pauseProductionDuringDance | true | Pausa a produção durante o show completo (true/false) | Recarga |
| resumeDelaySeconds | 3.2 | Janela de produção entre eventos, segundos (0.5–30) | Recarga |
| pendingPerTier | 32 | Máximo por fila em memória. Excedentes continuam no registro (2–128) | Recarga |
| pendingEpic | 16 | Máximo de Epic em memória (1–64) | Recarga |
| maxAgeSeconds | 240 | Presente comum acima desta idade deixa de gerar dança. Registro preservado, segundos (15–3600) | Recarga |
| tiers | [30,300,2000] | Três limiares crescentes em pontos, de 1 a 1000000 | Reiniciar |
| choreography | {} | Mapa opcional de ID do presente para nome de coreografia | Recarga |

## epicPianist

| Opção | Padrão | Comportamento e unidade | Aplicação |
| --- | --- | --- | --- |
| force | 1 | Multiplicador da força da explosão (0.2–2.5) | Recarga |
| gravity | 14 | Gravidade em unidades por segundo² (4–35) | Recarga |
| restitution | 0.34 | Fração da velocidade vertical devolvida no impacto (0–0.8) | Recarga |
| shake | 0.018 | Amplitude base do tremor em radianos (0–0.08) | Recarga |
| anticipationSeconds | 2.1 | Tempo antes da explosão, segundos (0.4–8) | Recarga |
| blastShotSeconds | 1.28 | Duração do plano da explosão, segundos (0.4–6) | Recarga |
| angrySeconds | 3.48 | Duração da reação de raiva, segundos (0.8–12) | Recarga |
| aftermathSeconds | 1.54 | Plano da área atingida antes da limpeza, segundos (0.4–8) | Recarga |
| recoverySeconds | 2.5 | Tempo de desmaterialização, segundos (0.5–8) | Recarga |
| screamEnabled | true | Ativa o grito digital (true/false) | Recarga |
| screamSeconds | 0.84 | Duração do grito, segundos (0.15–3) | Recarga |
| screamVolume | 0.18 | Volume independente do grito, ganho linear (0–1) | Recarga |

## audio

| Opção | Padrão | Comportamento e unidade | Aplicação |
| --- | --- | --- | --- |
| master | 0.86 | Volume geral, ganho linear (0–1) | Recarga |
| background | 0.19 | Música ambiente, ganho linear (0–1) | Recarga |
| donations | 0.44 | Músicas de presente, ganho linear (0–1) | Recarga |
| voice | 0.88 | Voz do Chrono, ganho linear (0–1) | Recarga |
| effects | 0.65 | Efeitos de som, ganho linear (0–1) | Recarga |
| fadeInSeconds | 0.45 | Entrada suave, segundos (0.05–5) | Recarga |
| fadeOutSeconds | 2.2 | Saída suave, segundos (0.05–5) | Recarga |
| voiceDucking | 0.28 | Fração da música preservada durante a fala, ganho linear (0–1) | Recarga |
| giftDucking | 0.15 | Fração da música ambiente durante presentes, ganho linear (0–1) | Recarga |
| order | "shuffle" | Ordem de reprodução (shuffle, sequential) | Recarga |
| voiceLoadSeconds | 4 | Espera pela versão em áudio da resposta antes de usar síntese do navegador, segundos (1–15) | Recarga |
| remoteVoice | false | Ativa TTS remoto quando a chave estiver configurada (true/false) | Recarga |
| ttsModel | "gpt-4o-mini-tts" | Modelo de síntese remota (até 100 caracteres) | Recarga |
| ttsVoice | "echo" | Voz de síntese remota (até 60 caracteres) | Recarga |
| localVoiceTimeoutSeconds | 30 | Prazo para geração da voz do Windows, segundos (5–60) | Recarga |

## chat

| Opção | Padrão | Comportamento e unidade | Aplicação |
| --- | --- | --- | --- |
| provider | "rules" | Provedor conversacional (rules, ollama, openai) | Recarga |
| model | "gpt-4.1-mini" | Modelo da OpenAI (até 100 caracteres) | Recarga |
| ollamaModel | "llama3.2:3b" | Modelo local (até 100 caracteres) | Recarga |
| temperature | 0.72 | Criatividade do modelo. Para OpenAI, só é enviada com gpt-4.1 ou gpt-4o (0–2) | Recarga |
| personality | "Operário orgulhoso, curioso e desastrado. Faz humor seco, leva o trabalho a sério e é apegado à pirâmide." | Personalidade do Chrono (até 600 caracteres) | Recarga |
| memoryTurns | 4 | Trocas recentes guardadas por espectador (1–12) | Recarga |
| memoryUsers | 160 | Espectadores mantidos em memória (8–1000) | Recarga |
| memoryMinutes | 20 | Expiração das conversas em minutos (1–120) | Recarga |
| messageChars | 240 | Limite de caracteres do comentário (16–600) | Recarga |
| replyChars | 190 | Limite de caracteres da resposta falada (32–240) | Recarga |
| cooldownMs | 3500 | Intervalo entre respostas em ms (0–60000) | Recarga |
| viewerCooldownMs | 2000 | Intervalo por espectador em ms (0–120000) | Recarga |
| maxPending | 30 | Comentários aguardando análise (2–128) | Recarga |
| spamFilter | true | Filtra spam, links e repetições longas (true/false) | Recarga |
| questionWeight | 6 | Peso adicional de perguntas na fila (0–20) | Recarga |
| timeoutMs | 14000 | Espera máxima pela IA em ms (1000–60000) | Recarga |
| messageAgeSeconds | 40 | Idade máxima para analisar ou falar uma resposta, segundos (8–180) | Recarga |
| ambientEnabled | true | Ativa falas espontâneas da fábrica (true/false) | Recarga |
| ambientIntervalSeconds | 29 | Intervalo médio entre falas contextuais, segundos (6–240) | Recarga |
| recentLines | 14 | Falas recentes excluídas dos sorteios (4–48) | Recarga |

## packing

| Opção | Padrão | Comportamento e unidade | Aplicação |
| --- | --- | --- | --- |
| enabled | true | Ativa o dispensador de proteção (true/false) | Recarga |
| foamChance | 0.48 | Probabilidade de isopor, ganho linear (0–1) | Recarga |
| ballsChance | 0.68 | Probabilidade de bolinhas, ganho linear (0–1) | Recarga |
| minPieces | 6 | Quantidade mínima por caixa (1–24) | Recarga |
| maxPieces | 13 | Quantidade máxima por caixa (1–32) | Recarga |
| colors | ["#ff525a","#48a9ff","#67db75","#ffcf48","#ff79ba","#a275ff"] | De uma a doze cores de bolinhas em #RRGGBB | Recarga |
| intensity | 1 | Altura relativa da queda pelo dispensador (0.25–2.5) | Recarga |
| maxParticles | 120 | Limite de enchimento visível em todas as linhas (12–256) | Reiniciar |
| fillSeconds | 0.62 | Tempo reservado para encher depois de acomodar o avatar, segundos (0.2–2.5) | Recarga |

## graphics

| Opção | Padrão | Comportamento e unidade | Aplicação |
| --- | --- | --- | --- |
| width | 1080 | Largura em pixels (320–3840) | Imediato pelo painel |
| height | 1920 | Altura em pixels (320–3840) | Imediato pelo painel |
| antialias | true | Suavização de serrilhado na imagem final | Imediato |
| ambientOcclusion | true | Oclusão ambiental baseada na profundidade da cena | Imediato |
| bloom | true | Brilho suave ao redor das luzes fortes | Imediato |
| reflections | false | Reflexos do ambiente nos materiais | Imediato |
| shadows | "contact" | Sombras de contato procedural (contact, off) | Reiniciar |
| particles | 1 | Fração das partículas de presente (0–1) | Recarga |
| maxParticles | 120 | Capacidade do lote de partículas de presente (12–240) | Reiniciar |
| geometry | "normal" | Segmentação de esferas e funis (low, normal) | Reiniciar |
| materials | "normal" | Materiais da oficina (low, normal) | Reiniciar |
| lightEffects | 0.65 | Intensidade do bloom e da iluminação decorativa (0–1) | Recarga |

## CHAOS Update

O painel em modo de demonstração permite selecionar cada cena e coreografia. Um elenco pode reservar uma única cena por vez. Presentes prioritários e chat devolvem os atores às tarefas antes de novas cenas. A mesma seed reproduz sorteios sob as mesmas condições de atividade.

As opções de perfil afetam a aparência após reinício e recarga da fonte. Afinidades partem da configuração e variam discretamente durante a sessão. O volume e a duração do grito continuam em epicPianist. A voz da fonte do OBS precisa de áudio ativo na própria página.

### robots

| Opção | Comportamento e unidade | Padrão |
| --- | --- | --- |
| profiles | Atributos de aparência, função e comportamento por personagem (reiniciar) | Veja config.example.json |
| relationships | Afinidade dirigida por par no formato mimi:bip, de -1 a 1 | Veja config.example.json |
| expressionScale | Ampliação das expressões (0.8–1.1) | 1 |

### events

| Opção | Comportamento e unidade | Padrão |
| --- | --- | --- |
| enabled | Ativa acontecimentos espontâneos (true/false) | true |
| chaos | Encurta os intervalos e aumenta a frequência de eventos raros (true/false) | false |
| seed | Seed de depuração. Zero usa uma seed automática (0–4294967295) | 0 |
| intervalSeconds | Intervalo médio entre cenas, segundos (4–180) | 24 |
| maxDurationSeconds | Limite de tempo de uma cena, segundos (7–20) | 13 |
| cooldown | Intervalo por tipo de cena, segundos (0–900) | 125 |
| actorCooldown | Descanso por robô após a cena, segundos (0–180) | 18 |
| history | Quantidade de tipos recentes evitados (1–16) | 5 |
| weights | Multiplicador de peso por ID de cena, de 0 a 5 | Veja config.example.json |
| disguise | Disfarce. Peso 0–2 e intervalo mínimo 0–3600 s | Veja config.example.json |
| oil | Vazamento. Peso 0–2 e intervalo mínimo 0–3600 s | Veja config.example.json |
| thief | Ladrão. Peso 0–2 e intervalo mínimo 0–3600 s | Veja config.example.json |
| closeUps | Chance de usar close dramático em cenas especiais (0–1) | 0.6 |
| socialPriority | Prioridade de câmera para cenas sociais (0–100) | 57 |
| rarePriority | Prioridade de câmera para cenas raras (0–100) | 66 |

### dance

| Opção | Comportamento e unidade | Padrão |
| --- | --- | --- |
| cringeLevel | Exagero das poses (0–1) | 0.85 |
| variation | Variação por execução e personagem (0–1) | 0.35 |

### dialogue

| Opção | Comportamento e unidade | Padrão |
| --- | --- | --- |
| robotsEnabled | Ativa diálogos entre robôs (true/false) | true |
| ollamaScenes | Permite improvisos locais ocasionais em cenas sociais (true/false) | false |
| nonsenseLevel | Intensidade de nonsense em situações cômicas (0–1) | 0.76 |
| spontaneousFrequency | Chance de uma cena ter fala (0–1) | 0.75 |
