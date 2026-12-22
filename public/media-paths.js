// Only accept the local media routes emitted by the self-hosted server.
export function voicePath(input) {
  if (typeof input !== 'string' || input.length > 200 || /[\s\\#%]/.test(input)) return null;
  const match = input.match(/^\/api\/(voice\/render\/\d+|(?:ambient|audience)-voice\/\d+\.wav|actor-voice\/[a-z]+\/\d+\.wav|farewell-voice\/(?:intro|chorus)\/[a-z]+\.wav|gift-voice\/[a-f0-9-]{36}|escape-voice\/[a-z]+\.wav|scene-voice\/[a-zA-Z]+\/\d+)(?:\?actor=([a-z]+)(?:&variant=(\d+))?)?$/);
  if (!match) return null;
  const [,path,actor,variant] = match;
  const params = new URLSearchParams();
  if (actor) params.set('actor', actor);
  if (variant) params.set('variant', variant);
  return '/api/' + path.split('/').map(encodeURIComponent).join('/') + (actor ? '?' + params : '');
}

export function clipPath(file) {
  if (typeof file !== 'string' || /[\\/\x00-\x1f]/.test(file) || !/\.(mp4|webm|m4v|ogv)$/i.test(file)) return null;
  return '/videoclipes/' + encodeURIComponent(file);
}
