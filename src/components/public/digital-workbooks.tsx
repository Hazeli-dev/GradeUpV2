import { useRef, useState } from "react";
import { ArrowRight, ChevronDown, ExternalLink, Gift } from "lucide-react";
import {
  digitalWorkbooks,
  type DigitalWorkbook,
} from "./digital-workbooks-data";

/**
 * Bagian "Buku Latihan Digital" di beranda publik: etalase buku
 * GradeUp Studio di Lynk.id. Data buku terpusat di
 * digital-workbooks-data.ts — menambah buku cukup menambah satu
 * entri di sana plus file sampul base64 (lihat petunjuk di file
 * data tersebut).
 *
 * Beranda menampilkan enam buku pertama; tombol "Lihat lebih
 * banyak" membuka sisanya di tempat yang sama, lalu tombol
 * "Lihat semua buku di toko" menuju katalog Lynk.id.
 *
 * Sampul adalah gambar produk sebenarnya dari toko, dioptimalkan
 * (512x512 WebP ringan) dan disajikan dari aset sendiri di /buku/
 * yang dihasilkan saat build oleh scripts/generate-buku-covers.mjs
 * (pola base64 yang sama dengan avatar), jadi tidak bergantung
 * pada CDN luar. Gambar dimuat lazy dengan dimensi tetap agar
 * ringan di HP RAM kecil dan tidak menggeser tata letak; sampul
 * buku di luar enam pertama baru dimuat setelah etalase dibuka.
 *
 * Komponen ini dimuat sebagai chunk terpisah (lazy) dari
 * home-page.tsx karena berada jauh di bawah lipatan.
 */

const STORE_CATALOG_URL = "https://lynk.id/gradeupstudio/page/katalog";
const INITIAL_VISIBLE = 6;

function formatPrice(price: number): string {
  return price === 0
    ? "Gratis"
    : `Rp${price.toLocaleString("id-ID")}`;
}

function WorkbookCard({ book }: { book: DigitalWorkbook }) {
  const paid = book.price > 0;
  const badge = !paid
    ? { label: "Gratis", className: "bg-emerald-500 text-white" }
    : book.normalPrice
      ? { label: "Harga Promo", className: "bg-amber-400 text-amber-950" }
      : null;

  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white/90 shadow-[0_12px_36px_-22px_rgba(15,118,110,0.35)] transition-all duration-300 hover:-translate-y-1 hover:border-emerald-300/80 hover:shadow-[0_28px_60px_-28px_rgba(15,118,110,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-slate-700/70 dark:bg-slate-900/85 dark:hover:border-emerald-700/70">
      <div className="relative aspect-square overflow-hidden bg-emerald-50 dark:bg-slate-800">
        <img
          src={`/buku/${book.cover}`}
          alt={`Sampul buku ${book.title}`}
          width={512}
          height={512}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
        {badge && (
          <span
            className={`absolute right-4 top-4 rounded-full px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide shadow-sm ${badge.className}`}
          >
            {badge.label}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-700 dark:text-emerald-300">
          {book.detail}
        </p>

        <h3 className="mt-2 text-lg font-bold leading-snug text-slate-950 dark:text-white">
          {book.title}
        </h3>

        <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
          {book.description}
        </p>

        {paid && (
          <p className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-teal-800 dark:bg-emerald-950 dark:text-emerald-200">
            <Gift className="h-3.5 w-3.5" />
            Bonus Premium GradeUp 1 bulan gratis
          </p>
        )}

        <div className="mt-auto pt-6">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 border-t border-slate-100 pt-4 dark:border-slate-800">
            <span className="text-2xl font-black tracking-tight text-teal-800 dark:text-emerald-300">
              {formatPrice(book.price)}
            </span>
            {book.normalPrice && (
              <span className="text-sm font-semibold text-slate-400 line-through dark:text-slate-500">
                {formatPrice(book.normalPrice)}
              </span>
            )}
          </div>

          <a
            href={book.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl bg-teal-700 px-5 text-sm font-bold text-white transition-colors duration-300 hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:focus-visible:ring-emerald-400"
          >
            {paid ? "Beli di Lynk.id" : "Ambil Gratis di Lynk.id"}
            <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        </div>
      </div>
    </article>
  );
}

export function DigitalWorkbooks() {
  const [expanded, setExpanded] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const visibleBooks = expanded
    ? digitalWorkbooks
    : digitalWorkbooks.slice(0, INITIAL_VISIBLE);
  const hiddenCount = digitalWorkbooks.length - INITIAL_VISIBLE;

  const toggleExpanded = () => {
    if (expanded) {
      setExpanded(false);
      gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      setExpanded(true);
    }
  };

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
            {digitalWorkbooks.length} workbook digital GradeUp Studio yang
            bisa dikerjakan dan dicetak di rumah, melengkapi materi dan
            latihan yang sudah kamu kerjakan di GradeUp.
          </p>
        </div>

        <div
          ref={gridRef}
          className="mt-12 grid scroll-mt-24 gap-6 sm:grid-cols-2 lg:grid-cols-3"
        >
          {visibleBooks.map((book) => (
            <WorkbookCard key={book.url} book={book} />
          ))}
        </div>

        {hiddenCount > 0 && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={toggleExpanded}
              aria-expanded={expanded}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-bold text-white transition-colors duration-300 hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:focus-visible:ring-emerald-400"
            >
              {expanded
                ? "Tampilkan lebih sedikit"
                : `Lihat lebih banyak (${hiddenCount} buku lagi)`}
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-300 motion-reduce:transition-none ${
                  expanded ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>
        )}

        <div className="mx-auto mt-10 flex max-w-3xl flex-col items-center gap-4 rounded-3xl border border-emerald-300/70 bg-gradient-to-r from-emerald-100/90 via-white/80 to-emerald-100/90 px-6 py-6 text-center shadow-[0_18px_45px_-25px_rgba(6,78,59,0.55)] dark:border-emerald-800/60 dark:from-emerald-950/70 dark:via-slate-900/80 dark:to-emerald-950/70 sm:flex-row sm:text-left">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/25 dark:bg-emerald-400 dark:text-[#123b29]">
            <Gift className="h-6 w-6" />
          </span>

          <p className="min-w-0 flex-1 text-sm leading-6 text-slate-700 dark:text-slate-200">
            <span className="font-black text-teal-900 dark:text-emerald-200">
              Bonus pembeli buku berbayar: Premium GradeUp 1 bulan gratis.
            </span>{" "}
            Kode bonus dikirim lewat email pembelian — kuota terbatas, jadi
            jangan sampai kehabisan.
          </p>
        </div>

        <div className="mt-8 text-center">
          <a
            href={STORE_CATALOG_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-slate-800 dark:focus-visible:ring-emerald-400"
          >
            Lihat semua buku di toko
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
