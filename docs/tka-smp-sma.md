# Portal TKA SMP dan SMA — Kontrak Data

Perluasan portal Persiapan TKA dari SD kelas 6 ke SMP kelas 9
dan SMA kelas 12. Satu menu sidebar "Persiapan TKA"; pemilih
jenjang SD/SMP/SMA ada di dalam portal.

## Rute

- Portal: `/dashboard/tka/:jenjang/:mapel`
  (jenjang `sd|smp|sma`; mapel `matematika|bahasa-indonesia`,
  SMA menambah `bahasa-inggris`).
- Materi: `/dashboard/tka/:jenjang/:mapel/materi/:topik`
- Latihan: `/dashboard/tka/:jenjang/:mapel/latihan/:topik[/:level]`
- Tryout: `/dashboard/tka/:jenjang/:mapel/tryout[/:tryout]`
- Rute lama tanpa jenjang (`/dashboard/tka/:mapel`,
  `/materi/:mapel/:topik`, `/latihan/...`, `/tryout/...`)
  di-redirect ke jenjang SD.

## Registry topik

Sumber kebenaran: `src/data/tka/topics.ts` (SD) dan
`src/data/tka/topics-smp-sma.ts` (SMP/SMA, dari elemen kisi
resmi Perkaban 047/H/AN/2025 dan 045/H/AN/2025).

| Jenjang | Mapel | Topik | Set latihan (3 level × 15 soal) | Tryout |
| --- | --- | ---: | ---: | --- |
| SD 6 | Matematika | 23 | 69 | 8 × 30 soal/75 mnt |
| SD 6 | Bahasa Indonesia | 12 | 36 | 8 × 30 soal/75 mnt |
| SMP 9 | Matematika | 20 | 60 | 8 × 30 soal/75 mnt |
| SMP 9 | Bahasa Indonesia | 10 | 30 | 8 × 30 soal/75 mnt |
| SMA 12 | Matematika | 20 | 60 | 8 × 25 soal/75 mnt |
| SMA 12 | Bahasa Indonesia | 10 | 30 | 8 × 30 soal/75 mnt |
| SMA 12 | Bahasa Inggris | 10 | 30 | 8 × 30 soal/75 mnt |

Jumlah soal/durasi tryout mengikuti format resmi 2026
(SMA Matematika wajib 25 soal). Latihan tetap standar
GradeUp 15 soal (5 Pilihan Ganda + 5 Benar/Salah +
5 Jawaban Ganda) per level Mudah/Sedang/Sukar.

## Kategori, grade, dan judul paket (`exam_packages`)

| Jenjang-mapel | category | grade |
| --- | --- | ---: |
| SD Matematika | `TKA Matematika` | 6 |
| SD Bahasa Indonesia | `TKA Bahasa Indonesia` | 6 |
| SMP Matematika | `TKA SMP Matematika` | 9 |
| SMP Bahasa Indonesia | `TKA SMP Bahasa Indonesia` | 9 |
| SMA Matematika | `TKA SMA Matematika` | 12 |
| SMA Bahasa Indonesia | `TKA SMA Bahasa Indonesia` | 12 |
| SMA Bahasa Inggris | `TKA SMA Bahasa Inggris` | 12 |

Judul kanonis (wajib unik — ada indeks unik judul untuk
kategori `TKA %`):

- SD: judul lama dipertahankan
  (`Latihan TKA: {Topik} — {Level}`,
  `Latihan TKA BI B01 Mudah: {Judul}`,
  `Tryout TKA — ANCHOR`, `Tryout TKA BI — ANCHOR`).
- SMP/SMA latihan:
  `Latihan TKA {SMP|SMA} {Mapel}: {Judul Topik} — {Level}`
  (level `Mudah|Sedang|Sukar`, judul topik persis registry).
- SMP/SMA tryout:
  `Tryout TKA {SMP|SMA} {Mapel} — {NAMA}`
  (nama ANCHOR, BERLIAN, CERDAS, DELTA, ELANG, FOKUS,
  GARUDA, HARAPAN).

Paket harus `type` `Latihan`/`Tryout`, `is_active`,
`is_published`, `status='Published'` agar tampil; tryout
mengisi `question_count` dan `duration_minutes` sesuai tabel
di atas (portal memvalidasi dan memblokir yang tidak sesuai).

## Akses gratis / Premium

Per mapel-jenjang: 1 set latihan gratis (topik pertama
registry, level Mudah) + tryout ANCHOR gratis; sisanya
Premium. Sumber kebenaran frontend `src/data/tka/akses.ts`;
penegakan server migrasi
`supabase/migrations/20261215070000_tka_smp_sma_portal.sql`:

- RPC `get_tka_latihan_set(p_title, p_grade)` (kategori
  `TKA %`, grade membedakan jenjang). RPC lama satu argumen
  dipertahankan sebagai pembungkus grade 6.
- RLS `exam_packages` dan `start_exam_secure` mengecualikan
  kategori `LIKE 'TKA %'` dari gerbang kelas profil;
  ANCHOR selalu gratis di `start_exam_secure`.
- Flag `exam_packages.premium` disinkronkan migrasi; paket
  SMP/SMA yang di-seed sesudah migrasi wajib mengisi flag
  sesuai aturan ini (gratis `false`, lainnya `true`).

## Status konten

Registry SMP/SMA belum mempunyai materi terstruktur dan
paket latihan/tryout SMP/SMA belum tentu terbit di database:
halaman menampilkan status jujur "sedang disiapkan"/"belum
tersedia". Portal SMP/SMA jangan dipromosikan sebagai lengkap
sebelum materi + soal tiap topik/tryout terbit dan terverifikasi.
