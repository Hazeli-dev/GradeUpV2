// Menghasilkan sampul Buku Latihan Digital di public/buku/ dari
// base64 teks di repo (snapshot push hanya menerima UTF-8), pola
// yang sama dengan generate-avatars.mjs. Sampul adalah gambar
// produk sebenarnya dari toko Lynk.id GradeUp Studio yang sudah
// dioptimalkan (512x512 WebP) agar ringan dan tidak bergantung
// pada CDN luar.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const covers = [
  "buku-siap-tka-sd-2027",
  "buku-bundle-worksheet-matematika-sd",
  "buku-7-hari-lancar-berhitung",
];

mkdirSync(join(root, "public", "buku"), { recursive: true });
for (const name of covers) {
  const base64 = readFileSync(
    join(root, "scripts", `${name}.webp.base64.txt`),
    "utf8",
  ).replace(/\s+/g, "");
  const webp = Buffer.from(base64, "base64");
  if (
    webp.length < 12 ||
    webp.toString("ascii", 0, 4) !== "RIFF" ||
    webp.toString("ascii", 8, 12) !== "WEBP"
  ) {
    throw new Error(`${name}.webp.base64.txt bukan WebP valid.`);
  }
  writeFileSync(join(root, "public", "buku", `${name}.webp`), webp);
  console.log(`${name}.webp dibuat (${webp.length} byte).`);
}
