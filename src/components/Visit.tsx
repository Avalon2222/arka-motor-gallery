"use client";
import { useEffect, useMemo, useState } from "react";
import { CARS, carById, paintBySlug } from "@/content/cars";
import type { Copy } from "@/content/copy";
import { site, type Lang } from "@/content/site";
import { BEST_LIGHT, SLOTS, bookingCode, buildIcs, upcomingDays, type Day } from "@/lib/booking";
import { setVisitCars, useStore } from "@/lib/store";

const LOCALE: Record<Lang, string> = { id: "id-ID", en: "en-GB" };

function dayParts(iso: string, lang: Lang): { weekday: string; day: string; month: string; long: string } {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE[lang], { timeZone: "UTC", ...options }).format(date);
  return { weekday: fmt({ weekday: "short" }), day: fmt({ day: "numeric" }), month: fmt({ month: "short" }), long: fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }) };
}

export function Visit({ lang, c }: { lang: Lang; c: Copy }) {
  const cars = useStore((s) => s.visitCars);
  const paint = useStore((s) => s.paint);
  // Tanggal dihitung setelah halaman hidup di peramban, bukan saat dibangun.
  const [days, setDays] = useState<Day[] | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [guests, setGuests] = useState(2);
  const [done, setDone] = useState<string | null>(null);
  const [warn, setWarn] = useState(false);

  useEffect(() => {
    setDays(upcomingDays(new Date()));
  }, []);

  const best = useMemo(() => {
    const set = new Set<string>();
    for (const id of cars) {
      const car = carById(id);
      if (car) BEST_LIGHT[car.hall].forEach((item) => set.add(item));
    }
    return set;
  }, [cars]);

  const toggle = (id: string) => {
    if (cars.includes(id)) setVisitCars(cars.filter((x) => x !== id));
    else if (cars.length < 3) setVisitCars([...cars, id]);
  };

  const ready = cars.length > 0 && day && slot && name.trim().length > 1;
  const list = cars.map((id) => carById(id)!).map((car) => `${car.marque} ${car.model} (${paintBySlug(car.id, paint[car.id]).name})`);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready || !day || !slot) {
      setWarn(true);
      return;
    }
    setWarn(false);
    setDone(bookingCode(day, slot, cars, name));
  };

  const saveIcs = () => {
    if (!done || !day || !slot) return;
    const text = buildIcs({
      iso: day,
      slot,
      code: done,
      title: c.visit.icsTitle,
      description: `${c.visit.code}: ${done}\n${list.join("\n")}\n${c.concept}`,
      location: `${site.name}, ${site.area[lang]}`,
    });
    const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${done}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const waText = done && day && slot ? `${c.visit.waText}.\n${c.visit.code}: ${done}\n${dayParts(day, lang).long}, ${slot} WIB\n${list.join("\n")}\n${name.trim()} (${guests})` : "";

  return (
    <section className="sec sec--ink visit" id="kunjungan">
      <div className="wrap visit__grid">
        <header className="sechead">
          <p className="eyebrow">{c.visit.eyebrow}</p>
          <h2>{c.visit.title}</h2>
          <p>{c.visit.body}</p>
          <p className="visit__light">{c.visit.slotsNote}</p>
        </header>

        {done && day && slot ? (
          <div className="ticket" role="status">
            <p className="eyebrow">{c.visit.doneTitle}</p>
            <p className="ticket__code">{done}</p>
            <dl>
              <div>
                <dt>{c.visit.step2}</dt>
                <dd>{dayParts(day, lang).long}</dd>
              </div>
              <div>
                <dt>{c.visit.step3}</dt>
                <dd>{slot} WIB</dd>
              </div>
              <div>
                <dt>{c.visit.step4}</dt>
                <dd>
                  {name.trim()} · {guests} {c.visit.guestsUnit}
                </dd>
              </div>
              <div>
                <dt>{c.visit.step1}</dt>
                <dd>
                  {list.map((item) => (
                    <span key={item}>{item}</span>
                  ))}
                </dd>
              </div>
            </dl>
            <p className="ticket__note">{c.visit.doneBody}</p>
            <div className="ticket__cta">
              <button type="button" className="btn btn--brass" onClick={saveIcs}>
                {c.visit.ics}
              </button>
              <a className="btn btn--ghost" href={`https://wa.me/?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer">
                {c.visit.wa}
              </a>
              <button type="button" className="link link--light" onClick={() => setDone(null)}>
                {c.visit.again}
              </button>
            </div>
          </div>
        ) : (
          <form className="vform" onSubmit={submit} noValidate>
            <fieldset>
              <legend>
                <i>1</i> {c.visit.step1}
              </legend>
              <div className="pills">
                {CARS.map((car) => (
                  <button type="button" key={car.id} aria-pressed={cars.includes(car.id)} disabled={!cars.includes(car.id) && cars.length >= 3} onClick={() => toggle(car.id)}>
                    <span>{car.marque}</span> {car.model}
                  </button>
                ))}
              </div>
              <p className="vform__hint">{c.visit.upTo}</p>
            </fieldset>
            <fieldset>
              <legend>
                <i>2</i> {c.visit.step2}
              </legend>
              {days === null ? (
                <p className="vform__hint">{c.visit.loading}</p>
              ) : (
                <div className="days">
                  {days.map((item) => {
                    const parts = dayParts(item.iso, lang);
                    return (
                      <button type="button" key={item.iso} aria-pressed={day === item.iso} disabled={item.closed} onClick={() => setDay(item.iso)} aria-label={item.closed ? `${parts.long}, ${c.visit.closed}` : parts.long}>
                        <span>{parts.weekday}</span>
                        <strong>{parts.day}</strong>
                        <span>{item.closed ? c.visit.closed : parts.month}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </fieldset>
            <fieldset>
              <legend>
                <i>3</i> {c.visit.step3}
              </legend>
              <div className="slots">
                {SLOTS.map((item) => (
                  <button type="button" key={item} aria-pressed={slot === item} data-best={best.has(item) ? "1" : undefined} onClick={() => setSlot(item)}>
                    {item}
                    {best.has(item) && <small>{c.visit.best}</small>}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="vform__who">
              <legend>
                <i>4</i> {c.visit.step4}
              </legend>
              <label className="field field--dark">
                <span>{c.visit.name}</span>
                <input type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder={c.visit.namePh} autoComplete="name" maxLength={60} />
              </label>
              <div className="field field--dark">
                <span id="guests-label">{c.visit.guests}</span>
                <div className="stepper" role="group" aria-labelledby="guests-label">
                  <button type="button" onClick={() => setGuests((n) => Math.max(1, n - 1))} aria-label="−" disabled={guests <= 1}>
                    −
                  </button>
                  <output aria-live="polite">{guests}</output>
                  <button type="button" onClick={() => setGuests((n) => Math.min(6, n + 1))} aria-label="+" disabled={guests >= 6}>
                    +
                  </button>
                </div>
              </div>
            </fieldset>
            <div className="vform__end">
              <button type="submit" className="btn btn--brass">
                {c.visit.confirm}
              </button>
              <p className="vform__warn" role="alert">
                {warn && !ready ? c.visit.need : ""}
              </p>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
