/** Gulir halus dengan durasi tetap. Berhenti sendiri kalau pengunjung mulai menggulir. */

let cancel: (() => void) | null = null;

const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

export function jumpScroll(top: number): void {
  window.scrollTo({ top, behavior: "instant" as ScrollBehavior });
}

/** Durasi yang terasa wajar untuk sebuah jarak gulir, dalam milidetik. */
export function glideMs(distance: number): number {
  const screens = Math.abs(distance) / Math.max(1, window.innerHeight);
  return Math.round(Math.min(1150, Math.max(560, 460 + screens * 190)));
}

export function stopGlide(): void {
  cancel?.();
}

export function glideTo(top: number, ms: number, done?: (finished: boolean) => void): void {
  cancel?.();
  const from = window.scrollY;
  const distance = top - from;
  if (Math.abs(distance) < 2 || ms <= 0) {
    jumpScroll(top);
    done?.(true);
    return;
  }
  const start = performance.now();
  let raf = 0;
  let live = true;
  const onWheel = () => finish(false);
  const onKey = (event: KeyboardEvent) => {
    if (SCROLL_KEYS.has(event.key)) finish(false);
  };
  function finish(finished: boolean): void {
    if (!live) return;
    live = false;
    cancelAnimationFrame(raf);
    window.removeEventListener("wheel", onWheel);
    window.removeEventListener("touchstart", onWheel);
    window.removeEventListener("keydown", onKey);
    cancel = null;
    done?.(finished);
  }
  window.addEventListener("wheel", onWheel, { passive: true });
  window.addEventListener("touchstart", onWheel, { passive: true });
  window.addEventListener("keydown", onKey);
  const step = (now: number) => {
    if (!live) return;
    const p = Math.min((now - start) / ms, 1);
    const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    jumpScroll(from + distance * eased);
    if (p < 1) raf = requestAnimationFrame(step);
    else finish(true);
  };
  raf = requestAnimationFrame(step);
  cancel = () => finish(false);
}
