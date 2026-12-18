import { useState } from "react";
import { ArrowRight, BookOpen, ChevronDown } from "lucide-react";
import {
  DigitalWorkbookCard,
  DigitalWorkbooksBonusBanner,
  STORE_CATALOG_URL,
} from "@/components/public/digital-workbooks";
import { digitalWorkbooks } from "@/components/public/digital-workbooks-data";

/**
 * Halaman khusus "/buku": etalase Buku Latihan Digital GradeUp
 * Studio. Sesuai keputusan pemilik (18 Des 2026) halaman ini tidak
 * lagi menampilkan seluruh koleksi sekaligus: awalnya hanya 30 buku
 * pilihan yang paling dicari dan merata dari semua kategori
 * (TKA, SD semua mapel, SMP semua mapel, SMA/UTBK, TK & cerita,
 * CPNS, BUMN, termasuk produk gratis), sisanya dibuka lewat tombol
 * "Lihat Semua Koleksi" yang mengembangkan grid di halaman ini.
 * Kartu ramping (compact): 2 per baris di HP, 4 di desktop,
 * 5 di layar lebar. Beranda tetap hanya 3 buku unggulan.
 *
 * Daftar pilihan di bawah memakai slug produk Lynk.id agar urutan
 * dan komposisinya stabil saat katalog bertambah; buku baru hasil
 * sinkronisasi otomatis masuk kelompok "sisanya". Bila buku pilihan
 * terhapus dari katalog, slotnya diisi buku lain agar tetap 30.
 */
const SHOWCASE_SLUGS = [
  // Ujian & TKA
  "o5xnwpx2m9le", // Siap TKA SD 2027
  "9qgl6dk7dgjp", // Siap TKA SMP 2027
  // SD: PAI, berhitung, semua mapel
  "r5kex9njjegg", // Paket Perangkat Ajar PAI SD
  "qlx41xnqexg0", // Kalkulator Jari Anak SD
  "ddzqnr543gzw", // Perkalian Cepat Anak SD (gratis)
  "8l652kp2eo58", // Bundle Worksheet Matematika SD 4-6
  "9l27zzgkgylg", // Bundle Worksheet Matematika SD 1-3
  "p31kzzerzjp2", // Bahasa Inggris SD 4-6
  "4z54enl5z7vz", // Bahasa Indonesia & Literasi SD 4-6
  "l713kr6dn879", // Bundle Worksheet IPAS SD 4-6
  "4rlky75r0lee", // Planner Belajar 30 Hari
  // LKPD Matematika SD (sebagian kelas)
  "81e9xx6ygj0e", // LKPD Kelas 1
  "97kp11kemnd9", // LKPD Kelas 3
  "g4l3x30dqzgl", // LKPD Kelas 5
  "wlxn3nkvnqmz", // LKPD Kelas 6
  // SMP: semua mapel
  "4r3koo4x5mlx", // Matematika SMP 7-9
  "lml83e01qgln", // Bahasa Inggris SMP 7-9
  "01gkrq5myz54", // IPA SMP 7-9
  "kw9xz7je7018", // IPS SMP 7-9
  "4w6edvv6r993", // Bahasa Indonesia SMP 7-9
  // SMA & UTBK
  "j897go2emgv8", // Siap UTBK SNBT 2027
  "gxwl63rlrxdo", // Matematika SMA 10-12
  // Gratis & cerita anak
  "63n287lz57xl", // 7 Hari Lancar Berhitung (gratis)
  "rkdwydew28yr", // Paket 25 Kisah Nabi & Rasul
  // TK & PAUD
  "k4rnq7k4e8qe", // Paket Belajar Anak TK Siap SD
  "rez7jvz5rooe", // Hijaiyah dan Doa Anak Saleh
  "4qe78ogwn654", // Menebalkan Huruf Anak TK (gratis)
  // CPNS & BUMN
  "3mekn0ok468x", // Bundle CPNS SKD Level 1-3
  "yoxepm12do81", // Simulasi Mini CPNS SKD (gratis)
  "11eo45ze8w72", // Bundle BUMN RBB Level 1-3
];

