"use client";
/** Concierge: jendela tanya jawab yang menjawab dari data galeri dan bisa langsung menggerakkan halaman. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Still } from "@/components/Catalog";
import { Chips } from "@/components/Chips";
import { Mark } from "@/components/Header";
import { carById, hallOf, paintBySlug } from "@/content/cars";
import { COPY, type Copy } from "@/content/copy";
import { BASE, type Lang } from "@/content/site";
import { fmtPrice } from "@/lib/format";
import { goToHash } from "@/lib/nav";
import { addVisitCar, getState, openStudio, setCompare, setFinanceCar, setFinancePlan, setPaint, useStore } from "@/lib/store";
import { askAi, turnsOf } from "./ai";
import { EMPTY, answer, welcome, type Action, type Ctx, type Reply } from "./brain";

type Msg = { id: number; from: "user"; text: string } | { id: number; from: "bot"; reply: Reply };

const KEY = "arka:concierge:1";
const TEASED = "arka:concierge:teased";
const MAX_KEEP = 40;
const MAX_INPUT = 240;
/** Alamat layanan AI concierge. Kosong berarti semua jawaban datang dari data galeri. */
const AI_URL = process.env.NEXT_PUBLIC_CONCIERGE_AI ?? "";

/** Gelembung percakapan berisi mobil sport tampak depan. */
export function ChatMark({ size = 30 }: { size?: number }) {
  return (
    <svg className="cg-mark" viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <path
        className="cg-mark__bubble"
        d="M9.5 3.5h13A6.5 6.5 0 0 1 29 10v8a6.5 6.5 0 0 1-6.5 6.5H14l-5.2 4.3c-.5.4-1.3 0-1.3-.6v-3.9A6.5 6.5 0 0 1 3 18v-8a6.5 6.5 0 0 1 6.5-6.5z"
      />
      <g className="cg-mark__car">
        <path d="M11.9 13.1l1.4-2.6c.28-.5.8-.8 1.36-.8h2.68c.57 0 1.08.3 1.36.8l1.4 2.6" fill="none" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M8.3 16.4c0-1.8 1.4-3.3 3.2-3.4h9c1.8.1 3.2 1.6 3.2 3.4v1.3c0 .6-.5 1-1 1H9.3c-.6 0-1-.4-1-1z" stroke="none" />
        <rect x="9.3" y="18.3" width="2.9" height="2.1" rx=".7" stroke="none" />
        <rect x="19.8" y="18.3" width="2.9" height="2.1" rx=".7" stroke="none" />
      </g>
      <g className="cg-mark__lamps">
        <path d="M10.1 15.1l3 .55v1.05l-3-.35z" />
        <path d="M21.9 15.1l-3 .55v1.05l3-.35z" />
        <rect x="14.3" y="16.7" width="3.4" height=".9" rx=".45" />
      </g>
    </svg>
  );
}

function Rich({ text }: { text: string }) {
  return <>{text.split("**").map((part, index) => (index % 2 === 1 ? <strong key={index}>{part}</strong> : part))}</>;
}

function CarCard({ id, c, lang, onOpen }: { id: string; c: Copy; lang: Lang; onOpen: (id: string) => void }) {
  const car = carById(id);
  const slug = useStore((s) => s.paint[id]);
  if (!car) return null;
  return (
    <div className="cg-car">
      <button type="button" className="cg-car__shot" onClick={() => onOpen(id)} aria-label={`${c.car.studio}: ${car.marque} ${car.model}`}>
        <Still id={id} small alt={`${car.marque} ${car.model}, ${paintBySlug(id, slug).name}`} />
        <span className="cg-car__hall">
          {c.hall.word} {hallOf(car).numeral}
        </span>
      </button>
      <div className="cg-car__body">
        <p className="cg-car__marque">{car.marque}</p>
        <p className="cg-car__model">{car.model}</p>
        <p className="cg-car__price">{fmtPrice(car.price, lang)}</p>
        <Chips id={id} c={c} size="sm" />
      </div>
    </div>
  );
}

