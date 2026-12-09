import { useCallback, useEffect, useState } from "react";
import {
  Award,
  Link2,
  Loader2,
  RefreshCw,
  Trophy,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";

// =====================================================
// GAMIFIKASI ADMIN
// Badge + penerima, papan peringkat musim, dan tautan
// laporan orang tua aktif (bisa dicabut). Seluruh data
// dari RPC get_admin_gamification() (admin-only); token
// tautan tidak pernah ditampilkan utuh.
// =====================================================

interface BadgeRow {
  id: string;
  title: string;
  description: string | null;
  rarity: string | null;
  xp_reward: number | null;
  recipient_count: number;
  last_recipient_name: string | null;
  last_recipient_at: string | null;
}

interface LeaderboardRow {
  rank: number;
  display_name: string;
  email: string | null;
  total_xp: number;
  level: number;
}

interface ParentLinkRow {
  id: string;
  student_name: string;
  student_email: string | null;
  created_at: string;
  token_prefix: string;
  last_accessed_at: string | null;
}

interface GamificationData {
  badges: BadgeRow[];
  season_name: string | null;
  season_reset_at: string | null;
  leaderboard: LeaderboardRow[];
  parent_links: ParentLinkRow[];
  parent_links_total: number;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const cardSurface =
  "relative overflow-hidden rounded-3xl border-slate-200/80 bg-white/85 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/80";

export default function AdminGamificationPage() {
  const [data, setData] = useState<GamificationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ParentLinkRow | null>(null);
  const [revoking, setRevoking] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data: result, error: rpcError } = await supabase.rpc(
      "get_admin_gamification",
    );
    if (rpcError) {
      setData(null);
      setError(
        /get_admin_gamification|function/i.test(rpcError.message)
          ? "Gamifikasi admin belum tersedia di database. Fungsi get_admin_gamification belum diterapkan."
          : `Gagal memuat gamifikasi: ${rpcError.message}`,
      );
    } else {
      setData(result as GamificationData);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    const { error: rpcError } = await supabase.rpc(
      "revoke_parent_report_link_admin",
      { p_link_id: revokeTarget.id },
    );
    setRevoking(false);
    if (rpcError) {
      toast.error(`Gagal mencabut tautan: ${rpcError.message}`);
      return;
    }
    toast.success(
      `Tautan laporan orang tua ${revokeTarget.student_name} berhasil dicabut.`,
    );
    setRevokeTarget(null);
    void load();
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Gamifikasi"
          description="Badge, papan peringkat musim, dan tautan laporan orang tua."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Gamifikasi"
          description="Badge, papan peringkat musim, dan tautan laporan orang tua."
        />
        <ErrorState
          message={error || "Data gamifikasi tidak tersedia."}
          onRetry={() => void load()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gamifikasi"
        description="Badge, papan peringkat musim, dan tautan laporan orang tua."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load()}
            disabled={loading}
            className="gap-2 rounded-xl"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Muat Ulang
          </Button>
        }
      />

      {/* BADGE */}
      <Card className={cardSurface}>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Award className="h-4 w-4" />
            </span>
            Badge & Penerima
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.badges.length === 0 ? (
            <EmptyState
              title="Belum ada badge"
              description="Badge akan muncul di sini setelah dibuat di database."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs uppercase tracking-wide text-muted-foreground dark:border-slate-700/70">
                    <th className="py-2 pr-3 font-semibold">Badge</th>
                    <th className="py-2 pr-3 font-semibold">Kelangkaan</th>
                    <th className="py-2 pr-3 font-semibold">Hadiah XP</th>
                    <th className="py-2 pr-3 font-semibold">Penerima</th>
                    <th className="py-2 font-semibold">Penerima Terakhir</th>
                  </tr>
                </thead>
                <tbody>
                  {data.badges.map((badge) => (
                    <tr
                      key={badge.id}
                      className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3">
                        <span className="font-semibold">{badge.title}</span>
                        {badge.description && (
                          <span className="block text-xs text-muted-foreground">
                            {badge.description}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        {badge.rarity ? (
                          <Badge variant="outline">{badge.rarity}</Badge>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        {badge.xp_reward ?? "-"}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">
                        {badge.recipient_count.toLocaleString("id-ID")}
                      </td>
                      <td className="py-2.5 text-muted-foreground">
                        {badge.last_recipient_name
                          ? `${badge.last_recipient_name} · ${formatDate(badge.last_recipient_at)}`
                          : "Belum ada"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* PAPAN PERINGKAT */}
        <Card className={cardSurface}>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300">
                <Trophy className="h-4 w-4" />
              </span>
              Papan Peringkat
              {data.season_name && (
                <Badge variant="outline">{data.season_name}</Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.season_reset_at && (
              <p className="mb-3 text-xs text-muted-foreground">
                Reset musim: {formatDate(data.season_reset_at)}
              </p>
            )}
            {data.leaderboard.length === 0 ? (
              <EmptyState
                title="Belum ada siswa"
                description="Peringkat akan muncul setelah siswa terdaftar."
              />
            ) : (
              <ol className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.leaderboard.map((row) => (
                  <li
                    key={row.rank}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                          row.rank === 1
                            ? "bg-amber-400 text-amber-950"
                            : row.rank === 2
                              ? "bg-slate-300 text-slate-800"
                              : row.rank === 3
                                ? "bg-amber-700 text-white"
                                : "bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300"
                        }`}
                      >
                        {row.rank}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">
                          {row.display_name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {row.email || "-"} · Level {row.level}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 font-bold">
                      {row.total_xp.toLocaleString("id-ID")} XP
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        {/* TAUTAN LAPORAN ORANG TUA */}
        <Card className={cardSurface}>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
                <Link2 className="h-4 w-4" />
              </span>
              Tautan Laporan Orang Tua Aktif
              <Badge variant="outline">
                {data.parent_links_total.toLocaleString("id-ID")}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-xs text-muted-foreground">
              Token tidak ditampilkan utuh demi keamanan. Waktu akses terakhir
              belum tercatat di database.
              {data.parent_links_total > data.parent_links.length &&
                ` Menampilkan ${data.parent_links.length} tautan terbaru.`}
            </p>
            {data.parent_links.length === 0 ? (
              <EmptyState
                title="Tidak ada tautan aktif"
                description="Tautan laporan orang tua yang dibuat siswa akan muncul di sini."
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.parent_links.map((link) => (
                  <li
                    key={link.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {link.student_name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {link.student_email || "-"} · dibuat{" "}
                        {formatDate(link.created_at)} · token{" "}
                        {link.token_prefix}
                      </span>
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setRevokeTarget(link)}
                      className="shrink-0 gap-1.5 rounded-xl border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Cabut
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* KONFIRMASI CABUT */}
      <Dialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
      >
        <DialogContent className="rounded-3xl border-emerald-200/70 dark:border-emerald-900/50 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cabut tautan laporan orang tua?</DialogTitle>
            <DialogDescription>
              Tautan milik {revokeTarget?.student_name} akan langsung tidak
              bisa dibuka lagi. Siswa dapat membuat tautan baru dari
              pengaturannya bila diperlukan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              onClick={() => setRevokeTarget(null)}
              disabled={revoking}
              className="rounded-xl"
            >
              Batal
            </Button>
            <Button
              onClick={() => void handleRevoke()}
              disabled={revoking}
              className="gap-2 rounded-xl bg-red-600 font-bold text-white hover:bg-red-700"
            >
              {revoking && <Loader2 className="h-4 w-4 animate-spin" />}
              Ya, Cabut Tautan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
