// Menghasilkan avatar WebP di public/avatars/ dari base64 teks di repo
// (snapshot push hanya menerima UTF-8), pola yang sama dengan
// generate-pwa-icons.mjs. Avatar tidak lagi ikut bundle JS.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(join(root, "public", "avatars"), { recursive: true });
for (let n = 1; n <= 12; n += 1) {
  const name = `avatar-${String(n).padStart(2, "0")}`;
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
  writeFileSync(join(root, "public", "avatars", `${name}.webp`), webp);
  console.log(`${name}.webp dibuat (${webp.length} byte).`);
}
