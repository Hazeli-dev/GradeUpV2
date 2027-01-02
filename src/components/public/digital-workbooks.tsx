import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink, Gift } from "lucide-react";
import {
  digitalWorkbooks,
  type DigitalWorkbook,
} from "./digital-workbooks-data";

/**
 * Etalase "Buku Latihan Digital" GradeUp Studio di Lynk.id.
 * Data buku terpusat di digital-workbooks-data.ts — menambah buku
 * cukup menambah satu entri di sana plus file sampul base64 (lihat
 * petunjuk di file data tersebut).
 *
 * Beranda (`DigitalWorkbooks`) hanya menampilkan buku unggulan
 * (`featured: true`, saat ini 3 buku) dengan tombol "Lihat semua
 * buku" menuju halaman khusus `/buku`
 * (src/pages/public/books-page.tsx), yang menampilkan 30 buku pilihan merata semua kategori
 * (sisanya dibuka lewat tombol "Lihat Semua Koleksi") memakai
 * kartu ramping dan banner bonus yang sama dari file ini.
 *
 * Sampul adalah gambar produk sebenarnya dari toko, dioptimalkan
 * (512x512 WebP ringan) dan disajikan dari aset sendiri di /buku/
 * yang dihasilkan saat build oleh scripts/generate-buku-covers.mjs
 * (pola base64 yang sama dengan avatar), jadi tidak bergantung
 * pada CDN luar. Gambar dimuat lazy dengan dimensi tetap agar
 * ringan di HP RAM kecil dan tidak menggeser tata letak.
 *
 * Komponen ini dimuat sebagai chunk terpisah (lazy) dari
 * home-page.tsx karena berada jauh di bawah lipatan; halaman /buku
 * juga lazy sebagai rute tersendiri.
 */

export const STORE_CATALOG_URL =
  "https://lynk.id/gradeupstudio/page/katalog";

function formatPrice(price: number): string {
  return price === 0
    ? "Gratis"
    : `Rp${price.toLocaleString("id-ID")}`;
}

export function DigitalWorkbookCard({
  book,
  headingLevel = 3,
  compact = false,
}: {
  book: DigitalWorkbook;
  /** Tingkat judul kartu: h3 di beranda (di bawah h2 bagian), h2 di /buku (di bawah h1 halaman). */
  headingLevel?: 2 | 3;
  /** Kartu ramping untuk grid padat /buku (4-5 per baris desktop, 2 di HP). */
  compact?: boolean;
}) {
  const paid = book.price > 0;
  // Compact (/buku): satu aksen hijau — Gratis solid, Seikhlasnya outline.
  // Non-compact (beranda) tidak diubah.
  const badge = !paid
    ? {
        label: "Gratis",
        className: compact
          ? "bg-emerald-700 text-white"
          : "bg-emerald-500 text-white",
      }
    : book.priceLabel
      ? {
          label: "Bayar Seikhlasnya",
          className: compact
            ? "border border-emerald-700 bg-white text-emerald-800 dark:border-emerald-500 dark:bg-slate-950 dark:text-emerald-300"
            : "bg-amber-400 text-amber-950",
        }
      : null;
  const TitleTag = headingLevel === 2 ? "h2" : "h3";

  return (
    <article className={`gu-ops-card group flex flex-col overflow-hidden ${compact ? "rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow duration-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900" : ""}`}>
      {/* Sampul tampil UTUH: object-contain + bantalan di dalam
          bingkai, tidak pernah dipotong tepi bingkai (teks sisi
          sampul seperti "PANCASILA" tidak terpotong). Badge tidak
          melayang di atas sampul agar tidak menimpa teks sampul —
          badge tampil di area teks kartu di bawah sampul. */}
      <div className={`aspect-square ${compact ? "border-b border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60" : "bg-emerald-50 p-4 dark:bg-slate-800"}`}>
        <img
          src={`/buku/${book.cover}`}
          alt={`Sampul buku ${book.title}`}
          width={512}
          height={512}
          loading="lazy"
          decoding="async"
          className="h-full w-full rounded-lg object-contain shadow-sm"
        />
      </div>

      <div className={`flex flex-1 flex-col ${compact ? "p-3.5" : "p-6"}`}>
        {badge && (
          <span
            className={`mb-2 inline-flex w-fit rounded-full font-extrabold uppercase tracking-wide shadow-sm ${compact ? "px-2 py-1 text-[9px]" : "px-3 py-1.5 text-[10px]"} ${badge.className}`}
          >
            {badge.label}
          </span>
        )}
        <p className={`${compact ? "line-clamp-2 text-[10px] tracking-[0.1em] text-slate-500 dark:text-slate-400" : "text-[11px] tracking-[0.14em] text-teal-700 dark:text-emerald-300"} font-bold uppercase`}>
          {book.detail}
        </p>

        <TitleTag className={`${compact ? "mt-1.5 line-clamp-3 min-h-[3.9rem] text-[15px] font-extrabold" : "mt-2 text-lg font-bold"} leading-snug text-slate-950 dark:text-white`}>
          {book.title}
        </TitleTag>

        <p className={`${compact ? "mt-2 line-clamp-2 text-xs leading-5" : "mt-3 text-sm leading-6"} text-slate-600 dark:text-slate-300`}>
          {book.description}
        </p>

        {paid && book.premiumBonus === true && (
          <p className={`${compact ? "mt-3 border border-emerald-200 px-2 py-1 text-[10px] text-emerald-800 dark:border-emerald-800 dark:text-emerald-200" : "mt-4 px-3 py-1.5 text-[11px] text-teal-800 dark:text-emerald-200"} inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 font-bold dark:bg-emerald-950`}>
            <Gift className="h-3.5 w-3.5" />
            {compact ? "Bonus Premium 1 bulan" : "Bonus Premium GradeUp 1 bulan gratis"}
          </p>
        )}

        <div className={`mt-auto ${compact ? "pt-4" : "pt-6"}`}>
          <div className={`flex flex-wrap items-baseline gap-x-2.5 gap-y-1 border-t border-slate-100 ${compact ? "pt-3" : "pt-4"} dark:border-slate-800`}>
            <span className={`${compact ? "text-xl text-slate-950 dark:text-white" : "text-2xl text-teal-800 dark:text-emerald-300"} font-black tabular-nums tracking-tight`}>
              {book.priceLabel ?? formatPrice(book.price)}
            </span>
            {book.normalPrice && (
              <span className={`${compact ? "text-xs" : "text-sm"} font-semibold text-slate-400 line-through dark:text-slate-500`}>
                {formatPrice(book.normalPrice)}
              </span>
            )}
          </div>

          <a
            href={book.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`${compact ? "mt-3 h-10 bg-emerald-700 px-3 text-[13px] hover:bg-emerald-800 focus-visible:ring-emerald-600 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500" : "mt-4 h-11 bg-teal-700 px-5 text-sm hover:bg-teal-800 focus-visible:ring-teal-600 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"} inline-flex w-full items-center justify-center rounded-full font-bold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-emerald-400`}
          >
            {paid ? (compact ? "Beli" : "Beli di Lynk.id") : compact ? "Ambil Gratis" : "Ambil Gratis di Lynk.id"}
            <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        </div>
      </div>
    </article>
  );
}

