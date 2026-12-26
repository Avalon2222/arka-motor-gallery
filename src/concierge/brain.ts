/**
 * Otak concierge. Semua jawaban disusun dari data galeri yang sama dengan halaman
 * (mobil, cat, simulasi, layanan), dihitung di peramban tanpa server.
 */
import { CARS, HALLS, carById, hallOf, paintsOf, type Car, type Hall, type HallId, type Paint } from "../content/cars.ts";
import { COPY } from "../content/copy.ts";
import { site, type Lang } from "../content/site.ts";
import spinData from "../content/spin.json" with { type: "json" };
import { BEST_LIGHT } from "../lib/booking.ts";
import { DP_MAX, DP_MIN, FLAT_RATE, TENORS, simulate, type Tenor } from "../lib/finance.ts";
import { fmtNum, fmtPrice, fmtShort } from "../lib/format.ts";
import { compareRows } from "../lib/specs.ts";
import { at, has, near, readBudget, readDp, readTenor, words, type Budget } from "./text.ts";

export type Action =
  | { kind: "studio"; car: string; paint?: string; label: string }
  | { kind: "compare"; cars: string[]; label: string }
  | { kind: "finance"; car: string; dp: number; tenor: Tenor; label: string }
  | { kind: "visit"; cars: string[]; label: string }
  | { kind: "goto"; hash: string; label: string }
  | { kind: "link"; href: string; label: string };

export interface Table {
  head: string[];
  rows: { label: string; cells: string[]; best: number[] }[];
}

export interface Reply {
  lang: Lang;
  /** Paragraf jawaban. Teks di antara ** ditebalkan. */
  text: string[];
  /** Mobil yang ditampilkan sebagai kartu. */
  cars?: string[];
  table?: Table;
  actions?: Action[];
  /** Pertanyaan lanjutan yang bisa diketuk. */
  chips?: string[];
  /** Cat yang langsung dipasang, supaya kartunya ikut berganti warna. */
  apply?: { car: string; paint: string };
  /** Jawaban disusun layanan AI dari lembar fakta galeri, bukan oleh mesin jawaban ini. */
  ai?: boolean;
  /** Pertanyaannya tidak dikenali. */
  fallback?: boolean;
  /** Mobilnya dikenali tetapi isi pertanyaannya tidak, jadi yang dijawab baru gambaran umumnya. */
  guess?: boolean;
}

/** Ingatan percakapan: mobil terakhir yang dibahas. */
export interface Ctx {
  car: string | null;
  cars: string[];
}

export const EMPTY: Ctx = { car: null, cars: [] };

export const DEFAULT_DP = 30;
export const DEFAULT_TENOR: Tenor = 48;

const SPIN = spinData as unknown as Record<string, { arc?: string }>;

/** Nama ringkas untuk tabel dan tombol. */
export const SHORT: Record<string, string> = {
  "ferrari-296-gtb": "296 GTB",
  "lamborghini-revuelto": "Revuelto",
  "mclaren-750s": "750S",
  "mercedes-amg-g-63": "G 63",
  "land-rover-defender-110": "Defender",
  "jeep-wrangler-rubicon": "Wrangler",
  "range-rover-sv": "Range Rover SV",
  "cadillac-escalade-v": "Escalade-V",
  "toyota-land-cruiser-300": "Land Cruiser",
};

/** Sebutan yang dipakai orang untuk tiap mobil. */
export const ALIASES: Record<string, string[]> = {
  "ferrari-296-gtb": ["ferrari", "296 gtb", "296gtb", "296", "gtb"],
  "lamborghini-revuelto": ["lamborghini", "lambo", "revuelto"],
  "mclaren-750s": ["mclaren", "mc laren", "750s", "750 s"],
  "mercedes-amg-g-63": ["g 63", "g63", "g wagon", "gwagon", "g wagen", "g class", "gclass", "g klasse", "gelandewagen", "mercedes", "mercy", "mercedez", "amg"],
  "land-rover-defender-110": ["defender", "land rover", "landrover"],
  "jeep-wrangler-rubicon": ["wrangler", "rubicon", "jeep"],
  "range-rover-sv": ["range rover", "rangerover", "rr sv", "sv"],
  "cadillac-escalade-v": ["escalade", "cadillac", "caddy"],
  "toyota-land-cruiser-300": ["land cruiser", "landcruiser", "lc300", "lc 300", "cruiser", "toyota", "gr sport"],
};

/** Kata tunggal yang cukup khas untuk dimaafkan salah ketiknya. */
const FUZZY: Record<string, string> = {
  ferrari: "ferrari-296-gtb",
  lamborghini: "lamborghini-revuelto",
  revuelto: "lamborghini-revuelto",
  mclaren: "mclaren-750s",
  mercedes: "mercedes-amg-g-63",
  defender: "land-rover-defender-110",
  wrangler: "jeep-wrangler-rubicon",
  rubicon: "jeep-wrangler-rubicon",
  escalade: "cadillac-escalade-v",
  cadillac: "cadillac-escalade-v",
  cruiser: "toyota-land-cruiser-300",
  toyota: "toyota-land-cruiser-300",
};

/** Merek dan model yang sering ditanyakan tetapi tidak dipajang di sini. */
const OTHERS = [
  "porsche", "bmw", "audi", "bentley", "rolls", "royce", "bugatti", "aston", "maserati", "tesla", "lexus", "alphard", "vellfire", "fortuner", "pajero",
  "avanza", "innova", "honda", "civic", "hyundai", "byd", "wuling", "ford", "bronco", "hummer", "mustang", "nissan", "gtr", "supra", "urus", "huracan",
  "aventador", "temerario", "purosangue", "sf90", "roma", "911", "cullinan", "bentayga", "velar", "evoque", "maybach", "hilux", "raptor", "pagani",
  "koenigsegg", "lotus", "corvette", "camaro", "dodge", "chevrolet", "suzuki", "jimny", "daihatsu", "mitsubishi", "mazda", "kia", "volvo", "jaguar",
  "artura", "720s", "765lt", "gls", "x5", "x7", "xpander", "brio", "denza", "zeekr", "lucid", "rivian", "ineos", "grenadier", "patrol", "prado",
] as const;

export type Family = "red" | "yellow" | "blue" | "white" | "green" | "black" | "grey" | "orange" | "purple" | "gold";

const FAMILY_WORDS: Record<Family, string[]> = {
  red: ["merah", "red", "rosso", "maroon", "marun"],
  yellow: ["kuning", "yellow", "giallo"],
  blue: ["biru", "blue", "blu", "navy", "dongker"],
  white: ["putih", "white", "bianco"],
  green: ["hijau", "ijo", "green", "verde", "zaitun"],
  black: ["hitam", "item", "black", "nero"],
  grey: ["abu", "abu abu", "grey", "gray", "silver", "perak"],
  orange: ["oranye", "orange", "jingga", "oren"],
  purple: ["ungu", "purple", "violet", "viola"],
  gold: ["emas", "gold", "krem", "cream", "beige", "coklat", "cokelat", "brown", "bronze", "perunggu", "champagne"],
};

const FAMILY_NAME: Record<Family, { id: string; en: string }> = {
  red: { id: "merah", en: "red" },
  yellow: { id: "kuning", en: "yellow" },
  blue: { id: "biru", en: "blue" },
  white: { id: "putih", en: "white" },
  green: { id: "hijau", en: "green" },
  black: { id: "hitam", en: "black" },
  grey: { id: "abu-abu", en: "grey" },
  orange: { id: "oranye", en: "orange" },
  purple: { id: "ungu", en: "purple" },
  gold: { id: "emas atau cokelat", en: "gold or brown" },
};

