import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ALIASES, EMPTY, SHORT, answer, familyOf, guessLang, starters, welcome, type Ctx, type Reply } from "../src/concierge/brain.ts";
import { distance, has, near, readBudget, readDp, readTenor, words } from "../src/concierge/text.ts";
import { CARS, carById, paintsOf } from "../src/content/cars.ts";
import type { Lang } from "../src/content/site.ts";
import { simulate } from "../src/lib/finance.ts";
import { fmtPrice, fmtShort } from "../src/lib/format.ts";

const ask = (text: string, lang: Lang = "id", ctx: Ctx = EMPTY) => answer(text, lang, ctx);
const SPIN = JSON.parse(readFileSync(new URL("../src/content/spin.json", import.meta.url), "utf8")) as Record<string, { arc?: string }>;
const flat = (reply: Reply) => reply.text.join(" ");

/** Menjalankan percakapan berurutan dan mengembalikan jawaban terakhir. */
function talk(lines: string[], lang: Lang = "id") {
  let ctx = EMPTY;
  let last = ask("", lang);
  for (const line of lines) {
    last = ask(line, lang, ctx);
    ctx = last.ctx;
  }
  return last;
}

const SAMPLES: Record<Lang, string[]> = {
  id: [
    "halo",
    "mobil apa aja yang ada",
    "harga ferrari berapa",
    "warnanya apa aja",
    "yang biru dong",
    "cicilannya gimana",
    "dp 50% tenor 3 tahun",
    "bandingkan dengan lambo",
    "paling kencang yang mana",
    "suv paling murah",
    "mobil buat keluarga 7 orang",
    "budget 5 miliar",
    "di atas 10 M",
    "g wagon warna doff",
    "mobil warna kuning",
    "yang cocok buat banjir",
    "jam buka",
    "test drive bisa?",
    "ini beneran ada ga",
    "siapa yang bikin web ini",
    "tukar tambah bisa?",
    "ada porsche?",
    "lu AI bukan",
    "rekomendasi dong",
    "buat harian enaknya apa",
    "mau yang mewah buat sopir",
    "ada mobil listrik?",
    "bisa diputar ga mobilnya",
    "layanan apa saja?",
    "bisa nego ga",
    "ready stock?",
    "ada wa nya?",
    "hitung cicilan",
    "bandingkan",
    "katalog",
    "makasih bro",
  ],
  en: [
    "hi there",
    "which cars do you have?",
    "how much is the lambo",
    "what colours does it come in",
    "show it in purple",
    "estimate its instalments",
    "40% down over 5 years",
    "compare with the ferrari",
    "which one is the fastest?",
    "most powerful suv",
    "something for the family",
    "under 6 billion",
    "g63 vs defender vs wrangler",
    "matte G 63",
    "yellow cars",
    "where are you located",
    "can I book a test drive",
    "is this a real dealership",
    "who built this site",
    "do you have a porsche 911",
    "are you an AI",
    "I need a car for off-road",
    "electric cars?",
    "what services are there?",
    "any discount?",
    "recommend me a car",
    "compare",
    "thanks!",
  ],
};

test("teks dirapikan menjadi kata utuh", () => {
  assert.equal(words("  Harga G-63, berapa?? "), " harga g 63 berapa ");
  assert.equal(words("Café Über"), " cafe uber ");
  assert.ok(has(words("harganya berapa"), ["harga*"]));
  assert.ok(!has(words("berharga"), ["harga*"]));
  assert.ok(has(words("land cruiser"), ["land cruiser"]));
  assert.ok(!has(words("land rover"), ["land cruiser"]));
});

test("salah ketik satu atau dua huruf masih dikenali", () => {
  assert.equal(distance("ferari", "ferrari"), 1);
  assert.equal(distance("lamborgini", "lamborghini"), 1);
  assert.equal(distance("mclaern", "mclaren"), 1);
  assert.equal(near("lamborgini", ["lamborghini", "ferrari"]), "lamborghini");
  assert.equal(near("toyo", ["toyota"]), null, "kata pendek tidak ditebak");
  assert.equal(ask("mobil warna orange").ctx.car, null, "nama warna tidak dikira nama mobil");
  assert.equal(near("harga", ["ferrari"]), null);
  for (const [typo, id] of [
    ["ferari", "ferrari-296-gtb"],
    ["lamborgini", "lamborghini-revuelto"],
    ["maclaren", "mclaren-750s"],
    ["escalde", "cadillac-escalade-v"],
    ["rubikon", "jeep-wrangler-rubicon"],
    ["defendr", "land-rover-defender-110"],
  ]) {
    assert.equal(ask(typo).ctx.car, id, typo);
  }
});

