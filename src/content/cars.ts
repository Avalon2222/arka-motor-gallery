import type { T } from "./site.ts";
import paintData from "./paint.json" with { type: "json" };

export type HallId = "sport" | "jelajah" | "keluarga";

export interface Paint {
  slug: string;
  name: string;
  /** null untuk warna asli render (ditampilkan apa adanya). */
  hex: string | null;
  source: boolean;
  finish: "gloss" | "matte";
  lift: number;
  neutral: number;
  gloss: number;
}

export interface PaintMeta {
  w: number;
  h: number;
  mw: number;
  mh: number;
  a: number;
  k: number;
  box: [number, number, number, number];
  mbox: [number, number, number, number];
  paints?: Paint[];
}

export const PAINT = paintData as unknown as Record<string, PaintMeta>;

export interface Fact {
  label: T;
  value: T;
}

export interface Car {
  id: string;
  hall: HallId;
  marque: string;
  model: string;
  origin: T;
  tagline: T;
  story: T;
  engine: T;
  power: number;
  /** Satuan tenaga seperti yang dipakai pabrikannya. */
  powerUnit: "cv" | "CV" | "PS" | "hp";
  torque: number;
  /** Detik, null bila pabrikan tidak merilis angkanya. */
  zero100: number | null;
  zeroApprox?: boolean;
  vmax: number;
  vmaxNote?: "over" | "limited";
  gearbox: T;
  drive: T;
  driveShort: "RWD" | "AWD" | "4WD";
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  seats: T;
  seatsMax: number;
  /** Khusus hall Jelajah. */
  wading?: number;
  clearance?: number;
  facts: Fact[];
  features: T[];
  /** Harga ilustrasi, dalam miliar rupiah. */
  price: number;
  /** Warna aksen kartu (bukan warna cat). */
  swatchHex: string;
}

export interface Hall {
  id: HallId;
  numeral: "I" | "II" | "III";
  name: T;
  line: T;
  time: T;
  material: T;
  cars: string[];
}

export const HALLS: Hall[] = [
  {
    id: "sport",
    numeral: "I",
    name: { id: "Sport", en: "Sport" },
    line: { id: "Tiga cara berbeda untuk menaklukkan angin.", en: "Three different ways to outrun the wind." },
    time: { id: "10.40 · cahaya pagi", en: "10:40 · morning light" },
    material: { id: "Travertine dan kolam pantul", en: "Travertine and a reflecting pool" },
    cars: ["ferrari-296-gtb", "lamborghini-revuelto", "mclaren-750s"],
  },
  {
    id: "jelajah",
    numeral: "II",
    name: { id: "Jelajah", en: "Terrain" },
    line: { id: "Dibangun untuk jalan yang belum ada.", en: "Built for roads that do not exist yet." },
    time: { id: "13.15 · matahari tinggi", en: "13:15 · high sun" },
    material: { id: "Batu belah dan taman kering", en: "Split stone and a dry garden" },
    cars: ["mercedes-amg-g-63", "land-rover-defender-110", "jeep-wrangler-rubicon"],
  },
  {
    id: "keluarga",
    numeral: "III",
    name: { id: "Keluarga", en: "Family" },
    line: { id: "Kelas utama, untuk semua kursi.", en: "First class, in every seat." },
    time: { id: "16.50 · menjelang senja", en: "16:50 · golden hour" },
    material: { id: "Kayu kenari dan batu hangat", en: "Walnut and warm stone" },
    cars: ["range-rover-sv", "cadillac-escalade-v", "toyota-land-cruiser-300"],
  },
];

