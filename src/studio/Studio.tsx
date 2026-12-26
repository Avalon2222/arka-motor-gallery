"use client";
import { useEffect, useRef, useState } from "react";
import { Still } from "@/components/Catalog";
import { Chips } from "@/components/Chips";
import { CARS, carById, hallOf, paintBySlug } from "@/content/cars";
import type { Copy } from "@/content/copy";
import { BASE, type Lang } from "@/content/site";
import { simulate } from "@/lib/finance";
import { fmtNum, fmtPrice, fmtShort } from "@/lib/format";
import { figureText, headline } from "@/lib/specs";
import { addVisitCar, getState, openStudio, setFinanceCar, subscribe, useStore } from "@/lib/store";
import { buildDeep } from "@/lib/url";
import { SPIN, Turntable, type TurnInfo } from "./turntable";
import { dragSense } from "./view.ts";

type Tab = "perf" | "dim" | "cabin";

/** Panah kiri dan kanan mengikuti arah geseran mobil, lihat dragSense. */
const KEY_STEP: Record<string, number> = { ArrowLeft: -1, ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, PageUp: 6, PageDown: -6, Home: -999, End: 999 };

const WIDE = "(min-aspect-ratio: 3/2)";

/**
 * Studio: satu mobil layar penuh. Mobilnya diputar dengan geseran, warna catnya diganti di tempat,
 * dan angka-angkanya ada di samping. Dibuka dari film maupun katalog.
 */