const SHOWCASE_LIMIT = 30;

function slugOf(url: string): string {
  return url.replace(/\/+$/, "").split("/").pop() ?? url;
}

const showcaseSet = new Set(SHOWCASE_SLUGS);
const bySlug = new Map(
  digitalWorkbooks.map((book) => [slugOf(book.url), book]),
);
const curated = SHOWCASE_SLUGS.map((slug) => bySlug.get(slug)).filter(
  (book): book is (typeof digitalWorkbooks)[number] => Boolean(book),
);
const rest = digitalWorkbooks.filter(
  (book) => !showcaseSet.has(slugOf(book.url)),
);
// Jaga tampilan awal tetap 30 walau ada buku pilihan yang terhapus.
const showcaseBooks = [...curated, ...rest].slice(0, SHOWCASE_LIMIT);
const remainingBooks = digitalWorkbooks.filter(
  (book) => !showcaseBooks.includes(book),
);

type BookGroup =
  | "semua"
  | "sd-1-3"
  | "sd-4-6"
  | "smp"
  | "sma-utbk"
  | "tka"
  | "tk-paud"
  | "cpns-bumn"
  | "gratis";

const FILTERS: { id: BookGroup; label: string }[] = [
  { id: "semua", label: "Semua" },
  { id: "sd-1-3", label: "SD Kelas 1–3" },
  { id: "sd-4-6", label: "SD Kelas 4–6" },
  { id: "smp", label: "SMP" },
  { id: "sma-utbk", label: "SMA & UTBK" },
  { id: "tka", label: "TKA" },
  { id: "tk-paud", label: "TK & PAUD" },
  { id: "cpns-bumn", label: "CPNS/BUMN" },
  { id: "gratis", label: "Gratis" },
];

type Book = (typeof digitalWorkbooks)[number];

/** Kelompok filter sebuah buku; buku lintas kelas/jenjang bisa masuk
 * lebih dari satu kelompok (mis. bundel kelas 1–6 tampil di kedua
 * kelompok SD, produk gratis CPNS tampil di CPNS/BUMN dan Gratis). */
function groupsOf(book: Book): BookGroup[] {
  const text = `${book.title} ${book.detail}`.toLowerCase();
  const groups: BookGroup[] = [];
  if (book.price === 0) groups.push("gratis");
  if (/\btka\b/.test(text)) groups.push("tka");
  if (/cpns|bumn/.test(text)) groups.push("cpns-bumn");
  if (/utbk|\bsma\b|kelas 10/.test(text)) groups.push("sma-utbk");
  if (/\bsmp\b|kelas 7/.test(text)) groups.push("smp");
  if (/\btk\b|paud|usia 4|usia 5|anak hebat|kisah nabi|ramadan ceria/.test(text))
    groups.push("tk-paud");
  const sdRange = text.match(/kelas (\d)(?:\s*[–-]\s*(\d))?\s*(?:sd|\/|$|\s)/);
  const isSd = /\bsd\b|anak sd/.test(text) && !groups.includes("tka");
  if (isSd) {
    if (sdRange) {
      const start = Number(sdRange[1]);
      const end = Number(sdRange[2] ?? sdRange[1]);
      if (start <= 3) groups.push("sd-1-3");
      if (end >= 4) groups.push("sd-4-6");
    } else {
      groups.push("sd-1-3", "sd-4-6");
    }
  }
  return groups;
}

/** Urutan dalam kelompok: per kelas mulai dari kelas terkecil. */
function classOrder(book: Book): number {
  const match = `${book.title} ${book.detail}`.match(/kelas (\d+)/i);
  return match ? Number(match[1]) : 99;
}

