# ChronoBot self-hosted para TikTok LIVE

Use `npm start` para o fluxo original com servidor e painel de operação. As seções seguintes descrevem essa versão. [Voltar ao README](../README.pt-BR.md).

**Use uma Fonte de navegador do OBS Studio em 1080 × 1920 (9:16).** A fábrica renderiza a 30 FPS por padrão, com limite ajustável de 15 a 60 FPS no painel.

## Recursos

- **Elenco V4:** sete funcionários com modelos, trejeitos e afinidades próprias, mais o ladrão cenográfico Sumiço e o patrão Seu Parafuso. O painel de demonstração permite executar 37 cenas e 26 coreografias.
- **Modo CHAOS:** ajuste `events.chaos` no JSON para intervalos menores. Use `events.seed` para repetir o sorteio sob as mesmas condições de produção.
- **Grito 8-bit:** **TESTAR GRITO 8-BIT** no painel toca o mesmo efeito usado na explosão. A página da fábrica indica quando a reprodução pede ativação de áudio. A fonte de navegador do OBS tem sua própria sessão de áudio.
- **Diálogo entre robôs:** roteiros locais são usados por padrão. `dialogue.ollamaScenes` permite improvisos com o Ollama configurado e o chat livre.

- **Fábrica 3D:** quatro linhas com oito etapas abastecem o empilhador central. Cada linha tem máquinas e movimentos próprios. Um dispensador protege o avatar com isopor, bolinhas ou ambos antes da selagem.
- **Câmera automática:** alterna entre a linha, o empilhador e o Chrono durante as falas. Presentes de alto valor e eventos especiais recebem prioridade.
- **Seguidores:** cada evento `FOLLOW` cria um bonequinho com aparência fictícia e uma placa presa à caixa com o identificador público do seguidor. Entre eventos, os robôs aguardam a próxima carga. O modo demo permite simular seguidores.
- **Chat:** Chrono prioriza perguntas recentes e, com Ollama ou OpenAI, usa memória curta por espectador e contexto da fábrica. O modo de regras responde a um conjunto limitado de perguntas.
- **Voz e legendas:** cada robô tem um timbre fixo no Chatterbox V3 pt-BR. Roteiros usam áudio pré-gerado. Respostas ao chat são preparadas em segundo plano enquanto a fábrica continua.
- **Presentes:** Bip agradece presentes comuns com um aceno de 7 segundos enquanto a produção continua. Acima de 400 pontos por unidade, o palco tem três planos e figurino por faixa, com 36 segundos por padrão. O Epic Pianist lança as caixas, toca um grito 8-bit no impacto e inicia a limpeza.
- **Áudio:** playlist ambiente contínua com redução suave do volume durante falas e presentes. O painel local exibe o estado do mixer e permite ajustar os volumes.
- Contabilização de `repeatCount` incremental de presentes em sequência, sem contabilizar várias vezes o mesmo progresso/finalização.
- **Top 7 da live:** exibe foto, nome e pontuação no canto direito. O ranking usa presentes e interações da sessão atual.
- **Videoclipes:** reprodução manual pelo painel por padrão, com agendamento opcional. Imagem e áudio entram e saem com fade. A fábrica fica muda durante o clipe.
- **Interação com o público:** o painel abre votações para escolher uma cena com o patrão ou a jogada do Bip. O chat vota com A, B ou C conforme as opções mostradas. Os robôs também podem falar olhando para a câmera. A seção mostra o tempo do follow até o aviso e do fim da votação até a cena.
- Dados de ranking persistidos em `data/stats.json`; chats **não** são salvos.
- Simulador local de chat e presentes, mesmo sem uma conta TikTok em LIVE.

## Instalação

**Pré-requisitos:** Node.js 20+, OBS Studio; para eventos reais, conta elegível a fazer TikTok LIVE. A integração `tiktok-live-connector` é não oficial, sujeita a mudanças e limites do serviço de assinatura (Euler Stream).

```bash
npm install
cp .env.example .env
npm start
```

No Windows PowerShell, use `Copy-Item .env.example .env` se ainda não existir um `.env`.

No Windows, `npm start` abre duas janelas do Chrome sem bordas, lado a lado na altura disponível acima da barra de tarefas. Use `http://127.0.0.1:3000/` para a transmissão e `http://127.0.0.1:3000/painel` para a operação. **Alt+F4** fecha a janela em foco. A opção **Iniciar com o Windows** abre o Chrono ao entrar na conta do Windows.

