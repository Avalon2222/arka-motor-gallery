/**
 * Penggerak film: membaca posisi gulir, menghaluskannya, menyusun lapisan lewat timeline,
 * lalu menggambar kanvas dan mengatur teks di atasnya.
 */
import { CARS, HALLS, PAINT } from "../content/cars.ts";
import { Painter, type PaintState, type TexInfo } from "./gl.ts";
import { SWEEP_MS, sweepState, type Sweep } from "./paints.ts";
import { glideTo, jumpScroll } from "../lib/glide.ts";
import { SPIN, SpinPlayer } from "../studio/player.ts";
import { WINDOW_H, WORLD_W, dragSense, pxPerFrame, turnCam, type WorldCam } from "../studio/view.ts";
import { activeStop, buildStops, compose, easeInOut, frontRow, presence, phaseOf, restOf, type Dims, type Env, type Frame, type Layer, type Script } from "./timeline.ts";

export const SCRIPT: Script = { stops: buildStops(HALLS), halls: HALLS };
export const LAST = SCRIPT.stops.length - 1;

const ATRIUM = { wide: { w: 2560, h: 1440 }, tall: { w: 1820, h: 1530 } };
/** Lama larutan saat film melompat jauh, supaya adegan di antaranya tidak diputar ulang. */
const CROSS_MS = 560;
/** Waktu redam gulir, dalam detik. Makin besar makin lembut. */
const EASE_S = 0.16;
/** Mobil harus diam sekian lama di layar sebelum putarannya dimuat, supaya gulir cepat tidak mengunduh semuanya. */
const DWELL_MS = 380;
/** Jeda sebelum mobil yang baru didatangi berayun sekali. */
const SWING_AFTER_MS = 1100;

export interface EngineOptions {
  base: string;
  root: HTMLElement;
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  ui: HTMLElement;
  portrait: boolean;
  getPaint: (id: string) => string;
  /** Hemat data: putaran baru dimuat saat mobilnya benar-benar disentuh. */
  lite: boolean;
  /** Tahan sapuan warna di kemajuan tertentu (untuk tangkapan layar). */
  holdSweep?: number | null;
  onActive: (stop: number) => void;
  onLive: () => void;
}

/** Mobil yang sedang bisa diputar di film. Hanya satu dalam satu waktu. */
interface FilmTurn {
  stop: number;
  id: string;
  player: SpinPlayer;
  pad: HTMLElement | null;
  /** Paralaks kursor: 1 saat foto hall tampil, 0 selama diputar. */
  still: number;
  /** Lebar sisi kiri panggung yang tertutup panel teks, 0 di layar tegak. */
  left: number;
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
  private pointer: [number, number] = [0, 0];
  private pointerGoal: [number, number] = [0, 0];
  private sweeps = new Map<string, Sweep>();
  private overlays: HTMLElement[] = [];
  private railDots: HTMLElement[] = [];
  private cleanup: (() => void)[] = [];
  private shown = new Set<string>();
  private pinned: number | null = null;
  private cross: { from: number; start: number } | null = null;
  private turn: FilmTurn | null = null;
  private restStop = -1;
  private restSince = 0;
  private swung = new Set<string>();
  private drag: { x: number; pos: number; vel: number; lastX: number; lastT: number; id: number; pad: HTMLElement; moved: boolean } | null = null;

