import { ArrowRight, BookOpen } from "lucide-react";
import {
  DigitalWorkbookCard,
  DigitalWorkbooksBonusBanner,
  STORE_CATALOG_URL,
} from "@/components/public/digital-workbooks";
import { digitalWorkbooks } from "@/components/public/digital-workbooks-data";

/**
 * Halaman khusus "/buku": etalase lengkap Buku Latihan Digital
 * GradeUp Studio. Seluruh buku berasal dari data terpusat
 * digital-workbooks-data.ts (sumber yang sama dengan bagian buku
 * unggulan di beranda), jadi buku baru cukup ditambahkan di sana.
 *
 * Rute ini dimuat lazy (chunk terpisah) dari src/routes/index.tsx
 * dan sampul tiap kartu dimuat lazy, agar ringan di HP RAM kecil.
 * Tombol beli menuju produk Lynk.id masing-masing; bonus Premium
 * 1 bulan disebut tanpa menulis kode bonus di halaman.
 */
export default function BooksPage() {
  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-b from-[#cfeae3] via-[#fdf6e3] to-[#cfeae3] transition-colors duration-300 ease-in-out dark:from-[#0b1f19] dark:via-[#12241a] dark:to-[#0b1f19]">
      <div className="container py-14 sm:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-teal-50 px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-teal-800 transition-colors duration-300 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200 sm:text-[11px]">
            <BookOpen className="h-3.5 w-3.5" />
            Buku Latihan Digital
          </span>

          <h1 className="mt-5 text-[1.85rem] font-extrabold leading-[1.2] tracking-[-0.035em] text-slate-950 dark:text-white sm:text-4xl lg:text-[2.65rem]">
            Semua buku latihan GradeUp Studio.
          </h1>

          <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-base sm:leading-8">
            {digitalWorkbooks.length} workbook digital yang bisa
            dikerjakan dan dicetak di rumah, melengkapi materi dan
            latihan yang sudah kamu kerjakan di GradeUp. Setiap
            pembelian buku berbayar mendapat bonus Premium GradeUp 1
            bulan gratis.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {digitalWorkbooks.map((book) => (
            <DigitalWorkbookCard
              key={book.url}
              book={book}
              headingLevel={2}
            />
          ))}
        </div>

        <DigitalWorkbooksBonusBanner />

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