Enquanto o iniciador estiver rodando, ele monitora alterações no código e nos arquivos do projeto e reinicia o servidor. Alterações na interface também recarregam a página. O ajuste de resolução feito no painel é aplicado na hora e gravado em `config/config.json`.

Em **Eventos**, escolha Páscoa, Halloween, Natal ou Dia dos Namorados. Nos intervalos da produção, Byte e Bip alternam pedra, papel e tesoura, jogo da velha e cubo mágico com as cenas normais.
Na mesma seção, é possível testar a pane da esteira e escolher entre câmera única e tela dividida fixa. Na divisão, o quadro superior ocupa 35% e acompanha as esteiras e os processos. O quadro inferior acompanha o Chrono, a pirâmide e os eventos da live.

Os botões **Novo seguidor** e **100 seguidores** sorteiam nomes e tipos de boneco do catálogo fictício em `config/seguidores-teste.json`. Uma rajada usa 100 nomes distintos.

Para conectar à sua LIVE, edite o `.env`:

```dotenv
TIKTOK_USERNAME=seu_usuario_sem_arroba
```

Para usar o TikFinity Desktop, conecte a LIVE pelo aplicativo no mesmo computador e defina `TIKTOK_PROVIDER=tikfinity` no `.env`. Reinicie o Chrono. Nesse modo ele lê os eventos do WebSocket local do TikFinity e dispensa a chave Euler. O painel indica `live` após receber o primeiro evento. [API de eventos do TikFinity](https://tikfinity.zerody.one/tiktok/dapi)

### Configuração e IA

Edite `config/config.json` no painel local ou no editor de texto. A referência inclui os valores, as unidades e as opções que exigem reinício. Use **Recarregar** no painel após editar o arquivo manualmente. [Referência de configuração](../config/README.md)

#### Chatterbox V3 em português brasileiro

Em uma instalação nova no Windows, com PowerShell 7, `uv`, `hf`, FFmpeg com Rubber Band e uma voz pt-BR do Windows, execute:

```powershell
pwsh -NoProfile -File scripts/setup-chatterbox.ps1
```

Reinicie o servidor. A instalação baixa os pesos oficiais em `data/chatterbox/model` e cria nove referências sintéticas de voz. O Windows é usado para montar essas referências durante a instalação. A síntese roda localmente na CPU com os pesos pt-BR.

Execute `npm run voice:presets` para preparar o catálogo ou continuar de onde parou. O painel mostra o número de áudios prontos. A primeira preparação pode levar horas na CPU porque cada combinação de personagem e fala é renderizada separadamente. A fábrica usa os áudios já concluídos enquanto o restante é preparado.

Use `node scripts/prerender-voices.mjs --audience` para preparar só as falas para o público e as da cena Caixa escondida.

No **Painel do Chrono → Voz → Ajustar voz por robô**, selecione um personagem e use **Ouvir teste**. **Salvar ajustes** aplica tom, velocidade e volume. Para usar uma nova gravação em PT-BR ou mudar a expressividade, salve e clique em **Preparar voz para a live**, de preferência antes da transmissão. A voz nova entra quando todas as falas do robô estiverem prontas. Se fechar o aplicativo durante a preparação, use o mesmo botão para continuar pelos áudios que faltam. Os ajustes ficam em `data/chatterbox/studio.json`.

As vozes locais são instaladas com `powershell -ExecutionPolicy Bypass -File scripts/setup-light-voices.ps1`. O catálogo combina Piper (Cadu, Jeff e Faber) e Kokoro (Dora, Alex e Santa, mais três misturas fixas). Novas instalações usam uma identidade estável por robô. Perfis salvos anteriormente continuam disponíveis no painel. Selecione **Voz em português brasileiro**, ou **Gravação de referência · Chatterbox** para usar um áudio importado. A expressividade está disponível para o Chatterbox.

Em **Voz → Ajustar voz por robô → Filtros robóticos**, ajuste voz metálica, duplicação eletrônica, rádio, textura digital e frequência metálica. Cada personagem começa com uma combinação própria. **Ouvir teste** usa os pesos atuais e **Salvar ajustes** os conserva entre reinícios. Os filtros também usam o cache final de áudio e preservam as marcas das legendas. **Preparar voz para a live** prepara os filtros de todas as falas daquele personagem.

`npm run voice:presets` prepara os roteiros com as vozes ativas. As respostas novas usam o mesmo motor e timbre do personagem, com uma fila e um thread de inferência. Os modelos são liberados após ociosidade. Os áudios originais ficam em `data/piper/cache` e os ajustes finais de tom, velocidade e volume em `data/chatterbox/mixed`. O processamento do mesmo áudio com os mesmos ajustes ocorre uma vez, inclusive entre reinícios.

Os cartões dos modelos Piper ficam junto aos downloads. Cadu e Jeff usam gravações CC0 e base rdh. Faber usa gravações CC0 e base Hi-Fi TTS de Cori Samuel (OpenSLR, CC BY 4.0). Kokoro-82M usa Apache 2.0. Fontes e licenças estão nos [cartões do Piper](https://huggingface.co/rhasspy/piper-voices/tree/6b9cfaacb4fb2e02a9621227e3c1a48bec9710c3/pt/pt_BR), no [Hi-Fi TTS](https://www.openslr.org/109/) e no [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M).

### Legendas

A seção **Legendas** do painel permite ligar a exibição, destacar a palavra falada e escolher as cores do texto, do destaque e do contorno, além de tamanho e espessura. **Salvar legendas** aplica o estilo e persiste as escolhas em `config/config.json`. A fonte Barlow Semi Condensed é carregada do próprio projeto, com licença em `public/fonts/OFL-Barlow.txt`.

Piper e Kokoro guardam as marcas de palavra junto ao áudio pré-gerado. A leitura acompanha o tempo do player, incluindo pausas, e os ajustes de velocidade também corrigem as marcas. Áudios de outros motores que não tenham marcas usam uma estimativa. As legendas são apresentadas em trechos curtos para facilitar a leitura no celular.

### Recarga e limpeza

O aspirador Pózinho circula pela fábrica e muda de direção ao encontrar máquinas, plataformas, caixas no chão e robôs. Durante períodos de quietude, um robô pode usar a tomada na base da pilha ou conectar o aspirador. A recarga ocupa um personagem por vez, usa os corredores livres e termina com o retorno ao posto. Chegada de seguidores e eventos pendentes interrompem a pausa e priorizam a volta ao trabalho.

### Caixa rebelde e testes de cenas

Ao transportar uma caixa, o Chrono pode ser interrompido por um seguidor que sai da embalagem. A conversa usa os presentes registrados pelo bot, incluindo o histórico salvo por ID ou nome de usuário. Quem presenteou ganha um abraço e volta à caixa para continuar a produção. O outro final é uma sequência de desenho animado com chute, voo, rosto na tela e deslizamento para fora.

O chute tem preparação curta, contato e recuperação da perna. O voo dura cerca de 0,28 segundo. No impacto, a própria pessoa em 3D é renderizada sobre as duas câmeras, comprime o rosto, apoia as mãos e escorrega para fora. O som de batida no vidro é sintetizado localmente e toca uma vez no contato, usando o volume de efeitos do painel.

Em **Cenas e coreografias**, os cartões com ícones estão ordenados alfabeticamente e podem ser filtrados pela busca. Há testes dos dois finais da caixa rebelde, jogos, recargas, pane, atualização, falas ao público, votações, Epic e danças. Testes de resposta forçada valem para seguidores simulados. Seguidores reais e importados mantêm a resposta baseada no histórico registrado.

As pessoas exibem a foto de perfil na camiseta quando ela está disponível pelo TikTok. Enquanto a imagem carrega ou quando ela não está disponível, a estampa mostra a inicial do seguidor.

### Videoclipes

Coloque arquivos MP4, WebM, M4V ou OGV em `public/videoclipes`. Na seção **Videoclipes**, use **Tocar aleatório agora** ou ative **Tocar automaticamente** e escolha um intervalo. A contagem reinicia quando um clipe começa.

Use `npm run video:optimize` após adicionar clipes pesados. Com FFmpeg instalado, o comando prepara cópias H.264 a 30 FPS em `data/clip-proxies`. O servidor usa essas cópias automaticamente e preserva os originais. Durante o clipe, o navegador suspende o trabalho 3D até a fábrica voltar à tela.

### Fila de seguidores

No painel, abra **Importar seguidores para a fila**. Selecione o JSON ou TXT de seguidores exportado pelo TikTok ou cole os nomes de usuário, um por linha. A caixa recebe a foto quando o evento ou a importação traz uma URL de avatar compatível, ou quando o Chrono já viu essa foto na sessão. A exportação padrão do TikTok fornece os nomes da lista de seguidores. [Campos do arquivo TikTok](https://developers.tiktok.com/docs/en/data-portability-data-types)

#### Ollama local

1. Instale o [Ollama](https://ollama.com/download) no Windows.
2. Execute `ollama pull llama3.2:3b` e certifique-se de que o serviço esteja ativo.
3. No JSON, defina `chat.provider` como `ollama` e `chat.ollamaModel` como `llama3.2:3b`. Salve no painel e acompanhe o estado no campo **IA**.

O Ollama usa CPU/GPU e RAM, que também atendem o OBS.

#### OpenAI API opcional

```dotenv
OPENAI_API_KEY=sua_chave_da_api
```

Defina `chat.provider` como `openai` e escolha `chat.model` no JSON. Reinicie o Node após adicionar a chave ao `.env`. A API de texto é cobrada por uso. Em instalações sem Chatterbox, `audio.remoteVoice` habilita a opção de síntese paga. A chave permanece no servidor.

O arquivo `.env` nunca deve ser versionado.

### Exemplo mínimo da LIVE (sem IA, sem custos de API)

```dotenv
TIKTOK_USERNAME=seu_usuario_sem_arroba
```

Mantenha `chat.provider` em `rules` e `audio.remoteVoice` em `false` para rodar sem chamadas à API de IA. O painel mostra o provedor ativo e o estado da voz.

No **OBS**, use a mesma resolução escolhida no painel para o vídeo base, a saída e a **Fonte de navegador**. O padrão é **1080 × 1920**. Use a URL `http://127.0.0.1:3000/` e ajuste a taxa da fonte para pelo menos o limite de FPS escolhido no painel. Habilite o áudio da fonte para transmitir a voz e os sons dos presentes.

Por padrão o servidor escuta em `127.0.0.1` e os comandos do painel exigem acesso local. O robô responde aos comentários na própria LIVE.

## Ranking e limitações

O Top 7 ordena os pontos de presentes da sessão atual. Comentários, curtidas e novos seguidores contam como interações e desempatam a pontuação. Quem interage pode entrar no ranking mesmo com zero pontos. O placar acumulado permanece em `data/stats.json`.

Os pontos são calculados por `quantidade de presentes × diamondCount` quando a biblioteca fornece esse campo. Pode não haver informação de valor para certos presentes: eles são agradecidos mesmo com `0` pontos. **Não converta esses pontos em receita ou moeda real.**

A biblioteca de integração pode falhar ou perder eventos se o TikTok modificar o protocolo. Não há garantia de 100% de captação, e o status da sala pode ser temporariamente indisponível. O OBS e o servidor precisam permanecer ligados durante a transmissão.

## Custos e monetização

Presentes são voluntários. A monetização depende de elegibilidade, da política de itens virtuais e dos requisitos do TikTok; não há garantia de receita. Evite recompensas financeiras fictícias, pedidos insistentes de presentes e conteúdo que faça parecer que doações demo ocorreram de verdade. Divulgue que o personagem é virtual/usa IA e siga a política de conteúdo sintético do TikTok, quando aplicável.

## Testes

```bash
npm run check
npm test
```

## Fontes técnicas

- [TikTok Live Connector (Node, não oficial)](https://github.com/zerodytrash/TikTok-Live-Connector) — eventos, changelog e limitações.
- [Guia de presentes e streaks](https://ttlc.docs.isaackogan.com/guides/gifts/) — contagem cumulativa.
- [Viewer data e limitações](https://ttlc.docs.isaackogan.com/guides/room-data/) — ausência de presença exata.
- [OBS Browser Source](https://obsproject.com/kb/browser-source) — fonte de navegador.
- [TikTok: Diamantes](https://support.tiktok.com/pt_BR/business-and-creator/video-gifts-on-tiktok/diamonds) — requisitos/recompensas.
- [TikTok: Conteúdo gerado por IA](https://support.tiktok.com/en/using-tiktok/creating-videos/ai-generated-content) — rotulagem.

### Testes visuais

1. Inicie com `npm start` e `TIKTOK_USERNAME` vazio. Abra **Testar no simulador** e selecione **Velocidade 12×** para acelerar a fila. Use a fábrica em velocidade normal para conferir os enquadramentos e o áudio.
2. Envie **Rajada de 100 seguidores**. Acompanhe os quatro contadores de linha até **100 empilhadas** e **0 em espera**.
3. Envie **Rosa**, **Confete**, **Fogos** e **Festival**. Compare as danças. Envie vários presentes em sequência para conferir a prioridade e o intervalo de produção.
4. Envie **Epic Pianist** com uma pirâmide já montada. Confira o aviso, a explosão, o rosto `>:(` e a recuperação. Envie outro seguidor e aguarde a primeira caixa da nova pirâmide.
5. Envie uma mensagem em **Voz**. Se o navegador bloquear a reprodução, clique em **Ativar voz e música**.

## Limites

A instalação do jogo não cria uma LIVE por si só; o OBS precisa transmitir por um método permitido à conta TikTok. O cenário é uma simulação estética; ninguém é colocado literalmente numa caixa. O programa não publica respostas no chat, apenas narra/exibe na transmissão. O ranking estima presença por interações recentes, sem certeza absoluta de quem permanece na LIVE. As integrações não oficiais com TikTok podem parar por alterações do serviço. O funcionamento em uma LIVE real e o áudio no OBS precisam de validação na máquina final.

## Licenças

O código original do ChronoBot nesta versão é distribuído sob [GNU GPL v3.0 somente](../LICENSE).

As [músicas e os videoclipes originais](../MEDIA-RIGHTS.txt) são obras separadas de Luiz Bizzio, com todos os direitos reservados. A demonstração oficial permite a reprodução, inclusive pelo modo offline integrado. Redistribuir ou hospedar essa mídia exige autorização do autor.

As dependências mantêm suas próprias licenças. A versão self-hosted usa TikTok-Live-Connector sob AGPL-3.0-only. A seção 13 da GPLv3 e da AGPLv3 trata da combinação de código sob essas duas licenças.

Veja também as políticas de [contribuição](../CONTRIBUTING.md) e de [segurança](../SECURITY.md).

## Linha industrial ampliada

A fábrica tem quatro linhas com recebimento, funil, preparação da caixa, empacotamento, selagem, impressão, inspeção e expedição. Cada linha comporta três entradas, seis cargas na esteira e duas na saída. A distribuição considera o trabalho em espera e alterna a escolha nos empates.

As linhas partem das laterais em quatro quadrantes e fazem curvas até as docas centrais. As posições e rotas ficam em `public/layout.js`. O empilhador usa as coordenadas de cada doca e contorna as plataformas de reserva quando troca de corredor.

A etiqueta vale dez pontos cenográficos por presente recebido na sessão. As cores e os emojis mudam nas faixas de 1, 100 e 1.000 presentes. A identificação impressa permanece disponível quando a foto de perfil estiver indisponível.

O empilhador atende as saídas em rodízio e usa os dois braços telescópicos para encaixar cada caixa pela frente. Cada plataforma comporta uma pirâmide de 30 caixas em quatro camadas. O armazém abre até três plataformas. Ao preencher as três, recolhe a pirâmide mais antiga e reutiliza a plataforma.

Os presentes entram nas quatro filas de valor existentes. A música define o figurino e os passos do show. A dança e a trilha duram 36 segundos por padrão. Cada plano acompanha um grupo de dois a cinco robôs. O palco entra em cena quando o valor unitário informado para o presente supera 400 moedas. Após cada evento, a fábrica reserva um intervalo de produção.

Quando completa uma pirâmide, Chrono recebe um pendrive, conecta-o, mostra o ícone de download e anuncia a atualização antes de voltar a empilhar.

O Epic Pianist é reconhecido pelo nome recebido ou pelo ID em `EPIC_PIANIST_GIFT_ID`. A explosão atinge as pirâmides da expedição. As caixas que ainda estão na linha permanecem no processo e retomam do ponto da pausa.

Os registros de seguidores e presentes desta execução ficam em `data/production-*.ndjson`. A tela lê páginas conforme abre espaço nas filas. Uma reconexão de rede retoma o cursor da página. Recarregar a tela reproduz a sessão desde o início. Reiniciar o servidor arquiva os registros anteriores em `data/production-archive/` e abre uma nova sessão.

## Músicas

1. Coloque arquivos MP3, WAV ou OGG em `public/music/background/` para o ambiente.
2. Coloque as trilhas de comemoração em `public/music/donations/`.
3. Aguarde até 15 segundos para a lista atualizar. Confira a faixa em reprodução no painel local.

As faixas `sertanejo.wav`, `kawaii_pop.wav`, `pop.wav`, `bubblegum_electropop.wav`, `default.wav` e `1.wav` têm rotinas próprias. Arquivos adicionais com nome de estilo reconhecido usam o figurino e a rotina desse estilo. Outros nomes usam a rotina industrial. Use faixas com autorização para transmissão. A pasta raiz de música também aceita faixas de comemoração.

Se o navegador bloquear a reprodução automática, clique em **Ativar voz e música**. A geração da voz do Windows pode aguardar até 30 segundos em máquinas ocupadas. O OBS precisa capturar o áudio da fonte de navegador.



### Continuidade da live

A fonte continua renderizando sem foco: o Chrome do atalho desativa a limitação de janelas ocultas e a aplicação mantém um relógio alternativo quando `requestAnimationFrame` é suspenso. Feche e abra pelo atalho após atualizar os argumentos do Chrome. Minimizar completamente ainda pode limitar a captura feita pelo OBS, conforme o método de captura.

Mudanças de arquivos reiniciam o servidor quando necessário, sem recarregar automaticamente a página da live. Arquivos de mídia e testes não reiniciam o servidor. Recarregue manualmente a fonte após editar código visual.

Legendas usam a cor de quem fala por padrão; em **Legendas**, desative **Destaque na cor de quem fala** para usar a cor manual. Pessoas usam a cor do cabelo. Presentes geram agradecimentos com nome do remetente e do presente, na voz do robô participante. O áudio é preparado sem bloquear a produção e aguarda espaço entre as falas e os shows.

O painel consulta videoclipes separadamente dos diagnósticos de voz. Falhas de conexão mostram uma mensagem e são tentadas novamente; a pasta de vídeos continua sendo `public/videoclipes`.

### Finalizar a live

Use **Produção → Finalizar live** no painel. O botão interrompe a ação atual e inicia a despedida imediatamente, inclusive durante shows, falas, reparos e atualizações. Chrono agradece, os nove personagens se reúnem, apoiam as mãos nos ombros dos colegas e dizem tchau juntos. Após o fade, a tela permanece preta por três segundos completos; só então o servidor e as duas janelas dedicadas do Chrome são encerrados. Isso encerra o Chrono; o aplicativo não envia um comando de encerrar transmissão ao OBS ou ao TikTok.

O coro mantém volume comparável ao da fala normal, com compressão de picos. As dez falas de despedida usam as vozes salvas no painel e podem ser preparadas com `node scripts/prerender-voices.mjs --farewell`. A etapa de encerramento é validada pelo servidor para impedir fechamento antecipado ou execução duplicada.

Na caminhada da despedida, um personagem escolhido aleatoriamente escorrega em um trecho livre, cai de rosto no chão, fica imóvel por um segundo e se apoia com as mãos para levantar. Depois continua o caminho; os colegas evitam o espaço ocupado pelo corpo, e a câmera acompanha a queda antes de retornar ao grupo.

### Perguntas bobinhas do Chrono

Durante a live, em momentos livres, Chrono sorteia uma das 30 perguntas leves sobre caixas, robôs, o galpão e situações imaginárias do mundo. As perguntas são escritas previamente e evitam temas polêmicos. Ele anuncia as alternativas e comenta o resultado na própria voz. O chat vota com A, B ou C; cada pessoa pode votar uma vez.

Todas as enquetes duram **60 segundos**. Os sorteios automáticos têm intervalo de 3 a 6 minutos e percorrem todo o catálogo antes de repetir uma pergunta. No painel, **Interação com o público → Pergunta bobinha aleatória** permite iniciar uma manualmente. Prepare os áudios com `node scripts/prerender-voices.mjs --polls`.