  constructor(private o: EngineOptions) {
    this.painter = new Painter(o.canvas, (key) => this.source(key), () => {
      this.dirty = true;
    });
    this.overlays = Array.from(o.ui.querySelectorAll<HTMLElement>("[data-stop]"));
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
    this.listenTurn();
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

  /** Geseran mendatar di atas mobil memutarnya; geseran tegak tetap menggulir halaman. */
  private listenTurn(): void {
    const { stage, ui } = this.o;
    const padOf = (event: Event) => (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-turnpad]") ?? null;
    const stopOf = (pad: HTMLElement) => Number(pad.closest<HTMLElement>("[data-stop]")?.dataset.stop);
    const onDown = (event: PointerEvent) => {
      const pad = padOf(event);
      if (!pad || this.drag || (event.pointerType === "mouse" && event.button !== 0)) return;
      const turn = this.turnAt(stopOf(pad));
      if (!turn) return;
      turn.player.load("all");
      this.drag = { x: event.clientX, pos: 0, vel: 0, lastX: event.clientX, lastT: event.timeStamp, id: event.pointerId, pad, moved: false };
      if (turn.player.away) turn.player.grab();
      pad.setPointerCapture(event.pointerId);
      this.dirty = true;
    };
    const onMove = (event: PointerEvent) => {
      const { drag, turn } = this;
      if (!drag || !turn || event.pointerId !== drag.id) return;
      if (!drag.moved) {
        if (Math.abs(event.clientX - drag.x) < 4) return;
        drag.moved = true;
        drag.x = event.clientX;
        drag.pos = turn.player.grab();
        drag.pad.dataset.drag = "1";
        ui.dataset.turned = "1";
      }
      const per = pxPerFrame(this.W, turn.player.spin.n) * dragSense(turn.player.spin);
      turn.player.dragTo(drag.pos + (event.clientX - drag.x) / per);
      const dt = Math.max(event.timeStamp - drag.lastT, 1) / 1000;
      drag.vel = drag.vel * 0.6 + ((event.clientX - drag.lastX) / per / dt) * 0.4;
      drag.lastX = event.clientX;
      drag.lastT = event.timeStamp;
    };
    const onUp = (event: PointerEvent) => {
      const drag = this.drag;
      if (!drag || event.pointerId !== drag.id) return;
      this.drag = null;
      delete drag.pad.dataset.drag;
      const still = !drag.moved || event.type === "pointercancel" || event.timeStamp - drag.lastT > 90;
      this.turn?.player.release(still ? 0 : drag.vel);
    };
    // kursor di atas mobil: sisa bingkainya diunduh lebih dulu
    const onOver = (event: PointerEvent) => {
      const pad = event.pointerType === "mouse" && !this.o.lite ? padOf(event) : null;
      if (pad && this.turn?.pad === pad) this.turn.player.load("all");
    };
    const onKey = (event: KeyboardEvent) => {
      const pad = padOf(event);
      const by = { ArrowLeft: -1, ArrowRight: 1, Home: -999, End: 999 }[event.key];
      if (!pad || by === undefined) return;
      const turn = this.turnAt(stopOf(pad));
      if (!turn) return;
      event.preventDefault();
      turn.player.nudge(Math.abs(by) === 1 ? by * dragSense(turn.player.spin) : by);
      ui.dataset.turned = "1";
    };
    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerup", onUp);
    stage.addEventListener("pointercancel", onUp);
    stage.addEventListener("pointerover", onOver);
    stage.addEventListener("keydown", onKey);
    this.cleanup.push(() => {
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onUp);
      stage.removeEventListener("pointerover", onOver);
      stage.removeEventListener("keydown", onKey);
    });
  }

  /** Putaran untuk mobil di sebuah perhentian; yang lama dilepas. null bila mobilnya belum punya putaran. */
  private turnAt(stop: number): FilmTurn | null {
    if (this.turn?.stop === stop) return this.turn;
    const id = SCRIPT.stops[stop]?.tex;
    const spin = id ? SPIN[id] : undefined;
    if (!spin || this.painter.lost) return null;
    this.dropTurn();
    const pad = this.overlays.find((el) => Number(el.dataset.stop) === stop)?.querySelector<HTMLElement>("[data-turnpad]") ?? null;
    this.turn = {
      stop,
      id,
      player: new SpinPlayer(this.painter, id, spin, { base: this.o.base, small: this.W < 700 }),
      pad,
      still: 1,
      left: this.o.portrait ? 0 : (pad?.offsetLeft ?? 0),
    };
    return this.turn;
  }

  private dropTurn(): void {
    this.turn?.player.dispose();
    this.turn = null;
    this.drag = null;
  }

  /** Siapkan putaran mobil yang sedang didiami, ayunkan sekali, dan lepas yang sudah tidak terlihat. */
  private stepTurn(now: number, dt: number): boolean {
    const { k, t } = phaseOf(this.u, LAST);
    const resting = t === 0 && this.pinned === null && !this.cross && this.live;
    if (!resting || k !== this.restStop) {
      this.restStop = resting ? k : -1;
      this.restSince = now;
    }
    if (this.turn && this.turn.stop !== k && !this.shown.has(this.turn.id)) this.dropTurn();
    const rested = now - this.restSince;
    if (resting && rested > DWELL_MS && !this.o.lite && this.turn?.stop !== k) this.turnAt(k)?.player.load("near");
    const turn = this.turn;
    if (!turn) return false;
    const { player, pad } = turn;
    if (resting && turn.stop === k && rested > SWING_AFTER_MS && !player.touched && !this.drag && !this.swung.has(turn.id) && player.canSwing()) {
      this.swung.add(turn.id);
      player.swingOnce(now);
    }
    let moving = player.step(now, dt);
    const goal = player.away || player.turning || player.swinging ? 0 : 1;
    if (turn.still !== goal) {
      turn.still += (goal - turn.still) * (1 - Math.exp(-dt / 0.12));
      if (Math.abs(goal - turn.still) < 0.01) turn.still = goal;
      moving = true;
    }
    const at = String(Math.round(player.pos) + 1);
    if (pad && pad.getAttribute("aria-valuenow") !== at) pad.setAttribute("aria-valuenow", at);
    return moving;
  }

