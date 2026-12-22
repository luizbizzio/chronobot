import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

export function windowsStartup(root) {
  let enabled = process.platform === 'win32' ? undefined : null;
  async function run(mode) {
    const { stdout } = await exec('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File',
      path.join(root, 'scripts', 'windows-startup.ps1'), '-Mode', mode, '-NodeExecutable', process.execPath
    ], { windowsHide: true, timeout: 12000 });
    enabled = stdout.trim() === 'enabled';
    return enabled;
  }
  let initial, write = Promise.resolve();
  function get() {
    if (enabled !== undefined) return enabled;
    return initial ??= run('status').catch(() => (enabled = null));
  }
  return {
    get,
    set(value) {
      if (process.platform !== 'win32') throw new Error('Recurso disponível no Windows.');
      write = write.catch(() => {}).then(async () => {
        await get();
        return run(value ? 'enable' : 'disable');
      });
      return write;
    }
  };
}
