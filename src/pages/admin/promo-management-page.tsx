import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Gift,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  TicketPercent,
  Trash2,
  TrendingUp,
  Users,
  X,
  XCircle,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { First100PromoPanel } from "@/components/admin/first100-promo-panel";

// ==========================================
// TYPES
// ==========================================

type DiscountType = "percent" | "fixed";
type RedemptionStatus = "reserved" | "used" | "cancelled";
type TabType = "codes" | "bonus" | "campaigns" | "redemptions";

interface PromoCampaign {
  id: string;
  name: string;
  description: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  created_at: string;
}

interface PromoCode {
  id: string;
  campaign_id: string | null;
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  max_discount_amount: number | null;
  min_transaction_amount: number;
  max_uses: number | null;
  max_uses_per_user: number;
  assigned_user_id: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  created_at: string;
}

interface PromoRedemption {
  id: string;
  promo_code_id: string;
  user_id: string;
  invoice_number: string | null;
  discount_amount: number;
  status: RedemptionStatus;
  created_at: string;
}

interface CampaignForm {
  name: string;
  description: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}

// Kode bonus Premium: ditukar langsung menjadi Premium tanpa
// pembayaran (mis. bonus pembeli buku Lynk.id). Tabel terpisah
// dari promo_codes agar tidak bisa dipakai sebagai diskon.
interface BonusCode {
  id: string;
  code: string;
  description: string | null;
  premium_days: number;
  max_uses: number | null;
  max_uses_per_user: number;
  assigned_user_id: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  created_at: string;
}

interface BonusRedemption {
  id: string;
  bonus_code_id: string;
  user_id: string;
  premium_days: number;
  premium_until_after: string;
  created_at: string;
}

interface BonusForm {
  code: string;
  description: string;
  premium_days: string;
  max_uses: string;
  max_uses_per_user: string;
  assigned_user_id: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}

interface PromoForm {
  code: string;
  campaign_id: string;
  discount_type: DiscountType;
  discount_value: string;
  max_discount_amount: string;
  min_transaction_amount: string;
  max_uses: string;
  max_uses_per_user: string;
  assigned_user_id: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}

// ==========================================
// TAMPILAN (murni visual, tidak memengaruhi logika)
// ==========================================

const cardGlass =
  "relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/85 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/80";

const headingText = "text-slate-950 dark:text-white";

const mutedSoft = "text-slate-500 dark:text-slate-400";

const tableHead =
  "bg-emerald-50/80 text-xs uppercase text-slate-500 dark:bg-slate-800/60 dark:text-slate-400";

const tableRow =
  "transition-colors duration-300 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30";

const iconBtn =
  "rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:bg-slate-800";

const emptyIcon = "mb-3 h-10 w-10 text-slate-300 dark:text-slate-600";

/** Garis aksen tipis di tepi atas kartu. */
function CardAccent({ via = "via-emerald-400/70" }: { via?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-6 top-0 z-10 h-px bg-gradient-to-r from-transparent ${via} to-transparent`}
    />
  );
}

// ==========================================
// HELPERS
// ==========================================

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);

const formatDate = (value: string | null) => {
  if (!value) return "Tidak dibatasi";

  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const toDateTimeLocal = (value: string | null) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const offset = date.getTimezoneOffset() * 60000;

  return new Date(date.getTime() - offset)
    .toISOString()
    .slice(0, 16);
};

const toIsoDate = (value: string) => {
  return value ? new Date(value).toISOString() : null;
};

const isExpired = (value: string | null) => {
  return value ? new Date(value).getTime() <= Date.now() : false;
};

const isNotStarted = (value: string | null) => {
  return value ? new Date(value).getTime() > Date.now() : false;
};

const getPromoStatus = (promo: {
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}) => {
  if (!promo.is_active) return "Nonaktif";
  if (isExpired(promo.ends_at)) return "Kedaluwarsa";
  if (isNotStarted(promo.starts_at)) return "Akan Datang";
  return "Aktif";
};

const getCampaignStatus = (campaign: PromoCampaign) => {
  if (!campaign.is_active) return "Nonaktif";
  if (isExpired(campaign.ends_at)) return "Kedaluwarsa";
  if (isNotStarted(campaign.starts_at)) return "Akan Datang";
  return "Aktif";
};

const emptyCampaignForm: CampaignForm = {
  name: "",
  description: "",
  starts_at: "",
  ends_at: "",
  is_active: true,
};

const emptyBonusForm: BonusForm = {
  code: "",
  description: "",
  premium_days: "30",
  max_uses: "",
  max_uses_per_user: "1",
  assigned_user_id: "",
  starts_at: "",
  ends_at: "",
  is_active: true,
};

const emptyPromoForm: PromoForm = {
  code: "",
  campaign_id: "",
  discount_type: "percent",
  discount_value: "",
  max_discount_amount: "",
  min_transaction_amount: "0",
  max_uses: "",
  max_uses_per_user: "1",
  assigned_user_id: "",
  starts_at: "",
  ends_at: "",
  is_active: true,
};

// ==========================================
// REUSABLE UI
// ==========================================

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Aktif:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
    Nonaktif:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    Kedaluwarsa:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900",
    "Akan Datang":
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900",
    reserved:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900",
    used:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900",
    cancelled:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${
        styles[status] || styles.Nonaktif
      }`}
    >
      {status}
    </span>
  );
}

function StatCard({
  title,
  value,
  description,
  icon: Icon,
  color,
}: {
  title: string;
  value: string | number;
  description: string;
  icon: typeof Gift;
  color: string;
}) {
  return (
    <div className="group relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/85 p-5 shadow-[0_10px_30px_-22px_rgba(15,118,110,0.3)] backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300/80 hover:shadow-[0_20px_44px_-24px_rgba(15,118,110,0.4)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-slate-700/70 dark:bg-slate-900/80 dark:hover:border-emerald-700/70">
      <CardAccent />

      <div className="flex items-center justify-between">
        <div>
          <p className={`text-sm font-medium ${mutedSoft}`}>
            {title}
          </p>
          <h3
            className={`mt-2 text-2xl font-extrabold tracking-tight ${headingText}`}
          >
            {value}
          </h3>
          <p className={`mt-1 text-xs ${mutedSoft}`}>
            {description}
          </p>
        </div>

        <div
          className={`rounded-xl p-3 transition-transform duration-300 group-hover:scale-105 ${color}`}
        >
          <Icon className="h-6 w-6" />
        </div>
      </div>
    </div>
  );
}

