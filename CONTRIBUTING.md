# Contributing to ChronoBot

Follow the [code of conduct](CODE_OF_CONDUCT.md). Open an issue for a bug or feature proposal. Include the browser or Node.js version, the affected mode, and the steps to observe the behavior. Send vulnerability reports through the [security policy](SECURITY.md).

## Development

1. Use Node.js 20 or later and run `npm ci`.
2. Run `npm run check` and `npm test`. The original audio tests require FFmpeg with the `rubberband` and `acrusher` filters.
3. For web changes, run `npm run build:web`, serve `dist/` locally, and verify the affected flow in a browser. Check both Desktop and Mobile for changes to the interface.
4. Open a focused pull request with a summary and your validation results. See the [self-hosted guide](docs/self-hosted.pt-BR.md) for the original live setup.

Submit original code under GPL-3.0-only or identify the license of any third-party code or assets you add. See [media rights](MEDIA-RIGHTS.txt) for the original music and videos.

