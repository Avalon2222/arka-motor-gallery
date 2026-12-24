/**
 * Panggung studio: satu mobil layar penuh yang bisa diputar dengan geseran dan dicat ulang langsung.
 *
 * Saat diam di sudut awal yang tampil adalah foto hall yang tajam. Begitu digeser, gambar berganti
 * ke bingkai putaran pada sudut itu, dan cat tetap dihitung di shader yang sama dengan film.
 */
import { PAINT } from "../content/cars.ts";
import spinData from "../content/spin.json" with { type: "json" };
import { Painter, type PaintState, type TexInfo } from "../film/gl.ts";
import { SWEEP_MS, sweepState, type Sweep } from "../film/paints.ts";
import type { Layer } from "../film/timeline.ts";
import { WINDOW_H, WORLD_W, coast, loadOrder, nearestReady, pxPerFrame, viewFor, winAt, winFromBox, type SpinMeta, type Win } from "./view.ts";

export const SPIN = spinData as unknown as Record<string, SpinMeta>;

/** Lama sapuan saat mobil berganti di dalam studio. */
const SWITCH_MS = 900;
const SPIN_KEY = "spin:";

export interface TurnInfo {
  /** Bingkai yang sedang tampil, -1 bila mobil ini belum punya putaran. */
  index: number;
  n: number;
  /** Bagian bingkai yang sudah termuat, 0..1. */
  loaded: number;
  dragging: boolean;
}

export interface TurnOptions {
  base: string;
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  getPaint: (id: string) => string;
  /** Lebar panel teks yang menutupi sisi kiri panggung, dalam piksel. */
  leftCover: () => number;
  /** Pengunjung meminta animasi dikurangi: tanpa ayunan petunjuk dan tanpa sapuan ganti mobil. */
  reduced: boolean;
  /** Hemat data: putaran tidak dimuat, cukup foto hall. */
  lite: boolean;
  onLive: () => void;
  onTurn: (info: TurnInfo) => void;
}

interface CarState {
  id: string;
  spin: SpinMeta | null;
  still: Win;
  frames: (HTMLImageElement | null)[];
  maps: (HTMLImageElement | null)[];
  ready: boolean[];
  loaded: number;
  pos: number;
  vel: number;
  /** Bingkai yang sedang ada di tekstur, -1 bila belum ada. */
  shown: number;
  /** 0 = bingkai putaran, 1 = foto hall yang tajam. */
  crisp: number;
  restSince: number;
  sweep: Sweep;
  gone: boolean;
  touched: boolean;
  nudge: number | null;
  seek: number | null;
}

const hinted = new Set<string>();

/** Arah dan jauhnya ayunan petunjuk: ke sisi busur yang lebih panjang, paling banyak tujuh bingkai. */
function nudgeReach(spin: SpinMeta): [number, number] {
  const side = spin.n - 1 - spin.home >= spin.home ? 1 : -1;
  return [side, Math.min(7, side > 0 ? spin.n - 1 - spin.home : spin.home)];
}

export class Turntable {
  private painter: Painter;
  private raf = 0;
  private lastTime = 0;
  private dirty = true;
  private live = false;
  private W = 1;
  private H = 1;
  private cur: CarState | null = null;
  private prev: CarState | null = null;
  private switchStart: number | null = null;
  private drag: { x: number; pos: number; lastX: number; lastT: number; id: number; moved: boolean } | null = null;
  private left = 0;
  private pointer: [number, number] = [0, 0];
  private pointerGoal: [number, number] = [0, 0];
  private cleanup: (() => void)[] = [];
  private lastInfo = "";