export const CARS: Car[] = [
  {
    id: "ferrari-296-gtb",
    hall: "sport",
    marque: "Ferrari",
    model: "296 GTB",
    origin: { id: "Maranello, Italia", en: "Maranello, Italy" },
    tagline: { id: "V6 hibrida yang bernyanyi seperti V12 kecil.", en: "A hybrid V6 that sings like a little V12." },
    story: {
      id: "Mesin V6 120° twin-turbo berpadu dengan motor listrik dan mengirim 830 cv ke roda belakang. Ia bisa meluncur senyap sejauh 25 km, lalu berteriak sampai 8.500 rpm.",
      en: "A 120° twin-turbo V6 joins an electric motor to send 830 cv to the rear wheels. It glides in silence for 25 km, then screams all the way to 8,500 rpm.",
    },
    engine: { id: "V6 3,0 L twin-turbo + motor listrik (PHEV)", en: "3.0 L twin-turbo V6 + electric motor (PHEV)" },
    power: 830,
    powerUnit: "cv",
    torque: 740,
    zero100: 2.9,
    vmax: 330,
    vmaxNote: "over",
    gearbox: { id: "Kopling ganda 8 percepatan", en: "8-speed dual-clutch" },
    drive: { id: "Roda belakang", en: "Rear-wheel drive" },
    driveShort: "RWD",
    length: 4565,
    width: 1958,
    height: 1187,
    wheelbase: 2600,
    seats: { id: "2", en: "2" },
    seatsMax: 2,
    facts: [
      { label: { id: "Jarak listrik murni", en: "Electric-only range" }, value: { id: "25 km", en: "25 km" } },
      { label: { id: "Putaran maksimum", en: "Redline" }, value: { id: "8.500 rpm", en: "8,500 rpm" } },
    ],
    features: [
      { id: "Mode eDrive untuk keluar kompleks tanpa suara", en: "eDrive mode for leaving the neighbourhood in silence" },
      { id: "Rem brake-by-wire dengan ABS evo", en: "Brake-by-wire with ABS evo" },
      { id: "Kokpit digital penuh dengan kemudi sentuh", en: "Fully digital cockpit with touch controls on the wheel" },
    ],
    price: 12.5,
    swatchHex: "#f3c300",
  },
  {
    id: "lamborghini-revuelto",
    hall: "sport",
    marque: "Lamborghini",
    model: "Revuelto",
    origin: { id: "Sant'Agata Bolognese, Italia", en: "Sant'Agata Bolognese, Italy" },
    tagline: { id: "V12, tiga motor listrik, nol kompromi.", en: "A V12, three electric motors, zero compromise." },
    story: {
      id: "V12 6,5 liter tanpa turbo berputar hingga 9.500 rpm dan dibantu tiga motor listrik. Totalnya 1.015 CV ke empat roda, dengan pintu yang tetap membuka ke atas.",
      en: "A naturally aspirated 6.5-litre V12 revs to 9,500 rpm with three electric motors beside it. That makes 1,015 CV to all four wheels, and the doors still open upwards.",
    },
    engine: { id: "V12 6,5 L + tiga motor listrik (PHEV)", en: "6.5 L V12 + three electric motors (PHEV)" },
    power: 1015,
    powerUnit: "CV",
    torque: 725,
    zero100: 2.5,
    vmax: 350,
    vmaxNote: "over",
    gearbox: { id: "Kopling ganda 8 percepatan", en: "8-speed dual-clutch" },
    drive: { id: "Empat roda (gandar depan listrik)", en: "All-wheel drive (electric front axle)" },
    driveShort: "AWD",
    length: 4947,
    width: 2033,
    height: 1160,
    wheelbase: 2779,
    seats: { id: "2", en: "2" },
    seatsMax: 2,
    facts: [
      { label: { id: "Putaran maksimum", en: "Redline" }, value: { id: "9.500 rpm", en: "9,500 rpm" } },
      { label: { id: "Torsi mesin V12", en: "V12 engine torque" }, value: { id: "725 Nm", en: "725 Nm" } },
    ],
    features: [
      { id: "Monokok serat karbon generasi baru", en: "New-generation carbon fibre monocoque" },
      { id: "13 mode berkendara, termasuk Città yang senyap", en: "13 drive modes, including the silent Città" },
      { id: "Torque vectoring listrik di gandar depan", en: "Electric torque vectoring on the front axle" },
    ],
    price: 24.9,
    swatchHex: "#6aa51d",
  },
  {
    id: "mclaren-750s",
    hall: "sport",
    marque: "McLaren",
    model: "750S",
    origin: { id: "Woking, Inggris", en: "Woking, England" },
    tagline: { id: "Lebih ringan, lebih tajam, lebih jujur.", en: "Lighter, sharper, more honest." },
    story: {
      id: "V8 twin-turbo 750 PS duduk di dalam sasis serat karbon. Setir hidraulisnya makin langka, dan bobotnya dijaga seperti rahasia dapur.",
      en: "A 750 PS twin-turbo V8 sits in a carbon fibre tub. Its hydraulic steering is a rare thing now, and its weight is guarded like a family recipe.",
    },
    engine: { id: "V8 4,0 L twin-turbo", en: "4.0 L twin-turbo V8" },
    power: 750,
    powerUnit: "PS",
    torque: 800,
    zero100: 2.8,
    vmax: 332,
    gearbox: { id: "SSG 7 percepatan", en: "7-speed SSG" },
    drive: { id: "Roda belakang", en: "Rear-wheel drive" },
    driveShort: "RWD",
    length: 4569,
    width: 1930,
    height: 1196,
    wheelbase: 2670,
    seats: { id: "2", en: "2" },
    seatsMax: 2,
    facts: [
      { label: { id: "Bobot kering teringan", en: "Lightest dry weight" }, value: { id: "1.277 kg", en: "1,277 kg" } },
      { label: { id: "Sasis", en: "Chassis" }, value: { id: "Monocage II serat karbon", en: "Carbon fibre Monocage II" } },
    ],
    features: [
      { id: "Sayap belakang aktif yang juga jadi rem udara", en: "Active rear wing that doubles as an airbrake" },
      { id: "Suspensi hidraulis Proactive Chassis Control III", en: "Hydraulic Proactive Chassis Control III suspension" },
      { id: "Knalpot tengah dari baja tahan karat", en: "Central stainless steel exhaust" },
    ],
    price: 14.8,
    swatchHex: "#f47a12",
  },
  {
    id: "mercedes-amg-g-63",
    hall: "jelajah",
    marque: "Mercedes-AMG",
    model: "G 63",
    origin: { id: "Graz, Austria", en: "Graz, Austria" },
    tagline: { id: "Kotak paling berwibawa di jalan.", en: "The most commanding box on the road." },
    story: {
      id: "V8 biturbo 585 hp, tiga pengunci diferensial, dan bunyi pintu yang tidak dimiliki mobil lain. Lebih dari empat dekade berlalu, bentuknya nyaris tidak berubah.",
      en: "A 585 hp biturbo V8, three locking differentials and a door sound no other car has. More than four decades on, the shape has barely changed.",
    },
    engine: { id: "V8 4,0 L biturbo + mild hybrid 48 V", en: "4.0 L biturbo V8 + 48 V mild hybrid" },
    power: 585,
    powerUnit: "hp",
    torque: 850,
    zero100: 4.4,
    vmax: 220,
    gearbox: { id: "Otomatis 9 percepatan", en: "9-speed automatic" },
    drive: { id: "Empat roda permanen, 3 pengunci diferensial", en: "Permanent all-wheel drive, 3 locking differentials" },
    driveShort: "AWD",
    length: 4873,
    width: 1984,
    height: 1976,
    wheelbase: 2890,
    seats: { id: "5", en: "5" },
    seatsMax: 5,
    wading: 700,
    clearance: 241,
    facts: [
      { label: { id: "Kedalaman arung", en: "Wading depth" }, value: { id: "700 mm", en: "700 mm" } },
      { label: { id: "Jarak ke tanah", en: "Ground clearance" }, value: { id: "241 mm", en: "241 mm" } },
    ],
    features: [
      { id: "Knalpot samping khas AMG", en: "Signature AMG side exhausts" },
      { id: "Rangka tangga dengan suspensi depan independen", en: "Ladder frame with independent front suspension" },
      { id: "Kabin kulit Nappa dengan layar ganda", en: "Nappa leather cabin with twin displays" },
    ],
    price: 9.6,
    swatchHex: "#5c6245",
  },
  {
    id: "land-rover-defender-110",
    hall: "jelajah",
    marque: "Land Rover",
    model: "Defender 110 V8",
    origin: { id: "Nitra, Slowakia", en: "Nitra, Slovakia" },
    tagline: { id: "Penjelajah yang belajar sopan santun.", en: "An explorer that learned its manners." },
    story: {
      id: "V8 supercharged 525 PS di dalam bodi yang sanggup mengarungi air 900 mm. Suspensi udara membuatnya sama tenangnya di jalan tol dan di tanah merah.",
      en: "A 525 PS supercharged V8 in a body that wades through 900 mm of water. Air suspension keeps it just as calm on the motorway as on red clay.",
    },
    engine: { id: "V8 5,0 L supercharged", en: "5.0 L supercharged V8" },
    power: 525,
    powerUnit: "PS",
    torque: 625,
    zero100: 5.4,
    vmax: 240,
    gearbox: { id: "Otomatis 8 percepatan", en: "8-speed automatic" },
    drive: { id: "Empat roda dengan rasio rendah", en: "All-wheel drive with low range" },
    driveShort: "AWD",
    length: 5018,
    width: 2008,
    height: 1967,
    wheelbase: 3022,
    seats: { id: "5", en: "5" },
    seatsMax: 5,
    wading: 900,
    clearance: 291,
    facts: [
      { label: { id: "Kedalaman arung", en: "Wading depth" }, value: { id: "900 mm", en: "900 mm" } },
      { label: { id: "Jarak ke tanah", en: "Ground clearance" }, value: { id: "291 mm", en: "291 mm" } },
    ],
    features: [
      { id: "Terrain Response 2 dengan mode Dynamic khusus V8", en: "Terrain Response 2 with a V8-only Dynamic mode" },
      { id: "Suspensi udara elektronik", en: "Electronic air suspension" },
      { id: "Monokok aluminium D7x", en: "D7x aluminium monocoque" },
    ],
    price: 5.4,
    swatchHex: "#53575a",
  },
  {
    id: "jeep-wrangler-rubicon",
    hall: "jelajah",
    marque: "Jeep",
    model: "Wrangler Rubicon",
    origin: { id: "Toledo, Ohio, Amerika Serikat", en: "Toledo, Ohio, USA" },
    tagline: { id: "Lepas atapnya, lepas pintunya, lalu pergi.", en: "Take the roof off, take the doors off, then go." },
    story: {
      id: "Dua pengunci diferensial, stabilizer depan yang bisa dilepas dari kabin, dan rasio merangkak 4:1. Rubicon adalah Wrangler yang paling serius soal medan.",
      en: "Two locking differentials, a front sway bar that disconnects from the cabin and a 4:1 crawl ratio. The Rubicon is the Wrangler that takes terrain most seriously.",
    },
    engine: { id: "4 silinder 2,0 L turbo", en: "2.0 L turbo four-cylinder" },
    power: 272,
    powerUnit: "hp",
    torque: 400,
    zero100: null,
    vmax: 159,
    gearbox: { id: "Otomatis 8 percepatan", en: "8-speed automatic" },
    drive: { id: "4x4 Rock-Trac, rasio rendah 4:1", en: "Rock-Trac 4x4 with 4:1 low range" },
    driveShort: "4WD",
    length: 4882,
    width: 1894,
    height: 1848,
    wheelbase: 3008,
    seats: { id: "5", en: "5" },
    seatsMax: 5,
    wading: 760,
    clearance: 252,
    facts: [
      { label: { id: "Kedalaman arung", en: "Wading depth" }, value: { id: "760 mm", en: "760 mm" } },
      { label: { id: "Jarak ke tanah", en: "Ground clearance" }, value: { id: "252 mm", en: "252 mm" } },
    ],
    features: [
      { id: "Atap dan pintu bisa dilepas", en: "Removable roof and doors" },
      { id: "Pengunci diferensial depan dan belakang", en: "Front and rear locking differentials" },
      { id: "Stabilizer depan lepas-pasang elektronik", en: "Electronic front sway bar disconnect" },
    ],
    price: 2.39,
    swatchHex: "#1a55c2",
  },
  {
    id: "range-rover-sv",
    hall: "keluarga",
    marque: "Range Rover",
    model: "SV",
    origin: { id: "Solihull, Inggris", en: "Solihull, England" },
    tagline: { id: "Senyap adalah kemewahan paling mahal.", en: "Silence is the most expensive luxury." },
    story: {
      id: "V8 615 PS yang nyaris tidak terdengar, kemudi empat roda, dan kursi belakang yang lebih mirip kabin jet pribadi daripada mobil.",
      en: "A 615 PS V8 you can barely hear, all-wheel steering and rear seats that feel closer to a private jet than a car.",
    },
    engine: { id: "V8 4,4 L twin-turbo mild hybrid", en: "4.4 L twin-turbo mild hybrid V8" },
    power: 615,
    powerUnit: "PS",
    torque: 750,
    zero100: 4.5,
    vmax: 261,
    gearbox: { id: "Otomatis 8 percepatan", en: "8-speed automatic" },
    drive: { id: "Empat roda dengan kemudi roda belakang", en: "All-wheel drive with rear-wheel steering" },
    driveShort: "AWD",
    length: 5052,
    width: 2047,
    height: 1870,
    wheelbase: 2997,
    seats: { id: "5 (opsi 4)", en: "5 (4 optional)" },
    seatsMax: 5,
    facts: [
      { label: { id: "Kemudi", en: "Steering" }, value: { id: "Empat roda", en: "All-wheel steering" } },
      { label: { id: "Suspensi", en: "Suspension" }, value: { id: "Udara elektronik", en: "Electronic air" } },
    ],
    features: [
      { id: "Peredam bising aktif di sandaran kepala", en: "Active noise cancellation in the headrests" },
      { id: "Kursi belakang eksekutif dengan pijat", en: "Executive rear seats with massage" },
      { id: "Pilihan material SV Bespoke", en: "SV Bespoke material choices" },
    ],
    price: 11.8,
    swatchHex: "#eeece4",
  },
  {
    id: "cadillac-escalade-v",
    hall: "keluarga",
    marque: "Cadillac",
    model: "Escalade-V",
    origin: { id: "Arlington, Texas, Amerika Serikat", en: "Arlington, Texas, USA" },
    tagline: { id: "Tujuh kursi, 682 tenaga kuda.", en: "Seven seats, 682 horsepower." },
    story: {
      id: "V8 supercharged 6,2 liter rakitan tangan, layar OLED lengkung, dan tiga baris kursi yang benar-benar nyaman untuk orang dewasa.",
      en: "A hand-built 6.2-litre supercharged V8, a curved OLED display and three rows that genuinely fit adults.",
    },
    engine: { id: "V8 6,2 L supercharged", en: "6.2 L supercharged V8" },
    power: 682,
    powerUnit: "hp",
    torque: 885,
    zero100: 4.6,
    zeroApprox: true,
    vmax: 200,
    vmaxNote: "limited",
    gearbox: { id: "Otomatis 10 percepatan", en: "10-speed automatic" },
    drive: { id: "Empat roda", en: "All-wheel drive" },
    driveShort: "AWD",
    length: 5382,
    width: 2059,
    height: 1948,
    wheelbase: 3071,
    seats: { id: "7", en: "7" },
    seatsMax: 7,
    facts: [
      { label: { id: "Suspensi", en: "Suspension" }, value: { id: "Magnetic Ride + udara", en: "Magnetic Ride + air" } },
      { label: { id: "Baris kursi", en: "Seat rows" }, value: { id: "Tiga baris", en: "Three rows" } },
    ],
    features: [
      { id: "Sistem audio AKG Studio Reference", en: "AKG Studio Reference audio" },
      { id: "Rem Brembo enam piston di depan", en: "Six-piston Brembo front brakes" },
      { id: "Knalpot dengan katup aktif", en: "Exhaust with active valves" },
    ],
    price: 7.9,
    swatchHex: "#09090b",
  },
  {
    id: "toyota-land-cruiser-300",
    hall: "keluarga",
    marque: "Toyota",
    model: "Land Cruiser 300 GR Sport",
    origin: { id: "Toyota City, Jepang", en: "Toyota City, Japan" },
    tagline: { id: "Legenda yang selalu pulang.", en: "The legend that always makes it home." },
    story: {
      id: "V6 diesel twin-turbo dengan torsi 700 Nm, rangka tangga GA-F, dan reputasi tujuh dekade di tempat-tempat yang tidak punya bengkel.",
      en: "A twin-turbo diesel V6 with 700 Nm, the GA-F ladder frame and seven decades of reputation in places that have no workshop.",
    },
    engine: { id: "V6 3,3 L twin-turbo diesel", en: "3.3 L twin-turbo diesel V6" },
    power: 309,
    powerUnit: "PS",
    torque: 700,
    zero100: 7.9,
    zeroApprox: true,
    vmax: 210,
    gearbox: { id: "Otomatis 10 percepatan", en: "10-speed automatic" },
    drive: { id: "4WD penuh waktu, pengunci depan dan belakang", en: "Full-time 4WD, front and rear lockers" },
    driveShort: "4WD",
    length: 4985,
    width: 1980,
    height: 1945,
    wheelbase: 2850,
    seats: { id: "5 atau 7, sesuai varian", en: "5 or 7, by variant" },
    seatsMax: 7,
    facts: [
      { label: { id: "Suspensi", en: "Suspension" }, value: { id: "E-KDSS", en: "E-KDSS" } },
      { label: { id: "Rangka", en: "Frame" }, value: { id: "Tangga GA-F", en: "GA-F ladder frame" } },
    ],
    features: [
      { id: "Stabilizer elektronik E-KDSS", en: "E-KDSS electronic stabilisers" },
      { id: "Multi-Terrain Select dan Crawl Control", en: "Multi-Terrain Select and Crawl Control" },
      { id: "Pengunci diferensial depan dan belakang", en: "Front and rear differential locks" },
    ],
    price: 2.73,
    swatchHex: "#efeee7",
  },
];

export const CAR_IDS = CARS.map((car) => car.id);

export function carById(id: string): Car | undefined {
  return CARS.find((car) => car.id === id);
}

export function hallOf(car: Car): Hall {
  return HALLS.find((hall) => hall.id === car.hall)!;
}

export function paintsOf(id: string): Paint[] {
  return PAINT[id]?.paints ?? [];
}

export function paintBySlug(id: string, slug: string | null | undefined): Paint {
  const list = paintsOf(id);
  return list.find((paint) => paint.slug === slug) ?? list[0];
}

/** Warna titik pilihan cat; cat asli render memakai merah khas tiap merek. */
export function chipHex(paint: Paint): string {
  return paint.hex ?? "#b3121c";
}

export function stillUrl(base: string, id: string, slug: string, small = false): string {
  return `${base}/stills/${id}-${slug}${small ? "-s" : ""}.webp`;
}
