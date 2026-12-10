import { useCallback, useEffect, useState } from "react";
import {
  Award,
  CalendarDays,
  Link2,
  Loader2,
  Pencil,
  Plus,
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
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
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
  icon_name?: string | null;
  category?: string | null;
  rarity: string | null;
  xp_reward: number | null;
  required_value?: number | null;
  is_seasonal?: boolean | null;
  is_active?: boolean | null;
  requirement_type?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  recipient_count: number;
  last_recipient_name: string | null;
  last_recipient_at: string | null;
}

interface SeasonalBadgeForm {
  id: string | null;
  title: string;
  description: string;
  icon_name: string;
  rarity: string;
  xp_reward: string;
  requirement_type: string;
  required_value: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}

const ICON_OPTIONS = [
  { value: "flame", label: "Api (rajin/streak)" },
  { value: "calendar", label: "Kalender" },
  { value: "snowflake", label: "Salju (Desember)" },
  { value: "star", label: "Bintang" },
  { value: "sparkles", label: "Kilau" },
  { value: "target", label: "Target" },
  { value: "crown", label: "Mahkota" },
  { value: "gift", label: "Hadiah" },
  { value: "trophy", label: "Trofi" },
  { value: "medal", label: "Medali" },
  { value: "award", label: "Penghargaan" },
  { value: "zap", label: "Petir" },
  { value: "book-open", label: "Buku" },
];

const REQUIREMENT_OPTIONS = [
  { value: "lessons", label: "Selesaikan X materi dalam periode" },
  { value: "exams", label: "Selesaikan X ujian dalam periode" },
  { value: "streak", label: "Streak belajar X hari dalam periode" },
];

