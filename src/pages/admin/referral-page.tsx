import { useCallback, useEffect, useState } from "react";
import {
  Gift,
  Loader2,
  RefreshCw,
  Search,
  Share2,
  TicketPercent,
  Users,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";

// =====================================================
// REFERRAL ADMIN
// Statistik, kode referral, daftar referral, dan reward.
// Data dibaca langsung lewat RLS admin yang sudah ada
// (admin_manage_referral_codes/referrals/rewards). Semua
// daftar paginasi server 20 per halaman. Reward diberikan
// sistem; satu-satunya ubahan dari halaman ini adalah
// mengaktifkan/menonaktifkan referral fase 2 lewat RPC
// admin yang menjaga kuota promo 100.
// =====================================================

const PAGE_SIZE = 20;

interface CodeRow {
  id: string;
  user_id: string | null;
  code: string;
  created_at: string;
  usedCount: number;
}

interface ReferralRow {
  id: string;
  referrer_user_id: string | null;
  referred_user_id: string | null;
  status: string;
  campaign?: string | null;
  invited_granted_at?: string | null;
  created_at: string;
  qualified_at: string | null;
}

interface RewardRow {
  id: string;
  referral_id: string;
  user_id: string | null;
  reward_type: string;
  reward_days: number;
  status: string;
  issued_at: string | null;
  created_at: string;
}

interface ProfileInfo {
  name: string;
  email: string | null;
}

interface ReferralPhase2Status {
  enabled: boolean;
  invited_days: number;
  referrer_days: number;
  signup_days?: number;
  ends_at?: string | null;
  started_at: string | null;
  auto_activate?: boolean;
}

interface Stats {
  totalCodes: number;
  totalReferrals: number;
  totalRewards: number;
  pendingRewards: number;
  issuedRewards: number;
}

const cardSurface =
  "relative overflow-hidden rounded-3xl border-slate-200/80 bg-white/85 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/80";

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

const STATUS_LABELS: Record<string, string> = {
  pending: "Menunggu",
  qualified: "Memenuhi syarat",
  rewarded: "Reward diberikan",
  issued: "Diberikan",
  rejected: "Ditolak",
  expired: "Kedaluwarsa",
};

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

// Kata kunci pencarian dibersihkan dari karakter yang bisa
// merusak sintaks filter PostgREST.
function cleanKeyword(value: string): string {
  return value.replace(/[%_,()]/g, " ").trim();
}

async function loadProfiles(
  ids: Array<string | null>
): Promise<Record<string, ProfileInfo>> {
  const uniqueIds = [...new Set(ids.filter(Boolean))] as string[];
  if (uniqueIds.length === 0) return {};

  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, name, email")
    .in("id", uniqueIds)
    .limit(100);

  const map: Record<string, ProfileInfo> = {};
  for (const row of (data ?? []) as Array<{
    id: string;
    full_name: string | null;
    name: string | null;
    email: string | null;
  }>) {
    map[row.id] = {
      name: row.full_name || row.name || row.email || "(tanpa nama)",
      email: row.email,
    };
  }
  return map;
}

// ID profil yang namanya/emailnya cocok kata kunci, untuk
// pencarian daftar referral berdasarkan orangnya.
async function searchProfileIds(keyword: string): Promise<string[]> {
  if (!keyword) return [];
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .or(
      `full_name.ilike.%${keyword}%,name.ilike.%${keyword}%,email.ilike.%${keyword}%`
    )
    .limit(100);
  return ((data ?? []) as Array<{ id: string }>).map((row) => row.id);
}

function Pagination({
  page,
  total,
  onPage,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (total <= PAGE_SIZE) return null;
  return (
    <div className="flex items-center justify-between pt-3 text-xs text-muted-foreground">
      <span>
        Halaman {page + 1} dari {totalPages} · {total.toLocaleString("id-ID")}{" "}
        data
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="rounded-xl"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          Sebelumnya
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="rounded-xl"
          disabled={page + 1 >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          Berikutnya
        </Button>
      </div>
    </div>
  );
}

export default function AdminReferralPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [codes, setCodes] = useState<CodeRow[]>([]);
  const [codesTotal, setCodesTotal] = useState(0);
  const [codesPage, setCodesPage] = useState(0);
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [referralsTotal, setReferralsTotal] = useState(0);
  const [referralsPage, setReferralsPage] = useState(0);
  const [rewards, setRewards] = useState<RewardRow[]>([]);
  const [rewardsTotal, setRewardsTotal] = useState(0);
  const [rewardsPage, setRewardsPage] = useState(0);
  const [profiles, setProfiles] = useState<Record<string, ProfileInfo>>({});
  const [search, setSearch] = useState("");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [phase2, setPhase2] = useState<ReferralPhase2Status>({
    enabled: false,
    invited_days: 14,
    referrer_days: 7,
    started_at: null,
    auto_activate: true,
  });
  const [phase2Busy, setPhase2Busy] = useState(false);
  const [phase2Message, setPhase2Message] = useState<string | null>(null);

  // Pencarian diberi jeda supaya tidak menembak server tiap ketikan.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKeyword(cleanKeyword(search));
      setCodesPage(0);
      setReferralsPage(0);
      setRewardsPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const profileIds = await searchProfileIds(keyword);
      const idList = profileIds.join(",");

      const countQuery = (table: string, status?: string) => {
        let query = supabase
          .from(table)
          .select("id", { count: "exact", head: true });
        if (status) query = query.eq("status", status);
        return query;
      };

      // Reward Menunggu = referral pending yang berhak hadiah
      // pengundang (definisi sama dengan
      // referral_phase2_try_qualify): fase 2, atau legacy masa
      // promo 100 sebelum fase 2 aktif 22 Des 2026 09.28 WIB.
      // referral_rewards status pending tidak pernah dibuat
      // sistem (hadiah langsung issued saat syarat terpenuhi),
      // jadi menghitungnya selalu menghasilkan 0.
      const pendingRewardQuery = (campaign: string, before?: string) => {
        let query = supabase
          .from("referrals")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending")
          .eq("campaign", campaign);
        if (before) query = query.lt("created_at", before);
        return query;
      };

      let codesQuery = supabase
        .from("referral_codes")
        .select("id, user_id, code, created_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(codesPage * PAGE_SIZE, codesPage * PAGE_SIZE + PAGE_SIZE - 1);
      if (keyword) {
        codesQuery = codesQuery.or(
          idList
            ? `code.ilike.%${keyword}%,user_id.in.(${idList})`
            : `code.ilike.%${keyword}%`
        );
      }

      let referralsQuery = supabase
        .from("referrals")
        .select(
          "id, referrer_user_id, referred_user_id, status, campaign, invited_granted_at, created_at, qualified_at",
          { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .range(
          referralsPage * PAGE_SIZE,
          referralsPage * PAGE_SIZE + PAGE_SIZE - 1
        );
      if (keyword) {
        referralsQuery = referralsQuery.or(
          idList
            ? `status.ilike.%${keyword}%,referrer_user_id.in.(${idList}),referred_user_id.in.(${idList})`
            : `status.ilike.%${keyword}%`
        );
      }

      let rewardsQuery = supabase
        .from("referral_rewards")
        .select(
          "id, referral_id, user_id, reward_type, reward_days, status, issued_at, created_at",
          { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .range(
          rewardsPage * PAGE_SIZE,
          rewardsPage * PAGE_SIZE + PAGE_SIZE - 1
        );
      if (keyword) {
        rewardsQuery = rewardsQuery.or(
          idList
            ? `status.ilike.%${keyword}%,user_id.in.(${idList})`
            : `status.ilike.%${keyword}%`
        );
      }

      const [
        totalCodes,
        totalReferrals,
        totalRewards,
        pendingPhase2,
        pendingLegacy,
        issuedRewards,
        codesResult,
        referralsResult,
        rewardsResult,
        phase2Result,
      ] = await Promise.all([
        countQuery("referral_codes"),
        countQuery("referrals"),
        countQuery("referral_rewards"),
        pendingRewardQuery("phase2"),
        pendingRewardQuery("legacy", "2026-12-22T02:28:34Z"),
        countQuery("referral_rewards", "issued"),
        codesQuery,
        referralsQuery,
        rewardsQuery,
        supabase.rpc("get_referral_phase2_status"),
      ]);

      if (phase2Result.data && typeof phase2Result.data === "object") {
        const status = phase2Result.data as Partial<ReferralPhase2Status>;
        setPhase2({
          enabled: status.enabled === true,
          invited_days: Number(status.invited_days || 14),
          referrer_days: Number(status.referrer_days || 7),
          started_at: status.started_at ?? null,
          auto_activate: status.auto_activate === true,
        });
      }

      const firstError =
        codesResult.error ?? referralsResult.error ?? rewardsResult.error;
      if (firstError) throw firstError;

      setStats({
        totalCodes: totalCodes.count ?? 0,
        totalReferrals: totalReferrals.count ?? 0,
        totalRewards: totalRewards.count ?? 0,
        pendingRewards:
          (pendingPhase2.count ?? 0) + (pendingLegacy.count ?? 0),
        issuedRewards: issuedRewards.count ?? 0,
      });

      const codeRows = (codesResult.data ?? []) as Array<
        Omit<CodeRow, "usedCount">
      >;
      setCodesTotal(codesResult.count ?? 0);

      // Berapa kali tiap kode di halaman ini dipakai.
      const usedCounts = await Promise.all(
        codeRows.map(async (code) => {
          const { count } = await supabase
            .from("referrals")
            .select("id", { count: "exact", head: true })
            .eq("referral_code_id", code.id);
          return count ?? 0;
        })
      );
      setCodes(
        codeRows.map((code, index) => ({
          ...code,
          usedCount: usedCounts[index],
        }))
      );

      const referralRows = (referralsResult.data ?? []) as ReferralRow[];
      setReferrals(referralRows);
      setReferralsTotal(referralsResult.count ?? 0);

      const rewardRows = (rewardsResult.data ?? []) as RewardRow[];
      setRewards(rewardRows);
      setRewardsTotal(rewardsResult.count ?? 0);

      setProfiles(
        await loadProfiles([
          ...codeRows.map((code) => code.user_id),
          ...referralRows.flatMap((row) => [
            row.referrer_user_id,
            row.referred_user_id,
          ]),
          ...rewardRows.map((row) => row.user_id),
        ])
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `Gagal memuat referral: ${err.message}`
          : "Gagal memuat referral."
      );
    } finally {
      setLoading(false);
    }
  }, [keyword, codesPage, referralsPage, rewardsPage]);

  useEffect(() => {
    void load();
  }, [load]);

  const togglePhase2 = async () => {
    const nextEnabled = !phase2.enabled;
    const confirmed = window.confirm(
      nextEnabled
        ? "Aktifkan referral fase 2 manual sekarang? Normalnya fase 2 aktif otomatis begitu kuota promo 100 habis. Sistem akan menolak aktivasi manual bila kuota promo 100 belum habis."
        : "Nonaktifkan pendaftaran referral fase 2 baru? Referral fase 2 yang sudah tercatat tetap dihormati sampai pengundangnya memenuhi syarat."
    );
    if (!confirmed) return;

    setPhase2Busy(true);
    setPhase2Message(null);
    try {
      const { data, error: rpcError } = await supabase.rpc(
        "set_referral_phase2_enabled",
        { p_enabled: nextEnabled, p_force: false }
      );
      if (rpcError) throw rpcError;
      if (data && typeof data === "object") {
        const status = data as Partial<ReferralPhase2Status>;
        setPhase2({
          enabled: status.enabled === true,
          invited_days: Number(status.invited_days || 14),
          referrer_days: Number(status.referrer_days || 7),
          started_at: status.started_at ?? null,
          auto_activate: status.auto_activate === true,
        });
      }
      setPhase2Message(
        nextEnabled
          ? "Referral fase 2 aktif. Pengumuman referral sudah ditampilkan dan pengumuman promo 100 sudah ditarik."
          : "Referral fase 2 dinonaktifkan untuk pendaftaran baru."
      );
    } catch (err) {
      setPhase2Message(
        err instanceof Error
          ? err.message
          : "Status referral fase 2 gagal diubah."
      );
    } finally {
      setPhase2Busy(false);
    }
  };

  const personLabel = (id: string | null) => {
    if (!id) return "-";
    const profile = profiles[id];
    if (!profile) return "(pengguna tidak ditemukan)";
    return profile.email
      ? `${profile.name} · ${profile.email}`
      : profile.name;
  };

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Referral"
          description="Kode referral, daftar referral, dan reward siswa."
        />
        <PageSkeleton />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Referral"
          description="Kode referral, daftar referral, dan reward siswa."
        />
        <ErrorState
          message={error || "Data referral tidak tersedia."}
          onRetry={() => void load()}
        />
      </div>
    );
  }

  const statCards = [
    { label: "Total Kode", value: stats.totalCodes, icon: TicketPercent },
    { label: "Total Referral", value: stats.totalReferrals, icon: Users },
    { label: "Reward Menunggu", value: stats.pendingRewards, icon: Loader2 },
    { label: "Reward Diberikan", value: stats.issuedRewards, icon: Gift },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Referral"
        description="Kode referral, daftar referral, reward siswa, dan status referral fase 2."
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => (
          <Card key={card.label} className={cardSurface}>
            <CardContent className="flex items-center gap-3 p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
                <card.icon className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-xl font-extrabold">
                  {card.value.toLocaleString("id-ID")}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {card.label}
                </span>
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className={cardSurface}>
        <CardHeader className="pb-3">
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            Referral Fase 2
            <Badge variant="outline">
              {phase2.enabled ? "Aktif" : "Dormant"}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Pendaftar baru tanpa referral Premium gratis{" "}
            {phase2.signup_days ?? 7} hari; lewat referral total{" "}
            {phase2.invited_days} hari (tidak ditumpuk). Pengundang
            mendapat Premium{" "}
            {phase2.referrer_days} hari setelah temannya mengisi
            jenjang/kelas dan menyelesaikan satu paket ujian
            pertamanya di menu Paket Ujian (bukan
            latihan/checkpoint di dalam kursus), tanpa syarat
            pembelian.
            {phase2.enabled && phase2.started_at
              ? ` Aktif sejak ${formatDate(phase2.started_at)}.`
              : phase2.auto_activate
                ? " Akan aktif otomatis begitu kuota promo 100 habis, tanpa jeda; pengumuman referral tampil dan pengumuman promo 100 ditarik pada saat yang sama."
                : " Belum diluncurkan."}
          </p>
          {phase2Message && (
            <p className="rounded-xl border border-emerald-600/20 bg-emerald-500/[0.06] p-3 text-sm">
              {phase2Message}
            </p>
          )}
          <Button
            type="button"
            variant={phase2.enabled ? "outline" : "default"}
            onClick={() => void togglePhase2()}
            disabled={phase2Busy}
            className="rounded-xl"
          >
            {phase2Busy
              ? "Memproses..."
              : phase2.enabled
                ? "Nonaktifkan Fase 2"
                : "Aktifkan Manual"}
          </Button>
        </CardContent>
      </Card>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-600 dark:text-emerald-400" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Cari kode, nama, email, atau status..."
          className="h-11 rounded-xl pl-9"
        />
      </div>

      {/* KODE REFERRAL */}
      <Card className={cardSurface}>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Share2 className="h-4 w-4" />
            </span>
            Kode Referral
          </CardTitle>
        </CardHeader>
        <CardContent>
          {codes.length === 0 ? (
            <EmptyState
              title="Belum ada kode referral"
              description="Kode referral siswa akan muncul di sini."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs uppercase tracking-wide text-muted-foreground dark:border-slate-700/70">
                    <th className="py-2 pr-3 font-semibold">Kode</th>
                    <th className="py-2 pr-3 font-semibold">Pemilik</th>
                    <th className="py-2 pr-3 font-semibold">Dipakai</th>
                    <th className="py-2 font-semibold">Dibuat</th>
                  </tr>
                </thead>
                <tbody>
                  {codes.map((code) => (
                    <tr
                      key={code.id}
                      className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3 font-mono font-semibold">
                        {code.code}
                      </td>
                      <td className="py-2.5 pr-3">{personLabel(code.user_id)}</td>
                      <td className="py-2.5 pr-3">
                        {code.usedCount.toLocaleString("id-ID")} kali
                      </td>
                      <td className="py-2.5 text-muted-foreground">
                        {formatDate(code.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={codesPage} total={codesTotal} onPage={setCodesPage} />
        </CardContent>
      </Card>

      {/* DAFTAR REFERRAL */}
      <Card className={cardSurface}>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-300">
              <Users className="h-4 w-4" />
            </span>
            Daftar Referral
          </CardTitle>
        </CardHeader>
        <CardContent>
          {referrals.length === 0 ? (
            <EmptyState
              title="Belum ada referral"
              description="Siswa yang bergabung lewat kode referral akan muncul di sini."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs uppercase tracking-wide text-muted-foreground dark:border-slate-700/70">
                    <th className="py-2 pr-3 font-semibold">Pengundang</th>
                    <th className="py-2 pr-3 font-semibold">Yang Diundang</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 pr-3 font-semibold">Tanggal</th>
                    <th className="py-2 font-semibold">Memenuhi Syarat</th>
                  </tr>
                </thead>
                <tbody>
                  {referrals.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3">
                        {personLabel(row.referrer_user_id)}
                      </td>
                      <td className="py-2.5 pr-3">
                        {personLabel(row.referred_user_id)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline">{statusLabel(row.status)}</Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {formatDate(row.created_at)}
                      </td>
                      <td className="py-2.5 text-muted-foreground">
                        {formatDate(row.qualified_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            page={referralsPage}
            total={referralsTotal}
            onPage={setReferralsPage}
          />
        </CardContent>
      </Card>

      {/* REWARD */}
      <Card className={cardSurface}>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300">
              <Gift className="h-4 w-4" />
            </span>
            Reward
          </CardTitle>
        </CardHeader>
        <CardContent>
          {rewards.length === 0 ? (
            <EmptyState
              title="Belum ada reward"
              description="Reward referral akan muncul di sini setelah referral memenuhi syarat."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs uppercase tracking-wide text-muted-foreground dark:border-slate-700/70">
                    <th className="py-2 pr-3 font-semibold">Penerima</th>
                    <th className="py-2 pr-3 font-semibold">Reward</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 pr-3 font-semibold">Dibuat</th>
                    <th className="py-2 font-semibold">Diberikan</th>
                  </tr>
                </thead>
                <tbody>
                  {rewards.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800"
                    >
                      <td className="py-2.5 pr-3">{personLabel(row.user_id)}</td>
                      <td className="py-2.5 pr-3">
                        {row.reward_type === "premium_days"
                          ? `Premium ${row.reward_days} hari`
                          : `${row.reward_type} (${row.reward_days})`}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline">{statusLabel(row.status)}</Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {formatDate(row.created_at)}
                      </td>
                      <td className="py-2.5 text-muted-foreground">
                        {formatDate(row.issued_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            page={rewardsPage}
            total={rewardsTotal}
            onPage={setRewardsPage}
          />
        </CardContent>
      </Card>
    </div>
  );
}
