/**
 * Uji unit parser pecahan bertumpuk.
 * Jalankan: node --test src/lib/fraction-text.test.ts
 * (Node >= 22.6 membaca TypeScript langsung; tanpa framework tambahan.)
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { parseFractionText } from "./fraction-text.ts";

function fractions(text: string) {
  return parseFractionText(text).filter((s) => s.type === "fraction");
}

function raws(text: string) {
  return fractions(text).map((s) => (s.type === "fraction" ? s.raw : ""));
}

test("pecahan biasa ditumpuk", () => {
  assert.deepEqual(raws("Hasil dari 1/2 + 1/3 adalah …"), ["1/2", "1/3"]);
  assert.deepEqual(raws("Pecahan senilai: 2/4 = 1/2"), ["2/4", "1/2"]);
  assert.deepEqual(raws("7/4"), ["7/4"]); // tidak murni
  assert.deepEqual(raws("(3/5)"), ["3/5"]);
  assert.deepEqual(raws("Sebanyak 3/4 bagian kue."), ["3/4"]);
  assert.deepEqual(raws("0/5"), ["0/5"]);
  assert.deepEqual(raws("500/1000"), ["500/1000"]);
});

test("bilangan campuran: bulat di kiri, pecahan bertumpuk di kanan", () => {
  // Temuan live tryout ANCHOR: "1 5/6" terbaca rapat "15/6".
  const [segment] = fractions("1 5/6");
  assert.deepEqual(segment, {
    type: "fraction",
    whole: "1",
    numerator: "5",
    denominator: "6",
    raw: "1 5/6",
    label: "1 5 per 6",
  });
  assert.deepEqual(raws("Ibu membeli 2 1/2 kg gula dan 1 3/4 kg tepung."), [
    "2 1/2",
    "1 3/4",
  ]);
});

test("label aksesibel", () => {
  const [segment] = fractions("1/2");
  assert.equal(segment.type === "fraction" && segment.label, "1 per 2");
});

test("teks asli utuh bila segmen digabung kembali", () => {
  for (const text of [
    "Hasil 1 5/6 + 2/3 = 2 1/2, selesai.",
    "Tanggal 11/12/2026, kelas 5/6, kecepatan 60 km/jam.",
    "Tanpa pecahan sama sekali.",
    "",
  ]) {
    const joined = parseFractionText(text)
      .map((s) => (s.type === "fraction" ? s.raw : s.value))
      .join("");
    assert.equal(joined, text);
  }
});

test("tanggal tidak diubah", () => {
  assert.deepEqual(raws("Dibuka 11/12/2026 pukul 09.00"), []);
  assert.deepEqual(raws("Periode 12/2026"), []);
  assert.deepEqual(raws("Kode 01/02"), []);
});

test("satuan, URL, dan kode tidak diubah", () => {
  assert.deepEqual(raws("Kecepatan 60 km/jam untuk SD/MI"), []);
  assert.deepEqual(raws("Buka gradeup.web.id/1/2 sekarang"), []);
  assert.deepEqual(raws("Lihat https://contoh.id/a/3/4"), []);
  assert.deepEqual(raws("Kode a1/2 dan 1/2kg"), []);
});

test("rasio/penomoran bukan pecahan tidak diubah", () => {
  assert.deepEqual(raws("Untuk kelas 5/6 SD"), []);
  assert.deepEqual(raws("Bab 3 1/2 belum dibahas"), ["1/2"]); // bukan bilangan campuran
  assert.deepEqual(raws("Soal 1 5/6"), ["5/6"]); // nomor soal terpisah, pecahan tetap ditumpuk
  assert.deepEqual(raws("Layanan 24/7"), []);
  assert.deepEqual(raws("Skala 1/100.000 pada peta"), []);
});

test("desimal dan pembagian ber-spasi tidak diubah", () => {
  assert.deepEqual(raws("Nilai 1,5/2 dan 1/2,5"), []);
  assert.deepEqual(raws("Hitung 12 / 4 = 3"), []);
  assert.deepEqual(raws("3/0 dan 5/1"), []); // penyebut 0/1 bukan tampilan pecahan
});

test("kasus campuran yang ditolak jatuh ke pecahan sederhana", () => {
  // "3 5/2": pecahan tidak murni, jadi bukan bilangan campuran;
  // 5/2 saja yang ditumpuk.
  assert.deepEqual(raws("3 5/2"), ["5/2"]);
  assert.deepEqual(raws("Ada 3 1/2 kg"), ["3 1/2"]);
});

test("materi pecahan: beberapa pecahan dalam satu kalimat", () => {
  assert.deepEqual(
    raws("Pecahan 1/2 senilai dengan 2/4, 3/6, dan 4/8. Contoh lain: 1 1/2 = 3/2."),
    ["1/2", "2/4", "3/6", "4/8", "1 1/2", "3/2"],
  );
});
