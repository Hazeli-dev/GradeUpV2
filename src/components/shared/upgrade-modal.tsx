
import { useEffect, useState } from "react";
import {
  Check,
  Crown,
  Loader2,
  RefreshCw,
  Tag,
  X,
  CreditCard,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { BonusCodeRedeem } from "@/components/shared/bonus-code-redeem";

import { supabase } from "@/lib/supabase";
import { formatRupiah } from "@/utils/format";
import { discountPercent } from "@/utils/pricing";
import {
  CHEAP_PLAN_METHOD_NOTICE,
  DEFAULT_CHEAP_PLAN_THRESHOLD_IDR,
  isCheapPlanAmount,
  isMethodAllowedForAmount,
} from "@/utils/payment-methods";
import { cn } from "@/lib/utils";
import { premiumPlanFeatures } from "@/data/premium-comparison";
import { useCatalogCounts } from "@/hooks/use-catalog-counts";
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

interface DuitkuPaymentMethod {
  payment_method: string;
  payment_name: string;
  payment_image?: string;
  total_fee?: number;
}

interface PaymentMethodsResponse {
  success?: boolean;
  environment?: string;
  amount?: number;
  total?: number;
  payment_methods?: DuitkuPaymentMethod[];
  cheap_threshold_idr?: number;
  restricted?: boolean;
  notice?: string | null;
  error?: string;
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

interface CheckoutResponse {
  success?: boolean;
  payment_url?: string;
  merchant_order_id?: string;
  reference?: string;
  statusCode?: string;
  original_amount?: number;
  discount_amount?: number;
  payment_amount?: number;
  promo_code?: string | null;
  error?: string;
}

// Pesan error Edge Function: isi respons server (Bahasa Indonesia)
// yang ditampilkan; pesan mentah supabase-js seperti "Edge Function
// returned a non-2xx status code" tidak pernah sampai ke siswa.
async function edgeFunctionErrorMessage(
  error: { message?: string; context?: Response },
  fallback: string
): Promise<string> {
  const responseData = error.context
    ? await error.context.json().catch(() => null)
    : null;
  if (typeof responseData?.error === "string" && responseData.error) {
    return pesanErrorSiswa(responseData.error, fallback);
  }
  return fallback;
}

export function UpgradeModal({
  open,
  onOpenChange,
  initialPlanId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Paket yang sudah dipilih (mis. dari kartu harga). */
  initialPlanId?: string | null;
}) {
  const [plans, setPlans] = useState<PremiumPlan[]>([]);
  const [selected, setSelected] = useState("");

  const [loading, setLoading] = useState(false);
  const [loadingError, setLoadingError] = useState("");

  const [paymentMethods, setPaymentMethods] = useState<
    DuitkuPaymentMethod[]
  >([]);

  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState("");

  const [methodsLoading, setMethodsLoading] = useState(false);
  const [methodsError, setMethodsError] = useState("");
  const [cheapThreshold, setCheapThreshold] = useState(
    DEFAULT_CHEAP_PLAN_THRESHOLD_IDR
  );

  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [invoice, setInvoice] = useState("");

  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);

  const [promoCode, setPromoCode] = useState("");

  const [paymentStatus, setPaymentStatus] =
    useState<PaymentStatusResponse | null>(null);

  const [checkoutSummary, setCheckoutSummary] = useState<{
    originalAmount: number;
    discountAmount: number;
    paymentAmount: number;
    promoCode: string | null;
  } | null>(null);

  const plan =
    plans.find((item) => item.id === selected) ?? plans[0];

  // Angka katalog live untuk daftar fitur Premium, dari satu
  // sumber data yang sama dengan tabel perbandingan di
  // beranda & halaman harga; hanya dimuat saat modal dibuka.
  const catalogCounts = useCatalogCounts(open);
  const planFeatures = (plan?.features ?? []).filter(
    (feature) =>
      typeof feature === "string" && feature.trim()
  );
  const shownFeatures =
    planFeatures.length > 0
      ? planFeatures
      : premiumPlanFeatures(catalogCounts);

  // =================================================
  // LOAD PREMIUM PLANS
  // =================================================

  useEffect(() => {
    if (!open) return;

    let active = true;

    async function loadPlans() {
      setLoading(true);
      setLoadingError("");

      const { data, error } = await supabase
        .from("premium_plans")
        .select(
          "id, code, name, description, price, compare_at_price, promo_label, duration_months, features, is_active, sort_order"
        )
        .eq("is_active", true)
        .order("duration_months", { ascending: true })
        .order("price", { ascending: true })
        .limit(20);

      if (!active) return;

      if (error) {
        console.error("Load premium plans:", error);
        setLoadingError("Paket Premium gagal dimuat.");
      } else {
        const result = (data ?? []) as PremiumPlan[];

        setPlans(result);

        setSelected(
          result.find((item) => item.id === initialPlanId)?.id ??
            result.find((item) => item.code === "quarterly")?.id ??
            result[0]?.id ??
            ""
        );
      }

      setLoading(false);
    }

    loadPlans();

    return () => {
      active = false;
    };
  }, [open, initialPlanId]);

  // =================================================
  // LOAD DUITKU PAYMENT METHODS
  // =================================================
  // Metode diambil langsung dari Duitku melalui Edge Function.
  // Tidak ada daftar metode yang di-hardcode.
  // =================================================

  useEffect(() => {
    if (!open || !plan) return;

    let active = true;

    async function loadPaymentMethods() {
      setMethodsLoading(true);
      setMethodsError("");
      setPaymentMethods([]);
      setSelectedPaymentMethod("");

      try {
        const amount = Math.round(Number(plan.price));

        if (!Number.isSafeInteger(amount) || amount <= 0) {
          throw new Error("Nominal paket Premium tidak valid.");
        }

        const { data, error } = await supabase.functions.invoke(
          "get-payment-methods",
          {
            body: {
              amount,
            },
          }
        );

        if (error) {
          console.error("Load Duitku payment methods:", error);

          throw new Error(
            await edgeFunctionErrorMessage(
              error,
              "Gagal memuat metode pembayaran. Silakan coba lagi."
            )
          );
        }

        const result = data as PaymentMethodsResponse;

        if (!result?.success) {
          throw new Error(
            result?.error ||
              "Daftar metode pembayaran tidak tersedia."
          );
        }

        const threshold =
          typeof result.cheap_threshold_idr === "number" &&
          result.cheap_threshold_idr > 0
            ? result.cheap_threshold_idr
            : DEFAULT_CHEAP_PLAN_THRESHOLD_IDR;

        // Server sudah menyaring; saring lagi di sini sebagai
        // pengaman bila Edge Function lama masih terpasang.
        const availableMethods = (
          Array.isArray(result.payment_methods)
            ? result.payment_methods
            : []
        ).filter(
          (method) =>
            typeof method.payment_method === "string" &&
            method.payment_method.trim() &&
            typeof method.payment_name === "string" &&
            method.payment_name.trim() &&
            isMethodAllowedForAmount(
              method.payment_method,
              amount,
              threshold
            )
        );

        if (!active) return;

        setCheapThreshold(threshold);
        setPaymentMethods(availableMethods);

        // Pilih metode pertama yang tersedia secara otomatis.
        setSelectedPaymentMethod(
          availableMethods[0]?.payment_method ?? ""
        );

        if (availableMethods.length === 0) {
          setMethodsError(
            "Belum ada metode pembayaran yang tersedia untuk paket ini."
          );
        }
      } catch (error) {
        if (!active) return;

        console.error("Payment methods error:", error);

        setMethodsError(
          pesanErrorSiswa(error, "Gagal memuat metode pembayaran.")
        );
      } finally {
        if (active) {
          setMethodsLoading(false);
        }
      }
    }

    loadPaymentMethods();

    return () => {
      active = false;
    };
  }, [open, plan?.id, plan?.price]);

  // =================================================
  // START DUITKU CHECKOUT + PROMO
  // =================================================

  const handleChoosePlan = async () => {
    if (
      !plan ||
      checkoutLoading ||
      methodsLoading ||
      !selectedPaymentMethod
    ) {
      return;
    }

    setMessage("");
    setPaymentStatus(null);
    setInvoice("");
    setCheckoutSummary(null);

    const normalizedPromoCode = promoCode.trim();

    try {
      setCheckoutLoading(true);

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
        "create-payment",
        {
          body: {
            plan_id: plan.id,
            payment_method: selectedPaymentMethod,
            promo_code: normalizedPromoCode || null,
          },
        }
      );

      if (error) {
        console.error("Create payment error:", error);

        throw new Error(
          await edgeFunctionErrorMessage(
            error,
            "Pembayaran belum dapat dibuat. Silakan coba lagi atau pilih metode pembayaran lain."
          )
        );
      }

      const result = data as CheckoutResponse;

      if (!result?.success || !result?.payment_url) {
        throw new Error(
          result?.error ||
            "URL pembayaran tidak diterima dari Duitku."
        );
      }

      const merchantOrderId = result.merchant_order_id;

      if (merchantOrderId) {
        setInvoice(merchantOrderId);
      }

      if (
        typeof result.original_amount === "number" &&
        typeof result.discount_amount === "number" &&
        typeof result.payment_amount === "number"
      ) {
        setCheckoutSummary({
          originalAmount: result.original_amount,
          discountAmount: result.discount_amount,
          paymentAmount: result.payment_amount,
          promoCode: result.promo_code ?? null,
        });
      }

      // Redirect ke hosted checkout Duitku.
      window.location.href = result.payment_url;
    } catch (error) {
      console.error("Checkout error:", error);

      setMessage(
        pesanErrorSiswa(error, "Terjadi kesalahan saat memproses pembayaran.")
      );

      setCheckoutLoading(false);
    }
  };

  // =================================================
  // CHECK PAYMENT STATUS
  // =================================================

  const handleCheckStatus = async () => {
    if (!invoice || checking) return;

    setChecking(true);
    setMessage("");
    setPaymentStatus(null);

    try {
      const { data, error } = await supabase.functions.invoke(
        "check-payment-status",
        {
          body: {
            merchant_order_id: invoice,
          },
        }
      );

      if (error) {
        console.error("Check payment:", error);

        throw new Error(
          "Gagal memeriksa status pembayaran."
        );
      }

      const result = data as PaymentStatusResponse;

      if (!result?.success) {
        throw new Error(
          pesanErrorSiswa(
            result?.error,
            "Status pembayaran belum tersedia."
          )
        );
      }

      setPaymentStatus(result);

      const status = String(
        result.database_status ?? ""
      ).toLowerCase();

      if (
        status === "success" ||
        status === "settlement"
      ) {
        setMessage(
          "Pembayaran berhasil terverifikasi. Premium Anda telah aktif!"
        );
      } else if (status === "pending") {
        setMessage(
          "Pembayaran masih menunggu penyelesaian."
        );
      } else if (
        status === "failed" ||
        status === "expire" ||
        status === "expired"
      ) {
        setMessage(
          "Transaksi gagal atau sudah kedaluwarsa."
        );
      } else {
        setMessage(
          pesanErrorSiswa(
            result.message,
            `Status pembayaran: ${labelStatusPembayaran(status)}.`
          )
        );
      }
    } catch (error) {
      console.error("Check payment status:", error);

      setMessage(
        pesanErrorSiswa(error, "Gagal memeriksa pembayaran.")
      );
    } finally {
      setChecking(false);
    }
  };

  // =================================================
  // PAYMENT STATUS
  // =================================================

  const isPaymentSuccessful = [
    "success",
    "settlement",
  ].includes(
    String(
      paymentStatus?.database_status ?? ""
    ).toLowerCase()
  );

  // =================================================
  // RENDER
  // =================================================

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="items-center text-center pr-0">
          <span className="mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-glow">
            <Crown className="h-6 w-6" />
          </span>

          <DialogTitle className="text-2xl">
            Upgrade ke Premium
          </DialogTitle>

          <DialogDescription>
            Buka seluruh materi SD, SMP & SMA, paket ujian, Persiapan TKA lengkap, dan video penjelasan pada pelajaran yang sudah ada videonya.
          </DialogDescription>
        </DialogHeader>

        {/* PESAN */}
        {message && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300"
          >
            {message}
          </div>
        )}

        {/* DETAIL TRANSAKSI */}
        {invoice && (
          <div className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              ID Transaksi Duitku
            </p>

            <p className="mt-1 break-all text-sm font-semibold">
              {invoice}
            </p>

            <Button
              variant="outline"
              className="mt-3 w-full"
              onClick={handleCheckStatus}
              disabled={checking}
            >
              {checking ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}

              {checking
                ? "Memeriksa..."
                : "Periksa Status Pembayaran"}
            </Button>

            {paymentStatus && (
              <div className="mt-3 space-y-3 rounded-lg bg-muted/50 p-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span>Status Transaksi</span>

                  <strong className="capitalize">
                    {labelStatusPembayaran(paymentStatus.database_status)}
                  </strong>
                </div>

                {paymentStatus.payment_method && (
                  <div className="flex justify-between gap-3">
                    <span>Metode Pembayaran</span>

                    <strong className="uppercase">
                      {paymentStatus.payment_method}
                    </strong>
                  </div>
                )}

                {paymentStatus.amount !== undefined && (
                  <div className="flex justify-between gap-3">
                    <span>Nominal</span>

                    <strong>
                      {formatRupiah(
                        Number(paymentStatus.amount)
                      )}
                    </strong>
                  </div>
                )}

                {isPaymentSuccessful && (
                  <div className="border-t pt-3 text-sm text-emerald-700 dark:text-emerald-400">
                    <p className="font-semibold">
                      Pembayaran terkonfirmasi!
                    </p>

                    <p className="mt-1 text-xs">
                      Status Premium mengikuti sinkronisasi data akun.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TUKAR KODE BONUS PREMIUM (tanpa pembayaran) */}
        <BonusCodeRedeem />

        {/* LOAD STATE */}
        {loading ? (
          <div className="flex min-h-32 items-center justify-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Memuat paket Premium...
          </div>
        ) : loadingError ? (
          <p className="rounded-xl bg-destructive/5 p-4 text-center text-sm text-destructive">
            {loadingError}
          </p>
        ) : plans.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Belum ada paket Premium yang tersedia.
          </p>
        ) : (
          <>
            {/* PILIH PAKET */}
            <div className="grid gap-3 sm:grid-cols-2">
              {plans.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelected(item.id);
                    setMessage("");
                    setCheckoutSummary(null);
                  }}
                  className={cn(
                    "relative rounded-2xl border-2 p-4 text-left transition-all",
                    selected === item.id
                      ? "border-primary bg-soft/60"
                      : "border-border hover:border-primary/40"
                  )}
                  aria-pressed={selected === item.id}
                >
                  {item.code === "quarterly" && (
                    <Badge
                      variant="solid"
                      className="absolute -top-2.5 right-3"
                    >
                      POPULER
                    </Badge>
                  )}

                  <p className="text-sm font-bold">
                    {item.name}
                  </p>

                  {(discountPercent(item.price, item.compare_at_price) !==
                    null ||
                    item.promo_label?.trim()) && (
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {discountPercent(
                        item.price,
                        item.compare_at_price
                      ) !== null && (
                        <>
                          <span className="text-xs font-medium text-muted-foreground line-through">
                            {formatRupiah(
                              Number(item.compare_at_price)
                            )}
                          </span>
                          <Badge
                            variant="solid"
                            className="bg-emerald-600 px-1.5 py-0 text-[10px] font-bold text-white"
                          >
                            Hemat{" "}
                            {discountPercent(
                              item.price,
                              item.compare_at_price
                            )}
                            %
                          </Badge>
                        </>
                      )}
                      {item.promo_label?.trim() && (
                        <Badge
                          variant="outline"
                          className="border-amber-300 bg-amber-50 px-1.5 py-0 text-[10px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          {item.promo_label.trim()}
                        </Badge>
                      )}
                    </p>
                  )}

                  <p className="mt-1 text-xl font-extrabold">
                    {formatRupiah(Number(item.price))}

                    <span className="text-xs font-medium text-muted-foreground">
                      {" "}/ {item.duration_months} bulan
                    </span>
                  </p>

                  {item.description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  )}
                </button>
              ))}
            </div>

            {/* FITUR PREMIUM */}
            {plan && (
              <ul className="grid gap-2 text-sm sm:grid-cols-2">
                <li className="flex items-start gap-2">
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-secondary"
                    strokeWidth={3}
                  />
                  Akses Premium selama {plan.duration_months} bulan
                </li>

                {shownFeatures.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2"
                  >
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-secondary"
                      strokeWidth={3}
                    />
                    {feature}
                  </li>
                ))}
              </ul>
            )}

            {/* PILIH METODE PEMBAYARAN */}
            <div className="space-y-3 rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">
                    Metode Pembayaran
                  </p>

                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Pilih metode pembayaran yang tersedia.
                  </p>

                  {isCheapPlanAmount(
                    Math.round(Number(plan.price)),
                    cheapThreshold
                  ) && (
                    <p className="mt-1 text-xs font-medium text-primary">
                      {CHEAP_PLAN_METHOD_NOTICE}
                    </p>
                  )}
                </div>

                <Wallet className="h-5 w-5 text-primary" />
              </div>

              {methodsLoading ? (
                <div className="flex min-h-24 items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memuat metode pembayaran...
                </div>
              ) : methodsError ? (
                <div className="space-y-3 rounded-lg border border-destructive/20 bg-destructive/5 p-3">
                  <p className="text-sm text-destructive">
                    {methodsError}
                  </p>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      // Memicu pemuatan ulang daftar metode.
                      setSelected("");
                      window.setTimeout(() => {
                        setSelected(plan.id);
                      }, 0);
                    }}
                  >
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Coba Muat Ulang
                  </Button>
                </div>
              ) : paymentMethods.length === 0 ? (
                <p className="rounded-lg bg-muted/50 p-3 text-center text-sm text-muted-foreground">
                  Belum ada metode pembayaran tersedia.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {paymentMethods.map((method) => {
                    const isSelected =
                      selectedPaymentMethod ===
                      method.payment_method;

                    return (
                      <button
                        key={method.payment_method}
                        type="button"
                        onClick={() =>
                          setSelectedPaymentMethod(
                            method.payment_method
                          )
                        }
                        aria-pressed={isSelected}
                        className={cn(
                          "relative flex min-h-[86px] flex-col items-center justify-center gap-2 rounded-xl border-2 p-3 text-center transition-all",
                          isSelected
                            ? "border-primary bg-primary/5"
                            : "border-border hover:border-primary/40"
                        )}
                      >
                        {isSelected && (
                          <span className="absolute right-2 top-2">
                            <Check className="h-4 w-4 text-primary" />
                          </span>
                        )}

                        {method.payment_image ? (
                          <img
                            src={method.payment_image}
                            alt={method.payment_name}
                            loading="lazy"
                            className="h-8 max-w-[100px] object-contain"
                            onError={(event) => {
                              event.currentTarget.style.display =
                                "none";
                            }}
                          />
                        ) : (
                          <CreditCard className="h-7 w-7 text-muted-foreground" />
                        )}

                        <span className="text-xs font-semibold leading-tight">
                          {method.payment_name}
                        </span>

                        {typeof method.total_fee === "number" &&
                          method.total_fee > 0 && (
                            <span className="text-[10px] text-muted-foreground">
                              Biaya: {formatRupiah(method.total_fee)}
                            </span>
                          )}
                      </button>
                    );
                  })}
                </div>
              )}

              {!methodsLoading &&
                !methodsError &&
                paymentMethods.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {paymentMethods.length} metode pembayaran tersedia dari Duitku.
                  </p>
                )}
            </div>

            {/* INPUT KODE PROMO */}
            <div className="space-y-2 rounded-xl border bg-card p-4">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-primary" />

                <p className="text-sm font-semibold">
                  Punya kode promo?
                </p>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoCode}
                  onChange={(event) => {
                    setPromoCode(event.target.value);
                    setMessage("");
                  }}
                  placeholder="Masukkan kode promo"
                  maxLength={50}
                  autoComplete="off"
                  disabled={checkoutLoading}
                  className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm uppercase outline-none transition-colors placeholder:normal-case placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60"
                />

                {promoCode && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => {
                      setPromoCode("");
                      setMessage("");
                    }}
                    disabled={checkoutLoading}
                    aria-label="Hapus kode promo"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>

              <p className="text-xs text-muted-foreground">
                Kode promo diskon untuk pembayaran (bukan kode bonus
                Premium di atas). Diskon akan divalidasi otomatis
                sebelum pembayaran dibuat.
              </p>
            </div>

            {/* RINGKASAN PEMBAYARAN */}
            {checkoutSummary && (
              <div className="space-y-2 rounded-xl border bg-muted/30 p-4 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">
                    Harga awal
                  </span>

                  <span>
                    {formatRupiah(checkoutSummary.originalAmount)}
                  </span>
                </div>

                {checkoutSummary.discountAmount > 0 && (
                  <div className="flex justify-between gap-3 text-emerald-600">
                    <span>
                      Diskon
                      {checkoutSummary.promoCode
                        ? ` (${checkoutSummary.promoCode})`
                        : ""}
                    </span>

                    <span>
                      -{formatRupiah(checkoutSummary.discountAmount)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between gap-3 border-t pt-2 font-bold">
                  <span>Total pembayaran</span>

                  <span>
                    {formatRupiah(checkoutSummary.paymentAmount)}
                  </span>
                </div>
              </div>
            )}

            {/* CHECKOUT */}
            <Button
              size="lg"
              className="w-full"
              onClick={handleChoosePlan}
              disabled={
                !plan ||
                !selectedPaymentMethod ||
                methodsLoading ||
                !!methodsError ||
                checkoutLoading
              }
            >
              {checkoutLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Menyiapkan pembayaran...
                </>
              ) : methodsLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Memuat metode pembayaran...
                </>
              ) : (
                `Lanjutkan dengan ${paymentMethods.find(
                  (method) =>
                    method.payment_method === selectedPaymentMethod
                )?.payment_name ?? "Pembayaran"}`
              )}
            </Button>
          </>
        )}

        <p className="text-center text-xs text-muted-foreground">
          Pembayaran diproses melalui Duitku Payment Gateway.
        </p>
      </DialogContent>
    </Dialog>
  );
}
