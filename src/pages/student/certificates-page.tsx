import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import QRCode from "react-qr-code";
import {
  Award,
  BookOpen,
  CalendarCheck2,
  ChevronUp,
  Printer,
  ScrollText,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import {
  certificateNumber,
  fetchMyCertificates,
  type Certificate,
  type MyCertificates,
} from "@/services/certificate.service";
import { cn } from "@/lib/utils";

const headingText = "text-slate-900 dark:text-white";
const mutedText = "text-slate-500 dark:text-slate-400";

function formatDate(value: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Tampilan sertifikat resmi. Dibuat di browser siswa; tombol
 * Cetak/Unduh memakai window.print dan CSS print di bawah hanya
 * mencetak area sertifikat ini (landscape A4).
 */
/**
 * Sudut geometris empat sisi dalam SATU SVG selebar lembar
 * (viewBox 1200x848, rasio A4 landscape). Satu sudut digambar
 * sekali lalu dicerminkan matematis ke tiga sudut lain, jadi
 * proporsi kaki kecil (160 x 110, sekitar separuh sebelumnya
 * agar tidak menghabiskan tempat) dan garis emas miring
 * berlapis dijamin simetris persis seperti contoh acuan.
 */
function CertificateCorners() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1200 848"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <defs>
        <g id="gradeup-cert-corner">
          {/* Segitiga gelap utama */}
          <polygon points="0,0 160,0 0,110" fill="#052e22" />
          {/* Lapisan dalam sedikit lebih terang, sejajar sisi miring */}
          <polygon points="0,0 116,0 0,80" fill="#0a4a36" />
          {/* Garis emas miring berlapis, sejajar sisi miring segitiga */}
          <line x1="174" y1="0" x2="0" y2="120" stroke="#c9a227" strokeWidth="5" />
          <line x1="187" y1="0" x2="0" y2="128" stroke="#e7c65a" strokeWidth="2.5" />
        </g>
      </defs>
      <use href="#gradeup-cert-corner" />
      <use href="#gradeup-cert-corner" transform="translate(1200 0) scale(-1 1)" />
      <use href="#gradeup-cert-corner" transform="translate(0 848) scale(1 -1)" />
      <use href="#gradeup-cert-corner" transform="translate(1200 848) scale(-1 -1)" />
    </svg>
  );
}

/**
 * Logo GradeUp ASLI pilihan user (berkas gambar asli, sudut hitam
 * dipotong; dihasilkan saat build dari scripts/logo-asli.png.base64.txt).
 * ATURAN PERMANEN: logo tidak digambar ulang (bukan SVG/favicon).
 */
const LOGO_ASLI_SRC = "/icons/logo-asli-v1.png";

/** Watermark gambar logo asli besar transparan di tengah latar. */
function CertificateWatermark() {
  return (
    <img
      src={LOGO_ASLI_SRC}
      alt=""
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 h-80 w-80 max-w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full object-cover opacity-[0.07]"
    />
  );
}

/** Segel medali emas bundar berpita. */
function GoldSeal() {
  return (
    <div aria-hidden="true" className="relative flex flex-col items-center">
      <div
        className="relative z-10 flex h-24 w-24 items-center justify-center rounded-full shadow-lg"
        style={{
          background:
            "radial-gradient(circle at 35% 28%, #ffedb0 0%, #f6c453 32%, #e0a81c 58%, #b8860b 82%, #8a5f00 100%)",
        }}
      >
        <div className="flex h-[4.6rem] w-[4.6rem] flex-col items-center justify-center rounded-full border-2 border-dashed border-[#8a5f00]/60 text-center text-[#5c3d00]">
          <span className="text-[8px] font-black uppercase tracking-[0.18em]">
            GradeUp
          </span>
          <span className="font-serif text-sm font-black uppercase leading-tight">
            Resmi
          </span>
          <span className="text-[8px] font-black uppercase tracking-[0.18em]">
            Terverifikasi
          </span>
        </div>
      </div>
      <div className="relative -mt-3 flex gap-1">
        <div
          className="h-14 w-7 bg-gradient-to-b from-[#e8b10e] to-[#9a6b00]"
          style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)", transform: "rotate(14deg)" }}
        />
        <div
          className="h-14 w-7 bg-gradient-to-b from-[#d99a06] to-[#7d5600]"
          style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)", transform: "rotate(-14deg)" }}
        />
      </div>
    </div>
  );
}

