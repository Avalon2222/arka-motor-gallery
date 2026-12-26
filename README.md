# Arka Motor Gallery

[![CI](https://github.com/Avalon2222/arka-motor-gallery/actions/workflows/ci.yml/badge.svg)](https://github.com/Avalon2222/arka-motor-gallery/actions/workflows/ci.yml)
[![License: all rights reserved](https://img.shields.io/badge/license-all%20rights%20reserved-a67c3d.svg)](LICENSE)

> **A glass pavilion, nine machines, one day of light.**
> Situs showroom mobil mewah yang dijelajahi dengan gulir: masuk dari atrium, berjalan melewati tiga hall, lalu mengganti warna cat mobilnya langsung di tempat.

**Demo:** https://arka.adfastones.com · [English](https://arka.adfastones.com/en/)

![Atrium Arka Motor Gallery](docs/screenshots/01-atrium.jpg)

## 🇬🇧 In English

Arka Motor Gallery is a concept website for a fictional luxury car showroom in South Jakarta. The page is a scroll-driven film: you enter a glass atrium at 9 am, walk through three halls (Sport, Terrain, Family) as the daylight moves from morning to dusk, and stop in front of nine cars. Every car can be repainted live in six colours with a sweep of light across the body. Click a car, in the film or in the catalogue, and it opens full screen in the studio: drag to turn it around, repaint it at any angle, and read its spec sheet without leaving the car. The colour you pick follows you into the catalogue, the comparison table and the booking ticket. A concierge in the corner answers questions about price, paint, instalments and which car fits, straight from the gallery's own data, and can open the studio or fill in the finance simulator for you. Questions the data cannot answer go to an AI service that reads nothing but the gallery's own fact sheet.

It is a static Next.js site with no backend of its own. The film runs on a small hand-written WebGL compositor, and everything that can be computed (timeline, finance, booking, deep links) is plain TypeScript covered by tests. Indonesian is the default language, English lives at `/en/`.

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

- **Film gulir 11 perhentian.** Dari atrium, kamera mendekat satu kali ke barisan mobil yang terparkir. Setelah itu tiap gulir langsung berganti ke mobil berikutnya, satu mobil per layar dengan angka yang menghitung naik, dan nama hall muncul di mobil pertamanya.
- **Ganti warna cat langsung di gambar.** Enam warna per mobil, 54 kombinasi. Cat baru menyapu badan mobil mengikuti kilau cahaya, sementara pantulan lantai, kaca, dan velg tetap seperti aslinya.
- **Studio layar penuh.** Klik mobil mana pun di film atau katalog dan mobilnya tampil satu layar. Geser untuk memutarnya (mouse, jari, atau tombol panah), ganti catnya di sudut mana pun, dan buka lembar spesifikasinya di panel yang sama. Kesembilan mobil bisa diputar dari sisi depan sampai belakang.
- **Warna ikut ke mana-mana.** Pilihan warna terbawa ke katalog, studio, tabel banding, simulasi, dan tiket kunjungan.
- **Concierge Arka.** Tombol obrolan di sudut layar menjawab pertanyaan soal harga, warna, cicilan, perbandingan, sampai "mobil apa yang cocok untuk tujuh orang" dalam dua bahasa. Jawabannya bisa langsung dijalankan: membuka mobil di studio dengan warna yang diminta, mengisi simulasi, atau menyiapkan tabel banding.
- **Katalog** dengan saringan per hall dan urutan harga, tenaga, atau akselerasi.
- **Bandingkan sampai tiga mobil.** Angka terbaik di tiap baris diberi tanda.
- **Simulasi pembiayaan** dengan uang muka dan tenor yang bisa digeser.
- **Atur kunjungan privat.** Pilih mobil, hari, dan jam dengan cahaya terbaik untuk hall-nya, lalu simpan ke kalender (.ics) atau kirim lewat WhatsApp.
- **Tautan yang bisa dibagikan.** `?mobil=ferrari-296-gtb&warna=blu-corsa` membuka mobil dengan warna itu, `?bandingkan=a,b,c` membuka tabel banding.
- **Navigasi yang meluncur.** Menu atas membawa halaman ke bagiannya dengan gerakan halus. Dari bagian bawah, kembali ke atas tidak memutar ulang film: adegannya ditahan di satu bingkai selama halaman bergerak.
- **Dua bahasa**, Indonesia dan Inggris.

| | |
| --- | --- |
| ![Mobil pertama Hall Sport](docs/screenshots/02-mobil-pertama.jpg) | ![Cat baru menyapu badan mobil](docs/screenshots/03-ganti-warna.jpg) |
| ![Mobil pertama Hall Jelajah](docs/screenshots/04-hall-jelajah.jpg) | ![Studio: mobil diputar dan dicat ulang](docs/screenshots/05-studio.jpg) |
| ![Katalog](docs/screenshots/06-katalog.jpg) | ![Tabel banding](docs/screenshots/07-bandingkan.jpg) |
| ![Simulasi pembiayaan](docs/screenshots/08-simulasi.jpg) | ![Tiket kunjungan](docs/screenshots/09-kunjungan.jpg) |

![Concierge Arka menjawab dengan tabel banding](docs/screenshots/11-concierge.jpg)

![Tampilan ponsel](docs/screenshots/10-ponsel.jpg)

## Cara kerjanya

**Film.** Halaman film adalah satu `<canvas>` yang menempel di layar selama pengunjung menggulir. Posisi gulir diubah menjadi angka `u` dari 0 sampai 10, lalu `src/film/timeline.ts` menghitung lapisan gambar apa saja yang tampil, di kotak mana, dan dengan kamera seperti apa. Berkas itu murni hitungan tanpa DOM, jadi seluruh film bisa diuji di Node untuk tujuh ukuran layar. `src/film/gl.ts` menggambar lapisannya dengan WebGL, dan `src/film/engine.ts` menghubungkan gulir, kursor, dan teks di atasnya.

**Ganti warna.** Setiap mobil dirender dengan cat merah. Dari gambar itu dibuat peta cat: seberapa banyak tiap piksel berasal dari cat, dan sisanya (pantulan, bayangan, kaca) disimpan terpisah. Di browser, shader memisahkan piksel menjadi `cat × warna + sisa`, mengganti warnanya, lalu menyusunnya kembali. Karena pantulan tidak ikut diwarnai, hitam tetap berkilau dan putih tetap punya bayangan. Peta kedalaman dipakai untuk paralaks halus saat kursor bergerak.

**Putaran mobil.** Putaran bukan model 3D. Tiap mobil punya rangkaian 42 sampai 52 gambar di hall yang sama, dari depan sampai belakang, masing-masing dengan peta catnya sendiri, ditambah satu lembar medan gerak (`gerak.webp`) yang mencatat ke mana tiap titik berpindah antara dua gambar. Shader menggeser kedua gambar terdekat dengan medan itu lalu membaurkannya, jadi sudutnya bisa pecahan dan mobil berputar sehalus layarnya, tanpa loncatan antar gambar. `src/studio/player.ts` memuat bingkai dari sudut awal ke luar, membuka yang dekat saja di kartu grafis, dan dipakai bersama oleh studio dan film scroll. Di film, geseran mendatar di atas mobil memutarnya, geseran tegak tetap menggulir halaman. Sisi mobil yang menghadap kamera selalu ikut arah jari, baik moncongnya di kiri maupun di kanan foto. Hitungan gerak, tata letak, dan kameranya ada di `src/studio/view.ts` dan ikut diuji.

**Concierge.** Sebagian besar pertanyaan dijawab tanpa model bahasa dan tanpa server. `src/concierge/brain.ts` adalah mesin jawaban murni: pertanyaan dirapikan menjadi kata, dicocokkan dengan nama mobil, warna, dan maksud (harga, cicilan, banding, peringkat, anggaran, kebutuhan), lalu jawabannya disusun dari data yang sama dengan halaman, jadi angkanya tidak bisa berbeda dari katalog atau simulasi. Salah ketik satu dua huruf tetap dikenali, pertanyaan lanjutan memakai mobil yang sedang dibahas, dan pertanyaan di luar isi galeri dijawab terus terang bahwa datanya tidak ada. Karena murni hitungan, seluruh percakapan diuji di Node, termasuk memastikan setiap saran lanjutan yang ditawarkan memang dimengerti.

Pertanyaan yang tidak terjawab dari data, termasuk pertanyaan spesifik soal satu mobil yang hanya dikenali mobilnya, diteruskan ke layanan AI bila alamatnya diisi di `NEXT_PUBLIC_CONCIERGE_AI` saat build. Layanan itu hanya membaca lembar fakta yang dibuat situs ini sendiri di `/concierge.txt` (`src/concierge/facts.ts`), jawabannya diberi tanda "Dijawab AI", dan bila layanannya tidak aktif atau gagal, jawaban lokal yang tampil. Tanpa variabel itu tidak ada satu pun pertanyaan yang keluar dari browser.

**Navigasi.** `src/lib/nav.ts` memutuskan cara berpindah antarbagian: meluncur biasa, atau melewati film dengan menahan gambarnya supaya perjalanan dari bawah ke atas tidak menghabiskan waktu di tiap adegan.

**Tanpa server sendiri.** Situs ini diekspor sebagai berkas statis (`output: "export"`). Formulir kunjungan tidak mengirim data ke mana pun; tiketnya dibuat di browser. Satu-satunya yang bisa keluar dari browser adalah pertanyaan concierge yang tidak terjawab dari data, dan itu hanya bila layanan AI diaktifkan.

**Cadangan.** Bila perangkat meminta animasi dikurangi atau WebGL tidak tersedia, film diganti versi ringan berupa daftar hall dengan foto dan pilihan warna yang sama.

## Menjalankan di komputer sendiri

Perlu Node.js 22 atau lebih baru.

```bash
npm ci
npm run dev        # http://localhost:3000
```

```bash
npm run typecheck  # periksa tipe
npm test           # 116 tes: film, studio, concierge, navigasi, cat, pembiayaan, jadwal, tautan, isi
npm run build      # hasil statis di folder out/
```

Untuk dipasang di subfolder (misalnya GitHub Pages), isi `NEXT_PUBLIC_BASE_PATH` sebelum build.

## Susunan folder

```
src/
  app/          halaman / (Indonesia) dan /en/ (Inggris), gaya global
  film/         timeline, mesin gulir, kompositor WebGL, komponen film
  studio/       penampil layar penuh: putaran mobil, cat ulang, lembar spesifikasi
  concierge/    obrolan: mesin jawaban dari data galeri dan jendela percakapannya
  components/   katalog, banding, simulasi, kunjungan, header, footer
  content/      data sembilan mobil, warna cat, dan seluruh teks dua bahasa
  lib/          hitungan murni: pembiayaan, jadwal, format, tautan, navigasi, status
public/
  film/         gambar atrium
  cars/         gambar tiap mobil beserta peta cat dan peta kedalaman
  spin/         bingkai putaran tiap mobil beserta peta catnya
  stills/       foto katalog untuk 54 kombinasi warna
tests/          tes Node bawaan, tanpa pustaka tambahan
```

## Catatan data

- Spesifikasi mengacu pada data pabrikan dan media otomotif untuk pasar global per Desember 2026, dan bisa berbeda per negara serta tahun model. Angka yang tidak dirilis pabrikan ditulis apa adanya sebagai tidak dirilis, bukan dikira-kira.
- Harga, bunga, dan jadwal adalah ilustrasi.
- Seluruh visual adalah render ilustrasi. Nama warna mengikuti gaya penamaan tiap merek, tetapi tampilan warnanya adalah pendekatan.
- Arka Motor Gallery bukan diler resmi merek mana pun. Nama dan logo merek adalah milik pemiliknya masing-masing.

## Lisensi

Hak cipta dilindungi, bukan open source. Lihat [LICENSE](LICENSE).

Dibuat oleh [ADFA STONES](https://adfastones.com).
