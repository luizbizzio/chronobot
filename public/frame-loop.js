export function startFrameLoop(frame, fps, runtime = window) {
  let last = -Infinity, lastRaf = runtime.performance.now(), stopped = false, timer;
  function draw(now) { last = now; frame(now); }
  function raf(now) {
    if (stopped) return;
    lastRaf = now;
    runtime.requestAnimationFrame(raf);
    draw(now);
  }
  function fallback() {
    if (stopped) return;
    const interval = 1000 / fps(), now = runtime.performance.now();
    const suspended = runtime.document?.hidden || now-lastRaf > Math.max(100, interval*2);
    timer = runtime.setTimeout(fallback, interval);
    if (suspended && now-last >= interval*.9) draw(now);
  }
  runtime.requestAnimationFrame(raf);
  timer = runtime.setTimeout(fallback, 1000 / fps());
  return () => { stopped = true; runtime.clearTimeout(timer); };
}
