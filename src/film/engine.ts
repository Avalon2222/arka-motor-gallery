/**
 * Penggerak film: membaca posisi gulir, menghaluskannya, menyusun lapisan lewat timeline,
 * lalu menggambar kanvas dan mengatur teks di atasnya.
 */
import { CARS, HALLS, PAINT, paintBySlug } from "../content/cars.ts";
import { IDENTITY_PAINT, Painter, srgbToLinear, type PaintSpec, type PaintState, type TexInfo } from "./gl.ts";
import { activeStop, buildStops, compose, presence, restOf, type Dims, type Env, type Rect, type Script } from "./timeline.ts";

export const SCRIPT: Script = { stops: buildStops(HALLS), halls: HALLS };
export const LAST = SCRIPT.stops.length - 1;

const ATRIUM = { wide: { w: 2560, h: 1440 }, tall: { w: 1820, h: 1530 } };
const SWEEP_MS = 1150;

export interface EngineOptions {
  base: string;
  root: HTMLElement;
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  ui: HTMLElement;
  veil: HTMLElement;
  portrait: boolean;
  getPaint: (id: string) => string;
  /** Tahan sapuan warna di kemajuan tertentu (untuk tangkapan layar). */
  holdSweep?: number | null;
  onActive: (stop: number) => void;
  onLive: () => void;
}

interface Sweep {
  from: string;
  to: string;
  start: number;
}

export class Engine {
  private painter: Painter;
  private raf = 0;
  private u = 0;
  private target = 0;
  private lastTime = 0;
  private dirty = true;
  private visible = true;
  private live = false;
  private active = -1;
  private W = 1;
  private H = 1;
  private topH = 1;
  private uiH = 1;
  private inset = 0;
  private weights: [number, number, number] = [1, 1, 1];
  private weightGoal: [number, number, number] = [1, 1, 1];
  private pointer: [number, number] = [0, 0];
  private pointerGoal: [number, number] = [0, 0];
  private sweeps = new Map<string, Sweep>();
  private overlays: HTMLElement[] = [];
  private labels: HTMLElement[][] = [];
  private railDots: HTMLElement[] = [];
  private cleanup: (() => void)[] = [];
  private shown = new Set<string>();

  constructor(private o: EngineOptions) {
    this.painter = new Painter(o.canvas, (key) => this.source(key), () => {
      this.dirty = true;
    });
    this.overlays = Array.from(o.ui.querySelectorAll<HTMLElement>("[data-stop]"));
    HALLS.forEach((_, h) => {
      this.labels[h] = Array.from(o.ui.querySelectorAll<HTMLElement>(`[data-panel^="${h}-"]`));
    });
    this.railDots = Array.from(o.ui.querySelectorAll<HTMLElement>("[data-rail]"));
    for (const car of CARS) this.sweeps.set(car.id, { from: o.getPaint(car.id), to: o.getPaint(car.id), start: -1e9 });

    const onScroll = () => this.readScroll();
    const onResize = () => {
      this.measure();
      this.readScroll();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    const observer = new ResizeObserver(onResize);
    observer.observe(o.stage);
    observer.observe(o.ui);
    const io = new IntersectionObserver((entries) => {
      this.visible = entries.some((entry) => entry.isIntersecting);
      if (this.visible) this.dirty = true;
    });
    io.observe(o.root);
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      this.pointerGoal = [(event.clientX / this.W) * 2 - 1, (event.clientY / this.H) * 2 - 1];
    };
    o.stage.addEventListener("pointermove", onMove);
    this.cleanup.push(() => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      observer.disconnect();
      io.disconnect();
      o.stage.removeEventListener("pointermove", onMove);
    });

