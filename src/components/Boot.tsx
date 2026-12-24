"use client";
import { useEffect } from "react";
import { BASE, type Lang } from "@/content/site";
import { getState, openDossier, setCompare, setPaint, subscribe } from "@/lib/store";
import { buildDeep, parseDeep } from "@/lib/url";

/** Menyambungkan tautan dalam (?mobil=, ?warna=, ?bandingkan=) dengan keadaan halaman. */
export function Boot({ lang }: { lang: Lang }) {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (lang === "id" && params.get("lang") === "en") {
      params.delete("lang");
      const rest = params.toString();
      window.location.replace(`${BASE}/en/${rest ? `?${rest}` : ""}${window.location.hash}`);
      return;
    }
    const deep = parseDeep(window.location.search);
    if (deep.car && deep.paint) setPaint(deep.car, deep.paint);
    if (deep.compare.length > 0) {
      setCompare(deep.compare);
      if (!window.location.hash) document.getElementById("bandingkan")?.scrollIntoView();
    }
    if (deep.car) openDossier(deep.car);

    return subscribe(() => {
      const state = getState();
      const query = buildDeep({ car: state.dossier, paint: state.dossier ? state.paint[state.dossier] : null, compare: state.compare });
      const url = `${window.location.pathname}${query}${window.location.hash}`;
      if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", url);
    });
  }, [lang]);
  return null;
}
