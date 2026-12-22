
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
for (const folder of ['src', 'public', 'scripts', 'web']) {
  for (const name of fs.readdirSync(folder).filter(file => /\.(?:js|mjs)$/.test(file))) {
    const file = path.join(folder, name);
    const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit', windowsHide: true });
    if (result.status !== 0) process.exit(result.status || 1);
  }
}
console.log('Sintaxe verificada em src, public, scripts e web.');
