/**
 * Uji unit parser rumus (akar, pangkat, subskrip, pecahan rumus).
 * Jalankan: node --test src/lib/math-text.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { parseMathText, type MathSegment } from "./math-text.ts";

function kinds(text: string): string[] {
  return parseMathText(text).map((s) => s.type);
}

function first(text: string): MathSegment {
  return parseMathText(text)[0];
}

test("akar token tunggal: vinculum hanya menutupi radikan", () => {
  assert.deepEqual(first("√3"), {
    type: "sqrt",
    radicand: [{ type: "text", value: "3" }],
    raw: "√3",
    label: "akar 3",
  });
  assert.equal(first("√256 = 16").type, "sqrt");
  assert.deepEqual(kinds("4√3 m"), ["text", "sqrt", "text"]);
});

test("√3/2 adalah pecahan pembilang akar, bukan akar dari 3/2", () => {
  const segment = first("√3/2");
  assert.equal(segment.type, "fraction");
  if (segment.type === "fraction") {
    assert.equal(segment.numerator[0].type, "sqrt");
    assert.deepEqual(segment.denominator, [{ type: "text", value: "2" }]);
    assert.equal(segment.label, "akar 3 per 2");
  }
  assert.deepEqual(kinds("sin 45° = √2/2"), ["text", "fraction"]);
  assert.deepEqual(kinds("(√3/3)"), ["text", "fraction", "text"]);
});

test("akar berkurrung: seluruh isi kurung di dalam akar", () => {
  const segment = first("√(x − 3)");
  assert.equal(segment.type, "sqrt");
  if (segment.type === "sqrt") {
    assert.deepEqual(segment.radicand, [{ type: "text", value: "x − 3" }]);
  }
  const pecahan = first("√(16/25)");
  assert.equal(pecahan.type, "sqrt");
  if (pecahan.type === "sqrt") {
    assert.equal(pecahan.radicand[0].type, "fraction");
  }
});

test("pecahan berakar/berkurung lain ditumpuk", () => {
  for (const text of ["1/√2", "12/√3", "(5√3)/2", "(√6 + √2)/4", "x^2/2", "a/sin A"]) {
    assert.equal(first(text).type, "fraction", text);
  }
  const segment = first("1/√2");
  if (segment.type === "fraction") {
    assert.equal(segment.denominator[0].type, "sqrt");
  }
});

test("pangkat mentah menjadi superskrip", () => {
  assert.deepEqual(kinds("a^m × a^n = a^(m+n)"), [
    "sup",
    "text",
    "sup",
    "text",
    "sup",
  ]);
  const segment = first("a^m");
  assert.equal(segment.type, "sup");
  if (segment.type === "sup") {
    assert.deepEqual(segment.base, [{ type: "text", value: "a" }]);
    assert.deepEqual(segment.exponent, [{ type: "text", value: "m" }]);
    assert.equal(segment.label, "a pangkat m");
  }
  assert.equal(first("10^-3").type, "sup");
  assert.equal(first("sin^2 x").type, "sup");
  // Basis kurung tetap berkurung.
  const kurung = first("(a + b)^2");
  assert.equal(kurung.type, "sup");
  if (kurung.type === "sup") {
    assert.equal(kurung.base[0].type, "text");
    assert.equal(
      kurung.base[0].type === "text" && kurung.base[0].value,
      "(",
    );
  }
});

test("subskrip logaritma dan variabel", () => {
  const segment = first("log_a b");
  assert.equal(segment.type, "sub");
  if (segment.type === "sub") {
    assert.deepEqual(segment.base, [{ type: "text", value: "log" }]);
    assert.deepEqual(segment.subscript, [{ type: "text", value: "a" }]);
    assert.equal(segment.label, "log basis a");
  }
  assert.equal(first("log_2 8 = 3").type, "sub");
  assert.equal(first("log_(a+b) c").type, "sub");
  assert.equal(first("x_1").type, "sub");
  assert.equal(first("a_n").type, "sub");
});

test("pecahan angka lama tetap bertumpuk, termasuk campuran", () => {
  assert.deepEqual(kinds("1/2 + 1 5/6"), ["fraction", "text", "fraction"]);
  const segment = parseMathText("1 5/6")[0];
  assert.equal(segment.type === "fraction" && segment.whole, "1");
});

test("teks bukan rumus tidak diubah", () => {
  for (const text of [
    "Tanggal 11/12/2026, kelas 5/6, kecepatan 60 km/jam",
    "Buka gradeup.web.id sekarang",
    "Nama kolom course_id dan lesson_id",
    "Hitung 12 / 4 = 3",
    "Kata biasa tanpa rumus sama sekali",
    "Untuk SD/MI dan layanan 24/7",
  ]) {
    assert.deepEqual(kinds(text), ["text"], text);
  }
});

test("teks asli utuh bila segmen digabung kembali", () => {
  for (const text of [
    "sin 60° = √3/2 dan cos 45° = √2/2",
    "a^m × a^n = a^(m+n), log_a b = c",
    "√(16/25) = 4/5, 1/√2 dirasionalkan",
    "(5√3)/2 m, tinggi 4√3 m",
    "Tanggal 11/12/2026 kelas 5/6",
    "",
  ]) {
    const joined = parseMathText(text)
      .map((s) => (s.type === "text" ? s.value : s.raw))
      .join("");
    assert.equal(joined, text);
  }
});
