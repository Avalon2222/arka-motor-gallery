"use client";
import { useEffect, useRef, useState } from "react";
import { CARS, HALLS, carById, chipHex, paintBySlug, type Car } from "@/content/cars";
import type { Copy } from "@/content/copy";
import type { Lang } from "@/content/site";
import { compareRows } from "@/lib/specs";
import { MAX_COMPARE, openDossier, setCompare, toggleCompare, useStore } from "@/lib/store";
import { Still } from "./Catalog";

export function Compare({ lang, c }: { lang: Lang; c: Copy }) {
  const ids = useStore((s) => s.compare);
  const paint = useStore((s) => s.paint);
  const cars = ids.map((id) => carById(id)).filter((car): car is Car => Boolean(car));
  const rows = compareRows(cars, c, lang);
  const rest = CARS.filter((car) => !ids.includes(car.id));
  const section = useRef<HTMLElement>(null);
  const [shelf, setShelf] = useState(false);

  // baki pilihan hanya tampil selama katalog terlihat, dan menghilang begitu tabel perbandingan masuk layar
  useEffect(() => {
    const catalog = document.getElementById("katalog");
    const table = section.current;
    if (!catalog || !table) return;
    const seen = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) seen.add(entry.target);
        else seen.delete(entry.target);
      }
      setShelf(seen.has(catalog) && !seen.has(table));
    });
    io.observe(catalog);
    io.observe(table);
    return () => io.disconnect();
  }, []);

  const presets: { label: string; ids: string[] }[] = [
    { label: c.compare.presetSport, ids: HALLS[0].cars },
    { label: c.compare.presetTerrain, ids: HALLS[1].cars },
    { label: c.compare.presetFamily, ids: HALLS[2].cars },
  ];

  return (
    <>
      <section className="sec sec--ink compare" id="bandingkan" ref={section}>
        <div className="wrap">
          <header className="sechead">
            <p className="eyebrow">{c.compare.eyebrow}</p>
            <h2>{c.compare.title}</h2>
            <p>{c.compare.body}</p>
          </header>

          {cars.length === 0 ? (
            <div className="compare__empty">
              <p>{c.compare.empty}</p>
              <div className="compare__presets">
                {presets.map((preset) => (
                  <button type="button" className="btn btn--ghost" key={preset.label} onClick={() => setCompare(preset.ids)}>
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
            {cars.length > 1 && (
              <p className="compare__swipe" aria-hidden="true">
                {c.compare.swipe} <i>→</i>
              </p>
            )}
            <div className="compare__scroll" tabIndex={0} role="group" aria-label={c.compare.title}>
              <table className="ctable" style={{ "--cols": cars.length } as React.CSSProperties}>
                <thead>
                  <tr>
                    <td />
                    {cars.map((car) => (
                      <th scope="col" key={car.id}>
                        <button type="button" className="ctable__shot" onClick={() => openDossier(car.id)} aria-label={`${c.car.dossier}: ${car.marque} ${car.model}`}>
                          <Still id={car.id} small alt="" />
                        </button>
                        <span className="ctable__marque">{car.marque}</span>
                        <span className="ctable__model">{car.model}</span>
                        <button type="button" className="ctable__x" onClick={() => toggleCompare(car.id)} aria-label={`${c.compare.remove}: ${car.model}`}>
                          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
                          </svg>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">{c.compare.rowPaint}</th>
                    {cars.map((car) => {
                      const chosen = paintBySlug(car.id, paint[car.id]);
                      return (
                        <td key={car.id}>
                          <span className="dot" style={{ "--chip": chipHex(chosen) } as React.CSSProperties} />
                          {chosen.name}
                        </td>
                      );
                    })}
                  </tr>
                  {rows.map((row) => (
                    <tr key={row.key}>
                      <th scope="row">{row.label}</th>
                      {row.cells.map((cell, i) => (
                        <td key={cars[i].id} data-best={row.best.includes(i) ? "1" : undefined}>
                          {cell}
                          {row.best.includes(i) && <em>{c.compare.best}</em>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}

          {cars.length > 0 && (
            <div className="compare__tools">
              {cars.length < MAX_COMPARE && (
                <label className="select select--dark">
                  <span>{c.compare.add}</span>
                  <select
                    value=""
                    onChange={(event) => {
                      if (event.target.value) toggleCompare(event.target.value);
                    }}
                  >
                    <option value="">{c.compare.add}…</option>
                    {rest.map((car) => (
                      <option value={car.id} key={car.id}>
                        {car.marque} {car.model}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button type="button" className="link link--light" onClick={() => setCompare([])}>
                {c.compare.clear}
              </button>
            </div>
          )}
          <p className="fineprint fineprint--dark">{c.spec.note}</p>
        </div>
      </section>

      <div className="tray" data-on={cars.length > 0 && shelf ? "1" : "0"} aria-hidden={cars.length > 0 && shelf ? undefined : true}>
        <p>
          <strong>{cars.length}</strong> <span className="tray__long">{c.compare.tray}</span>
          <span className="tray__short">{c.compare.trayShort}</span>
        </p>
        <a className="btn btn--brass" href="#bandingkan" tabIndex={cars.length > 0 && shelf ? 0 : -1}>
          {c.compare.open}
        </a>
      </div>
    </>
  );
}
