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
      className="certificate-print-area relative overflow-hidden rounded-3xl text-slate-900 shadow-xl ring-1 ring-emerald-900/10"
      style={{
        background:
          "linear-gradient(135deg, #fffdf5 0%, #ecfdf5 45%, #fef4e8 100%)",
      }}
    >
      {/* Ornamen latar: lingkaran mint/emas halus */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-200/40 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-amber-200/50 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/3 top-0 h-40 w-40 rounded-full bg-emerald-100/60 blur-2xl" />
      {/* Watermark logo G besar samar di tengah */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <LogoMark className="h-80 w-80 rounded-full bg-transparent opacity-[0.07] shadow-none ring-0" />
      </div>
      {/* Bingkai berlapis emas + hijau tua */}
      <div className="pointer-events-none absolute inset-3 rounded-2xl border-2 border-amber-400/90" />
      <div className="pointer-events-none absolute inset-5 rounded-xl border border-emerald-700/40" />
      <div className="pointer-events-none absolute inset-6 rounded-lg border border-amber-300/50" />
      {/* Sudut ornamen emas */}
      <div aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-10 w-10 rounded-tl-2xl border-l-4 border-t-4 border-amber-500" />
      <div aria-hidden="true" className="pointer-events-none absolute right-3 top-3 h-10 w-10 rounded-tr-2xl border-r-4 border-t-4 border-amber-500" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 h-10 w-10 rounded-bl-2xl border-b-4 border-l-4 border-amber-500" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 h-10 w-10 rounded-br-2xl border-b-4 border-r-4 border-amber-500" />

      <div className="relative flex flex-col items-center px-6 py-12 text-center sm:px-14 sm:py-14">
        <div className="flex items-center gap-2.5">
          <LogoMark className="h-11 w-11 rounded-xl" />
          <span className="text-2xl font-extrabold tracking-tight text-emerald-900">
            Grade<span className="text-emerald-600">Up</span>
          </span>
        </div>
        <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Naik Kelas Lebih Cepat
        </p>

        <h2 className="mt-9 text-sm font-bold uppercase tracking-[0.35em] text-amber-600">
          Sertifikat Penyelesaian
        </h2>
        <div aria-hidden="true" className="mt-3 flex items-center gap-2">
          <span className="h-px w-14 bg-amber-400" />
          <span className="h-2 w-2 rotate-45 bg-amber-500" />
          <span className="h-px w-14 bg-amber-400" />
        </div>

        <p className="mt-6 text-sm text-slate-500">
          Dengan bangga diberikan kepada
        </p>
        <p className="mt-2 max-w-full break-words font-serif text-3xl font-extrabold tracking-tight text-emerald-950 sm:text-4xl">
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

        <div className="relative mt-10 grid w-full max-w-3xl grid-cols-1 items-end gap-8 sm:grid-cols-3">
          <div>
            <p className="text-sm font-bold text-slate-800">
              {formatDate(certificate.completedAt)}
            </p>
            <p className="mt-1 border-t border-slate-300 pt-1.5 text-xs uppercase tracking-wider text-slate-500">
              Tanggal Selesai
            </p>
            <p className="mt-3 text-xs font-bold text-slate-700">{number}</p>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">
              Nomor Sertifikat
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

          {/* Blok tanda tangan + QR verifikasi */}
          <div className="flex flex-col items-center">
            <div className="flex items-end gap-3">
              <div className="text-center">
                <p className="font-serif text-2xl italic text-emerald-900">
                  GradeUp
                </p>
                <p className="mt-1 border-t border-slate-300 px-3 pt-1.5 text-xs uppercase tracking-wider text-slate-500">
                  Tim GradeUp
                </p>
              </div>
              <div className="rounded-lg bg-white p-1.5 ring-1 ring-emerald-900/15">
                <QRCode value={verifyUrl} size={64} fgColor="#064e3b" />
              </div>
            </div>
            <p className="mt-2 text-[11px] font-semibold text-slate-500">
              Pindai QR untuk verifikasi sertifikat
            </p>
          </div>

          {/* Stempel LULUS miring gaya stempel resmi */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-2 rotate-[-12deg] opacity-80 mix-blend-multiply sm:right-60"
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
