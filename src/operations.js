
export function localOperator(req) {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return false;
  try {
    const url = new URL('http://' + req.headers.host);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.username || url.password) return false;
    const origin = req.headers.origin;
    return !origin || new URL(origin).host === url.host && ['http:', 'https:'].includes(new URL(origin).protocol);
  } catch { return false; }
}

const count = (input, max = 1e8) => Number.isFinite(input) ? Math.min(max, Math.max(0, Math.floor(input))) : 0;
const text = (input, max = 80) => typeof input === 'string' ? input.slice(0, max) : null;

export function readRenderer(body, now = Date.now()) {
  if (typeof body?.id !== 'string' || !/^[a-z0-9-]{8,50}$/i.test(body.id)) return null;
  return {
    id: body.id, at: now,
    clip: text(body.clip, 160), speechPreparing: count(body.speechPreparing, 64),
    fps: count(Math.round(body.fps), 360), total: count(body.total), waiting: count(body.waiting), pendingGifts: count(body.pendingGifts),
    staleGifts: count(body.staleGifts),
    pyramid: count(body.pyramid, 500), phase: text(body.phase, 32), shot: text(body.shot, 32),
    event: text(body.event), explosionAt: count(body.explosionAt, now),
    audienceReady: body.audienceReady===true,
    lines: Array.isArray(body.lines) ? body.lines.slice(0, 4).map(line => ({
      input: count(line?.input, 30), belt: count(line?.belt, 30), output: count(line?.output, 6), completed: count(line?.completed),
      broken: line?.broken === true
    })) : [],
    audio: {
      background: text(body.audio?.background, 160), donation: text(body.audio?.donation, 160),
      status: text(body.audio?.status, 30), speaking: body.audio?.speaking === true,
      voice: text(body.audio?.voice, 32), actor:text(body.audio?.actor,32), source:['local','browser'].includes(body.audio?.source) ? body.audio.source : null, scream:text(body.audio?.scream,32)
    }
  };
}