  /** Ganti foto hall sebuah mobil dengan sudut yang sedang ditampilkan putarannya. */
  private turned(layer: Layer): Layer[] {
    const turn = this.turn;
    if (!turn || layer.tex !== turn.id) return [layer];
    const { player } = turn;
    const photo = { ...layer, still: turn.still };
    const spin = player.draw();
    if (!spin || player.crisp >= 0.998) return [photo];
    // satuan bersama: piksel foto hall yang lebar. Foto tegak adalah potongan dari foto itu
    const meta = PAINT[turn.id];
    const tall = this.o.portrait;
    const seenW = tall ? (meta.h * meta.mw) / meta.mh : meta.w;
    const x0 = tall ? meta.box[0] * meta.w - meta.mbox[0] * seenW : 0;
    const unit = (tall ? meta.mw : meta.w) / seenW;
    const base: WorldCam = { cx: x0 + layer.cam.cu * seenW, cy: layer.cam.cv * meta.h, scale: layer.cam.scale * unit };
    const { rect } = layer;
    const cam = turnCam(base, rect.w, player.spin, player.pos, turn.left);
    const { y0, w, h } = player.spin;
    const seenH = rect.h / cam.scale;
    const fade = (over: number) => Math.min(Math.max(over / WINDOW_H, 0) * 3, 0.16);
    const over: Layer = {
      ...layer,
      spin,
      size: { w, h },
      cam: { cu: cam.cx / WORLD_W, cv: (cam.cy - y0) / WINDOW_H, scale: (cam.scale * WORLD_W) / w },
      // di layar lebar foto hall mengisi sisanya; di layar tegak langit-langitnya dicerminkan ke atas
      feather: [tall ? -1 : fade(y0 - (cam.cy - seenH / 2)), fade(cam.cy + seenH / 2 - y0 - WINDOW_H)],
      alpha: layer.alpha * (1 - player.crisp),
    };
    // lapisan yang sedang larut tidak ditumpuk dengan fotonya sendiri, supaya mobilnya tidak berbayang
    if (layer.alpha < 1 && player.crisp < 0.01) return [over];
    // foto tegak lebih sempit dari layar begitu kamera mundur, jadi ia ikut menghilang
    const back = tall ? 1 - Math.min(Math.abs(base.scale / cam.scale - 1) * 12, 1) : 1;
    return [{ ...photo, alpha: layer.alpha * back, cam: { cu: (cam.cx - x0) / seenW, cv: cam.cy / meta.h, scale: cam.scale / unit } }, over];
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
    if (this.turn && !this.o.portrait) this.turn.left = this.turn.pad?.offsetLeft ?? 0;
    this.dirty = true;
  }

  private travel(): number {
    return Math.max(1, this.o.root.offsetHeight - this.o.stage.offsetHeight);
  }

  private readScroll(): void {
    if (this.pinned !== null) {
      this.target = this.pinned;
      return;
    }
    const top = this.o.root.getBoundingClientRect().top;
    this.target = Math.min(Math.max(-top / this.travel(), 0), 1) * LAST;
  }

  /** Posisi gulir halaman untuk awal film dan untuk titik film selesai. */
  bounds(): { top: number; end: number } {
    const top = this.o.root.getBoundingClientRect().top + window.scrollY;
    return { top, end: top + this.travel() };
  }

  /** Perhentian yang sedang tampil, lengkap dengan pecahannya. */
  position(): number {
    return this.u;
  }

  /** Pindah ke sebuah perhentian. Tetangga digulir halus, yang jauh dilarutkan langsung ke tujuan. */
  goTo(stop: number): void {
    const u = restOf(stop);
    const gap = Math.abs(u - this.u);
    if (gap > 1.3) {
      this.jumpTo(u);
      return;
    }
    glideTo(this.bounds().top + (u / LAST) * this.travel(), Math.round(Math.min(1300, Math.max(700, 620 + gap * 560))));
  }

