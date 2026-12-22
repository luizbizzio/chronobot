import { WebSocket } from 'ws';

const handlersByEvent = new Map([
  ['chat', 'chat'], ['gift', 'gift'], ['follow', 'follow'],
  ['like', 'like'], ['roomUser', 'room'], ['member', 'member']
]);

export class TikFinityBridge {
  constructor(handlers) {
    this.handlers = handlers;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.connect();
  }

  connect() {
    this.handlers.status('connecting');
    const socket = new WebSocket('ws://localhost:21213/', { handshakeTimeout: 5000, maxPayload: 1024 * 1024 });
    this.socket = socket;
    socket.on('error', () => { /* close schedules the next attempt. */ });
    socket.on('message', message => {
      if (!this.running || this.socket !== socket) return;
      let packet;
      try { packet = JSON.parse(message.toString()); } catch { return; }
      const handler = handlersByEvent.get(packet?.event);
      if (!handler || !packet.data || typeof packet.data !== 'object' || Array.isArray(packet.data)) return;
      if (!this.receiving || (packet.data.roomId && packet.data.roomId !== this.roomId)) {
        this.receiving = true;
        this.roomId = packet.data.roomId || this.roomId;
        this.handlers.status('live', this.roomId);
      }
      this.handlers[handler]?.(packet.data);
    });
    socket.on('close', () => {
      if (!this.running || this.socket !== socket) return;
      this.receiving = false;
      this.handlers.status('offline');
      this.retry = setTimeout(() => this.connect(), 5000);
    });
  }

  stop() {
    this.running = false;
    clearTimeout(this.retry);
    this.socket?.terminate();
    this.receiving = false;
  }
}
