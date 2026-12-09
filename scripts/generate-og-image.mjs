// Menghasilkan public/og-image.png (1200x630) dari base64 teks yang
// tersimpan di repo. Jalur ini dipakai karena snapshot push hanya
// menerima berkas UTF-8, sedangkan pratinjau tautan Facebook/WhatsApp
// membutuhkan PNG. Sumber desain: public/og-image.svg.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base64 = readFileSync(
  join(root, "scripts", "og-image.png.base64.txt"),
  "utf8",
).replace(/\s+/g, "");
const png = Buffer.from(base64, "base64");

// Periksa tanda tangan PNG dan dimensi IHDR (1200x630) sebelum menulis.
const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
if (
  png.length < 24 ||
  signature.some((byte, index) => png[index] !== byte) ||
  png.readUInt32BE(16) !== 1200 ||
  png.readUInt32BE(20) !== 630
) {
  throw new Error("og-image.png.base64.txt bukan PNG 1200x630 yang valid.");
}

writeFileSync(join(root, "public", "og-image.png"), png);
console.log(`og-image.png dibuat (${png.length} byte, 1200x630).`);
