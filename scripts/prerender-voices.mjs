import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { Chatterbox } from '../src/chatterbox.js';
import { voicePresets } from '../src/voice-presets.js';
import {pollVoicePresets,pollOpening} from '../public/silly-polls.js';
import {audiencePolls} from '../src/audience-polls.js';
import {farewellLines} from '../public/farewell-lines.js';
import {cast} from '../public/chaos-catalog.js';
import { audienceLines } from '../public/audience-lines.js';
import { scenes } from '../public/chaos-catalog.js';
import { VoiceStudio } from '../src/voice-studio.js';

process.env.CHRONO_TTS_BACKGROUND = '1';
const audiencePresets=[...audienceLines,...scenes.hideBox.lines.map((text,i)=>({actor:scenes.hideBox.actors[i],text}))];
const actors = process.argv.find(argument => argument.startsWith('--actors='))?.slice(9).split(',');
const farewellPresets=[{actor:'chrono',text:farewellLines.intro},...Object.keys(cast).map(actor=>({actor,text:farewellLines.chorus}))];
const polls=[...pollVoicePresets,...['inspection','rps'].map(id=>({actor:'chrono',text:pollOpening(audiencePolls[id])}))];
const presets=(process.argv.includes('--polls') ? polls : process.argv.includes('--farewell') ? farewellPresets : process.argv.includes('--audience') ? audiencePresets : voicePresets)
  .filter(line => !actors || actors.includes(line.actor));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const engine = new Chatterbox(root);
const studio = new VoiceStudio(engine);
const abort = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  abort.abort();
  engine.close();
  studio.light.close();
});

try {
  await studio.loaded;
  if (!engine.installed && !studio.light.installed) throw new Error('Instale as vozes com scripts/setup-light-voices.ps1.');
  const selected = presets.toSorted((a,b) => JSON.stringify(studio.synthesis(a.actor)).localeCompare(JSON.stringify(studio.synthesis(b.actor))));
  const initial = await studio.progress(selected);
  let ready = initial.ready;
  console.log(`[Presets] ${ready}/${initial.total} áudios prontos.`);
  let remaining = selected;
  for (let pass = 0; pass < 3 && !abort.signal.aborted; pass++) {
    const failed = [];
    for (const { actor, text } of remaining) {
      if (abort.signal.aborted) break;
      const synthesis = studio.synthesis(actor);
      const worker = studio.engineFor(synthesis);
      const saved = await studio.cached(actor, text);
      if (saved) {
        await studio.mix(saved, studio.profile(actor));
        continue;
      }
      if (worker.retryAt > Date.now()) await wait(worker.retryAt - Date.now() + 100, undefined, { signal: abort.signal });
      const audio = await worker.render(actor, text, true, { synthesis, attemptOffset: pass * 2, timeoutMs: 220000 });
      if (audio) {
        await studio.mix(audio, studio.profile(actor));
        console.log(`[Presets] ${++ready}/${initial.total} · ${actor}`);
      }
      else failed.push({ actor, text });
    }
    if (!failed.length) break;
    remaining = failed;
  }
  const final = await studio.progress(selected);
  console.log(`[Presets] ${final.ready}/${final.total} áudios prontos.`);
  if (final.ready !== final.total) process.exitCode = 1;
} catch (error) {
  if (!abort.signal.aborted) {
    console.error(error.message);
    process.exitCode = 1;
  }
} finally {
  engine.close();
  studio.light.close();
}
