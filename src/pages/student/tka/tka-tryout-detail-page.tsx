// Halaman detail tryout TKA — /dashboard/tka/tryout/:mapel/:tryout
// Gerbang Data Diri ala OneDumind: nama, asal sekolah, kelas, dan
// nomor presensi. Data diisi otomatis dari profil bila sudah ada,
// lalu disimpan kembali ke profil (kolom `school` dan `class`)
// serta ke penyimpanan lokal perangkat sebagai salinan identitas
// tryout. Setelah itu siswa masuk ke rute attempt GradeUp yang
// sudah ada — hasilnya tersimpan ke `exam_attempts` seperti
// tryout GradeUp lainnya (RPC start/submit_exam_secure).
// Standar tryout (revisi komposisi 2026-12-11): 30 soal,
// 75 menit — 10 PG + 10 Benar/Salah + 10 Jawaban Ganda untuk
// kedua mata pelajaran. Timer tryout mengikuti
// `duration_minutes` tryout, jadi halaman ini memvalidasi
// tryout sebelum tombol Mulai diaktifkan:
// durasi terisi tapi bukan 75 (atau jumlah soal terisi tapi
// bukan 30) → tryout diblokir sampai admin memperbaikinya.

import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Clock3, Crown, ListChecks, TriangleAlert, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { supabase } from "@/lib/supabase";
import {
  TKA_TRYOUT_NAMES,
  TRYOUT_DURASI_MENIT,
  TRYOUT_JUMLAH_SOAL,
  getTkaSubject,
  parseTkaSubject,
  tkaTryoutKomposisiRincian,
  tkaTryoutListPath,
  tkaTryoutTitle,
  validasiTryoutPackage,
} from "@/data/tka/topics";
import { fetchTkaTryouts, type TkaTryoutPackage } from "./tka-tryout-list-page";
import { TkaAksesBadge } from "@/components/student/tka/tka-akses-badge";
import { useStudentMembership } from "@/hooks/use-student-membership";
import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import { TKA_TRYOUT_GRATIS, tkaTryoutGratis } from "@/data/tka/akses";

export const TKA_IDENTITAS_KEY = "gradeup:tka-identitas";

