# Revisi Komposisi Soal TKA — 2026-12-11

Revisi portal Persiapan TKA (PR baru, basis `main` sesudah merge PR #127 +
#128). **JANGAN merge** sebelum diperiksa — menunggu perintah user.

## Yang berubah

### 1. Tanpa pilihan paket — ganti pilihan mata pelajaran

Portal TKA tidak lagi punya tab/pilihan Paket 1/2/3 di mana pun.
Navigasi baru: **pilih mata pelajaran dulu → topik → level latihan**.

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

**Paket:** portal hanya menampilkan **Paket 1**. Paket 2 dan 3 TIDAK
dihapus datanya — hanya disembunyikan dari UI (`TKA_PAKET_AKTIF = 1`
di `src/data/tka/topics.ts`). Rute lama berisi `:paket` sudah tidak
berlaku dan mengarah kembali ke portal.

### 2. Latihan per topik: 3 level × 15 soal (5/5/5)

Setiap topik punya 3 level — **Mudah / Sedang / Sukar** — dan tiap level
berisi **15 soal: 5 Pilihan Ganda + 5 Benar/Salah + 5 Jawaban Ganda**,
level angka menanjak di dalam set (Mudah = level 1–2, Sedang = level 3,
Sukar = level 4–5). Total per mapel: Matematika 23 topik × 3 level =
69 set; Bahasa Indonesia 13 × 3 = 39 set.

Validasi (`validasiKomposisiLatihan` di `topics.ts`, dipakai
`getTkaLatihanStatus` di `latihan-contoh.ts`): set yang komposisinya
salah **tidak ditampilkan sebagai kuis** — halaman menampilkan rincian
kekurangan ("Pilihan Ganda: ada 4, seharusnya 5") supaya tim materi
memperbaikinya. Set yang belum ada menampilkan "sedang disiapkan".

Panel skor donat tetap Benar/Salah/Belum Dijawab (total 15), ditambah
rincian per jenis soal (PG x/5 · Benar/Salah y/5 · Jawaban Ganda z/5).
Tombol **Ulangi Latihan** tetap ada; penilaian tetap all-or-nothing
per soal (lihat `docs/tka-soal-kompleks.md`).

### 3. Tryout: 30 soal (10/10/10), 75 menit

Setiap tryout berisi **30 soal — 10 Pilihan Ganda + 10 Benar/Salah +
10 Jawaban Ganda — dalam 75 menit**. Timer tryout mengikuti
`duration_minutes` paket di `exam_packages` (sesi attempt mengambil
durasi dari paket), jadi **seed tryout WAJIB mengisi
`duration_minutes = 75`**.

Validasi (`validasiTryoutPackage`): halaman daftar & detail tryout
memeriksa paketnya. Durasi terisi tapi bukan 75, atau jumlah soal
terisi tapi bukan 30 → tryout **diblokir** ("Belum sesuai standar")
sampai admin memperbaikinya. Nilai yang masih kosong (0) hanya
dilaporkan sebagai kekurangan, tidak memblokir — kolom hitung paket
bisa belum terisi walau soalnya sudah benar.

### 4. Cabang Bahasa Indonesia (baru)

Struktur portal + rute sudah disediakan: **13 topik** mengikuti
kelompok soal BI kelas 6 yang sudah disiapkan tim Riset & Materi
(195 soal, 13 kelompok × 15 soal — lihat
`~/workspace/gradeup/tka-revisi-komposisi/bahasa-indonesia/data/soal-ujian-bi-kelas6-ada.json`):

Dongeng dan Cerita · Fakta dan Opini · Formulir · Grafik dan
Infografik · Iklan · Kalimat Majemuk dan Kata Baku · Pantun ·
Penulisan Ringkasan · Penulisan Teks Eksplanasi · Puisi · Surat
Resmi dan Surat Pribadi · Teks Laporan Hasil Pengamatan · Teks Pidato.

Topik-topik BI ditandai `segeraHadir` (tanpa `materi`): portal, halaman
materi, latihan, dan tryout BI menampilkan status "segera hadir", bukan
halaman kosong. **Isi materi & soal latihan BI dikerjakan tim lain —
jangan mengarang materi BI di `topics.ts`.**

Catatan untuk tim materi: 195 soal BI yang ada semuanya Pilihan Ganda
sederhana. Untuk aturan komposisi baru, tiap topik masih butuh soal
kompleks Benar/Salah & Jawaban Ganda plus pembagian level
Mudah/Sedang/Sukar (15 soal per level).

## Syarat seed konten (tim Riset & Materi / admin)

### Latihan (tabel `questions`, skema #128 — sudah live)

Per topik per level: 15 baris — 5 `pilihan_ganda`, 5
`kompleks_benar_salah` (tepat 3 `statements`, `correct_answers`
sejajar), 5 `kompleks_jawaban_ganda` — dengan `level` sesuai tingkat
(Mudah 1–2, Sedang 3, Sukar 4–5), `indicator` terisi, dan
`correct_answer` kanonis (PG huruf; B/S `"B,S,B"`; JG `"A,C"`).
Detail format: `docs/tka-soal-kompleks.md`.

### Tryout (`exam_packages`)

- `category`: `"TKA Matematika"` (BI: `"TKA Bahasa Indonesia"` bila
  sudah ada), `grade` 6, `type` `"Tryout"`, `subject` `"Matematika"`.
- Judul: `"Tryout TKA {NAMA} — Paket 1"` (NAMA: ANCHOR, BERLIAN,
  CERDAS, DELTA, ELANG, FOKUS, GARUDA, HARAPAN).
- `duration_minutes`: **75** (timer attempt mengikuti nilai ini).
- `question_count` / `total_questions`: **30**.
- Soal paket: 30 soal — 10 PG + 10 Benar/Salah + 10 Jawaban Ganda.
- Paket 2/3 yang sudah ter-seed tetap tersimpan, tetapi tidak tampil
  di portal.

## Yang TIDAK berubah

- Materi 23 topik Matematika (isi tidak disentuh).
- Mesin penilaian soal kompleks (`gradeQuestion`, all-or-nothing),
  Bank Soal, impor Excel, RPC ujian (`start/submit_exam_secure`).
- Data Diri tryout (nama, sekolah, kelas, no presensi) dan rute
  attempt yang sudah ada.
- Daftar Paket Ujian biasa tetap menyembunyikan tryout TKA — kini
  kedua kategori (`"TKA Matematika"` dan `"TKA Bahasa Indonesia"`).

## Yang BELUM diubah (tindak lanjut, bukan PR ini)

- Jalur latihan lama `/dashboard/tka-latihan` (PR #128) + RPC
  `get_tka_practice_questions` masih memakai komposisi lama
  (10 soal, 2 per level 1–5). Saat unifikasi jalur latihan
  (rencana pasca-#127/#128), samakan ke 15 soal 5/5/5 + level
  Mudah/Sedang/Sukar dari PR ini.
- Isi soal latihan selain contoh Topik 1 level Mudah (15 soal,
  `src/data/tka/latihan-contoh.ts`) + 8 paket tryout beserta
  soal-soalnya — butuh seed konten (lihat syarat di atas).
- Uji klik di browser pada preview (rute, pemilih mapel/level,
  kuis contoh, Data Diri) — preview di balik SSO Vercel; perlu
  agen browser setelah preview READY.

## Cara uji (setelah PR + preview READY)

1. Login sebagai siswa kelas 6 SD → sidebar menampilkan grup
   **PERSIAPAN TKA** dengan 3 item (Persiapan TKA, TKA Matematika,
   TKA Bahasa Indonesia); dashboard menampilkan kartu ajakan TKA
   (36 topik · 108 set latihan · 8 tryout).
2. Buka `/dashboard/tka`: tidak ada lagi tab Paket 1/2/3. Pilih
   **Bahasa Indonesia** → 13 topik + pemberitahuan "masih
   disiapkan"; latihan/tryout menampilkan "segera hadir".
   Pilih **Matematika** → 23 topik per kelompok + pencarian.
3. Materi topik 1 → tombol "Kerjakan Latihan (3 level · 15 soal)"
   membuka pemilih level (Mudah/Sedang/Sukar). Level Mudah:
   jawab 15 soal (ketiga format muncul), periksa pembahasan,
   donat skor + rincian per jenis + "Ulangi Latihan". Level
   Sedang/Sukar menampilkan "sedang disiapkan".
4. Rute lama (`/dashboard/tka/latihan/1/pecahan-senilai`,
   `/dashboard/tka/tryout/2`, dsb.) mengarah kembali ke portal.
5. Tryout Matematika: 8 kartu menampilkan "30 soal · 75 menit";
   sebelum seed, kartu "Segera hadir". Setelah seed 1 paket
   tryout (30 soal, 75 menit), kartu menjadi "Tersedia", detail
   menampilkan Data Diri + "Simpan Data Diri & Mulai Tryout".
   Paket tryout dengan durasi ≠ 75 menit menampilkan "Perlu
   penyesuaian" dan tombol Mulai nonaktif.
6. Buka `/dashboard/exams`: pastikan tidak ada paket berkategori
   TKA di daftar (setelah seed) dan halaman lain tidak berubah.
