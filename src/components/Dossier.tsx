"use client";
import { useEffect, useRef, useState } from "react";
import { CARS, carById, hallOf, paintBySlug } from "@/content/cars";
import type { Copy } from "@/content/copy";
import type { Lang } from "@/content/site";
import { simulate } from "@/lib/finance";
import { fmtNum, fmtPrice, fmtShort } from "@/lib/format";
import { figureText, headline } from "@/lib/specs";
import { addVisitCar, openDossier, setFinanceCar, useStore } from "@/lib/store";
import { buildDeep } from "@/lib/url";
import { Still } from "./Catalog";
import { Chips } from "./Chips";

type Tab = "perf" | "dim" | "cabin";

/** Lembar detail satu mobil, dibuka dari film maupun katalog. */
export function Dossier({ lang, c }: { lang: Lang; c: Copy }) {
  const id = useStore((s) => s.dossier);
  const paint = useStore((s) => s.paint);
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>("perf");
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (id) {
      setShown(id);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [id]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const car = shown ? carById(shown) : undefined;
  const close = () => openDossier(null);
  const step = (dir: number) => {
    if (!car) return;
    const index = CARS.findIndex((item) => item.id === car.id);
    openDossier(CARS[(index + dir + CARS.length) % CARS.length].id);
    setTab("perf");
  };

  return (
    <dialog
      className="dossier"
      ref={ref}
      aria-label={car ? `${c.dossier.title}: ${car.marque} ${car.model}` : c.dossier.title}
      onClose={close}
      onClick={(event) => {
        if (event.target === ref.current) close();
      }}
    >
      {car && (
        <div className="dossier__sheet">
          <div className="dossier__media">
            <Still id={car.id} eager alt={`${car.marque} ${car.model}, ${paintBySlug(car.id, paint[car.id]).name}`} />
            <div className="dossier__paint">
              <Chips id={car.id} c={c} size="lg" />
            </div>
          </div>
          <div className="dossier__body">
            <div className="dossier__top">
              <p className="eyebrow">
                {c.hall.word} {hallOf(car).numeral} · {hallOf(car).name[lang]}
              </p>
              <button type="button" className="iconbtn" onClick={close} aria-label={c.dossier.close}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <p className="dossier__marque">{car.marque}</p>
            <h2 className="dossier__model">{car.model}</h2>
            <p className="dossier__story">{car.story[lang]}</p>

            <div className="tabs" role="tablist" aria-label={c.dossier.title}>
              {(["perf", "dim", "cabin"] as Tab[]).map((key) => (
                <button type="button" role="tab" key={key} id={`tab-${key}`} aria-selected={tab === key} aria-controls={`pane-${key}`} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>
                  {c.dossier.tabs[key]}
                </button>
              ))}
            </div>
            <div className="dossier__pane" role="tabpanel" id={`pane-${tab}`} aria-labelledby={`tab-${tab}`} key={`${car.id}-${tab}`}>
              {tab === "perf" && (
                <dl className="facts">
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
                    <dt>{c.dossier.engine}</dt>
                    <dd>{car.engine[lang]}</dd>
                  </div>
                  <div className="facts__wide">
                    <dt>{c.dossier.gearbox}</dt>
                    <dd>{car.gearbox[lang]}</dd>
                  </div>
                  <div className="facts__wide">
                    <dt>{c.dossier.drive}</dt>
                    <dd>{car.drive[lang]}</dd>
                  </div>
                </dl>
              )}
              {tab === "dim" && (
                <dl className="facts">
                  <div className="facts__wide">
                    <dt>{c.dossier.dims}</dt>
                    <dd>
                      {fmtNum(car.length, lang)} × {fmtNum(car.width, lang)} × {fmtNum(car.height, lang)} mm
                    </dd>
                  </div>
                  <div>
                    <dt>{c.dossier.wheelbase}</dt>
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
                    <dt>{c.dossier.origin}</dt>
                    <dd>{car.origin[lang]}</dd>
                  </div>
                </dl>
              )}
              {tab === "cabin" && (
                <ul className="feats">
                  {car.features.map((item) => (
                    <li key={item.id}>{item[lang]}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="dossier__money">
              <p>
                <span>{c.dossier.price}</span>
                <strong>{fmtPrice(car.price, lang)}</strong>
              </p>
              <p>
                <span>{c.dossier.monthly}</span>
                <strong>{fmtShort(simulate(car.price * 1e9, 30, 48).monthly, lang)}</strong>
                <small>{c.dossier.perMonth}</small>
              </p>
            </div>
            <div className="dossier__cta">
              <a
                className="btn btn--ink"
                href="#kunjungan"
                onClick={() => {
                  addVisitCar(car.id);
                  close();
                }}
              >
                {c.dossier.visit}
              </a>
              <a
                className="btn btn--line"
                href="#simulasi"
                onClick={() => {
                  setFinanceCar(car.id);
                  close();
                }}
              >
                {c.dossier.estimate}
              </a>
              <button
                type="button"
                className="btn btn--line"
                onClick={() => {
                  const url = `${window.location.origin}${window.location.pathname}${buildDeep({ car: car.id, paint: paint[car.id] })}`;
                  void navigator.clipboard?.writeText(url).then(() => setCopied(true));
                }}
              >
                {copied ? c.dossier.copied : c.dossier.share}
              </button>
            </div>
            <div className="dossier__nav">
              <button type="button" className="link" onClick={() => step(-1)}>
                <i aria-hidden="true">←</i> {c.dossier.prev}
              </button>
              <button type="button" className="link" onClick={() => step(1)}>
                {c.dossier.next} <i aria-hidden="true">→</i>
              </button>
            </div>
            <p className="fineprint">{c.spec.note}</p>
          </div>
        </div>
      )}
    </dialog>
  );
}
