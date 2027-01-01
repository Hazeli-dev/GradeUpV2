// Menghasilkan latar jaringan ikon pendidikan di
// public/latar-gradeup-v1.webp dari base64 teks di repo
// (snapshot push hanya menerima UTF-8), pola yang sama
// dengan generate-buku-covers.mjs. Gambar 1600x900 WebP
// terkompresi agar ringan di HP RAM kecil.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base64 = readFileSync(
  join(root, "scripts", "latar-gradeup-v1.webp.base64.txt"),
  "utf8",
).replace(/\s+/g, "");
const webp = Buffer.from(base64, "base64");
if (
  webp.length < 12 ||
  webp.toString("ascii", 0, 4) !== "RIFF" ||
  webp.toString("ascii", 8, 12) !== "WEBP"
) {
  throw new Error("latar-gradeup-v1.webp.base64.txt bukan WebP valid.");
}
mkdirSync(join(root, "public"), { recursive: true });
writeFileSync(join(root, "public", "latar-gradeup-v1.webp"), webp);
console.log(`latar-gradeup-v1.webp dibuat (${webp.length} byte).`);
