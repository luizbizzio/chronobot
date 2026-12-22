<p align="center">
  <a href="README.md">English</a> | Portuguese
</p>

<p align="center">
  <img src="docs/images/logo.png" alt="Logo do ChronoBot" width="96">
</p>

<h1 align="center">ChronoBot</h1>

<p align="center">Uma fábrica 3D de robôs onde cada novo seguidor vira uma caixa.</p>

<p align="center">
  <a href="https://chronobot.luizbizzio.com/"><strong>Abrir a fábrica</strong></a>
</p>

<p align="center">
  <img src="docs/images/factory.jpg" alt="Chrono e a linha de produção com os controles interativos da fábrica abertos" width="840">
</p>

O ChronoBot nasceu em **novembro de 2026** como um projeto interativo para lives no TikTok, criado por [Luiz Bizzio](https://github.com/luizbizzio) e [F404X](https://github.com/F404X). Seguidores viravam bonequinhos nas esteiras, presentes disparavam shows de dança e o Chrono respondia aos espectadores entre uma tarefa e outra. A demo de navegador recria essa experiência com eventos simulados. Ela funciona no computador e no celular, sem conta nem servidor.

## Dentro da fábrica

Quatro linhas recebem, embalam, selam, etiquetam e inspecionam cada encomenda. No fim da esteira, Chrono recolhe as caixas e monta pirâmides. Bip e Byte mantêm o turno em andamento. A equipe reage à produção, aos shows e a um piano que cai de vez em quando.

- **Play** envia seguidores, comentários e presentes. Deixe **Auto demo** ligado para ver a fábrica funcionar sozinha.
- **Scenes** abre histórias, jogos e reparos. **Meet the crew** apresenta os nove personagens.
- **Dances** permite escolher uma coreografia e uma faixa original. Use **End dance** para voltar à produção.
- **View** alterna entre paisagem e retrato, oferece câmera manual e reproduz **Rei da Produção**, **Reboladinho** e **Deu Match** no formato de tela escolhido. O modo **Cinema** esconde os controles e mantém as legendas visíveis quando ativadas.

<table>
  <tr>
    <td><img src="docs/images/crew.jpg" alt="Vitrine de personagens com Bip e os outros oito robôs"></td>
    <td><img src="docs/images/dance.jpg" alt="Robôs dançando no palco da fábrica sob luzes coloridas"></td>
  </tr>
  <tr>
    <td align="center">Conheça a equipe</td>
    <td align="center">Show de dança</td>
  </tr>
</table>

A interface está em inglês. As falas e legendas são em **português brasileiro**. Ative **Sound** para ouvir músicas e efeitos. O diálogo falado usa uma voz local em português brasileiro quando o navegador oferece uma. As legendas funcionam mesmo sem voz.

## Instalação e modo offline

Abra **Settings → Install & offline**. Use **Install app** para instalar o ChronoBot e **Save offline** para baixar as músicas e todos os clipes. O tamanho do download aparece em **Settings**.

## Build da demo web

Use Node.js 22 ou 24 e execute os comandos na raiz do repositório.

```sh
npm ci
npm run build:web
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Abra [localhost:8080](http://localhost:8080). No Cloudflare Pages, use `npm run build:web` como comando de build e `dist` como diretório de saída. O site usa Three.js, WebGL 2 e um service worker do navegador.

A configuração original com Node.js e OBS está no [guia self-hosted](docs/self-hosted.pt-BR.md). O [guia web](docs/web.pt-BR.md) detalha a hospedagem, os formatos de mídia e a validação.

## Licença

O código é distribuído sob [GPL-3.0-only](LICENSE). Luiz Bizzio detém os direitos das [músicas e dos videoclipes originais](MEDIA-RIGHTS.txt). Dependências e fontes mantêm suas próprias licenças.

[Contribuição](CONTRIBUTING.md) · [Segurança](SECURITY.md)