function emptySeasonalForm(): SeasonalBadgeForm {
  const today = new Date();
  const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate(),
    ).padStart(2, "0")}`;
  return {
    id: null,
    title: "",
    description: "",
    icon_name: "flame",
    rarity: "rare",
    xp_reward: "50",
    requirement_type: "lessons",
    required_value: "10",
    starts_at: iso(today),
    ends_at: iso(end),
    is_active: true,
  };
}

function requirementLabel(badge: BadgeRow): string | null {
  if (!badge.is_seasonal) return null;
  const target = badge.required_value ?? 1;
  if (badge.requirement_type === "lessons")
    return `${target} materi dalam periode`;
  if (badge.requirement_type === "exams")
    return `${target} ujian dalam periode`;
  if (badge.requirement_type === "streak")
    return `Streak ${target} hari dalam periode`;
  return null;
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
  expires_at?: string | null;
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
  const [seasonalForm, setSeasonalForm] =
    useState<SeasonalBadgeForm | null>(null);
  const [savingBadge, setSavingBadge] = useState(false);
  const [togglingBadgeId, setTogglingBadgeId] = useState<string | null>(
    null,
  );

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

  const openEditSeasonal = (badge: BadgeRow) => {
    setSeasonalForm({
      id: badge.id,
      title: badge.title,
      description: badge.description ?? "",
      icon_name: badge.icon_name ?? "flame",
      rarity: badge.rarity ?? "rare",
      xp_reward: String(badge.xp_reward ?? 50),
      requirement_type: badge.requirement_type ?? "lessons",
      required_value: String(badge.required_value ?? 10),
      starts_at: badge.starts_at ?? "",
      ends_at: badge.ends_at ?? "",
      is_active: badge.is_active !== false,
    });
  };

  const handleSaveSeasonal = async () => {
    if (!seasonalForm) return;
    setSavingBadge(true);
    const { error: rpcError } = await supabase.rpc(
      "admin_upsert_seasonal_badge",
      {
        p_id: seasonalForm.id,
        p_title: seasonalForm.title.trim(),
        p_description: seasonalForm.description.trim(),
        p_icon_name: seasonalForm.icon_name,
        p_rarity: seasonalForm.rarity,
        p_xp_reward: Number(seasonalForm.xp_reward),
        p_requirement_type: seasonalForm.requirement_type,
        p_required_value: Number(seasonalForm.required_value),
        p_starts_at: seasonalForm.starts_at,
        p_ends_at: seasonalForm.ends_at,
        p_is_active: seasonalForm.is_active,
      },
    );
    setSavingBadge(false);
    if (rpcError) {
      toast.error(
        /admin_upsert_seasonal_badge|function/i.test(rpcError.message)
          ? "Badge musiman belum tersedia di database. SQL badge-musiman belum diterapkan."
          : `Gagal menyimpan badge musiman: ${rpcError.message}`,
      );
      return;
    }
    toast.success(
      seasonalForm.id
        ? `Badge musiman "${seasonalForm.title.trim()}" berhasil diubah.`
        : `Badge musiman "${seasonalForm.title.trim()}" berhasil dibuat.`,
    );
    setSeasonalForm(null);
    void load();
  };

  const handleToggleSeasonal = async (badge: BadgeRow) => {
    const nextActive = badge.is_active === false;
    setTogglingBadgeId(badge.id);
    const { error: rpcError } = await supabase.rpc(
      "admin_set_seasonal_badge_active",
      { p_id: badge.id, p_is_active: nextActive },
    );
    setTogglingBadgeId(null);
    if (rpcError) {
      toast.error(`Gagal mengubah status badge: ${rpcError.message}`);
      return;
    }
    toast.success(
      nextActive
        ? `Badge "${badge.title}" diaktifkan.`
        : `Badge "${badge.title}" dinonaktifkan. Koleksi siswa yang sudah membuka tetap utuh.`,
    );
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
                <Award className="h-4 w-4" />
              </span>
              Badge & Penerima
            </CardTitle>
            <Button
              size="sm"
              onClick={() => setSeasonalForm(emptySeasonalForm())}
              className="gap-1.5 rounded-xl bg-teal-700 font-bold text-white hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950"
            >
              <Plus className="h-4 w-4" />
              Buat Badge Musiman
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Badge musiman hanya bisa dibuka siswa selama periode aktifnya.
            Contoh: "Rajin Desember" — selesaikan 10 materi pada
            1–31 Desember, hadiah 50 XP.
          </p>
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
                    <th className="py-2 pr-3 font-semibold">Penerima Terakhir</th>
                    <th className="py-2 font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {data.badges.map((badge) => (
                    <tr
                      key={badge.id}
                      className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">{badge.title}</span>
                          {badge.is_seasonal && (
                            <Badge
                              variant="outline"
                              className="border-orange-500/40 bg-orange-500/10 text-[11px] text-orange-700 dark:text-orange-300"
                            >
                              Musiman
                              {badge.is_active === false
                                ? " · Nonaktif"
                                : ""}
                            </Badge>
                          )}
                        </span>
                        {badge.description && (
                          <span className="block text-xs text-muted-foreground">
                            {badge.description}
                          </span>
                        )}
                        {badge.is_seasonal && (
                          <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-emerald-300">
                            <CalendarDays className="h-3.5 w-3.5" />
                            {formatDate(badge.starts_at)} –{" "}
                            {formatDate(badge.ends_at)}
                            {requirementLabel(badge)
                              ? ` · ${requirementLabel(badge)}`
                              : ""}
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
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {badge.last_recipient_name
                          ? `${badge.last_recipient_name} · ${formatDate(badge.last_recipient_at)}`
                          : "Belum ada"}
                      </td>
                      <td className="py-2.5">
                        {badge.is_seasonal ? (
                          <span className="flex flex-wrap gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEditSeasonal(badge)}
                              className="gap-1.5 rounded-xl"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Ubah
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={togglingBadgeId === badge.id}
                              onClick={() => void handleToggleSeasonal(badge)}
                              className="rounded-xl"
                            >
                              {togglingBadgeId === badge.id && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              {badge.is_active === false
                                ? "Aktifkan"
                                : "Nonaktifkan"}
                            </Button>
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Badge tetap
                          </span>
                        )}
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
                        {formatDate(link.created_at)}
                        {link.expires_at
                          ? ` · kedaluwarsa ${formatDate(link.expires_at)}`
                          : ""}{" "}
                        · token {link.token_prefix}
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

      {/* FORM BADGE MUSIMAN */}
      <Dialog
        open={seasonalForm !== null}
        onOpenChange={(open) => {
          if (!open) setSeasonalForm(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border-emerald-200/70 dark:border-emerald-900/50 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {seasonalForm?.id
                ? "Ubah Badge Musiman"
                : "Buat Badge Musiman"}
            </DialogTitle>
            <DialogDescription>
              Siswa membuka badge ini otomatis bila syarat terpenuhi di
              dalam periode. XP diberikan sekali. Setelah periode lewat,
              badge yang sudah terbuka tetap jadi koleksi.
            </DialogDescription>
          </DialogHeader>
          {seasonalForm && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="seasonal-title">Nama badge</Label>
                <Input
                  id="seasonal-title"
                  value={seasonalForm.title}
                  onChange={(e) =>
                    setSeasonalForm({
                      ...seasonalForm,
                      title: e.target.value,
                    })
                  }
                  placeholder="Contoh: Rajin Desember"
                  maxLength={80}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="seasonal-description">Deskripsi</Label>
                <Textarea
                  id="seasonal-description"
                  value={seasonalForm.description}
                  onChange={(e) =>
                    setSeasonalForm({
                      ...seasonalForm,
                      description: e.target.value,
                    })
                  }
                  placeholder="Contoh: Selesaikan 10 materi selama bulan Desember!"
                  maxLength={300}
                  className="min-h-[80px]"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Ikon</Label>
                  <Select
                    value={seasonalForm.icon_name}
                    onValueChange={(value) =>
                      setSeasonalForm({
                        ...seasonalForm,
                        icon_name: value,
                      })
                    }
                  >
                    <SelectTrigger className="rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ICON_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Kelangkaan</Label>
                  <Select
                    value={seasonalForm.rarity}
                    onValueChange={(value) =>
                      setSeasonalForm({ ...seasonalForm, rarity: value })
                    }
                  >
                    <SelectTrigger className="rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="common">Common</SelectItem>
                      <SelectItem value="rare">Rare</SelectItem>
                      <SelectItem value="epic">Epic</SelectItem>
                      <SelectItem value="legendary">Legendary</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Syarat</Label>
                <Select
                  value={seasonalForm.requirement_type}
                  onValueChange={(value) =>
                    setSeasonalForm({
                      ...seasonalForm,
                      requirement_type: value,
                    })
                  }
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REQUIREMENT_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="seasonal-target">Target (X)</Label>
                  <Input
                    id="seasonal-target"
                    type="number"
                    min={1}
                    max={1000}
                    value={seasonalForm.required_value}
                    onChange={(e) =>
                      setSeasonalForm({
                        ...seasonalForm,
                        required_value: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="seasonal-xp">Hadiah XP</Label>
                  <Input
                    id="seasonal-xp"
                    type="number"
                    min={0}
                    max={500}
                    value={seasonalForm.xp_reward}
                    onChange={(e) =>
                      setSeasonalForm({
                        ...seasonalForm,
                        xp_reward: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="seasonal-starts">Periode mulai</Label>
                  <Input
                    id="seasonal-starts"
                    type="date"
                    value={seasonalForm.starts_at}
                    onChange={(e) =>
                      setSeasonalForm({
                        ...seasonalForm,
                        starts_at: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="seasonal-ends">Periode selesai</Label>
                  <Input
                    id="seasonal-ends"
                    type="date"
                    value={seasonalForm.ends_at}
                    onChange={(e) =>
                      setSeasonalForm({
                        ...seasonalForm,
                        ends_at: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-100 px-4 py-3 dark:border-slate-700/70">
                <div>
                  <p className="text-sm font-bold">Aktif</p>
                  <p className="text-xs text-muted-foreground">
                    Nonaktif = tidak tampil dan tidak bisa dibuka siswa.
                  </p>
                </div>
                <Switch
                  checked={seasonalForm.is_active}
                  onCheckedChange={(checked) =>
                    setSeasonalForm({
                      ...seasonalForm,
                      is_active: checked,
                    })
                  }
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              onClick={() => setSeasonalForm(null)}
              disabled={savingBadge}
              className="rounded-xl"
            >
              Batal
            </Button>
            <Button
              onClick={() => void handleSaveSeasonal()}
              disabled={savingBadge}
              className="gap-2 rounded-xl bg-teal-700 font-bold text-white hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950"
            >
              {savingBadge && <Loader2 className="h-4 w-4 animate-spin" />}
              {seasonalForm?.id ? "Simpan Perubahan" : "Buat Badge"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
