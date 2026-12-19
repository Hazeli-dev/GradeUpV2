import type { ReactNode } from "react";

/**
 * Tampilan pecahan bertumpuk: pembilang di atas garis, penyebut di
 * bawah; bilangan campuran menampilkan bagian bulat di kiri.
 * Pembilang/penyebut boleh berupa simpul rumus (mis. akar √3
 * pada √3/2), bukan hanya angka.
 *
 * Murni markup + CSS ringan (.gu-fraction di index.css), tanpa
 * pustaka matematika, agar tetap ringan di HP RAM kecil dan tidak
 * merusak layout pilihan jawaban (inline, mengikuti ukuran huruf
 * teks di sekitarnya).
 *
 * Aksesibel: pembaca layar membaca label "akar 3 per 2", bukan
 * angka-angka bertumpuknya satu per satu.
 */
export function Fraction({
  whole,
  numerator,
  denominator,
  label,
}: {
  whole?: string | null;
  numerator: ReactNode;
  denominator: ReactNode;
  label: string;
}) {
  return (
    <span className="gu-fraction" role="math" aria-label={label}>
      <span aria-hidden="true" className="gu-fraction__inner">
        {whole ? <span className="gu-fraction__whole">{whole}</span> : null}
        <span className="gu-fraction__stack">
          <span className="gu-fraction__num">{numerator}</span>
          <span className="gu-fraction__den">{denominator}</span>
        </span>
      </span>
    </span>
  );
}

/**
 * Tampilan akar dengan garis atas (vinculum) yang menutupi
 * seluruh radikan, sehingga √3/2 terbaca sebagai pecahan
 * berakar dan √(16/25) jelas seluruh pecahannya di dalam akar.
 */
export function Sqrt({
  radicand,
  label,
  tall = false,
}: {
  radicand: ReactNode;
  label: string;
  /** Radikan berupa pecahan bertumpuk: tanda akar diperbesar. */
  tall?: boolean;
}) {
  return (
    <span
      className={tall ? "gu-sqrt gu-sqrt--tall" : "gu-sqrt"}
      role="math"
      aria-label={label}
    >
      <span aria-hidden="true" className="gu-sqrt__sign">
        √
      </span>
      <span aria-hidden="true" className="gu-sqrt__radicand">
        {radicand}
      </span>
    </span>
  );
}
