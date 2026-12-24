"use client";
import { useState } from "react";
import { CARS, carById } from "@/content/cars";
import type { Copy } from "@/content/copy";
import type { Lang } from "@/content/site";
import { DP_MAX, DP_MIN, TENORS, simulate, type Tenor } from "@/lib/finance";
import { fmtNum, fmtPrice, fmtRupiah, fmtShort } from "@/lib/format";
import { addVisitCar, setFinanceCar, useStore } from "@/lib/store";
import { Still } from "./Catalog";

export function Finance({ lang, c }: { lang: Lang; c: Copy }) {
  const id = useStore((s) => s.financeCar);
  const car = carById(id) ?? CARS[0];
  const [dp, setDp] = useState(30);
  const [tenor, setTenor] = useState<Tenor>(48);
  const plan = simulate(car.price * 1e9, dp, tenor);

  return (
    <section className="sec sec--paper finance" id="simulasi">
      <div className="wrap finance__grid">
        <div className="finance__form">
          <header className="sechead">
            <p className="eyebrow">{c.finance.eyebrow}</p>
            <h2>{c.finance.title}</h2>
            <p>{c.finance.body}</p>
          </header>
          <label className="field">
            <span>{c.finance.car}</span>
            <select value={car.id} onChange={(event) => setFinanceCar(event.target.value)}>
              {CARS.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.marque} {item.model} · {fmtPrice(item.price, lang)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>
              {c.finance.dp} <b>{plan.dpPercent}%</b>
            </span>
            <input type="range" min={DP_MIN} max={DP_MAX} step={5} value={dp} onChange={(event) => setDp(Number(event.target.value))} style={{ "--fill": `${((dp - DP_MIN) / (DP_MAX - DP_MIN)) * 100}%` } as React.CSSProperties} />
            <span className="field__ends" aria-hidden="true">
              <i>{DP_MIN}%</i>
              <i>{DP_MAX}%</i>
            </span>
          </label>
          <div className="field">
            <span id="tenor-label">{c.finance.tenor}</span>
            <div className="seg seg--wide" role="group" aria-labelledby="tenor-label">
              {TENORS.map((months) => (
                <button type="button" key={months} aria-pressed={tenor === months} onClick={() => setTenor(months)}>
                  {months / 12} {c.finance.year}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="finance__card">
          <div className="finance__shot">
            <Still id={car.id} small alt={`${car.marque} ${car.model}`} />
          </div>
          <p className="finance__name">
            <span>{car.marque}</span> {car.model}
          </p>
          <p className="finance__monthly" aria-live="polite">
            <span>{c.finance.monthly}</span>
            <strong>{fmtRupiah(plan.monthly, lang)}</strong>
            <small>
              {tenor} {c.finance.months} · {c.finance.rate} {fmtNum(plan.rate, lang, 1)}%
            </small>
          </p>
          <dl className="finance__rows">
            <div>
              <dt>{c.finance.price}</dt>
              <dd>{fmtShort(plan.price, lang)}</dd>
            </div>
            <div>
              <dt>{c.finance.dpAmount}</dt>
              <dd>{fmtShort(plan.dp, lang)}</dd>
            </div>
            <div>
              <dt>{c.finance.principal}</dt>
              <dd>{fmtShort(plan.principal, lang)}</dd>
            </div>
            <div>
              <dt>{c.finance.interest}</dt>
              <dd>{fmtShort(plan.interest, lang)}</dd>
            </div>
            <div>
              <dt>{c.finance.total}</dt>
              <dd>{fmtShort(plan.total, lang)}</dd>
            </div>
          </dl>
          <a className="btn btn--ink" href="#kunjungan" onClick={() => addVisitCar(car.id)}>
            {c.finance.cta}
          </a>
          <p className="fineprint">{c.finance.note}</p>
        </div>
      </div>
    </section>
  );
}
