/**
 * Putaran satu mobil: memuat bingkainya, menyiapkan yang dekat dengan sudut sekarang di kartu grafis,
 * dan menghitung sudut yang ditampilkan. Dipakai studio dan film, masing-masing dengan kanvasnya sendiri.
 *
 * Sudutnya pecahan, bukan nomor bingkai: di antara dua bingkai, shader menggeser keduanya dengan
 * medan gerak (gerak.webp), jadi mobil berputar sehalus layarnya.
 */
import spinData from "../content/spin.json" with { type: "json" };
import { closeImage, openBlob, type Painter, type SpinDraw, type SpinTex } from "../film/gl.ts";
import { GLIDE_S, SWING_MS, advance, landing, loadOrder, swingAt, swingReach, type SpinMeta } from "./view.ts";

export const SPIN = spinData as unknown as Record<string, SpinMeta>;

/** Ukuran satu sel medan gerak. */
const CELL = { w: 240, h: 135 };
/** Bingkai yang disimpan terbuka sekaligus di kartu grafis, dan yang dibuka bersamaan. */
const POOL = { full: 24, small: 11 };
const DECODES = 3;
const FETCHES = 6;

export interface PlayerOptions {
  base: string;
  /** Layar kecil: bingkai dibuka lebih kecil supaya ringan. */
  small: boolean;
}

export class SpinPlayer {
  /** Sudut yang tampil, dan sudut yang dituju. */
  pos: number;
  private goal: number;
  private land: number | null = null;
  private held = false;
  private swing: number | null = null;
  private seekAt = 0;
  /** 0 = bingkai putaran, 1 = foto hall yang tajam. */
  crisp = 1;
  /** Pengunjung sudah memutar mobil ini sendiri. */
  touched = false;
  private restSince = 0;
  private blobs: ([Blob, Blob] | null)[];
  private tex: (SpinTex | null)[];
  private spare: SpinTex[] = [];
  private busy = new Set<number>();
  private opened: { i: number; a: ImageBitmap | HTMLImageElement; b: ImageBitmap | HTMLImageElement }[] = [];
  private field: WebGLTexture | null = null;
  private queue: number[];
  private fetching = 0;
  private limit = 0;
  private settled = 0;
  private abort = new AbortController();
  private gone = false;
  private changed = true;

  constructor(
    private painter: Painter,
    readonly id: string,
    readonly spin: SpinMeta,
    private o: PlayerOptions,
  ) {
    this.pos = this.goal = spin.home;
    this.blobs = new Array(spin.n).fill(null);
    this.tex = new Array(spin.n).fill(null);
    this.queue = loadOrder(spin.n, spin.home);
  }

  /** Bagian bingkai yang sudah terunduh, 0..1. */
  get loaded(): number {
    return this.settled / this.spin.n;
  }

  /** Bingkai sudut sekarang sudah siap, jadi mobil sudah bisa mulai diputar. */
  get ready(): boolean {
    return this.draw() !== null;
  }

  get turning(): boolean {
    return this.held;
  }

  /** Sedang tidak di sudut foto hall. */
  get away(): boolean {
    return Math.abs(this.pos - this.spin.home) > 0.01;
  }

  /** Muat bingkai: "near" cukup untuk ayunan petunjuk, "all" seluruh putaran. Aman dipanggil berulang. */
  load(what: "near" | "all"): void {
    const first = this.limit === 0;
    this.limit = Math.max(this.limit, what === "all" ? this.spin.n : Math.min(this.spin.n, 15));
    if (first) void this.loadField();
    while (this.fetching < FETCHES && this.next()) this.fetching++;
  }

  private async get(name: string): Promise<Blob> {
    const res = await fetch(`${this.o.base}/spin/${this.id}/${name}.webp`, { signal: this.abort.signal });
    if (!res.ok) throw new Error(String(res.status));
    return res.blob();
  }

  private next(): boolean {
    if (this.gone || this.spin.n - this.queue.length >= this.limit) return false;
    const i = this.queue.shift()!;
    const name = String(i).padStart(2, "0");
    const again = () => Promise.all([this.get(name), this.get(`${name}-s`)]);
    again()
      .catch((error) => {
        if (this.gone) throw error;
        return again();
      })
      .then((pair) => {
        this.blobs[i] = pair;
      })
      .catch(() => undefined)
      .then(() => {
        if (this.gone) return;
        this.settled++;
        this.changed = true;
        this.pump();
        if (!this.next()) this.fetching--;
      });
    return true;
  }

