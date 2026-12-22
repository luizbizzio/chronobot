# Guia da demonstração web

[Voltar ao README](../README.pt-BR.md).

[Abrir a fábrica em chronobot.luizbizzio.com](https://chronobot.luizbizzio.com/) · [Endereço alternativo no Cloudflare Pages](https://chronobot-dgu.pages.dev/)

Use Node.js 22 ou 24 com npm na raiz do repositório. O build inclui o esbuild das dependências de desenvolvimento.

```sh
npm ci
npm run build:web
```

O resultado fica em `dist/`. Para testar localmente, sirva essa pasta como raiz HTTP. Com Python instalado, execute `python -m http.server 8080 --bind 127.0.0.1 --directory dist` e abra [localhost:8080](http://localhost:8080). O servidor local só entrega os arquivos. Visitantes precisam apenas de um navegador moderno com WebGL 2 e JavaScript.

### Controles

- O modo inicial **Desktop** ocupa a janela inteira com painel no alto à direita e clipe horizontal. **Mobile** centraliza a fábrica em 9:16 usando toda a altura, com clipe vertical. Em celulares mais estreitos a fábrica ocupa toda a tela. Em telas estreitas o painel inicia recolhido.
- Arraste o painel pela marca ChronoBot ou use as setas com a barra em foco. Use a seta para abrir ou recolher o painel. Em **View**, escolha o formato, ajuste a câmera, escolha um clipe em **Music video** e pressione **Play video** ou use **Full screen**.
- **Cinema mode** é o botão entre o alto-falante e a seta. Após quatro segundos sem interação, o painel e os avisos somem. As legendas seguem a opção **Captions**. Toque na tela ou mova o mouse para exibi-los. Pressione **Esc** ou toque no botão novamente para desativar. A preferência e as seções abertas ficam salvas.
- **Scenes → Meet the crew** abre os nove personagens da fábrica. Toque em um retrato para conhecer sua personalidade e arraste o modelo para girá-lo.
- **Scenes** reúne 37 histórias e 5 atividades. **Dances** permite combinar qualquer uma das 26 coreografias com uma das seis faixas. **Settings** controla tema, velocidade da linha, resolução, legendas, brilho e oclusão ambiental. **Play → Top gifters** mostra os cinco maiores doadores fictícios.
- A demo inicia a 60 FPS. **Settings → Graphics → Frame limit** oferece 30, 60, 90 e 120 FPS, conforme o desempenho e a taxa de atualização da tela. A aba **View** mostra a taxa medida da fábrica e exibe um traço durante o clipe. Oclusão ambiente e suavização de bordas começam ativas. A demo usa MSAA de até 4 amostras quando disponível e até 3,69 megapixels. Acima disso ou sem suporte, aplica suavização no pós-processamento.
- Em **Settings → Graphics → Resolution**, **Native** usa a densidade da tela por padrão. **Sharp** renderiza a 1,5× por eixo e **Eco** a 65%. O limite é o total de pixels de uma tela 4K UHD. **Render size** mostra a resolução efetiva e **Anti-aliasing** controla a suavização de bordas.
- **Auto camera** acompanha os eventos. Desative para girar arrastando, aproximar com a roda ou a pinça e deslocar com o botão direito ou dois dedos. **Reset** retorna à vista geral. **Split view** mostra uma segunda câmera de produção no modo automático.
- Em **Dances → Disco gift music**, escolha uma das seis faixas ou mantenha **Random**. Clique em **Play → Disco** para começar. Escolher uma faixa e clicar em **Disco** também liga o som.
- O botão **Disco** e as danças iniciadas em **Dances** tocam até o fim da faixa com **Sound** ligado. Sem áudio, a apresentação manual dura um minuto. **End dance** encerra a apresentação mesmo com o painel recolhido.
- No modo automático, Bip, Byte e Chrono comentam a produção e os últimos shows. A memória dura apenas a sessão e descarta respostas atrasadas. A música baixa durante as falas e volta gradualmente. A renderização da fábrica para quando a aba fica oculta.
- **Auto demo** gera visitantes e presentes e ativa as cenas espontâneas e falas contextuais da fábrica. Ative **Sound** para ouvir os personagens quando houver uma voz local disponível. Desligue para controlar a sequência. Os trabalhos já iniciados e os pedidos manuais continuam.
- **Send a follower**, **Spark**, **Disco** e **Piano drop** geram eventos fictícios. O painel também aceita comentários e permite escolher histórias, danças, jogos e manutenção. Até três ações podem aguardar a cena atual.
- **Sound** liga os efeitos sintetizados e, quando disponível, a voz local correspondente ao idioma escolhido. As legendas também funcionam sem áudio. **Music video** abre a edição correspondente de *Rei da Produção*. A troca de formato preserva a posição. **Stop video** volta à fábrica.
- Para diagnóstico, abra `/?debug` e consulte `window.productionState()` no console do navegador.

### Instalação e modo offline

Em **Settings → Install & offline → Install app**, confirme a instalação no navegador. Se o navegador não oferecer a janela de instalação, use a opção de instalar ou adicionar à tela inicial pelo menu. No iPhone e no iPad, abra o menu Compartilhar do Safari.

O service worker salva a interface e a fábrica no primeiro acesso por HTTPS ou localhost. Em **Settings → Install & offline → Save offline**, aguarde **Factory and media ready offline** para usar também as músicas e os clipes. O painel mostra o tamanho total da mídia antes de baixar. O navegador pode liberar esse espaço ao limpar dados do site. Após uma atualização, feche todas as abas do ChronoBot e reabra o app para ativar a nova versão.

O navegador lembra formato, posição e estado do painel, aba, câmera, seleção de cenas e danças, gráficos, FPS e modo automático. Quando **Sound** estava ligado, a primeira interação permite retomar o áudio. O ranking e o progresso da fábrica são reiniciados em cada sessão.

### Cloudflare Pages

Use a raiz do repositório, sem preset de framework, comando `npm run build:web` e diretório de saída `dist`. Também é possível enviar somente o conteúdo de `dist/` por upload direto. Mantenha `_headers` na raiz publicada. A política `connect-src 'self'` permite buscar as partes do vídeo na própria origem. O simulador não abre WebSocket nem consulta APIs. O build não exige variáveis secretas, Functions, Workers ou armazenamento remoto. Confira a [configuração de build](https://developers.cloudflare.com/pages/configuration/build-configuration/), os [cabeçalhos](https://developers.cloudflare.com/pages/configuration/headers/) e os [limites do plano gratuito](https://developers.cloudflare.com/pages/platform/limits/).

Todos os recursos são locais. O build troca `public/mode.js` por `web/demo.js` e empacota o renderizador compartilhado, os controles de câmera e o Three.js. A lista de arquivos é explícita. Se houver arquivos estranhos na saída, o build para antes de misturá-los ao site. Nunca publique a raiz do projeto ou a pasta `public/` diretamente.

### Google Search Console

O domínio canônico é [chronobot.luizbizzio.com](https://chronobot.luizbizzio.com/). O build publica [robots.txt](https://chronobot.luizbizzio.com/robots.txt), [sitemap.xml](https://chronobot.luizbizzio.com/sitemap.xml), ícones, uma imagem social de 1200 × 630 e uma página 404. Os modos Desktop e Mobile compartilham a página inicial. Os parâmetros de diagnóstico ficam fora do sitemap.

1. Abra o [Search Console](https://search.google.com/search-console/) e selecione a propriedade que cobre o subdomínio. Para criar uma propriedade de domínio, use `chronobot.luizbizzio.com` e adicione no DNS o registro TXT de verificação fornecido pelo Google.
2. Em **Sitemaps**, envie `https://chronobot.luizbizzio.com/sitemap.xml`. Se o endereço base já estiver preenchido, digite apenas `sitemap.xml`.
3. Em **Inspeção de URL**, teste a página inicial publicada e solicite a indexação. O Google define quando rastrear e exibir a página.

### Mídia, licenças e limites

- O código do ChronoBot neste repositório usa GPL-3.0-only. Three.js usa MIT e a fonte Barlow Semi Condensed usa SIL Open Font License 1.1. As licenças e os termos de mídia acompanham o build. A geometria e os efeitos sonoros da demonstração são procedurais.
- O catálogo inclui *Rei da Produção*, *Reboladinho* e *Deu Match*. Os três clipes horizontais usam AV1 em 1920 × 1080 a 50 fps e preservam o áudio original. O modo Mobile usa as edições verticais em 1080 × 1920 a 50 fps. *Reboladinho* e *Deu Match* usam AV1 nos dois formatos. A edição vertical de *Rei da Produção* continua em H.264 e também serve como alternativa quando o navegador não aceita AV1. Na abertura, o navegador prepara as edições compatíveis do título selecionado. Os demais carregam sob demanda.
- O build divide os MP4 de `public/videoclipes/` em partes de até 16 MiB para o Cloudflare Pages e o navegador os remonta sem recodificar. Para gerar uma edição sem vídeo, use `npm run build:web -- --no-video` e publique `dist-lite/`.
- **Sound** habilita a música ambiente e as trilhas originais das danças. **Settings** tem volumes independentes para música e efeitos. Os dois volumes e a velocidade da voz ficam salvos no navegador. O build inclui versões MP3 dos WAVs de `public/music/`. O navegador pré-carrega a trilha ambiente em silêncio durante a abertura. A reprodução começa ao ativar o som. Cada trilha de dança é carregada quando a apresentação precisa dela.
- A demo sorteia os nomes do catálogo fictício original de seguidores. O ranking e os presentes simulados ficam na memória da aba. Recarregar reinicia a sessão. Os personagens usam as falas originais em português brasileiro. A voz depende de uma voz local instalada no navegador ou no sistema. **Settings → Voice speed** ajusta a velocidade das falas de 0,7× a 2×, com 1,4× por padrão. As legendas aparecem em português brasileiro. Não há chat real, IA remota, vozes personalizadas do servidor, importação de seguidores, enquetes ao vivo, histórico persistente, agendamento de clipes ou controle do sistema operacional. Modelos de voz, configurações locais e arquivos de usuários ficam fora do build.
- Valide com `npm run check` e `npm test`. Os testes de áudio da versão original exigem FFmpeg no PATH com os filtros rubberband e acrusher. Para testar no navegador, verifique os dois formatos, a câmera livre, os eventos e o ranking. O painel de rede deve mostrar somente arquivos estáticos locais e as partes `.bin` baixadas em segundo plano nos dois formatos.