/** Keluarga warna sebuah cat, dihitung dari kode warnanya. Cat asli render selalu merah. */
export function familyOf(paint: Paint): Family {
  if (!paint.hex) return "red";
  const n = parseInt(paint.hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  if (l < 0.09) return "black";
  if (s < 0.1) return l > 0.8 ? "white" : "grey";
  if (h >= 20 && h < 52 && s < 0.5) return "gold";
  if (h < 14 || h >= 345) return "red";
  if (h < 38) return "orange";
  if (h < 64) return "yellow";
  if (h < 170) return "green";
  if (h < 262) return "blue";
  return "purple";
}

const GENERIC_PAINT_WORDS = new Set([
  "red", "blue", "white", "black", "green", "grey", "gray", "dark", "mica", "metallic", "pearl", "tricoat", "tintcoat", "bright", "classic", "gold",
  "silver", "yellow", "stone", "high", "seas", "south", "magno",
]);

const say = (lang: Lang, id: string, en: string) => (lang === "id" ? id : en);
const full = (car: Car) => `${car.marque} ${car.model}`;
const short = (car: Car) => SHORT[car.id] ?? car.model;
/** Huruf pertama dikecilkan, kecuali singkatan seperti SSG atau 4WD. */
const low = (text: string) => (/^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text);
const hallLabel = (hall: Hall, lang: Lang) => `Hall ${hall.numeral} ${hall.name[lang]}`;

function listing(items: string[], lang: Lang): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} ${say(lang, "dan", "and")} ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}${say(lang, ", dan ", ", and ")}${items[items.length - 1]}`;
}

/* ---------- kata kunci ---------- */

const K = {
  compare: ["banding*", "compare*", "comparison", "versus", "vs", "bedanya", "beda", "perbedaan", "difference*", "mending", "pilih mana", "which is better", "head to head", "adu", "lawan", "against"],
  finance: ["cicil*", "kredit", "angsur*", "leasing", "dp", "uang muka", "tenor", "instalment*", "installment*", "financ*", "loan", "monthly", "per bulan", "sebulan", "down payment", "bunga", "interest", "tdp", "pembiayaan", "simulasi*", "nyicil"],
  pay: ["bayar*", "pembayaran", "payment*", "pay", "cash", "tunai", "transfer"],
  visit: ["kunjung*", "booking", "book", "reservasi", "reserve", "reservation", "janji*", "appointment", "datang", "mampir", "visit*", "viewing", "test drive", "testdrive", "tes drive", "coba mobil", "nyoba", "lihat langsung", "liat langsung", "see it in person", "ke showroom", "ke galeri", "jadwal*", "schedule"],
  where: ["alamat*", "lokasi*", "dimana", "di mana", "where", "address", "location", "located", "maps", "peta", "directions", "daerah mana", "senopati"],
  hours: ["jam buka", "buka jam", "jam operasional", "jam berapa", "tutup jam", "hari apa", "buka hari", "hours", "opening", "are you open", "open on", "open today", "what time", "closed", "senin", "monday", "libur", "weekend", "akhir pekan", "sabtu", "saturday", "sunday", "kapan buka", "masih buka", "buka ga", "buka gak", "buka nggak", "buka tidak", "jadwal buka", "open now", "sampai jam", "sampai malam", "buka sampai", "jam tutup", "closing time", "close at", "open until", "until what time"],
  contact: ["telepon", "telp", "tlp", "nomor telepon", "nomor hp", "nomor wa", "no telp", "no wa", "no hp", "whatsapp", "wa", "email", "kontak", "contact", "phone", "call", "hubungi", "instagram", "ig", "sosmed"],
  human: ["sales", "cs", "customer service", "admin", "advisor", "penasihat", "staf", "staff", "manusia", "human", "agent", "operator", "marketing", "bicara dengan", "ngomong sama", "talk to", "speak to", "speak with", "orang beneran", "real person"],
  tradein: ["tukar tambah", "trade in", "tradein", "tukar", "trade"],
  delivery: ["kirim*", "pengiriman", "antar*", "diantar", "delivery", "deliver*", "ship*", "luar kota", "luar pulau", "ekspedisi", "towing"],
  papers: ["stnk", "bpkb", "pajak*", "surat*", "plat", "balik nama", "paperwork", "registration", "tax*", "dokumen*", "documents", "legalitas"],
  protect: ["ppf", "coating", "paint protection", "pelindung cat", "perlindungan cat", "ceramic", "keramik"],
  care: ["servis", "service", "perawatan", "maintenance", "bengkel", "workshop", "sparepart", "suku cadang", "spare part", "spare parts", "aftersales", "after sales", "purna jual"],
  warranty: ["garansi", "warranty", "guarantee"],
  insurance: ["asuransi", "insurance"],
  services: ["layanan*", "services", "fasilitas", "facilities"],
  priceReal: ["harga resmi", "official price", "harga asli", "harga beneran", "harga sungguhan", "real price", "harga fiktif"],
  real: ["asli", "beneran", "nyata", "real", "fiktif", "fake", "bohongan", "sungguhan", "legit", "scam", "penipuan", "resmi", "official", "authorized", "authorised", "exist", "exists", "benar benar ada", "konsep", "concept", "demo"],
  maker: ["siapa yang bikin", "siapa yang buat", "siapa yang membuat", "siapa pembuat", "dibuat oleh", "bikin web", "buat web", "bikin website", "buat website", "bikin situs", "jasa web", "jasa website", "adfa", "developer", "who made", "who built", "made by", "built by", "website like this", "site like this", "situs seperti ini", "web kayak gini", "web kaya gini", "web seperti ini", "pesan web", "order web", "agency", "pembuat"],
  images: ["gambar*", "foto*", "image*", "photo*", "render*", "cgi", "visual", "editan", "pictures"],
  accuracy: ["akurat", "accurate", "accuracy", "valid", "sumber", "source", "sources"],
  privacy: ["data saya", "privasi", "privacy", "my data", "disimpan", "dikirim ke mana", "stored", "data pribadi", "personal data"],
  howColour: ["ganti warna", "ubah warna", "pilih warna", "cara ganti", "change colour", "change color", "change the colour", "change the color", "repaint", "cat ulang"],
  rotate: ["putar*", "muter*", "diputar", "360", "rotate*", "rotation", "spin"],
  catalog: ["katalog", "catalog", "catalogue"],
  stock: ["ready", "ready stock", "stok", "stock", "tersedia", "available", "availability", "indent", "inden", "bekas", "second", "seken", "used", "mileage", "kilometer", "kondisi"],
  discount: ["diskon", "discount", "promo", "nego", "negotiable", "nett", "cashback", "potongan", "bisa kurang", "tawar", "best price"],
  list: ["mobil apa", "koleksi*", "collection", "daftar", "list", "semua mobil", "all cars", "all the cars", "which cars", "what cars", "lineup", "line up", "unit apa", "pilihan mobil", "mobilnya apa", "merek apa", "merk apa", "brand apa", "what brands", "brands", "inventory", "lihat mobil", "ada mobil", "do you have", "punya apa", "jual apa", "what do you sell"],
  listLoose: ["apa saja", "apa aja", "ada apa", "what do you have", "punya apa", "show me", "tampilkan", "lihat semua", "see all"],
  recommend: ["rekomendasi*", "recommend*", "saran*", "suggest*", "cocok*", "terbaik", "best", "pilihkan", "bingung", "which should", "which car", "mobil apa yang", "enaknya", "worth it", "favorit", "favourite", "favorite", "help me choose", "bantu pilih"],
  language: ["english", "inggris", "bahasa indonesia", "indonesian", "ganti bahasa", "change language", "switch language", "bahasa lain"],
  identity: ["siapa kamu", "siapa anda", "kamu siapa", "lu siapa", "who are you", "what are you", "nama kamu", "your name", "bot", "robot", "ai", "chatbot", "chatgpt", "asisten", "assistant", "concierge", "bisa apa", "what can you do", "bisa bantu apa", "help", "bantuan", "bisa nanya apa", "what can i ask"],
  greet: ["halo", "hallo", "hai", "hi", "hello", "hey", "helo", "pagi", "siang", "sore", "malam", "assalamualaikum", "assalamu alaikum", "permisi", "misi", "p", "tes", "test", "good morning", "good afternoon", "good evening", "yo", "woi", "oi", "punten", "hola"],
  thanks: ["makasih", "terima kasih", "trims", "thanks", "thank you", "thx", "tengkyu", "tq", "nuhun", "suwun", "mantap", "mantep", "keren", "bagus", "nice", "great", "cool", "oke", "ok", "okay", "sip", "siap", "good", "awesome", "love it", "noted"],
  bye: ["bye", "dadah", "sampai jumpa", "see you", "goodbye", "selamat tinggal", "pamit", "cabut dulu"],
  cue: ["paling", "tercepat", "terkencang", "termurah", "termahal", "terbesar", "terkuat", "terkecil", "terbaik", "terlega", "terluas", "terpanjang", "tertinggi", "terendah", "most", "best", "which", "mana", "fastest", "quickest", "cheapest", "priciest", "biggest", "largest", "strongest", "smallest", "least", "highest", "lowest", "juara", "nomor satu", "ranking", "urutan", "peringkat", "se galeri"],
} as const;

/** Hal yang bisa ditanyakan tentang satu mobil. */
type Attr = "price" | "power" | "torque" | "accel" | "speed" | "engine" | "seats" | "dims" | "terrain" | "colour" | "origin" | "feature" | "spec" | "rotate";

const A: Record<Attr, readonly string[]> = {
  price: ["harga*", "price*", "cost*", "hrg", "banderol", "otr", "how much", "berapa duit", "berapaan", "pricing", "mahal*", "murah*", "expensive", "cheap"],
  power: ["tenaga*", "power", "powerful", "horsepower", "hp", "dk", "tk", "bhp", "daya", "bertenaga"],
  torque: ["torsi*", "torque"],
  accel: ["akselerasi*", "0 100", "acceleration", "0 60", "sprint", "kencang*", "kenceng*", "cepat*", "cepet*", "ngebut", "fast", "quick", "secepat"],
  speed: ["top speed", "kecepatan*", "vmax", "max speed", "maximum speed", "topspeed"],
  engine: ["mesin*", "engine*", "cc", "silinder", "cylinder*", "turbo", "transmisi*", "gearbox", "transmission", "penggerak", "drivetrain", "awd", "rwd", "4wd", "persneling", "hybrid", "hibrida", "listrik", "electric", "diesel", "bensin", "petrol"],
  seats: ["kursi*", "seat*", "seater", "penumpang*", "passenger*", "muat*", "berapa orang", "how many people", "tempat duduk", "baris"],
  dims: ["dimensi*", "ukuran*", "panjang*", "lebar*", "tinggi", "tingginya", "dimension*", "size", "length", "width", "height", "wheelbase", "sumbu roda", "garasi", "garage"],
  terrain: ["arung*", "wading", "banjir", "ground clearance", "jarak ke tanah", "clearance", "offroad", "off road", "medan*", "lumpur", "flood*"],
  colour: ["warna*", "color*", "colour*", "paint*", "kelir", "cat", "catnya"],
  origin: ["buatan", "dirakit", "asal*", "made in", "built in", "negara", "pabrik*", "origin", "dari mana"],
  feature: ["fitur*", "feature*", "kelebihan*", "keunggulan*", "kabin", "cabin", "interior", "teknologi", "technology", "istimewa", "special"],
  spec: ["spek*", "spesifikasi*", "spec*", "detail*"],
  rotate: K.rotate,
};

const ATTR_ORDER: Attr[] = ["price", "power", "torque", "accel", "speed", "engine", "seats", "dims", "terrain", "origin", "feature", "rotate", "spec", "colour"];

type Metric = "accel" | "vmax" | "power" | "torque" | "cheap" | "dear" | "wading" | "seats" | "big" | "small";

function metricOf(w: string): Metric | null {
  if (has(w, A.speed)) return "vmax";
  if (has(w, [...A.accel, "tercepat", "terkencang", "fastest", "quickest", "faster", "quicker"])) return "accel";
  if (has(w, A.torque)) return "torque";
  if (has(w, [...A.power, "kuat", "terkuat", "strongest", "strong", "galak", "buas"])) return "power";
  if (has(w, ["murah*", "termurah", "terjangkau", "cheap*", "affordable", "least expensive", "hemat", "ekonomis", "lowest price", "terendah"])) return "cheap";
  if (has(w, ["mahal*", "termahal", "expensive", "priciest", "pricey", "flagship", "tertinggi"])) return "dear";
  if (has(w, ["arung*", "wading", "banjir", "flood*", "genangan"])) return "wading";
  if (has(w, [...A.seats, "lega", "luas", "roomy", "spacious", "terlega", "terluas"])) return "seats";
  if (has(w, ["besar*", "terbesar", "gede", "panjang*", "terpanjang", "biggest", "largest", "longest", "big", "bongsor"])) return "big";
  if (has(w, ["kecil*", "terkecil", "pendek", "smallest", "shortest", "compact", "ringkas", "mungil"])) return "small";
  return null;
}

type Need = "seven" | "family" | "flood" | "offroad" | "speed" | "daily" | "luxury" | "electric" | "diesel";

const NEED: Record<Need, readonly string[]> = {
  seven: ["7 penumpang", "7 kursi", "7 seater", "7 seat", "7 seats", "tujuh", "seven", "7 orang", "3 baris", "tiga baris", "three row", "three rows", "third row", "7 passenger", "7 passengers", "7 people"],
  family: ["keluarga*", "anak*", "family", "families", "kids", "children", "istri", "mertua", "orang tua", "rombongan", "mudik", "wife", "parents", "bayi", "baby"],
  flood: ["banjir", "flood*", "genangan"],
  offroad: ["offroad", "off road", "offroader", "adventure", "petualang*", "gunung", "hutan", "touring", "lumpur", "medan*", "jelajah", "terrain", "camping", "kemah", "overland*", "4x4", "trail", "rough", "mud", "mountain*", "pantai", "beach", "tangguh", "gagah", "rugged", "tough"],
  speed: ["sirkuit", "track", "trackday", "sport", "sporty", "sports", "supercar*", "hypercar", "balap*", "race", "racing", "speed", "adrenalin*", "kebut", "kencang*", "kenceng*", "ngebut", "fast"],
  daily: ["harian", "daily", "kantor", "macet", "commute", "commuting", "city", "kota", "sehari hari", "everyday", "ngantor", "office"],
  luxury: ["mewah", "luxury", "luxurious", "gengsi", "nyaman", "comfort*", "sopir", "supir", "chauffeur", "vip", "bos", "boss", "eksekutif", "executive", "prestige", "elegan", "elegant", "senyap", "quiet"],
  electric: ["hybrid", "hibrida", "listrik", "electric", "ev", "phev", "plug in", "ramah lingkungan", "eco"],
  diesel: ["diesel", "solar"],
};

const HALL_WORDS: Record<HallId, readonly string[]> = {
  sport: ["sport", "sporty", "sports", "supercar*", "sportscar", "hall 1", "hall i", "hall satu", "mobil balap"],
  jelajah: ["jelajah", "terrain", "offroad", "off road", "offroader", "4x4", "hall 2", "hall ii", "hall dua", "penjelajah", "off roader", "off roaders", "offroaders", "mobil jeep", "jeep jeep", "jenis jeep", "semua jeep", "jeepnya apa", "jeep apa"],
  keluarga: ["keluarga", "family", "suv", "suvs", "hall 3", "hall iii", "hall tiga"],
};

/* ---------- membaca pertanyaan ---------- */

const EN_MARKS = ["the", "what", "which", "how", "is", "are", "do", "does", "can", "you", "your", "i", "me", "my", "price", "much", "for", "with", "please", "show", "have", "want", "need", "about", "tell", "would", "there", "any", "fastest", "cheapest", "colours", "colors", "book", "visit", "where", "when", "who", "family", "compare", "and", "or", "of", "it", "in"];
const ID_MARKS = ["yang", "apa", "berapa", "mana", "ada", "saya", "aku", "gw", "gue", "lu", "kamu", "anda", "dong", "ya", "nih", "ga", "gak", "nggak", "tidak", "bisa", "mau", "untuk", "buat", "dengan", "sama", "dan", "atau", "ini", "itu", "harga", "warna", "mobil", "paling", "gimana", "bagaimana", "kalau", "kalo", "minta", "tolong", "lihat", "dari", "ke", "di", "cicilan", "kunjungan", "bandingkan", "keluarga", "halo", "hai", "makasih"];

/** Bahasa pertanyaan; bila tidak jelas, ikut bahasa halaman. */
export function guessLang(text: string, page: Lang): Lang {
  const tokens = words(text).trim().split(" ");
  let en = 0;
  let id = 0;
  for (const token of tokens) {
    if (EN_MARKS.includes(token)) en++;
    if (ID_MARKS.includes(token) || /(nya|kah)$/.test(token)) id++;
  }
  if (en > id) return "en";
  if (id > en) return "id";
  return page;
}

function findCars(w: string): Car[] {
  const hits: { id: string; pos: number }[] = [];
  const put = (id: string, pos: number) => {
    const old = hits.find((hit) => hit.id === id);
    if (!old) hits.push({ id, pos });
    else if (pos < old.pos) old.pos = pos;
  };
  for (const car of CARS) {
    for (const alias of ALIASES[car.id] ?? []) {
      const pos = at(w, alias);
      if (pos >= 0) put(car.id, pos);
    }
  }
  const names = Object.keys(FUZZY);
  let cursor = 0;
  for (const token of w.trim().split(" ")) {
    const pos = w.indexOf(` ${token} `, cursor);
    cursor = Math.max(cursor, pos);
    if (names.includes(token)) continue;
    const name = near(token, names);
    if (name) put(FUZZY[name], pos);
  }
  // "jeep" sebagai sebutan umum untuk mobil penjelajah, bukan Wrangler.
  if (has(w, HALL_WORDS.jelajah) && !has(w, ["wrangler", "rubicon"])) {
    const index = hits.findIndex((hit) => hit.id === "jeep-wrangler-rubicon");
    if (index >= 0) hits.splice(index, 1);
  }
  return hits.sort((a, b) => a.pos - b.pos).map((hit) => carById(hit.id)!);
}

function findHall(w: string): HallId | null {
  for (const hall of HALLS) if (has(w, HALL_WORDS[hall.id])) return hall.id;
  return null;
}

function findFamilies(w: string): Family[] {
  return (Object.keys(FAMILY_WORDS) as Family[]).filter((family) => has(w, FAMILY_WORDS[family]));
}

/** Cat yang namanya disebut langsung, misalnya "papaya spark" atau "olive". */
function findPaintByName(w: string, pool: Car[]): { car: Car; paint: Paint } | null {
  for (const whole of [true, false]) {
    for (const car of pool) {
      for (const paint of paintsOf(car.id)) {
        const name = words(paint.name).trim();
        if (whole) {
          if (name.includes(" ") && w.includes(` ${name} `)) return { car, paint };
        } else if (name.split(" ").some((token) => token.length >= 4 && !GENERIC_PAINT_WORDS.has(token) && w.includes(` ${token} `))) {
          return { car, paint };
        }
      }
    }
  }
  return null;
}

function findOther(w: string): string | null {
  for (const token of w.trim().split(" ")) if ((OTHERS as readonly string[]).includes(token)) return token;
  return null;
}

function snapTenor(months: number): Tenor {
  return [...TENORS].sort((a, b) => Math.abs(a - months) - Math.abs(b - months))[0];
}

/* ---------- potongan jawaban ---------- */

function figures(car: Car, lang: Lang): string {
  const c = COPY[lang];
  const parts = [`${fmtNum(car.power, lang)} ${car.powerUnit}`, `${fmtNum(car.torque, lang)} Nm`];
  if (car.zero100 !== null) parts.push(`0–100 ${car.zeroApprox ? "±" : ""}${fmtNum(car.zero100, lang, 1)} ${c.car.sec}`);
  parts.push(`${car.vmaxNote === "over" ? ">" : ""}${fmtNum(car.vmax, lang)} km/h`);
  return parts.join(" · ");
}

function rivalOf(car: Car): Car {
  const mates = hallOf(car).cars;
  return carById(mates[(mates.indexOf(car.id) + 1) % mates.length])!;
}

const act = {
  studio: (car: Car, lang: Lang, paint?: Paint): Action => ({
    kind: "studio",
    car: car.id,
    paint: paint?.slug,
    label: paint ? say(lang, `Lihat ${short(car)} ${paint.name}`, `See the ${short(car)} in ${paint.name}`) : say(lang, `Lihat ${short(car)} dari dekat`, `View the ${short(car)} up close`),
  }),
  finance: (car: Car, lang: Lang, dp = DEFAULT_DP, tenor: Tenor = DEFAULT_TENOR): Action => ({ kind: "finance", car: car.id, dp, tenor, label: say(lang, "Buka simulasi cicilan", "Open the finance simulator") }),
  visit: (cars: Car[], lang: Lang): Action => ({ kind: "visit", cars: cars.map((car) => car.id), label: say(lang, "Atur kunjungan privat", "Book a private viewing") }),
  compare: (cars: Car[], lang: Lang): Action => ({ kind: "compare", cars: cars.map((car) => car.id), label: say(lang, "Buka tabel banding lengkap", "Open the full comparison") }),
  catalog: (lang: Lang): Action => ({ kind: "goto", hash: "#katalog", label: say(lang, "Buka katalog", "Open the catalogue") }),
};

const chip = {
  list: (lang: Lang) => say(lang, "Mobil apa saja yang ada?", "Which cars do you have?"),
  fastest: (lang: Lang) => say(lang, "Mana yang paling kencang?", "Which one is the fastest?"),
  family: (lang: Lang) => say(lang, "Cocok untuk keluarga", "Something for the family"),
  offroad: (lang: Lang) => say(lang, "Untuk medan berat", "For rough terrain"),
  sport: (lang: Lang) => say(lang, "Mobil sport", "Sports cars"),
  cheapest: (lang: Lang) => say(lang, "Yang paling terjangkau", "The most affordable one"),
  finance: (lang: Lang) => say(lang, "Hitung cicilan", "Estimate instalments"),
  visit: (lang: Lang) => say(lang, "Atur kunjungan", "Book a visit"),
  hours: (lang: Lang) => say(lang, "Jam buka dan lokasi", "Opening hours and location"),
  colours: (lang: Lang) => say(lang, "Warna apa saja?", "Which colours?"),
  itsFinance: (lang: Lang) => say(lang, "Hitung cicilannya", "Estimate its instalments"),
  itsSpec: (lang: Lang) => say(lang, "Spesifikasi lengkapnya", "Its full specs"),
  versus: (car: Car, lang: Lang) => say(lang, `Bandingkan dengan ${short(rivalOf(car))}`, `Compare with the ${short(rivalOf(car))}`),
  about: (car: Car, lang: Lang) => say(lang, `Ceritakan ${short(car)}`, `Tell me about the ${short(car)}`),
  services: (lang: Lang) => say(lang, "Layanan apa saja?", "What services are there?"),
  budget: (lang: Lang) => say(lang, "Di bawah Rp 6 miliar", "Under IDR 6 billion"),
};

export function starters(lang: Lang): string[] {
  return [chip.list(lang), chip.fastest(lang), chip.family(lang), chip.finance(lang), chip.visit(lang)];
}

export function welcome(lang: Lang): Reply {
  return {
    lang,
    text: [
      say(
        lang,
        "Selamat datang di Arka. Saya concierge galeri ini. Tanyakan apa saja soal sembilan mobil kami: harga, spesifikasi, warna, cicilan, sampai jadwal kunjungan.",
        "Welcome to Arka. I am the gallery's concierge. Ask me anything about our nine cars: prices, specs, colours, instalments, or a private viewing.",
      ),
    ],
    chips: starters(lang),
  };
}

/** Kata pengisi yang wajar muncul saat orang hanya menyebut mobilnya. */
const FILLER = new Set(
  "about adakah apakah bagaimana berapa bisa boleh buat ceritain ceritakan cerita dengan describe detail details dong explain gimana halo hello info informasi ingin jelasin jelaskan kalau kasih kayak lebih lihat liat mau mobil mobilnya please punya seperti show soal tahu tanya tell tentang this that tolong untuk what yang which would sekarang lengkap banget sekali sangat memang emang sebenarnya gitu begitu kira kirakira really actually currently today right could should there these those sama juga saja lagi kalo mana does have with good much many very will from your they them here just like need want make made also some more most than then into over only pake pakai dipake dipakai biar agar atau tapi dari pada jadi udah sudah belum bila akan lalu sini situ dulu baru aja nya"
    .split(" "),
);

/** Potongan nama mobil, supaya "ferrari 296" tidak dihitung sebagai kata yang tidak dikenali. */
const CAR_WORDS = new Set(CARS.flatMap((car) => [car.marque, car.model, SHORT[car.id], ...(ALIASES[car.id] ?? [])]).flatMap((name) => words(name).trim().split(" ")));

/** Semua kata yang dikenali mesin jawaban ini. Yang berakhiran * cocok sebagai awalan. */
const KNOWN = [...Object.values(K), ...Object.values(A), ...Object.values(NEED), ...Object.values(HALL_WORDS), ...Object.values(FAMILY_WORDS), EN_MARKS, ID_MARKS]
  .flat()
  .flatMap((phrase) => phrase.split(" "));
const KNOWN_WORDS = new Set(KNOWN.filter((token) => !token.endsWith("*")));
const KNOWN_STEMS = KNOWN.filter((token) => token.endsWith("*")).map((token) => token.slice(0, -1));

/** Ada kata bermakna yang tidak ikut terjawab, misalnya "sunroof" pada "ferrari ada sunroof?". */
function leftover(w: string): boolean {
  return w
    .trim()
    .split(" ")
    .some(
      (token) =>
        token.length >= 4 &&
        !/\d/.test(token) &&
        !FILLER.has(token) &&
        !CAR_WORDS.has(token) &&
        !KNOWN_WORDS.has(token) &&
        !KNOWN_STEMS.some((stem) => token.startsWith(stem)) &&
        !near(token, [...CAR_WORDS]),
    );
}

function overview(car: Car, lang: Lang, note?: string): Reply {
  const hall = hallOf(car);
  const text = [
    `**${full(car)}** · ${hallLabel(hall, lang)}. ${car.tagline[lang]}`,
    `${figures(car, lang)}. ${say(lang, "Harga ilustrasi mulai", "Illustrative price from")} **${fmtPrice(car.price, lang)}**.`,
  ];
  if (note) text.unshift(note);
  return {
    lang,
    text,
    cars: [car.id],
    actions: [act.studio(car, lang), act.visit([car], lang)],
    chips: [chip.colours(lang), chip.itsFinance(lang), chip.versus(car, lang), chip.itsSpec(lang)],
    guess: note ? undefined : true,
  };
}

function attrText(car: Car, attr: Attr, lang: Lang): string {
  const c = COPY[lang];
  const name = full(car);
  switch (attr) {
    case "price": {
      const plan = simulate(car.price * 1e9, DEFAULT_DP, DEFAULT_TENOR);
      return say(
        lang,
        `**${name}** mulai **${fmtPrice(car.price, lang)}** (harga ilustrasi). Dengan uang muka ${DEFAULT_DP}% dan tenor ${DEFAULT_TENOR / 12} tahun, cicilannya sekitar ${fmtShort(plan.monthly, lang)} per bulan.`,
        `The **${name}** starts at **${fmtPrice(car.price, lang)}** (illustrative). With ${DEFAULT_DP}% down over ${DEFAULT_TENOR / 12} years, that is about ${fmtShort(plan.monthly, lang)} a month.`,
      );
    }
    case "power":
      return say(
        lang,
        `Tenaga ${name} **${fmtNum(car.power, lang)} ${car.powerUnit}** dengan torsi ${fmtNum(car.torque, lang)} Nm, dari mesin ${car.engine.id}.`,
        `The ${name} makes **${fmtNum(car.power, lang)} ${car.powerUnit}** and ${fmtNum(car.torque, lang)} Nm from its ${car.engine.en}.`,
      );
    case "torque":
      return say(lang, `Torsi ${name} **${fmtNum(car.torque, lang)} Nm**.`, `The ${name} delivers **${fmtNum(car.torque, lang)} Nm** of torque.`);
    case "accel": {
      const top = `${car.vmaxNote === "over" ? say(lang, "lebih dari ", "more than ") : ""}${fmtNum(car.vmax, lang)} km/h${car.vmaxNote === "limited" ? say(lang, " (dibatasi)", " (limited)") : ""}`;
      if (car.zero100 === null) {
        return say(
          lang,
          `${car.marque} tidak merilis angka 0–100 km/jam resmi untuk ${car.model}. Kecepatan puncaknya ${top}.`,
          `${car.marque} does not publish an official 0–100 km/h time for the ${car.model}. Its top speed is ${top}.`,
        );
      }
      const time = `${car.zeroApprox ? "±" : ""}${fmtNum(car.zero100, lang, 1)}`;
      return say(
        lang,
        `${name} melesat 0–100 km/jam dalam **${time} detik**${car.zeroApprox ? " (perkiraan)" : ""}, dengan kecepatan puncak ${top}.`,
        `The ${name} goes from 0 to 100 km/h in **${time} seconds**${car.zeroApprox ? " (estimate)" : ""}, with a top speed of ${top}.`,
      );
    }
    case "speed": {
      const top = `${car.vmaxNote === "over" ? say(lang, "lebih dari ", "more than ") : ""}${fmtNum(car.vmax, lang)} km/h`;
      const limited = car.vmaxNote === "limited" ? say(lang, ", dibatasi secara elektronik", ", electronically limited") : "";
      return say(lang, `Kecepatan puncak ${name} **${top}**${limited}.`, `The ${name} tops out at **${top}**${limited}.`);
    }
    case "engine":
      return say(
        lang,
        `Mesin ${name}: **${car.engine.id}**. Transmisi ${low(car.gearbox.id)}, penggerak ${low(car.drive.id)}.`,
        `The ${name} runs a **${car.engine.en}** with a ${car.gearbox.en} and ${low(car.drive.en)}.`,
      );
    case "seats":
      return say(lang, `Jumlah kursi ${name}: **${car.seats.id}**.`, `Seats in the ${name}: **${car.seats.en}**.`);
    case "dims":
      return say(
        lang,
        `Ukuran ${name}: panjang ${fmtNum(car.length, lang)} mm, lebar ${fmtNum(car.width, lang)} mm, tinggi ${fmtNum(car.height, lang)} mm, dengan jarak sumbu roda ${fmtNum(car.wheelbase, lang)} mm.`,
        `The ${name} measures ${fmtNum(car.length, lang)} mm long, ${fmtNum(car.width, lang)} mm wide and ${fmtNum(car.height, lang)} mm tall, on a ${fmtNum(car.wheelbase, lang)} mm wheelbase.`,
      );
    case "terrain":
      if (car.wading && car.clearance) {
        return say(
          lang,
          `${name} sanggup mengarungi air sedalam **${fmtNum(car.wading, lang)} mm** dengan jarak ke tanah ${fmtNum(car.clearance, lang)} mm. Penggeraknya ${low(car.drive.id)}.`,
          `The ${name} wades through **${fmtNum(car.wading, lang)} mm** of water and clears the ground by ${fmtNum(car.clearance, lang)} mm, with ${low(car.drive.en)}.`,
        );
      }
      return say(
        lang,
        `${name} tidak dirancang untuk medan berat, jadi angka arung airnya tidak kami catat. Untuk itu, mobil di Hall II Jelajah lebih tepat.`,
        `The ${name} is not built for rough terrain, so we list no wading depth for it. The cars in Hall II Terrain are the better fit.`,
      );
    case "origin":
      return say(lang, `${name} dirakit di ${car.origin.id}.`, `The ${name} is built in ${car.origin.en}.`);
    case "feature":
      return say(lang, `Yang istimewa dari ${name}: ${listing(car.features.map((f) => low(f.id)), lang)}.`, `What sets the ${name} apart: ${listing(car.features.map((f) => low(f.en)), lang)}.`);
    case "rotate":
      if (!SPIN[car.id]) {
        return say(lang, `Putaran untuk ${name} sedang disiapkan. Di studio, mobilnya tetap bisa dilihat satu layar penuh dan diganti warnanya.`, `The turntable for the ${name} is still being prepared. In the studio you can still see it full screen and repaint it.`);
      }
      return SPIN[car.id].arc === "front"
        ? say(lang, `${name} bisa diputar, langsung di film galeri atau di studio: geser mobilnya ke kiri atau kanan untuk melihat sisi depannya dari beberapa sudut. Sudut belakangnya sedang disiapkan.`, `You can turn the ${name}, right in the gallery film or in the studio: drag the car left or right to see its front from several angles. The rear angles are still being prepared.`)
        : say(lang, `${name} bisa diputar, langsung di film galeri atau di studio: geser mobilnya ke kiri atau kanan, dari sisi depan sampai belakang.`, `You can turn the ${name}, right in the gallery film or in the studio: drag the car left or right, from its nose round to the tail.`);
    case "spec":
      return say(
        lang,
        `${name}: ${car.engine.id}, ${figures(car, lang)}. ${c.studio.gearbox} ${low(car.gearbox.id)}, penggerak ${low(car.drive.id)}, ${car.seats.id} kursi, panjang ${fmtNum(car.length, lang)} mm.`,
        `${name}: ${car.engine.en}, ${figures(car, lang)}. ${car.gearbox.en}, ${low(car.drive.en)}, seats ${car.seats.en}, ${fmtNum(car.length, lang)} mm long.`,
      );
    case "colour": {
      const names = paintsOf(car.id).map((paint) => `${paint.name}${paint.finish === "matte" ? ` (${c.car.matte})` : ""}`);
      return say(
        lang,
        `${name} tersedia dalam ${names.length} warna: ${listing(names, lang)}. Ketuk titik warna di kartu ini untuk mencobanya langsung.`,
        `The ${name} comes in ${names.length} colours: ${listing(names, lang)}. Tap a colour dot on this card to try it right here.`,
      );
    }
  }
}

function carAnswer(car: Car, attrs: Attr[], lang: Lang, note?: string): Reply {
  if (attrs.length === 0) return overview(car, lang, note);
  const picked = attrs.slice(0, 3);
  const text = picked.map((attr) => attrText(car, attr, lang));
  if (note) text.unshift(note);
  const actions: Action[] = [];
  if (picked.includes("price")) actions.push(act.finance(car, lang));
  actions.push(act.studio(car, lang));
  if (!picked.includes("price")) actions.push(act.visit([car], lang));
  const chips = [chip.colours(lang), chip.itsFinance(lang), chip.versus(car, lang), chip.itsSpec(lang)].filter(
    (text) => !(picked.includes("colour") && text === chip.colours(lang)) && !(picked.includes("spec") && text === chip.itsSpec(lang)),
  );
  return { lang, text, cars: [car.id], actions, chips, guess: note ? undefined : true };
}

function colourAnswer(car: Car, families: Family[], matte: boolean, lang: Lang, named?: Paint): Reply {
  const paints = paintsOf(car.id);
  let paint = named ?? null;
  if (!paint && matte) paint = paints.find((item) => item.finish === "matte") ?? null;
  if (!paint) paint = paints.find((item) => families.includes(familyOf(item))) ?? null;
  if (!paint) {
    const asked = matte ? say(lang, "doff", "matte") : FAMILY_NAME[families[0]][lang];
    return {
      lang,
      text: [
        say(
          lang,
          `Untuk ${full(car)} belum ada pilihan ${asked}. Warnanya: ${listing(paints.map((item) => item.name), lang)}.`,
          `The ${full(car)} has no ${asked} option here. Its colours are ${listing(paints.map((item) => item.name), lang)}.`,
        ),
      ],
      cars: [car.id],
      actions: [act.studio(car, lang)],
      chips: [chip.itsFinance(lang), chip.versus(car, lang)],
    };
  }
  return {
    lang,
    text: [
      say(
        lang,
        `Ini ${full(car)} dalam **${paint.name}**${paint.finish === "matte" ? " (doff)" : ""}. Warnanya sudah saya pasang, dan ikut berganti di film serta katalog.`,
        `Here is the ${full(car)} in **${paint.name}**${paint.finish === "matte" ? " (matte)" : ""}. I have applied it, and the film and catalogue now show it too.`,
      ),
    ],
    cars: [car.id],
    apply: { car: car.id, paint: paint.slug },
    actions: [act.studio(car, lang, paint), act.visit([car], lang)],
    chips: [chip.colours(lang), chip.itsFinance(lang), chip.versus(car, lang)],
  };
}

function colourSearch(families: Family[], matte: boolean, lang: Lang): Reply {
  const hits: { car: Car; paint: Paint }[] = [];
  for (const car of CARS) {
    const paint = paintsOf(car.id).find((item) => (matte ? item.finish === "matte" : families.includes(familyOf(item))));
    if (paint) hits.push({ car, paint });
  }
  const asked = matte ? say(lang, "doff", "matte") : FAMILY_NAME[families[0]][lang];
  if (hits.length === 0) {
    return { lang, text: [say(lang, `Belum ada cat ${asked} di galeri ini.`, `There is no ${asked} paint in the gallery yet.`)], chips: [chip.list(lang)] };
  }
  const shown = hits.slice(0, 4);
  return {
    lang,
    text: [
      say(
        lang,
        `Pilihan ${asked} ada di ${hits.length} mobil: ${listing(hits.map((hit) => `${short(hit.car)} (${hit.paint.name})`), lang)}.`,
        `You will find ${asked} on ${hits.length} cars: ${listing(hits.map((hit) => `${short(hit.car)} (${hit.paint.name})`), lang)}.`,
      ),
    ],
    actions: shown.map((hit) => act.studio(hit.car, lang, hit.paint)),
    chips: shown.slice(0, 3).map((hit) => chip.about(hit.car, lang)),
  };
}

function metricValue(car: Car, metric: Metric): number | null {
  switch (metric) {
    case "accel":
      return car.zero100;
    case "vmax":
      return car.vmax;
    case "power":
      return car.power;
    case "torque":
      return car.torque;
    case "cheap":
    case "dear":
      return car.price;
    case "wading":
      return car.wading ?? null;
    case "seats":
      return car.seatsMax;
    case "big":
    case "small":
      return car.length;
  }
}

function metricText(car: Car, metric: Metric, lang: Lang): string {
  const c = COPY[lang];
  switch (metric) {
    case "accel":
      return `0–100 ${car.zeroApprox ? "±" : ""}${fmtNum(car.zero100 ?? 0, lang, 1)} ${c.car.sec}`;
    case "vmax":
      return `${car.vmaxNote === "over" ? ">" : ""}${fmtNum(car.vmax, lang)} km/h`;
    case "power":
      return `${fmtNum(car.power, lang)} ${car.powerUnit}`;
    case "torque":
      return `${fmtNum(car.torque, lang)} Nm`;
    case "cheap":
    case "dear":
      return fmtPrice(car.price, lang);
    case "wading":
      return `${fmtNum(car.wading ?? 0, lang)} mm`;
    case "seats":
      return say(lang, `${car.seatsMax} kursi`, `${car.seatsMax} seats`);
    case "big":
    case "small":
      return `${fmtNum(car.length, lang)} mm`;
  }
}

const METRIC_LEAD: Record<Metric, { id: string; en: string }> = {
  accel: { id: "Paling cepat ke 100 km/jam", en: "Quickest to 100 km/h" },
  vmax: { id: "Kecepatan puncak tertinggi", en: "Highest top speed" },
  power: { id: "Paling bertenaga", en: "Most powerful" },
  torque: { id: "Torsi terbesar", en: "Most torque" },
  cheap: { id: "Paling terjangkau", en: "Most affordable" },
  dear: { id: "Harga tertinggi", en: "Highest price" },
  wading: { id: "Paling dalam mengarungi air", en: "Deepest wading" },
  seats: { id: "Kursi terbanyak", en: "Most seats" },
  big: { id: "Paling panjang", en: "Longest" },
  small: { id: "Paling ringkas", en: "Most compact" },
};

function ranking(metric: Metric, hall: HallId | null, lang: Lang): Reply {
  const pool = (hall ? CARS.filter((car) => car.hall === hall) : CARS).filter((car) => metricValue(car, metric) !== null);
  const lowFirst = metric === "accel" || metric === "cheap" || metric === "small";
  const sorted = [...pool].sort((a, b) => (lowFirst ? 1 : -1) * (metricValue(a, metric)! - metricValue(b, metric)!));
  const top = sorted[0];
  const tied = sorted.filter((car) => metricValue(car, metric) === metricValue(top, metric));
  const rest = sorted.filter((car) => !tied.includes(car)).slice(0, 2);
  const scope = hall ? say(lang, ` di ${hallLabel(HALLS.find((h) => h.id === hall)!, lang)}`, ` in ${hallLabel(HALLS.find((h) => h.id === hall)!, lang)}`) : "";
  const lead = `${METRIC_LEAD[metric][lang]}${scope}: **${listing(tied.map(full), lang)}**, ${metricText(top, metric, lang)}.`;
  const follow = rest.length ? say(lang, ` Disusul ${listing(rest.map((car) => `${short(car)} (${metricText(car, metric, lang)})`), lang)}.`, ` Then ${listing(rest.map((car) => `the ${short(car)} (${metricText(car, metric, lang)})`), lang)}.`) : "";
  const text = [lead + follow];
  if (metric === "accel" && pool.length < (hall ? CARS.filter((car) => car.hall === hall) : CARS).length) {
    text.push(say(lang, "Wrangler Rubicon tidak ikut dihitung karena Jeep tidak merilis angka 0–100 resminya.", "The Wrangler Rubicon is left out because Jeep publishes no official 0–100 time."));
  }
  const trio = [...tied, ...rest].slice(0, 3);
  return {
    lang,
    text,
    cars: [top.id],
    actions: [act.studio(top, lang), ...(trio.length >= 2 ? [act.compare(trio, lang)] : [])],
    chips: [chip.itsFinance(lang), chip.colours(lang), chip.versus(top, lang)],
  };
}

function budgetAnswer(budget: Budget, hall: HallId | null, lang: Lang): Reply {
  const pool = hall ? CARS.filter((car) => car.hall === hall) : CARS;
  const amount = fmtPrice(budget.amount, lang);
  const fit = pool.filter((car) => (budget.dir === "max" ? car.price <= budget.amount : car.price >= budget.amount)).sort((a, b) => (budget.dir === "max" ? b.price - a.price : a.price - b.price));
  if (fit.length === 0) {
    const edge = [...pool].sort((a, b) => (budget.dir === "max" ? a.price - b.price : b.price - a.price))[0];
    return {
      lang,
      text: [
        budget.dir === "max"
          ? say(lang, `Di bawah ${amount} belum ada. Yang paling terjangkau di galeri adalah **${full(edge)}**, ${fmtPrice(edge.price, lang)}.`, `Nothing sits under ${amount}. The most affordable car here is the **${full(edge)}** at ${fmtPrice(edge.price, lang)}.`)
          : say(lang, `Di atas ${amount} belum ada. Harga tertinggi di galeri adalah **${full(edge)}**, ${fmtPrice(edge.price, lang)}.`, `Nothing sits above ${amount}. The highest price here is the **${full(edge)}** at ${fmtPrice(edge.price, lang)}.`),
      ],
      cars: [edge.id],
      actions: [act.studio(edge, lang), act.finance(edge, lang)],
      chips: [chip.itsFinance(lang), chip.list(lang)],
    };
  }
  const shown = fit.slice(0, 4);
  const more = fit.length - shown.length;
  return {
    lang,
    text: [
      say(
        lang,
        `${budget.dir === "max" ? "Di bawah" : "Di atas"} ${amount} ada ${fit.length} mobil: ${listing(shown.map((car) => `**${full(car)}** (${fmtPrice(car.price, lang)})`), lang)}${more > 0 ? `, dan ${more} lainnya di katalog` : ""}.`,
        `${budget.dir === "max" ? "Under" : "Above"} ${amount} there ${fit.length === 1 ? "is 1 car" : `are ${fit.length} cars`}: ${listing(shown.map((car) => `the **${full(car)}** (${fmtPrice(car.price, lang)})`), lang)}${more > 0 ? `, plus ${more} more in the catalogue` : ""}.`,
      ),
    ],
    cars: shown.slice(0, 3).map((car) => car.id),
    actions: [...(shown.length >= 2 ? [act.compare(shown.slice(0, 3), lang)] : [act.studio(shown[0], lang)]), act.catalog(lang)],
    chips: shown.slice(0, 2).map((car) => chip.about(car, lang)).concat(chip.finance(lang)),
  };
}

const TABLE_ROWS = ["price", "power", "torque", "zero", "vmax", "seats"];

function compareAnswer(cars: Car[], lang: Lang, note?: string): Reply {
  const rows = compareRows(cars, COPY[lang], lang).filter((row) => TABLE_ROWS.includes(row.key));
  const best = (key: string) => {
    const row = rows.find((item) => item.key === key);
    return row && row.best.length === 1 ? cars[row.best[0]] : null;
  };
  const cheapest = [...cars].sort((a, b) => a.price - b.price)[0];
  const verdict: string[] = [];
  const strong = best("power");
  const quick = best("zero");
  if (strong) verdict.push(say(lang, `paling bertenaga ${short(strong)}`, `the ${short(strong)} is the most powerful`));
  if (quick) verdict.push(say(lang, `paling cepat ke 100 km/jam ${short(quick)}`, `the ${short(quick)} is quickest to 100 km/h`));
  verdict.push(say(lang, `paling terjangkau ${short(cheapest)}`, `the ${short(cheapest)} is the most affordable`));
  const line = listing(verdict, lang);
  const text = [
    say(lang, `**${listing(cars.map(full), lang)}**, berdampingan.`, `**${listing(cars.map(full), lang)}**, side by side.`),
    say(lang, `Singkatnya: ${line}.`, `In short: ${line}.`),
  ];
  if (note) text.unshift(note);
  return {
    lang,
    text,
    table: {
      head: cars.map(short),
      rows: rows.map((row) => ({
        label: row.key === "price" ? say(lang, "Harga", "Price") : row.label,
        cells: row.key === "price" ? row.cells.map((cell) => cell.replace(/^(Rp|IDR) /, "").replace(" miliar", " M").replace(" billion", " bn")) : row.cells.map((cell) => cell.replace(" (dibatasi)", "").replace(" (limited)", "")),
        best: row.best,
      })),
    },
    actions: [act.compare(cars, lang), act.visit(cars, lang)],
    chips: cars.slice(0, 3).map((car) => chip.about(car, lang)),
  };
}

function financeAnswer(car: Car, dpAsked: number | null, tenorAsked: number | null, lang: Lang): Reply {
  const dp = dpAsked === null ? DEFAULT_DP : Math.min(Math.max(dpAsked, DP_MIN), DP_MAX);
  const tenor = tenorAsked === null ? DEFAULT_TENOR : snapTenor(tenorAsked);
  const plan = simulate(car.price * 1e9, dp, tenor);
  const text = [
    say(
      lang,
      `Untuk **${full(car)}** (${fmtPrice(car.price, lang)}), uang muka ${plan.dpPercent}% berarti ${fmtShort(plan.dp, lang)}. Dengan tenor ${tenor / 12} tahun dan bunga flat ${fmtNum(FLAT_RATE[tenor], lang, 1)}% per tahun, cicilannya sekitar **${fmtShort(plan.monthly, lang)} per bulan**.`,
      `For the **${full(car)}** (${fmtPrice(car.price, lang)}), ${plan.dpPercent}% down comes to ${fmtShort(plan.dp, lang)}. Over ${tenor / 12} ${tenor === 12 ? "year" : "years"} at a flat ${fmtNum(FLAT_RATE[tenor], lang, 1)}% a year, that is about **${fmtShort(plan.monthly, lang)} a month**.`,
    ),
  ];
  const notes: string[] = [];
  if (dpAsked !== null && dpAsked !== dp) notes.push(say(lang, `Uang muka di simulasi kami ${DP_MIN}% sampai ${DP_MAX}%, jadi saya pakai ${dp}%.`, `Our simulator takes ${DP_MIN}% to ${DP_MAX}% down, so I used ${dp}%.`));
  if (tenorAsked !== null && tenorAsked !== tenor) notes.push(say(lang, `Tenor yang tersedia 1 sampai 5 tahun, jadi saya pakai ${tenor / 12} tahun.`, `Terms run from 1 to 5 years, so I used ${tenor / 12}.`));
  notes.push(say(lang, "Ini ilustrasi, bukan penawaran, dan belum termasuk asuransi serta pajak.", "This is an illustration, not an offer, and excludes insurance and tax."));
  text.push(notes.join(" "));
  const longer = tenor === 60 ? 36 : 60;
  return {
    lang,
    text,
    cars: [car.id],
    actions: [act.finance(car, lang, dp, tenor), act.visit([car], lang)],
    chips: [
      say(lang, `DP ${dp >= 50 ? 30 : 50}% tenor ${tenor / 12} tahun`, `${dp >= 50 ? 30 : 50}% down over ${tenor / 12} ${tenor === 12 ? "year" : "years"}`),
      say(lang, `DP ${dp}% tenor ${longer / 12} tahun`, `${dp}% down over ${longer / 12} years`),
      chip.versus(car, lang),
    ],
  };
}

function hallAnswer(hallId: HallId, lang: Lang, lead?: string): Reply {
  const hall = HALLS.find((item) => item.id === hallId)!;
  const cars = hall.cars.map((id) => carById(id)!);
  return {
    lang,
    text: [
      lead ?? `**${hallLabel(hall, lang)}** · ${hall.line[lang]}`,
      say(lang, `Isinya ${listing(cars.map((car) => `${full(car)} (${fmtPrice(car.price, lang)})`), lang)}.`, `It holds the ${listing(cars.map((car) => `${full(car)} (${fmtPrice(car.price, lang)})`), lang)}.`),
    ],
    cars: cars.map((car) => car.id),
    actions: [act.compare(cars, lang), act.visit([], lang)],
    chips: cars.map((car) => chip.about(car, lang)),
  };
}

function listAnswer(lang: Lang): Reply {
  const lines = HALLS.map((hall) => `**${hallLabel(hall, lang)}**: ${listing(hall.cars.map((id) => short(carById(id)!)), lang)}.`);
  return {
    lang,
    text: [say(lang, "Ada sembilan mobil di tiga hall.", "There are nine cars across three halls."), ...lines, say(lang, `Harganya dari ${fmtPrice(Math.min(...CARS.map((car) => car.price)), lang)} sampai ${fmtPrice(Math.max(...CARS.map((car) => car.price)), lang)} (ilustrasi).`, `Prices run from ${fmtPrice(Math.min(...CARS.map((car) => car.price)), lang)} to ${fmtPrice(Math.max(...CARS.map((car) => car.price)), lang)} (illustrative).`)],
    actions: [act.catalog(lang)],
    chips: [chip.sport(lang), chip.offroad(lang), chip.family(lang), chip.fastest(lang), chip.cheapest(lang)],
  };
}

function needAnswer(need: Need, lang: Lang): Reply {
  const pick = (...ids: string[]) => ids.map((id) => carById(id)!);
  switch (need) {
    case "seven": {
      const cars = CARS.filter((car) => car.seatsMax >= 7);
      return {
        lang,
        text: [say(lang, `Untuk tujuh penumpang ada dua pilihan: ${listing(cars.map((car) => `**${full(car)}** (${fmtPrice(car.price, lang)})`), lang)}. Escalade-V punya tiga baris yang nyaman untuk orang dewasa; Land Cruiser lebih siap untuk jalan rusak.`, `Two cars seat seven: ${listing(cars.map((car) => `the **${full(car)}** (${fmtPrice(car.price, lang)})`), lang)}. The Escalade-V has three rows that suit adults; the Land Cruiser is the one for bad roads.`)],
        cars: cars.map((car) => car.id),
        actions: [act.compare(cars, lang), act.visit(cars, lang)],
        chips: cars.map((car) => chip.about(car, lang)),
      };
    }
    case "family":
      return hallAnswer("keluarga", lang, say(lang, "Untuk keluarga, tujuannya **Hall III Keluarga**. Range Rover SV paling senyap dan mewah, sedangkan Escalade-V dan Land Cruiser bisa membawa tujuh orang.", "For the family, head to **Hall III Family**. The Range Rover SV is the quietest and most luxurious, while the Escalade-V and Land Cruiser carry seven."));
    case "flood": {
      const cars = CARS.filter((car) => car.wading).sort((a, b) => b.wading! - a.wading!);
      return {
        lang,
        text: [say(lang, `Soal genangan, yang paling tenang adalah **${full(cars[0])}** dengan kedalaman arung ${fmtNum(cars[0].wading!, lang)} mm. Disusul ${listing(cars.slice(1).map((car) => `${short(car)} (${fmtNum(car.wading!, lang)} mm)`), lang)}.`, `For standing water, the calmest choice is the **${full(cars[0])}**, which wades through ${fmtNum(cars[0].wading!, lang)} mm. Then ${listing(cars.slice(1).map((car) => `the ${short(car)} (${fmtNum(car.wading!, lang)} mm)`), lang)}.`)],
        cars: [cars[0].id],
        actions: [act.studio(cars[0], lang), act.compare(cars.slice(0, 3), lang)],
        chips: [chip.itsFinance(lang), chip.colours(lang), chip.offroad(lang)],
      };
    }
    case "offroad":
      return hallAnswer("jelajah", lang, say(lang, "Untuk medan berat, tujuannya **Hall II Jelajah**. Defender paling dalam mengarungi air, G 63 paling bertenaga, dan Wrangler Rubicon paling serius soal merangkak di batu.", "For rough terrain, head to **Hall II Terrain**. The Defender wades deepest, the G 63 is the most powerful, and the Wrangler Rubicon is the most serious rock crawler."));
    case "speed":
      return hallAnswer("sport", lang, say(lang, "Untuk yang kencang, tujuannya **Hall I Sport**. Revuelto paling buas dengan 1.015 CV, 750S paling ringan, dan 296 GTB bisa meluncur senyap dengan motor listriknya.", "For speed, head to **Hall I Sport**. The Revuelto is the wildest at 1,015 CV, the 750S is the lightest, and the 296 GTB can glide silently on its electric motor."));
    case "daily": {
      const cars = pick("range-rover-sv", "mercedes-amg-g-63", "toyota-land-cruiser-300");
      return {
        lang,
        text: [say(lang, `Untuk dipakai harian di kota, saya menyarankan **Range Rover SV**: suspensi udara, kabin senyap, dan kemudi roda belakang yang memudahkan putar balik. Alternatifnya ${listing(cars.slice(1).map(full), lang)}.`, `For daily city use I would suggest the **Range Rover SV**: air suspension, a hushed cabin and rear-wheel steering for tight turns. Alternatives are the ${listing(cars.slice(1).map(full), lang)}.`)],
        cars: [cars[0].id],
        actions: [act.studio(cars[0], lang), act.compare(cars, lang)],
        chips: [chip.itsFinance(lang), chip.colours(lang), chip.family(lang)],
      };
    }
    case "luxury": {
      const cars = pick("range-rover-sv", "cadillac-escalade-v", "mercedes-amg-g-63");
      return {
        lang,
        text: [say(lang, `Untuk kenyamanan dan gengsi, **Range Rover SV** sulit dikalahkan: kursi belakang eksekutif dengan pijat dan peredam bising aktif. Pilihan lain yang sama berwibawa: ${listing(cars.slice(1).map(full), lang)}.`, `For comfort and presence, the **Range Rover SV** is hard to beat: executive rear seats with massage and active noise cancelling. Equally commanding: the ${listing(cars.slice(1).map(full), lang)}.`)],
        cars: [cars[0].id],
        actions: [act.studio(cars[0], lang), act.compare(cars, lang)],
        chips: [chip.itsFinance(lang), chip.colours(lang), chip.versus(cars[0], lang)],
      };
    }
    case "electric": {
      const cars = pick("ferrari-296-gtb", "lamborghini-revuelto");
      return {
        lang,
        text: [say(lang, "Belum ada mobil listrik murni di galeri. Yang berteknologi plug-in hybrid ada dua: **Ferrari 296 GTB**, yang bisa melaju 25 km dengan listrik saja, dan **Lamborghini Revuelto** dengan tiga motor listrik. G 63 dan Range Rover SV memakai mild hybrid.", "There is no fully electric car in the gallery yet. Two are plug-in hybrids: the **Ferrari 296 GTB**, good for 25 km on electricity alone, and the **Lamborghini Revuelto** with three electric motors. The G 63 and Range Rover SV are mild hybrids.")],
        cars: cars.map((car) => car.id),
        actions: [act.compare(cars, lang)],
        chips: cars.map((car) => chip.about(car, lang)),
      };
    }
    case "diesel": {
      const car = carById("toyota-land-cruiser-300")!;
      return carAnswer(car, ["engine"], lang, say(lang, "Satu-satunya mesin diesel di galeri ada di Land Cruiser 300 GR Sport.", "The only diesel in the gallery is the Land Cruiser 300 GR Sport."));
    }
  }
}

function serviceAnswer(index: number, lang: Lang): Reply {
  const item = COPY[lang].services.items[index];
  return {
    lang,
    text: [`**${item.title}**. ${item.body}`, say(lang, "Layanan ini bagian dari cerita situs konsep, jadi belum bisa dipesan sungguhan.", "This service is part of the concept site's story, so it cannot be ordered for real yet.")],
    actions: [{ kind: "goto", hash: "#layanan", label: say(lang, "Lihat semua layanan", "See all services") }],
    chips: [chip.services(lang), chip.visit(lang), chip.finance(lang)],
  };
}

function faqAnswer(index: number, lang: Lang, extra?: Partial<Reply>): Reply {
  return { lang, text: [COPY[lang].faq.items[index].a], chips: [chip.list(lang), chip.visit(lang), chip.hours(lang)], ...extra };
}

function makerLink(lang: Lang): Action {
  return { kind: "link", href: site.maker.url, label: say(lang, "Buka adfastones.com", "Open adfastones.com") };
}

function visitAnswer(cars: Car[], w: string, lang: Lang): Reply {
  const text: string[] = [];
  if (has(w, ["test drive", "testdrive", "tes drive", "coba mobil", "nyoba"])) {
    text.push(say(lang, "Jadwal test drive tidak dibuka terpisah di situs ini. Mobilnya bisa dilihat dan diduduki saat kunjungan privat.", "Test drives are not booked separately on this site. You can see and sit in the car during a private viewing."));
  }
  text.push(say(lang, "Kunjungan privat berarti satu hall ditutup hanya untuk Anda, dengan mobil yang sudah disiapkan sesuai warna pilihan. Cukup pilih mobil, hari, dan jam, lalu Anda mendapat kode kunjungan.", "A private viewing means one hall is closed just for you, with the cars prepared in your chosen colours. Pick the cars, a day and a time, and you get a viewing code."));
  if (cars.length === 1) {
    const hall = hallOf(cars[0]);
    const slots = BEST_LIGHT[hall.id].join(say(lang, " atau ", " or "));
    text.push(say(lang, `Untuk ${full(cars[0])} di ${hallLabel(hall, lang)}, cahaya terbaiknya pukul ${slots}.`, `For the ${full(cars[0])} in ${hallLabel(hall, lang)}, the best light is at ${slots}.`));
  } else {
    text.push(say(lang, `Buka ${site.hours.id}.`, `Open ${site.hours.en}.`));
  }
  return { lang, text, actions: [act.visit(cars, lang)], chips: [chip.hours(lang), chip.finance(lang), chip.list(lang)] };
}

function placeAnswer(car: Car | null, lang: Lang): Reply {
  const text: string[] = [];
  if (car) text.push(say(lang, `${full(car)} dipajang di ${hallLabel(hallOf(car), lang)}.`, `The ${full(car)} is on show in ${hallLabel(hallOf(car), lang)}.`));
  text.push(
    say(
      lang,
      `Galeri kami ada di ${site.area.id}, buka ${site.hours.id}. Senin tutup.`,
      `The gallery is in the ${site.area.en}, open ${site.hours.en}. Closed on Mondays.`,
    ),
    say(lang, "Catatan: ini situs konsep, jadi alamatnya fiktif.", "Note: this is a concept site, so the address is fictional."),
  );
  return { lang, text, actions: [act.visit(car ? [car] : [], lang)], chips: [chip.visit(lang), chip.list(lang), chip.services(lang)] };
}

function fallback(lang: Lang): Reply {
  return {
    lang,
    fallback: true,
    text: [
      say(
        lang,
        "Maaf, yang itu di luar catatan saya. Saya bisa membantu soal sembilan mobil di galeri: harga, spesifikasi, warna, perbandingan, cicilan, dan jadwal kunjungan.",
        "Sorry, that one is outside my notes. I can help with the nine cars in the gallery: prices, specs, colours, comparisons, instalments and private viewings.",
      ),
    ],
    chips: starters(lang),
  };
}

function askNeed(lang: Lang): Reply {
  return {
    lang,
    text: [say(lang, "Dengan senang hati. Mobilnya akan dipakai untuk apa? Pilih salah satu, atau sebutkan anggaran Anda.", "Gladly. What will the car be for? Pick one, or tell me your budget.")],
    chips: [chip.sport(lang), chip.offroad(lang), chip.family(lang), say(lang, "Untuk harian di kota", "For daily city driving"), chip.budget(lang)],
  };
}

/* ---------- pintu masuk ---------- */

export function answer(input: string, pageLang: Lang, ctx: Ctx = EMPTY): { reply: Reply; ctx: Ctx } {
  const w = words(input);
  const lang = guessLang(input, pageLang);
  const done = (reply: Reply, next?: Partial<Ctx>): { reply: Reply; ctx: Ctx } => {
    if (reply.guess && !leftover(w)) delete reply.guess;
    const cars = next?.cars ?? reply.cars ?? ctx.cars;
    const car = next?.car !== undefined ? next.car : reply.cars && reply.cars.length > 0 ? reply.cars[0] : ctx.car;
    return { reply, ctx: { car, cars } };
  };
  if (w.trim() === "") return done({ lang, text: [say(lang, "Silakan tulis pertanyaan Anda, atau pilih salah satu di bawah.", "Type your question, or pick one below.")], chips: starters(lang) });

  const count = w.trim().split(" ").length;
  const cars = findCars(w);
  const hall = findHall(w);
  const families = findFamilies(w);
  const matte = has(w, ["doff", "matte", "matt", "dop"]);
  const budget = readBudget(input);
  const other = findOther(w);
  const ctxCar = ctx.car ? (carById(ctx.car) ?? null) : null;
  const cue = has(w, K.cue);
  const metric = metricOf(w);
  const attrs = ATTR_ORDER.filter((attr) => has(w, A[attr]));
  const named = findPaintByName(w, cars.length > 0 ? cars : ctxCar ? [ctxCar, ...CARS.filter((car) => car !== ctxCar)] : CARS);
  const otherName = other ? (other.length <= 3 || /\d/.test(other) ? other.toUpperCase() : other.charAt(0).toUpperCase() + other.slice(1)) : "";
  const otherNote = other ? say(lang, `${otherName} belum ada di galeri ini.`, `There is no ${otherName} in this gallery.`) : undefined;

  // Dua mobil atau lebih: langsung dibandingkan.
  if (cars.length >= 2) return done(compareAnswer(cars.slice(0, 3), lang, otherNote), { car: cars[0].id, cars: cars.slice(0, 3).map((car) => car.id) });
  if (has(w, K.compare)) {
    if (cars.length === 1 && ctxCar && ctxCar.id !== cars[0].id) {
      const pair = [ctxCar, cars[0]];
      return done(compareAnswer(pair, lang), { car: ctxCar.id, cars: pair.map((car) => car.id) });
    }
    if (hall) {
      const trio = HALLS.find((item) => item.id === hall)!.cars.map((id) => carById(id)!);
      return done(compareAnswer(trio, lang), { car: trio[0].id, cars: trio.map((car) => car.id) });
    }
    if (cars.length === 1) {
      const trio = hallOf(cars[0]).cars.map((id) => carById(id)!);
      const ordered = [cars[0], ...trio.filter((car) => car.id !== cars[0].id)];
      return done(compareAnswer(ordered, lang, say(lang, `Saya sandingkan ${short(cars[0])} dengan dua tetangganya di hall yang sama.`, `Here is the ${short(cars[0])} next to its two hall-mates.`)), { car: cars[0].id, cars: ordered.map((car) => car.id) });
    }
    if (ctx.cars.length >= 2) return done(compareAnswer(ctx.cars.slice(0, 3).map((id) => carById(id)!), lang));
    if (ctxCar) {
      const trio = hallOf(ctxCar).cars.map((id) => carById(id)!);
      const ordered = [ctxCar, ...trio.filter((car) => car.id !== ctxCar.id)];
      return done(compareAnswer(ordered, lang), { car: ctxCar.id, cars: ordered.map((car) => car.id) });
    }
    return done({
      lang,
      text: [say(lang, "Mobil mana yang ingin dibandingkan? Sebutkan dua atau tiga nama, atau mulai dari salah satu contoh ini.", "Which cars shall I compare? Name two or three, or start from one of these.")],
      chips: [say(lang, "Bandingkan tiga mobil sport", "Compare the three sports cars"), say(lang, "Bandingkan tiga penjelajah", "Compare the three off-roaders"), say(lang, "Bandingkan tiga SUV keluarga", "Compare the three family SUVs"), "Ferrari vs Lamborghini"],
    });
  }

  // Cicilan dan pembayaran.
  const dp = readDp(input);
  const tenor = readTenor(input);
  if (has(w, K.finance) || ((dp !== null || tenor !== null) && (cars.length > 0 || ctxCar !== null) && attrs.length === 0)) {
    const car = cars[0] ?? ctxCar;
    if (car) return done(financeAnswer(car, dp, tenor, lang), { car: car.id });
    return done({
      lang,
      text: [say(lang, "Mobil mana yang ingin dihitung cicilannya? Simulasi kami memakai uang muka 20% sampai 70% dan tenor 1 sampai 5 tahun.", "Which car shall I estimate? Our simulator takes 20% to 70% down over 1 to 5 years.")],
      chips: [say(lang, "Cicilan Land Cruiser", "Land Cruiser instalments"), say(lang, "Cicilan Defender", "Defender instalments"), say(lang, "Cicilan Ferrari", "Ferrari instalments"), say(lang, "Cicilan Range Rover", "Range Rover instalments")],
      actions: [{ kind: "goto", hash: "#simulasi", label: say(lang, "Buka simulasi cicilan", "Open the finance simulator") }],
    });
  }
  if (has(w, K.pay) && !has(w, K.visit)) {
    const car = cars[0] ?? ctxCar;
    const reply: Reply = {
      lang,
      text: [say(lang, "Tunai maupun pembiayaan sama-sama bisa dibicarakan saat kunjungan privat. Untuk gambaran awal, simulasi cicilan kami memakai bunga flat dengan uang muka 20% sampai 70%.", "Cash or financing can both be discussed at a private viewing. For a first idea, our simulator uses a flat rate with 20% to 70% down.")],
      actions: [car ? act.finance(car, lang) : { kind: "goto", hash: "#simulasi", label: say(lang, "Buka simulasi cicilan", "Open the finance simulator") }, act.visit(car ? [car] : [], lang)],
      chips: [chip.finance(lang), chip.visit(lang)],
    };
    return done(reply);
  }

  // Kunjungan, layanan, lokasi.
  if (has(w, K.visit)) return done(visitAnswer(cars.length > 0 ? cars : ctxCar ? [ctxCar] : [], w, lang));
  if (has(w, K.warranty)) {
    return done({ lang, text: [say(lang, "Ketentuan garansi tidak dimuat di situs konsep ini. Di showroom sungguhan, garansi mengikuti pabrikan dan diler resminya.", "Warranty terms are not part of this concept site. At a real showroom, they follow the manufacturer and its official dealer.")], chips: [chip.services(lang), chip.visit(lang)] });
  }
  if (has(w, K.insurance)) {
    return done({ lang, text: [say(lang, "Simulasi cicilan di sini belum termasuk asuransi, biaya administrasi, dan pajak tahunan. Angkanya ilustrasi saja.", "The finance estimate here excludes insurance, admin fees and annual tax. The figures are illustrative only.")], chips: [chip.finance(lang), chip.services(lang)] });
  }
  if (has(w, K.tradein)) return done(serviceAnswer(1, lang));
  if (has(w, K.protect)) return done(serviceAnswer(4, lang));
  if (has(w, K.papers)) return done(serviceAnswer(3, lang));
  if (has(w, K.delivery)) return done(serviceAnswer(2, lang));
  if (has(w, K.care)) return done(serviceAnswer(5, lang));
  if (has(w, K.services)) {
    const items = COPY[lang].services.items;
    return done({
      lang,
      text: [say(lang, `Setelah Anda memilih mobil, tim kami mengurus enam hal: ${listing(items.map((item) => item.title.toLowerCase()), lang)}.`, `Once you have chosen a car, our team takes care of six things: ${listing(items.map((item) => item.title.toLowerCase()), lang)}.`)],
      actions: [{ kind: "goto", hash: "#layanan", label: say(lang, "Lihat semua layanan", "See all services") }],
      chips: [say(lang, "Tukar tambah", "Trade-in"), say(lang, "Pengiriman ke luar kota", "Delivery to another city"), say(lang, "Perlindungan cat", "Paint protection")],
    });
  }
  if (has(w, K.priceReal)) return done(faqAnswer(3, lang));
  if (has(w, K.maker)) {
    return done({
      lang,
      text: [say(lang, "Situs konsep ini dibuat oleh ADFA STONES, studio yang membuat situs, chatbot, dan dasbor untuk usaha di Indonesia. Situs seperti ini juga bisa dibuat untuk showroom Anda.", "This concept site was made by ADFA STONES, a studio that builds websites, chatbots and dashboards for businesses in Indonesia. A site like this can be built for your showroom too.")],
      actions: [makerLink(lang)],
      chips: [chip.list(lang), chip.visit(lang)],
    });
  }
  if ((has(w, K.where) || has(w, K.hours)) && !attrs.includes("origin")) return done(placeAnswer(cars[0] ?? null, lang));
  if (has(w, K.contact) || has(w, K.human)) {
    return done({
      lang,
      text: [say(lang, "Arka Motor Gallery adalah situs konsep, jadi tidak ada nomor telepon, WhatsApp, atau staf sungguhan di baliknya. Cara tercepat di sini adalah membuat jadwal kunjungan privat. Untuk membuat situs seperti ini bagi usaha Anda, hubungi ADFA STONES.", "Arka Motor Gallery is a concept site, so there is no real phone number, WhatsApp or staff behind it. The quickest route here is to book a private viewing. To have a site like this built for your business, contact ADFA STONES.")],
      actions: [act.visit(ctxCar ? [ctxCar] : [], lang), makerLink(lang)],
      chips: [chip.visit(lang), chip.hours(lang)],
    });
  }
  if (cars.length === 0 && has(w, K.privacy)) return done(faqAnswer(4, lang));
  if (cars.length === 0 && has(w, K.accuracy)) return done(faqAnswer(2, lang));
  if (cars.length === 0 && has(w, K.images)) return done(faqAnswer(1, lang));
  if (cars.length === 0 && has(w, K.real)) return done(faqAnswer(0, lang, { actions: [makerLink(lang)] }));
  if (has(w, K.stock)) {
    return done({ lang, text: [say(lang, "Kesembilan mobil di katalog dipajang di hall masing-masing sebagai unit baru. Karena ini situs konsep, tidak ada stok atau unit bekas sungguhan.", "All nine cars in the catalogue are shown in their halls as new units. As this is a concept site, there is no real stock or used inventory.")], actions: [act.catalog(lang)], chips: [chip.list(lang), chip.visit(lang)] });
  }
  if (has(w, K.discount)) {
    const car = cars[0] ?? ctxCar;
    return done({ lang, text: [say(lang, "Semua harga di sini ilustrasi, jadi tidak ada promo atau potongan sungguhan. Yang bisa saya bantu adalah gambaran cicilannya.", "Every price here is illustrative, so there are no real promotions or discounts. What I can offer is an instalment estimate.")], actions: [car ? act.finance(car, lang) : { kind: "goto", hash: "#simulasi", label: say(lang, "Buka simulasi cicilan", "Open the finance simulator") }], chips: [chip.finance(lang), chip.cheapest(lang)] });
  }

  // Merek lain tanpa mobil galeri.
  if (other && cars.length === 0) {
    return done({ ...listAnswer(lang), text: [otherNote!, ...listAnswer(lang).text] });
  }

  // Satu mobil disebut: jawab hal yang ditanyakan.
  if (cars.length === 1) {
    const car = cars[0];
    if (named && named.car.id === car.id) return done(colourAnswer(car, [], false, lang, named.paint));
    if (families.length > 0 || matte) return done(colourAnswer(car, families, matte, lang));
    return done(carAnswer(car, attrs, lang, otherNote));
  }

  // Peringkat dan anggaran.
  if (cue && metric) return done(ranking(metric, hall, lang));
  if (budget) return done(budgetAnswer(budget, hall, lang));

  // Lanjutan tentang mobil yang sedang dibahas.
  const thisCar = has(w, ["mobil ini", "mobil itu", "mobilnya", "the car", "this car", "that car", "this one", "that one", "yang ini", "yang itu"]);
  const generic = !thisCar && has(w, ["cars", "which", "mana", "mobil apa", "mobil yang", "ada mobil", "any car", "any cars", "semua", "all"]);
  if ((families.length > 0 || matte) && !named && !thisCar && (generic || has(w, ["mobil", "car"]))) return done(colourSearch(families, matte, lang));
  const follow = ctxCar !== null && !generic && !has(w, K.list) && !has(w, K.recommend);
  if (named && (follow || attrs.includes("colour") || count <= 3)) return done(colourAnswer(named.car, [], false, lang, named.paint));
  if (follow && (families.length > 0 || matte)) return done(colourAnswer(ctxCar!, families, matte, lang));
  const pointing = thisCar || /nya /.test(w) || has(w, ["it", "its", "ini", "itu", "dia", "this", "that"]);
  const needy = hall !== null || (["seven", "family", "offroad", "daily", "luxury"] as Need[]).some((need) => has(w, NEED[need]));
  if (follow && attrs.length > 0 && (pointing || !needy)) return done(carAnswer(ctxCar!, attrs, lang));
  if (families.length > 0 || matte) return done(colourSearch(families, matte, lang));

  // Kebutuhan dan hall.
  for (const need of ["seven", "flood", "electric", "diesel", "daily", "luxury"] as Need[]) if (has(w, NEED[need])) return done(needAnswer(need, lang));
  if (hall === "keluarga" || has(w, NEED.family)) return done(needAnswer("family", lang));
  if (hall === "jelajah" || has(w, NEED.offroad)) return done(needAnswer("offroad", lang));
  if (metric && !hall) return done(ranking(metric, null, lang));
  if (hall === "sport" || has(w, NEED.speed)) return done(needAnswer("speed", lang));

  if (has(w, K.howColour) || attrs.includes("colour")) {
    return done({
      lang,
      text: [say(lang, "Setiap mobil punya enam warna cat. Ketuk titik warna di kartu mobil, di film, atau di studio, dan catnya berganti saat itu juga dengan pantulan yang tetap sama. Sebut saja mobil dan warnanya, misalnya \"Ferrari biru\".", "Each car has six paint colours. Tap a colour dot on a car card, in the film or in the studio, and the paint changes on the spot with the same reflections. Or just name a car and a colour, such as \"blue Ferrari\".")],
      chips: [say(lang, "Ferrari biru", "Blue Ferrari"), say(lang, "Lamborghini ungu", "Purple Lamborghini"), say(lang, "G 63 doff", "Matte G 63")],
    });
  }
  if (has(w, K.rotate)) {
    const turning = CARS.filter((car) => SPIN[car.id]);
    return done({
      lang,
      text: [turning.length === CARS.length
        ? say(lang, "Semua mobil bisa diputar dari sisi depan sampai belakang, langsung di film galeri atau di studio: cukup geser mobilnya ke kiri atau kanan.", "Every car can be turned from its nose round to the tail, right in the gallery film or in the studio: just drag it left or right.")
        : say(lang, `Mobil bisa diputar dengan menggesernya ke kiri atau kanan. Saat ini yang bisa diputar: ${listing(turning.map(full), lang)}. Putaran mobil lainnya sedang disiapkan.`, `You turn a car by dragging it left or right. Right now these can be turned: the ${listing(turning.map(full), lang)}. The others are still being prepared.`)],
      actions: turning.slice(0, 2).map((car) => act.studio(car, lang)),
      chips: turning.slice(0, 3).map((car) => chip.about(car, lang)),
    });
  }
  if (has(w, K.catalog)) {
    return done({ lang, text: [say(lang, "Katalog memuat kesembilan mobil. Anda bisa menyaringnya per hall, mengurutkan, lalu membuka tiap mobil satu layar penuh.", "The catalogue holds all nine cars. You can filter by hall, sort, then open each car full screen.")], actions: [act.catalog(lang)], chips: [chip.list(lang), chip.fastest(lang)] });
  }
  if (has(w, K.list) || has(w, K.listLoose) || attrs.includes("price") || attrs.includes("spec")) return done(listAnswer(lang));
  if (has(w, K.language)) {
    const other = COPY[pageLang];
    return done({ lang, text: [say(lang, "Saya mengerti bahasa Indonesia dan Inggris, jadi tulis saja dengan bahasa yang Anda suka. Seluruh halaman juga tersedia dalam dua bahasa.", "I understand both English and Indonesian, so write in whichever you prefer. The whole page comes in both languages too.")], actions: [{ kind: "link", href: other.otherLangHref, label: say(lang, `Buka halaman ${other.otherLang}`, `Open the ${other.otherLang} page`) }] });
  }
  if (has(w, K.recommend) && !(count <= 2 && has(w, K.thanks))) return done(askNeed(lang));
  if (has(w, K.identity)) {
    return done({
      lang,
      text: [say(lang, "Saya concierge digital Arka Motor Gallery. Saya menjawab langsung dari data galeri ini, jadi cepat dan tidak mengarang angka. Saya bisa membantu soal harga, spesifikasi, warna, perbandingan, cicilan, dan jadwal kunjungan.", "I am the digital concierge of Arka Motor Gallery. I answer straight from the gallery's own data, so I am quick and never make up a figure. I can help with prices, specs, colours, comparisons, instalments and private viewings.")],
      chips: starters(lang),
    });
  }
  if (has(w, K.bye)) return done({ lang, text: [say(lang, "Sampai jumpa. Pintu galeri selalu terbuka untuk Anda.", "See you soon. The gallery doors are always open for you.")] });
  if (has(w, K.thanks)) return done({ lang, text: [say(lang, "Sama-sama. Kalau ada yang ingin ditanyakan lagi, saya di sini.", "My pleasure. If anything else comes to mind, I am right here.")], chips: ctxCar ? [chip.itsFinance(lang), chip.visit(lang)] : [chip.list(lang), chip.visit(lang)] });
  if (has(w, K.greet)) return done({ lang, text: [say(lang, "Halo, selamat datang di Arka. Ada mobil yang sedang Anda cari?", "Hello, and welcome to Arka. Is there a car you have in mind?")], chips: starters(lang) });
  return done(fallback(lang));
}
