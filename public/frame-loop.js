// One scheduler for canvas work: optional frame-rate cap, native vsync when
// `fps` is 0 or Infinity, no hidden-tab work, and explicit invalidation for
// static (reduced-motion) drawings. `animated` may be a function, for a
// canvas that moves in one mode only.
export function createFrameLoop(draw, {
  fps = 60,
  animated = true,
  element = null,
} = {}) {
  const interval = fps > 0 && Number.isFinite(fps) ? 1000 / fps : 0;
  let frame = null, last = null, previousDraw = null, visible = true, dirty = true, disposed = false;

  const isMoving = () => (typeof animated === 'function' ? animated() : animated);

  function schedule() {
    if (!disposed && !document.hidden && visible && frame === null) {
      frame = requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    frame = null;
    if (disposed || document.hidden || !visible) return;
    const elapsed = last === null ? interval : now - last;
    // Small tolerance avoids halving the rate due to vsync rounding.
    const due = interval === 0 || elapsed >= interval - 0.5;
    if (dirty || due) {
      const dt = previousDraw === null ? 0 : Math.min((now - previousDraw) / 1000, 0.1);
      previousDraw = now;
      if (interval === 0) {
        last = now;
      } else if (dirty && !due) {
        // An explicit early draw re-anchors the cadence instead of pulling the
        // following frame early too (which causes 8ms/16ms judder at 120 Hz).
        last = now;
      } else {
        const remainder = elapsed % interval;
        last = now - (remainder < interval - 0.5 ? remainder : 0);
      }
      dirty = false;
      draw(now, dt);
    }
    if (isMoving() && !globalThis.taVisualBaselines) schedule();
  }
  function invalidate(force = false) {
    // When an animated loop is already scheduled on cadence, avoid setting
    // `dirty` so input events (pointermove, playback ticks) cannot break
    // frame pacing. Always mark dirty when idle, paused, or forced (resize).
    if (force || frame === null || !isMoving() || globalThis.taVisualBaselines) {
      dirty = true;
    }
    schedule();
  }
  function visibilityChanged() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    last = previousDraw = null;
    invalidate(true);
  }
  const onResize = () => invalidate(true);
  document.addEventListener('visibilitychange', visibilityChanged);
  window.addEventListener('resize', onResize);
  const observer = element && typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      visibilityChanged();
    }) : null;
  if (observer) observer.observe(element);
  schedule();
  return {
    invalidate,
    dispose() {
      disposed = true;
      if (frame !== null) cancelAnimationFrame(frame);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', visibilityChanged);
      window.removeEventListener('resize', onResize);
    },
  };
}
