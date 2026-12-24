import type { Copy } from "@/content/copy";
import { BASE, site, type Lang } from "@/content/site";
import { Mark } from "./Header";

export function Services({ c }: { c: Copy }) {
  return (
    <section className="sec sec--paper" id="layanan">
      <div className="wrap">
        <header className="sechead">
          <p className="eyebrow">{c.services.eyebrow}</p>
          <h2>{c.services.title}</h2>
        </header>
        <ul className="services">
          {c.services.items.map((item) => (
            <li key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Faq({ c }: { c: Copy }) {
  return (
    <section className="sec sec--paper sec--paper2 faq" id="tanya">
      <div className="wrap faq__grid">
        <header className="sechead">
          <p className="eyebrow">{c.faq.eyebrow}</p>
          <h2>{c.faq.title}</h2>
        </header>
        <div>
          {c.faq.items.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Footer({ lang, c }: { lang: Lang; c: Copy }) {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot__grid">
          <div className="foot__brand">
            <a className="logo" href="#top" aria-label={site.name}>
              <Mark size={30} />
              <b>ARKA</b>
              <small>
                Motor
                <br />
                Gallery
              </small>
            </a>
            <p>{c.footer.line}</p>
          </div>
          <div className="foot__col">
            <h3>{c.footer.visit}</h3>
            <p>
              {site.area[lang]}
              <small>{c.footer.address}</small>
            </p>
          </div>
          <div className="foot__col">
            <h3>{c.footer.hours}</h3>
            <p>{site.hours[lang]}</p>
          </div>
          <div className="foot__col">
            <h3>{c.footer.explore}</h3>
            <ul>
              <li>
                <a href="#katalog">{c.nav.catalog}</a>
              </li>
              <li>
                <a href="#bandingkan">{c.nav.compare}</a>
              </li>
              <li>
                <a href="#simulasi">{c.nav.finance}</a>
              </li>
              <li>
                <a href="#kunjungan">{c.nav.visit}</a>
              </li>
              <li>
                <a href={`${BASE}${c.otherLangHref}`} hrefLang={c.otherLangShort.toLowerCase()}>
                  {c.otherLang}
                </a>
              </li>
            </ul>
          </div>
        </div>
        <p className="foot__word" aria-hidden="true">
          ARKA
        </p>
        <p className="foot__note">{c.footer.note}</p>
        <div className="foot__end">
          <p>
            {c.footer.made}{" "}
            <a href={site.maker.url} target="_blank" rel="noopener noreferrer">
              {site.maker.name}
            </a>
          </p>
          <a href="#top">{c.footer.top} ↑</a>
        </div>
      </div>
    </footer>
  );
}
