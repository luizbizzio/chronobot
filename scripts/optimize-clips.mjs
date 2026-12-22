import { existsSync, mkdirSync, readdirSync, renameSync, statSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clipProxy } from '../src/clip-proxy.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const directory = path.join(root, 'public', 'videoclipes');
for (const entry of readdirSync(directory, { withFileTypes: true })) {
  if (!entry.isFile() || !/\.(mp4|webm|m4v|ogv)$/i.test(entry.name)) continue;
  const input = path.join(directory, entry.name);
  const output = clipProxy(root, entry.name, statSync(input));
  if (existsSync(output)) continue;
  mkdirSync(path.dirname(output), { recursive: true });
  const temporary = output + '.tmp.mp4';
  const args = ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-threads', '2', '-i', input,
    '-filter_threads', '1', '-vf', "fps=30,scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p",
    '-map', '0:v:0', '-map', '0:a:0?'];
  const encode = options => spawnSync('ffmpeg', [...args, ...options, '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart', temporary], { windowsHide: true, stdio: 'inherit' }).status === 0;
  if (encode(['-c:v', 'h264_amf', '-quality', 'speed', '-b:v', '2300k']) ||
      encode(['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-threads', '2'])) {
    renameSync(temporary, output);
    console.log('Cópia otimizada de ' + entry.name);
  } else {
    rmSync(temporary, { force: true });
    process.exitCode = 1;
  }
}
