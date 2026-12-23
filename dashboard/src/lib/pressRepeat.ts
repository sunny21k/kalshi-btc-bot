export const PRESS_REPEAT_DELAY = 420;
export function pressRepeatTiming(elapsed: number) {
  return { delay: Math.max(140, Math.round(260 * Math.exp(-Math.max(0, elapsed) / 1500))), amount: Math.min(4, 1 + Math.floor(Math.max(0, elapsed) / 1400)) };
}
type Clock = { now: () => number; schedule: (callback: () => void, delay: number) => unknown; cancel: (timer: unknown) => void };
export function createPressRepeater(step: (offset: number) => boolean, clock: Clock = { now: () => performance.now(), schedule: (callback, delay) => setTimeout(callback, delay), cancel: timer => clearTimeout(timer as ReturnType<typeof setTimeout>) }) {
  let timer: unknown = null, generation = 0;
  const stop = () => { generation++; if (timer !== null) clock.cancel(timer); timer = null; };
  const start = (direction: -1 | 1) => {
    stop();
    const session = generation, started = clock.now();
    if (!step(direction) || session !== generation) return;
    const tick = () => {
      timer = null;
      if (session !== generation) return;
      const timing = pressRepeatTiming(clock.now() - started);
      const continued = step(direction * timing.amount);
      if (session !== generation) return;
      if (!continued) { stop(); return; }
      timer = clock.schedule(tick, timing.delay);
    };
    timer = clock.schedule(tick, PRESS_REPEAT_DELAY);
  };
  return { start, stop };
}
