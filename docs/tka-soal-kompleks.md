# Jenis Soal Kompleks TKA — Pilihan Ganda Kompleks (OneDumind)

Model: latihan TKA sd.onedumind.com — 10 soal satu halaman, Level 1–5
menanjak (1–2 L1, 3–4 L2, 5–6 L3, 7–8 L4, 9–10 L5), tiap soal berlabel
jenis soal, Level, dan Indikator; jawaban terkunci sesudah dipilih dan
pembahasan langsung muncul.

## Jenis soal

| Jenis | `question_type` | Isi | Kunci |
|---|---|---|---|
| Pilihan Ganda (lama) | `pilihan_ganda` | 4 opsi A–D | `correct_answer` = "A" |
| Kompleks Benar/Salah | `kompleks_benar_salah` | 3 pernyataan di `statements` | `correct_answers` = ["Benar","Salah","Benar"]; `correct_answer` kanonis "B,S,B" |
| Kompleks Jawaban Ganda | `kompleks_jawaban_ganda` | 4 opsi A–D (checkbox) | `correct_answers` = ["A","C"]; `correct_answer` kanonis "A,C" |

Kolom baru di `questions` (migrasi `20261211070000_jenis_soal_kompleks_tka.sql`,
aditif — soal lama tetap `pilihan_ganda`, `level` NULL):

- `question_type text` — CHECK tiga nilai di atas, default `pilihan_ganda`.
- `level smallint` — 1–5, NULL bila belum diisi.
- `indicator text` — indikator kompetensi.
- `statements jsonb` — `[{id:"1",text:"..."}]` tepat 3 untuk Benar/Salah.
- `correct_answers jsonb` — kunci terstruktur (lihat tabel).

## Penilaian — all-or-nothing (keputusan desain)