function FormField({
  label,
  children,
  description,
}: {
  label: string;
  children: React.ReactNode;
  description?: string;
}) {
  return (
    <div className="space-y-2">
      <label className={`text-sm font-medium ${headingText}`}>
        {label}
      </label>
      {children}
      {description && (
        <p className={`text-xs ${mutedSoft}`}>{description}</p>
      )}
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white/80 px-3 py-2.5 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-900/80 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20";

const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50";

const outlineButton =
  "border border-slate-300 bg-white/70 text-slate-700 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-slate-800";

const primaryButton =
  "bg-teal-700 font-bold text-white shadow-md shadow-teal-700/20 hover:-translate-y-0.5 hover:bg-teal-800 disabled:hover:translate-y-0 motion-reduce:hover:translate-y-0 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400";

function Modal({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="relative my-auto w-full max-w-2xl overflow-hidden rounded-3xl border border-emerald-200/70 bg-background shadow-2xl dark:border-emerald-900/50">
        <CardAccent via="via-emerald-400/70" />

        <div className="flex items-start justify-between border-b border-slate-200/70 bg-gradient-to-r from-emerald-100/60 to-transparent p-5 dark:border-slate-800 dark:from-emerald-950/40">
          <div>
            <h2 className={`text-lg font-bold ${headingText}`}>
              {title}
            </h2>
            <p className={`mt-1 text-sm ${mutedSoft}`}>
              {description}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-emerald-50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-5">
          {children}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// MAIN PAGE
// ==========================================

export default function AdminPromoManagementPage() {
  const [campaigns, setCampaigns] = useState<PromoCampaign[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [redemptions, setRedemptions] = useState<PromoRedemption[]>([]);
  const [serverStats, setServerStats] = useState<{
    totalPromos: number;
    activePromos: number;
    activeCampaigns: number;
    used: number;
    reserved: number;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [activeTab, setActiveTab] = useState<TabType>("codes");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua");

  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [campaignModal, setCampaignModal] = useState(false);
  const [promoModal, setPromoModal] = useState(false);
  const [bonusModal, setBonusModal] = useState(false);

  // Kode bonus Premium (tabel premium_bonus_codes). Bila tabel
  // belum ada (migrasi belum diterapkan), halaman promo tetap
  // jalan dan tab bonus menampilkan pemberitahuan.
  const [bonusCodes, setBonusCodes] = useState<BonusCode[]>([]);
  const [bonusRedemptions, setBonusRedemptions] = useState<
    BonusRedemption[]
  >([]);
  const [bonusUnavailable, setBonusUnavailable] = useState(false);

  // Target hapus permanen (kode/kampanye) + penanda kode yang
  // sudah pernah ditukar (tidak boleh dihapus, hanya nonaktif).
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "code" | "campaign" | "bonus";
    id: string;
    label: string;
    detail: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [redeemedCodeIds, setRedeemedCodeIds] = useState<Set<string>>(
    new Set()
  );

  const [editingCampaign, setEditingCampaign] =
    useState<PromoCampaign | null>(null);

  const [editingPromo, setEditingPromo] =
    useState<PromoCode | null>(null);

  const [editingBonus, setEditingBonus] =
    useState<BonusCode | null>(null);

  const [campaignForm, setCampaignForm] =
    useState<CampaignForm>(emptyCampaignForm);

  const [promoForm, setPromoForm] =
    useState<PromoForm>(emptyPromoForm);

  const [bonusForm, setBonusForm] =
    useState<BonusForm>(emptyBonusForm);

  // ==========================================
  // FETCH DATA
  // ==========================================

  const fetchData = useCallback(async () => {
    setLoading(true);
    setMessage(null);

    try {
      const nowIso = new Date().toISOString();
      const activeFilter = (query: any) =>
        query
          .eq("is_active", true)
          .or(`starts_at.is.null,starts_at.lte.${nowIso}`)
          .or(`ends_at.is.null,ends_at.gt.${nowIso}`);
      const countOf = (table: string, build?: (q: any) => any) => {
        const base = supabase
          .from(table as never)
          .select("id", { count: "exact", head: true });
        return build ? build(base) : base;
      };

      // Daftar dibatasi; angka ringkasan dihitung server agar
      // tidak mentok diam-diam saat data melewati batas daftar.
      const [
        campaignResult,
        promoResult,
        redemptionResult,
        totalPromosResult,
        activePromosResult,
        activeCampaignsResult,
        usedResult,
        reservedResult,
        redeemedIdsResult,
        bonusResult,
        bonusRedemptionResult,
      ] = await Promise.all([
        supabase
          .from("promo_campaigns")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200),

        supabase
          .from("promo_codes")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(500),

        supabase
          .from("promo_redemptions")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(500),

        countOf("promo_codes"),
        countOf("promo_codes", activeFilter),
        countOf("promo_campaigns", activeFilter),
        countOf("promo_redemptions", (q) => q.eq("status", "used")),
        countOf("promo_redemptions", (q) =>
          q.eq("status", "reserved")
        ),

        // Penanda kode yang sudah pernah ditukar (status apa
        // pun): kode seperti ini tidak boleh dihapus permanen.
        supabase
          .from("promo_redemptions")
          .select("promo_code_id")
          .limit(10000),

        // Kode bonus + penukarannya. Error di sini (tabel belum
        // ada) tidak menggagalkan seluruh halaman promo.
        supabase
          .from("premium_bonus_codes")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(500),

        supabase
          .from("premium_bonus_redemptions")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(10000),
      ]);

      if (campaignResult.error) throw campaignResult.error;
      if (promoResult.error) throw promoResult.error;
      if (redemptionResult.error) throw redemptionResult.error;

      setRedeemedCodeIds(
        new Set(
          ((redeemedIdsResult.data || []) as { promo_code_id: string }[]).map(
            (row) => row.promo_code_id
          )
        )
      );
      if (bonusResult.error || bonusRedemptionResult.error) {
        setBonusUnavailable(true);
        setBonusCodes([]);
        setBonusRedemptions([]);
      } else {
        setBonusUnavailable(false);
        setBonusCodes((bonusResult.data || []) as BonusCode[]);
        setBonusRedemptions(
          (bonusRedemptionResult.data || []) as BonusRedemption[]
        );
      }
      setCampaigns((campaignResult.data || []) as PromoCampaign[]);
      setPromos((promoResult.data || []) as PromoCode[]);
      setRedemptions((redemptionResult.data || []) as PromoRedemption[]);
      setServerStats({
        totalPromos: totalPromosResult.count ?? 0,
        activePromos: activePromosResult.count ?? 0,
        activeCampaigns: activeCampaignsResult.count ?? 0,
        used: usedResult.count ?? 0,
        reserved: reservedResult.count ?? 0,
      });
    } catch (error) {
      console.error("Gagal memuat data promo:", error);

      setMessage({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Gagal memuat data promo.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // ==========================================
  // STATISTICS
  // ==========================================

  const stats = useMemo(() => {
    const activePromos = promos.filter(
      (promo) => getPromoStatus(promo) === "Aktif"
    ).length;

    const activeCampaigns = campaigns.filter(
      (campaign) => getCampaignStatus(campaign) === "Aktif"
    ).length;

    const used = redemptions.filter(
      (item) => item.status === "used"
    ).length;

    const reserved = redemptions.filter(
      (item) => item.status === "reserved"
    ).length;

    const totalDiscount = redemptions
      .filter((item) => item.status === "used")
      .reduce((total, item) => total + Number(item.discount_amount || 0), 0);

    return {
      totalPromos: serverStats?.totalPromos ?? promos.length,
      activePromos: serverStats?.activePromos ?? activePromos,
      activeCampaigns: serverStats?.activeCampaigns ?? activeCampaigns,
      used: serverStats?.used ?? used,
      reserved: serverStats?.reserved ?? reserved,
      totalDiscount,
    };
  }, [promos, campaigns, redemptions, serverStats]);

  const redemptionCounts = useMemo(() => {
    const result: Record<string, number> = {};

    redemptions.forEach((item) => {
      result[item.promo_code_id] =
        (result[item.promo_code_id] || 0) + 1;
    });

    return result;
  }, [redemptions]);

  const campaignNames = useMemo(() => {
    return Object.fromEntries(
      campaigns.map((campaign) => [campaign.id, campaign.name])
    );
  }, [campaigns]);

  // ==========================================
  // SEARCH AND FILTER
  // ==========================================

  const filteredPromos = useMemo(() => {
    return promos.filter((promo) => {
      const keyword = search.toLowerCase();

      const matchesSearch =
        promo.code.toLowerCase().includes(keyword) ||
        (promo.assigned_user_id || "").toLowerCase().includes(keyword);

      const status = getPromoStatus(promo);

      const matchesStatus =
        statusFilter === "Semua" || status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [promos, search, statusFilter]);

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((campaign) => {
      const matchesSearch =
        campaign.name.toLowerCase().includes(search.toLowerCase());

      const status = getCampaignStatus(campaign);

      const matchesStatus =
        statusFilter === "Semua" || status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [campaigns, search, statusFilter]);

  const filteredRedemptions = useMemo(() => {
    return redemptions.filter((item) => {
      const promo = promos.find((p) => p.id === item.promo_code_id);

      const matchesSearch =
        (promo?.code || "").toLowerCase().includes(search.toLowerCase()) ||
        item.user_id.toLowerCase().includes(search.toLowerCase()) ||
        (item.invoice_number || "").toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "Semua" || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [redemptions, promos, search, statusFilter]);

  const filteredBonusCodes = useMemo(() => {
    return bonusCodes.filter((bonus) => {
      const keyword = search.toLowerCase();

      const matchesSearch =
        bonus.code.toLowerCase().includes(keyword) ||
        (bonus.description || "").toLowerCase().includes(keyword) ||
        (bonus.assigned_user_id || "").toLowerCase().includes(keyword);

      const status = getPromoStatus(bonus);

      const matchesStatus =
        statusFilter === "Semua" || status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [bonusCodes, search, statusFilter]);

  const bonusRedemptionCounts = useMemo(() => {
    const result: Record<string, number> = {};

    bonusRedemptions.forEach((item) => {
      result[item.bonus_code_id] =
        (result[item.bonus_code_id] || 0) + 1;
    });

    return result;
  }, [bonusRedemptions]);

  // ==========================================
  // CAMPAIGN CRUD
  // ==========================================

  const openCreateCampaign = () => {
    setEditingCampaign(null);
    setCampaignForm(emptyCampaignForm);
    setCampaignModal(true);
  };

  const openEditCampaign = (campaign: PromoCampaign) => {
    setEditingCampaign(campaign);

    setCampaignForm({
      name: campaign.name,
      description: campaign.description || "",
      starts_at: toDateTimeLocal(campaign.starts_at),
      ends_at: toDateTimeLocal(campaign.ends_at),
      is_active: campaign.is_active,
    });

    setCampaignModal(true);
  };

  const saveCampaign = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!campaignForm.name.trim()) {
      setMessage({
        type: "error",
        text: "Nama campaign wajib diisi.",
      });
      return;
    }

    if (
      campaignForm.starts_at &&
      campaignForm.ends_at &&
      new Date(campaignForm.ends_at) <= new Date(campaignForm.starts_at)
    ) {
      setMessage({
        type: "error",
        text: "Tanggal selesai harus setelah tanggal mulai.",
      });
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const payload = {
        name: campaignForm.name.trim(),
        description: campaignForm.description.trim() || null,
        starts_at: toIsoDate(campaignForm.starts_at),
        ends_at: toIsoDate(campaignForm.ends_at),
        is_active: campaignForm.is_active,
      };

      const result = editingCampaign
        ? await supabase
            .from("promo_campaigns")
            .update(payload)
            .eq("id", editingCampaign.id)
        : await supabase
            .from("promo_campaigns")
            .insert(payload);

      if (result.error) throw result.error;

      setCampaignModal(false);
      setMessage({
        type: "success",
        text: editingCampaign
          ? "Campaign berhasil diperbarui."
          : "Campaign berhasil dibuat.",
      });

      await fetchData();
    } catch (error) {
      setMessage({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Gagal menyimpan campaign.",
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleCampaign = async (campaign: PromoCampaign) => {
    setMessage(null);

    const { error } = await supabase
      .from("promo_campaigns")
      .update({ is_active: !campaign.is_active })
      .eq("id", campaign.id);

    if (error) {
      setMessage({ type: "error", text: error.message });
      return;
    }

    setMessage({
      type: "success",
      text: `Campaign ${campaign.is_active ? "dinonaktifkan" : "diaktifkan"}.`,
    });

    await fetchData();
  };

  // ==========================================
  // PROMO CODE CRUD
  // ==========================================

  const openCreatePromo = () => {
    setEditingPromo(null);
    setPromoForm(emptyPromoForm);
    setPromoModal(true);
  };

  const openEditPromo = (promo: PromoCode) => {
    setEditingPromo(promo);

    setPromoForm({
      code: promo.code,
      campaign_id: promo.campaign_id || "",
      discount_type: promo.discount_type,
      discount_value: String(promo.discount_value),
      max_discount_amount:
        promo.max_discount_amount === null
          ? ""
          : String(promo.max_discount_amount),
      min_transaction_amount: String(promo.min_transaction_amount),
      max_uses: promo.max_uses === null ? "" : String(promo.max_uses),
      max_uses_per_user: String(promo.max_uses_per_user),
      assigned_user_id: promo.assigned_user_id || "",
      starts_at: toDateTimeLocal(promo.starts_at),
      ends_at: toDateTimeLocal(promo.ends_at),
      is_active: promo.is_active,
    });

    setPromoModal(true);
  };

  const savePromo = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const code = promoForm.code.trim().toUpperCase();
    const discountValue = Number(promoForm.discount_value);
    const minimum = Number(promoForm.min_transaction_amount);
    const maxPerUser = Number(promoForm.max_uses_per_user);
    const maxUses = promoForm.max_uses
      ? Number(promoForm.max_uses)
      : null;

    if (!code) {
      setMessage({ type: "error", text: "Kode promo wajib diisi." });
      return;
    }

    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      setMessage({
        type: "error",
        text: "Nilai diskon harus lebih besar dari 0.",
      });
      return;
    }

    if (promoForm.discount_type === "percent" && discountValue > 100) {
      setMessage({
        type: "error",
        text: "Diskon persentase tidak boleh lebih dari 100%.",
      });
      return;
    }

    if (!Number.isFinite(minimum) || minimum < 0) {
      setMessage({
        type: "error",
        text: "Minimum transaksi tidak valid.",
      });
      return;
    }

    if (!Number.isInteger(maxPerUser) || maxPerUser < 1) {
      setMessage({
        type: "error",
        text: "Batas penggunaan per siswa minimal 1.",
      });
      return;
    }

    if (
      maxUses !== null &&
      (!Number.isInteger(maxUses) || maxUses < 1)
    ) {
      setMessage({
        type: "error",
        text: "Batas total penggunaan harus minimal 1.",
      });
      return;
    }

    if (
      promoForm.starts_at &&
      promoForm.ends_at &&
      new Date(promoForm.ends_at) <= new Date(promoForm.starts_at)
    ) {
      setMessage({
        type: "error",
        text: "Tanggal selesai harus setelah tanggal mulai.",
      });
      return;
    }

    const maxDiscount = promoForm.max_discount_amount
      ? Number(promoForm.max_discount_amount)
      : null;

    if (
      maxDiscount !== null &&
      (!Number.isFinite(maxDiscount) || maxDiscount <= 0)
    ) {
      setMessage({
        type: "error",
        text: "Batas diskon maksimal harus lebih besar dari 0.",
      });
      return;
    }

    if (
      bonusCodes.some(
        (bonus) => bonus.code.toUpperCase() === code
      )
    ) {
      setMessage({
        type: "error",
        text: `Kode ${code} sudah dipakai sebagai kode bonus Premium. Gunakan kode lain agar siswa tidak bingung membedakan kolom bonus dan kolom diskon.`,
      });
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const payload = {
        code,
        campaign_id: promoForm.campaign_id || null,
        discount_type: promoForm.discount_type,
        discount_value: discountValue,
        max_discount_amount: maxDiscount,
        min_transaction_amount: minimum,
        max_uses: maxUses,
        max_uses_per_user: maxPerUser,
        assigned_user_id: promoForm.assigned_user_id.trim() || null,
        starts_at: toIsoDate(promoForm.starts_at),
        ends_at: toIsoDate(promoForm.ends_at),
        is_active: promoForm.is_active,
      };

      const result = editingPromo
        ? await supabase
            .from("promo_codes")
            .update(payload)
            .eq("id", editingPromo.id)
        : await supabase
            .from("promo_codes")
            .insert(payload);

      if (result.error) throw result.error;

      setPromoModal(false);
      setMessage({
        type: "success",
        text: editingPromo
          ? "Kode promo berhasil diperbarui."
          : "Kode promo berhasil dibuat.",
      });

      await fetchData();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Gagal menyimpan promo.";

      setMessage({
        type: "error",
        text: errorMessage.toLowerCase().includes("unique")
          ? "Kode promo sudah digunakan. Gunakan kode lain."
          : errorMessage,
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePromo = async (promo: PromoCode) => {
    setMessage(null);

    const { error } = await supabase
      .from("promo_codes")
      .update({ is_active: !promo.is_active })
      .eq("id", promo.id);

    if (error) {
      setMessage({ type: "error", text: error.message });
      return;
    }

    setMessage({
      type: "success",
      text: `Kode ${promo.code} ${promo.is_active ? "dinonaktifkan" : "diaktifkan"}.`,
    });

    await fetchData();
  };

  // ==========================================
  // KODE BONUS PREMIUM CRUD
  // ==========================================

  const openCreateBonus = () => {
    setEditingBonus(null);
    setBonusForm(emptyBonusForm);
    setBonusModal(true);
  };

  const openEditBonus = (bonus: BonusCode) => {
    setEditingBonus(bonus);

    setBonusForm({
      code: bonus.code,
      description: bonus.description || "",
      premium_days: String(bonus.premium_days),
      max_uses: bonus.max_uses === null ? "" : String(bonus.max_uses),
      max_uses_per_user: String(bonus.max_uses_per_user),
      assigned_user_id: bonus.assigned_user_id || "",
      starts_at: toDateTimeLocal(bonus.starts_at),
      ends_at: toDateTimeLocal(bonus.ends_at),
      is_active: bonus.is_active,
    });

    setBonusModal(true);
  };

  const saveBonus = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const code = bonusForm.code.trim().toUpperCase();
    const premiumDays = Number(bonusForm.premium_days);
    const maxPerUser = Number(bonusForm.max_uses_per_user);
    const maxUses = bonusForm.max_uses
      ? Number(bonusForm.max_uses)
      : null;

    if (!/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code)) {
      setMessage({
        type: "error",
        text: "Kode bonus harus 3-40 karakter: huruf, angka, tanda hubung, atau garis bawah.",
      });
      return;
    }

    if (
      promos.some((promo) => promo.code.toUpperCase() === code)
    ) {
      setMessage({
        type: "error",
        text: `Kode ${code} sudah dipakai sebagai kode promo diskon. Gunakan kode lain agar siswa tidak bingung membedakan kolom bonus dan kolom diskon.`,
      });
      return;
    }

    if (
      !Number.isInteger(premiumDays) ||
      premiumDays < 1 ||
      premiumDays > 3650
    ) {
      setMessage({
        type: "error",
        text: "Durasi Premium harus bilangan bulat 1-3650 hari.",
      });
      return;
    }

    if (!Number.isInteger(maxPerUser) || maxPerUser < 1) {
      setMessage({
        type: "error",
        text: "Batas penukaran per siswa minimal 1.",
      });
      return;
    }

    if (
      maxUses !== null &&
      (!Number.isInteger(maxUses) || maxUses < 1)
    ) {
      setMessage({
        type: "error",
        text: "Kuota total penukaran harus minimal 1.",
      });
      return;
    }

    if (
      bonusForm.starts_at &&
      bonusForm.ends_at &&
      new Date(bonusForm.ends_at) <= new Date(bonusForm.starts_at)
    ) {
      setMessage({
        type: "error",
        text: "Tanggal selesai harus setelah tanggal mulai.",
      });
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const payload = {
        code,
        description: bonusForm.description.trim() || null,
        premium_days: premiumDays,
        max_uses: maxUses,
        max_uses_per_user: maxPerUser,
        assigned_user_id: bonusForm.assigned_user_id.trim() || null,
        starts_at: toIsoDate(bonusForm.starts_at),
        ends_at: toIsoDate(bonusForm.ends_at),
        is_active: bonusForm.is_active,
      };

      const result = editingBonus
        ? await supabase
            .from("premium_bonus_codes")
            .update(payload)
            .eq("id", editingBonus.id)
        : await supabase
            .from("premium_bonus_codes")
            .insert(payload);

      if (result.error) throw result.error;

      setBonusModal(false);
      setMessage({
        type: "success",
        text: editingBonus
          ? "Kode bonus berhasil diperbarui. Durasi baru hanya berlaku untuk penukaran berikutnya."
          : "Kode bonus berhasil dibuat.",
      });

      await fetchData();
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Gagal menyimpan kode bonus.";

      setMessage({
        type: "error",
        text: errorMessage.toLowerCase().includes("unique")
          ? "Kode bonus sudah digunakan. Gunakan kode lain."
          : bonusUnavailable
            ? "Tabel kode bonus belum tersedia di database. Terapkan migrasi kode bonus terlebih dahulu."
            : errorMessage,
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleBonus = async (bonus: BonusCode) => {
    setMessage(null);

    const { error } = await supabase
      .from("premium_bonus_codes")
      .update({ is_active: !bonus.is_active })
      .eq("id", bonus.id);

    if (error) {
      setMessage({ type: "error", text: error.message });
      return;
    }

    setMessage({
      type: "success",
      text: `Kode bonus ${bonus.code} ${bonus.is_active ? "dinonaktifkan" : "diaktifkan"}.`,
    });

    await fetchData();
  };

  // Hapus permanen lewat RPC admin: server memeriksa syarat
  // (belum pernah ditukar) dan mencatat audit log.
  const confirmDelete = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    setMessage(null);

    try {
      if (deleteTarget.kind === "bonus") {
        const { error } = await supabase
          .from("premium_bonus_codes")
          .delete()
          .eq("id", deleteTarget.id);

        if (error) {
          setMessage({
            type: "error",
            text: "Kode bonus tidak bisa dihapus (mungkin sudah pernah ditukar). Nonaktifkan saja agar riwayat tetap utuh.",
          });
          return;
        }

        setMessage({
          type: "success",
          text: `Kode bonus ${deleteTarget.label} berhasil dihapus permanen.`,
        });

        setDeleteTarget(null);
        await fetchData();
        return;
      }

      const rpcName =
        deleteTarget.kind === "code"
          ? "admin_delete_promo_code"
          : "admin_delete_promo_campaign";

      const { data, error } = await supabase.rpc(
        rpcName as never,
        { p_id: deleteTarget.id } as never
      );

      if (error) {
        const belumTersedia =
          error.code === "PGRST202" ||
          /function|schema cache/i.test(error.message || "");

        setMessage({
          type: "error",
          text: belumTersedia
            ? "Fitur hapus promo belum tersedia di database. Nonaktifkan saja untuk sementara."
            : error.message,
        });
        return;
      }

      const result = (data || {}) as {
        deleted?: boolean;
        message?: string;
      };

      setMessage({
        type: result.deleted ? "success" : "error",
        text:
          result.message ||
          (result.deleted
            ? "Berhasil dihapus permanen."
            : "Tidak bisa dihapus. Nonaktifkan saja."),
      });

      setDeleteTarget(null);
      await fetchData();
    } catch (error) {
      setMessage({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "Gagal menghapus. Coba lagi.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setMessage({
        type: "success",
        text: `Kode ${code} berhasil disalin.`,
      });
    } catch {
      setMessage({
        type: "error",
        text: "Tidak dapat menyalin kode promo.",
      });
    }
  };

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="space-y-6 pb-10">
      {/* HEADER */}
      <section className="relative isolate overflow-hidden rounded-3xl border border-emerald-300/50 bg-gradient-to-br from-emerald-100/90 via-white/80 to-teal-50/80 p-5 shadow-[0_20px_60px_-35px_rgba(15,118,110,0.45)] dark:border-emerald-800/50 dark:from-emerald-950/60 dark:via-slate-900/80 dark:to-slate-900/80 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-300/50 blur-3xl dark:bg-emerald-500/15" />
          <div className="absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-teal-300/50 blur-3xl dark:bg-teal-600/15" />
          <div className="absolute inset-0 bg-[radial-gradient(rgba(5,150,105,0.3)_1.2px,transparent_1.5px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_70%_80%_at_85%_20%,#000,transparent_75%)] dark:bg-[radial-gradient(rgba(110,231,183,0.2)_1.2px,transparent_1.5px)]" />
          <div className="absolute -right-10 -top-14 h-52 w-52 rounded-full border border-emerald-400/40 dark:border-emerald-400/10" />
          <div className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200">
              <TicketPercent className="h-4 w-4 text-emerald-500" />
              Admin / Manajemen Promo
            </div>

            <h1
              className={`text-2xl font-extrabold tracking-[-0.035em] sm:text-3xl ${headingText}`}
            >
              Manajemen Promo
            </h1>

            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Kelola campaign, kode diskon, kode bonus Premium, dan riwayat penggunaan promo GradeUp.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void fetchData()}
              disabled={loading}
              className={`${buttonClass} ${outlineButton}`}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={
                activeTab === "campaigns"
                  ? openCreateCampaign
                  : activeTab === "bonus"
                    ? openCreateBonus
                    : openCreatePromo
              }
              className={`${buttonClass} ${primaryButton}`}
            >
              <Plus className="h-4 w-4" />
              {activeTab === "campaigns"
                ? "Buat Campaign"
                : activeTab === "bonus"
                  ? "Buat Kode Bonus"
                  : "Buat Kode Promo"}
            </button>
          </div>
        </div>
      </section>

      {/* PROMO 100 PENDAFTAR PERTAMA */}
      <First100PromoPanel />

      {/* ALERT */}
      {message && (
        <div
          className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
            message.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}

          <span className="flex-1">{message.text}</span>

          <button
            type="button"
            onClick={() => setMessage(null)}
            aria-label="Tutup pesan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* STATISTICS */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Kode Promo"
          value={stats.totalPromos}
          description="Semua kode terdaftar"
          icon={TicketPercent}
          color="bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300"
        />

        <StatCard
          title="Promo Aktif"
          value={stats.activePromos}
          description={`${stats.activeCampaigns} campaign aktif`}
          icon={Activity}
          color="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300"
        />

        <StatCard
          title="Berhasil Digunakan"
          value={stats.used}
          description={`${stats.reserved} penggunaan masih reserved`}
          icon={TrendingUp}
          color="bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300"
        />

        <StatCard
          title="Total Diskon"
          value={formatCurrency(stats.totalDiscount)}
          description="Dari 500 penukaran terakhir berstatus used"
          icon={Gift}
          color="bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300"
        />
      </div>

      {/* TABS */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200/70 pb-3 dark:border-slate-800">
        {[
          { id: "codes", label: "Kode Promo", icon: TicketPercent },
          { id: "bonus", label: "Kode Bonus Premium", icon: Gift },
          { id: "campaigns", label: "Campaign", icon: CalendarDays },
          { id: "redemptions", label: "Riwayat Penukaran", icon: HistoryIcon },
        ].map((tab) => {
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id as TabType);
                setSearch("");
                setStatusFilter("Semua");
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-300 ${
                activeTab === tab.id
                  ? "bg-teal-700 text-white shadow-md shadow-teal-700/20 dark:bg-emerald-500 dark:text-slate-950"
                  : "border border-slate-200/80 bg-white/70 text-slate-600 hover:border-emerald-300/80 hover:bg-emerald-50/70 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-emerald-700/70 dark:hover:bg-emerald-950/40"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SEARCH AND FILTER */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-600 dark:text-emerald-400" />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={
              activeTab === "codes"
                ? "Cari kode promo atau ID siswa..."
                : activeTab === "bonus"
                  ? "Cari kode bonus, keterangan, atau ID siswa..."
                  : activeTab === "campaigns"
                    ? "Cari nama campaign..."
                    : "Cari kode, ID siswa, atau invoice..."
            }
            className={`${inputClass} pl-10`}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className={`${inputClass} sm:w-48`}
        >
          <option value="Semua">Semua Status</option>

          {activeTab === "redemptions" ? (
            <>
              <option value="reserved">Reserved</option>
              <option value="used">Used</option>
              <option value="cancelled">Cancelled</option>
            </>
          ) : (
            <>
              <option value="Aktif">Aktif</option>
              <option value="Nonaktif">Nonaktif</option>
              <option value="Akan Datang">Akan Datang</option>
              <option value="Kedaluwarsa">Kedaluwarsa</option>
            </>
          )}
        </select>
      </div>

      {/* LOADING */}
      {loading ? (
        <div
          className={`flex min-h-64 items-center justify-center gap-3 ${cardGlass}`}
        >
          <Loader2 className="h-6 w-6 animate-spin text-teal-600 dark:text-emerald-400" />
          <span className={`text-sm ${mutedSoft}`}>
            Memuat data promo...
          </span>
        </div>
      ) : (
        <>
          {/* ================================== */}
          {/* PROMO CODES */}
          {/* ================================== */}

          {activeTab === "codes" && (
            <div className={cardGlass}>
              <CardAccent via="via-teal-400/70" />

              <div className="flex flex-col justify-between gap-2 border-b border-slate-200/70 p-5 dark:border-slate-800 sm:flex-row sm:items-center">
                <div>
                  <h2 className={`font-bold ${headingText}`}>
                    Daftar Kode Promo
                  </h2>
                  <p className={`mt-1 text-xs ${mutedSoft}`}>
                    {filteredPromos.length} kode promo ditemukan
                  </p>
                </div>

                <span className={`text-xs ${mutedSoft}`}>
                  Penggunaan dihitung dari data penukaran yang dimuat
                </span>
              </div>

              {filteredPromos.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <TicketPercent className={emptyIcon} />
                  <p className={`font-semibold ${headingText}`}>
                    Belum ada kode promo
                  </p>
                  <p className={`mt-1 text-sm ${mutedSoft}`}>
                    Buat kode promo pertama untuk GradeUp.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className={tableHead}>
                      <tr>
                        <th className="px-5 py-4">Kode Promo</th>
                        <th className="px-5 py-4">Diskon</th>
                        <th className="px-5 py-4">Campaign</th>
                        <th className="px-5 py-4">Penggunaan</th>
                        <th className="px-5 py-4">Masa Berlaku</th>
                        <th className="px-5 py-4">Status</th>
                        <th className="px-5 py-4 text-right">Aksi</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                      {filteredPromos.map((promo) => {
                        const usedCount =
                          redemptionCounts[promo.id] || 0;

                        const discountLabel =
                          promo.discount_type === "percent"
                            ? `${promo.discount_value}%`
                            : formatCurrency(promo.discount_value);

                        return (
                          <tr key={promo.id} className={tableRow}>
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-2">
                                <div>
                                  <p
                                    className={`font-bold tracking-wide ${headingText}`}
                                  >
                                    {promo.code}
                                  </p>

                                  <p className={`mt-1 text-xs ${mutedSoft}`}>
                                    {promo.assigned_user_id
                                      ? "Khusus siswa"
                                      : "Promo umum"}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => void copyCode(promo.code)}
                                  title="Salin kode"
                                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-emerald-50 hover:text-teal-700 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              <p className="font-semibold text-teal-700 dark:text-emerald-300">
                                {discountLabel}
                              </p>

                              <p className={`mt-1 text-xs ${mutedSoft}`}>
                                Min. {formatCurrency(Number(promo.min_transaction_amount))}
                              </p>
                            </td>

                            <td className="px-5 py-4">
                              <span
                                className={`text-sm ${headingText}`}
                              >
                                {promo.campaign_id
                                  ? campaignNames[promo.campaign_id] || "Campaign tidak ditemukan"
                                  : "Tanpa campaign"}
                              </span>
                            </td>

                            <td className="px-5 py-4">
                              <p
                                className={`font-semibold ${headingText}`}
                              >
                                {usedCount}
                                <span className="text-muted-foreground">
                                  {" "}/ {promo.max_uses ?? "∞"}
                                </span>
                              </p>

                              <p className={`mt-1 text-xs ${mutedSoft}`}>
                                Maks. {promo.max_uses_per_user} / siswa
                              </p>
                            </td>

                            <td className="px-5 py-4">
                              <p className={headingText}>
                                {formatDate(promo.starts_at)}
                              </p>
                              <p className={`mt-1 text-xs ${mutedSoft}`}>
                                s.d. {formatDate(promo.ends_at)}
                              </p>
                            </td>

                            <td className="px-5 py-4">
                              <StatusBadge status={getPromoStatus(promo)} />
                            </td>

                            <td className="px-5 py-4">
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditPromo(promo)}
                                  title="Edit promo"
                                  className={iconBtn}
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => void togglePromo(promo)}
                                  title={promo.is_active ? "Nonaktifkan" : "Aktifkan"}
                                  className={`rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold transition-colors dark:border-slate-700 ${
                                    promo.is_active
                                      ? "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                      : "text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
                                  }`}
                                >
                                  {promo.is_active ? "Nonaktifkan" : "Aktifkan"}
                                </button>

                                <button
                                  type="button"
                                  disabled={redeemedCodeIds.has(promo.id)}
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: "code",
                                      id: promo.id,
                                      label: promo.code,
                                      detail: `Kode promo ${promo.code} akan dihapus permanen dan tidak bisa dipakai lagi. Tindakan ini tidak bisa dibatalkan.`,
                                    })
                                  }
                                  title={
                                    redeemedCodeIds.has(promo.id)
                                      ? "Sudah pernah dipakai — tidak bisa dihapus, nonaktifkan saja"
                                      : "Hapus kode promo permanen"
                                  }
                                  aria-label={
                                    redeemedCodeIds.has(promo.id)
                                      ? `Kode ${promo.code} sudah pernah dipakai, tidak bisa dihapus`
                                      : `Hapus kode promo ${promo.code}`
                                  }
                                  className="rounded-lg border border-slate-200 p-2 text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:border-slate-200 disabled:hover:bg-transparent dark:border-slate-700 dark:text-red-400 dark:hover:border-red-800 dark:hover:bg-red-950/30 dark:disabled:text-slate-600 dark:disabled:hover:border-slate-700 dark:disabled:hover:bg-transparent"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ================================== */}
          {/* KODE BONUS PREMIUM */}
          {/* ================================== */}

          {activeTab === "bonus" && (
            <div className="space-y-6">
              {bonusUnavailable && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                  Tabel kode bonus belum tersedia di database.
                  Terapkan migrasi kode bonus terlebih dahulu, lalu
                  muat ulang halaman ini. Kode promo diskon tetap
                  dapat dikelola seperti biasa.
                </div>
              )}

              <div className={cardGlass}>
                <CardAccent via="via-emerald-400/70" />

                <div className="flex flex-col justify-between gap-2 border-b border-slate-200/70 p-5 dark:border-slate-800 sm:flex-row sm:items-center">
                  <div>
                    <h2 className={`font-bold ${headingText}`}>
                      Daftar Kode Bonus Premium
                    </h2>
                    <p className={`mt-1 text-xs ${mutedSoft}`}>
                      {filteredBonusCodes.length} kode bonus ditemukan.
                      Siswa menukar kode ini menjadi Premium langsung
                      tanpa pembayaran, misalnya bonus pembeli buku.
                    </p>
                  </div>

                  <span className={`text-xs ${mutedSoft}`}>
                    Penggunaan dihitung dari riwayat penukaran
                  </span>
                </div>

                {filteredBonusCodes.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <Gift className={emptyIcon} />
                    <p className={`font-semibold ${headingText}`}>
                      Belum ada kode bonus
                    </p>
                    <p className={`mt-1 text-sm ${mutedSoft}`}>
                      Buat kode bonus Premium pertama, misalnya untuk
                      pembeli buku.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] text-left text-sm">
                      <thead className={tableHead}>
                        <tr>
                          <th className="px-5 py-4">Kode Bonus</th>
                          <th className="px-5 py-4">Bonus</th>
                          <th className="px-5 py-4">Penukaran</th>
                          <th className="px-5 py-4">Masa Berlaku</th>
                          <th className="px-5 py-4">Status</th>
                          <th className="px-5 py-4 text-right">Aksi</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                        {filteredBonusCodes.map((bonus) => {
                          const usedCount =
                            bonusRedemptionCounts[bonus.id] || 0;

                          return (
                            <tr key={bonus.id} className={tableRow}>
                              <td className="px-5 py-4">
                                <div className="flex items-center gap-2">
                                  <div>
                                    <p
                                      className={`font-bold tracking-wide ${headingText}`}
                                    >
                                      {bonus.code}
                                    </p>

                                    <p className={`mt-1 text-xs ${mutedSoft}`}>
                                      {bonus.description ||
                                        (bonus.assigned_user_id
                                          ? "Khusus siswa"
                                          : "Bonus umum")}
                                    </p>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => void copyCode(bonus.code)}
                                    title="Salin kode"
                                    className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-emerald-50 hover:text-teal-700 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>

                              <td className="px-5 py-4">
                                <p className="font-semibold text-teal-700 dark:text-emerald-300">
                                  Premium {bonus.premium_days} hari
                                </p>

                                <p className={`mt-1 text-xs ${mutedSoft}`}>
                                  Tanpa pembayaran
                                </p>
                              </td>

                              <td className="px-5 py-4">
                                <p
                                  className={`font-semibold ${headingText}`}
                                >
                                  {usedCount}
                                  <span className="text-muted-foreground">
                                    {" "}/ {bonus.max_uses ?? "∞"}
                                  </span>
                                </p>

                                <p className={`mt-1 text-xs ${mutedSoft}`}>
                                  Maks. {bonus.max_uses_per_user} / siswa
                                </p>
                              </td>

                              <td className="px-5 py-4">
                                <p className={headingText}>
                                  {formatDate(bonus.starts_at)}
                                </p>
                                <p className={`mt-1 text-xs ${mutedSoft}`}>
                                  s.d. {formatDate(bonus.ends_at)}
                                </p>
                              </td>

                              <td className="px-5 py-4">
                                <StatusBadge status={getPromoStatus(bonus)} />
                              </td>

                              <td className="px-5 py-4">
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openEditBonus(bonus)}
                                    title="Edit kode bonus"
                                    className={iconBtn}
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => void toggleBonus(bonus)}
                                    title={bonus.is_active ? "Nonaktifkan" : "Aktifkan"}
                                    className={`rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold transition-colors dark:border-slate-700 ${
                                      bonus.is_active
                                        ? "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                        : "text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
                                    }`}
                                  >
                                    {bonus.is_active ? "Nonaktifkan" : "Aktifkan"}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={usedCount > 0}
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: "bonus",
                                        id: bonus.id,
                                        label: bonus.code,
                                        detail: `Kode bonus ${bonus.code} akan dihapus permanen dan tidak bisa ditukar lagi. Tindakan ini tidak bisa dibatalkan.`,
                                      })
                                    }
                                    title={
                                      usedCount > 0
                                        ? "Sudah pernah ditukar — tidak bisa dihapus, nonaktifkan saja"
                                        : "Hapus kode bonus permanen"
                                    }
                                    aria-label={
                                      usedCount > 0
                                        ? `Kode bonus ${bonus.code} sudah pernah ditukar, tidak bisa dihapus`
                                        : `Hapus kode bonus ${bonus.code}`
                                    }
                                    className="rounded-lg border border-slate-200 p-2 text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:border-slate-200 disabled:hover:bg-transparent dark:border-slate-700 dark:text-red-400 dark:hover:border-red-800 dark:hover:bg-red-950/30 dark:disabled:text-slate-600 dark:disabled:hover:border-slate-700 dark:disabled:hover:bg-transparent"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* RIWAYAT PENUKARAN BONUS TERBARU */}
              {bonusRedemptions.length > 0 && (
                <div className={cardGlass}>
                  <CardAccent via="via-teal-400/70" />

                  <div className="border-b border-slate-200/70 p-5 dark:border-slate-800">
                    <h2 className={`font-bold ${headingText}`}>
                      Penukaran Kode Bonus Terbaru
                    </h2>
                    <p className={`mt-1 text-xs ${mutedSoft}`}>
                      {bonusRedemptions.length} penukaran tercatat.
                      Menampilkan 20 terbaru.
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-sm">
                      <thead className={tableHead}>
                        <tr>
                          <th className="px-5 py-4">Kode</th>
                          <th className="px-5 py-4">ID Siswa</th>
                          <th className="px-5 py-4">Bonus</th>
                          <th className="px-5 py-4">Premium s.d.</th>
                          <th className="px-5 py-4">Tanggal Tukar</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                        {bonusRedemptions.slice(0, 20).map((item) => (
                          <tr key={item.id} className={tableRow}>
                            <td className={`px-5 py-4 font-bold ${headingText}`}>
                              {bonusCodes.find(
                                (bonus) => bonus.id === item.bonus_code_id
                              )?.code || "-"}
                            </td>
                            <td className="px-5 py-4 font-mono text-xs">
                              {item.user_id}
                            </td>
                            <td className="px-5 py-4">
                              +{item.premium_days} hari
                            </td>
                            <td className="px-5 py-4">
                              {formatDate(item.premium_until_after)}
                            </td>
                            <td className="px-5 py-4">
                              {formatDate(item.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================== */}
          {/* CAMPAIGNS */}
          {/* ================================== */}

          {activeTab === "campaigns" && (
            <div className={cardGlass}>
              <CardAccent via="via-emerald-400/70" />

              <div className="border-b border-slate-200/70 p-5 dark:border-slate-800">
                <h2 className={`font-bold ${headingText}`}>
                  Campaign Promo
                </h2>
                <p className={`mt-1 text-xs ${mutedSoft}`}>
                  Kelola periode dan kelompok promosi GradeUp.
                </p>
              </div>

              {filteredCampaigns.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <CalendarDays className={emptyIcon} />
                  <p className={`font-semibold ${headingText}`}>
                    Belum ada campaign
                  </p>
                  <p className={`mt-1 text-sm ${mutedSoft}`}>
                    Buat campaign untuk mengelompokkan kode promo.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
                  {filteredCampaigns.map((campaign) => {
                    const campaignPromos = promos.filter(
                      (promo) => promo.campaign_id === campaign.id
                    );
                    const campaignHasRedeemed = campaignPromos.some(
                      (promo) => redeemedCodeIds.has(promo.id)
                    );

                    return (
                      <div
                        key={campaign.id}
                        className="group rounded-2xl border border-slate-200/80 bg-white/70 p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300/80 hover:bg-emerald-50/50 hover:shadow-[0_18px_40px_-26px_rgba(15,118,110,0.4)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-slate-700/70 dark:bg-slate-900/60 dark:hover:border-emerald-700/70 dark:hover:bg-emerald-950/30"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="rounded-xl bg-emerald-50 p-3 text-teal-700 transition-colors duration-300 group-hover:bg-teal-700 group-hover:text-white dark:bg-emerald-950 dark:text-emerald-300 dark:group-hover:bg-emerald-500 dark:group-hover:text-slate-950">
                            <Gift className="h-5 w-5" />
                          </div>

                          <StatusBadge status={getCampaignStatus(campaign)} />
                        </div>

                        <h3 className={`mt-4 font-bold ${headingText}`}>
                          {campaign.name}
                        </h3>

                        <p
                          className={`mt-1 min-h-10 text-sm ${mutedSoft}`}
                        >
                          {campaign.description || "Tidak ada deskripsi."}
                        </p>

                        <div
                          className={`mt-4 space-y-2 border-t border-slate-200/70 pt-4 text-xs dark:border-slate-800 ${mutedSoft}`}
                        >
                          <div className="flex items-center gap-2">
                            <CalendarDays className="h-4 w-4" />
                            Mulai: {formatDate(campaign.starts_at)}
                          </div>

                          <div className="flex items-center gap-2">
                            <Clock className="h-4 w-4" />
                            Selesai: {formatDate(campaign.ends_at)}
                          </div>

                          <div className="flex items-center gap-2">
                            <TicketPercent className="h-4 w-4" />
                            {campaignPromos.length} kode promo
                          </div>
                        </div>

                        <div className="mt-5 flex gap-2">
                          <button
                            type="button"
                            onClick={() => openEditCampaign(campaign)}
                            className={`flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${outlineButton}`}
                          >
                            <Edit3 className="mr-2 inline h-4 w-4" />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => void toggleCampaign(campaign)}
                            className={`flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold transition-colors dark:border-slate-700 ${
                              campaign.is_active
                                ? "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                : "text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
                            }`}
                          >
                            {campaign.is_active ? "Nonaktifkan" : "Aktifkan"}
                          </button>

                          <button
                            type="button"
                            disabled={campaignHasRedeemed}
                            onClick={() =>
                              setDeleteTarget({
                                kind: "campaign",
                                id: campaign.id,
                                label: campaign.name,
                                detail:
                                  campaignPromos.length > 0
                                    ? `Kampanye ${campaign.name} akan dihapus permanen beserta ${campaignPromos.length} kode promo di dalamnya. Tindakan ini tidak bisa dibatalkan.`
                                    : `Kampanye ${campaign.name} akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`,
                              })
                            }
                            title={
                              campaignHasRedeemed
                                ? "Ada kode yang sudah pernah dipakai — tidak bisa dihapus, nonaktifkan saja"
                                : "Hapus kampanye permanen"
                            }
                            aria-label={
                              campaignHasRedeemed
                                ? `Kampanye ${campaign.name} tidak bisa dihapus karena ada kode yang sudah pernah dipakai`
                                : `Hapus kampanye ${campaign.name}`
                            }
                            className="rounded-xl border border-slate-200 px-3 py-2 text-red-600 transition-colors hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:border-slate-200 disabled:hover:bg-transparent dark:border-slate-700 dark:text-red-400 dark:hover:border-red-800 dark:hover:bg-red-950/30 dark:disabled:text-slate-600 dark:disabled:hover:border-slate-700 dark:disabled:hover:bg-transparent"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================================== */}
          {/* REDEMPTIONS */}
          {/* ================================== */}

          {activeTab === "redemptions" && (
            <div className={cardGlass}>
              <CardAccent via="via-violet-400/60" />

              <div className="border-b border-slate-200/70 p-5 dark:border-slate-800">
                <h2 className={`font-bold ${headingText}`}>
                  Riwayat Penukaran Promo
                </h2>
                <p className={`mt-1 text-xs ${mutedSoft}`}>
                  Menampilkan maksimal 500 data penukaran terbaru.
                </p>
              </div>

              {filteredRedemptions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Users className={emptyIcon} />
                  <p className={`font-semibold ${headingText}`}>
                    Belum ada riwayat penukaran
                  </p>
                  <p className={`mt-1 text-sm ${mutedSoft}`}>
                    Data penggunaan promo akan muncul di sini.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[800px] text-left text-sm">
                    <thead className={tableHead}>
                      <tr>
                        <th className="px-5 py-4">Kode Promo</th>
                        <th className="px-5 py-4">ID Siswa</th>
                        <th className="px-5 py-4">Invoice</th>
                        <th className="px-5 py-4">Diskon</th>
                        <th className="px-5 py-4">Tanggal</th>
                        <th className="px-5 py-4">Status</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                      {filteredRedemptions.map((item) => {
                        const promo = promos.find(
                          (p) => p.id === item.promo_code_id
                        );

                        return (
                          <tr key={item.id} className={tableRow}>
                            <td
                              className={`px-5 py-4 font-bold ${headingText}`}
                            >
                              {promo?.code || "Promo tidak ditemukan"}
                            </td>

                            <td className="px-5 py-4">
                              <span
                                className={`font-mono text-xs ${mutedSoft}`}
                              >
                                {item.user_id}
                              </span>
                            </td>

                            <td className={`px-5 py-4 ${headingText}`}>
                              {item.invoice_number || "-"}
                            </td>

                            <td className="px-5 py-4 font-semibold text-teal-700 dark:text-emerald-300">
                              {formatCurrency(Number(item.discount_amount))}
                            </td>

                            <td className={`px-5 py-4 ${mutedSoft}`}>
                              {new Date(item.created_at).toLocaleString("id-ID")}
                            </td>

                            <td className="px-5 py-4">
                              <StatusBadge status={item.status} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ====================================== */}
      {/* CAMPAIGN MODAL */}
      {/* ====================================== */}

      {campaignModal && (
        <Modal
          title={editingCampaign ? "Edit Campaign" : "Buat Campaign Baru"}
          description="Atur nama, deskripsi, dan periode campaign promo."
          onClose={() => setCampaignModal(false)}
        >
          <form onSubmit={saveCampaign} className="space-y-5">
            <FormField label="Nama Campaign">
              <input
                required
                maxLength={100}
                value={campaignForm.name}
                onChange={(event) =>
                  setCampaignForm({
                    ...campaignForm,
                    name: event.target.value,
                  })
                }
                placeholder="Contoh: Promo Kemerdekaan"
                className={inputClass}
              />
            </FormField>

            <FormField label="Deskripsi">
              <textarea
                rows={3}
                maxLength={500}
                value={campaignForm.description}
                onChange={(event) =>
                  setCampaignForm({
                    ...campaignForm,
                    description: event.target.value,
                  })
                }
                placeholder="Deskripsi singkat campaign..."
                className={inputClass}
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Tanggal Mulai">
                <input
                  type="datetime-local"
                  value={campaignForm.starts_at}
                  onChange={(event) =>
                    setCampaignForm({
                      ...campaignForm,
                      starts_at: event.target.value,
                    })
                  }
                  className={inputClass}
                />
              </FormField>

              <FormField label="Tanggal Selesai">
                <input
                  type="datetime-local"
                  value={campaignForm.ends_at}
                  onChange={(event) =>
                    setCampaignForm({
                      ...campaignForm,
                      ends_at: event.target.value,
                    })
                  }
                  className={inputClass}
                />
              </FormField>
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/70 to-transparent p-4 dark:border-emerald-900/50 dark:from-emerald-950/30">
              <input
                type="checkbox"
                checked={campaignForm.is_active}
                onChange={(event) =>
                  setCampaignForm({
                    ...campaignForm,
                    is_active: event.target.checked,
                  })
                }
                className="h-4 w-4 accent-teal-600"
              />

              <div>
                <p className={`text-sm font-semibold ${headingText}`}>
                  Campaign Aktif
                </p>
                <p className={`text-xs ${mutedSoft}`}>
                  Campaign dapat digunakan sesuai periode yang ditentukan.
                </p>
              </div>
            </label>

            <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCampaignModal(false)}
                className={`${buttonClass} ${outlineButton}`}
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={saving}
                className={`${buttonClass} ${primaryButton}`}
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingCampaign ? "Simpan Perubahan" : "Buat Campaign"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ====================================== */}
      {/* PROMO MODAL */}
      {/* ====================================== */}

      {promoModal && (
        <Modal
          title={editingPromo ? "Edit Kode Promo" : "Buat Kode Promo"}
          description="Atur diskon, kuota, target pengguna, dan masa berlaku."
          onClose={() => setPromoModal(false)}
        >
          <form onSubmit={savePromo} className="space-y-5">
            <FormField
              label="Kode Promo"
              description="Kode akan otomatis diubah menjadi huruf kapital."
            >
              <input
                required
                maxLength={40}
                value={promoForm.code}
                onChange={(event) =>
                  setPromoForm({
                    ...promoForm,
                    code: event.target.value.toUpperCase().replace(/\s/g, ""),
                  })
                }
                placeholder="Contoh: GRADEUP20"
                className={`${inputClass} font-mono font-bold tracking-wider`}
              />
            </FormField>

            <FormField label="Campaign">
              <select
                value={promoForm.campaign_id}
                onChange={(event) =>
                  setPromoForm({
                    ...promoForm,
                    campaign_id: event.target.value,
                  })
                }
                className={inputClass}
              >
                <option value="">Tanpa Campaign</option>

                {campaigns.map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaign.name}
                  </option>
                ))}
              </select>
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Jenis Diskon">
                <select
                  value={promoForm.discount_type}
                  onChange={(event) =>
                    setPromoForm({
                      ...promoForm,
                      discount_type: event.target.value as DiscountType,
                    })
                  }
                  className={inputClass}
                >
                  <option value="percent">Persentase (%)</option>
                  <option value="fixed">Nominal Tetap (Rp)</option>
                </select>
              </FormField>

              <FormField label="Nilai Diskon">
                <input
                  required
                  type="number"
                  min="0.01"
                  step="any"
                  value={promoForm.discount_value}
                  onChange={(event) =>
                    setPromoForm({
                      ...promoForm,
                      discount_value: event.target.value,
                    })
                  }
                  placeholder={
                    promoForm.discount_type === "percent" ? "20" : "10000"
                  }
                  className={inputClass}
                />
              </FormField>
            </div>

            {promoForm.discount_type === "percent" && (
              <FormField
                label="Maksimal Potongan (Rp)"
                description="Kosongkan jika tidak ada batas nominal diskon."
              >
                <input
                  type="number"
                  min="1"
                  value={promoForm.max_discount_amount}
                  onChange={(event) =>
                    setPromoForm({
                      ...promoForm,
                      max_discount_amount: event.target.value,
                    })
                  }
                  placeholder="Contoh: 20000"
                  className={inputClass}
                />
              </FormField>
            )}

            <FormField label="Minimum Transaksi (Rp)">
              <input
                required
                type="number"
                min="0"
                value={promoForm.min_transaction_amount}
                onChange={(event) =>
                  setPromoForm({
                    ...promoForm,
                    min_transaction_amount: event.target.value,
                  })
                }
                className={inputClass}
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Maksimal Total Penggunaan"
                description="Kosongkan jika tidak dibatasi."
              >
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={promoForm.max_uses}
                  onChange={(event) =>
                    setPromoForm({
                      ...promoForm,
                      max_uses: event.target.value,
                    })
                  }
                  placeholder="Tidak terbatas"
                  className={inputClass}
                />
              </FormField>

              <FormField label="Maksimal per Siswa">
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  value={promoForm.max_uses_per_user}
                  onChange={(event) =>
                    setPromoForm({
                      ...promoForm,
                      max_uses_per_user: event.target.value,
                    })
                  }
                  className={inputClass}
                />
              </FormField>
            </div>

            <FormField
              label="ID Pengguna Khusus (Opsional)"
              description="Kosongkan untuk promo umum. Jika diisi, kode hanya ditujukan kepada siswa dengan ID tersebut."
            >
              <input
                value={promoForm.assigned_user_id}
                onChange={(event) =>
                  setPromoForm({
                    ...promoForm,
                    assigned_user_id: event.target.value.trim(),
                  })
                }
                placeholder="UUID user dari tabel profiles"
                className={`${inputClass} font-mono text-xs`}
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Mulai Berlaku">
                <input
                  type="datetime-local"
                  value={promoForm.starts_at}
                  onChange={(event) =>
                    setPromoForm({
                      ...promoForm,
                      starts_at: event.target.value,
                    })
                  }
                  className={inputClass}
                />
              </FormField>

              <FormField label="Berakhir">
                <input
                  type="datetime-local"
                  value={promoForm.ends_at}
                  onChange={(event) =>
                    setPromoForm({
                      ...promoForm,
                      ends_at: event.target.value,
                    })
                  }
                  className={inputClass}
                />
              </FormField>
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/70 to-transparent p-4 dark:border-emerald-900/50 dark:from-emerald-950/30">
              <input
                type="checkbox"
                checked={promoForm.is_active}
                onChange={(event) =>
                  setPromoForm({
                    ...promoForm,
                    is_active: event.target.checked,
                  })
                }
                className="h-4 w-4 accent-teal-600"
              />

              <div>
                <p className={`text-sm font-semibold ${headingText}`}>
                  Aktifkan Kode Promo
                </p>
                <p className={`text-xs ${mutedSoft}`}>
                  Kode dapat digunakan sesuai periode dan ketentuan.
                </p>
              </div>
            </label>

            <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPromoModal(false)}
                className={`${buttonClass} ${outlineButton}`}
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={saving}
                className={`${buttonClass} ${primaryButton}`}
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingPromo ? "Simpan Perubahan" : "Buat Kode Promo"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ====================================== */}
      {/* BONUS MODAL */}
      {/* ====================================== */}

      {bonusModal && (
        <Modal
          title={editingBonus ? "Edit Kode Bonus" : "Buat Kode Bonus"}
          description="Atur durasi Premium, kuota penukaran, dan masa berlaku. Siswa menukar kode ini tanpa pembayaran."
          onClose={() => setBonusModal(false)}
        >
          <form onSubmit={saveBonus} className="space-y-5">
            <FormField
              label="Kode Bonus"
              description="Kode akan otomatis diubah menjadi huruf kapital. Jangan samakan dengan kode promo diskon."
            >
              <input
                required
                maxLength={40}
                value={bonusForm.code}
                onChange={(event) =>
                  setBonusForm({
                    ...bonusForm,
                    code: event.target.value.toUpperCase().replace(/\s/g, ""),
                  })
                }
                placeholder="Contoh: BUKUGRADEUP"
                className={`${inputClass} font-mono font-bold tracking-wider`}
              />
            </FormField>

            <FormField
              label="Keterangan (Opsional)"
              description="Hanya untuk admin, misalnya sumber kode ini."
            >
              <input
                maxLength={200}
                value={bonusForm.description}
                onChange={(event) =>
                  setBonusForm({
                    ...bonusForm,
                    description: event.target.value,
                  })
                }
                placeholder="Contoh: Bonus pembeli buku di Lynk.id"
                className={inputClass}
              />
            </FormField>

            <FormField
              label="Durasi Premium (hari)"
              description="Premium siswa bertambah sejumlah hari ini setiap penukaran. Contoh: 30 untuk 1 bulan."
            >
              <input
                required
                type="number"
                min="1"
                max="3650"
                step="1"
                value={bonusForm.premium_days}
                onChange={(event) =>
                  setBonusForm({
                    ...bonusForm,
                    premium_days: event.target.value,
                  })
                }
                placeholder="30"
                className={inputClass}
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Kuota Total Penukaran"
                description="Kosongkan jika tidak dibatasi."
              >
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={bonusForm.max_uses}
                  onChange={(event) =>
                    setBonusForm({
                      ...bonusForm,
                      max_uses: event.target.value,
                    })
                  }
                  placeholder="Tidak terbatas"
                  className={inputClass}
                />
              </FormField>

              <FormField label="Maksimal per Siswa">
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  value={bonusForm.max_uses_per_user}
                  onChange={(event) =>
                    setBonusForm({
                      ...bonusForm,
                      max_uses_per_user: event.target.value,
                    })
                  }
                  className={inputClass}
                />
              </FormField>
            </div>

            <FormField
              label="ID Pengguna Khusus (Opsional)"
              description="Kosongkan untuk kode umum. Jika diisi, kode hanya bisa ditukar siswa dengan ID tersebut."
            >
              <input
                value={bonusForm.assigned_user_id}
                onChange={(event) =>
                  setBonusForm({
                    ...bonusForm,
                    assigned_user_id: event.target.value.trim(),
                  })
                }
                placeholder="UUID user dari tabel profiles"
                className={`${inputClass} font-mono text-xs`}
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Mulai Berlaku">
                <input
                  type="datetime-local"
                  value={bonusForm.starts_at}
                  onChange={(event) =>
                    setBonusForm({
                      ...bonusForm,
                      starts_at: event.target.value,
                    })
                  }
                  className={inputClass}
                />
              </FormField>

              <FormField label="Berakhir">
                <input
                  type="datetime-local"
                  value={bonusForm.ends_at}
                  onChange={(event) =>
                    setBonusForm({
                      ...bonusForm,
                      ends_at: event.target.value,
                    })
                  }
                  className={inputClass}
                />
              </FormField>
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/70 to-transparent p-4 dark:border-emerald-900/50 dark:from-emerald-950/30">
              <input
                type="checkbox"
                checked={bonusForm.is_active}
                onChange={(event) =>
                  setBonusForm({
                    ...bonusForm,
                    is_active: event.target.checked,
                  })
                }
                className="h-4 w-4 accent-teal-600"
              />

              <div>
                <p className={`text-sm font-semibold ${headingText}`}>
                  Aktifkan Kode Bonus
                </p>
                <p className={`text-xs ${mutedSoft}`}>
                  Kode dapat ditukar sesuai periode dan ketentuan.
                </p>
              </div>
            </label>

            <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setBonusModal(false)}
                className={`${buttonClass} ${outlineButton}`}
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={saving}
                className={`${buttonClass} ${primaryButton}`}
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingBonus ? "Simpan Perubahan" : "Buat Kode Bonus"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* KONFIRMASI HAPUS PERMANEN */}
      {deleteTarget && (
        <Modal
          title={
            deleteTarget.kind === "code"
              ? "Hapus Kode Promo?"
              : deleteTarget.kind === "bonus"
                ? "Hapus Kode Bonus?"
                : "Hapus Kampanye Promo?"
          }
          description="Penghapusan permanen hanya untuk yang belum pernah ditukar siswa."
          onClose={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div className="space-y-4">
            <p className={`text-sm ${headingText}`}>{deleteTarget.detail}</p>

            <p className={`text-sm ${mutedSoft}`}>
              Bila ternyata sudah pernah dipakai, server akan menolak
              penghapusan agar riwayat transaksi tetap utuh — gunakan
              tombol Nonaktifkan untuk menghentikan pemakaiannya.
            </p>

            <div className="flex justify-end gap-2 border-t border-slate-200/70 pt-4 dark:border-slate-800">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className={`${buttonClass} ${outlineButton}`}
              >
                Batal
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className={`${buttonClass} bg-red-600 font-bold text-white shadow-md shadow-red-600/20 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-400`}
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                <Trash2 className="h-4 w-4" />
                Hapus Permanen
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// Ikon untuk tab riwayat penukaran.
function HistoryIcon(props: React.ComponentProps<"svg">) {
  return <Clock {...props} />;
}
