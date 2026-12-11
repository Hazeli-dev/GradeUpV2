# Revisi Komposisi Soal TKA — 2026-12-11 (tahap 2: materi, latihan, tryout dari database)

Revisi portal Persiapan TKA (PR #129, sudah merge ke `main` 11 Des 2026)
+ tahap 2 frontend (PR baru, basis `main` `12935fd`). **JANGAN merge**
sebelum diperiksa — menunggu perintah user.

## Yang berubah

### 1. Tanpa penamaan apa pun — pilih mata pelajaran

Portal TKA tidak lagi memakai penamaan kelompok soal di mana pun
(latihan, tryout, portal, materi). Navigasi: **pilih mata pelajaran
dulu → topik → level latihan**. Nama tryout yang tampil di portal
hanya namanya (ANCHOR, BERLIAN, dst.).

| Rute | Halaman |
|---|---|
| `/dashboard/tka` | Portal (pemilih mapel) |
| `/dashboard/tka/:mapel` | Portal mapel itu (`matematika` / `bahasa-indonesia`) |
| `/dashboard/tka/materi/:mapel/:topik` | Materi |
| `/dashboard/tka/latihan/:mapel/:topik` | Pemilih level latihan |
| `/dashboard/tka/latihan/:mapel/:topik/:level` | Kuis (`mudah` / `sedang` / `sukar`) |
| `/dashboard/tka/tryout/:mapel` | Daftar tryout |
| `/dashboard/tka/tryout/:mapel/:tryout` | Detail tryout + Data Diri |

Menu sidebar (grup PERSIAPAN TKA): hanya satu item "Persiapan TKA"
(portal `/dashboard/tka`), berlaku untuk sidebar desktop dan drawer
mobile. Pemilihan mata pelajaran dilakukan di dalam portal; tidak ada
menu sidebar per mata pelajaran.

### Akses Gratis / Premium (keputusan harga user 2026-12-11)

Tiap mata pelajaran memberi **1 set latihan gratis + 1 tryout gratis**;
set latihan dan tryout lainnya **Premium**:

- Matematika: latihan **Pecahan Senilai level Mudah** dan tryout
  **ANCHOR** gratis.
- Bahasa Indonesia: latihan **B01 Sampah Plastik di Laut level Mudah**
  dan tryout **ANCHOR** gratis.

Sumber kebenaran frontend: `src/data/tka/akses.ts` (lencana
Gratis/Premium di kartu set latihan, kartu tryout, kartu topik portal,
dan halaman pengerjaan; siswa Free yang membuka yang Premium mendapat
pesan Premium + tombol aktifkan Premium + tautan yang gratis).
Penegakan server: RPC `get_tka_latihan_set` menolak set Premium untuk
siswa tanpa Premium aktif (admin dikecualikan), dan flag
`exam_packages.premium` — ANCHOR kedua mapel `premium=false`, sisanya
`true` (migrasi `20261211090000_tka_akses_gratis_premium.sql`, salinan
SQL tahap 2 berkas 06; jalankan sesudah 01–05, sebelum merge/deploy).

### 2. Latihan per topik: 3 level × 15 soal (5/5/5) — dari database

Setiap topik punya 3 level — **Mudah / Sedang / Sukar** — dan tiap level
berisi **15 soal: 5 Pilihan Ganda + 5 Benar/Salah + 5 Jawaban Ganda**,
level angka menanjak di dalam set (Mudah = level 1–2, Sedang = level 3,
Sukar = level 4–5). Total: Matematika 23 topik × 3 level = 69 set;
Bahasa Indonesia 12 topik × 3 level = 36 set; **105 set, semuanya
bisa dikerjakan dari database** (tidak ada lagi seed lokal —
`src/data/tka/latihan-contoh.ts` dihapus pada tahap 2).

Sumber soal: RPC `get_tka_latihan_set` (migrasi
`20261211080000_tka_latihan_set_rpc.sql`, SECURITY DEFINER — siswa
tidak membaca tabel `questions` langsung karena RLS hanya
mengizinkan admin; RPC hanya melayani set Latihan TKA yang aktif +
terbit). Judul kanonis set di database:

- Matematika: `"Latihan TKA: {Judul Topik} — {Level}"`
- Bahasa Indonesia: `"Latihan TKA BI {Kode} {Level}: {Judul}"`
  (Kode B01–B12 dari nomor topik).

Selama masa transisi pembersihan penamaan lama, frontend juga
menerima judul lama Matematika sebagai cadangan internal. Judul
internal tidak pernah ditampilkan ke siswa.

Soal revisi komposisi awalnya tersimpan DATAR di database (kolom
`question_type` / `level` / `statements` / `correct_answers`
kosong — generator SQL tim materi hanya mengisi teks, opsi, kunci,
pembahasan). Frontend menurunkan jenis soal dari isi baris
(`turunkanJenisSoalLatihan` di `topics.ts`: kunci multi-huruf =
Jawaban Ganda; opsi kombinasi Benar/Salah = Benar/Salah; sisanya
Pilihan Ganda) agar latihan tetap bisa dikerjakan sebelum backfill.
Penurunan ini dibuktikan cocok 100% dengan JSON sumber tim materi
(1.575 soal latihan, 0 selisih). Sesudah SQL backfill Tahap 2
diterapkan, metadata kompleks yang tersimpan dipercaya apa adanya,
termasuk level angka per soal.

Validasi (`validasiKomposisiLatihan` di `topics.ts`, dipakai
`fetchTkaLatihanSet` di `latihan-db.ts`): set yang komposisinya
salah **tidak ditampilkan sebagai kuis** — halaman menampilkan rincian
kekurangan ("Pilihan Ganda: ada 4, seharusnya 5") supaya tim materi
memperbaikinya. Set yang belum terbit / belum ada soalnya menampilkan
"sedang disiapkan", bukan kuis kosong.

Panel skor donat tetap Benar/Salah/Belum Dijawab (total 15), ditambah
rincian per jenis soal (PG x/5 · Benar/Salah y/5 · Jawaban Ganda z/5).
Tombol **Ulangi Latihan** tetap ada; penilaian tetap all-or-nothing
per soal (lihat `docs/tka-soal-kompleks.md`).

Statistik portal dihitung dari data, bukan angka tetap: **35 topik ·
105 set latihan · 16 tryout**.

### 3. Tryout: 30 soal, 75 menit

Setiap tryout berisi **30 soal dalam 75 menit** — 10 Pilihan Ganda
+ 10 Benar/Salah + 10 Jawaban Ganda untuk kedua mata pelajaran.
Komposisi jenis tryout Bahasa Indonesia diselaraskan lewat SQL
rekomposisi Tahap 2; SQL itu wajib diterapkan sebelum klaim
10/10/10 ini tampil live. Timer tryout mengikuti `duration_minutes` tryout di `exam_packages`
(sesi attempt mengambil durasi dari tryout), jadi **seed tryout
WAJIB mengisi `duration_minutes = 75`**.

Validasi (`validasiTryoutPackage`): halaman daftar & detail tryout
memeriksa tryoutnya. Durasi terisi tapi bukan 75, atau jumlah soal
terisi tapi bukan 30 → tryout **diblokir** ("Belum sesuai standar")
sampai admin memperbaikinya. Nilai yang masih kosong (0) hanya
dilaporkan sebagai kekurangan, tidak memblokir — kolom hitung tryout
bisa belum terisi walau soalnya sudah benar.

### 4. Bahasa Indonesia: 12 topik dari database

Topik BI mengikuti set soal di database (**12 topik B01–B12**,
judul = judul teksnya):

Sampah Plastik di Laut · Hutan, Paru-Paru Dunia · Gunung Bromo ·
Proses Terjadinya Hujan · Berita Hoaks di Internet · Tumbuhan Langka
di Kebun Raya · Dompet yang Hilang · Lomba Layang-Layang · Si Kancil
dan Perangkap Pemburu · Anak Gembala yang Suka Berbohong · Sungai di
Desaku · Raden Ajeng Kartini.

Latihan (36 set), tryout (8), dan materi (12 topik) BI dilayani
dari database. Kelompok portal BI hanya **Membaca Informasi**
(B01–B06) dan **Membaca Sastra** (B07–B12), mengikuti kisi TKA
yang hanya membaca. Materi dibaca dari pelajaran kursus
"Persiapan TKA Bahasa Indonesia SD/MI Kelas 6" lewat
`src/data/tka/materi-db.ts`: hanya modul + pelajaran terbit yang
terbaca, dan RLS kursus Premium membatasi pembacaan pada akun
Premium aktif/admin. HTML pelajaran (`codePreview`) dirender di
iframe sandbox tanpa skrip. Jangan mengarang materi BI di
`topics.ts`.

## Syarat konten (tim Riset & Materi / admin)

### Latihan (tabel `questions`, skema #128 — sudah live)

Per topik per level: 15 baris — 5 `pilihan_ganda`, 5
`kompleks_benar_salah` (tepat 3 `statements`, `correct_answers`
sejajar), 5 `kompleks_jawaban_ganda` — dengan `level` sesuai tingkat
(Mudah 1–2, Sedang 3, Sukar 4–5), `indicator` terisi, dan
`correct_answer` kanonis (PG huruf; B/S `"B,S,B"`; JG `"A,C"`).
Detail format: `docs/tka-soal-kompleks.md`.

Catatan tahap 2: bentuk datar lama yang diterima frontend adalah:
B/S = teks memuat 3 pernyataan bernomor "(1)/(2)/(3)" + opsi
kombinasi Benar/Salah; JG = kunci 2–3 huruf. Sesudah backfill
metadata, nilai tersimpan yang kompleks dipercaya dan penurunan
tidak dipakai.

### Tryout (`exam_packages`)

- `category`: `"TKA Matematika"` / `"TKA Bahasa Indonesia"`,
  `grade` 6, `type` `"Tryout"`, `subject` `"Matematika"` /
  `"Bahasa Indonesia"`, `is_active` + `is_published` true,
  `status` `"Published"` (siswa hanya bisa membaca tryout yang
  terbit — RLS `exam_packages`).
- Judul kanonis: `"Tryout TKA — {NAMA}"` (Matematika) /
  `"Tryout TKA BI — {NAMA}"` (BI); NAMA: ANCHOR, BERLIAN,
  CERDAS, DELTA, ELANG, FOKUS, GARUDA, HARAPAN. Parser frontend
  menerima judul lama selama masa transisi, tetapi portal hanya
  menampilkan nama tryout.
- `duration_minutes`: **75** (timer attempt mengikuti nilai ini).
- `question_count` / `total_questions`: **30**.
- Soal tryout: 30 soal — 10 PG + 10 Benar/Salah + 10 Jawaban
  Ganda untuk kedua mata pelajaran (10 Mudah + 10 Sedang +
  10 Sukar).

## Yang TIDAK berubah

- Materi 23 topik Matematika (isi tidak disentuh).
- Mesin penilaian soal kompleks (`gradeQuestion`, all-or-nothing),
  Bank Soal, impor Excel, RPC ujian (`start/submit_exam_secure`).
- Data Diri tryout (nama, sekolah, kelas, no presensi) dan rute
  attempt yang sudah ada.
- Daftar ujian biasa tetap menyembunyikan konten TKA — kedua
  kategori (`"TKA Matematika"` dan `"TKA Bahasa Indonesia"`).

## Yang BELUM diubah (tindak lanjut, bukan PR ini)

- Jalur latihan lama `/dashboard/tka-latihan` (PR #128) + RPC
  `get_tka_practice_questions` masih memakai komposisi lama
  (10 soal, 2 per level 1–5). Jalur itu bukan menu portal TKA;
  saat unifikasi jalur latihan, samakan ke 15 soal 5/5/5 +
  level Mudah/Sedang/Sukar dari portal ini atau arahkan ke portal.
- Urutan soal di dalam satu set: dikelompokkan per jenis (5 PG,
  5 Benar/Salah, 5 Jawaban Ganda), lalu level angka sesudah
  backfill; urutan di dalam jenis + level yang sama mengikuti id
  soal karena database tidak menyimpan nomor slot.
- Uji klik di browser pada preview (rute, pemilih mapel/level,
  kuis dari database, Data Diri tryout) — preview di balik SSO
  Vercel; perlu agen browser setelah preview READY.

## Cara uji (setelah PR + preview READY)

1. Login sebagai siswa kelas 6 SD → sidebar dan drawer mobile
   menampilkan grup **PERSIAPAN TKA** dengan satu item "Persiapan TKA";
   dashboard menampilkan kartu ajakan TKA
   (35 topik · 105 set latihan · 16 tryout).
   Siswa Free: latihan Pecahan Senilai Mudah + B01 Mudah dan tryout
   ANCHOR kedua mapel berlabel Gratis dan bisa dikerjakan; set/tryout
   lain berlabel Premium dan menampilkan pesan Premium.
2. Buka `/dashboard/tka`: pilih **Bahasa Indonesia** → 12 topik
   dalam kelompok Membaca Informasi dan Membaca Sastra; materi,
   latihan, dan tryout dilayani dari database. Pilih
   **Matematika** → 23 topik per kelompok + pencarian.
3. Materi topik 1 → tombol "Kerjakan Latihan (3 level · 15 soal)"
   membuka pemilih level (Mudah/Sedang/Sukar). Setiap level:
   jawab 15 soal (ketiga format muncul — PG, Benar/Salah dengan
   tombol per pernyataan, Jawaban Ganda dengan centang),
   periksa pembahasan, donat skor + rincian per jenis +
   "Ulangi Latihan".
4. Coba 1 set acak per mapel selain topik 1 (mis. Matematika
   topik 18 Sedang, BI topik B05 Sukar) — ketiganya harus
   menampilkan 15 soal dari database, bukan "segera hadir".
5. Rute lama (`/dashboard/tka/latihan/1/pecahan-senilai`,
   `/dashboard/tka/tryout/2`, dsb.) mengarah kembali ke portal.
6. Tryout Matematika dan Bahasa Indonesia: masing-masing 8 kartu
   menampilkan nama saja (ANCHOR, BERLIAN, dst.) + "30 soal ·
   75 menit"; kartu "Tersedia", detail menampilkan Data Diri +
   "Simpan Data Diri & Mulai Tryout". Tryout dengan durasi ≠ 75
   menit menampilkan "Perlu penyesuaian" dan tombol Mulai nonaktif.
7. Buka `/dashboard/exams`: pastikan tidak ada konten TKA di
   daftar (latihan & tryout TKA tidak membanjiri daftar ujian
   biasa) dan halaman lain tidak berubah.
8. Cari kata penamaan kelompok soal lama di portal TKA
   (latihan, tryout, portal, materi): tidak boleh tampil ke siswa.
