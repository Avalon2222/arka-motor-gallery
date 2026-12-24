"use client";
/** Keadaan bersama halaman: warna cat tiap mobil, daftar banding, dan mobil yang sedang dibuka di studio. */
import { useSyncExternalStore } from "react";
import { CARS, CAR_IDS, paintsOf } from "../content/cars.ts";
import { DP_MAX, DP_MIN, TENORS, type Tenor } from "./finance.ts";

export interface State {
  paint: Record<string, string>;
  compare: string[];
  studio: string | null;
  financeCar: string;
  financeDp: number;
  financeTenor: Tenor;
  visitCars: string[];
}

export const MAX_COMPARE = 3;

const initial: State = {
  paint: Object.fromEntries(CARS.map((car) => [car.id, paintsOf(car.id)[0].slug])),
  compare: [],
  studio: null,
  financeCar: CARS[0].id,
  financeDp: 30,
  financeTenor: 48,
  visitCars: [],
};

let state: State = initial;
const listeners = new Set<() => void>();

export function getState(): State {
  return state;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function set(patch: Partial<State>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function useStore<S>(pick: (s: State) => S): S {
  return useSyncExternalStore(
    subscribe,
    () => pick(state),
    () => pick(initial),
  );
}

export function setPaint(id: string, slug: string): void {
  if (!paintsOf(id).some((paint) => paint.slug === slug) || state.paint[id] === slug) return;
  set({ paint: { ...state.paint, [id]: slug } });
}

export function toggleCompare(id: string): boolean {
  if (state.compare.includes(id)) {
    set({ compare: state.compare.filter((x) => x !== id) });
    return true;
  }
  if (state.compare.length >= MAX_COMPARE) return false;
  set({ compare: [...state.compare, id] });
  return true;
}

export function setCompare(ids: string[]): void {
  set({ compare: ids.filter((x, i) => CAR_IDS.includes(x) && ids.indexOf(x) === i).slice(0, MAX_COMPARE) });
}

export function openStudio(id: string | null): void {
  if (id !== null && !CAR_IDS.includes(id)) return;
  set({ studio: id });
}

export function setFinanceCar(id: string): void {
  if (CAR_IDS.includes(id)) set({ financeCar: id });
}

/** Uang muka (persen) dan tenor (bulan) di simulasi. Nilai di luar pilihan diabaikan. */
export function setFinancePlan(dp: number, tenor: number): void {
  const patch: Partial<State> = {};
  if (Number.isFinite(dp)) patch.financeDp = Math.min(Math.max(Math.round(dp / 5) * 5, DP_MIN), DP_MAX);
  if ((TENORS as readonly number[]).includes(tenor)) patch.financeTenor = tenor as Tenor;
  set(patch);
}

export function setVisitCars(ids: string[]): void {
  set({ visitCars: ids.filter((x) => CAR_IDS.includes(x)).slice(0, 3) });
}

export function addVisitCar(id: string): void {
  if (!CAR_IDS.includes(id) || state.visitCars.includes(id)) return;
  set({ visitCars: [...state.visitCars, id].slice(-3) });
}
