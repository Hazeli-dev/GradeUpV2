import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  Crown,
  Plus,
  Pencil,
  RefreshCw,
  Loader2,
  Search,
  CheckCircle2,
  XCircle,
  CalendarDays,
  AlertTriangle,
  X,
  Package,
  Power,
  Filter,
  Clock3,
  CircleDollarSign,
  ArrowUpDown,
  MoreHorizontal,
  ListFilter,
  ShieldCheck,
  Layers3,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

import { PageHeader } from "@/components/shared/page-header";
import {
  EmptyState,
  ErrorState,
  CardGridSkeleton,
} from "@/components/shared/states";

import { supabase } from "@/lib/supabase";
import { discountPercent } from "@/utils/pricing";

interface PremiumPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price: number | null;
  compare_at_price: number | null;
  promo_label: string | null;
  duration_months: number;
  features: string[];
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface PlanDraft {
  id?: string;
  code: string;
  name: string;
  description: string;
  price: string;
  compare_at_price: string;
  promo_label: string;
  duration_months: number;
  features: string;
  is_active: boolean;
  sort_order: number;
}

type StatusFilter = "all" | "active" | "inactive";
type SortOption = "position" | "name" | "price-low" | "price-high";

const DURATION_OPTIONS = [1, 3, 6, 12];

const formatRupiah = (value: number | null) => {
  if (value === null) return "Belum ditentukan";

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
};

const formatDuration = (months: number) =>
  months === 1 ? "1 Bulan" : `${months} Bulan`;

const formatDate = (value: string) => {
  if (!value) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
};

const getErrorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Terjadi kesalahan. Silakan coba kembali.";

const createCode = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const emptyDraft = (): PlanDraft => ({
  code: "",
  name: "",
  description: "",
  price: "",
  compare_at_price: "",
  promo_label: "",
  duration_months: 1,
  features: "",
  is_active: false,
  sort_order: 0,
});

/* ------------------------------------------------------------------ */
/* Dekorasi visual (murni tampilan, tidak interaktif)                  */
/* ------------------------------------------------------------------ */

const patternLine =
  "[--gu-line:rgba(15,118,110,0.10)] dark:[--gu-line:rgba(52,211,153,0.09)]";

const panelSurface =
  "border border-emerald-200/70 bg-card/90 shadow-[0_16px_44px_-28px_rgba(15,118,110,0.4)] backdrop-blur-sm dark:border-emerald-900/40";

const selectField =
  "h-10 w-full appearance-none rounded-md border border-input bg-background pl-9 pr-8 text-xs font-medium outline-none transition-colors focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";

function PlansStyles() {
  return (
    <style>{`
      @keyframes gu-drift {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(22px, -16px, 0) scale(1.07); }
      }
      @keyframes gu-drift-rev {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(-20px, 14px, 0) scale(1.06); }
      }
      @keyframes gu-reveal {
        from { opacity: 0; transform: translate3d(0, 12px, 0); }
        to { opacity: 1; transform: translate3d(0, 0, 0); }
      }
      .gu-drift { animation: gu-drift 20s ease-in-out infinite; }
      .gu-drift-rev { animation: gu-drift-rev 24s ease-in-out infinite; }
      .gu-reveal { animation: gu-reveal 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }

      .gu-grid {
        background-image:
          linear-gradient(to right, var(--gu-line) 1px, transparent 1px),
          linear-gradient(to bottom, var(--gu-line) 1px, transparent 1px);
        background-size: 40px 40px;
        -webkit-mask-image: radial-gradient(ellipse 80% 70% at 50% 0%, #000 20%, transparent 100%);
        mask-image: radial-gradient(ellipse 80% 70% at 50% 0%, #000 20%, transparent 100%);
      }

      @media (prefers-reduced-motion: reduce) {
        .gu-drift, .gu-drift-rev, .gu-reveal {
          animation: none !important;
        }
      }
    `}</style>
  );
}

function DecorLayer({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      {children}
    </div>
  );
}

