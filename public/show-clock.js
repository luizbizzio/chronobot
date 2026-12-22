
export function shortGiftShow(show, onStage) {
  return !show.epic && !show.dance && !onStage;
}

export function advanceShow(show, dt) {
  show.time = Math.min(show.duration, show.time + dt);
  if (show.epic && !show.exploded && show.time >= show.timeline.blast) {
    show.exploded = true;
    return 'blast';
  }
  return show.time >= show.duration ? 'finished' : null;
}

export function epicShot(show) {
  const { time, timeline } = show;
  if (time < timeline.blast) return 'warning';
  if (time < timeline.reaction) return 'blast';
  return time < timeline.aftermath ? 'reaction' : 'aftermath';
}