const groupedBooks = new Map<BookGroup, Book[]>(
  FILTERS.filter((f) => f.id !== "semua").map((f) => [
    f.id,
    digitalWorkbooks
      .filter((book) => groupsOf(book).includes(f.id))
      .sort(
        (a, b) =>
          classOrder(a) - classOrder(b) || a.title.localeCompare(b.title),
      ),
  ]),
);

export default function BooksPage() {
  const [showAll, setShowAll] = useState(false);
  const [group, setGroup] = useState<BookGroup>("semua");
  const visibleBooks =
    group !== "semua"
      ? (groupedBooks.get(group) ?? [])
      : showAll
        ? [...showcaseBooks, ...remainingBooks]
        : showcaseBooks;

  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-b from-[#cfeae3] via-[#fdf6e3] to-[#cfeae3] transition-colors duration-300 ease-in-out dark:from-[#0b1f19] dark:via-[#12241a] dark:to-[#0b1f19]">
      <div className="container py-14 sm:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-teal-50 px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-teal-800 transition-colors duration-300 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200 sm:text-[11px]">
            <BookOpen className="h-3.5 w-3.5" />
            Buku Latihan Digital
          </span>

          <h1 className="mt-5 text-[1.85rem] font-extrabold leading-[1.2] tracking-[-0.035em] text-slate-950 dark:text-white sm:text-4xl lg:text-[2.65rem]">
            Buku latihan pilihan GradeUp Studio.
          </h1>

          <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-base sm:leading-8">
            {showcaseBooks.length} buku yang paling dicari dari{" "}
            {digitalWorkbooks.length} workbook digital kami — merata
            dari TK, SD, SMP, SMA, sampai CPNS dan BUMN, yang bisa
            dikerjakan dan dicetak di rumah. Setiap pembelian buku
            berbayar mendapat bonus Premium GradeUp 1 bulan gratis.
          </p>
        </div>

        <div
          className="mt-10 flex flex-wrap justify-center gap-2"
          role="group"
          aria-label="Filter kelompok buku"
        >
          {FILTERS.map((filter) => {
            const count =
              filter.id === "semua"
                ? digitalWorkbooks.length
                : (groupedBooks.get(filter.id)?.length ?? 0);
            const active = group === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={active}
                onClick={() => setGroup(filter.id)}
                className={
                  active
                    ? "rounded-full bg-teal-700 px-4 py-2 text-xs font-bold text-white transition-colors dark:bg-emerald-500 dark:text-slate-950 sm:text-sm"
                    : "rounded-full border border-teal-200 bg-white/80 px-4 py-2 text-xs font-bold text-teal-900 transition-colors hover:border-teal-400 hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-900/70 dark:text-teal-100 dark:hover:bg-teal-950 sm:text-sm"
                }
              >
                {filter.label} ({count})
              </button>
            );
          })}
        </div>

        {group !== "semua" && (
          <p className="mt-4 text-center text-sm text-slate-600 dark:text-slate-300">
            Menampilkan {visibleBooks.length} buku{" "}
            {FILTERS.find((f) => f.id === group)?.label}, berurutan per
            kelas.
          </p>
        )}

        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {visibleBooks.map((book) => (
            <DigitalWorkbookCard
              key={book.url}
              book={book}
              headingLevel={2}
              compact
            />
          ))}
        </div>

        {group === "semua" && !showAll && remainingBooks.length > 0 && (
          <div className="mt-10 text-center">
            <button
              type="button"
              onClick={() => setShowAll(true)}
              aria-expanded={showAll}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-bold text-white transition-colors duration-300 hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 dark:focus-visible:ring-emerald-400"
            >
              Lihat Semua Koleksi ({digitalWorkbooks.length} buku)
              <ChevronDown className="h-4 w-4" />
            </button>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Masih ada {remainingBooks.length} buku lainnya di
              koleksi kami.
            </p>
          </div>
        )}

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
