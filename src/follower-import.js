function followerList(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return null;
  for (const [key, item] of Object.entries(value)) {
    if (/^(followers?|followers?list|fanslist|listadeseguidores)$/i.test(key.replace(/[\s_-]/g, ''))) {
      if (Array.isArray(item)) return item;
      const list = followerList(item);
      if (list) return list;
    } else if (item && typeof item === 'object' && !Array.isArray(item)) {
      const list = followerList(item);
      if (list) return list;
    }
  }
  return null;
}

export function parseFollowers(input) {
  const source = String(input ?? '').replace(/^\uFEFF/, '').trim();
  if (!source) return [];
  const rows = /^[{[]/.test(source) ? followerList(JSON.parse(source)) :
    source.split(/\r?\n/).map(line => line.trim().replace(/^(?:Username|Usuário|Nome de usuário)\s*:\s*/i, ''));
  if (!rows) throw new Error('Lista de seguidores não encontrada no JSON.');
  const followers = new Map();
  for (const row of rows) {
    const account = row && typeof row === 'object' ?
      Object.entries(row).find(([key]) => /^(username|uniqueid|usuário)$/i.test(key))?.[1] : row;
    const handle = String(account ?? '')
      .trim().replace(/^@/, '');
    if (!/^[a-z0-9_.]{2,40}$/i.test(handle)) continue;
    const key = handle.toLowerCase();
    followers.set(key, { userId: 'import-' + key, uniqueId: handle,
      nickname: typeof row === 'object' && row?.nickname || handle,
      profilePictureUrl: typeof row === 'object' && (row?.profilePictureUrl || row?.avatarUrl) || '' });
  }
  return [...followers.values()];
}
