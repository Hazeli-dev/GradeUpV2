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
  const badge = !paid
    ? { label: "Gratis", className: "bg-emerald-500 text-white" }
    : book.priceLabel
      ? { label: "Bayar Seikhlasnya", className: "bg-amber-400 text-amber-950" }
      : book.normalPrice
        ? { label: "Harga Promo", className: "bg-amber-400 text-amber-950" }
        : null;
  const TitleTag = headingLevel === 2 ? "h2" : "h3";

  return (
    <article className={`group flex flex-col overflow-hidden ${compact ? "rounded-2xl" : "rounded-3xl"} border border-slate-200/80 bg-white/90 shadow-[0_12px_36px_-22px_rgba(15,118,110,0.35)] transition-all duration-300 hover:-translate-y-1 hover:border-emerald-300/80 hover:shadow-[0_28px_60px_-28px_rgba(15,118,110,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-slate-700/70 dark:bg-slate-900/85 dark:hover:border-emerald-700/70`}>
      {/* Sampul tampil UTUH: object-contain + bantalan di dalam
          bingkai, tidak pernah dipotong tepi bingkai (teks sisi
          sampul seperti "PANCASILA" tidak terpotong). Badge tidak
          melayang di atas sampul agar tidak menimpa teks sampul —
          badge tampil di area teks kartu di bawah sampul. */}
      <div className={`aspect-square bg-emerald-50 dark:bg-slate-800 ${compact ? "p-2.5" : "p-4"}`}>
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
        <p className={`${compact ? "line-clamp-2 text-[9px] tracking-[0.1em]" : "text-[11px] tracking-[0.14em]"} font-bold uppercase text-teal-700 dark:text-emerald-300`}>
          {book.detail}
        </p>

        <TitleTag className={`${compact ? "mt-1.5 line-clamp-3 min-h-[3.75rem] text-sm" : "mt-2 text-lg"} font-bold leading-snug text-slate-950 dark:text-white`}>
          {book.title}
        </TitleTag>

        <p className={`${compact ? "mt-2 line-clamp-2 text-xs leading-5" : "mt-3 text-sm leading-6"} text-slate-600 dark:text-slate-300`}>
          {book.description}
        </p>

        {paid && book.premiumBonus === true && (
          <p className={`${compact ? "mt-3 px-2 py-1 text-[9px]" : "mt-4 px-3 py-1.5 text-[11px]"} inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 font-bold text-teal-800 dark:bg-emerald-950 dark:text-emerald-200`}>
            <Gift className="h-3.5 w-3.5" />
            {compact ? "Bonus Premium 1 bulan" : "Bonus Premium GradeUp 1 bulan gratis"}
          </p>
        )}

        <div className={`mt-auto ${compact ? "pt-4" : "pt-6"}`}>
          <div className={`flex flex-wrap items-baseline gap-x-2.5 gap-y-1 border-t border-slate-100 ${compact ? "pt-3" : "pt-4"} dark:border-slate-800`}>
            <span className={`${compact ? (book.priceLabel ? "text-base" : "text-lg") : "text-2xl"} font-black tracking-tight text-teal-800 dark:text-emerald-300`}>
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
            className={`${compact ? "mt-3 h-9 px-3 text-xs" : "mt-4 h-11 px-5 text-sm"} inline-flex w-full items-center justify-center rounded-xl bg-teal-700 font-bold text-white transition-colors duration-300 hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:focus-visible:ring-emerald-400`}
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
    <div className="mx-auto mt-10 flex max-w-3xl flex-col items-center gap-4 rounded-3xl border border-emerald-300/70 bg-gradient-to-r from-emerald-100/90 via-white/80 to-emerald-100/90 px-6 py-6 text-center shadow-[0_18px_45px_-25px_rgba(6,78,59,0.55)] dark:border-emerald-800/60 dark:from-emerald-950/70 dark:via-slate-900/80 dark:to-emerald-950/70 sm:flex-row sm:text-left">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/25 dark:bg-emerald-400 dark:text-[#123b29]">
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
      className="relative isolate overflow-hidden bg-gradient-to-b from-[#cfeae3] via-[#fdf6e3] to-[#cfeae3] transition-colors duration-300 ease-in-out dark:from-[#0b1f19] dark:via-[#12241a] dark:to-[#0b1f19]"
    >
      <div className="container py-20 sm:py-28">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-teal-50 px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-teal-800 transition-colors duration-300 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200 sm:text-[11px]">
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
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-bold text-white transition-colors duration-300 hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:focus-visible:ring-emerald-400"
          >
            Lihat semua buku
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