  constructor(private o: TurnOptions) {
    this.painter = new Painter(o.canvas, (key) => this.source(key), () => {
      this.dirty = true;
    });
    const stage = o.stage;
    const onResize = () => this.measure();
    const observer = new ResizeObserver(onResize);
    observer.observe(stage);
    window.addEventListener("resize", onResize);

    const onDown = (event: PointerEvent) => {
      const st = this.cur;
      if (!st?.spin || st.shown < 0 || (event.pointerType === "mouse" && event.button !== 0)) return;
      // posisi dihitung dari tempat mobil sedang berada, termasuk bila ayunan petunjuk sedang berjalan
      this.drag = { x: event.clientX, pos: st.pos, lastX: event.clientX, lastT: event.timeStamp, id: event.pointerId, moved: false };
      st.vel = 0;
      st.nudge = null;
      st.seek = null;
      stage.setPointerCapture(event.pointerId);
      this.dirty = true;
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "touch") {
        const box = stage.getBoundingClientRect();
        this.pointerGoal = [((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1];
      }
      const st = this.cur;
      const drag = this.drag;
      if (!drag || !st?.spin || event.pointerId !== drag.id) return;
      // sentuhan yang ternyata menggulir halaman tidak dihitung sebagai memutar
      if (!drag.moved) {
        if (Math.abs(event.clientX - drag.x) < 4) return;
        drag.moved = true;
        st.touched = true;
        stage.dataset.drag = "1";
      }
      const per = pxPerFrame(this.W, st.spin.n);
      // geser ke kiri = kamera berjalan ke arah buritan = nomor bingkai naik
      const want = drag.pos - (event.clientX - drag.x) / per;
      st.pos = st.spin.loop ? ((want % st.spin.n) + st.spin.n) % st.spin.n : Math.min(Math.max(want, 0), st.spin.n - 1);
      const dt = Math.max(event.timeStamp - drag.lastT, 1) / 1000;
      const v = -(event.clientX - drag.lastX) / per / dt;
      st.vel = st.vel * 0.6 + v * 0.4;
      drag.lastX = event.clientX;
      drag.lastT = event.timeStamp;
      this.dirty = true;
    };
    const onUp = (event: PointerEvent) => {
      const drag = this.drag;
      if (!drag || event.pointerId !== drag.id) return;
      this.drag = null;
      delete stage.dataset.drag;
      const st = this.cur;
      if (st) {
        if (!drag.moved || event.type === "pointercancel" || event.timeStamp - drag.lastT > 90) st.vel = 0;
        st.vel = Math.min(Math.max(st.vel, -70), 70);
      }
      this.dirty = true;
    };
    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerup", onUp);
    stage.addEventListener("pointercancel", onUp);
    this.cleanup.push(() => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onUp);
    });