function Bubble({ reply, last, onAction, onChip, onOpen }: { reply: Reply; last: boolean; onAction: (action: Action) => void; onChip: (text: string) => void; onOpen: (id: string) => void }) {
  const c = COPY[reply.lang];
  return (
    <div className="cg-msg cg-msg--bot">
      <div className="cg-bubble">
        {reply.text.map((line, index) => (
          <p key={index}>
            <Rich text={line} />
          </p>
        ))}
        {reply.ai && <p className="cg-bubble__ai">{c.concierge.ai}</p>}
      </div>
      {reply.table && (
        <div className="cg-table" style={{ "--cols": reply.table.head.length } as React.CSSProperties}>
          <div className="cg-table__row cg-table__row--head">
            <span />
            {reply.table.head.map((name) => (
              <b key={name}>{name}</b>
            ))}
          </div>
          {reply.table.rows.map((row) => (
            <div className="cg-table__row" key={row.label}>
              <span>{row.label}</span>
              {row.cells.map((cell, index) => (
                <i key={index} data-best={row.best.includes(index) ? "" : undefined}>
                  {cell}
                </i>
              ))}
            </div>
          ))}
        </div>
      )}
      {reply.cars && reply.cars.length > 0 && (
        <div className="cg-cars" data-many={reply.cars.length > 1 ? "1" : undefined}>
          {reply.cars.map((id) => (
            <CarCard id={id} c={c} lang={reply.lang} onOpen={onOpen} key={id} />
          ))}
        </div>
      )}
      {reply.actions && reply.actions.length > 0 && (
        <div className="cg-actions">
          {reply.actions.map((action, index) =>
            action.kind === "link" ? (
              <a className="cg-action" key={index} href={action.href.startsWith("/") ? `${BASE}${action.href}` : action.href} target={action.href.startsWith("/") ? undefined : "_blank"} rel={action.href.startsWith("/") ? undefined : "noopener noreferrer"}>
                {action.label} <i aria-hidden="true">↗</i>
              </a>
            ) : (
              <button type="button" className="cg-action" key={index} onClick={() => onAction(action)}>
                {action.label} <i aria-hidden="true">→</i>
              </button>
            ),
          )}
        </div>
      )}
      {last && reply.chips && reply.chips.length > 0 && (
        <div className="cg-chips">
          {reply.chips.map((text) => (
            <button type="button" key={text} onClick={() => onChip(text)}>
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Concierge({ lang, c }: { lang: Lang; c: Copy }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [teaser, setTeaser] = useState(false);
  const [slim, setSlim] = useState(false);
  const [lift, setLift] = useState<number | null>(null);
  const studio = useStore((s) => s.studio);
  const ctx = useRef<Ctx>(EMPTY);
  const seq = useRef(0);
  const ready = useRef(false);
  const timer = useRef<number | null>(null);
  const asking = useRef<AbortController | null>(null);
  const log = useRef<Msg[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const launch = useRef<HTMLButtonElement>(null);

  // Percakapan bertahan selama tab ini terbuka.
  useEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as { msgs: Msg[]; ctx: Ctx } | null;
      if (saved && Array.isArray(saved.msgs) && saved.msgs.length > 0) {
        seq.current = Math.max(...saved.msgs.map((msg) => msg.id)) + 1;
        ctx.current = saved.ctx ?? EMPTY;
        setMsgs(saved.msgs);
      }
    } catch {
      /* penyimpanan tidak tersedia */
    }
    ready.current = true;
  }, []);

  useEffect(() => {
    log.current = msgs;
    if (!ready.current) return;
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify({ msgs: msgs.slice(-MAX_KEEP), ctx: ctx.current }));
    } catch {
      /* penyimpanan penuh atau dimatikan */
    }
  }, [msgs]);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const show = useCallback(() => {
    setOpen(true);
    setTeaser(false);
    try {
      window.sessionStorage.setItem(TEASED, "1");
    } catch {
      /* abaikan */
    }
    setMsgs((old) => (old.length > 0 ? old : [{ id: seq.current++, from: "bot", reply: welcome(lang) }]));
  }, [lang]);

  const hide = useCallback((refocus = true) => {
    setOpen(false);
    // Tombolnya baru terlihat lagi setelah jendela menutup, jadi fokus menunggu satu bingkai.
    if (refocus) window.requestAnimationFrame(() => launch.current?.focus({ preventScroll: true }));
  }, []);

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim().slice(0, MAX_INPUT);
      if (!text || timer.current !== null || asking.current !== null) return;
      const out = answer(text, lang, ctx.current);
      const turns = turnsOf(log.current.slice(-5), text);
      setMsgs((old) => [...old, { id: seq.current++, from: "user", text }]);
      setDraft("");
      setTyping(true);
      const say = (reply: Reply) => {
        ctx.current = out.ctx;
        if (reply.apply) setPaint(reply.apply.car, reply.apply.paint);
        setTyping(false);
        setMsgs((old) => [...old, { id: seq.current++, from: "bot", reply }]);
      };
      // Yang tidak terjawab dari data galeri diteruskan ke layanan AI; bila gagal, jawaban lokal yang tampil.
      if ((out.reply.fallback || out.reply.guess) && AI_URL) {
        const control = new AbortController();
        asking.current = control;
        void askAi(AI_URL, out.reply.lang, turns, control.signal).then((lines) => {
          if (asking.current !== control) return;
          asking.current = null;
          // Kartu mobil dan tombol dari jawaban lokal tetap ikut; hanya teksnya yang diganti.
          say(lines ? { ...out.reply, text: lines, ai: true, fallback: undefined, guess: undefined } : out.reply);
        });
        return;
      }
      const wait = 380 + Math.min(520, out.reply.text.join(" ").length * 2);
      timer.current = window.setTimeout(() => {
        timer.current = null;
        say(out.reply);
      }, wait);
    },
    [lang],
  );

  const reset = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    asking.current?.abort();
    asking.current = null;
    ctx.current = EMPTY;
    setTyping(false);
    setMsgs([{ id: seq.current++, from: "bot", reply: welcome(lang) }]);
    field.current?.focus({ preventScroll: true });
  }, [lang]);

  const openCar = useCallback(
    (id: string) => {
      hide(false);
      openStudio(id);
    },
    [hide],
  );

  const run = useCallback(
    (action: Action) => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Concierge menepi setelah mengantar, supaya bagian yang dituju terlihat utuh.
      const go = (hash: string) => {
        hide(false);
        goToHash(hash, reduced);
      };
      if (action.kind === "studio") {
        if (action.paint) setPaint(action.car, action.paint);
        openCar(action.car);
      } else if (action.kind === "compare") {
        setCompare(action.cars);
        go("#bandingkan");
      } else if (action.kind === "finance") {
        setFinanceCar(action.car);
        setFinancePlan(action.dp, action.tenor);
        go("#simulasi");
      } else if (action.kind === "visit") {
        action.cars.forEach(addVisitCar);
        go("#kunjungan");
      } else if (action.kind === "goto") {
        go(action.hash);
      }
    },
    [hide, openCar],
  );

  // Studio menutupi seluruh layar, jadi jendela ini ikut menepi.
  useEffect(() => {
    if (studio) setOpen(false);
  }, [studio]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !getState().studio) hide();
    };
    window.addEventListener("keydown", onKey);
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) field.current?.focus({ preventScroll: true });
    return () => window.removeEventListener("keydown", onKey);
  }, [open, hide]);

  // Papan ketik ponsel menutupi bagian bawah layar; jendela ikut naik bersama area yang terlihat.
  useEffect(() => {
    const view = window.visualViewport;
    const el = panel.current;
    if (!open || !view || !el) return;
    const fit = () => {
      el.style.setProperty("--cg-kb", `${Math.max(0, window.innerHeight - view.height - view.offsetTop)}px`);
      el.style.setProperty("--cg-vh", `${view.height}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, [open]);

  useEffect(() => {
    const el = list.current;
    if (!el || !open) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Jawaban panjang dibaca dari atas: pertanyaan terakhir ditahan di tepi atas daftar.
    const asked = el.querySelectorAll<HTMLElement>(".cg-msg--user");
    const anchor = asked.length > 0 ? asked[asked.length - 1].offsetTop - el.offsetTop - 10 : 0;
    const bottom = el.scrollHeight - el.clientHeight;
    el.scrollTo({ top: Math.max(0, Math.min(bottom, anchor)), behavior: reduced ? "auto" : "smooth" });
  }, [msgs, typing, open]);

  // Sapaan singkat sekali per kunjungan, dan label yang mengecil di layar sempit.
  useEffect(() => {
    let teased = false;
    try {
      teased = window.sessionStorage.getItem(TEASED) === "1";
    } catch {
      /* abaikan */
    }
    const shrink = window.setTimeout(() => setSlim(true), 7000);
    const hello = teased ? null : window.setTimeout(() => setTeaser(true), 6000);
    const bye = teased ? null : window.setTimeout(() => setTeaser(false), 20000);
    return () => {
      window.clearTimeout(shrink);
      if (hello !== null) window.clearTimeout(hello);
      if (bye !== null) window.clearTimeout(bye);
    };
  }, []);

  // Di layar tegak, bagian bawah film dipakai teks dan tombol; tombol concierge naik supaya tidak menutupinya.
  useEffect(() => {
    const portrait = window.matchMedia("(max-aspect-ratio: 9/10)");
    let frame = 0;
    const measure = () => {
      frame = 0;
      const film = document.querySelector<HTMLElement>(".film");
      const stage = film?.querySelector<HTMLElement>(".stage");
      if (!film || !stage || !portrait.matches) return setLift(null);
      const rect = film.getBoundingClientRect();
      const span = film.offsetHeight - stage.offsetHeight;
      const stops = Number(getComputedStyle(film).getPropertyValue("--stops")) || 0;
      const top = parseFloat(stage.style.getPropertyValue("--top")) || window.innerHeight * 0.56;
      if (span <= 0 || stops <= 0) return setLift(null);
      const u = (-rect.top / span) * stops;
      const inside = rect.top <= 1 && rect.bottom >= stage.offsetHeight - 1;
      // Pembuka: di atas baris angka. Pelat mobil: di tepi bawah foto. Penutup: sudut biasa.
      if (!inside || u >= stops - 0.45) setLift(null);
      else if (u <= 0.55) setLift(100);
      else setLift(Math.round(window.innerHeight - top + 6));
    };
    const queue = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    measure();
    // Film baru menata panggungnya sesaat setelah halaman tampil.
    const settle = window.setTimeout(measure, 900);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      window.clearTimeout(settle);
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, []);

  const lastBot = [...msgs].reverse().find((msg) => msg.from === "bot")?.id;

  return (
    <>
      <div className="cg-dock" data-open={open ? "1" : "0"} data-hide={studio ? "1" : "0"} style={lift !== null ? ({ "--cg-lift": `${lift}px` } as React.CSSProperties) : undefined} data-lift={lift !== null ? "1" : "0"}>
        <div className="cg-teaser" data-on={teaser && !open ? "1" : "0"} inert={!(teaser && !open)}>
          <button type="button" className="cg-teaser__text" onClick={show}>
            {c.concierge.teaser}
          </button>
          <button
            type="button"
            className="cg-teaser__x"
            aria-label={c.concierge.teaserClose}
            onClick={() => {
              setTeaser(false);
              try {
                window.sessionStorage.setItem(TEASED, "1");
              } catch {
                /* abaikan */
              }
            }}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <button type="button" ref={launch} className="cg-launch" data-slim={slim ? "1" : "0"} aria-label={c.concierge.openLabel} aria-expanded={open} aria-controls="concierge" onClick={show}>
          <ChatMark size={30} />
          <span className="cg-launch__label">{c.concierge.open}</span>
          <i className="cg-launch__dot" aria-hidden="true" />
        </button>
      </div>

      <section className="cg" id="concierge" ref={panel} role="dialog" aria-label={c.concierge.title} data-open={open ? "1" : "0"} inert={!open}>
        <header className="cg__head">
          <span className="cg__avatar" aria-hidden="true">
            <Mark size={22} />
          </span>
          <div className="cg__who">
            <p className="cg__title">{c.concierge.title}</p>
            <p className="cg__status">
              <i aria-hidden="true" />
              {c.concierge.status}
            </p>
          </div>
          <button type="button" className="cg__tool" onClick={reset} aria-label={c.concierge.reset} title={c.concierge.reset}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v3.7h3.7" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button type="button" className="cg__tool" onClick={() => hide()} aria-label={c.concierge.close} title={c.concierge.close}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="cg__list" ref={list} role="log" aria-live="polite" aria-label={c.concierge.log} tabIndex={0}>
          {msgs.map((msg) =>
            msg.from === "user" ? (
              <div className="cg-msg cg-msg--user" key={msg.id}>
                <div className="cg-bubble">
                  <span className="sr-only">{c.concierge.you}: </span>
                  {msg.text}
                </div>
              </div>
            ) : (
              <Bubble reply={msg.reply} last={msg.id === lastBot && !typing} onAction={run} onChip={send} onOpen={openCar} key={msg.id} />
            ),
          )}
          {typing && (
            <div className="cg-msg cg-msg--bot">
              <div className="cg-bubble cg-bubble--typing" role="status" aria-label={c.concierge.typing}>
                <i />
                <i />
                <i />
              </div>
            </div>
          )}
        </div>

        <form
          className="cg__form"
          onSubmit={(event) => {
            event.preventDefault();
            send(draft);
          }}
        >
          <input ref={field} type="text" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={c.concierge.placeholder} aria-label={c.concierge.placeholder} maxLength={MAX_INPUT} autoComplete="off" enterKeyHint="send" />
          <button type="submit" aria-label={c.concierge.send} disabled={draft.trim() === "" || typing}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M5 12h13M12.5 6.5L18 12l-5.500 5.500" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </form>
        <p className="cg__note">{AI_URL ? c.concierge.noteAi : c.concierge.note}</p>
      </section>
    </>
  );
}
