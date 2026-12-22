import { playlists } from '../web/music.js';
import { musicVideos } from '../web/video-catalog.js';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { mkdir, copyFile, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const omitVideo = process.argv.includes('--no-video');
const out = resolve(omitVideo ? 'dist-lite' : 'dist');
const files = {
  'manifest.webmanifest':'web/manifest.webmanifest',
  'icon-192.png':'web/icon-192.png',
  'index.html': 'web/index.html',
  '404.html': 'web/404.html',
  'robots.txt': 'web/robots.txt',
  'sitemap.xml': 'web/sitemap.xml',
  'favicon.png': 'web/favicon.png',
  'apple-touch-icon.png': 'web/apple-touch-icon.png',
  'icon-512.png': 'web/icon-512.png',
  'chronobot.jpg': 'web/chronobot.jpg',
  'demo.css': 'web/demo.css',
  '_headers': 'web/_headers',
  'style.css': 'public/style.css',
  'fonts/BarlowSemiCondensed-ExtraBold.ttf': 'public/fonts/BarlowSemiCondensed-ExtraBold.ttf',
  'fonts/OFL-Barlow.txt': 'public/fonts/OFL-Barlow.txt',
  'LICENSE.txt': 'LICENSE',
  'MEDIA-RIGHTS.txt': 'MEDIA-RIGHTS.txt',
  'three-LICENSE.txt': 'node_modules/three/LICENSE'
};

const musicDirectories = new Set();
for (const url of [...playlists.background, ...playlists.donations]) {
  const name = url.slice(1);
  const directory = name.slice(0,name.lastIndexOf('/'));
  musicDirectories.add('music');
  musicDirectories.add(directory);
  files[name] = 'web/assets/' + name;
  await mkdir(resolve(out,directory), { recursive: true });
}

const videos = [];
const parts = new Map();
if (!omitVideo) {
  await mkdir(resolve(out, 'videoclipes'), { recursive: true });
  // Pages limits each asset to 25 MiB. Keep every byte of the supplied MP4s.
  const partSize = 16 * 1024 * 1024;
  for (const { id, title, landscape, portrait } of musicVideos) {
    const video = {id,title};
    for (const [format, source] of Object.entries({landscape,portrait})) {
      if (!source) continue;
      const bytes = await readFile(resolve(root,'public/videoclipes',source.file));
      const chunks = [];
      for (let offset = 0; offset < bytes.length; offset += partSize) {
        const part = bytes.subarray(offset,offset+partSize);
        const name = 'videoclipes/'+id+'-'+format+'-'+chunks.length+'.bin';
        parts.set(name,part);
        chunks.push({url:'/'+name,size:part.length});
      }
      video[format] = {file:source.file,codec:source.codec,parts:chunks};
    }
    videos.push(video);
  }
}
await mkdir(resolve(out, 'fonts'), { recursive: true });
// Refuse stale or unrelated files in the deployment directory.
for (const name of await readdir(out, { recursive: true })) {
  if (!['fonts','videoclipes',...musicDirectories,'sw.js','factory.js','start.js',...parts.keys(),...Object.keys(files)].includes(name.replaceAll('\\','/'))) {
    throw Error('Unexpected file in dist. Move it before building: ' + name);
  }
}
const mediaFiles = [...playlists.background,...playlists.donations,...Array.from(parts.keys(),name=>'/'+name)];
const shellFiles = ['/','/start.js','/factory.js','/style.css','/demo.css','/manifest.webmanifest',
  '/favicon.png','/icon-192.png','/icon-512.png','/apple-touch-icon.png','/fonts/BarlowSemiCondensed-ExtraBold.ttf'];
const mediaHash = createHash('sha256');
let mediaBytes = 0;
for (const path of mediaFiles) {
  const name = path.slice(1);
  const bytes = parts.get(name) ?? await readFile(resolve(root,files[name]));
  mediaHash.update(path).update(bytes);
  mediaBytes += bytes.length;
}
await build({
  absWorkingDir: root, entryPoints: {start:'web/start.js'}, outdir: out, splitting:true, chunkNames:'factory',
  define: { MEDIA_SIZE_MB:String(Math.ceil(mediaBytes/1e6)), VIDEO_PARTS_JSON: JSON.stringify(JSON.stringify(videos)) },
  bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'inline',
  plugins: [{
    name: 'local-simulator',
    setup(builder) {
      const vendors = {
        '/vendor/three.module.js': 'three',
        '/vendor/RoundedBoxGeometry.js': 'three/addons/geometries/RoundedBoxGeometry.js',
        '/vendor/RoomEnvironment.js': 'three/addons/environments/RoomEnvironment.js'
      };
      builder.onResolve({ filter: /^\/vendor\// }, ({path}) => ({
        path: fileURLToPath(import.meta.resolve(vendors[path]))
      }));
      builder.onResolve({ filter: /^\.\/mode\.js$/ }, () => ({ path: resolve(root, 'web/demo.js') }));
    }
  }],
  logLevel: 'info'
});
for (const [name,bytes] of parts) await writeFile(resolve(out,name),bytes);
await Promise.all(Object.entries(files).map(([name,source]) =>
  copyFile(resolve(root,source),resolve(out,name))));
// Point each Cloudflare build at the matching source revision.
const revision = process.env.CF_PAGES_COMMIT_SHA;
if (/^[a-f0-9]{40}$/.test(revision ?? '')) {
  const page = resolve(out,'index.html');
  const html = await readFile(page,'utf8');
  await writeFile(page,html.replace('github.com/luizbizzio/chronobot/tree/main',
    'github.com/luizbizzio/chronobot/tree/'+revision));
}
const shellHash = createHash('sha256');
for (const path of shellFiles) {
  shellHash.update(path).update(await readFile(resolve(out,path === '/' ? 'index.html' : path.slice(1))));
}
const variables = {
  SHELL_VERSION:shellHash.digest('hex'), MEDIA_VERSION:mediaHash.digest('hex'),
  SHELL_FILES:shellFiles, MEDIA_FILES:mediaFiles
};
const worker = await readFile(resolve(root,'web/sw.js'),'utf8');
const prelude = Object.entries(variables).map(([name,value])=>'const '+name+' = '+JSON.stringify(value)+';');
await writeFile(resolve(out,'sw.js'),prelude.join('\n')+'\n'+worker);
console.log('Static demo ' + (omitVideo ? 'without video' : 'with music videos') + ' in ' + out);
