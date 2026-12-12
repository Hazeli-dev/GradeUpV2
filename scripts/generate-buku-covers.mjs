// Menghasilkan sampul Buku Latihan Digital di public/buku/ dari
// base64 teks di repo (snapshot push hanya menerima UTF-8), pola
// yang sama dengan generate-avatars.mjs. Sampul adalah gambar
// produk sebenarnya dari toko Lynk.id GradeUp Studio yang sudah
// dioptimalkan (512x512 WebP) agar ringan dan tidak bergantung
// pada CDN luar.
//
// Semua file scripts/buku-*.webp.base64.txt ditemukan otomatis,
// jadi menambah buku baru cukup menambah file base64 sampulnya
// dan satu entri data di
// src/components/public/digital-workbooks-data.ts — skrip ini
// tidak perlu diubah.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const suffix = ".webp.base64.txt";
const covers = readdirSync(join(root, "scripts"))
  .filter((name) => name.startsWith("buku-") && name.endsWith(suffix))
  .map((name) => name.slice(0, -suffix.length))
  .sort();

if (covers.length === 0) {
  throw new Error("Tidak ada file scripts/buku-*.webp.base64.txt.");
}

mkdirSync(join(root, "public", "buku"), { recursive: true });
for (const name of covers) {
  const base64 = readFileSync(
    join(root, "scripts", `${name}${suffix}`),
    "utf8",
  ).replace(/\s+/g, "");
  const webp = Buffer.from(base64, "base64");
  if (
    webp.length < 12 ||
    webp.toString("ascii", 0, 4) !== "RIFF" ||
    webp.toString("ascii", 8, 12) !== "WEBP"
  ) {
    throw new Error(`${name}${suffix} bukan WebP valid.`);
  }
  writeFileSync(join(root, "public", "buku", `${name}.webp`), webp);
  console.log(`${name}.webp dibuat (${webp.length} byte).`);
}
