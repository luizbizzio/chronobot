export function synthesizeScream(sampleRate, duration) {
  const samples = new Float32Array(Math.round(sampleRate * duration));
  const pitch = [460,750,860,780,820,660,710,560,510,330];
  let phase = 0, value = 0, previous = -1;
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate, p = time / duration, tick = Math.floor(time * 8000);
    if (tick !== previous) {
      previous = tick;
      const frequency = pitch[Math.min(9, Math.floor(p * 10))] * (1 + .06 * Math.sin(time * 63));
      phase += frequency * Math.PI * 2 / Math.min(sampleRate, 8000);
      const vowel = .61 * Math.sin(phase) + .3 * Math.sin(phase * 2) + .17 * Math.sin(phase * 3) + .12 * Math.sign(Math.sin(phase));
      value = Math.round(Math.tanh(vowel * 1.65) * 25) / 25;
    }
    const envelope = Math.min(1, time / .012) * Math.min(1, (1 - p) * 5) * (1 - p * .28);
    samples[i] = value * envelope;
  }
  return samples;
}
