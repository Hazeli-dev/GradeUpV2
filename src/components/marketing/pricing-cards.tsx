import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, Crown, Loader2, Minus, RefreshCw } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { pricingPlans } from "@/data/marketing";
import {
  buildFreeVsPremiumRows,
  freePlanFeatures,
  premiumPlanFeatures,
} from "@/data/premium-comparison";
import { useCatalogCounts } from "@/hooks/use-catalog-counts";
import { useStudentMembership } from "@/hooks/use-student-membership";
import { formatRupiah } from "@/utils/format";
import { discountPercent } from "@/utils/pricing";
import {
  CHEAP_PLAN_METHOD_NOTICE,
  isCheapPlanAmount,
} from "@/utils/payment-methods";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { UpgradeModal } from "@/components/shared/upgrade-modal";
import { Button } from "@/components/ui/button";
import {
  labelStatusPembayaran,
  pesanErrorSiswa,
} from "@/lib/pesan-error";

interface PremiumPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  price: number;
  compare_at_price: number | null;
  promo_label: string | null;
  duration_months: number;
  features: string[] | null;
  is_active: boolean;
  sort_order: number;
}

interface PaymentStatusResponse {
  success?: boolean;
  order_id?: string;
  merchant_order_id?: string;
  database_status?: string;
  payment_method?: string | null;
  amount?: number;
  message?: string;
  error?: string;
}

