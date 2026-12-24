"use client";
import { useEffect, useRef, useState } from "react";
import { Chips } from "@/components/Chips";
import { CountUp } from "@/components/CountUp";
import { CARS, HALLS, carById, hallOf, stillUrl, type Car } from "@/content/cars";
import type { Copy } from "@/content/copy";
import { asset, BASE, type Lang } from "@/content/site";
import { fmtPrice } from "@/lib/format";
import { headline, teaser } from "@/lib/specs";
import { addVisitCar, getState, openDossier, subscribe, useStore } from "@/lib/store";
import { Engine, LAST, SCRIPT } from "./engine";

type Mode = "film" | "static";

const PORTRAIT = "(max-aspect-ratio: 9/10)";

/** ?sapuan=0.5 menahan sapuan warna di tengah jalan, berguna untuk tangkapan layar. */
function holdFromUrl(): number | null {
  const raw = new URLSearchParams(window.location.search).get("sapuan");
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : null;
}

export function Film({ lang, c }: { lang: Lang; c: Copy }) {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ui = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [mode, setMode] = useState<Mode>("film");
  const [portrait, setPortrait] = useState<boolean | null>(null);
  const [active, setActive] = useState(0);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMode("static");
      return;
    }
    const query = window.matchMedia(PORTRAIT);
    const apply = () => setPortrait(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (mode !== "film" || portrait === null) return;
    if (!root.current || !stage.current || !canvas.current || !ui.current || !veil.current) return;
    let made: Engine;
    try {
      made = new Engine({
        base: BASE,
        root: root.current,
        stage: stage.current,
        canvas: canvas.current,
        ui: ui.current,
        veil: veil.current,
        portrait,
        getPaint: (id) => getState().paint[id],
        holdSweep: holdFromUrl(),
        onActive: setActive,
        onLive: () => setLive(true),
      });
    } catch {
      setMode("static");
      return;
    }
    engine.current = made;
    let last = getState().paint;
    const off = subscribe(() => {
      const next = getState().paint;
      if (next === last) return;
      for (const id of Object.keys(next)) if (next[id] !== last[id]) made.paintChanged(id, next[id]);
      last = next;
    });
    return () => {
      off();
      made.dispose();
      engine.current = null;
      setLive(false);
    };
  }, [mode, portrait]);

  if (mode === "static") return <StaticFilm lang={lang} c={c} />;

  const stops = SCRIPT.stops;
  const firstOfHall = (h: number) => stops.findIndex((stop) => stop.kind === "hall" && stop.hall === h);
  const go = (stop: number) => engine.current?.goTo(stop);

  return (
    <section className="film" id="galeri" ref={root} style={{ "--stops": LAST } as React.CSSProperties} aria-label={c.nav.gallery}>
      <div className="stage" ref={stage}>
        <img className="stage__poster" src={asset("/film/atrium.webp")} alt="" width={2560} height={1440} fetchPriority="high" />
        <canvas ref={canvas} className={live ? "stage__canvas is-live" : "stage__canvas"} aria-hidden="true" />
        <div className="stage__grade" aria-hidden="true" />
        <div className="stage__ui" ref={ui}>
          {stops.map((stop, k) => {
            if (stop.kind === "hero") {
              return (
                <div className="ov ov--hero" data-stop={k} key={k}>
                  <div className="hero">
                    <p className="eyebrow">{c.hero.eyebrow}</p>
                    <h1 className="hero__title">{c.hero.title}</h1>
                    <p className="hero__body">{c.hero.body}</p>
                  </div>
                  <div className="hero__foot">
                    <ul className="hero__counts">
                      {c.hero.counts.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                    <a className="hero__skip" href="#katalog">
                      {c.skip}
                    </a>
                  </div>
                  <p className="stamp">{c.hero.time}</p>
                  <p className="scrollhint" data-hint aria-hidden="true">
                    <span>{c.hero.hint}</span>
                  </p>
                </div>
              );
            }
            if (stop.kind === "hall") {
              const hall = HALLS[stop.hall];
              return (
                <div className="ov ov--hall" data-stop={k} key={k} style={{ visibility: "hidden", opacity: 0 }}>
                  <header className="hallhead">
                    <p className="eyebrow">
                      {c.hall.word} {hall.numeral}
                    </p>
                    <h2 className="hallhead__name">{hall.name[lang]}</h2>
                    <p className="hallhead__line">{hall.line[lang]}</p>
                    <p className="hallhint">
                      <span className="only-fine">{c.hall.hintDesktop}</span>
                      <span className="only-coarse">{c.hall.hintTouch}</span>
                    </p>
                  </header>
                  <p className="stamp">
                    {hall.time[lang]}
                    <span>{hall.material[lang]}</span>
                  </p>
                  {hall.cars.map((id, i) => {
                    const car = carById(id)!;
                    return (
                      <button
                        type="button"
                        className="panel"
                        key={id}
                        data-panel={`${stop.hall}-${i}`}
                        onClick={() => go(k + 1 + i)}
                        onPointerEnter={(event) => event.pointerType !== "touch" && engine.current?.setHover(i)}
                        onPointerLeave={() => engine.current?.setHover(null)}
                        onFocus={() => engine.current?.setHover(i)}
                        onBlur={() => engine.current?.setHover(null)}
                      >
                        <span className="panel__no">0{i + 1}</span>
                        <span className="panel__text">
                          <span className="panel__marque">{car.marque}</span>
                          <span className="panel__model">{car.model}</span>
                          <span className="panel__spec">{teaser(car, c, lang)}</span>
                        </span>
                        <span className="panel__go">
                          {c.hall.open} <i aria-hidden="true">→</i>
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            }
            if (stop.kind === "car") {
              const car = carById(stop.tex)!;
              return <CarStop key={k} k={k} car={car} slot={stop.slot} lang={lang} c={c} live={active === k} />;
            }
            return (
              <div className="ov ov--outro" data-stop={k} key={k} style={{ visibility: "hidden", opacity: 0 }}>
                <div className="outro">
                  <p className="eyebrow">{c.outro.eyebrow}</p>
                  <h2 className="outro__title">{c.outro.title}</h2>
                  <p className="outro__body">{c.outro.body}</p>
                  <div className="outro__cta">
                    <a className="btn btn--brass" href="#kunjungan">
                      {c.outro.visit}
                    </a>
                    <a className="btn btn--ghost" href="#katalog">
                      {c.outro.catalog}
                    </a>
                  </div>
                </div>
              </div>
            );
          })}

          <nav className="rail" aria-label={c.rail.label}>
            <button type="button" data-rail={0} data-current="" onClick={() => go(0)}>
              <span>{c.rail.atrium}</span>
            </button>
            {HALLS.map((hall, h) => (
              <button type="button" key={hall.id} data-rail={h + 1} onClick={() => go(firstOfHall(h))}>
                <span>
                  {hall.numeral} · {hall.name[lang]}
                </span>
              </button>
            ))}
            <button type="button" data-rail={HALLS.length + 1} onClick={() => go(LAST)}>
              <span>{c.rail.outro}</span>
            </button>
          </nav>
        </div>
        <div className="stage__veil" ref={veil} aria-hidden="true" />
      </div>
    </section>
  );
}

function CarStop({ k, car, slot, lang, c, live }: { k: number; car: Car; slot: number; lang: Lang; c: Copy; live: boolean }) {
  const hall = hallOf(car);
  const figs = headline(car, c);
  return (
    <article className="ov ov--car" data-stop={k} style={{ visibility: "hidden", opacity: 0 }}>
      <div className="plate">
        <p className="eyebrow plate__eyebrow">
          <span>
            {c.hall.word} {hall.numeral} · {hall.name[lang]}
          </span>
          <span className="plate__count">
            0{slot + 1} <i>/ 03</i>
          </span>
        </p>
        <p className="plate__marque">{car.marque}</p>
        <h2 className="plate__model">{car.model}</h2>
        <p className="plate__tag">{car.tagline[lang]}</p>
        <dl className="plate__specs">
          {figs.map((fig) => (
            <div key={fig.key}>
              <dt>
                <span className="lbl-full">{fig.label}</span>
                <span className="lbl-short">{fig.short}</span>
              </dt>
              <dd>
                {fig.value === null ? (
                  <span>{fig.text}</span>
                ) : (
                  <>
                    {fig.prefix}
                    <CountUp value={fig.value} decimals={fig.decimals} lang={lang} play={live} />
                  </>
                )}
                {fig.unit && <small>{fig.unit}</small>}
              </dd>
            </div>
          ))}
        </dl>
        <Chips id={car.id} c={c} />
        <div className="plate__foot">
          <p className="plate__price">
            <span>{c.car.from}</span>
            {fmtPrice(car.price, lang)}
          </p>
          <div className="plate__actions">
            <button type="button" className="btn btn--brass" onClick={() => openDossier(car.id)}>
              {c.car.dossier}
            </button>
            <a className="btn btn--ghost" href="#kunjungan" onClick={() => addVisitCar(car.id)}>
              {c.car.visit}
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}

/** Versi tanpa kanvas: untuk perangkat yang meminta animasi dikurangi atau tanpa WebGL. */
function StaticFilm({ lang, c }: { lang: Lang; c: Copy }) {
  const paint = useStore((s) => s.paint);
  return (
    <section className="still" id="galeri" aria-label={c.nav.gallery}>
      <div className="still__hero">
        <img src={asset("/film/atrium.webp")} alt="" width={2560} height={1440} />
        <div className="hero">
          <p className="eyebrow">{c.hero.eyebrow}</p>
          <h1 className="hero__title">{c.hero.title}</h1>
          <p className="hero__body">{c.hero.body}</p>
          <a className="hero__skip" href="#katalog">
            {c.skip}
          </a>
        </div>
      </div>
      <p className="still__note">{c.staticNote}</p>
      {HALLS.map((hall) => (
        <div className="still__hall" key={hall.id}>
          <header>
            <p className="eyebrow">
              {c.hall.word} {hall.numeral} · {hall.time[lang]}
            </p>
            <h2>{hall.name[lang]}</h2>
            <p>{hall.line[lang]}</p>
          </header>
          <div className="still__cars">
            {hall.cars.map((id) => {
              const car = CARS.find((item) => item.id === id)!;
              return (
                <figure key={id}>
                  <img src={stillUrl(BASE, id, paint[id])} alt={`${car.marque} ${car.model}`} width={1600} height={1000} loading="lazy" />
                  <figcaption>
                    <span>{car.marque}</span>
                    <strong>{car.model}</strong>
                    <Chips id={id} c={c} size="sm" />
                    <button type="button" className="btn btn--ghost" onClick={() => openDossier(id)}>
                      {c.car.dossier}
                    </button>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
