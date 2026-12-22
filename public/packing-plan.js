export function planPacking(config, random = Math.random) {
  if (!config.enabled) return null;
  const foam = random() < config.foamChance, balls = random() < config.ballsChance;
  if (!foam && !balls) return null;
  const count = config.minPieces + Math.floor(random() * (config.maxPieces - config.minPieces + 1));
  return {
    seconds: config.fillSeconds, foam, balls, progress: 0,
    pieces: Array.from({ length: count }, (_, i) => {
      const angle = (i * 2.39996 + random() * .52) % (2 * Math.PI);
      const distance = .225 + random() * .146;
      const size = .026 + random() * .016;
      return {
        foam: foam && (!balls || i % 3 === 0),
        color: config.colors[Math.floor(random() * config.colors.length)],
        size, x: Math.sin(angle) * distance, z: Math.cos(angle) * distance,
        y: .09 + size + (i % 4) * .024, start: .89 + random() * .22 * config.intensity,
        release: i / count * .43, angle
      };
    })
  };
}

export function fillHeight(piece, progress) {
  const p = Math.max(0, Math.min(1, (progress - piece.release) / (.92 - piece.release)));
  return piece.y + (piece.start - piece.y) * (1 - p * p) + Math.sin(p * 3 * Math.PI) * .018 * p * (1 - p);
}