test("anggaran, uang muka, dan tenor terbaca dari kalimat", () => {
  assert.deepEqual(readBudget("budget 5 miliar"), { amount: 5, dir: "max" });
  assert.deepEqual(readBudget("di bawah 3,5 M"), { amount: 3.5, dir: "max" });
  assert.deepEqual(readBudget("di atas 10 miliar"), { amount: 10, dir: "min" });
  assert.deepEqual(readBudget("over 12.5 billion"), { amount: 12.5, dir: "min" });
  assert.deepEqual(readBudget("800 juta"), { amount: 0.8, dir: "max" });
  assert.equal(readBudget("mclaren 750s"), null);
  assert.equal(readBudget("g 63"), null);
  assert.equal(readDp("dp 30%"), 30);
  assert.equal(readDp("uang muka 40 persen"), 40);
  assert.equal(readDp("25% down"), 25);
  assert.equal(readDp("ferrari 296"), null);
  assert.equal(readTenor("tenor 3 tahun"), 36);
  assert.equal(readTenor("60 bulan"), 60);
  assert.equal(readTenor("over 5 years"), 60);
  assert.equal(readTenor("wrangler 4x4"), null);
});

test("bahasa jawaban mengikuti bahasa pertanyaan", () => {
  assert.equal(guessLang("how much is the ferrari", "id"), "en");
  assert.equal(guessLang("harga ferrari berapa", "en"), "id");
  assert.equal(guessLang("ferrari", "id"), "id");
  assert.equal(guessLang("ferrari", "en"), "en");
  assert.equal(ask("how much is the ferrari", "id").reply.lang, "en");
  assert.equal(ask("harganya berapa", "en").reply.lang, "id");
});

test("tiap mobil punya sebutan dan nama ringkas, dan semua sebutan menunjuk mobilnya", () => {
  for (const car of CARS) {
    assert.ok(SHORT[car.id], `nama ringkas ${car.id}`);
    assert.ok((ALIASES[car.id] ?? []).length > 0, `sebutan ${car.id}`);
    for (const alias of ALIASES[car.id]) assert.equal(ask(alias).ctx.car, car.id, `"${alias}"`);
    assert.equal(ask(`${car.marque} ${car.model}`).ctx.car, car.id);
    assert.equal(ask(`tell me about the ${SHORT[car.id]}`, "en").ctx.car, car.id);
  }
});

test("cat dikelompokkan ke keluarga warna yang benar", () => {
  const family = (id: string, slug: string) => familyOf(paintsOf(id).find((paint) => paint.slug === slug)!);
  assert.equal(family("ferrari-296-gtb", "rosso-corsa"), "red");
  assert.equal(family("ferrari-296-gtb", "giallo-modena"), "yellow");
  assert.equal(family("ferrari-296-gtb", "blu-corsa"), "blue");
  assert.equal(family("ferrari-296-gtb", "bianco-avus"), "white");
  assert.equal(family("ferrari-296-gtb", "verde-british"), "green");
  assert.equal(family("ferrari-296-gtb", "nero-daytona"), "black");
  assert.equal(family("lamborghini-revuelto", "viola-pasifae"), "purple");
  assert.equal(family("mclaren-750s", "papaya-spark"), "orange");
  assert.equal(family("mercedes-amg-g-63", "olive-magno"), "green");
  assert.equal(family("mercedes-amg-g-63", "classic-grey"), "grey");
  assert.equal(family("range-rover-sv", "batumi-gold"), "gold");
  assert.equal(family("range-rover-sv", "belgravia-green"), "green");
  assert.equal(family("cadillac-escalade-v", "midnight-sky"), "blue");
  for (const car of CARS) {
    const whites = paintsOf(car.id).filter((paint) => /white|bianco/i.test(paint.name));
    for (const paint of whites) assert.equal(familyOf(paint), "white", `${car.id} ${paint.name}`);
    const blacks = paintsOf(car.id).filter((paint) => /black|nero/i.test(paint.name));
    for (const paint of blacks) assert.equal(familyOf(paint), "black", `${car.id} ${paint.name}`);
  }
});

