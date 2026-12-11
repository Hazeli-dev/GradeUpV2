# Revisi Komposisi Soal TKA — 2026-12-11 (tahap 2: latihan dari database)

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

Menu sidebar (grup PERSIAPAN TKA): "Persiapan TKA" (portal),
"TKA Matematika" (`/dashboard/tka/matematika`), "TKA Bahasa Indonesia"
(`/dashboard/tka/bahasa-indonesia`).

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
terbit). Judul set di database:

- Matematika: `"Latihan TKA: {Judul Topik} — {Level}"` (judul lama
  `"Latihan TKA P1: ..."` dihapus SQL tahap 2 `05`; frontend mencoba
  judul lama sebagai cadangan selama SQL belum jalan)
- Bahasa Indonesia: `"Latihan TKA BI {Kode} {Level}: {Judul}"`
  (Kode B01–B12 dari nomor topik).

Soal tersimpan DATAR di database (kolom `question_type` / `level` /
`statements` / `correct_answers` masih kosong — generator SQL tim
materi hanya mengisi teks, opsi, kunci, pembahasan). SQL tahap 2
(`02-backfill-metadata.sql`) mengisi kolom-kolom itu dari JSON tim
materi (2.055 baris); sebelum SQL itu jalan, jenis soal diturunkan
frontend dari isi baris (`turunkanJenisSoalLatihan` di `topics.ts`:
kunci multi-huruf = Jawaban Ganda; opsi kombinasi Benar/Salah =
Benar/Salah; sisanya Pilihan Ganda) — penurunan ini dibuktikan cocok
100% dengan JSON sumber tim materi (1.575 soal latihan, 0 selisih),
dan menjadi no-op sesudah backfill.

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

Setiap tryout berisi **30 soal dalam 75 menit**. Matematika:
10 Pilihan Ganda + 10 Benar/Salah + 10 Jawaban Ganda. Bahasa
Indonesia: campurannya mengikuti komposisi tim materi per tryout
(bukan 10/10/10) — portal tidak mengklaim 10/10/10 untuk BI.
Timer tryout mengikuti `duration_minutes` tryout di `exam_packages`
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

Latihan (36 set) dan tryout (8) BI bisa dikerjakan dari portal.
**Materi portal BI belum diisi** — halaman materi tiap topik BI
menampilkan status "sedang disiapkan". Isi materi BI dikerjakan tim
lain — jangan mengarang materi BI di `topics.ts`.

## Syarat konten (tim Riset & Materi / admin)

### Latihan (tabel `questions`, skema #128 — sudah live)

Per topik per level: 15 baris — 5 `pilihan_ganda`, 5
`kompleks_benar_salah` (tepat 3 `statements`, `correct_answers`
sejajar), 5 `kompleks_jawaban_ganda` — dengan `level` sesuai tingkat
(Mudah 1–2, Sedang 3, Sukar 4–5), `indicator` terisi, dan
`correct_answer` kanonis (PG huruf; B/S `"B,S,B"`; JG `"A,C"`).
Detail format: `docs/tka-soal-kompleks.md`.

Catatan tahap 2: karena generator SQL saat ini menyimpan soal
secara datar (tanpa `question_type`/`level`/`statements`/
`correct_answers`), bentuk datar yang diterima frontend adalah:
B/S = teks memuat 3 pernyataan bernomor "(1)/(2)/(3)" + opsi
kombinasi Benar/Salah; JG = kunci 2–3 huruf. Bila suatu hari
kolom-kolom itu diisi, nilai tersimpan yang kompleks dipercaya
dan penurunan tidak dipakai.

### Tryout (`exam_packages`)

- `category`: `"TKA Matematika"` / `"TKA Bahasa Indonesia"`,
  `grade` 6, `type` `"Tryout"`, `subject` `"Matematika"` /
  `"Bahasa Indonesia"`, `is_active` + `is_published` true,
  `status` `"Published"` (siswa hanya bisa membaca tryout yang
  terbit — RLS `exam_packages`).
- Judul: `"Tryout TKA P1 — {NAMA}"` (Matematika) /
  `"Tryout TKA BI — {NAMA}"` (BI); NAMA: ANCHOR, BERLIAN,
  CERDAS, DELTA, ELANG, FOKUS, GARUDA, HARAPAN.
- `duration_minutes`: **75** (timer attempt mengikuti nilai ini).
- `question_count` / `total_questions`: **30**.
- Soal tryout: 30 soal (Matematika 10/10/10; BI mengikuti
  komposisi tim materi per tryout).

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
  (10 soal, 2 per level 1–5, dan tidak mengembalikan soal karena
  kolom `level` di database masih kosong). Saat unifikasi jalur
  latihan (rencana pasca-#127/#128), samakan ke 15 soal 5/5/5 +
  level Mudah/Sedang/Sukar dari portal ini.
- Materi portal Bahasa Indonesia (12 topik) — menunggu tim materi.
- Level angka per soal latihan (lencana "Level X" di kuis memakai
  batas bawah tingkat set: Mudah 1, Sedang 3, Sukar 4) — level
  angka per soal tidak tersimpan di database untuk soal revisi.
- Urutan soal di dalam satu set: dikelompokkan per jenis (5 PG,
  5 Benar/Salah, 5 Jawaban Ganda), urutan di dalam tiap jenis
  mengikuti id soal — database tidak menyimpan nomor slot.
- Uji klik di browser pada preview (rute, pemilih mapel/level,
  kuis dari database, Data Diri tryout) — preview di balik SSO
  Vercel; perlu agen browser setelah preview READY.

## Cara uji (setelah PR + preview READY)

1. Login sebagai siswa kelas 6 SD → sidebar menampilkan grup
   **PERSIAPAN TKA** dengan 3 item (Persiapan TKA, TKA Matematika,
   TKA Bahasa Indonesia); dashboard menampilkan kartu ajakan TKA
   (35 topik · 105 set latihan · 16 tryout).
2. Buka `/dashboard/tka`: pilih **Bahasa Indonesia** → 12 topik;
   latihan dan tryout bisa dikerjakan; materi menampilkan
   "sedang disiapkan". Pilih **Matematika** → 23 topik per
   kelompok + pencarian.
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
8. Cari kata "Paket" di portal TKA (latihan, tryout, portal,
   materi): tidak boleh ada lagi.
