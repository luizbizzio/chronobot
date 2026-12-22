import fs from 'node:fs';
import path from 'node:path';

export function userFromEvent(event) {
  const user = event?.user || event || {};
  const id = String(user.userId ?? user.id ?? user.uniqueId ?? user.displayId ?? '').trim();
  if (!id) return null;
  return {
    id: id.slice(0, 96),
    avatar: String(user.profilePictureUrl || user.avatarUrl || user.avatarLarge?.urlList?.[0] ||
      user.avatarThumb?.urlList?.[0] || user.avatar_thumb?.url_list?.[0] || user.profilePictureUrls?.[0] ||
      event?.profilePictureUrl || event?.avatarUrl || ''),
    name: String(user.nickname || user.displayId || user.uniqueId || 'Visitante').slice(0, 32),
    handle: String(user.uniqueId || user.displayId || '').slice(0, 40)
  };
}

function safePoints(x) {
  const n = Number(x);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 1000000) : 0;
}

// Meta de diamantes é apenas pontuação de presentes; não equivale a receita em dinheiro.
export class Leaderboard {
  constructor({ file, activeMs = 600000, now = () => Date.now(), reset = false } = {}) {
    this.file = file;
    this.activeMs = activeMs;
    this.now = now;
    this.donors = new Map();
    this.session = new Map();
    this.roomId = null;
    this.streaks = new Map();
    this.seen = new Map();
    this.roomRanks = new Set();
    this.ranksAt = 0;
    this.saveTimer = null;
    if (file && !reset) this.load();
  }
  load() {
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      for (const entry of Array.isArray(data.donors) ? data.donors : []) {
        if (entry?.id && Number.isFinite(entry.points)) {
          this.donors.set(entry.id, { ...entry, points: Math.max(0, entry.points), lastSeen: 0 });
        }
      }
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn('[ranking] Leitura de arquivo ignorada:', err.message);
    }
  }
  markActive(user) {
    if (!user) return;
    const prior = this.donors.get(user.id);
    if (prior) {
      prior.lastSeen = this.now();
      prior.name = user.name;
      prior.handle = user.handle;
    }
  }
  interact(user) {
    if (!user) return;
    this.markActive(user);
    this.updateSession(user).interactions++;
  }
  enterRoom(id) {
    if (id == null || String(id) === this.roomId) return;
    if (this.roomId !== null) this.session.clear();
    this.roomId = String(id);
  }
  updateSession(user) {
    const entry = this.session.get(user.id) || { id: user.id, avatar: '', points: 0, gifts: 0, interactions: 0 };
    entry.name = user.name;
    if (user.handle) entry.handle = user.handle;
    if (user.avatar) entry.avatar = user.avatar;
    this.session.set(user.id, entry);
    return entry;
  }
  liveTop(limit = 7) {
    return [...this.session.values()]
      .sort((a, b) => b.points - a.points || b.interactions - a.interactions || b.gifts - a.gifts)
      .slice(0, limit).map(entry => ({ ...entry }));
  }
  updateRoomRanks(event) {
    // Os rankings são pistas de presença, NÃO uma lista completa de espectadores.
    const list = event?.ranksList || event?.ranks || [];
    if (!Array.isArray(list)) return;
    this.roomRanks = new Set(list.map(x => userFromEvent(x.user || x)?.id).filter(Boolean));
    this.ranksAt = this.now();
  }
  addGift(event) {
    const user = userFromEvent(event);
    if (!user) return null;
    const gift = event?.gift || event?.extendedGiftInfo || {};
    const giftId = String(event?.giftId ?? gift?.id ?? 'desconhecido');
    const name = String(gift?.name || event?.giftName || 'Presente').slice(0, 48);
    const count = Math.max(1, Math.min(100000, Math.floor(Number(event?.repeatCount || 1))));
    const diamondCount = safePoints(gift?.diamondCount ?? event?.diamondCount ?? 0);
    const isStreak = Number(gift?.type ?? event?.giftType ?? 0) === 1;
    const now = this.now();
    this.prune(now);
    let delta = count;
    if (isStreak) {
      // Em streaks, repeatCount é cumulativo. A finalização repete o último total.
      const streakKey = `${user.id}:${giftId}:${event?.groupId ?? 'default'}`;
      const last = this.streaks.get(streakKey);
      const ended = event?.repeatEnd === true || Number(event?.repeatEnd) === 1;
      // Sem groupId: um novo evento 'em progresso' depois do fim inicia outra streak.
      const restarted = last?.ended && !ended && count <= last.count;
      const previousCount = restarted ? 0 : (last?.count ?? 0);
      delta = Math.max(0, count - previousCount);
      this.streaks.set(streakKey, { count: Math.max(count, restarted ? 0 : previousCount), ended, at: now });
      // Não limpar imediatamente: o evento de término frequentemente repete o último count.
    } else {
      // Identificadores de mensagem são melhores que deduplicar por giftId.
      const msgId = event?.msgId ?? event?.common?.msgId;
      if (msgId != null) {
        const messageKey = String(msgId);
        if (this.seen.has(messageKey)) delta = 0;
        this.seen.set(messageKey, now);
      }
    }
    if (!delta) return null;
    const points = delta * diamondCount;
    const live = this.updateSession(user);
    live.points += points;
    live.gifts += delta;
    const prior = this.donors.get(user.id) || { ...user, points: 0, gifts: 0, lastSeen: 0 };
    prior.name = user.name;
    prior.handle = user.handle;
    prior.points += points;
    prior.gifts += delta;
    prior.lastSeen = now;
    this.donors.set(user.id, prior);
    this.scheduleSave();
    return { user, name, count: delta, points, totalPoints: prior.points, giftId };
  }
  prune(now = this.now()) {
    for (const [key, info] of this.streaks) if (now - info.at > 180000) this.streaks.delete(key);
    for (const [key, at] of this.seen) if (now - at > 180000) this.seen.delete(key);
  }
  top(limit = 5) {
    const now = this.now();
    return [...this.donors.values()]
      .filter(d => d.points > 0 && (now - d.lastSeen <= this.activeMs ||
        (now - this.ranksAt <= 120000 && this.roomRanks.has(d.id))))
      .sort((a, b) => b.points - a.points)
      .slice(0, limit)
      .map(({ id, name, handle, points, gifts }) => ({ id, name, handle, points, gifts }));
  }
  totals() {
    const donors = [...this.donors.values()];
    return { points: donors.reduce((sum, d) => sum + d.points, 0), gifts: donors.reduce((sum, d) => sum + d.gifts, 0), donors: donors.filter(d => d.gifts).length };
  }
  scheduleSave() {
    if (!this.file || this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.save(); }, 1800);
    this.saveTimer.unref?.();
  }
  save() {
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const temp = `${this.file}.tmp`;
    try {
      fs.writeFileSync(temp, JSON.stringify({ version: 1, donors: [...this.donors.values()] }, null, 2));
      fs.renameSync(temp, this.file);
    } catch (error) {
      console.error('[ranking] Não foi possível salvar:', error.message);
    }
  }
  close() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.save();
  }
}
