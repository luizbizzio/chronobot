import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

function connectionIssue(error) {
  const reasons = [error, ...(error?.config?.requestErrs ?? [])].map(item => String(item?.message ?? ''));
  if (reasons.some(reason => reason.includes('Failed to retrieve Room ID from all sources'))) {
    const hints = [];
    if (reasons.some(reason => reason.includes('user_not_found'))) hints.push('TikTok retornou usuário não encontrado');
    if (reasons.some(reason => reason.includes('lack of permission'))) hints.push('consulta alternativa do Euler Stream sem permissão');
    return ['Não foi possível localizar a sala da LIVE', ...hints].join(' · ');
  }
  if (error?.constructor?.name === 'UserOfflineError') return 'O perfil está fora de LIVE';
  return error?.code || error?.constructor?.name || 'Falha de conexão';
}

export class TikTokBridge {
  constructor(username, handlers, { signApiKey = '', createConnection = (name, options) => new TikTokLiveConnection(name, options) } = {}) {
    this.username = username.replace(/^@/, '');
    this.handlers = handlers;
    this.signApiKey = signApiKey;
    this.createConnection = createConnection;
    this.connection = null;
    this.running = false;
    this.attempt = 0;
    this.retryTimer = null;
  }
  start() { if (!this.username || this.running) return; this.running = true; this.connect(); }
  async connect() {
    if (!this.running) return;
    this.handlers.status('connecting');
    const conn = this.createConnection(this.username, {
      enableExtendedGiftInfo: true,
      processInitialData: false,
      ...(this.signApiKey ? { signApiKey: this.signApiKey } : {})
    });
    this.connection = conn;
    const listen = (type, name) => conn.on(type, event => {
      if (this.running && this.connection === conn) this.handlers[name]?.(event);
    });
    listen(WebcastEvent.CHAT, 'chat');
    listen(WebcastEvent.GIFT, 'gift');
    listen(WebcastEvent.ROOM_USER, 'room');
    listen(WebcastEvent.MEMBER, 'member');
    listen(WebcastEvent.LIKE, 'like');
    // FOLLOW é específico para seguidores; não confundir com MEMBER (entrada na live).
    listen(WebcastEvent.FOLLOW, 'follow');
    conn.on(ControlEvent.DISCONNECTED, () => { if (this.connection === conn) this.retry(); });
    conn.on(WebcastEvent.STREAM_END, () => { if (this.connection === conn) this.retry(); });
    let connecting = true;
    conn.on(ControlEvent.ERROR, err => {
      if (!connecting && this.running && this.connection === conn) {
        console.warn('[TikTok] Erro do conector', connectionIssue(err?.exception ?? err));
      }
    });
    try {
      const room = await conn.connect();
      if (this.connection !== conn || !this.running) return;
      this.attempt = 0;
      this.handlers.status('live', room?.roomId);
      console.log(`[TikTok] Conectado: @${this.username}`);
    } catch (error) {
      console.warn('[TikTok] Reconexão necessária ·', connectionIssue(error));
      if (this.connection === conn) this.retry();
    } finally {
      connecting = false;
    }
  }
  retry() {
    if (!this.running || this.retryTimer) return;
    this.handlers.status('offline');
    const delay = Math.min(60000, 5000 * 2 ** Math.min(this.attempt++, 4));
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connection?.disconnect().catch(() => {});
      this.connect();
    }, delay);
  }
  async stop() {
    this.running = false;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    await this.connection?.disconnect().catch(() => {});
  }
}