test("harga dan angka utama tiap mobil dijawab dari data yang sama dengan halaman", () => {
  for (const car of CARS) {
    for (const lang of ["id", "en"] as Lang[]) {
      const price = ask(lang === "id" ? `harga ${car.marque} ${car.model}` : `price of the ${car.marque} ${car.model}`, lang).reply;
      assert.ok(flat(price).includes(fmtPrice(car.price, lang)), `${car.id} ${lang}`);
      assert.deepEqual(price.cars, [car.id]);
    }
    const power = ask(`tenaga ${car.marque} ${car.model}`).reply;
    assert.ok(flat(power).includes(`${car.powerUnit}`) && flat(power).includes(String(car.torque)), car.id);
  }
  assert.match(flat(ask("0-100 wrangler").reply), /tidak merilis/);
  assert.match(flat(ask("kecepatan puncak escalade").reply), /dibatasi/);
  assert.match(flat(ask("defender bisa nerjang banjir ga").reply), /900 mm/);
  assert.match(flat(ask("ferrari bisa offroad?").reply), /tidak dirancang/);
  assert.match(flat(ask("gtb dirakit dimana").reply), /Maranello/);
});

test("cicilan sama dengan simulasi di halaman", () => {
  const car = carById("land-rover-defender-110")!;
  const out = ask("cicilan defender dp 40% tenor 3 tahun").reply;
  const plan = simulate(car.price * 1e9, 40, 36);
  assert.ok(flat(out).includes(fmtShort(plan.monthly, "id")));
  assert.ok(flat(out).includes(fmtShort(plan.dp, "id")));
  const action = out.actions?.find((item) => item.kind === "finance");
  assert.deepEqual(action && action.kind === "finance" ? [action.car, action.dp, action.tenor] : null, [car.id, 40, 36]);

  const clamped = ask("cicilan ferrari dp 5% 10 tahun").reply;
  const edge = clamped.actions?.find((item) => item.kind === "finance");
  assert.deepEqual(edge && edge.kind === "finance" ? [edge.dp, edge.tenor] : null, [20, 60]);
  assert.match(flat(clamped), /20% sampai 70%/);

  const asking = ask("hitung cicilan").reply;
  assert.equal(asking.cars, undefined);
  assert.ok((asking.chips ?? []).length >= 3);
});

test("dua atau tiga mobil langsung dibandingkan", () => {
  const two = ask("mending g63 atau defender").reply;
  assert.deepEqual(two.table?.head, ["G 63", "Defender"]);
  assert.equal(two.table?.rows.length, 6);
  const three = ask("lamborgini vs ferari vs mclaren").reply;
  assert.equal(three.table?.head.length, 3);
  const action = three.actions?.find((item) => item.kind === "compare");
  assert.deepEqual(action && action.kind === "compare" ? action.cars : null, ["lamborghini-revuelto", "ferrari-296-gtb", "mclaren-750s"]);
  const hall = ask("bandingkan tiga penjelajah").reply;
  assert.deepEqual(hall.table?.head, ["G 63", "Defender", "Wrangler"]);
  const follow = talk(["ferrari", "bandingkan dengan lambo"]).reply;
  assert.deepEqual(follow.table?.head, ["296 GTB", "Revuelto"]);
  assert.equal(ask("bandingkan").reply.table, undefined, "tanpa mobil, concierge bertanya dulu");
});

test("peringkat dan anggaran mengambil mobil yang tepat", () => {
  assert.equal(ask("paling kencang yang mana").ctx.car, "lamborghini-revuelto");
  assert.equal(ask("which one is the fastest?", "en").ctx.car, "lamborghini-revuelto");
  assert.equal(ask("yang paling murah").ctx.car, "jeep-wrangler-rubicon");
  assert.equal(ask("yang paling mahal apa").ctx.car, "lamborghini-revuelto");
  assert.equal(ask("suv paling murah").ctx.car, "toyota-land-cruiser-300");
  assert.equal(ask("most powerful suv", "en").ctx.car, "cadillac-escalade-v");
  assert.equal(ask("torsi paling besar").ctx.car, "cadillac-escalade-v");
  assert.equal(ask("yang cocok buat banjir").ctx.car, "land-rover-defender-110");
  assert.deepEqual(ask("budget 5 miliar").reply.cars, ["toyota-land-cruiser-300", "jeep-wrangler-rubicon"]);
  assert.deepEqual(ask("under 6 billion", "en").reply.cars?.length, 3);
  assert.match(flat(ask("di bawah 1 miliar").reply), /belum ada/);
  assert.deepEqual(ask("mobil buat keluarga 7 orang").reply.cars, ["cadillac-escalade-v", "toyota-land-cruiser-300"]);
});

