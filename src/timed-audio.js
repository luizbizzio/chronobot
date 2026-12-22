import { readWordTimes } from '../public/caption-timing.js';

export function wordsInAudio(audio) {
  return readWordTimes(audio.buffer.slice(audio.byteOffset, audio.byteOffset + audio.byteLength));
}

export function withWordTimes(audio, words) {
  if (!words?.length || audio.toString('ascii', 0, 4) !== 'RIFF') return audio;
  const json = Buffer.from(JSON.stringify(words));
  const chunk = Buffer.alloc(8 + json.length + json.length % 2);
  chunk.write('ctim');
  chunk.writeUInt32LE(json.length, 4);
  json.copy(chunk, 8);
  const result = Buffer.concat([audio, chunk]);
  result.writeUInt32LE(result.length - 8, 4);
  return result;
}
