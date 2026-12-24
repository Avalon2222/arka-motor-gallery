import { COPY } from "@/content/copy";
import type { Lang } from "@/content/site";
import { Film } from "@/film/Film";
import { Concierge } from "@/concierge/Concierge";
import { Studio } from "@/studio/Studio";
import { Boot } from "./Boot";
import { Catalog } from "./Catalog";
import { Compare } from "./Compare";
import { Finance } from "./Finance";
import { Header } from "./Header";
import { SmoothNav } from "./SmoothNav";
import { Faq, Footer, Services } from "./Sections";
import { Visit } from "./Visit";

export function Page({ lang }: { lang: Lang }) {
  const c = COPY[lang];
  return (
    <>
      <Boot lang={lang} />
      <Header c={c} />
      <main>
        <Film lang={lang} c={c} />
        <Catalog lang={lang} c={c} />
        <Compare lang={lang} c={c} />
        <Finance lang={lang} c={c} />
        <Visit lang={lang} c={c} />
        <Services c={c} />
        <Faq c={c} />
      </main>
      <Footer lang={lang} c={c} />
      <Studio lang={lang} c={c} />
      <Concierge lang={lang} c={c} />
      <SmoothNav />
    </>
  );
}