test("warna yang diminta langsung dipasang", () => {
  assert.deepEqual(ask("ferrari biru").reply.apply, { car: "ferrari-296-gtb", paint: "blu-corsa" });
  assert.deepEqual(ask("purple lamborghini", "en").reply.apply, { car: "lamborghini-revuelto", paint: "viola-pasifae" });
  assert.deepEqual(ask("g wagon warna doff").reply.apply, { car: "mercedes-amg-g-63", paint: "olive-magno" });
  assert.deepEqual(ask("papaya spark").reply.apply, { car: "mclaren-750s", paint: "papaya-spark" });
  assert.deepEqual(talk(["lambo", "yang hijau dong"]).reply.apply, { car: "lamborghini-revuelto", paint: "verde-selvans" });
  const none = ask("ferrari ungu").reply;
  assert.equal(none.apply, undefined);
  assert.match(flat(none), /belum ada pilihan ungu/);
  const search = ask("mobil warna kuning").reply;
  assert.equal(search.apply, undefined);
  assert.equal(search.actions?.length, 4);
  for (const reply of [ask("ferrari biru").reply, ask("papaya spark").reply]) {
    const action = reply.actions?.find((item) => item.kind === "studio");
    assert.ok(action && action.kind === "studio" && action.paint === reply.apply?.paint);
  }
});

test("pertanyaan lanjutan memakai mobil yang sedang dibahas", () => {
  assert.equal(talk(["lambo", "harganya berapa"]).reply.cars?.[0], "lamborghini-revuelto");
  assert.match(flat(talk(["lambo", "top speed?"]).reply), /350 km\/h/);
  assert.match(flat(talk(["escalade", "muat berapa orang"]).reply), /7/);
  assert.match(flat(talk(["mclaren", "warnanya apa aja"]).reply), /Papaya Spark/);
  assert.equal(talk(["ferrari", "cicilannya"]).reply.actions?.[0].kind, "finance");
  assert.equal(talk(["ferrari", "untuk medan berat"]).ctx.car, "mercedes-amg-g-63", "pertanyaan umum tidak ditarik ke mobil terakhir");
  assert.equal(talk(["g 63", "ada mobil listrik?"]).reply.cars?.length, 2);
  assert.equal(talk(["ferrari", "mobil warna kuning"]).reply.apply, undefined);
});

test("merek di luar galeri dijawab jujur", () => {
  const out = ask("ada porsche?").reply;
  assert.match(out.text[0], /Porsche belum ada/);
  assert.equal(out.fallback, undefined);
  assert.match(ask("bmw ada?").reply.text[0], /BMW/);
  const mixed = ask("ferrari sf90 ada?").reply;
  assert.match(mixed.text[0], /SF90 belum ada/);
  assert.deepEqual(mixed.cars, ["ferrari-296-gtb"]);
});

test("soal galeri, layanan, dan situs konsep", () => {
  assert.match(flat(ask("jam buka").reply), /Selasa sampai Minggu/);
  assert.match(flat(ask("alamatnya dimana").reply), /fiktif/);
  assert.match(flat(ask("where are you located", "en").reply), /Senopati/);
  assert.match(flat(ask("ini beneran ada ga").reply), /situs konsep/);
  assert.match(flat(ask("siapa yang bikin web ini").reply), /ADFA STONES/);
  assert.equal(ask("siapa yang bikin web ini").reply.actions?.[0].kind, "link");
  assert.match(flat(ask("tukar tambah bisa?").reply), /Tukar tambah/);
  assert.match(flat(ask("stnk diurus?").reply), /STNK/);
  assert.match(flat(ask("kirim ke surabaya bisa?").reply), /truk tertutup/);
  assert.match(flat(ask("test drive bisa?").reply), /test drive/);
  assert.equal(ask("mau booking").reply.actions?.[0].kind, "visit");
  assert.match(flat(ask("lu AI bukan").reply), /data galeri/);
  assert.match(flat(ask("ada wa nya?").reply), /situs konsep/);
});

test("mobil dikenali tetapi pertanyaannya tidak: ditandai sebagai tebakan", () => {
  for (const line of ["ferrari ada sunroof ga?", "sejarah lamborghini", "does the g63 have massage seats"]) {
    const out = ask(line).reply;
    assert.equal(out.guess, true, line);
    assert.equal(out.cars?.length, 1, line);
    assert.equal(out.fallback, undefined, line);
  }
  for (const line of ["ferrari", "lamborgini", "info g63 dong", "tell me about the mclaren", "kalau land cruiser gimana", "range rover sv", "harga ferrari", "ferrari biru", "tenaga wrangler berapa", "how fast is the lambo", "escalade muat berapa orang", "top speed mclaren berapa", "berapa harga defender", "0-100 g63", "what engine does the land cruiser have"]) {
    assert.equal(ask(line).reply.guess, undefined, line);
  }
  assert.equal(talk(["ferrari", "ada sunroof?"]).reply.fallback, true, "tanpa nama mobil, yang tidak dikenali tetap diakui");
  assert.equal(ask("ferrari sf90 ada?").reply.guess, undefined, "jawaban yang sudah punya catatan khusus bukan tebakan");
});

