export function resolveSpeechActor(actor, robots, fallback) {
  if (actor && typeof actor === 'object') return actor;
  return robots.find(robot=>robot.id===actor) || fallback;
}
