<p align="center">
  English | <a href="README.pt-BR.md">Portuguese</a>
</p>

<p align="center">
  <img src="docs/images/logo.png" alt="ChronoBot logo" width="96">
</p>

<h1 align="center">ChronoBot</h1>

<p align="center">A 3D robot factory where every new follower becomes a box.</p>

<p align="center">
  <a href="https://chronobot.luizbizzio.com/"><strong>Open the factory</strong></a>
</p>

<p align="center">
  <img src="docs/images/factory.jpg" alt="Chrono and the production line, with the interactive factory controls open" width="840">
</p>

ChronoBot began in **November 2026** as an interactive TikTok LIVE project by [Luiz Bizzio](https://github.com/luizbizzio) and [F404X](https://github.com/F404X). Followers became little characters on conveyor belts, gifts triggered dance shows, and Chrono answered viewers between jobs. The browser demo recreates that experience with simulated events. It runs on desktop and mobile without an account or a server.

## Inside the factory

Four production lines take each follower through intake, packing, sealing, labeling and inspection. At the end of the line, Chrono collects the boxes and stacks them into pyramids. Bip and Byte keep the shift moving, and the crew reacts to recent jobs, dance shows and the occasional falling piano.

- **Play** sends followers, comments and gifts. Leave **Auto demo** on to see the factory run by itself.
- **Scenes** lets you start a repair, a short story or a game. **Meet the crew** introduces all nine characters.
- **Dances** lets you pick a choreography and an original track. Use **End dance** to return to production.
- **View** switches between landscape and portrait, offers manual camera control, and plays **Rei da Produção**, **Reboladinho**, and **Deu Match** in the selected screen format. **Cinema mode** hides the controls while leaving captions visible when enabled.

<table>
  <tr>
    <td><img src="docs/images/crew.jpg" alt="The character showcase with Bip and the other eight robots"></td>
    <td><img src="docs/images/dance.jpg" alt="Robots performing on the factory stage under colored lights"></td>
  </tr>
  <tr>
    <td align="center">Meet the crew</td>
    <td align="center">Dance show</td>
  </tr>
</table>

The interface is in English. Dialogue and captions are in **Brazilian Portuguese**. Turn on **Sound** for music and effects. Spoken dialogue uses a local Brazilian Portuguese voice when your browser offers one. Captions are available without a voice.

## Install and play offline

Open **Settings → Install & offline**. Use **Install app** to add ChronoBot to your device and **Save offline** to download the songs and all music videos. Check the download size in **Settings**.

## Build the web demo

Use Node.js 22 or 24 and run these commands from the repository root.

```sh
npm ci
npm run build:web
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open [localhost:8080](http://localhost:8080). For Cloudflare Pages, use `npm run build:web` as the build command and `dist` as the output directory. The site uses Three.js, WebGL 2 and a browser service worker.

The original Node.js and OBS setup is documented in the [self-hosted guide](docs/self-hosted.pt-BR.md). See the [web guide](docs/web.pt-BR.md) for deployment, media formats and troubleshooting. Both guides are in Portuguese.

## License

The code is licensed under [GPL-3.0-only](LICENSE). Luiz Bizzio retains the rights to the [original music and music videos](MEDIA-RIGHTS.txt). Third-party dependencies and fonts keep their own licenses.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)
