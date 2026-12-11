/**
 * Tampilan pecahan bertumpuk: pembilang di atas garis, penyebut di
 * bawah; bilangan campuran menampilkan bagian bulat di kiri.
 *
 * Murni markup + CSS ringan (.gu-fraction di index.css), tanpa
 * pustaka matematika, agar tetap ringan di HP RAM kecil dan tidak
 * merusak layout pilihan jawaban (inline, mengikuti ukuran huruf
 * teks di sekitarnya).
 *
 * Aksesibel: pembaca layar membaca label "1 5 per 6", bukan
 * angka-angka bertumpuknya satu per satu.
 */
export function Fraction({
  whole,
  numerator,
  denominator,
  label,
}: {
  whole?: string | null;
  numerator: string;
  denominator: string;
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