/** Banner bonus Premium untuk kartu bertanda Bonus Premium (kode tidak ditulis di halaman). */
export function DigitalWorkbooksBonusBanner() {
  return (
    <div className="gu-ops-card mx-auto mt-10 flex max-w-3xl flex-col items-center gap-4 px-6 py-6 text-center sm:flex-row sm:text-left">
      <span className="gu-icon-chip h-12 w-12">
        <Gift className="h-6 w-6" />
      </span>

      <p className="min-w-0 flex-1 text-sm leading-6 text-slate-700 dark:text-slate-200">
        <span className="font-black text-teal-900 dark:text-emerald-200">
          Bonus Premium GradeUp 1 bulan gratis untuk buku berbayar
          yang kartunya bertanda Bonus Premium.
        </span>{" "}
        Kode bonus dikirim lewat email pembelian buku tersebut — kuota
        terbatas, jadi jangan sampai kehabisan.
      </p>
    </div>
  );
}

export function DigitalWorkbooks() {
  const featuredBooks = digitalWorkbooks.filter((book) => book.featured);

  return (
    <section
      aria-labelledby="buku-latihan-digital"
      className="page-bg-fresh transition-colors duration-300 ease-in-out"
    >
      <div className="container py-12 sm:py-16">
        <div className="mx-auto max-w-2xl text-center">
          <span className="gu-eyebrow justify-center">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Buku Latihan Digital
          </span>

          <h2
            id="buku-latihan-digital"
            className="mt-5 text-[1.85rem] font-extrabold leading-[1.2] tracking-[-0.035em] text-slate-950 dark:text-white sm:text-3xl lg:text-[2.65rem]"
          >
            Latihan di kertas, makin mantap di GradeUp.
          </h2>

          <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-base sm:leading-8">
            Ini buku unggulan dari workbook digital GradeUp Studio yang bisa dikerjakan dan dicetak di
            rumah, melengkapi materi dan latihan yang sudah kamu
            kerjakan di GradeUp.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {featuredBooks.map((book) => (
            <DigitalWorkbookCard key={book.url} book={book} />
          ))}
        </div>

        <DigitalWorkbooksBonusBanner />

        <div className="mt-8 text-center">
          <Link
            to="/buku"
            className="inline-flex items-center gap-2 rounded-full bg-teal-700 px-6 py-3 text-sm font-bold text-white transition-colors duration-300 hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:focus-visible:ring-emerald-400"
          >
            Lihat semua buku
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
