/** Tautan dalam: ?mobil=<id>&warna=<slug> dan ?bandingkan=a,b,c. */
import { CAR_IDS, paintsOf } from "../content/cars.ts";

export interface Deep {
  car: string | null;
  paint: string | null;
  compare: string[];
}

export function parseDeep(search: string): Deep {
  const params = new URLSearchParams(search);
  const car = params.get("mobil") ?? params.get("car");
  const validCar = car && CAR_IDS.includes(car) ? car : null;
  const paint = params.get("warna") ?? params.get("paint");
  const validPaint = validCar && paint && paintsOf(validCar).some((p) => p.slug === paint) ? paint : null;
  const list = (params.get("bandingkan") ?? params.get("compare") ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter((x, i, all) => CAR_IDS.includes(x) && all.indexOf(x) === i)
    .slice(0, 3);
  return { car: validCar, paint: validPaint, compare: list };
}

export function buildDeep(deep: { car?: string | null; paint?: string | null; compare?: string[] }): string {
  const params = new URLSearchParams();
  if (deep.car) {
    params.set("mobil", deep.car);
    if (deep.paint) params.set("warna", deep.paint);
  }
  if (deep.compare && deep.compare.length > 0) params.set("bandingkan", deep.compare.join(","));
  const text = params.toString().replace(/%2C/g, ",");
  return text ? `?${text}` : "";
}