test("jawaban soal putaran mengikuti data putaran tiap mobil", () => {
  for (const car of CARS) {
    const text = flat(ask(`${car.marque} ${car.model} bisa diputar?`).reply);
    const spin = SPIN[car.id];
    if (!spin) assert.match(text, /sedang disiapkan/, car.id);
    else if (spin.arc === "front") {
      assert.match(text, /sisi depannya/, car.id);
      assert.doesNotMatch(text, /sampai belakang/, car.id);
    } else assert.match(text, /sampai belakang/, car.id);
  }
});

test("yang tidak dikenali diakui, bukan dikarang", () => {
  const out = ask("asdfgh qwerty").reply;
  assert.equal(out.fallback, true);
  assert.ok((out.chips ?? []).length > 0);
  assert.equal(ask("what's the weather", "en").reply.fallback, true);
  assert.equal(ask("   ").reply.fallback, undefined);
  assert.equal(ask("halo").reply.fallback, undefined);
});

test("semua jawaban utuh, dan tiap tombol serta saran menuju sesuatu yang ada", () => {
  const hashes = ["#katalog", "#bandingkan", "#simulasi", "#kunjungan", "#layanan"];
  for (const lang of ["id", "en"] as Lang[]) {
    let ctx = EMPTY;
    const check = (reply: Reply, from: string, after: Ctx) => {
      const body = JSON.stringify(reply);
      assert.ok(!/undefined|NaN|\[object/.test(body), `${from}: ${body.slice(0, 160)}`);
      assert.ok(reply.text.length > 0 && reply.text.every((line) => line.trim().length > 0), from);
      assert.equal((flat(reply).match(/\*\*/g) ?? []).length % 2, 0, `tanda tebal tidak berpasangan: ${from}`);
      for (const id of reply.cars ?? []) assert.ok(carById(id), `${from}: ${id}`);
      if (reply.apply) assert.ok(paintsOf(reply.apply.car).some((paint) => paint.slug === reply.apply!.paint), from);
      if (reply.table) for (const row of reply.table.rows) assert.equal(row.cells.length, reply.table.head.length, from);
      for (const action of reply.actions ?? []) {
        assert.ok(action.label.length > 0, from);
        if (action.kind === "studio") {
          assert.ok(carById(action.car), from);
          if (action.paint) assert.ok(paintsOf(action.car).some((paint) => paint.slug === action.paint), from);
        }
        if (action.kind === "compare" || action.kind === "visit") for (const id of action.cars) assert.ok(carById(id), from);
        if (action.kind === "compare") assert.ok(action.cars.length >= 2 && action.cars.length <= 3, from);
        if (action.kind === "finance") assert.ok(carById(action.car) && action.dp >= 20 && action.dp <= 70, from);
        if (action.kind === "goto") assert.ok(hashes.includes(action.hash), `${from}: ${action.hash}`);
        if (action.kind === "link") assert.ok(/^(https:\/\/|\/)/.test(action.href), from);
      }
      // Saran lanjutan harus dimengerti oleh concierge itu sendiri.
      for (const text of reply.chips ?? []) {
        const next = answer(text, lang, after).reply;
        assert.notEqual(next.fallback, true, `saran "${text}" (dari "${from}") tidak dimengerti`);
        assert.equal(next.lang, lang, `saran "${text}" dijawab dalam bahasa lain`);
      }
    };
    check(welcome(lang), "sambutan", EMPTY);
    assert.deepEqual(welcome(lang).chips, starters(lang));
    for (const line of SAMPLES[lang]) {
      const out = answer(line, lang, ctx);
      assert.equal(out.reply.lang, lang, `"${line}" dijawab dalam bahasa lain`);
      check(out.reply, line, out.ctx);
      ctx = out.ctx;
    }
    // Saran dari jawaban saran, satu lapis lebih dalam.
    for (const car of CARS) {
      const first = answer(`${car.marque} ${car.model}`, lang, EMPTY);
      check(first.reply, car.id, first.ctx);
      for (const text of first.reply.chips ?? []) {
        const second = answer(text, lang, first.ctx);
        check(second.reply, `${car.id} > ${text}`, second.ctx);
      }
    }
  }
});
