/**
 * Uji unit transformasi rumus di HTML materi iframe.
 * Jalankan: node --test src/lib/math-html.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { renderMathInHtml } from "./math-html.ts";

test("pangkat dan subskrip materi menjadi sup/sub", () => {
  const html = renderMathInHtml("<p>a^m × a^n = a^(m+n), log_a b</p>");
  assert.match(html, /a<sup class="gu-sup">m<\/sup>/);
  assert.match(html, /a<sup class="gu-sup">m\+n<\/sup>/);
  assert.match(html, /log<sub class="gu-sub">a<\/sub> b/);
  assert.doesNotMatch(html, /a\^m|log_a/);
});

test("√3/2 menjadi pecahan berakar dengan vinculum", () => {
  const html = renderMathInHtml("<p>sin 60° = √3/2</p>");
  assert.match(html, /class="gu-fraction"[^>]*aria-label="akar 3 per 2"/);
  assert.match(html, /class="gu-sqrt__radicand">3<\/span>/);
  assert.doesNotMatch(html, /√3\/2/);
});

test("tag, atribut, style, script, dan kode tidak disentuh", () => {
  const source =
    '<style>.x::after{content:"a^m"}</style>' +
    '<p title="√3/2">√3</p>' +
    "<script>var s = 'log_a';</script>" +
    "<pre>a^m log_a</pre>" +
    '<img alt="√3/2" src="gambar.png">';
  const html = renderMathInHtml(source);
  assert.match(html, /<style>\.x::after\{content:"a\^m"\}<\/style>/);
  assert.match(html, /title="√3\/2"/);
  assert.match(html, /var s = 'log_a';/);
  assert.match(html, /<pre>a\^m log_a<\/pre>/);
  assert.match(html, /alt="√3\/2"/);
  // Teks materi di luar tag tetap dirender.
  assert.match(html, /class="gu-sqrt__radicand">3<\/span>/);
});

test("entitas dan teks bukan rumus dipertahankan", () => {
  const source = "<p>11/12/2026 &bull; kelas 5/6 &minus; 60 km/jam</p>";
  assert.equal(renderMathInHtml(source), source);
});
