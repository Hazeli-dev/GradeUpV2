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
import { LogoMark } from "@/components/shared/logo";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, PageSkeleton } from "@/components/shared/states";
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
/** Sudut geometris hijau tua + garis emas miring berlapis. */
function CertificateCorner({
  className,
  flipX = false,
  flipY = false,
}: {
  className: string;
  flipX?: boolean;
  flipY?: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 220 220"
      className={className}
      style={{
        transform: `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`,
      }}
    >
      <polygon points="0,0 220,0 0,220" fill="#052e22" />
      <polygon points="0,0 150,0 0,150" fill="#0a4a36" />
      <polyline points="220,14 14,220" fill="none" stroke="#c9a227" strokeWidth="5" />
      <polyline points="196,0 0,196" fill="none" stroke="#e7c65a" strokeWidth="2.5" />
      <polyline points="150,0 0,150" fill="none" stroke="#c9a227" strokeWidth="2" />
    </svg>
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
            "radial-gradient(circle at 35% 30%, #fbe9a7 0%, #e7c65a 38%, #c9a227 68%, #8a6d14 100%)",
        }}
      >
        <div className="flex h-[4.6rem] w-[4.6rem] flex-col items-center justify-center rounded-full border-2 border-dashed border-amber-800/50 text-center text-amber-950">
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
          className="h-14 w-7 bg-gradient-to-b from-amber-400 to-amber-600"
          style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)", transform: "rotate(14deg)" }}
        />
        <div
          className="h-14 w-7 bg-gradient-to-b from-amber-500 to-amber-700"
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
      {/* Sudut geometris empat sisi */}
      <CertificateCorner className="pointer-events-none absolute left-0 top-0 h-36 w-36 sm:h-48 sm:w-48" />
      <CertificateCorner flipX className="pointer-events-none absolute right-0 top-0 h-36 w-36 sm:h-48 sm:w-48" />
      <CertificateCorner flipY className="pointer-events-none absolute bottom-0 left-0 h-36 w-36 sm:h-48 sm:w-48" />
      <CertificateCorner flipX flipY className="pointer-events-none absolute bottom-0 right-0 h-36 w-36 sm:h-48 sm:w-48" />

      <div className="relative flex flex-col items-center px-8 py-12 text-center sm:px-24 sm:py-14">
        <LogoMark className="h-14 w-14 rounded-2xl" />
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
              className="font-serif text-4xl italic text-emerald-950"
              style={{ transform: "rotate(-4deg)" }}
            >
              GradeUp
            </p>
            <p className="mt-2 w-48 border-t border-slate-400 pt-1.5 text-sm font-bold uppercase tracking-wider text-slate-800">
              Tim GradeUp
            </p>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">
              Penyelenggara Pembelajaran
            </p>

            {/* Stempel LULUS menimpa ringan area tanda tangan */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-20 rotate-[-12deg] opacity-75 mix-blend-multiply"
            >
              <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full border-4 border-emerald-600/70 text-emerald-700">
                <div className="flex h-[5.25rem] w-[5.25rem] flex-col items-center justify-center rounded-full border-2 border-emerald-600/60">
                  <span className="text-[10px] font-bold uppercase tracking-[0.25em]">
                    GradeUp
                  </span>
                  <span className="text-xl font-black uppercase tracking-widest">
                    Lulus
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.2em]">
                    Terverifikasi
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* QR verifikasi */}
          <div className="flex flex-col items-center">
            <div className="rounded-lg bg-white p-2 ring-1 ring-emerald-950/20">
              <QRCode value={verifyUrl} size={76} fgColor="#052e22" />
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

  useEffect(() => {
    let cancelled = false;
    void fetchMyCertificates().then((result) => {
      if (cancelled) return;
      setData(result);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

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

      {certificates.length === 0 ? (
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
