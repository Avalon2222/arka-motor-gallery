"use client";
import { useEffect, useRef, useState } from "react";
import { CARS, HALLS, hallOf, paintBySlug, stillUrl, type Car, type HallId } from "@/content/cars";
import type { Copy } from "@/content/copy";
import { BASE, type Lang } from "@/content/site";
import { fmtPrice } from "@/lib/format";
import { figureText, headline } from "@/lib/specs";
import { openStudio, toggleCompare, useStore } from "@/lib/store";
import { SPIN } from "@/studio/turntable";
import { Chips } from "./Chips";

/** Foto mobil yang berganti warna dengan sapuan, bukan kedipan. */
type StillProps = { id: string; alt: string; small?: boolean; eager?: boolean };

/** Foto mobil dengan warna yang sedang dipilih. Tiap mobil punya pergantian warnanya sendiri. */
export function Still(props: StillProps) {
  // Kunci per mobil: saat mobilnya berganti, warna mobil sebelumnya tidak ikut terbawa.
  return <StillOf key={props.id} {...props} />;
}

function StillOf({ id, alt, small = false, eager = false }: StillProps) {
  const slug = useStore((s) => s.paint[id]);
  const [base, setBase] = useState(slug);
  const [next, setNext] = useState<string | null>(null);
  const wanted = useRef(slug);

  useEffect(() => {
    wanted.current = slug;
    if (slug === base) {
      setNext(null);
      return;
    }
    const image = new Image();
    image.onload = () => {
      if (wanted.current === slug) setNext(slug);
    };
    image.onerror = () => {
      if (wanted.current === slug) setBase(slug);
    };
    image.src = stillUrl(BASE, id, slug, small);
  }, [slug, base, id, small]);

  const size = small ? { width: 800, height: 500 } : { width: 1600, height: 1000 };
  return (
    <span className="shot">
      <img src={stillUrl(BASE, id, base, small)} alt={alt} {...size} loading={eager ? "eager" : "lazy"} decoding="async" />
      {next && next !== base && (
        <img
          className="shot__next"
          src={stillUrl(BASE, id, next, small)}
          alt=""
          {...size}
          onAnimationEnd={() => {
            setBase(next);
            setNext(null);
          }}
        />
      )}
    </span>
  );
}

type Sort = "hall" | "priceUp" | "priceDown" | "power" | "zero";

function sortCars(list: Car[], sort: Sort): Car[] {
  const copy = [...list];
  if (sort === "priceUp") copy.sort((a, b) => a.price - b.price);
  if (sort === "priceDown") copy.sort((a, b) => b.price - a.price);
  if (sort === "power") copy.sort((a, b) => b.power - a.power);
  if (sort === "zero") copy.sort((a, b) => (a.zero100 ?? 99) - (b.zero100 ?? 99));
  return copy;
}

export function Catalog({ lang, c }: { lang: Lang; c: Copy }) {
  const [hall, setHall] = useState<HallId | "all">("all");
  const [sort, setSort] = useState<Sort>("hall");
  const compare = useStore((s) => s.compare);
  const paint = useStore((s) => s.paint);
  const [full, setFull] = useState(false);
  const list = sortCars(hall === "all" ? CARS : CARS.filter((car) => car.hall === hall), sort);

  useEffect(() => {
    if (!full) return;
    const timer = window.setTimeout(() => setFull(false), 2400);
    return () => window.clearTimeout(timer);
  }, [full]);

  return (
    <section className="sec sec--paper catalog" id="katalog">
      <div className="wrap">
        <header className="sechead">
          <p className="eyebrow">{c.catalog.eyebrow}</p>
          <h2>{c.catalog.title}</h2>
          <p>{c.catalog.body}</p>
        </header>
        <div className="catalog__bar">
          <div className="seg" role="group" aria-label={c.nav.catalog}>
            <button type="button" aria-pressed={hall === "all"} onClick={() => setHall("all")}>
              {c.catalog.all}
            </button>
            {HALLS.map((item) => (
              <button type="button" key={item.id} aria-pressed={hall === item.id} onClick={() => setHall(item.id)}>
                {item.name[lang]}
              </button>
            ))}
          </div>
          <label className="select">
            <span>{c.catalog.sort}</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
              <option value="hall">{c.catalog.sortHall}</option>
              <option value="priceUp">{c.catalog.sortPriceUp}</option>
              <option value="priceDown">{c.catalog.sortPriceDown}</option>
              <option value="power">{c.catalog.sortPower}</option>
              <option value="zero">{c.catalog.sortZero}</option>
            </select>
          </label>
          <p className="catalog__count" aria-live="polite">
            {c.catalog.showing} {list.length} {c.catalog.cars}
          </p>
        </div>
        <ul className="cards">
          {list.map((car, index) => {
            const figs = headline(car, c).slice(0, 3);
            const picked = compare.includes(car.id);
            const hallInfo = hallOf(car);
            return (
              <li className="card" key={car.id} style={{ "--i": index } as React.CSSProperties}>
                <button type="button" className="card__media" onClick={() => openStudio(car.id)} aria-label={`${c.car.studio}: ${car.marque} ${car.model}`}>
                  <Still id={car.id} small alt={`${car.marque} ${car.model}, ${paintBySlug(car.id, paint[car.id]).name}`} />
                  <span className="card__no">
                    {c.hall.word} {hallInfo.numeral}
                  </span>
                </button>
                <div className="card__body">
                  <p className="card__marque">{car.marque}</p>
                  <h3 className="card__model">{car.model}</h3>
                  <p className="card__tag">{car.tagline[lang]}</p>
                  <dl className="card__specs">
                    {figs.map((fig) => (
                      <div key={fig.key}>
                        <dt>{fig.short}</dt>
                        <dd>{figureText(fig, lang)}</dd>
                      </div>
                    ))}
                  </dl>
                  <Chips id={car.id} c={c} size="sm" />
                  <div className="card__foot">
                    <p className="card__price">
                      {fmtPrice(car.price, lang)}
                      <small>{c.catalog.priceNote}</small>
                    </p>
                    <div className="card__actions">
                      <button
                        type="button"
                        className="tick"
                        aria-pressed={picked}
                        onClick={() => {
                          if (!toggleCompare(car.id)) setFull(true);
                        }}
                      >
                        <i aria-hidden="true" />
                        {picked ? c.catalog.compareOn : c.catalog.compareAdd}
                      </button>
                      <button type="button" className="link" onClick={() => openStudio(car.id)}>
                        {SPIN[car.id] ? c.catalog.details : c.car.studio} <i aria-hidden="true">→</i>
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="toast" role="status" data-on={full ? "1" : "0"}>
          {full ? c.catalog.compareFull : ""}
        </p>
        <p className="fineprint">{c.spec.note}</p>
      </div>
    </section>
  );
}
