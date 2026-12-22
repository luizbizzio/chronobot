const voices = {
  chrono: { pitch: .96, tempo: 1 },
  oleo: { pitch: .76, tempo: .91 },
  mimi: { pitch: 1.27, tempo: 1.04 },
  bolt: { pitch: .88, tempo: 1.12 },
  glitch: { pitch: 1.16, tempo: 1.14 },
  byte: { pitch: 1.05, tempo: .96 },
  bip: { pitch: 1.39, tempo: 1.09 },
  thief: { pitch: .81, tempo: 1.04 },
  boss: { pitch: .71, tempo: .86 }
};
export function voiceProfile(actorId) {
  return Object.hasOwn(voices, actorId) ? voices[actorId] : voices.chrono;
}
