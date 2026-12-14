# Portal TKA SMP dan SMA — Kontrak Data

Perluasan portal Persiapan TKA dari SD kelas 6 ke SMP kelas 9
dan SMA kelas 12. Satu menu sidebar "Persiapan TKA"; pemilih
jenjang SD/SMP/SMA ada di dalam portal.

Dokumen ini direkonsiliasi 15 Desember 2026 dengan konten
yang SUDAH terbit di database: registry, judul, dan kategori
frontend mengikuti konten nyata (soal tidak diubah).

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
`src/data/tka/topics-smp-sma.ts` (SMP/SMA). Judul, urutan,
kode topik, dan kelompok SMP/SMA persis mengikuti pelajaran
kursus TKA dan judul paket latihan di database.

| Jenjang | Mapel | Topik | Set latihan (3 level × 15 soal) | Tryout |
| --- | --- | ---: | ---: | --- |
| SD 6 | Matematika | 23 | 69 | 8 × 30 soal/75 mnt |
| SD 6 | Bahasa Indonesia | 12 | 36 | 8 × 30 soal/75 mnt |
| SMP 9 | Matematika (T01–T23) | 23 | 69 | 8 × 30 soal/75 mnt |
| SMP 9 | Bahasa Indonesia (B01–B12) | 12 | 36 | 8 × 30 soal/75 mnt |
| SMA 12 | Matematika (M01–M19) | 19 | 57 | 8 × 25 soal/75 mnt |
| SMA 12 | Bahasa Indonesia (B01–B12) | 12 | 36 | 8 × 30 soal/75 mnt |
| SMA 12 | Bahasa Inggris (E01–E10) | 10 | 30 | 8 × 30 soal/75 mnt |

Jumlah soal/durasi tryout mengikuti format resmi 2026
(SMA Matematika wajib 25 soal). Latihan tetap standar
GradeUp 15 soal (5 Pilihan Ganda + 5 Benar/Salah +
5 Jawaban Ganda) per level Mudah/Sedang/Sukar.

Materi SMP/SMA dibaca dari pelajaran kursus
"Persiapan TKA <mapel> <jenjang>" di database
(`src/data/tka/materi-db.ts`, dicocokkan lewat awalan judul
berkode "T01 — " dst.), sama seperti Bahasa Indonesia SD.
Matematika SD tetap terstruktur di `topics.ts`.

## Kategori, grade, dan judul paket (`exam_packages`)

Kategori sama untuk semua jenjang; `grade` membedakan
jenjang.

| Jenjang-mapel | category | grade |
| --- | --- | ---: |
| SD/SMP/SMA Matematika | `TKA Matematika` | 6/9/12 |
| SD/SMP/SMA Bahasa Indonesia | `TKA Bahasa Indonesia` | 6/9/12 |
| SMA Bahasa Inggris | `TKA Bahasa Inggris` | 12 |

Judul paket persis yang terbit (wajib unik — ada indeks unik
judul untuk kategori `TKA %`; judul adalah kunci lookup RPC
latihan, jadi jangan diubah sepihak):

- SD: judul lama dipertahankan
  (`Latihan TKA: {Topik} — {Level}`,
  `Latihan TKA BI B01 Mudah: {Judul}`,
  `Tryout TKA — ANCHOR`, `Tryout TKA BI — ANCHOR`).
- SMP latihan:
  `Latihan TKA SMP Matematika {Kode} {Level}: {Judul Topik}`
  dan `Latihan TKA SMP BI {Kode} {Level}: {Judul Topik}`
  (kode T01–T23 / B01–B12, level `Mudah|Sedang|Sukar`).
- SMA latihan:
  `Latihan TKA SMA {Mapel} {Kode} {Judul Topik} — {Level}`
  (kode M01–M19 / B01–B12 / E01–E10).
- Tryout: `Tryout TKA SMP Matematika — {NAMA}`,
  `Tryout TKA SMP BI — {NAMA}`,
  `Tryout TKA SMA {Mapel} — {NAMA}`
  (nama ANCHOR, BERLIAN, CERDAS, DELTA, ELANG, FOKUS,
  GARUDA, HARAPAN).

Paket harus `type` `Latihan`/`Tryout`, `is_active`,
`is_published`, `status='Published'` agar tampil; tryout
mengisi `question_count`/`total_questions` dan
`duration_minutes` sesuai tabel di atas (portal memvalidasi
dan memblokir yang tidak sesuai).

## Akses gratis / Premium

Per mapel-jenjang: 1 set latihan gratis (topik pertama,
level Mudah) + tryout ANCHOR gratis; sisanya Premium.
Sumber kebenaran frontend `src/data/tka/akses.ts`;
penegakan server migrasi
`supabase/migrations/20261215070000_tka_smp_sma_portal.sql`:

- RPC `get_tka_latihan_set(p_title, p_grade)` (kategori
  `TKA %`, grade membedakan jenjang). RPC lama satu argumen
  dipertahankan sebagai pembungkus grade 6.
- RLS `exam_packages` dan `start_exam_secure` mengecualikan
  kategori `LIKE 'TKA %'` dari gerbang kelas profil;
  ANCHOR selalu gratis di `start_exam_secure`.
- Flag `exam_packages.premium` disinkronkan migrasi dan
  sudah sesuai pada konten terbit (gratis `false`, lainnya
  `true`): tepat 1 latihan + 1 tryout gratis per
  mapel-jenjang.

## Status konten

Materi dan paket SMP/SMA sudah terbit lengkap di database
(SMP 35 topik/105 set latihan/16 tryout; SMA 41 topik/
123 set latihan/24 tryout) dan direkonsiliasi dengan
registry frontend 15 Desember 2026. Portal SMP/SMA baru
boleh dipromosikan sebagai lengkap sesudah PR ini ter-merge,
ter-deploy, dan terverifikasi visual live.