export default function TkaTryoutDetailPage() {
  const { mapel: mapelParam, tryout: tryoutParam } = useParams();
  const navigate = useNavigate();
  const mapel = parseTkaSubject(mapelParam);
  const tryoutName = (tryoutParam ?? "").toUpperCase();
  const tryoutValid = (TKA_TRYOUT_NAMES as readonly string[]).includes(tryoutName);

  const [pkg, setPkg] = useState<TkaTryoutPackage | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const [nama, setNama] = useState("");
  const [sekolah, setSekolah] = useState("");
  const [kelas, setKelas] = useState("6");
  const [noPresensi, setNoPresensi] = useState("");
  const [loadingProfil, setLoadingProfil] = useState(true);
  const { isPremium, isLoading: memuatMembership } = useStudentMembership();
  const { openUpgrade } = useUpgradeModal();
  const tryoutGratis = tkaTryoutGratis(tryoutName);
  // Tryout Premium + siswa tanpa Premium aktif: pesan Premium,
  // formulir Data Diri tidak ditampilkan (server juga menolak
  // lewat flag exam_packages.premium).
  const terhalangPremium = !tryoutGratis && !memuatMembership && isPremium !== true;
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    if (!mapel || !tryoutValid) return;
    let active = true;
    fetchTkaTryouts(mapel)
      .then((rows) => {
        if (!active) return;
        setPkg(rows.find((r) => r.name === tryoutName) ?? null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Gagal memuat tryout.");
      });
    return () => {
      active = false;
    };
  }, [mapel, tryoutName, tryoutValid]);

  // Isi otomatis Data Diri dari profil (nama, sekolah, kelas).
  useEffect(() => {
    let active = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active || !data.user) return null;
        return supabase
          .from("profiles")
          .select("full_name, name, school, class")
          .eq("id", data.user.id)
          .maybeSingle();
      })
      .then((result) => {
        if (!active || !result?.data) return;
        const row = result.data as {
          full_name?: string | null;
          name?: string | null;
          school?: string | null;
          class?: string | null;
        };
        setNama(row.full_name || row.name || "");
        setSekolah(row.school || "");
        if (row.class) setKelas(row.class);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingProfil(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!mapel || !tryoutValid) return <Navigate to="/dashboard/tka" replace />;

  const subject = getTkaSubject(mapel);
  const title = tkaTryoutTitle(tryoutName);
  const validasi = pkg ? validasiTryoutPackage(pkg) : null;
  const formValid =
    nama.trim() !== "" && sekolah.trim() !== "" && kelas.trim() !== "" && noPresensi.trim() !== "";
  // Tryout yang terbukti tidak sesuai standar
  // (durasi/jumlah soal terisi tapi salah) tidak bisa dimulai.
  const diblokir = validasi?.blokir ?? false;

  async function mulaiTryout(e: FormEvent) {
    e.preventDefault();
    if (!pkg || !formValid || menyimpan || diblokir) return;
    setMenyimpan(true);
    try {
      const { data } = await supabase.auth.getUser();
      const identitas = {
        nama: nama.trim(),
        sekolah: sekolah.trim(),
        kelas: kelas.trim(),
        noPresensi: noPresensi.trim(),
        examId: pkg.id,
        tryout: title,
        updatedAt: new Date().toISOString(),
      };
      // Simpan kembali ke profil supaya identitas tryout tercatat
      // di akun siswa (sekolah & kelas), dan ke perangkat sebagai
      // salinan identitas tryout ini.
      if (data.user) {
        await supabase
          .from("profiles")
          .update({ school: identitas.sekolah, class: identitas.kelas })
          .eq("id", data.user.id);
      }
      window.localStorage.setItem(TKA_IDENTITAS_KEY, JSON.stringify(identitas));
      toast.success("Data Diri tersimpan. Selamat mengerjakan tryout!");
      navigate(`/dashboard/exams/${pkg.id}/attempt`);
    } catch (err: unknown) {
      toast.error(
        "Gagal menyimpan Data Diri: " + (err instanceof Error ? err.message : "Terjadi kesalahan.")
      );
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <nav aria-label="Jalur kembali" className="flex flex-wrap items-center gap-2 text-sm">
        <Button asChild variant="ghost" size="sm" className="gap-1 pl-1">
          <Link to={tkaTryoutListPath(mapel)}>
            <ArrowLeft className="h-4 w-4" /> Tryout {subject.label}
          </Link>
        </Button>
      </nav>

      <header>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Tryout · {subject.labelLengkap}</Badge>
          <Badge variant="muted">
            {TRYOUT_JUMLAH_SOAL} soal · {TRYOUT_DURASI_MENIT} menit
          </Badge>
          <TkaAksesBadge gratis={tryoutGratis} />
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Sebelum mulai, isi Data Diri di bawah ini. Hasil tryout tersimpan di
          Hasil Belajar seperti tryout GradeUp lainnya.
        </p>
      </header>

      {error && <ErrorState message={error} onRetry={() => window.location.reload()} />}
      {!error && pkg === undefined && <PageSkeleton />}
      {!error && pkg === null && (
        <EmptyState
          title="Tryout ini belum tersedia"
          description={`${title} belum bisa dibuka untuk akunmu. Coba tryout lain, atau kerjakan dulu materi dan latihannya dari portal TKA. Bila semua tryout tidak tampil, hubungi admin GradeUp.`}
          action={
            <Button asChild variant="outline">
              <Link to={tkaTryoutListPath(mapel)}>Kembali ke Daftar Tryout</Link>
            </Button>
          }
        />
      )}

      {!error && pkg && (
        <>
          <Card className="card-premium">
            <CardContent className="flex flex-col gap-2 p-5 text-sm">
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <ListChecks className="h-4 w-4 text-teal-600 dark:text-emerald-400" />
                  {pkg.questionCount > 0 ? `${pkg.questionCount} soal` : "Jumlah soal menyusul"}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Clock3 className="h-4 w-4 text-teal-600 dark:text-emerald-400" />
                  {pkg.durationMinutes > 0 ? `${pkg.durationMinutes} menit` : "Durasi menyusul"}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Standar tryout: {tkaTryoutKomposisiRincian(mapel)} dalam{" "}
                {TRYOUT_DURASI_MENIT} menit.
              </p>
              {validasi && !validasi.ok && (
                <p className="flex items-start gap-1.5 rounded-xl border border-amber-500/40 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Tryout ini belum sesuai standar: {validasi.issues.join("; ")}.
                    {diblokir
                      ? " Tryout belum bisa dimulai sampai admin memperbaikinya."
                      : " Admin perlu melengkapi data tryout ini."}
                  </span>
                </p>
              )}
            </CardContent>
          </Card>

          {terhalangPremium ? (
            <Card className="card-premium border-amber-500/50">
              <CardContent className="space-y-3 p-5">
                <p className="flex items-center gap-2 font-extrabold text-amber-800 dark:text-amber-200">
                  <Crown className="h-5 w-5 shrink-0" />
                  Tryout ini khusus Premium
                </p>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Tryout {title} ({subject.label}) hanya bisa dikerjakan siswa
                  dengan Premium aktif. Yang gratis untuk {subject.label}:
                  tryout {TKA_TRYOUT_GRATIS} — atau aktifkan Premium untuk
                  membuka semua tryout dan set latihan TKA.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={openUpgrade} className="gap-2">
                    <Crown className="h-4 w-4" /> Aktifkan Premium
                  </Button>
                  <Button asChild variant="outline" className="gap-2">
                    <Link to={`/dashboard/tka/tryout/${mapel}/${TKA_TRYOUT_GRATIS.toLowerCase()}`}>
                      Kerjakan {TKA_TRYOUT_GRATIS} yang Gratis
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
          <Card className="card-premium">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <UserRound className="h-5 w-5 text-teal-600 dark:text-emerald-400" />
                Data Diri
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={mulaiTryout} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="tka-nama">Nama lengkap</Label>
                  <Input
                    id="tka-nama"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Nama kamu"
                    autoComplete="name"
                    disabled={loadingProfil}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tka-sekolah">Asal sekolah</Label>
                  <Input
                    id="tka-sekolah"
                    value={sekolah}
                    onChange={(e) => setSekolah(e.target.value)}
                    placeholder="Contoh: SDN 1 Tanjunganom"
                    autoComplete="organization"
                    disabled={loadingProfil}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="tka-kelas">Kelas</Label>
                    <Input
                      id="tka-kelas"
                      value={kelas}
                      onChange={(e) => setKelas(e.target.value)}
                      placeholder="6"
                      inputMode="numeric"
                      disabled={loadingProfil}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tka-presensi">No. presensi</Label>
                    <Input
                      id="tka-presensi"
                      value={noPresensi}
                      onChange={(e) => setNoPresensi(e.target.value)}
                      placeholder="Contoh: 12"
                      inputMode="numeric"
                      disabled={loadingProfil}
                      required
                    />
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Data Diri disimpan di profilmu dan di perangkat ini, lalu dipakai
                  sebagai identitas pada hasil tryout ini.
                </p>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={!formValid || menyimpan || diblokir}
                >
                  {diblokir
                    ? "Tryout belum sesuai standar"
                    : menyimpan
                      ? "Menyimpan…"
                      : "Simpan Data Diri & Mulai Tryout"}
                </Button>
              </form>
            </CardContent>
          </Card>
          )}
        </>
      )}
    </div>
  );
}
