// Menghasilkan ikon PWA PNG di public/icons/ dari base64 teks di repo
// (snapshot push hanya menerima UTF-8). Desain logo GradeUp pilihan user: G hijau emerald +
// panah oranye naik di latar krem (maskable zona aman 72%).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const icons = [
  ["icon-192", 192],
  ["icon-512", 512],
  ["icon-maskable-512", 512],
  ["apple-touch-icon", 180],
];
mkdirSync(join(root, "public", "icons"), { recursive: true });
const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
for (const [name, size] of icons) {
  const base64 = readFileSync(
    join(root, "scripts", `${name}.png.base64.txt`),
    "utf8",
  ).replace(/\s+/g, "");
  const png = Buffer.from(base64, "base64");
  if (
    png.length < 24 ||
    signature.some((byte, index) => png[index] !== byte) ||
    png.readUInt32BE(16) !== size ||
    png.readUInt32BE(20) !== size
  ) {
    throw new Error(`${name}.png.base64.txt bukan PNG ${size}x${size} valid.`);
  }
  writeFileSync(join(root, "public", "icons", `${name}.png`), png);
  console.log(`${name}.png dibuat (${png.length} byte, ${size}x${size}).`);
}