  /** Lompat jauh: gambar sekarang larut ke gambar tujuan, tanpa memutar adegan di antaranya. */
  jumpTo(u: number): void {
    this.cross = { from: this.u, start: performance.now() };
    jumpScroll(this.bounds().top + (u / LAST) * this.travel());
    this.readScroll();
    this.u = this.target;
    this.dirty = true;
  }

  /**
   * Tahan film di satu posisi, di mana pun halaman sedang digulir. Dipakai navigasi yang melompati
   * film: panggung tetap menampilkan gambar yang sama sementara halaman bergeser di bawahnya.
   */
  pin(u: number | null, dissolve = false): void {
    const to = u ?? this.u;
    if (dissolve && Math.abs(to - this.u) > 0.02) this.cross = { from: this.u, start: performance.now() };
    this.pinned = to;
    this.target = to;
    this.u = to;
    this.dirty = true;
  }

  /** dissolve: larutkan dari gambar yang ditahan ke gambar posisi gulir yang sebenarnya. */
  release(dissolve = false): void {
    if (this.pinned === null) return;
    const from = this.u;
    this.pinned = null;
    this.readScroll();
    this.u = this.target;
    if (dissolve && Math.abs(from - this.u) > 0.02) this.cross = { from, start: performance.now() };
    this.dirty = true;
  }

  /** Warna cat berubah: sapukan bila mobilnya sedang terlihat, langsung ganti bila tidak. */
  paintChanged(id: string, slug: string): void {
    const sweep = this.sweeps.get(id);
    if (!sweep || sweep.to === slug) return;
    const seen = this.shown.has(id) || (id === CARS[0].id && this.shown.has("outro"));
    this.sweeps.set(id, { from: sweep.to, to: slug, start: seen ? performance.now() : -1e9 });
    this.dirty = true;
  }

  private paintState = (tex: string, now: number): PaintState | null => {
    const id = tex === "outro" ? CARS[0].id : tex;
    const sweep = this.sweeps.get(id);
    if (!sweep) return null;
    return sweepState(id, tex === "outro" ? "outro-b" : tex, sweep, now, this.o.holdSweep ?? null);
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
      this.u += gap * (1 - Math.exp(-dt / EASE_S));
      moving = true;
    } else if (gap !== 0) {
      this.u = this.target;
      moving = true;
    }
    for (let i = 0; i < 2; i++) {
      const d = this.pointerGoal[i] - this.pointer[i];
      if (Math.abs(d) > 0.002) {
        this.pointer[i] += d * (1 - Math.exp(-dt / 0.25));
        moving = true;
      }
    }
    if (this.stepTurn(now, dt)) moving = true;
    const sweeping = this.sweeping(now);
    if (!moving && !this.dirty && !sweeping && !this.cross) return;
    this.dirty = false;
    this.render(now);
  };

  private render(now: number): void {
    const env: Env = {
      W: this.W,
      H: this.H,
      uiH: this.uiH,
      inset: this.inset,
      portrait: this.o.portrait,
      topH: this.topH,
      dims: this.dims,
      row: frontRow(this.o.portrait),
    };
    const frame = compose(this.u, env, SCRIPT);
    let layers = frame.layers;
    let old: Frame | null = null;
    let mix = 1;
    if (this.cross) {
      const p = (now - this.cross.start) / CROSS_MS;
      if (p >= 1) {
        this.cross = null;
      } else {
        mix = easeInOut(p);
        old = compose(this.cross.from, env, SCRIPT);
        layers = [...old.layers, ...frame.layers.map((layer) => ({ ...layer, alpha: layer.alpha * mix }))];
      }
    }
    const fromU = this.cross?.from ?? this.u;
    this.shown = new Set(layers.map((layer) => layer.tex));
    for (const key of this.shown) if (!this.painter.isReady(key)) void this.painter.ensure(key);
    // mobil yang sudah diputar lebih lebar dari kotaknya di foto, jadi sapuan penggantinya selebar layar
    if (this.turn && this.turn.player.away) layers = layers.map((layer) => (layer.wipe !== null && layer.tex !== this.turn!.id ? { ...layer, span: [0, 1] } : layer));
    layers = layers.flatMap((layer) => this.turned(layer));
    const amp = this.o.portrait ? 0 : 0.0055;
    const complete = this.painter.draw(
      layers,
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
      const p = presence(this.u, k, LAST) * mix + (old ? presence(fromU, k, LAST) * (1 - mix) : 0);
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
    this.dropTurn();
    this.cleanup.forEach((fn) => fn());
    this.painter.dispose();
  }
}
