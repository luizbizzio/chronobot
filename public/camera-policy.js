
import { epicShot } from './show-clock.js';
import { danceShotIndex } from './donate-routines.js';

export function limitDistance(distance, config, presentation = false) {
  return Math.max(config.minDistance, Math.min(presentation ? config.presentationDistance : config.maxDistance, distance));
}

export function eventShot(config, show, speaker, carrying, featured, busy, scene, featuredKind, addressing) {
  if (show?.epic) return epicShot(show);
  if (show?.onStage && show.shots) return 'dance:'+danceShotIndex(show.time,show.duration);
  if (scene?.id === 'beltRepair') return 'scene:beltRepair:' + scene.frames.map(robot => robot.id).join(',');
  if (addressing) return 'audience';
  if (scene?.pollId || scene?.holdCamera) return 'scene:'+scene.id+':'+scene.frames.map(robot=>robot.id).join(',');
  if (!config.dynamic) return 'pyramid';
  const priority = config.priorities;
  let shot = null, highest = 0;
  function select(candidate, score) {
    if (score > highest) { shot = candidate; highest = score; }
  }
  if (show && !show.short) select(show.shots ? 'dance:'+danceShotIndex(show.time,show.duration) : 'dance',
    show.routine.tier >= 2 ? priority.premium : priority.dance);
  if (show?.short && show.time<3.25) select('thanks',priority.dance);
  if (speaker) select('speech', priority.speech);
  if (scene) select('scene:' + scene.id + ':' + scene.frames.map(robot => robot.id).join(','), scene.priority);
  if (carrying) select('stacking', priority.stacking);
  if (featured) {
    if (featuredKind) select(featuredKind,Math.max(priority.production,priority.stacking,priority.dance)+1);
    const production = featured.stage === 1 ? 'funnel'
      : featured.stage >= 4 && featured.stage <= 6 ? 'finishing' : 'production';
    select(production, priority.production + (busy && featured.stage <= 1 ? 14 : 0));
  }
  return shot;
}
