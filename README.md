# Arka Motor Gallery

[![CI](https://github.com/Avalon2222/arka-motor-gallery/actions/workflows/ci.yml/badge.svg)](https://github.com/Avalon2222/arka-motor-gallery/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-a67c3d.svg)](LICENSE)

> **A glass pavilion, nine machines, one day of light.**
> Situs showroom mobil mewah yang dijelajahi dengan gulir: masuk dari atrium, berjalan melewati tiga hall, lalu mengganti warna cat mobilnya langsung di tempat.

**Demo:** https://avalon2222.github.io/arka-motor-gallery/ · [English](https://avalon2222.github.io/arka-motor-gallery/en/)

![Atrium Arka Motor Gallery](docs/screenshots/01-atrium.jpg)

## 🇬🇧 In English

Arka Motor Gallery is a concept website for a fictional luxury car showroom in South Jakarta. The page is a scroll-driven film: you enter a glass atrium at 9 am, walk through three halls (Sport, Terrain, Family) as the daylight moves from morning to dusk, and stop in front of nine cars. Every car can be repainted live in six colours with a sweep of light across the body, and the colour you pick follows you into the catalogue, the spec dossier, the comparison table and the booking ticket.

It is a static Next.js site with no backend. The film runs on a small hand-written WebGL compositor, and everything that can be computed (timeline, finance, booking, deep links) is plain TypeScript covered by tests. Indonesian is the default language, English lives at `/en/`.

This is a concept site, not an authorised dealer of any brand. Brand and model names belong to their owners and are used as examples. Visuals are illustrative renders, and prices and schedules are fictional.

## Tentang proyek ini

Kebanyakan situs showroom berhenti di daftar stok dan tombol WhatsApp. Di sini idenya dibalik: situsnya sendiri yang menjadi kunjungan. Pengunjung menggulir seperti berjalan kaki, dari pintu atrium pukul 09.00 sampai lampu dinyalakan pukul 19.00, dan setiap hall punya cahaya dan materialnya sendiri.

Arka Motor Gallery adalah showroom fiktif di Jakarta Selatan. Proyek ini dibuat sebagai contoh bagaimana situs sebuah showroom bisa terasa semewah ruangannya.

| Hall | Waktu | Mobil |
| --- | --- | --- |
| I · Sport | 10.40, cahaya pagi | Ferrari 296 GTB, Lamborghini Revuelto, McLaren 750S |
| II · Jelajah | 13.15, matahari tinggi | Mercedes-AMG G 63, Land Rover Defender 110 V8, Jeep Wrangler Rubicon |
| III · Keluarga | 16.50, menjelang senja | Range Rover SV, Cadillac Escalade-V, Toyota Land Cruiser 300 GR Sport |

## Yang bisa dicoba

- **Film gulir 14 perhentian.** Atrium, lalu tiap hall terbuka sebagai tiga panel yang bisa disorot dan diklik, lalu satu mobil per layar dengan angka yang menghitung naik.
- **Ganti warna cat langsung di gambar.** Enam warna per mobil, 54 kombinasi. Cat baru menyapu badan mobil mengikuti kilau cahaya, sementara pantulan lantai, kaca, dan velg tetap seperti aslinya.
- **Warna ikut ke mana-mana.** Pilihan warna terbawa ke katalog, dossier, tabel banding, simulasi, dan tiket kunjungan.
- **Katalog** dengan saringan per hall dan urutan harga, tenaga, atau akselerasi.
- **Dossier spesifikasi** per mobil: performa, dimensi, kabin, dan perkiraan cicilan.
- **Bandingkan sampai tiga mobil.** Angka terbaik di tiap baris diberi tanda.
- **Simulasi pembiayaan** dengan uang muka dan tenor yang bisa digeser.
- **Atur kunjungan privat.** Pilih mobil, hari, dan jam dengan cahaya terbaik untuk hall-nya, lalu simpan ke kalender (.ics) atau kirim lewat WhatsApp.
- **Tautan yang bisa dibagikan.** `?mobil=ferrari-296-gtb&warna=blu-corsa` membuka mobil dengan warna itu, `?bandingkan=a,b,c` membuka tabel banding.
- **Dua bahasa**, Indonesia dan Inggris.

| | |
| --- | --- |
| ![Hall Sport](docs/screenshots/02-hall-sport.jpg) | ![Cat baru menyapu badan mobil](docs/screenshots/03-ganti-warna.jpg) |
| ![Hall Jelajah](docs/screenshots/04-hall-jelajah.jpg) | ![Dossier](docs/screenshots/05-dossier.jpg) |
| ![Katalog](docs/screenshots/06-katalog.jpg) | ![Tabel banding](docs/screenshots/07-bandingkan.jpg) |
| ![Simulasi pembiayaan](docs/screenshots/08-simulasi.jpg) | ![Tiket kunjungan](docs/screenshots/09-kunjungan.jpg) |

![Tampilan ponsel](docs/screenshots/10-ponsel.jpg)

## Cara kerjanya

**Film.** Halaman film adalah satu `<canvas>` yang menempel di layar selama pengunjung menggulir. Posisi gulir diubah menjadi angka `u` dari 0 sampai 13, lalu `src/film/timeline.ts` menghitung lapisan gambar apa saja yang tampil, di kotak mana, dan dengan kamera seperti apa. Berkas itu murni hitungan tanpa DOM, jadi seluruh film bisa diuji di Node untuk tujuh ukuran layar. `src/film/gl.ts` menggambar lapisannya dengan WebGL, dan `src/film/engine.ts` menghubungkan gulir, kursor, dan teks di atasnya.

**Ganti warna.** Setiap mobil dirender dengan cat merah. Dari gambar itu dibuat peta cat: seberapa banyak tiap piksel berasal dari cat, dan sisanya (pantulan, bayangan, kaca) disimpan terpisah. Di browser, shader memisahkan piksel menjadi `cat × warna + sisa`, mengganti warnanya, lalu menyusunnya kembali. Karena pantulan tidak ikut diwarnai, hitam tetap berkilau dan putih tetap punya bayangan. Peta kedalaman dipakai untuk paralaks halus saat kursor bergerak.

**Tanpa server.** Situs ini diekspor sebagai berkas statis (`output: "export"`). Formulir kunjungan tidak mengirim data ke mana pun; tiketnya dibuat di browser.

**Cadangan.** Bila perangkat meminta animasi dikurangi atau WebGL tidak tersedia, film diganti versi ringan berupa daftar hall dengan foto dan pilihan warna yang sama.

## Menjalankan di komputer sendiri

Perlu Node.js 22 atau lebih baru.

```bash
npm ci
npm run dev        # http://localhost:3000
```

```bash
npm run typecheck  # periksa tipe
npm test           # 73 tes: film, cat, pembiayaan, jadwal, tautan, isi
npm run build      # hasil statis di folder out/
```

Untuk dipasang di subfolder (misalnya GitHub Pages), isi `NEXT_PUBLIC_BASE_PATH` sebelum build.

## Susunan folder

```
src/
  app/          halaman / (Indonesia) dan /en/ (Inggris), gaya global
  film/         timeline, mesin gulir, kompositor WebGL, komponen film
  components/   katalog, dossier, banding, simulasi, kunjungan, header, footer
  content/      data sembilan mobil, warna cat, dan seluruh teks dua bahasa
  lib/          hitungan murni: pembiayaan, jadwal, format, tautan, status
public/
  film/         gambar atrium
  cars/         gambar tiap mobil beserta peta cat dan peta kedalaman
  stills/       foto katalog untuk 54 kombinasi warna
tests/          tes Node bawaan, tanpa pustaka tambahan
```

## Catatan data

- Spesifikasi mengacu pada data pabrikan dan media otomotif untuk pasar global per Desember 2026, dan bisa berbeda per negara serta tahun model. Angka yang tidak dirilis pabrikan ditulis apa adanya sebagai tidak dirilis, bukan dikira-kira.
- Harga, bunga, dan jadwal adalah ilustrasi.
- Seluruh visual adalah render ilustrasi. Nama warna mengikuti gaya penamaan tiap merek, tetapi tampilan warnanya adalah pendekatan.
- Arka Motor Gallery bukan diler resmi merek mana pun. Nama dan logo merek adalah milik pemiliknya masing-masing.

## Lisensi

Kode di repositori ini berlisensi [MIT](LICENSE).

Dibuat oleh [ADFA STONES](https://adfastones.com).