export default function AdminPremiumPlansPage() {
  const [items, setItems] = useState<PremiumPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("position");
  const [validation, setValidation] = useState<Record<string, string>>({});

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { data, error } = await supabase
        .from("premium_plans")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("duration_months", { ascending: true });

      if (error) throw error;

      const mapped = (data ?? []).map((item) => ({
        ...item,
        features: Array.isArray(item.features) ? item.features : [],
      })) as PremiumPlan[];

      setItems(mapped);
    } catch (fetchError) {
      console.error("Fetch premium plans error:", fetchError);
      setError(getErrorMessage(fetchError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const activePlans = useMemo(
    () => items.filter((item) => item.is_active).length,
    [items]
  );

  const inactivePlans = items.length - activePlans;

  const averagePrice = useMemo(() => {
    const pricedPlans = items.filter(
      (item) => item.price !== null && item.price > 0
    );

    if (!pricedPlans.length) return 0;

    return (
      pricedPlans.reduce((sum, item) => sum + (item.price ?? 0), 0) /
      pricedPlans.length
    );
  }, [items]);

  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    const result = items.filter((item) => {
      const matchesSearch =
        !keyword ||
        [item.name, item.code, item.description ?? ""].some((value) =>
          value.toLowerCase().includes(keyword)
        );

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && item.is_active) ||
        (statusFilter === "inactive" && !item.is_active);

      return matchesSearch && matchesStatus;
    });

    return [...result].sort((a, b) => {
      switch (sortBy) {
        case "name":
          return a.name.localeCompare(b.name);
        case "price-low":
          return (a.price ?? 0) - (b.price ?? 0);
        case "price-high":
          return (b.price ?? 0) - (a.price ?? 0);
        default:
          return (
            a.sort_order - b.sort_order ||
            a.duration_months - b.duration_months
          );
      }
    });
  }, [items, search, statusFilter, sortBy]);

  const openCreate = () => {
    setValidation({});
    setDraft(emptyDraft());
  };

  const openEdit = (item: PremiumPlan) => {
    setValidation({});

    setDraft({
      id: item.id,
      code: item.code,
      name: item.name,
      description: item.description ?? "",
      price: item.price === null ? "" : String(item.price),
      compare_at_price:
        item.compare_at_price === null
          ? ""
          : String(item.compare_at_price),
      promo_label: item.promo_label ?? "",
      duration_months: item.duration_months,
      features: item.features.join("\n"),
      is_active: item.is_active,
      sort_order: item.sort_order,
    });
  };

  const updateDraft = (changes: Partial<PlanDraft>) => {
    setDraft((current) =>
      current ? { ...current, ...changes } : current
    );
  };

  const save = async () => {
    if (!draft || saving) return;

    const errors: Record<string, string> = {};

    const name = draft.name.trim();
    const code = createCode(draft.code || name);
    const rawPrice = draft.price.trim();
    const parsedPrice = rawPrice === "" ? null : Number(rawPrice);
    const rawCompareAtPrice = draft.compare_at_price.trim();
    const parsedCompareAtPrice =
      rawCompareAtPrice === "" ? null : Number(rawCompareAtPrice);
    const promoLabel = draft.promo_label.trim();

    if (!name) {
      errors.name = "Nama paket wajib diisi.";
    }

    if (!code) {
      errors.code = "Kode paket tidak valid.";
    }

    if (
      parsedPrice !== null &&
      (!Number.isFinite(parsedPrice) || parsedPrice < 0)
    ) {
      errors.price = "Masukkan harga yang valid.";
    }

    if (
      draft.is_active &&
      (parsedPrice === null || parsedPrice <= 0)
    ) {
      errors.price = "Paket aktif wajib memiliki harga lebih dari Rp0.";
    }

    if (
      parsedCompareAtPrice !== null &&
      (!Number.isFinite(parsedCompareAtPrice) ||
        parsedCompareAtPrice <= 0)
    ) {
      errors.compare_at_price =
        "Harga coret harus berupa angka lebih dari Rp0, atau kosongkan.";
    } else if (
      parsedCompareAtPrice !== null &&
      (parsedPrice === null || parsedCompareAtPrice <= parsedPrice)
    ) {
      errors.compare_at_price =
        "Harga coret harus lebih besar dari harga jual. Contoh: harga jual Rp10.000, harga coret Rp15.000.";
    }

    if (promoLabel.length > 40) {
      errors.promo_label = "Label promo maksimal 40 karakter.";
    }

    if (
      items.some(
        (item) =>
          item.code.toLowerCase() === code.toLowerCase() &&
          item.id !== draft.id
      )
    ) {
      errors.code = "Kode paket sudah digunakan.";
    }

    if (!DURATION_OPTIONS.includes(draft.duration_months)) {
      errors.duration_months = "Durasi paket tidak valid.";
    }

    if (
      !Number.isFinite(Number(draft.sort_order)) ||
      Number(draft.sort_order) < 0
    ) {
      errors.sort_order = "Urutan tampilan tidak valid.";
    }

    setValidation(errors);

    if (Object.keys(errors).length > 0) return;

    const features = draft.features
      .split("\n")
      .map((feature) => feature.trim())
      .filter(Boolean);

    const payload = {
      code,
      name,
      description: draft.description.trim() || null,
      price: parsedPrice,
      compare_at_price: parsedCompareAtPrice,
      promo_label: promoLabel || null,
      duration_months: draft.duration_months,
      features,
      is_active: draft.is_active,
      sort_order: Number(draft.sort_order) || 0,
      updated_at: new Date().toISOString(),
    };

    setSaving(true);

    try {
      if (draft.id) {
        const { error } = await supabase
          .from("premium_plans")
          .update(payload)
          .eq("id", draft.id);

        if (error) throw error;

        toast.success("Paket Premium berhasil diperbarui.");
      } else {
        const { error } = await supabase
          .from("premium_plans")
          .insert([payload]);

        if (error) throw error;

        toast.success("Paket Premium berhasil ditambahkan.");
      }

      setDraft(null);
      setValidation({});
      await fetchData();
    } catch (saveError) {
      console.error("Save premium plan error:", saveError);
      toast.error(`Gagal menyimpan paket: ${getErrorMessage(saveError)}`);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (item: PremiumPlan) => {
    if (togglingId) return;

    if (!item.is_active && (!item.price || item.price <= 0)) {
      toast.error("Tentukan harga paket sebelum mengaktifkannya.");
      return;
    }

    const newStatus = !item.is_active;
    setTogglingId(item.id);

    try {
      const { error } = await supabase
        .from("premium_plans")
        .update({
          is_active: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id);

      if (error) throw error;

      toast.success(
        newStatus
          ? "Paket berhasil diaktifkan."
          : "Paket berhasil dinonaktifkan."
      );

      await fetchData();
    } catch (toggleError) {
      console.error("Toggle premium plan error:", toggleError);
      toast.error(
        `Gagal mengubah status: ${getErrorMessage(toggleError)}`
      );
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="relative isolate min-w-0 space-y-6 pb-10">
      <PlansStyles />

      <DecorLayer>
        <div className={`gu-grid absolute inset-0 ${patternLine}`} />
        <div className="gu-drift absolute -right-24 -top-24 h-80 w-80 rounded-full bg-emerald-300/30 blur-3xl dark:bg-emerald-600/10" />
        <div className="gu-drift-rev absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-teal-300/25 blur-3xl dark:bg-teal-600/10" />
      </DecorLayer>

      {/* HEADER */}
      <div className="gu-reveal relative overflow-hidden rounded-3xl border border-emerald-200/70 bg-gradient-to-br from-emerald-100/80 via-white/70 to-teal-100/70 p-5 shadow-[0_20px_50px_-30px_rgba(15,118,110,0.45)] backdrop-blur-sm dark:border-emerald-900/40 dark:from-emerald-950/60 dark:via-slate-900/60 dark:to-teal-950/50 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-400/30 blur-3xl dark:bg-emerald-500/15" />
          <div className="absolute -bottom-24 left-1/3 h-52 w-52 rounded-full bg-teal-400/20 blur-3xl dark:bg-teal-500/10" />
          <div className="absolute -right-10 top-6 h-40 w-40 rounded-full border border-emerald-400/30 dark:border-emerald-400/10" />
          <div className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent dark:via-emerald-500/30" />
        </div>

        <div className="relative">
          <PageHeader
            title="Manajemen Paket Premium"
            description="Kelola produk langganan, harga, durasi, dan ketersediaan paket GradeUp."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => void fetchData()}
                  disabled={loading}
                  className="h-9 gap-2 bg-background/70 backdrop-blur"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                  />
                  <span className="hidden sm:inline">Muat Ulang</span>
                  <span className="sm:hidden">Refresh</span>
                </Button>

                <Button
                  onClick={openCreate}
                  className="h-9 gap-2 shadow-lg shadow-emerald-700/20"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Paket
                </Button>
              </div>
            }
          />
        </div>
      </div>

      {/* PAGE INTRO */}
      <Card className={`overflow-hidden ${panelSurface}`}>
        <CardContent className="relative flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-emerald-400/20 blur-3xl dark:bg-emerald-500/10" />
          <div className="pointer-events-none absolute -bottom-20 left-1/4 h-40 w-40 rounded-full bg-teal-400/15 blur-3xl dark:bg-teal-500/10" />

          <div className="relative flex min-w-0 items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-700/25">
              <Crown className="h-6 w-6" />
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold tracking-tight">
                  Pengelolaan Produk Langganan
                </h2>
                <Badge
                  variant="outline"
                  className="border-emerald-300/70 text-[10px] text-emerald-700 dark:border-emerald-800 dark:text-emerald-300"
                >
                  ADMIN CONTROL
                </Badge>
              </div>

              <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Semua konfigurasi paket Premium dikelola dari satu tempat.
                Paket yang dinonaktifkan tetap tersimpan agar riwayat
                transaksi dapat ditelusuri.
              </p>
            </div>
          </div>

          <div className="relative flex shrink-0 items-center gap-2 rounded-lg border border-emerald-200/70 bg-background/70 px-3 py-2 backdrop-blur dark:border-emerald-900/40">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <div>
              <p className="text-[10px] font-medium text-muted-foreground">
                Akses pengelolaan
              </p>
              <p className="text-xs font-semibold">Admin</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* SUMMARY */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className={`group relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${panelSurface}`}>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 -right-12 h-32 w-32 rounded-full bg-emerald-400/20 blur-3xl dark:bg-emerald-500/10"
          />
          <CardContent className="relative flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Layers3 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Total paket</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums">
                {loading ? "—" : items.length}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={`group relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${panelSurface}`}>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 -right-12 h-32 w-32 rounded-full bg-emerald-400/25 blur-3xl dark:bg-emerald-500/10"
          />
          <CardContent className="relative flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Paket aktif</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums">
                {loading ? "—" : activePlans}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={`group relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${panelSurface}`}>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 -right-12 h-32 w-32 rounded-full bg-amber-400/20 blur-3xl dark:bg-amber-500/10"
          />
          <CardContent className="relative flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
              <XCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Paket nonaktif</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums">
                {loading ? "—" : inactivePlans}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={`group relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${panelSurface}`}>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 -right-12 h-32 w-32 rounded-full bg-blue-400/20 blur-3xl dark:bg-blue-500/10"
          />
          <CardContent className="relative flex items-center gap-3 p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
              <CircleDollarSign className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                Rata-rata harga paket
              </p>
              <p className="mt-0.5 truncate text-xl font-bold tabular-nums">
                {loading ? "—" : formatRupiah(averagePrice)}
              </p>
              <p className="text-[10px] text-muted-foreground">
                Berdasarkan paket dengan harga terisi
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* TABLE SECTION */}
      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-base font-bold tracking-tight">
              Daftar Paket Langganan
            </h3>
            <p className="text-xs text-muted-foreground">
              Data paket yang tersimpan di database GradeUp.
            </p>
          </div>

          {!loading && !error && (
            <span className="rounded-full border border-emerald-200/70 bg-background/70 px-3 py-1 text-xs text-muted-foreground backdrop-blur dark:border-emerald-900/40">
              {filteredItems.length} dari {items.length} paket
            </span>
          )}
        </div>

        {/* FILTER TOOLBAR */}
        <Card className={panelSurface}>
          <CardContent className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama paket, kode, atau deskripsi..."
                className="h-10 pl-9 pr-9"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex">
              <div className="relative">
                <ListFilter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <select
                  aria-label="Filter status paket"
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as StatusFilter)
                  }
                  className={`${selectField} sm:w-36`}
                >
                  <option value="all">Semua Status</option>
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              </div>

              <div className="relative">
                <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <select
                  aria-label="Urutkan paket"
                  value={sortBy}
                  onChange={(event) =>
                    setSortBy(event.target.value as SortOption)
                  }
                  className={`${selectField} sm:w-40`}
                >
                  <option value="position">Urutan tampilan</option>
                  <option value="name">Nama paket</option>
                  <option value="price-low">Harga terendah</option>
                  <option value="price-high">Harga tertinggi</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              </div>
            </div>
          </CardContent>
        </Card>

        {loading ? (
          <CardGridSkeleton count={3} />
        ) : error ? (
          <ErrorState
            message={error}
            onRetry={() => void fetchData()}
          />
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-emerald-300/70 bg-card/60 px-4 py-10 backdrop-blur-sm dark:border-emerald-800/50">
            <EmptyState
              title="Belum ada paket Premium"
              description="Tambahkan paket pertama untuk mulai mengelola langganan GradeUp."
              action={
                <Button onClick={openCreate} className="gap-2">
                  <Plus className="h-4 w-4" />
                  Tambah Paket
                </Button>
              }
            />
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-emerald-300/70 bg-card/60 px-4 py-10 backdrop-blur-sm dark:border-emerald-800/50">
            <EmptyState
              title="Data tidak ditemukan"
              description="Tidak ada paket yang sesuai dengan pencarian atau filter."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                    setSortBy("position");
                  }}
                >
                  Reset Filter
                </Button>
              }
            />
          </div>
        ) : (
          <Card className={`overflow-hidden ${panelSurface}`}>
            {/* TABLE HEADER */}
            <div className="flex flex-col gap-1 border-b border-emerald-100 bg-gradient-to-r from-emerald-50/80 via-transparent to-teal-50/60 px-4 py-3 dark:border-emerald-900/30 dark:from-emerald-950/30 dark:to-teal-950/20 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-950">
                  <Package className="h-4 w-4 text-emerald-600" />
                </span>
                <p className="text-sm font-semibold">Data Paket Premium</p>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Terakhir diperbarui berdasarkan data database
              </p>
            </div>

            {/* DESKTOP TABLE */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[850px] text-left">
                <thead>
                  <tr className="border-b border-emerald-100 bg-emerald-50/60 dark:border-emerald-900/30 dark:bg-emerald-950/20">
                    <th className="w-12 px-5 py-3 text-center text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      No.
                    </th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Informasi Paket
                    </th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Harga
                    </th>
                    <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Durasi
                    </th>
                    <th className="px-4 py-3 text-center text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Fasilitas
                    </th>
                    <th className="px-4 py-3 text-center text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Status
                    </th>
                    <th className="px-5 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Tindakan
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-emerald-100/80 dark:divide-emerald-900/25">
                  {filteredItems.map((item, index) => (
                    <tr
                      key={item.id}
                      className="group transition-colors hover:bg-emerald-50/70 dark:hover:bg-emerald-950/25"
                    >
                      <td className="px-5 py-4 text-center text-xs tabular-nums text-muted-foreground">
                        {index + 1}
                      </td>

                      <td className="max-w-[260px] px-4 py-4">
                        <div className="flex items-start gap-3">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                              item.is_active
                                ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-700/20"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            <Crown className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">
                              {item.name}
                            </p>
                            <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                              {item.code}
                            </p>
                            {item.description && (
                              <p className="mt-1 line-clamp-1 text-[11px] text-muted-foreground">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <p className="whitespace-nowrap text-sm font-bold tabular-nums">
                          {formatRupiah(item.price)}
                        </p>
                        {item.price !== null &&
                          discountPercent(
                            item.price,
                            item.compare_at_price
                          ) !== null && (
                            <p className="mt-0.5 whitespace-nowrap text-[11px] text-muted-foreground">
                              <span className="line-through">
                                {formatRupiah(item.compare_at_price)}
                              </span>{" "}
                              <span className="font-bold text-emerald-600">
                                Hemat{" "}
                                {discountPercent(
                                  item.price,
                                  item.compare_at_price
                                )}
                                %
                              </span>
                            </p>
                          )}
                        {item.promo_label?.trim() && (
                          <p className="mt-0.5 text-[11px] font-semibold text-amber-600">
                            {item.promo_label.trim()}
                          </p>
                        )}
                        {item.price === null && (
                          <span className="text-[10px] text-amber-600">
                            Perlu ditentukan
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium">
                          <CalendarDays className="h-3.5 w-3.5 text-emerald-600/70" />
                          {formatDuration(item.duration_months)}
                        </div>
                      </td>

                      <td className="px-4 py-4 text-center">
                        <Badge
                          variant="outline"
                          className="border-emerald-200 bg-emerald-50/60 font-medium dark:border-emerald-900/60 dark:bg-emerald-950/30"
                        >
                          {item.features.length} fasilitas
                        </Badge>
                      </td>

                      <td className="px-4 py-4 text-center">
                        <Badge
                          variant={item.is_active ? "success" : "outline"}
                          className="gap-1"
                        >
                          {item.is_active ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {item.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 gap-1.5 bg-background/70 hover:border-emerald-400/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                            onClick={() => openEdit(item)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>

                          <Button
                            size="sm"
                            variant={item.is_active ? "ghost" : "soft"}
                            disabled={togglingId !== null}
                            className={
                              item.is_active
                                ? "h-8 gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                : "h-8 gap-1.5"
                            }
                            onClick={() => void toggleActive(item)}
                          >
                            {togglingId === item.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Power className="h-3.5 w-3.5" />
                            )}
                            {item.is_active ? "Nonaktifkan" : "Aktifkan"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* MOBILE LIST */}
            <div className="divide-y divide-emerald-100/80 dark:divide-emerald-900/25 md:hidden">
              {filteredItems.map((item, index) => (
                <div key={item.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-700/20">
                        <Crown className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {item.code}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={item.is_active ? "success" : "outline"}
                    >
                      {item.is_active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-emerald-100 bg-emerald-50/50 p-3 dark:border-emerald-900/30 dark:bg-emerald-950/20">
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        Harga
                      </p>
                      <p className="mt-1 text-sm font-bold">
                        {formatRupiah(item.price)}
                      </p>
                      {item.price !== null &&
                        discountPercent(
                          item.price,
                          item.compare_at_price
                        ) !== null && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            <span className="line-through">
                              {formatRupiah(item.compare_at_price)}
                            </span>{" "}
                            <span className="font-bold text-emerald-600">
                              Hemat{" "}
                              {discountPercent(
                                item.price,
                                item.compare_at_price
                              )}
                              %
                            </span>
                          </p>
                        )}
                      {item.promo_label?.trim() && (
                        <p className="mt-0.5 text-[11px] font-semibold text-amber-600">
                          {item.promo_label.trim()}
                        </p>
                      )}
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        Durasi
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {formatDuration(item.duration_months)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        Fasilitas
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {item.features.length} fasilitas
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        Urutan
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {item.sort_order}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 gap-1.5"
                      onClick={() => openEdit(item)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Paket
                    </Button>
                    <Button
                      size="sm"
                      variant={item.is_active ? "ghost" : "soft"}
                      disabled={togglingId !== null}
                      className={
                        item.is_active
                          ? "flex-1 gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          : "flex-1 gap-1.5"
                      }
                      onClick={() => void toggleActive(item)}
                    >
                      {togglingId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Power className="h-3.5 w-3.5" />
                      )}
                      {item.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </Button>
                  </div>

                  <p className="text-right text-[10px] text-muted-foreground">
                    Paket #{index + 1} · Diperbarui{" "}
                    {formatDate(item.updated_at)}
                  </p>
                </div>
              ))}
            </div>

            {/* TABLE FOOTER */}
            <div className="flex flex-col gap-1 border-t border-emerald-100 bg-gradient-to-r from-emerald-50/70 via-transparent to-teal-50/60 px-4 py-3 dark:border-emerald-900/30 dark:from-emerald-950/25 dark:to-teal-950/20 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-[11px] text-muted-foreground">
                Menampilkan {filteredItems.length} paket
              </p>
              <p className="text-[11px] text-muted-foreground">
                Data tersimpan di Supabase
              </p>
            </div>
          </Card>
        )}
      </section>

      {/* FORM DIALOG */}
      <Dialog
        open={!!draft}
        onOpenChange={(open) => {
          if (!open && !saving) {
            setDraft(null);
            setValidation({});
          }
        }}
      >
        <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden border-emerald-200/70 p-0 dark:border-emerald-900/50 sm:max-w-2xl">
          {draft && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500"
              />

              <DialogHeader className="border-b border-emerald-100 px-5 py-4 text-left dark:border-emerald-900/30 sm:px-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-700/20">
                    {draft.id ? (
                      <Pencil className="h-5 w-5" />
                    ) : (
                      <Plus className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <DialogTitle className="text-base font-bold">
                      {draft.id ? "Edit Paket Premium" : "Tambah Paket Premium"}
                    </DialogTitle>
                    <DialogDescription className="mt-1 text-xs">
                      Konfigurasikan detail produk langganan GradeUp.
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
                {/* IDENTITAS */}
                <section className="space-y-3">
                  <div className="flex items-center gap-2 border-b border-emerald-100 pb-2 dark:border-emerald-900/30">
                    <Package className="h-4 w-4 text-emerald-600" />
                    <div>
                      <h4 className="text-sm font-bold">
                        Identitas Paket
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Nama dan kode identifikasi produk.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="plan-name">
                        Nama Paket <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="plan-name"
                        value={draft.name}
                        onChange={(event) =>
                          updateDraft({
                            name: event.target.value,
                            code: draft.id
                              ? draft.code
                              : createCode(event.target.value),
                          })
                        }
                        placeholder="Contoh: Premium Bulanan"
                        maxLength={80}
                        disabled={saving}
                      />
                      {validation.name && (
                        <p className="text-xs text-destructive">
                          {validation.name}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="plan-code">Kode Paket</Label>
                      <Input
                        id="plan-code"
                        value={draft.code}
                        onChange={(event) =>
                          updateDraft({
                            code: createCode(event.target.value),
                          })
                        }
                        placeholder="premium-bulanan"
                        disabled={saving}
                      />
                      {validation.code && (
                        <p className="text-xs text-destructive">
                          {validation.code}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="plan-description">Deskripsi</Label>
                    <Textarea
                      id="plan-description"
                      value={draft.description}
                      onChange={(event) =>
                        updateDraft({ description: event.target.value })
                      }
                      placeholder="Jelaskan manfaat paket ini..."
                      rows={3}
                      maxLength={300}
                      disabled={saving}
                    />
                    <p className="text-right text-[10px] text-muted-foreground">
                      {draft.description.length}/300 karakter
                    </p>
                  </div>
                </section>

                {/* HARGA DAN DURASI */}
                <section className="space-y-3">
                  <div className="flex items-center gap-2 border-b border-emerald-100 pb-2 dark:border-emerald-900/30">
                    <CircleDollarSign className="h-4 w-4 text-emerald-600" />
                    <div>
                      <h4 className="text-sm font-bold">
                        Harga dan Durasi
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Pengaturan biaya dan masa aktif langganan.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="plan-price">
                        Harga Jual (Rupiah){" "}
                        <span className="text-destructive">*</span>
                      </Label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                          Rp
                        </span>
                        <Input
                          id="plan-price"
                          type="number"
                          min="0"
                          step="1000"
                          value={draft.price}
                          onChange={(event) =>
                            updateDraft({ price: event.target.value })
                          }
                          placeholder="49000"
                          className="pl-10"
                          disabled={saving}
                        />
                      </div>
                      {validation.price && (
                        <p className="text-xs text-destructive">
                          {validation.price}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="plan-duration">
                        Durasi Langganan
                      </Label>
                      <select
                        id="plan-duration"
                        value={draft.duration_months}
                        onChange={(event) =>
                          updateDraft({
                            duration_months: Number(event.target.value),
                          })
                        }
                        disabled={saving}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-50"
                      >
                        {DURATION_OPTIONS.map((duration) => (
                          <option key={duration} value={duration}>
                            {formatDuration(duration)}
                          </option>
                        ))}
                      </select>
                      {validation.duration_months && (
                        <p className="text-xs text-destructive">
                          {validation.duration_months}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="plan-compare-at-price">
                        Harga Coret (opsional)
                      </Label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                          Rp
                        </span>
                        <Input
                          id="plan-compare-at-price"
                          type="number"
                          min="0"
                          step="1000"
                          value={draft.compare_at_price}
                          onChange={(event) => {
                            updateDraft({
                              compare_at_price: event.target.value,
                            })
                          }}
                          placeholder="15000"
                          className="pl-10"
                          disabled={saving}
                        />
                      </div>
                      {validation.compare_at_price ? (
                        <p className="text-xs text-destructive">
                          {validation.compare_at_price}
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">
                          Harga normal sebelum promo, ditampilkan
                          dicoret di kartu harga. Harus lebih besar
                          dari harga jual. Kosongkan bila tidak ada
                          promo. Harga yang dibayar siswa tetap harga
                          jual di atas.
                          {(() => {
                            const hemat = discountPercent(
                              Number(draft.price),
                              draft.compare_at_price.trim() === ""
                                ? null
                                : Number(draft.compare_at_price)
                            );
                            return hemat !== null ? (
                              <span className="font-bold text-emerald-600">
                                {" "}
                                Kartu akan menampilkan badge Hemat{" "}
                                {hemat}%.
                              </span>
                            ) : null;
                          })()}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="plan-promo-label">
                        Label Promo (opsional)
                      </Label>
                      <Input
                        id="plan-promo-label"
                        type="text"
                        maxLength={40}
                        value={draft.promo_label}
                        onChange={(event) => {
                          updateDraft({
                            promo_label: event.target.value,
                          })
                        }}
                        placeholder="Promo Pembukaan"
                        disabled={saving}
                      />
                      {validation.promo_label ? (
                        <p className="text-xs text-destructive">
                          {validation.promo_label}
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">
                          Badge kecil di kartu harga, misalnya
                          &quot;Promo Pembukaan&quot;. Maksimal 40
                          karakter. Kosongkan bila tidak perlu.
                        </p>
                      )}
                    </div>
                  </div>
                </section>

                {/* FASILITAS */}
                <section className="space-y-3">
                  <div className="flex items-center gap-2 border-b border-emerald-100 pb-2 dark:border-emerald-900/30">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <div>
                      <h4 className="text-sm font-bold">
                        Fasilitas Paket
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Daftar manfaat yang diterima pelanggan.
                      </p>
                    </div>
                  </div>

                  <Textarea
                    id="plan-features"
                    value={draft.features}
                    onChange={(event) =>
                      updateDraft({ features: event.target.value })
                    }
                    placeholder={
                      "Akses seluruh materi Premium\nLatihan dan evaluasi\nRiwayat perkembangan belajar"
                    }
                    rows={5}
                    disabled={saving}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Satu fasilitas per baris. Baris kosong akan diabaikan.
                  </p>
                </section>

                {/* PENGATURAN */}
                <section className="space-y-3">
                  <div className="flex items-center gap-2 border-b border-emerald-100 pb-2 dark:border-emerald-900/30">
                    <Power className="h-4 w-4 text-emerald-600" />
                    <div>
                      <h4 className="text-sm font-bold">
                        Pengaturan Publikasi
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Atur posisi dan ketersediaan paket.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="plan-order">Urutan Tampilan</Label>
                    <Input
                      id="plan-order"
                      type="number"
                      min="0"
                      value={draft.sort_order}
                      onChange={(event) =>
                        updateDraft({
                          sort_order: Number(event.target.value),
                        })
                      }
                      disabled={saving}
                    />
                    {validation.sort_order && (
                      <p className="text-xs text-destructive">
                        {validation.sort_order}
                      </p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      Angka lebih kecil ditampilkan lebih dahulu.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200/70 bg-gradient-to-br from-emerald-50/60 to-transparent p-4 dark:border-emerald-900/40 dark:from-emerald-950/20">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          draft.is_active
                            ? "bg-emerald-500/10 text-emerald-600"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {draft.is_active ? (
                          <CheckCircle2 className="h-5 w-5" />
                        ) : (
                          <XCircle className="h-5 w-5" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-semibold">
                          Status Paket
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {draft.is_active
                            ? "Paket tersedia untuk pelanggan."
                            : "Paket tidak ditampilkan kepada pelanggan."}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-label="Status paket"
                      aria-checked={draft.is_active}
                      disabled={saving}
                      onClick={() =>
                        updateDraft({ is_active: !draft.is_active })
                      }
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                        draft.is_active
                          ? "bg-primary"
                          : "bg-muted-foreground/30"
                      } disabled:opacity-50`}
                    >
                      <span
                        className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          draft.is_active ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  {!draft.is_active && (
                    <div className="flex gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Paket nonaktif tetap tersimpan dan dapat diaktifkan
                        kembali kapan saja.
                      </p>
                    </div>
                  )}
                </section>
              </div>

              <DialogFooter className="border-t border-emerald-100 bg-gradient-to-r from-emerald-50/60 via-transparent to-teal-50/50 px-5 py-4 dark:border-emerald-900/30 dark:from-emerald-950/20 dark:to-teal-950/15 sm:px-6">
                <Button
                  variant="outline"
                  onClick={() => {
                    setDraft(null);
                    setValidation({});
                  }}
                  disabled={saving}
                >
                  Batal
                </Button>
                <Button
                  onClick={() => void save()}
                  disabled={saving}
                  className="gap-2 shadow-lg shadow-emerald-700/20"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      {draft.id ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      {draft.id ? "Simpan Perubahan" : "Tambah Paket"}
                    </>
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* INFORMATION */}
      {!loading && !error && items.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-gradient-to-br from-amber-50/80 to-amber-500/5 p-4 shadow-sm dark:from-amber-950/20 dark:to-amber-500/5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold">
              Catatan pengelolaan paket
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Jika paket tidak lagi ditawarkan, nonaktifkan paket tersebut
              daripada menghapusnya. Riwayat transaksi lama tetap perlu
              dapat ditelusuri meskipun harga atau nama paket berubah.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
