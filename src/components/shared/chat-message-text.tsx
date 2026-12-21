import { Fragment } from "react";

/**
 * Render teks chat dengan dukungan **tebal** saja.
 *
 * Keamanan: isi pesan TIDAK pernah disisipkan sebagai HTML.
 * Semua potongan teks dirender sebagai text node React (otomatis
 * di-escape), dan satu-satunya elemen yang dibuat adalah <strong>
 * untuk segmen **...**. Jadi "<script>", "<img onerror=...>",
 * atau tag lain dari admin/siswa tampil sebagai teks biasa.
 *
 * Aturan segmen tebal:
 * - diawali dan diakhiri "**" pada baris yang sama;
 * - isi tidak kosong dan tidak diawali/diakhiri spasi;
 * - "**" tanpa pasangan dibiarkan tampil apa adanya.
 */
const BOLD_SEGMENT = /(\*\*[^\s*](?:[^*\n]*[^\s*])?\*\*)/g;

export function ChatMessageText({ text }: { text: string }) {
  const parts = text.split(BOLD_SEGMENT);

  return (
    <>
      {parts.map((part, index) => {
        if (
          part.length > 4 &&
          part.startsWith("**") &&
          part.endsWith("**")
        ) {
          return (
            <strong key={index} className="font-bold">
              {part.slice(2, -2)}
            </strong>
          );
        }

        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}
