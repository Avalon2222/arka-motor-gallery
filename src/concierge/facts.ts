import { CARS, HALLS, hallOf, paintsOf, type Car } from "../content/cars.ts";
import { COPY } from "../content/copy.ts";
import { site } from "../content/site.ts";
import { DP_MAX, DP_MIN, FLAT_RATE, TENORS, simulate } from "../lib/finance.ts";
import { fmtPrice, fmtShort } from "../lib/format.ts";
import { DEFAULT_DP, DEFAULT_TENOR } from "./brain.ts";

/** Baris pertama lembar fakta. Layanan AI memeriksanya sebelum memakai isinya. */
export const FACTS_HEADER = "ARKA MOTOR GALLERY · CONCIERGE FACTS";

function carLines(car: Car): string[] {
  const hall = hallOf(car);
  const zero = car.zero100 === null ? "not published by the maker" : `${car.zeroApprox ? "about " : ""}${car.zero100} s`;
  const top = `${car.vmaxNote === "over" ? "over " : ""}${car.vmax} km/h${car.vmaxNote === "limited" ? " (limited)" : ""}`;
  const terrain = car.wading ? ` Wading depth ${car.wading} mm, ground clearance ${car.clearance} mm.` : "";
  const plan = simulate(car.price * 1e9, DEFAULT_DP, DEFAULT_TENOR);
  const paints = paintsOf(car.id).map((paint, index) => (index === 0 ? `${paint.name} (default)` : paint.name));
  return [
    `[${car.id}] ${car.marque} ${car.model} · Hall ${hall.numeral} ${hall.name.en} · ${fmtPrice(car.price, "en")} (illustrative)`,
    `  ${car.tagline.en} Made in ${car.origin.en}.`,
    `  Engine: ${car.engine.en}. Power ${car.power} ${car.powerUnit}, torque ${car.torque} Nm, 0-100 km/h ${zero}, top speed ${top}.`,
    `  Gearbox: ${car.gearbox.en}. Drive: ${car.drive.en} (${car.driveShort}). Seats: ${car.seats.en}. Length ${car.length} mm, width ${car.width} mm, height ${car.height} mm, wheelbase ${car.wheelbase} mm.${terrain}`,
    `  Also: ${[...car.facts.map((fact) => `${fact.label.en} ${fact.value.en}`), ...car.features.map((feature) => feature.en)].join("; ")}.`,
    `  Paints: ${paints.join(", ")}.`,
    `  Instalment example: ${DEFAULT_DP}% down over ${DEFAULT_TENOR} months is about ${fmtShort(plan.monthly, "en")} a month.`,
  ];
}

/**
 * Lembar fakta galeri dalam teks polos, disusun dari data yang sama dengan halaman.
 * Dipakai layanan AI concierge sebagai satu-satunya sumber jawabannya.
 */
export function factSheet(): string {
  const c = COPY.en;
  const lines = [
    FACTS_HEADER,
    `${site.name} is a concept website made by ${site.maker.name} (${site.maker.url}). The gallery is fictional and is not an authorised dealer of any brand.`,
    "Nothing is really sold here: there are no real payments, test drives, stock or deliveries, and the booking form only creates a ticket in the visitor's browser. Prices are illustrative, in Indonesian rupiah (IDR).",
    `Place: a glass pavilion in the ${site.area.en} (fictional address). Opening hours: ${site.hours.en}.`,
    "The site: a scroll film through the gallery, a catalogue, a comparison table for up to three cars, a finance simulator and a private viewing ticket. Every car can be repainted live in six colours and opened full screen in the studio. Every car can be turned from its nose round to the tail by dragging it left or right, in the film and in the studio.",
    "",
    "HOW TO USE THESE FACTS",
    "- Anything not written here is unknown. When asked about a feature, option, figure or service that is not listed, say that the gallery's data does not mention it. Never say that a car has it, and never say that a car lacks it.",
    "- Do not add claims about fuel consumption, running costs, insurance, reliability, comfort, safety ratings or resale value. None of them are in this sheet.",
    "- A recommendation rests only on listed facts such as seats, power, size, drive, wading depth and price, and names the facts it rests on.",
    "",
    "HALLS",
    ...HALLS.map((hall) => `Hall ${hall.numeral} ${hall.name.en} (${hall.time.en}): ${hall.line.en} Cars: ${hall.cars.map((id) => CARS.find((car) => car.id === id)!).map((car) => `${car.marque} ${car.model}`).join(", ")}.`),
    "",
    "CARS",
    ...CARS.flatMap(carLines),
    "",
    "FINANCE SIMULATOR",
    `Down payment from ${DP_MIN}% to ${DP_MAX}%. Terms and flat yearly rates: ${TENORS.map((tenor) => `${tenor} months at ${FLAT_RATE[tenor]}%`).join(", ")}.`,
    "Monthly payment = (financed amount + financed amount x yearly rate x years) / months. It is an illustration, not an offer from a lender, and excludes insurance, administration fees and annual tax.",
    "",
    "SERVICES (as presented on the concept site)",
    ...c.services.items.map((item) => `- ${item.title}: ${item.body}`),
    "",
    "FAQ",
    ...c.faq.items.map((item) => `Q: ${item.q} A: ${item.a}`),
  ];
  return `${lines.join("\n")}\n`;
}