    this.measure();
    this.raf = requestAnimationFrame(this.tick);
  }

  private source(key: string): TexInfo {
    const base = this.o.base;
    // peta kedalaman hanya dipakai mobil tanpa putaran, untuk paralaks kursor
    return { img: `${base}/cars/${key}.webp`, map: `${base}/cars/${key}-s.webp`, dep: SPIN[key] && !this.o.lite ? undefined : `${base}/cars/${key}-d.webp` };
  }

  private measure(): void {
    const { stage, canvas } = this.o;
    this.W = Math.max(1, stage.clientWidth);
    this.H = Math.max(1, stage.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.4e6 / (this.W * this.H)));
    this.painter.resize(Math.round(this.W * dpr), Math.round(this.H * dpr));
    canvas.style.width = `${this.W}px`;
    canvas.style.height = `${this.H}px`;
    this.left = this.o.leftCover();
    this.dirty = true;
  }

  /** Tampilkan mobil lain. Mobil sebelumnya tetap terlihat sampai foto yang baru siap, lalu disapu. */
  setCar(id: string): void {
    if (this.cur?.id === id) return;
    const meta = PAINT[id];
    if (!meta) return;
    if (this.prev) this.retire(this.prev);
    this.prev = this.cur;
    this.switchStart = null;
    this.drag = null;
    delete this.o.stage.dataset.drag;
    const spin = this.o.lite ? null : (SPIN[id] ?? null);
    const slug = this.o.getPaint(id);
    const st: CarState = {
      id,
      spin,
      still: winFromBox(meta.box, meta.h),
      frames: spin ? new Array(spin.n).fill(null) : [],
      maps: spin ? new Array(spin.n).fill(null) : [],
      ready: spin ? new Array(spin.n).fill(false) : [],
      loaded: 0,
      pos: spin ? spin.home : 0,
      vel: 0,
      shown: -1,
      crisp: 1,
      restSince: 0,
      sweep: { from: slug, to: slug, start: -1e9 },
      gone: false,
      touched: false,
      nudge: null,
      seek: null,
    };
    this.cur = st;
    this.left = this.o.leftCover();
    void this.painter.ensure(id).then(() => {
      if (!st.gone && spin) this.loadFrames(st, spin);
    });
    this.dirty = true;
  }

  private loadFrames(st: CarState, spin: SpinMeta): void {
    const dir = `${this.o.base}/spin/${st.id}`;
    const queue = loadOrder(spin.n, spin.home);
    const load = (url: string) =>
      new Promise<HTMLImageElement | null>((done) => {
        const image = new Image();
        image.decoding = "async";
        image.onload = () => done(image);
        image.onerror = () => done(null);
        image.src = url;
      });
    const next = async (): Promise<void> => {
      while (queue.length > 0 && !st.gone) {
        const i = queue.shift()!;
        const name = String(i).padStart(2, "0");
        const [frame, map] = await Promise.all([load(`${dir}/${name}.webp`), load(`${dir}/${name}-s.webp`)]);
        if (st.gone) return;
        st.loaded += 1;
        if (frame && map) {
          st.frames[i] = frame;
          st.maps[i] = map;
          st.ready[i] = true;
        }
        this.dirty = true;
      }
    };
    for (let k = 0; k < 4; k++) void next();
  }

  private retire(st: CarState): void {
    st.gone = true;
    for (const image of [...st.frames, ...st.maps]) if (image) image.src = "";
    st.frames = [];
    st.maps = [];
    if (this.cur?.id !== st.id) {
      this.painter.drop(st.id);
      this.painter.drop(SPIN_KEY + st.id);
    }
  }

  paintChanged(id: string, slug: string): void {
    const st = this.cur?.id === id ? this.cur : null;
    if (!st || st.sweep.to === slug) return;
    st.sweep = { from: st.sweep.to, to: slug, start: performance.now() };
    this.dirty = true;
  }

  /** Putar ke bingkai tertentu (penggeser dan papan ketik). */
  seek(index: number): void {
    const st = this.cur;
    if (!st?.spin) return;
    st.seek = Math.min(Math.max(index, 0), st.spin.n - 1);
    st.vel = 0;
    st.nudge = null;
    st.touched = true;
    this.dirty = true;
  }

  /** Kembali ke sudut awal, yaitu sudut foto hall. */
  home(): void {
    const st = this.cur;
    if (st?.spin) this.seek(st.spin.home);
  }

  private winOf(st: CarState): Win {
    return st.spin && st.shown >= 0 ? winAt(st.spin, st.pos) : st.spin ? winAt(st.spin, st.spin.home) : st.still;
  }

  private layersOf(st: CarState, wipe: number | null): Layer[] {
    const view = viewFor(this.W, this.H, this.winOf(st), this.left);
    const rect = { x: 0, y: 0, w: this.W, h: this.H };
    const span: [number, number] = wipe === null ? view.span : [0, 1];
    const y0 = st.spin ? st.spin.y0 : st.still.y0;
    const meta = PAINT[st.id];
    const out: Layer[] = [];
    const turning = st.spin !== null && st.shown >= 0;
    const plate = turning ? st.crisp : 1;
    if (turning && plate < 0.998) {
      out.push({
        tex: SPIN_KEY + st.id,
        rect,
        cam: { cu: view.cx / WORLD_W, cv: (view.cy - y0) / WINDOW_H, scale: (view.scale * WORLD_W) / st.spin!.w },
        alpha: 1,
        shade: 0,
        wipe,
        span,
      });
    }
    if (plate > 0.002) {
      out.push({ tex: st.id, rect, cam: { cu: view.cx / meta.w, cv: view.cy / meta.h, scale: view.scale * (WORLD_W / meta.w) }, alpha: plate, shade: 0, wipe, span });
    }
    return out;
  }

  private dims = (key: string) => {
    if (key.startsWith(SPIN_KEY)) {
      const spin = SPIN[key.slice(SPIN_KEY.length)];
      return { w: spin.w, h: spin.h };
    }
    return { w: PAINT[key].w, h: PAINT[key].h };
  };

  private paintOf = (key: string, now: number): PaintState | null => {
    const id = key.startsWith(SPIN_KEY) ? key.slice(SPIN_KEY.length) : key;
    const st = this.cur?.id === id ? this.cur : this.prev?.id === id ? this.prev : null;
    return st ? sweepState(id, id, st.sweep, now) : null;
  };

  private step(st: CarState, now: number, dt: number): boolean {
    const spin = st.spin;
    if (!spin) return false;
    let moving = false;
    const before = st.pos;
    const dragging = this.drag?.moved === true;
    if (dragging) {
      moving = true;
    } else if (st.nudge !== null) {
      const p = Math.max(0, (now - st.nudge) / 1700);
      if (p >= 1) {
        st.nudge = null;
        st.pos = spin.home;
      } else {
        const [side, reach] = nudgeReach(spin);
        st.pos = spin.home + side * reach * Math.sin(Math.PI * p) ** 2;
      }
      moving = true;
    } else if (st.seek !== null) {
      st.pos += (st.seek - st.pos) * (1 - Math.exp(-dt / 0.085));
      if (Math.abs(st.seek - st.pos) < 0.01) {
        st.pos = st.seek;
        st.seek = null;
      }
      moving = true;
    } else {
      const next = coast({ pos: st.pos, vel: st.vel }, dt, spin.n, spin.home, spin.loop);
      st.pos = next.pos;
      st.vel = next.vel;
      moving = next.pos !== before || next.vel !== 0;
    }

    const want = Math.min(Math.max(Math.round(st.pos), 0), spin.n - 1);
    const show = nearestReady(st.ready, want);
    if (show >= 0 && show !== st.shown) {
      this.painter.put(SPIN_KEY + st.id, st.frames[show]!, st.maps[show]);
      st.shown = show;
      // bingkai tetangga didekode lebih dulu supaya geseran berikutnya tidak tersendat
      for (const d of [1, -1, 2, -2]) void st.frames[show + d]?.decode?.().catch(() => undefined);
      moving = true;
    }

    // foto hall yang tajam hanya dipakai saat benar-benar diam di sudut awal
    const atHome = !dragging && st.nudge === null && Math.abs(st.pos - spin.home) < 0.02 && st.vel === 0;
    if (!atHome) st.restSince = now;
    const goal = st.shown < 0 || (atHome && now - st.restSince > 140) ? 1 : 0;
    if (st.crisp !== goal) {
      const rate = goal === 1 ? 0.16 : 0.035;
      st.crisp += (goal - st.crisp) * (1 - Math.exp(-dt / rate));
      if (Math.abs(goal - st.crisp) < 0.004) st.crisp = goal;
      moving = true;
    } else if (atHome && goal === 0) {
      moving = true;
    }

    // ayunan kecil sekali per mobil, sebagai petunjuk bahwa mobilnya bisa diputar
    if (!st.touched && !this.drag && st.nudge === null && !this.o.reduced && !hinted.has(st.id) && st.crisp === 1 && this.live && this.prev === null) {
      const [side, reach] = nudgeReach(spin);
      let dense = st.shown >= 0;
      for (let d = 1; d <= reach && dense; d++) dense = st.ready[spin.home + side * d];
      if (dense) {
        hinted.add(st.id);
        st.nudge = now + 450;
        moving = true;
      }
    }
    return moving;
  }

  private tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min((now - (this.lastTime || now)) / 1000, 0.1);
    this.lastTime = now;
    const st = this.cur;
    if (!st || this.painter.lost) return;

    let moving = this.step(st, now, dt);
    for (let i = 0; i < 2; i++) {
      const d = this.pointerGoal[i] - this.pointer[i];
      if (Math.abs(d) > 0.002) {
        this.pointer[i] += d * (1 - Math.exp(-dt / 0.25));
        if (!st.spin) moving = true;
      }
    }

    // pergantian mobil: tunggu foto yang baru siap, lalu sapu
    let wipe: number | null = null;
    if (this.prev) {
      if (this.switchStart === null && this.painter.isReady(st.id)) this.switchStart = this.o.reduced ? now - SWITCH_MS : now;
      if (this.switchStart !== null) {
        const p = (now - this.switchStart) / SWITCH_MS;
        if (p >= 1) {
          this.retire(this.prev);
          this.prev = null;
          this.switchStart = null;
        } else {
          wipe = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        }
      }
      moving = true;
    }

    const sweeping = now - st.sweep.start < SWEEP_MS + 40;
    if (moving || this.dirty || sweeping) {
      this.dirty = false;
      const layers = this.prev ? [...this.layersOf(this.prev, null), ...(wipe === null ? [] : this.layersOf(st, wipe))] : this.layersOf(st, null);
      const amp = st.spin ? 0 : 0.0055;
      const complete = this.painter.draw(layers, this.W, this.H, this.dims, (key) => this.paintOf(key, now), [-this.pointer[0] * amp, -this.pointer[1] * amp * 0.6]);
      if (complete && !this.live && layers.length > 0) {
        this.live = true;
        this.o.onLive();
      }
    }

    const info: TurnInfo = {
      index: st.spin ? (st.shown >= 0 ? Math.min(Math.max(Math.round(st.pos), 0), st.spin.n - 1) : st.spin.home) : -1,
      n: st.spin ? st.spin.n : 0,
      loaded: st.spin ? st.loaded / st.spin.n : 1,
      dragging: this.drag?.moved === true,
    };
    const key = `${st.id}|${info.index}|${info.loaded.toFixed(3)}|${info.dragging}`;
    if (key !== this.lastInfo) {
      this.lastInfo = key;
      this.o.onTurn(info);
    }
  };

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((fn) => fn());
    for (const st of [this.cur, this.prev]) {
      if (!st) continue;
      st.gone = true;
      for (const image of [...st.frames, ...st.maps]) if (image) image.src = "";
    }
    this.cur = null;
    this.prev = null;
    this.painter.dispose(true);
  }
}
