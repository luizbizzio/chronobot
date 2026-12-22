import path from 'node:path';
import { createHash } from 'node:crypto';

export function clipProxy(root, name, stat) {
  const id = createHash('sha256').update(JSON.stringify([name, stat.size, stat.mtimeMs])).digest('hex');
  return path.join(root, 'data', 'clip-proxies', id + '.mp4');
}
