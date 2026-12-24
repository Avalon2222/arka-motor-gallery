/** Simulasi pembiayaan dengan bunga flat. Angkanya ilustrasi, bukan penawaran. */

export const TENORS = [12, 24, 36, 48, 60] as const;
export type Tenor = (typeof TENORS)[number];

/** Bunga flat per tahun (persen) untuk tiap tenor. */
export const FLAT_RATE: Record<Tenor, number> = { 12: 3.9, 24: 4.4, 36: 4.9, 48: 5.6, 60: 6.3 };

export const DP_MIN = 20;
export const DP_MAX = 70;

export interface Plan {
  price: number;
  dpPercent: number;
  dp: number;
  principal: number;
  rate: number;
  interest: number;
  monthly: number;
  total: number;
}

export function simulate(price: number, dpPercent: number, tenor: Tenor): Plan {
  const pct = Math.min(Math.max(dpPercent, DP_MIN), DP_MAX);
  const dp = Math.round((price * pct) / 100);
  const principal = price - dp;
  const rate = FLAT_RATE[tenor];
  const interest = Math.round(principal * (rate / 100) * (tenor / 12));
  const monthly = Math.round((principal + interest) / tenor);
  return { price, dpPercent: pct, dp, principal, rate, interest, monthly, total: dp + monthly * tenor };
}