  private async loadField(): Promise<void> {
    try {
      const image = await openBlob(await this.get("gerak"), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
      if (!this.gone && !this.painter.lost) this.field = this.painter.upload(image);
      closeImage(image);
      this.changed = true;
    } catch {
      // tanpa medan gerak putarannya tetap jalan, hanya dibaurkan
    }
  }

  /** Buka bingkai di sekitar sudut sekarang, didahulukan yang searah gerak, dan lepas yang sudah jauh. */
  private pump(): void {
    if (this.gone || this.painter.lost) return;
    // sebelum disentuh, sisi ayunan petunjuk yang didahulukan
    const dir = Math.sign(this.goal - this.pos) || (this.touched ? 0 : Math.sign(swingReach(this.spin)));
    const score = (i: number) => {
      const d = i - this.pos;
      return Math.abs(d) * (d * dir < -0.5 ? 2 : 1);
    };
    const cap = this.o.small ? POOL.small : POOL.full;
    while (this.busy.size < DECODES) {
      let pick = -1;
      let far = -1;
      let open = this.busy.size;
      for (let i = 0; i < this.spin.n; i++) {
        if (this.tex[i]) {
          open++;
          if (far < 0 || score(i) > score(far)) far = i;
        } else if (this.blobs[i] && !this.busy.has(i) && (pick < 0 || score(i) < score(pick))) {
          pick = i;
        }
      }
      if (pick < 0) return;
      if (open >= cap) {
        if (far < 0 || score(far) <= score(pick) + 1 || Math.abs(far - this.pos) < 1.5) return;
        this.spare.push(this.tex[far]!);
        this.tex[far] = null;
      }
      void this.decode(pick);
    }
  }

  private async decode(i: number): Promise<void> {
    this.busy.add(i);
    try {
      const [frame, map] = this.blobs[i]!;
      const size: ImageBitmapOptions | undefined = this.o.small ? { resizeWidth: 1080, resizeHeight: 608, resizeQuality: "high" } : undefined;
      const [a, b] = await Promise.all([openBlob(frame, size), openBlob(map)]);
      if (!this.gone) {
        this.opened.push({ i, a, b });
        return;
      }
      closeImage(a);
      closeImage(b);
    } catch {
      this.blobs[i] = null;
      this.busy.delete(i);
      this.pump();
    }
  }

  /** Kirim paling banyak satu bingkai ke kartu grafis per langkah layar, supaya geraknya tidak tersendat. */
  private send(): void {
    const next = this.opened.shift();
    if (!next) return;
    const { i, a, b } = next;
    if (!this.painter.lost) {
      const into = this.spare.pop();
      this.tex[i] = { img: this.painter.upload(a, false, into?.img), map: this.painter.upload(b, true, into?.map) };
      this.changed = true;
    }
    closeImage(a);
    closeImage(b);
    this.busy.delete(i);
    this.pump();
  }

  /** Mulai digeser. Mengembalikan sudut saat dipegang. */
  grab(): number {
    this.held = true;
    this.touched = true;
    this.swing = null;
    this.land = null;
    this.goal = this.pos;
    this.load("all");
    return this.pos;
  }

  dragTo(pos: number): void {
    this.goal = Math.min(Math.max(pos, 0), this.spin.n - 1);
  }

  /** Dilepas dengan kecepatan vel (bingkai per detik): meluncur sampai berhenti di bingkai utuh. */
  release(vel: number): void {
    if (!this.held) return;
    this.held = false;
    this.land = landing(this.goal, Math.min(Math.max(vel, -80), 80), this.spin.n, this.spin.home);
  }

  /** Putar ke sudut tertentu (penggeser dan papan ketik). */
  seek(pos: number, now = performance.now()): void {
    this.load("all");
    this.touched = true;
    this.swing = null;
    this.land = null;
    this.goal = Math.min(Math.max(pos, 0), this.spin.n - 1);
    this.seekAt = now;
  }

  /** Geser sekian bingkai utuh dari sudut yang sedang dituju. */
  nudge(by: number): void {
    this.seek(Math.round(this.land ?? this.goal) + by);
  }

  /** Bingkai untuk ayunan petunjuk sudah siap, dan tidak ada lagi yang sedang dibuka supaya ayunannya bersih. */
  canSwing(): boolean {
    if (this.settled < this.limit || this.busy.size > 0) return false;
    const reach = swingReach(this.spin);
    for (let d = 0; d <= Math.abs(reach); d++) if (!this.tex[this.spin.home + Math.sign(reach) * d]) return false;
    return this.field !== null && !this.held && !this.away;
  }

  /** Ayunan pelan sekali, sebagai petunjuk bahwa mobilnya bisa diputar. */
  swingOnce(at: number): void {
    this.swing = at;
  }

  get swinging(): boolean {
    return this.swing !== null;
  }

  /** Satu langkah gerak. Mengembalikan true bila gambarnya perlu digambar lagi. */
  step(now: number, dt: number): boolean {
    this.send();
    let moving = this.changed;
    this.changed = false;
    if (this.swing !== null) {
      const p = (now - this.swing) / SWING_MS;
      this.goal = swingAt(this.spin, p);
      if (p >= 1) this.swing = null;
      moving = true;
    } else if (this.land !== null) {
      this.goal += (this.land - this.goal) * (1 - Math.exp(-dt / GLIDE_S));
      if (Math.abs(this.land - this.goal) < 0.003) {
        this.goal = this.land;
        this.land = null;
      }
    } else if (!this.held && !Number.isInteger(this.goal) && now - this.seekAt > 220) {
      this.land = landing(this.goal, 0, this.spin.n, this.spin.home);
    }

    const before = this.pos;
    const gap = this.goal - this.pos;
    if (gap !== 0) {
      const tau = this.held ? 0.045 : 0.075;
      let want = Math.abs(gap) < 0.002 ? this.goal : this.pos + gap * (1 - Math.exp(-dt / tau));
      const most = 100 * dt;
      want = Math.min(Math.max(want, this.pos - most), this.pos + most);
      this.pos = advance(this.pos, want, (i) => this.tex[i] != null);
      this.pump();
    } else {
      }
    if (this.pos !== before) moving = true;

    // foto hall yang tajam hanya dipakai saat benar-benar diam di sudut awal
    const home = !this.held && this.swing === null && this.goal === this.spin.home && this.pos === this.goal;
    if (!home) this.restSince = now;
    const rest = !this.away && (home ? now - this.restSince > 120 : this.swing !== null ? now < this.swing : !this.draw());
    const goal = rest ? 1 : 0;
    if (this.crisp !== goal) {
      this.crisp += (goal - this.crisp) * (1 - Math.exp(-dt / (goal ? 0.18 : 0.05)));
      if (Math.abs(goal - this.crisp) < 0.004) this.crisp = goal;
      moving = true;
    } else if (home && goal === 0) {
      moving = true;
    }
    return moving;
  }

  /** Sudut yang harus digambar sekarang, atau null bila bingkainya belum siap. */
  draw(): SpinDraw | null {
    const i = Math.min(Math.floor(this.pos), this.spin.n - 1);
    const t = this.pos - i;
    const a = this.tex[i];
    if (!a) return null;
    const { cols, rows, gain } = this.spin.field;
    return {
      a,
      b: t > 0.0005 ? (this.tex[i + 1] ?? null) : null,
      t,
      field: this.field,
      cell: [(i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows],
      gain,
      half: [0.5 / CELL.w, 0.5 / CELL.h],
    };
  }

  dispose(): void {
    this.gone = true;
    this.abort.abort();
    for (const tex of [...this.tex, ...this.spare]) {
      if (!tex) continue;
      this.painter.free(tex.img);
      this.painter.free(tex.map);
    }
    this.painter.free(this.field);
    for (const { a, b } of this.opened) {
      closeImage(a);
      closeImage(b);
    }
    this.opened = [];
    this.tex.fill(null);
    this.blobs.fill(null);
    this.spare = [];
    this.field = null;
  }
}