function CertificateSheet({
  studentName,
  certificate,
}: {
  studentName: string;
  certificate: Certificate;
}) {
  const number = certificateNumber(studentName, certificate.courseId);
  const verifyUrl = `https://gradeup.web.id/verifikasi-sertifikat/${number}`;
  return (
    <div
      className="certificate-print-area relative overflow-hidden bg-white text-slate-900 shadow-xl ring-1 ring-emerald-950/15"
      style={{
        backgroundImage:
          "linear-gradient(45deg, rgba(6,78,59,0.035) 25%, transparent 25%, transparent 75%, rgba(6,78,59,0.035) 75%), linear-gradient(-45deg, rgba(201,162,39,0.04) 25%, transparent 25%, transparent 75%, rgba(201,162,39,0.04) 75%)",
        backgroundSize: "72px 72px",
      }}
    >
      {/* Sudut geometris simetris + watermark logo transparan */}
      <CertificateCorners />
      <CertificateWatermark />

      <div className="relative flex flex-col items-center px-8 py-12 text-center sm:px-24 sm:py-14">
        <img
          src={LOGO_ASLI_SRC}
          alt="Logo GradeUp"
          className="h-16 w-16 rounded-2xl object-cover shadow-sm ring-1 ring-emerald-950/10"
        />
        <p className="mt-2 text-lg font-extrabold tracking-tight text-emerald-950">
          Grade<span className="text-emerald-600">Up</span>
        </p>

        <h2 className="mt-7 font-serif text-3xl font-bold uppercase tracking-[0.14em] text-slate-900 sm:text-[2.6rem] sm:leading-tight">
          Sertifikat Penyelesaian
        </h2>
        <div aria-hidden="true" className="mt-4 flex items-center gap-2">
          <span className="h-px w-20 bg-[#c9a227]" />
          <span className="h-2 w-2 rotate-45 bg-[#c9a227]" />
          <span className="h-px w-20 bg-[#c9a227]" />
        </div>

        <p className="mt-6 text-sm italic text-slate-500">
          Dengan bangga diberikan kepada
        </p>
        <p className="mt-2 max-w-full break-words font-serif text-3xl font-bold uppercase tracking-wide text-emerald-950 sm:text-4xl">
          {studentName}
        </p>

        <p className="mt-6 max-w-xl text-sm leading-relaxed text-slate-600">
          atas keberhasilannya menyelesaikan seluruh{" "}
          {certificate.lessonsTotal} pelajaran pada kursus
        </p>
        <p className="mt-2 max-w-2xl break-words font-serif text-xl font-bold text-emerald-900 sm:text-2xl">
          {certificate.courseTitle}
        </p>
        {certificate.categoryName && (
          <p className="mt-1 text-sm font-semibold text-slate-500">
            {certificate.categoryName}
          </p>
        )}

        <div className="relative mt-10 grid w-full max-w-3xl grid-cols-1 items-end gap-8 sm:grid-cols-3">
          {/* Segel emas + tanggal/nomor */}
          <div className="flex flex-col items-center">
            <GoldSeal />
            <p className="mt-2 text-xs font-bold text-slate-700">
              {formatDate(certificate.completedAt)}
            </p>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">
              Tanggal Selesai · {number}
            </p>
          </div>

          {/* Tanda tangan */}
          <div className="relative flex flex-col items-center">
            <p
              aria-hidden="true"
              className="text-5xl leading-none text-emerald-950"
              style={{
                fontFamily:
                  "'Brush Script MT', 'Segoe Script', 'Apple Chancery', cursive",
                transform: "rotate(-7deg)",
                letterSpacing: "-0.02em",
              }}
            >
              GradeUp
            </p>
            {/* Sapuan akhir tanda tangan */}
            <svg
              aria-hidden="true"
              viewBox="0 0 190 22"
              className="-mt-1 h-5 w-44 text-emerald-950/80"
              style={{ transform: "rotate(-3deg)" }}
            >
              <path
                d="M4 16 C 55 4, 120 2, 186 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <p className="mt-2 w-48 border-t border-slate-400 pt-1.5 text-sm font-bold uppercase tracking-wider text-slate-800">
              Tim GradeUp
            </p>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">
              Penyelenggara Pembelajaran
            </p>

            {/* Stempel LULUS hampir lurus (miring sangat sedikit),
                lebih ke bawah dan sedikit lebih besar, menimpa ringan
                area tanda tangan saja di sisi kiri kolom tanda tangan
                agar sama sekali tidak menimpa QR verifikasi di kanan. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-16 -top-10 rotate-[-3deg] opacity-75 mix-blend-multiply"
            >
              <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full border-4 border-emerald-600/70 text-emerald-700">
                <div className="flex h-[6.25rem] w-[6.25rem] flex-col items-center justify-center rounded-full border-2 border-emerald-600/60">
                  <span className="text-[11px] font-bold uppercase tracking-[0.25em]">
                    GradeUp
                  </span>
                  <span className="text-2xl font-black uppercase tracking-widest">
                    Lulus
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em]">
                    Terverifikasi
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* QR verifikasi */}
          <div className="flex flex-col items-center">
            {/* Zona tenang putih lebar di sekeliling QR agar mudah dipindai. */}
            <div className="rounded-lg bg-white p-3.5 ring-1 ring-emerald-950/20">
              <QRCode value={verifyUrl} size={88} fgColor="#052e22" bgColor="#ffffff" />
            </div>
            <p className="mt-2 text-[11px] font-semibold text-slate-500">
              Pindai QR untuk verifikasi sertifikat
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
export default function CertificatesPage() {
  const [data, setData] = useState<MyCertificates | null>(null);
  const [loading, setLoading] = useState(true);
  const [openCourseId, setOpenCourseId] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    void fetchMyCertificates().then((result) => {
      if (cancelled) return;
      setData(result);
      setLoadFailed(result === null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  if (loading) return <PageSkeleton />;

  const certificates = data?.certificates ?? [];
  const studentName = data?.studentName ?? "Siswa GradeUp";
  const openCertificate =
    certificates.find((cert) => cert.courseId === openCourseId) ?? null;

  return (
    <div className="space-y-6">
      {/* CSS print: hanya sertifikat yang tercetak, landscape A4. */}
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .certificate-print-area, .certificate-print-area * {
            visibility: visible !important;
          }
          .certificate-print-area {
            position: fixed !important;
            inset: 0 !important;
            width: 100% !important;
            height: 100% !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          /* Panah logo diam di posisi awal saat dicetak. */
          .certificate-print-area .gradeup-logo-arrow {
            animation: none !important;
          }
          @page { size: A4 landscape; margin: 0; }
        }
      `}</style>

      <PageHeader
        title="Sertifikatku"
        description="Sertifikat untuk kursus yang seluruh pelajarannya sudah kamu selesaikan. Buka sertifikatnya, lalu cetak atau simpan sebagai PDF."
      />

      {loadFailed ? (
        <ErrorState
          message="Sertifikat gagal dimuat. Periksa koneksimu lalu tekan Coba Lagi."
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      ) : certificates.length === 0 ? (
        <EmptyState
          title="Belum ada sertifikat"
          description="Selesaikan seluruh pelajaran pada satu kursus untuk mendapatkan sertifikat penyelesaianmu. Semangat, kamu pasti bisa!"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {certificates.map((certificate) => {
            const isOpen = openCourseId === certificate.courseId;
            return (
              <Card
                key={certificate.courseId}
                className={cn(
                  "card-premium overflow-hidden",
                  isOpen && "ring-2 ring-emerald-500/60"
                )}
              >
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300">
                      <ScrollText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h3
                        className={cn(
                          "break-words font-extrabold leading-snug",
                          headingText
                        )}
                      >
                        {certificate.courseTitle}
                      </h3>
                      {certificate.categoryName && (
                        <p className={cn("mt-0.5 text-xs font-semibold", mutedText)}>
                          {certificate.categoryName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className={cn("space-y-1.5 text-sm", mutedText)}>
                    <p className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 shrink-0 text-emerald-600" />
                      {certificate.lessonsTotal} pelajaran selesai
                    </p>
                    <p className="flex items-center gap-2">
                      <CalendarCheck2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      Selesai {formatDate(certificate.completedAt)}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant={isOpen ? "outline" : "default"}
                    className="w-full"
                    onClick={() =>
                      setOpenCourseId(isOpen ? null : certificate.courseId)
                    }
                  >
                    {isOpen ? (
                      <>
                        <ChevronUp className="mr-2 h-4 w-4" />
                        Tutup Sertifikat
                      </>
                    ) : (
                      <>
                        <Award className="mr-2 h-4 w-4" />
                        Lihat Sertifikat
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {certificates.length === 0 && (
        <div className="flex justify-center">
          <Button asChild>
            <Link to="/dashboard/courses">
              <BookOpen className="mr-2 h-4 w-4" />
              Ke Materi Belajar
            </Link>
          </Button>
        </div>
      )}

      {openCertificate && (
        <div className="space-y-4">
          <CertificateSheet
            studentName={studentName}
            certificate={openCertificate}
          />
          <div className="flex justify-center">
            <Button type="button" onClick={() => window.print()}>
              <Printer className="mr-2 h-4 w-4" />
              Cetak / Unduh PDF
            </Button>
          </div>
          <p className={cn("text-center text-xs", mutedText)}>
            Pada jendela cetak, pilih &quot;Simpan sebagai PDF&quot; untuk
            mengunduh sertifikat ini.
          </p>
        </div>
      )}
    </div>
  );
}
