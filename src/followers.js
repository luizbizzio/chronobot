import { userFromEvent } from './leaderboard.js';

// Um evento FOLLOW real abastece a esteira. Nenhum usuário fictício é gerado em produção.
export class FollowerQueue {
  constructor({ now = () => Date.now(), max = 75, dedupeMs = 120000 } = {}) {
    this.now = now;
    this.max = max;
    this.dedupeMs = dedupeMs;
    this.items = [];
    this.seen = new Map();
    this.total = 0;
  }
  add(event, avatarStyle) {
    const user = userFromEvent(event);
    if (!user) return null;
    const now = this.now();
    if (now >= (this.nextPrune ?? 0)) {
      for (const [key, at] of this.seen) if (now - at > this.dedupeMs) this.seen.delete(key);
      this.nextPrune = now + Math.min(10000, this.dedupeMs);
    }
    if (now - this.seen.get(user.id) > this.dedupeMs) this.seen.delete(user.id);
    if (this.seen.has(user.id)) return null;
    this.seen.set(user.id, now);
    this.total++;
    const item = { id: user.id, name: user.name, handle: user.handle, avatar: user.avatar, at: now };
    if (avatarStyle === 'feminine' || avatarStyle === 'masculine') item.avatarStyle = avatarStyle;
    if (this.items.length >= this.max) this.items.shift();
    this.items.push(item);
    return item;
  }
  take() { return this.items.shift() || null; }
  get length() { return this.items.length; }
}
