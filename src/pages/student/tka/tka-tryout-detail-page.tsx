// Halaman detail tryout TKA — /dashboard/tka/tryout/:paket/:tryout
// Gerbang Data Diri ala OneDumind: nama, asal sekolah, kelas, dan
// nomor presensi. Data diisi otomatis dari profil bila sudah ada,
// lalu disimpan kembali ke profil (kolom `school` dan `class`)
// serta ke penyimpanan lokal perangkat sebagai salinan identitas
// tryout. Setelah itu siswa masuk ke rute attempt GradeUp yang
// sudah ada — hasilnya tersimpan ke `exam_attempts` seperti
// tryout GradeUp lainnya (RPC start/submit_exam_secure).

import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Clock3, ListChecks, UserRound } from "lucide-react";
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
  tkaTryoutTitle,
  type TkaPaket,
} from "@/data/tka/topics";
import { fetchTkaTryouts, type TkaTryoutPackage } from "./tka-tryout-list-page";

export const TKA_IDENTITAS_KEY = "gradeup:tka-identitas";

function parsePaket(value: string | undefined): TkaPaket | null {
  if (value === "1" || value === "2" || value === "3") return Number(value) as TkaPaket;
  return null;
}

export default function TkaTryoutDetailPage() {
  const { paket: paketParam, tryout: tryoutParam } = useParams();
  const navigate = useNavigate();
  const paket = parsePaket(paketParam);
  const tryoutName = (tryoutParam ?? "").toUpperCase();
  const tryoutValid = (TKA_TRYOUT_NAMES as readonly string[]).includes(tryoutName);

  const [pkg, setPkg] = useState<TkaTryoutPackage | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const [nama, setNama] = useState("");
  const [sekolah, setSekolah] = useState("");
  const [kelas, setKelas] = useState("6");
  const [noPresensi, setNoPresensi] = useState("");
  const [loadingProfil, setLoadingProfil] = useState(true);
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    if (!paket || !tryoutValid) return;
    let active = true;
    fetchTkaTryouts()
      .then((rows) => {
        if (!active) return;
        setPkg(rows.find((r) => r.paket === paket && r.name === tryoutName) ?? null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Gagal memuat tryout.");
      });
    return () => {
      active = false;
    };
  }, [paket, tryoutName, tryoutValid]);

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

  if (!paket || !tryoutValid) return <Navigate to="/dashboard/tka" replace />;

  const title = tkaTryoutTitle(tryoutName, paket);
  const formValid =
    nama.trim() !== "" && sekolah.trim() !== "" && kelas.trim() !== "" && noPresensi.trim() !== "";

  async function mulaiTryout(e: FormEvent) {
    e.preventDefault();
    if (!pkg || !formValid || menyimpan) return;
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
          <Link to={`/dashboard/tka/tryout/${paket}`}>
            <ArrowLeft className="h-4 w-4" /> Tryout Paket {paket}
          </Link>
        </Button>
      </nav>

      <header>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Tryout · Matematika Kelas 6</Badge>
          <Badge variant="secondary">Paket {paket}</Badge>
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
          description={`${title} belum diterbitkan. Coba tryout lain di Paket ${paket}, atau kerjakan dulu materi dan latihannya dari portal TKA.`}
          action={
            <Button asChild variant="outline">
              <Link to={`/dashboard/tka/tryout/${paket}`}>Kembali ke Daftar Tryout</Link>
            </Button>
          }
        />
      )}

      {!error && pkg && (
        <>
          <Card className="card-premium">
            <CardContent className="flex flex-wrap gap-x-6 gap-y-2 p-5 text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <ListChecks className="h-4 w-4 text-teal-600 dark:text-emerald-400" />
                {pkg.questionCount > 0 ? `${pkg.questionCount} soal` : "Jumlah soal menyusul"}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Clock3 className="h-4 w-4 text-teal-600 dark:text-emerald-400" />
                {pkg.durationMinutes > 0 ? `${pkg.durationMinutes} menit` : "Durasi menyusul"}
              </span>
            </CardContent>
          </Card>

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
                <Button type="submit" className="w-full" disabled={!formValid || menyimpan}>
                  {menyimpan ? "Menyimpan…" : "Simpan Data Diri & Mulai Tryout"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