export function Studio({ lang, c }: { lang: Lang; c: Copy }) {
  const id = useStore((s) => s.studio);
  const paint = useStore((s) => s.paint);
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const info = useRef<HTMLDivElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const turn = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const table = useRef<Turntable | null>(null);
  const [live, setLive] = useState(false);
  const [plain, setPlain] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const [specs, setSpecs] = useState(false);
  const [tab, setTab] = useState<Tab>("perf");
  const [copied, setCopied] = useState(false);
  const open = id !== null;

  // buka dan tutup dialog, sekaligus menahan gulir halaman di belakangnya
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open) {
      if (!el.open) el.showModal();
      document.documentElement.classList.add("is-locked");
      closeButton.current?.focus({ preventScroll: true });
    } else if (el.open) {
      el.close();
    }
    return () => document.documentElement.classList.remove("is-locked");
  }, [open]);

  // panggung putar hidup selama studio terbuka
  useEffect(() => {
    if (!open || plain || !stage.current || !canvas.current) return;
    const wide = window.matchMedia(WIDE);
    const onTurn = (state: TurnInfo) => {
      setReady(state.index >= 0 && state.loaded > 0);
      setBusy(state.n > 0 && state.loaded < 1);
      if (state.dragging) setTouched(true);
      const input = range.current;
      if (input && state.n > 0) {
        input.max = String(state.n - 1);
        input.value = String(Math.max(state.pos, 0));
        input.setAttribute("aria-valuetext", `${c.studio.angle} ${Math.max(state.index, 0) + 1} / ${state.n}`);
      }
      turn.current?.style.setProperty("--loaded", String(state.loaded));
    };
    let made: Turntable;
    try {
      made = new Turntable({
        base: BASE,
        canvas: canvas.current,
        stage: stage.current,
        getPaint: (car) => getState().paint[car],
        leftCover: () => (wide.matches && info.current ? info.current.getBoundingClientRect().right : 0),
        reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        lite: (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true,
        onLive: () => setLive(true),
        onTurn,
      });
    } catch {
      setPlain(true);
      return;
    }
    table.current = made;
    const first = getState().studio;
    if (first) made.setCar(first);
    let last = getState().paint;
    const off = subscribe(() => {
      const next = getState().paint;
      if (next === last) return;
      for (const car of Object.keys(next)) if (next[car] !== last[car]) made.paintChanged(car, next[car]);
      last = next;
    });
    return () => {
      off();
      made.dispose();
      table.current = null;
      setLive(false);
    };
  }, [open, plain, c]);

  useEffect(() => {
    if (!id) return;
    table.current?.setCar(id);
    setReady(false);
    setBusy(false);
    setTouched(false);
    setCopied(false);
  }, [id]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const car = id ? carById(id) : undefined;
  const close = () => openStudio(null);
  const index = car ? CARS.findIndex((item) => item.id === car.id) : 0;
  const step = (dir: number) => openStudio(CARS[(index + dir + CARS.length) % CARS.length].id);
  const spin = car ? SPIN[car.id] : undefined;
  const turning = Boolean(spin) && !plain;

  return (
    <dialog className="studio" ref={dialog} aria-label={car ? `${c.studio.title}: ${car.marque} ${car.model}` : c.studio.title} onClose={close}>
      {car && (
        <div className="studio__frame" data-specs={specs ? "1" : "0"}>
          <div className="studio__view">
            <div
              className="studio__stage"
              ref={stage}
              role="img"
              aria-label={`${car.marque} ${car.model}, ${paintBySlug(car.id, paint[car.id]).name}`}
              data-turn={turning && ready ? "1" : "0"}
            >
              {plain ? <Still id={car.id} eager alt="" /> : <canvas ref={canvas} className={live ? "studio__canvas is-live" : "studio__canvas"} aria-hidden="true" />}
              <div className="studio__grade" aria-hidden="true" />
            </div>

            <div className="studio__bar">
              <p className="studio__count">
                {String(index + 1).padStart(2, "0")} <i>/ {String(CARS.length).padStart(2, "0")}</i>
              </p>
              <button type="button" className="iconbtn iconbtn--light" onClick={() => step(-1)} aria-label={c.studio.prev} title={c.studio.prev}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M14.5 5l-7 7 7 7" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <button type="button" className="iconbtn iconbtn--light" onClick={() => step(1)} aria-label={c.studio.next} title={c.studio.next}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M9.5 5l7 7-7 7" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <button type="button" className="iconbtn iconbtn--light studio__close" ref={closeButton} onClick={close} aria-label={c.studio.close} title={c.studio.close}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            {turning ? (
              <div className="studio__turn" key={car.id} ref={turn} data-ready={ready ? "1" : "0"} data-busy={busy ? "1" : "0"} data-touched={touched ? "1" : "0"}>
                <p className="studio__hint" aria-hidden="true">
                  <svg viewBox="0 0 34 14" width="34" height="14">
                    <path d="M6 2L1.5 7 6 12M28 2l4.5 5L28 12M2 7h30" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>{busy && !ready ? c.studio.loading : c.studio.drag}</span>
                </p>
                <input
                  ref={range}
                  type="range"
                  className="studio__range"
                  dir={dragSense(spin!) === 1 ? "ltr" : "rtl"}
                  min={0}
                  max={spin!.n - 1}
                  step={0.01}
                  defaultValue={spin!.home}
                  aria-label={c.studio.turn}
                  disabled={!ready}
                  onKeyDown={(event) => {
                    // langkah penggeser dibuat halus untuk jari; papan ketik tetap berjalan per sudut
                    const by = KEY_STEP[event.key];
                    if (by === undefined) return;
                    event.preventDefault();
                    setTouched(true);
                    table.current?.nudge(event.key === "ArrowLeft" || event.key === "ArrowRight" ? by * dragSense(spin!) : by);
                  }}
                  onInput={(event) => {
                    setTouched(true);
                    table.current?.seek(Number(event.currentTarget.value));
                  }}
                />
              </div>
            ) : (
              !plain && !spin && <p className="studio__soon">{c.studio.soon}</p>
            )}
          </div>

          <div className="studio__info" ref={info}>
            <div className="studio__head" key={car.id}>
              <p className="eyebrow">
                {c.hall.word} {hallOf(car).numeral} · {hallOf(car).name[lang]}
              </p>
              <p className="studio__marque">{car.marque}</p>
              <h2 className="studio__model">{car.model}</h2>
              <p className="studio__tag">{specs ? car.story[lang] : car.tagline[lang]}</p>
            </div>

            <div className="studio__paint">
              <Chips id={car.id} c={c} size="lg" />
            </div>

            {!specs ? (
              <div className="studio__main" key={`main-${car.id}`}>
                <dl className="studio__figs">
                  {headline(car, c).map((fig) => (
                    <div key={fig.key}>
                      <dt>{fig.short}</dt>
                      <dd>{fig.value === null ? <span>{fig.text}</span> : figureText(fig, lang)}</dd>
                    </div>
                  ))}
                </dl>
                <div className="studio__money">
                  <p>
                    <span>{c.studio.price}</span>
                    <strong>{fmtPrice(car.price, lang)}</strong>
                  </p>
                  <p>
                    <span>{c.studio.monthly}</span>
                    <strong>{fmtShort(simulate(car.price * 1e9, 30, 48).monthly, lang)}</strong>
                    <small>{c.studio.perMonth}</small>
                  </p>
                </div>
                <div className="studio__cta">
                  <a
                    className="btn btn--brass"
                    href="#kunjungan"
                    onClick={() => {
                      addVisitCar(car.id);
                      close();
                    }}
                  >
                    {c.studio.visit}
                  </a>
                  <a
                    className="btn btn--ghost"
                    href="#simulasi"
                    onClick={() => {
                      setFinanceCar(car.id);
                      close();
                    }}
                  >
                    {c.studio.estimate}
                  </a>
                </div>
                <div className="studio__more">
                  <button type="button" className="link link--light" onClick={() => setSpecs(true)}>
                    {c.studio.specs} <i aria-hidden="true">→</i>
                  </button>
                  <button
                    type="button"
                    className="link link--light"
                    onClick={() => {
                      const url = `${window.location.origin}${window.location.pathname}${buildDeep({ car: car.id, paint: paint[car.id] })}`;
                      void navigator.clipboard?.writeText(url).then(() => setCopied(true));
                    }}
                  >
                    {copied ? c.studio.copied : c.studio.share}
                  </button>
                </div>
              </div>
            ) : (
              <div className="studio__sheet" key={`sheet-${car.id}`}>
                <button type="button" className="link link--light" onClick={() => setSpecs(false)}>
                  <i aria-hidden="true">←</i> {c.studio.back}
                </button>
                <div className="tabs tabs--light" role="tablist" aria-label={c.studio.specs}>
                  {(["perf", "dim", "cabin"] as Tab[]).map((key) => (
                    <button type="button" role="tab" key={key} id={`tab-${key}`} aria-selected={tab === key} aria-controls={`pane-${key}`} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>
                      {c.studio.tabs[key]}
                    </button>
                  ))}
                </div>
                <div className="studio__pane" role="tabpanel" id={`pane-${tab}`} aria-labelledby={`tab-${tab}`} key={tab}>
                  {tab === "perf" && (
                    <dl className="facts facts--light">
                      {headline(car, c).map((fig) => (
                        <div key={fig.key}>
                          <dt>{fig.label}</dt>
                          <dd>{fig.value === null ? c.car.notPublished : figureText(fig, lang)}</dd>
                        </div>
                      ))}
                      {car.hall !== "sport" && (
                        <>
                          <div>
                            <dt>{c.car.zero}</dt>
                            <dd>{car.zero100 === null ? c.car.notPublished : `${car.zeroApprox ? "±" : ""}${fmtNum(car.zero100, lang, 1)} ${c.car.sec}`}</dd>
                          </div>
                          <div>
                            <dt>{c.car.vmax}</dt>
                            <dd>
                              {fmtNum(car.vmax, lang)} km/h{car.vmaxNote === "limited" ? ` (${c.car.limited})` : ""}
                            </dd>
                          </div>
                        </>
                      )}
                      <div className="facts__wide">
                        <dt>{c.studio.engine}</dt>
                        <dd>{car.engine[lang]}</dd>
                      </div>
                      <div className="facts__wide">
                        <dt>{c.studio.gearbox}</dt>
                        <dd>{car.gearbox[lang]}</dd>
                      </div>
                      <div className="facts__wide">
                        <dt>{c.studio.drive}</dt>
                        <dd>{car.drive[lang]}</dd>
                      </div>
                    </dl>
                  )}
                  {tab === "dim" && (
                    <dl className="facts facts--light">
                      <div className="facts__wide">
                        <dt>{c.studio.dims}</dt>
                        <dd>
                          {fmtNum(car.length, lang)} × {fmtNum(car.width, lang)} × {fmtNum(car.height, lang)} mm
                        </dd>
                      </div>
                      <div>
                        <dt>{c.studio.wheelbase}</dt>
                        <dd>{fmtNum(car.wheelbase, lang)} mm</dd>
                      </div>
                      <div>
                        <dt>{c.car.seats}</dt>
                        <dd>{car.seats[lang]}</dd>
                      </div>
                      {car.facts.map((fact) => (
                        <div key={fact.label.id}>
                          <dt>{fact.label[lang]}</dt>
                          <dd>{fact.value[lang]}</dd>
                        </div>
                      ))}
                      <div className="facts__wide">
                        <dt>{c.studio.origin}</dt>
                        <dd>{car.origin[lang]}</dd>
                      </div>
                    </dl>
                  )}
                  {tab === "cabin" && (
                    <ul className="feats feats--light">
                      {car.features.map((item) => (
                        <li key={item.id}>{item[lang]}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className="fineprint fineprint--dark">{c.spec.note}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
