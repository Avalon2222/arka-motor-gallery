/**
 * Panggung studio: satu mobil layar penuh yang bisa diputar dengan geseran dan dicat ulang langsung.
 *
 * Saat diam di sudut awal yang tampil adalah foto hall yang tajam. Begitu digeser, SpinPlayer
 * menggambar sudutnya, dan cat tetap dihitung di shader yang sama dengan film.
 */
import { PAINT } from "../content/cars.ts";
import { Painter, type PaintState, type TexInfo } from "../film/gl.ts";
import { SWEEP_MS, sweepState, type Sweep } from "../film/paints.ts";
import type { Layer } from "../film/timeline.ts";
import { SPIN, SpinPlayer } from "./player.ts";
import { WINDOW_H, WORLD_W, pxPerFrame, viewFor, winAt, winFromBox, type SpinMeta, type Win } from "./view.ts";

export { SPIN };

/** Lama sapuan saat mobil berganti di dalam studio. */
const SWITCH_MS = 900;

export interface TurnInfo {
  /** Bingkai yang sedang tampil, -1 bila mobil ini belum punya putaran. */
  index: number;
  /** Sudut yang sebenarnya, pecahan di antara dua bingkai. */
  pos: number;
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
  player: SpinPlayer | null;
  sweep: Sweep;
  gone: boolean;
}

const hinted = new Set<string>();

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
  private drag: { x: number; pos: number; vel: number; lastX: number; lastT: number; id: number; moved: boolean } | null = null;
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
      const player = this.cur?.player;
      if (!player?.ready || (event.pointerType === "mouse" && event.button !== 0)) return;
      this.drag = { x: event.clientX, pos: player.pos, vel: 0, lastX: event.clientX, lastT: event.timeStamp, id: event.pointerId, moved: false };
      // ayunan petunjuk atau luncuran yang sedang berjalan langsung berhenti di tangan
      if (player.away) player.grab();
      stage.setPointerCapture(event.pointerId);
      this.dirty = true;
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "touch") {
        const box = stage.getBoundingClientRect();
        this.pointerGoal = [((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1];
      }
      const player = this.cur?.player;
      const drag = this.drag;
      if (!drag || !player || event.pointerId !== drag.id) return;
      // sentuhan yang ternyata menggulir halaman tidak dihitung sebagai memutar
      if (!drag.moved) {
        if (Math.abs(event.clientX - drag.x) < 4) return;
        drag.moved = true;
        drag.x = event.clientX;
        drag.pos = player.grab();
        stage.dataset.drag = "1";
      }
      const per = pxPerFrame(this.W, player.spin.n);
      // geser ke kiri = kamera berjalan ke arah buritan = nomor bingkai naik
      player.dragTo(drag.pos - (event.clientX - drag.x) / per);
      const dt = Math.max(event.timeStamp - drag.lastT, 1) / 1000;
      drag.vel = drag.vel * 0.6 - ((event.clientX - drag.lastX) / per / dt) * 0.4;
      drag.lastX = event.clientX;
      drag.lastT = event.timeStamp;
      this.dirty = true;
    };
    const onUp = (event: PointerEvent) => {
      const drag = this.drag;
      if (!drag || event.pointerId !== drag.id) return;
      this.drag = null;
      delete stage.dataset.drag;
      const still = !drag.moved || event.type === "pointercancel" || event.timeStamp - drag.lastT > 90;
      this.cur?.player?.release(still ? 0 : drag.vel);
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
      player: spin ? new SpinPlayer(this.painter, id, spin, { base: this.o.base, small: this.W < 700 }) : null,
      sweep: { from: slug, to: slug, start: -1e9 },
      gone: false,
    };
    this.cur = st;
    this.left = this.o.leftCover();
    void this.painter.ensure(id).then(() => {
      // sisanya menyusul setelah ayunan petunjuk, supaya ayunannya tidak berebut dengan pemuatan
      if (!st.gone) st.player?.load(this.o.reduced || hinted.has(id) ? "all" : "near");
    });
    this.dirty = true;
  }

  private retire(st: CarState): void {
    st.gone = true;
    st.player?.dispose();
    if (this.cur?.id !== st.id) this.painter.drop(st.id);
  }

  paintChanged(id: string, slug: string): void {
    const st = this.cur?.id === id ? this.cur : null;
    if (!st || st.sweep.to === slug) return;
    st.sweep = { from: st.sweep.to, to: slug, start: performance.now() };
    this.dirty = true;
  }

  /** Putar ke sudut tertentu (penggeser dan papan ketik). */
  seek(pos: number): void {
    this.cur?.player?.seek(pos);
    this.dirty = true;
  }

  /** Geser satu bingkai atau lebih dari sudut sekarang. */
  nudge(by: number): void {
    this.cur?.player?.nudge(by);
    this.dirty = true;
  }

  private winOf(st: CarState): Win {
    return st.player ? winAt(st.player.spin, st.player.pos) : st.still;
  }

  private layersOf(st: CarState, wipe: number | null): Layer[] {
    const view = viewFor(this.W, this.H, this.winOf(st), this.left);
    const rect = { x: 0, y: 0, w: this.W, h: this.H };
    const span: [number, number] = wipe === null ? view.span : [0, 1];
    const y0 = st.spin ? st.spin.y0 : st.still.y0;
    const meta = PAINT[st.id];
    const out: Layer[] = [];
    const spin = st.player?.draw() ?? null;
    const plate = spin ? st.player!.crisp : 1;
    if (spin && plate < 0.998) {
      const size = { w: st.spin!.w, h: st.spin!.h };
      out.push({
        tex: st.id,
        spin,
        size,
        rect,
        cam: { cu: view.cx / WORLD_W, cv: (view.cy - y0) / WINDOW_H, scale: (view.scale * WORLD_W) / size.w },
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

  private dims = (key: string) => ({ w: PAINT[key].w, h: PAINT[key].h });

  private paintOf = (id: string, now: number): PaintState | null => {
    const st = this.cur?.id === id ? this.cur : this.prev?.id === id ? this.prev : null;
    return st ? sweepState(id, id, st.sweep, now) : null;
  };

  private step(st: CarState, now: number, dt: number): boolean {
    const player = st.player;
    if (!player) return false;
    const moving = player.step(now, dt);
    // ayunan pelan sekali per mobil, sebagai petunjuk bahwa mobilnya bisa diputar
    if (!this.o.reduced && !player.touched && !this.drag && !hinted.has(st.id) && this.live && this.prev === null && player.canSwing()) {
      hinted.add(st.id);
      player.swingOnce(now + 450);
    } else if (hinted.has(st.id) && !player.swinging) {
      player.load("all");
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

    const player = st.player;
    const info: TurnInfo = {
      index: player ? Math.round(player.pos) : -1,
      pos: player ? player.pos : -1,
      n: player ? player.spin.n : 0,
      loaded: player ? player.loaded : 1,
      dragging: this.drag?.moved === true,
    };
    const key = `${st.id}|${info.pos.toFixed(2)}|${info.loaded.toFixed(3)}|${info.dragging}`;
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
      st.player?.dispose();
    }
    this.cur = null;
    this.prev = null;
    this.painter.dispose(true);
  }
}