function formatTanggalPremium(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

export function PricingCards() {
  const navigate = useNavigate();
  const { isPremium, premiumUntil } = useStudentMembership();
  const premiumAktifSampai =
    isPremium === true ? formatTanggalPremium(premiumUntil) : "";
  const [searchParams] = useSearchParams();

  const [plans, setPlans] = useState<PremiumPlan[]>([]);
  const catalogCounts = useCatalogCounts();
  const [promoActive, setPromoActive] = useState(false);
  const [promoNote, setPromoNote] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadingError, setLoadingError] = useState("");
  const [upgradePlanId, setUpgradePlanId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const [lastInvoice, setLastInvoice] = useState("");
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [paymentStatus, setPaymentStatus] =
    useState<PaymentStatusResponse | null>(null);

  const selectedPlanId = searchParams.get("plan");
  const returnedOrderId = searchParams.get("order_id");

  useEffect(() => {
    if (returnedOrderId && /^PREM-[0-9]{10,16}-[a-f0-9]{8}$/.test(returnedOrderId)) {
      setLastInvoice(returnedOrderId);
      setMessage("Pembayaran selesai dari halaman Duitku. Periksa status transaksi di bawah.");
    }
  }, [returnedOrderId]);

  // Memuat paket Premium aktif.
  useEffect(() => {
    let mounted = true;

    async function loadPlans() {
      setIsLoading(true);
      setLoadingError("");

      const { data, error } = await supabase
        .from("premium_plans")
        .select(
          "id, code, name, description, price, compare_at_price, promo_label, duration_months, features, is_active, sort_order"
        )
        .eq("is_active", true)
        .order("duration_months", { ascending: true })
        .order("price", { ascending: true });

      if (!mounted) return;

      if (error) {
        console.error("Premium plans error:", error);
        setLoadingError("Paket Premium gagal dimuat. Silakan coba lagi.");
        setPlans([]);
      } else {
        setPlans((data ?? []) as PremiumPlan[]);
      }

      setIsLoading(false);
    }

    loadPlans();

    return () => {
      mounted = false;
    };
  }, []);

  // Catatan promo di bawah tabel mengikuti keadaan sebenarnya:
  // promo 100 selama kuota ada, lalu fase 2 (pendaftar baru
  // 7 hari, referral total 14 hari) sampai 21 Jan 2027.
  useEffect(() => {
    let mounted = true;

    async function loadPromo() {
      const [promoRes, referralRes] = await Promise.all([
        supabase.rpc("get_first100_promo_public_status"),
        supabase.rpc("get_referral_phase2_status"),
      ]);
      if (!mounted) return;
      const promo = promoRes.data as {
        enabled?: boolean;
        remaining?: number;
      } | null;
      const referral = referralRes.data as {
        enabled?: boolean;
        invited_days?: number;
        signup_days?: number;
      } | null;
      if (promo?.enabled && Number(promo.remaining ?? 0) > 0) {
        setPromoActive(true);
        setPromoNote(
          "Promo pendaftaran: 100 pendaftar pertama mendapat Premium gratis 30 hari, langsung aktif setelah daftar — kuotanya tinggal sedikit lagi.",
        );
      } else if (referral?.enabled) {
        setPromoActive(true);
        setPromoNote(
          `Promo pendaftaran sampai 21 Jan 2027: pendaftar baru langsung Premium gratis ${referral.signup_days ?? 7} hari. Daftar lewat tautan referral teman jadi ${referral.invited_days ?? 14} hari (tidak ditumpuk).`,
        );
      } else {
        setPromoActive(false);
        setPromoNote("");
      }
    }

    loadPromo();

    return () => {
      mounted = false;
    };
  }, []);

  // Tombol kartu membuka modal upgrade: siswa memilih sendiri
  // metode pembayaran dari daftar Duitku yang tersedia (paket
  // murah sudah tersaring QRIS/e-wallet di server). Kartu tidak
  // lagi langsung memakai metode tertentu — metode kartu (VC)
  // ternyata belum aktif di akun Duitku dan membuat checkout
  // paket lain gagal. Membuka modal tidak membuat transaksi;
  // transaksi baru dibuat saat siswa menekan tombol bayar di modal.
  const handleChoosePlan = async (plan: PremiumPlan) => {
    setMessage("");

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError) {
      setMessage("Tidak dapat memeriksa sesi login. Silakan coba lagi.");
      return;
    }

    if (!session?.user) {
      const destination = `/pricing?plan=${encodeURIComponent(plan.id)}`;

      navigate(`/login?redirect=${encodeURIComponent(destination)}`);
      return;
    }

    setUpgradePlanId(plan.id);
  };

  // Memeriksa status transaksi Duitku.
  const handleCheckPaymentStatus = async () => {
    if (!lastInvoice || isCheckingStatus) return;

    setIsCheckingStatus(true);
    setMessage("");
    setPaymentStatus(null);

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.user) {
        throw new Error(
          "Sesi login tidak tersedia. Silakan login kembali."
        );
      }

      const { data, error } = await supabase.functions.invoke(
        "check-payment-status",
        {
          body: {
            merchant_order_id: lastInvoice,
          },
        }
      );

      if (error) {
        console.error("Check payment status error:", error);
        throw new Error("Gagal memeriksa status pembayaran.");
      }

      const result = data as PaymentStatusResponse;

      if (!result?.success) {
        throw new Error(
          pesanErrorSiswa(
            result?.error,
            "Status pembayaran belum dapat diperiksa."
          )
        );
      }

      setPaymentStatus(result);

      const status = String(
        result.database_status || ""
      ).toLowerCase();

      switch (status) {
        case "success":
        case "settlement":
          setMessage(
            "Pembayaran terkonfirmasi! Status Premium Anda telah aktif."
          );
          break;

        case "pending":
          setMessage("Pembayaran masih menunggu penyelesaian.");
          break;

        case "failed":
        case "expire":
          setMessage("Transaksi gagal atau sudah kedaluwarsa (expired).");
          break;

        default:
          setMessage(
            `Status pembayaran: ${labelStatusPembayaran(status)}.`
          );
      }
    } catch (error) {
      console.error("Check payment status error:", error);

      setMessage(
        pesanErrorSiswa(error, "Terjadi kesalahan saat memeriksa pembayaran.")
      );
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const freePlan = pricingPlans.find((plan) => plan.price === 0);

  // Perbandingan Gratis vs Premium dari satu sumber data
  // (@/data/premium-comparison), sama dengan kartu Gratis,
  // daftar fitur Premium, dan modal Upgrade Premium. Angka
  // kursus/pelajaran/paket dimuat live dari database.
  const comparisonRows = buildFreeVsPremiumRows(catalogCounts);
  const hasAnyPromo = plans.some(
    (plan) =>
      discountPercent(plan.price, plan.compare_at_price) !== null ||
      Boolean(plan.promo_label?.trim())
  );

  // Fitur yang sama di SEMUA paket Premium ditampilkan sekali
  // saja di strip bersama di atas kartu, bukan diulang identik
  // di tiap kartu. Kartu hanya menonjolkan beda nyatanya:
  // lama aktif, harga setara per bulan, dan hemat dibanding
  // membayar paket bulanan — semuanya dihitung dari data paket
  // yang sama dengan yang dipakai checkout, jadi tetap jujur
  // bila admin mengubah harga/durasi. Fitur khusus satu paket
  // (bila admin mengisinya berbeda) tetap tampil di kartunya.
  const resolvedFeatures = plans.map((plan) => {
    const planFeatures = Array.isArray(plan.features)
      ? plan.features.filter(
          (feature): feature is string =>
            typeof feature === "string" && feature.trim().length > 0
        )
      : [];
    // Bila admin belum mengisi daftar fitur paket, pakai fitur
    // Premium yang memang terbuka, bukan kartu kosong.
    return planFeatures.length > 0
      ? planFeatures
      : premiumPlanFeatures(catalogCounts);
  });
  const sharedFeatures =
    resolvedFeatures.length > 0
      ? resolvedFeatures[0].filter((feature) =>
          resolvedFeatures.every((list) => list.includes(feature))
        )
      : [];
  // Harga acuan "per bulan" adalah paket berdurasi terpendek
  // (bulanan); hemat paket lain dihitung terhadap acuan ini.
  const baselinePlan = plans.reduce<PremiumPlan | null>(
    (shortest, plan) =>
      plan.duration_months > 0 &&
      (shortest === null ||
        plan.duration_months < shortest.duration_months)
        ? plan
        : shortest,
    null
  );
  const baselinePerMonth =
    baselinePlan && baselinePlan.duration_months > 0
      ? Number(baselinePlan.price) / baselinePlan.duration_months
      : null;
  const cheapestPerMonth =
    plans.length > 0
      ? Math.min(
          ...plans
            .filter((plan) => plan.duration_months > 0)
            .map((plan) => Number(plan.price) / plan.duration_months)
        )
      : null;

  return (
    <div className="mx-auto max-w-6xl">
      {/* Status Premium siswa yang sedang login */}
      {isPremium === true && (
        <div
          role="status"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm leading-relaxed"
        >
          <Crown className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p>
            <strong>
              Premium kamu aktif
              {premiumAktifSampai ? ` sampai ${premiumAktifSampai}` : ""}.
            </strong>{" "}
            Memilih paket di bawah akan memperpanjang masa Premium-mu —
            masa yang baru ditambahkan sesudah tanggal itu, jadi tidak ada
            masa aktif yang hilang.
          </p>
        </div>
      )}

      {/* Pesan sistem */}
      {message && (
        <div
          role="status"
          className="mb-6 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-foreground"
        >
          {message}
        </div>
      )}

      {/* Informasi transaksi */}
      {lastInvoice && (
        <div className="mb-6 rounded-xl border bg-card p-4">
          <div className="mb-3">
            <p className="text-xs text-muted-foreground">
              ID Transaksi Duitku
            </p>

            <p className="mt-1 break-all text-sm font-semibold">
              {lastInvoice}
            </p>
          </div>

          <Button
            variant="outline"
            onClick={handleCheckPaymentStatus}
            disabled={isCheckingStatus}
          >
            {isCheckingStatus ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Memeriksa...
              </>
            ) : (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Periksa Status Pembayaran
              </>
            )}
          </Button>

          {paymentStatus && (
            <div className="mt-4 rounded-lg bg-muted/50 p-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">
                  Status Transaksi
                </span>

                <strong className="capitalize">
                  {labelStatusPembayaran(paymentStatus.database_status)}
                </strong>
              </div>

              {paymentStatus.payment_method && (
                <div className="mt-2 flex justify-between gap-3">
                  <span className="text-muted-foreground">
                    Metode Pembayaran
                  </span>

                  <strong className="uppercase">
                    {paymentStatus.payment_method}
                  </strong>
                </div>
              )}

              {paymentStatus.amount !== undefined && (
                <div className="mt-2 flex justify-between gap-3">
                  <span className="text-muted-foreground">
                    Nominal
                  </span>

                  <strong>
                    {formatRupiah(Number(paymentStatus.amount))}
                  </strong>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Paket yang dipilih */}
      {selectedPlanId && (
        <div className="mb-6 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          Paket pilihan Anda sudah tersimpan. Silakan lanjutkan pembayaran
          setelah masuk ke akun GradeUp.
        </div>
      )}

      {/* Daftar paket */}
      {isLoading ? (
        <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          Memuat paket Premium...
        </div>
      ) : loadingError ? (
        <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-8 text-center">
          <p className="text-sm text-destructive">
            {loadingError}
          </p>

          <Button
            variant="outline"
            className="mt-4"
            onClick={() => window.location.reload()}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Muat ulang
          </Button>
        </div>
      ) : (
        <>
          {/* Fitur bersama semua paket Premium: sekali saja di
              sini, kartu di bawah hanya membandingkan durasi
              dan harga per bulannya. */}
          {plans.length > 0 && sharedFeatures.length > 0 && (
            <div className="mb-6 rounded-[1.25rem] border border-emerald-900/10 bg-emerald-50/70 px-5 py-5 dark:border-white/10 dark:bg-emerald-950/30 sm:px-7">
              <p className="flex items-start gap-2.5 text-sm leading-relaxed sm:text-[15px]">
                <Crown
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300"
                  aria-hidden="true"
                />
                <span>
                  <strong>Semua paket Premium membuka akses yang sama.</strong>{" "}
                  Yang berbeda hanya lama aktif dan harga per bulannya —
                  makin panjang paketnya, makin murah per bulannya.
                </span>
              </p>
              <ul className="mt-4 grid gap-x-8 gap-y-2.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {sharedFeatures.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <Check className="h-3 w-3" strokeWidth={3.5} />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid items-stretch gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {/* Paket gratis (disembunyikan untuk siswa Premium aktif) */}
          {freePlan && isPremium !== true && (
            <div className="gu-ops-card relative flex flex-col p-7 transition-transform duration-200 hover:-translate-y-1">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-lg font-bold">{freePlan.name}</h3>
                <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                  Tanpa bayar
                </span>
              </div>

              <p className="mt-1 text-sm text-muted-foreground">
                {freePlan.description}
              </p>

              <p className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold tracking-tight tabular-nums">
                  {formatRupiah(0)}
                </span>

                <span className="text-sm text-muted-foreground">
                  {freePlan.period}
                </span>
              </p>

              <ul className="mt-6 flex-1 space-y-3 text-sm">
                {freePlanFeatures(catalogCounts).map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2.5"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-soft text-primary">
                      <Check
                        className="h-3 w-3"
                        strokeWidth={3.5}
                      />
                    </span>

                    {feature}
                  </li>
                ))}
              </ul>

              <Button
                variant="outline"
                size="lg"
                className="mt-8 w-full"
                onClick={() => navigate("/register")}
              >
                Mulai Gratis
              </Button>
            </div>
          )}

          {/* Paket Premium: yang ditonjolkan beda nyatanya
              (durasi, setara per bulan, hemat vs bulanan).
              Fitur bersama sudah tampil sekali di strip atas. */}
          {plans.map((plan, planIndex) => {
            const uniqueFeatures = resolvedFeatures[planIndex].filter(
              (feature) => !sharedFeatures.includes(feature)
            );
            const hemat = discountPercent(
              plan.price,
              plan.compare_at_price
            );
            const promoLabel = plan.promo_label?.trim() || null;
            const isPopular = plan.code === "quarterly";
            const isSelected = selectedPlanId === plan.id;
            const price = Number(plan.price);
            const perMonth =
              plan.duration_months > 0
                ? price / plan.duration_months
                : price;
            const isBaseline = baselinePlan?.id === plan.id;
            const hematVsBulanan =
              baselinePerMonth !== null && !isBaseline
                ? baselinePerMonth * plan.duration_months - price
                : 0;
            const hematVsBulananPersen =
              baselinePerMonth !== null &&
              baselinePerMonth * plan.duration_months > 0
                ? Math.round(
                    (hematVsBulanan /
                      (baselinePerMonth * plan.duration_months)) *
                      100
                  )
                : 0;
            const isCheapestPerMonth =
              cheapestPerMonth !== null &&
              Math.abs(perMonth - cheapestPerMonth) < 0.5;
            const framing = isBaseline
              ? "Komitmen terpendek, cocok untuk coba dulu."
              : isPopular
                ? "Pilihan tengah: jauh lebih hemat, tidak terlalu panjang."
                : plan.duration_months === 12
                  ? isCheapestPerMonth
                    ? "Setahun penuh sekali bayar, per bulannya paling murah."
                    : "Setahun penuh sekali bayar."
                  : plan.duration_months === 6
                    ? "Setengah tahun belajar tanpa bayar lagi di tengah jalan."
                    : "Sekali bayar untuk seluruh masa aktifnya.";

            return (
              <div
                key={plan.id}
                className={cn(
                  "relative flex flex-col p-7",
                  isPopular
                    ? // Populer beda berani: kartu hijau tua penuh,
                      // sedikit lebih besar, tanpa gu-ops-card agar
                      // aturan global kartu putih tidak menimpanya.
                      // Aman di beranda lama maupun halaman harga:
                      // murni kelas lokal komponen ini.
                      "z-10 rounded-[1.25rem] border-2 border-emerald-400/60 bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 text-white shadow-[0_24px_50px_-20px_rgba(6,78,59,0.65)] xl:scale-[1.04]"
                    : "gu-ops-card transition-transform duration-200 hover:-translate-y-1",
                  isSelected &&
                    (isPopular
                      ? "ring-2 ring-amber-300"
                      : "ring-2 ring-primary")
                )}
              >
                {isPopular && (
                  <Badge
                    variant="solid"
                    className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap bg-amber-400 px-4 py-1.5 text-[11px] font-extrabold tracking-wider text-emerald-950 shadow-lg"
                  >
                    <Crown className="mr-1 h-3.5 w-3.5" />
                    PALING POPULER
                  </Badge>
                )}

                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-bold">{plan.name}</h3>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold tabular-nums",
                      isPopular
                        ? "bg-white/15 text-emerald-100"
                        : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                    )}
                  >
                    {plan.duration_months} bulan
                  </span>
                </div>

                <p
                  className={cn(
                    "mt-1 min-h-10 text-sm",
                    isPopular
                      ? "text-emerald-100/85"
                      : "text-muted-foreground"
                  )}
                >
                  {plan.description}
                </p>

                {hasAnyPromo && (
                  <div className="mt-5 flex min-h-6 flex-wrap items-center gap-2">
                    {hemat !== null && (
                      <>
                        <span
                          className={cn(
                            "text-sm font-medium line-through",
                            isPopular
                              ? "text-emerald-100/70"
                              : "text-muted-foreground"
                          )}
                        >
                          {formatRupiah(Number(plan.compare_at_price))}
                        </span>
                        <Badge
                          variant="solid"
                          className={cn(
                            "px-2 py-0.5 text-[11px] font-bold",
                            isPopular
                              ? "bg-amber-400 text-emerald-950"
                              : "bg-emerald-600 text-white"
                          )}
                        >
                          Hemat {hemat}%
                        </Badge>
                      </>
                    )}
                    {promoLabel && (
                      <Badge
                        variant="outline"
                        className={cn(
                          "px-2 py-0.5 text-[11px] font-bold",
                          isPopular
                            ? "border-amber-300/60 bg-white/10 text-amber-200"
                            : "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        )}
                      >
                        {promoLabel}
                      </Badge>
                    )}
                  </div>
                )}

                <p
                  className={cn(
                    "flex flex-wrap items-baseline gap-x-1.5",
                    hasAnyPromo ? "mt-1" : "mt-6"
                  )}
                >
                  <span
                    className={cn(
                      "font-extrabold tracking-tight tabular-nums",
                      isPopular ? "text-5xl" : "text-4xl"
                    )}
                  >
                    {formatRupiah(price)}
                  </span>
                  <span
                    className={cn(
                      "text-sm font-medium",
                      isPopular
                        ? "text-emerald-100/85"
                        : "text-muted-foreground"
                    )}
                  >
                    / {plan.duration_months} bulan, sekali bayar
                  </span>
                </p>
                <p
                  className={cn(
                    "mt-1.5 text-[15px] font-bold tabular-nums",
                    isPopular
                      ? "text-amber-300"
                      : "text-emerald-700 dark:text-emerald-300"
                  )}
                >
                  Setara {formatRupiah(Math.round(perMonth))} per bulan
                  {isCheapestPerMonth && !isBaseline
                    ? " — termurah"
                    : ""}
                </p>

                {/* Beda nyata paket ini dibanding paket lain */}
                <div
                  className={cn(
                    "mt-6 flex-1 space-y-3 border-t pt-5 text-sm",
                    isPopular
                      ? "border-white/15"
                      : "border-border/70"
                  )}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span
                      className={
                        isPopular
                          ? "text-emerald-100/85"
                          : "text-muted-foreground"
                      }
                    >
                      Masa aktif Premium
                    </span>
                    <span className="font-bold tabular-nums">
                      {plan.duration_months} bulan
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span
                      className={
                        isPopular
                          ? "text-emerald-100/85"
                          : "text-muted-foreground"
                      }
                    >
                      Dibanding bayar bulanan
                    </span>
                    <span className="text-right font-bold tabular-nums">
                      {isBaseline ? (
                        "Harga acuan"
                      ) : hematVsBulanan > 0 ? (
                        <span
                          className={
                            isPopular
                              ? "text-amber-300"
                              : "text-emerald-700 dark:text-emerald-300"
                          }
                        >
                          Hemat {formatRupiah(Math.round(hematVsBulanan))}{" "}
                          ({hematVsBulananPersen}%)
                        </span>
                      ) : (
                        "Sama saja"
                      )}
                    </span>
                  </div>
                  <p
                    className={cn(
                      "pt-1 leading-relaxed",
                      isPopular
                        ? "text-emerald-50"
                        : "text-foreground/85"
                    )}
                  >
                    {framing}
                  </p>
                  {uniqueFeatures.length > 0 && (
                    <ul className="space-y-2.5 pt-1">
                      {uniqueFeatures.map((feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-2.5"
                        >
                          <span
                            className={cn(
                              "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                              isPopular
                                ? "bg-white/15 text-emerald-200"
                                : "bg-soft text-primary dark:text-accent"
                            )}
                          >
                            <Check
                              className="h-3 w-3"
                              strokeWidth={3.5}
                            />
                          </span>
                          {feature}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <Button
                  variant="outline"
                  size="lg"
                  className={cn(
                    "mt-8 w-full",
                    isPopular &&
                      "border-transparent bg-white text-base font-extrabold text-emerald-900 shadow-lg hover:bg-amber-300 hover:text-emerald-950"
                  )}
                  onClick={() => handleChoosePlan(plan)}
                >
                  {isSelected
                    ? "Lanjutkan Pembayaran"
                    : isPremium === true
                      ? "Perpanjang Premium"
                      : "Pilih Paket"}
                </Button>

                {isCheapPlanAmount(Math.round(price)) && (
                  <p
                    className={cn(
                      "mt-3 text-center text-xs font-medium",
                      isPopular ? "text-emerald-100/85" : "text-primary"
                    )}
                  >
                    {CHEAP_PLAN_METHOD_NOTICE}
                  </p>
                )}
              </div>
            );
          })}
          </div>
        </>
      )}

      {/* Perbandingan fitur Gratis vs Premium */}
      {!isLoading && !loadingError && (
        <div className="mt-12 overflow-hidden rounded-3xl border bg-card shadow-soft">
          <h3 className="px-5 pt-6 text-lg font-bold sm:px-7">
            Bandingkan Gratis dan Premium
          </h3>
          <p className="px-5 pb-4 pt-1 text-sm text-muted-foreground sm:px-7">
            Akun Gratis sudah bisa memakai fitur belajar harian.
            Premium membuka seluruh materi dan paket ujian.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] border-t text-left text-[13px] sm:text-sm">
              <thead>
                <tr className="bg-emerald-50/80 dark:bg-emerald-950/30">
                  <th scope="col" className="px-4 py-3 font-bold sm:px-7">
                    Fitur
                  </th>
                  <th
                    scope="col"
                    className="w-[27%] px-3 py-3 text-center font-bold"
                  >
                    Gratis
                  </th>
                  <th
                    scope="col"
                    className="w-[31%] px-3 py-3 text-center font-bold text-emerald-700 dark:text-emerald-300"
                  >
                    Premium
                  </th>
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map((row) => (
                  <tr
                    key={row.feature}
                    className="border-t border-border/60 align-top"
                  >
                    <th
                      scope="row"
                      className="px-4 py-3 font-medium sm:px-7"
                    >
                      {row.feature}
                    </th>
                    {[row.free, row.premium].map((cell, index) => (
                      <td
                        key={index}
                        className="px-3 py-3 text-center text-muted-foreground"
                      >
                        {cell === true ? (
                          <>
                            <Check
                              className="mx-auto h-5 w-5 text-emerald-600 dark:text-emerald-400"
                              strokeWidth={3}
                              aria-hidden="true"
                            />
                            <span className="sr-only">Termasuk</span>
                          </>
                        ) : cell === false ? (
                          <>
                            <Minus
                              className="mx-auto h-5 w-5 text-muted-foreground/60"
                              aria-hidden="true"
                            />
                            <span className="sr-only">Tidak termasuk</span>
                          </>
                        ) : (
                          <span className="font-medium text-foreground">
                            {cell}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {promoActive && (
            <p className="border-t border-border/60 px-5 py-4 text-sm text-muted-foreground sm:px-7">
              {promoNote}
            </p>
          )}
        </div>
      )}

      {!isLoading && !loadingError && plans.length === 0 && (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Belum ada paket Premium yang tersedia.
        </p>
      )}
      <UpgradeModal
        open={upgradePlanId !== null}
        initialPlanId={upgradePlanId}
        onOpenChange={(open) => {
          if (!open) setUpgradePlanId(null);
        }}
      />
    </div>
  );
}