Satu soal dihitung **Benar hanya bila seluruh jawabannya benar**:
Benar/Salah 3/3 pernyataan benar; Jawaban Ganda himpunan pilihan persis
sama dengan kunci (urutan bebas, tanpa kurang/lebih). Alasannya:
rumus skor ujian lama (`benar/total × 100`, satu soal = satu poin,
`correct_count` bilangan bulat) tetap berlaku tanpa perubahan, dan
aturan ini yang dijelaskan ke siswa di UI ("Soal ini dihitung benar
bila semua pernyataan benar").

Skor **parsial per pernyataan hanya tampil sebagai info** di kuis latihan
("2 dari 3 pernyataan benar"), tidak mengubah skor soal. Penilai
`gradeQuestion()` di `src/utils/complex-questions.ts` sudah
mengembalikan `earned` pecahan untuk Benar/Salah, jadi bila GradeUp
kelak ingin skor parsial di ujian, yang diubah hanya pemakaian `earned`
di RPC `submit_exam_session_secure` — bukan penilainya.

Di server (`grade_complex_answer`, migrasi): jawaban kompleks yang
belum lengkap (mis. baru 2 dari 3 pernyataan) dihitung **belum dijawab**,
bukan salah. Jawaban berformat salah (mis. string untuk soal Benar/Salah)
tetap ditolak seperti dulu.

## Arsitektur

```
src/utils/complex-questions.ts      Penilai + validasi + konversi DB (murni, tanpa React)
  gradeQuestion / isQuestionAnswered / sortQuizByLevel
  validateComplexQuestion / canonicalCorrectAnswer / fromDbRow / toDbPayload
src/data/tka-sample.ts              10 soal contoh Pecahan Senilai Kelas 6 (angka terverifikasi)
src/components/student/tka-quiz.tsx Kuis latihan 1 halaman + panel skor donat + Ulangi
src/pages/student/tka-quiz-page.tsx  /dashboard/tka-latihan (RPC bank soal, fallback contoh)
src/pages/student/exam-attempt-page.tsx  Ujian berwaktu: render + kirim jawaban kompleks
src/pages/admin/questions-page.tsx  Bank Soal: editor + tabel + ekspor (jenis/level/indikator)
src/pages/admin/exams-page.tsx      Paket Ujian: impor Excel kompleks + pengaman (lihat bawah)
src/utils/excel-helpers.ts          Parser + template Excel (kolom baru, file lama tetap lolos)
src/components/admin/question-validation.ts  Validasi impor untuk soal kompleks
supabase/migrations/20261211070000_jenis_soal_kompleks_tka.sql
```

### Mesin ujian (server, RPC)

- `start_exam_secure` — snapshot ikut membawa `question_type, level,
  indicator, statements, correct_answers`; soal yang dikirim ke browser
  membawa jenis/level/indikator/pernyataan **tanpa kunci & pembahasan**.
  Sesi lama (snapshot sebelum migrasi) tetap jalan: kolom kompleks
  diambil dari tabel `questions` sebagai fallback.
- `submit_exam_session_secure` — blok penilaian diganti cabang per jenis
  soal (`is_valid_complex_answer` + `grade_complex_answer`). Rumus skor,
  XP, dan penguncian sesi tidak berubah. PG lama dinilai persis seperti
  dulu (string A–D, harus ada di opsi).
- `save_exam_session_progress_secure` — validasi progres ikut cabang
  (sebelumnya menolak apa pun selain string A–D, jadi jawaban kompleks
  tidak bisa tersimpan saat resume).
- `get_exam_questions` — tambah kolom kompleks di hasil.
- `get_exam_attempt_review` — tambah kolom kompleks di **akhir** daftar
  (pemanggil lama tidak terganggu). `user_answer` kompleks tampil sebagai
  teks JSON (`'["A","C"]'`); tampilan per-pernyataan di halaman hasil
  adalah pekerjaan lanjutan.
- `get_my_wrong_questions` — soal kompleks **dikecualikan** dari "Ulangi
  Soal yang Salah": halaman itu membandingkan jawaban sebagai satu huruf
  dan tidak bisa menilai Benar/Salah per pernyataan / himpunan. Tanpa
  filter ini soal kompleks yang salah akan muncul di sana selamanya.
  Soal kompleks diulang lewat Latihan TKA.
- `get_tka_practice_questions(p_category, p_grade, p_limit)` — baru:
  2 soal acak per level (L1–L5), tambal dari level lain bila stok kurang.
  **Sengaja mengembalikan kunci & pembahasan** (latihan klien ala
  OneDumind). Jangan dipakai untuk ujian resmi.

### Halaman attempt ujian

`LocalAnswers` menjadi `Record<id, number | string[]>`: PG tetap indeks
angka; Benar/Salah array `["Benar","Salah",""]` (string kosong = belum
dinilai); Jawaban Ganda array id opsi. `toServerAnswers` mengirim array
jsonb bila lengkap, `null` bila belum lengkap (dihitung belum dijawab).
Di ujian, jawaban kompleks **bisa diubah** sampai Kumpulkan (berbeda
dengan kuis latihan yang mengunci) — tidak ada pembahasan selama ujian.
`answeredCount` dan navigasi soal memakai `isQuestionAnswered()` (soal
Benar/Salah baru dihitung dijawab bila 3/3 pernyataan terisi).

### Bank Soal admin (`/admin/questions`)

- Editor: pilih Jenis Soal, Level 1–5, Indikator. Benar/Salah: 3 baris
  pernyataan + kunci Benar/Salah per baris. Jawaban Ganda: centang
  jawaban yang benar (minimal 2, tidak boleh semua opsi benar).
  Pilihan Ganda: form lama tidak berubah.
- Tabel: kolom Jenis (lencana + Level). Ekspor Excel: kolom Jenis Soal,
  Level, Indikator, Pernyataan 1–3, Kunci Kompleks.
- Simpan memakai `toDbPayload()` — Benar/Salah menyimpan `options: []`.

### Paket Ujian admin (`/admin/exams`) — pengaman, bukan editor penuh

Editor soal paket ujian tetap berbentuk PG (tidak ada editor pernyataan
di sana): soal kompleks yang sudah ada di paket **tidak ditimpa**
pilihan/kuncinya saat paket disimpan (hanya teks/kategori/pembahasan/
gambar yang diperbarui), validasi PG dilewati untuk soal kompleks, dan
kolom editor dinonaktifkan dengan pemberitahuan "edit di Bank Soal".
Soal kompleks baru untuk paket dibuat lewat Bank Soal atau impor Excel
(parser `parseQuestionsExcelPreview` sudah membawa kolom baru).

## Format impor Excel (tambahan, file lama tetap lolos)

Kolom lama (category, question_text, option_a–d, correct_answer,
explanation) tidak berubah. Kolom baru — kosong = Pilihan Ganda:

| Kolom | Isi | Contoh |
|---|---|---|
| `question_type` | `pilihan_ganda` / `kompleks_benar_salah` / `kompleks_jawaban_ganda` | `kompleks_benar_salah` |
| `level` | 1–5 | `3` |
| `indicator` | indikator kompetensi | `Menentukan pecahan senilai` |
| `pernyataan_1`, `pernyataan_2`, `pernyataan_3` | teks pernyataan (Benar/Salah) | `2/3 senilai dengan 4/6.` |
| `kunci_pernyataan_1..3` | `Benar`/`Salah` (terima juga `B`/`S`) | `Benar` |
| `kunci_jawaban_ganda` | id opsi benar, pisah koma | `A,C` |

Template unduhan (`Template_Import_Soal_GradeUp.xlsx`) sudah berisi satu
baris contoh tiap jenis. Baris cacat tetap ditolak per baris dengan pesan
Bahasa Indonesia; baris baik tetap masuk.

## Urutan deploy (wajib)

1. Terapkan migrasi ke database Supabase.
2. Baru merge/deploy kode PR ini.
3. Uji sesuai "Cara uji" di bawah; bila gagal, kode lama tetap aman karena
   migrasi aditif dan RPC PG tidak berubah perilakunya.

## Cara uji

### A. Kuis latihan (tanpa data bank soal — bisa di preview)

1. Buka preview PR → login siswa → `/dashboard/tka-latihan`.
2. Harus tampil pemberitahuan "Soal contoh" + 10 soal Pecahan Senilai,
   urutan L1, L1, L2, L2, L3, L3, L4, L4, L5, L5.
3. Soal 1 (PG): pilih B → terkunci, pembahasan muncul, panel skor
   Benar 1, donat berubah.
4. Soal 3 (B/S): nilai 3 pernyataan (B, B, S) → terkunci, tampil
   "3 dari 3 pernyataan benar". Coba pola lain di Ulangi: jawab
   (B, B, B) → soal dihitung Salah + tampil "2 dari 3 pernyataan benar".
5. Soal 4 (Jawaban Ganda): tombol Periksa nonaktif sebelum ada centang;
   centang A saja → Periksa → Salah, tampil kunci A, B, C; centang
   A, B, C → Benar.
6. Tombol Ulangi Latihan mengosongkan semua jawaban & skor.

### B. Bank Soal + Excel (butuh migrasi diterapkan)

1. `/admin/questions` → Tambah Soal → Jenis "Kompleks Benar/Salah":
   simpan dengan pernyataan kosong → harus ditolak dengan pesan jelas.
   Isi 3 pernyataan + kunci → tersimpan; tabel menampilkan lencana
   "Kompleks Benar/Salah" + "Level 3".
2. Unduh Template Excel → isi 1 baris tiap jenis → impor → ketiganya
   masuk, laporan impor kosong (tanpa error).
3. Impor file Excel lama (tanpa kolom baru) → tetap masuk sebagai
   Pilihan Ganda (regresi).

### C. Mesin ujian (butuh migrasi diterapkan + paket berisi soal kompleks)

1. Buat paket ujian kecil (3 soal: 1 PG + 1 B/S + 1 Jawaban Ganda,
   `question_count` 3) via Bank Soal/impor, terbitkan.
2. Siswa kerjakan: B/S bisa diubah-ubah sebelum Kumpulkan; Jawaban
   Ganda bisa centang banyak; refresh di tengah jalan → jawaban
   kompleks pulih (resume + simpan-progres).
3. Kumpulkan: skor = benar/total × 100 (soal kompleks benar = 1 poin,
   salah = 0). B/S yang baru 2/3 pernyataan → dihitung belum dijawab.
4. Regresi: kerjakan paket lama (semua PG) sampai selesai → skor & XP
   sama seperti sebelum PR ini; "Ulangi Soal yang Salah" tidak
   menampilkan soal kompleks.

### D. SQL (opsional, di staging / psql read-only)

```sql
-- Penilai server, tanpa membuat attempt:
select public.grade_complex_answer(
  '{"question_type":"kompleks_benar_salah","statements":[1,2,3],
    "correct_answers":["Benar","Salah","Benar"]}'::jsonb,
  '["Benar","Salah","Benar"]'::jsonb);  -- true
select public.grade_complex_answer(
  '{"question_type":"kompleks_jawaban_ganda","options":[{"id":"A"},{"id":"B"},{"id":"C"},{"id":"D"}],
    "correct_answers":["A","C"]}'::jsonb,
  '["C","A"]'::jsonb);                  -- true (urutan bebas)
select public.grade_complex_answer(
  '{"question_type":"pilihan_ganda","correct_answer":"B"}'::jsonb,
  '"B"'::jsonb);                        -- true
```

## Batasan & pekerjaan lanjutan (sengaja tidak masuk PR ini)

- Halaman detail hasil ujian (`result-detail-page`) belum menampilkan
  per-pernyataan / himpunan jawaban kompleks — RPC review sudah
  mengembalikan kolomnya, tinggal tampilan.
- Tidak ada skor parsial di ujian (keputusan all-or-nothing di atas).
- Latihan TKA v1 hanya topik Pecahan Senilai Kelas 6 dari bank soal
  (`get_tka_practice_questions` default Matematika/6); topik lain
  tinggal menambah soal ber-`level` + `indicator` di bank soal, atau
  parameter kategori/kelas di halaman.
- Editor soal kompleks di halaman Paket Ujian (`/admin/exams`) belum
  ada — pengaman anti-rusak sudah ada; edit lewat Bank Soal.
