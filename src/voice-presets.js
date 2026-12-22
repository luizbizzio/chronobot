import { ambientLines, danceInvites, factoryJokes, softwareUpdated, stockRequest } from '../public/ambient.js';
import { actorLines } from '../public/actor-lines.js';
import { alternateScripts, cast, scenes } from '../public/chaos-catalog.js';
import { ruleReplies } from './ai.js';
import {pollVoicePresets} from '../public/silly-polls.js';
import {audiencePolls} from './audience-polls.js';
import {pollOpening} from '../public/silly-polls.js';
import { audienceLines } from '../public/audience-lines.js';
import {farewellLines} from '../public/farewell-lines.js';
import {escapeLines} from '../public/box-escape-lines.js';

// The event director uses these workers for scenes without a fixed cast.
const workers = Object.keys(cast).filter(actor => !['chrono', 'thief', 'boss'].includes(actor));
const presets = new Map();
function add(actor, text) {
  presets.set(actor + '\0' + text, { actor, text });
}

for(const {actor,text} of pollVoicePresets)add(actor,text);
for(const id of ['inspection','rps'])add('chrono',pollOpening(audiencePolls[id]));
add('chrono',farewellLines.intro);
for(const actor of Object.keys(cast))add(actor,farewellLines.chorus);
add('chrono', stockRequest.reply);
for(const key of ['question','happy','sad'])add('chrono',escapeLines[key]);
for(const actor of ['mimi','byte'])for(const key of ['yes','no'])add(actor,escapeLines[key]);
add('chrono', softwareUpdated.reply);
for (const {actor,text} of audienceLines) add(actor,text);
for (const index of [...danceInvites, ...factoryJokes]) add('chrono', ambientLines[index]);
export const chatPresets = new Set(Object.values(ruleReplies));
for (const text of chatPresets) add('chrono', text);
const roles = [], factory = ambientLines.map(text => ({ actor: 'chrono', text })), dialogues = [];
for (let index = 0; index < Math.max(...Object.values(actorLines).map(lines => lines.length)); index++) {
  for (const [actor, lines] of Object.entries(actorLines)) if (lines[index]) roles.push({ actor, text: lines[index] });
}
const fixedFirst = Object.entries(scenes).sort(([, a], [, b]) => Number(Array.isArray(b.actors)) - Number(Array.isArray(a.actors)));
for (const [id, scene] of fixedFirst) {
  for (const script of [scene.lines, ...(alternateScripts[id] || [])]) {
    for (const [index, text] of script.entries()) {
      const actors = Array.isArray(scene.actors) ? [scene.actors[index % scene.actors.length]] : workers;
      for (const actor of actors) dialogues.push({ actor, text });
    }
  }
}
for (let i = 0; i < Math.max(roles.length, factory.length, dialogues.length); i++) {
  for (const entry of [dialogues[i], roles[i], factory[i]]) if (entry) add(entry.actor, entry.text);
}

export const voicePresets = [...presets.values()];
