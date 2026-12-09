import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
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
function CertificateSheet({
  studentName,
  certificate,
}: {
  studentName: string;
  certificate: Certificate;
}) {
  return (
    <div className="certificate-print-area relative overflow-hidden rounded-3xl bg-white text-slate-900 shadow-xl ring-1 ring-emerald-900/10">
      {/* Bingkai emas + hijau tua khas GradeUp */}
      <div className="pointer-events-none absolute inset-3 rounded-2xl border-2 border-amber-400/80" />
      <div className="pointer-events-none absolute inset-5 rounded-xl border border-emerald-700/30" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-emerald-100/70 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-amber-100/80 blur-3xl"
      />

      <div className="relative flex flex-col items-center px-6 py-12 text-center sm:px-14 sm:py-16">
        <div className="flex items-center gap-2.5">
          <LogoMark className="h-11 w-11 rounded-xl" />
          <span className="text-2xl font-extrabold tracking-tight text-emerald-900">
            Grade<span className="text-emerald-600">Up</span>
          </span>
        </div>
        <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Naik Kelas Lebih Cepat
        </p>

        <h2 className="mt-10 text-sm font-bold uppercase tracking-[0.35em] text-amber-600">
          Sertifikat Penyelesaian
        </h2>

        <p className="mt-6 text-sm text-slate-500">
          Dengan bangga diberikan kepada
        </p>
        <p className="mt-2 max-w-full break-words text-3xl font-extrabold tracking-tight text-emerald-950 sm:text-4xl">
          {studentName}
        </p>

        <p className="mt-6 max-w-xl text-sm leading-relaxed text-slate-600">
          atas keberhasilannya menyelesaikan seluruh{" "}
          {certificate.lessonsTotal} pelajaran pada kursus
        </p>
        <p className="mt-2 max-w-2xl break-words text-xl font-extrabold text-emerald-800 sm:text-2xl">
          {certificate.courseTitle}
        </p>
        {certificate.categoryName && (
          <p className="mt-1 text-sm font-semibold text-slate-500">
            {certificate.categoryName}
          </p>
        )}

        <div className="mt-10 flex flex-wrap items-end justify-center gap-x-14 gap-y-6 text-center">
          <div>
            <p className="text-sm font-bold text-slate-800">
              {formatDate(certificate.completedAt)}
            </p>
            <p className="mt-1 border-t border-slate-300 pt-1.5 text-xs uppercase tracking-wider text-slate-500">
              Tanggal Selesai
            </p>
          </div>
          <div className="flex flex-col items-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600 ring-2 ring-amber-300">
              <Award className="h-7 w-7" />
            </span>
            <p className="mt-1.5 text-xs font-bold uppercase tracking-wider text-amber-700">
              GradeUp
            </p>
          </div>
          <div>
            <p className="text-sm font-bold text-slate-800">
              {certificateNumber(studentName, certificate.courseId)}
            </p>
            <p className="mt-1 border-t border-slate-300 pt-1.5 text-xs uppercase tracking-wider text-slate-500">
              Nomor Sertifikat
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