    this.measure();
    this.readScroll();
    this.u = this.target;
    void this.preload();
    this.raf = requestAnimationFrame(this.tick);
  }

  /** Muat tekstur berurutan sesuai jalan cerita, supaya gulir pertama tidak menunggu. */
  private async preload(): Promise<void> {
    const order = ["atrium", ...HALLS.flatMap((hall) => hall.cars), "outro"];
    const start = Math.max(0, Math.round(this.target) - 1);
    const around = SCRIPT.stops.slice(start, start + 3).map((stop) => stop.tex);
    for (const key of [...new Set([...around, ...order])]) {
      if (this.painter.lost) return;
      await this.painter.ensure(key);
    }
  }

  private source(key: string): TexInfo {
    const base = this.o.base;
    const m = this.o.portrait ? "-m" : "";
    if (key === "atrium") return { img: `${base}/film/atrium${m}.webp`, dep: `${base}/film/atrium${m}-d.webp` };
    const name = key === "outro" ? "outro-b" : key;
    return { img: `${base}/cars/${name}${m}.webp`, map: `${base}/cars/${name}${m}-s.webp`, dep: `${base}/cars/${name}${m}-d.webp` };
  }

  private dims = (key: string): Dims => {
    if (key === "atrium") return { ...(this.o.portrait ? ATRIUM.tall : ATRIUM.wide), box: [0.3, 0.35, 0.4, 0.3] };
    const meta = PAINT[key === "outro" ? "outro-b" : key];
    return this.o.portrait ? { w: meta.mw, h: meta.mh, box: meta.mbox } : { w: meta.w, h: meta.h, box: meta.box };
  };

  private measure(): void {
    const { stage, ui, canvas } = this.o;
    this.W = Math.max(1, stage.clientWidth);
    this.H = Math.max(1, stage.clientHeight);
    const uiH = Math.max(1, ui.clientHeight);
    this.uiH = Math.min(uiH, this.H);
    this.inset = parseFloat(getComputedStyle(stage).getPropertyValue("--top-h")) || 64;
    this.topH = Math.round(uiH * (uiH < 620 ? 0.5 : uiH < 760 ? 0.54 : 0.58));
    stage.style.setProperty("--top", `${this.topH}px`);
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.4e6 / (this.W * this.H)));
    this.painter.resize(Math.round(this.W * dpr), Math.round(this.H * dpr));
    canvas.style.width = `${this.W}px`;
    canvas.style.height = `${this.H}px`;
    this.dirty = true;
  }

  private travel(): number {
    return Math.max(1, this.o.root.offsetHeight - this.o.stage.offsetHeight);
  }

  private readScroll(): void {
    const top = this.o.root.getBoundingClientRect().top;
    this.target = Math.min(Math.max(-top / this.travel(), 0), 1) * LAST;
  }

  /** Pindah ke sebuah perhentian; lompatan jauh ditutup tirai singkat. */
  goTo(stop: number): void {
    const rootTop = this.o.root.getBoundingClientRect().top + window.scrollY;
    const y = rootTop + (restOf(stop) / LAST) * this.travel();
    const far = Math.abs(restOf(stop) - this.u) > 1.3;
    if (!far) {
      window.scrollTo({ top: y, behavior: "smooth" });
      return;
    }
    const veil = this.o.veil;
    veil.classList.add("is-on");
    window.setTimeout(() => {
      window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
      this.readScroll();
      this.u = this.target;
      this.dirty = true;
      window.setTimeout(() => veil.classList.remove("is-on"), 90);
    }, 190);
  }

  setHover(index: number | null): void {
    this.weightGoal = index === null ? [1, 1, 1] : ([0, 1, 2].map((i) => (i === index ? 1.5 : 0.75)) as [number, number, number]);
  }

  /** Warna cat berubah: sapukan bila mobilnya sedang terlihat, langsung ganti bila tidak. */
  paintChanged(id: string, slug: string): void {
    const sweep = this.sweeps.get(id);
    if (!sweep || sweep.to === slug) return;
    const seen = this.shown.has(id) || (id === CARS[0].id && this.shown.has("outro"));
    this.sweeps.set(id, { from: sweep.to, to: slug, start: seen ? performance.now() : -1e9 });
    this.dirty = true;
  }

  private spec(id: string, slug: string, k: number): PaintSpec {
    const paint = paintBySlug(id, slug);
    if (!paint.hex) return IDENTITY_PAINT;
    const lin = srgbToLinear(paint.hex);
    return { rgb: [lin[0] * k, lin[1] * k, lin[2] * k], lift: paint.lift, neutral: paint.neutral, gloss: paint.gloss };
  }

  private paintState = (tex: string, now: number): PaintState | null => {
    const id = tex === "outro" ? CARS[0].id : tex;
    const sweep = this.sweeps.get(id);
    if (!sweep) return null;
    const meta = PAINT[tex === "outro" ? "outro-b" : tex];
    const hold = this.o.holdSweep ?? null;
    const raw = hold !== null && sweep.from !== sweep.to ? hold : Math.min(Math.max((now - sweep.start) / SWEEP_MS, 0), 1);
    const t = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
    return { from: this.spec(id, sweep.from, meta.k), to: this.spec(id, sweep.to, meta.k), t: raw >= 1 ? 1 : t, src: meta.a };
  };

  private sweeping(now: number): boolean {
    for (const sweep of this.sweeps.values()) if (now - sweep.start < SWEEP_MS + 40) return true;
    return false;
  }

  private tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min((now - (this.lastTime || now)) / 1000, 0.1);
    this.lastTime = now;
    if (!this.visible || this.painter.lost) return;

    let moving = false;
    const gap = this.target - this.u;
    if (Math.abs(gap) > 0.0004) {
      this.u += gap * (1 - Math.exp(-dt / 0.11));
      moving = true;
    } else if (gap !== 0) {
      this.u = this.target;
      moving = true;
    }
    for (let i = 0; i < 3; i++) {
      const d = this.weightGoal[i] - this.weights[i];
      if (Math.abs(d) > 0.001) {
        this.weights[i] += d * (1 - Math.exp(-dt / 0.14));
        moving = true;
      }
    }
    for (let i = 0; i < 2; i++) {
      const d = this.pointerGoal[i] - this.pointer[i];
      if (Math.abs(d) > 0.002) {
        this.pointer[i] += d * (1 - Math.exp(-dt / 0.25));
        moving = true;
      }
    }
    const sweeping = this.sweeping(now);
    if (!moving && !this.dirty && !sweeping) return;
    this.dirty = false;
    this.render(now);
  };

  private render(now: number): void {
    const sum = this.weights[0] + this.weights[1] + this.weights[2];
    const env: Env = {
      W: this.W,
      H: this.H,
      uiH: this.uiH,
      inset: this.inset,
      portrait: this.o.portrait,
      topH: this.topH,
      dims: this.dims,
      weights: [(this.weights[0] * 3) / sum, (this.weights[1] * 3) / sum, (this.weights[2] * 3) / sum],
    };
    const frame = compose(this.u, env, SCRIPT);
    this.shown = new Set(frame.layers.map((layer) => layer.tex));
    for (const key of this.shown) if (!this.painter.isReady(key)) void this.painter.ensure(key);
    const amp = this.o.portrait ? 0 : 0.0055;
    const complete = this.painter.draw(
      frame.layers,
      this.W,
      this.H,
      this.dims,
      (tex) => this.paintState(tex, now),
      [-this.pointer[0] * amp, -this.pointer[1] * amp * 0.6],
    );
    if (complete && !this.live) {
      this.live = true;
      this.o.onLive();
    }

    // teks di atas kanvas
    for (const el of this.overlays) {
      const k = Number(el.dataset.stop);
      const p = presence(this.u, k, LAST);
      const on = p > 0.01;
      if (el.dataset.on !== (on ? "1" : "0")) {
        el.dataset.on = on ? "1" : "0";
        el.style.visibility = on ? "visible" : "hidden";
      }
      if (on) {
        el.style.opacity = p.toFixed(3);
        el.style.setProperty("--p", p.toFixed(3));
      }
      const usable = p > 0.6;
      if (el.inert === usable) el.inert = !usable;
    }
    HALLS.forEach((_, h) => {
      const list = this.labels[h];
      const panels = frame.panels && frame.panels.hall === h ? frame.panels : null;
      list.forEach((el, i) => {
        if (!panels) return;
        const rect: Rect = panels.rects[i];
        el.style.transform = `translate3d(${rect.x.toFixed(1)}px, ${rect.y.toFixed(1)}px, 0)`;
        el.style.width = `${rect.w.toFixed(1)}px`;
        el.style.height = `${rect.h.toFixed(1)}px`;
      });
    });

    const active = activeStop(this.u, LAST);
    if (active !== this.active) {
      this.active = active;
      this.o.onActive(active);
      const stop = SCRIPT.stops[active];
      const group = stop.kind === "hero" ? 0 : stop.kind === "outro" ? HALLS.length + 1 : stop.hall + 1;
      this.railDots.forEach((dot) => dot.toggleAttribute("data-current", Number(dot.dataset.rail) === group));
    }
    const hint = this.o.ui.querySelector<HTMLElement>("[data-hint]");
    if (hint) hint.style.opacity = String(Math.max(0, 1 - this.u * 4));
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((fn) => fn());
    this.painter.dispose();
  }
}
