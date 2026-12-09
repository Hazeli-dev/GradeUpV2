import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, Crown, Loader2, Minus, RefreshCw } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { pricingPlans } from "@/data/marketing";
import { formatRupiah } from "@/utils/format";
import { discountPercent } from "@/utils/pricing";
import {
  CHEAP_PLAN_METHOD_NOTICE,
  isCheapPlanAmount,
} from "@/utils/payment-methods";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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

export function PricingCards() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [plans, setPlans] = useState<PremiumPlan[]>([]);
  // Angka nyata katalog untuk tabel perbandingan (dimuat dari data,
  // bukan ditulis tangan, agar tidak basi saat materi bertambah).
  const [catalogCounts, setCatalogCounts] = useState<{
    courses: number;
    freeCourses: number;
    lessons: number;
    exams: number;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingError, setLoadingError] = useState("");
  const [checkoutPlanId, setCheckoutPlanId] = useState<string | null>(null);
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

  // Memuat jumlah kursus, pelajaran, dan paket ujian terbit.
  useEffect(() => {
    let mounted = true;

    async function loadCounts() {
      const [courses, freeCourses, exams, lessonCounts] =
        await Promise.all([
          supabase
            .from("courses")
            .select("id", { count: "exact", head: true })
            .eq("status", "Published"),
          supabase
            .from("courses")
            .select("id", { count: "exact", head: true })
            .eq("status", "Published")
            .eq("premium", false),
          // Jumlah paket ujian lewat RPC agregat: count langsung dari
          // client terbatasi RLS (siswa login hanya membaca paket
          // kelasnya), sehingga angkanya salah. RPC hanya
          // mengembalikan total paket terbit.
          supabase.rpc("get_published_exam_package_count"),
          supabase.rpc("get_course_lesson_counts"),
        ]);

      if (!mounted) return;
      if (
        courses.error ||
        freeCourses.error ||
        exams.error ||
        lessonCounts.error
      ) {
        // Angka gagal dimuat: tabel tetap tampil tanpa angka,
        // bukan dengan angka karangan.
        return;
      }

      const lessons = (
        (lessonCounts.data ?? []) as { lesson_count: number }[]
      ).reduce((total, row) => total + Number(row.lesson_count || 0), 0);

      setCatalogCounts({
        courses: courses.count ?? 0,
        freeCourses: freeCourses.count ?? 0,
        lessons,
        exams: Number(exams.data ?? 0),
      });
    }

    loadCounts();

    return () => {
      mounted = false;
    };
  }, []);

  // Membuat transaksi pembayaran Duitku.
  const handleChoosePlan = async (plan: PremiumPlan) => {
    if (checkoutPlanId) return;

    setMessage("");
    setPaymentStatus(null);
    setLastInvoice("");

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

    setCheckoutPlanId(plan.id);

    try {
      const { data, error } = await supabase.functions.invoke(
        "create-payment",
        {
          body: {
            plan_id: plan.id,
            // Paket murah langsung QRIS (SP); paket lain kartu (VC)
            // seperti sebelumnya. Server menolak metode berbiaya
            // tetap untuk paket di bawah ambang.
            payment_method: isCheapPlanAmount(
              Math.round(Number(plan.price))
            )
              ? "SP"
              : "VC",
          },
        }
      );

      if (error) {
        console.error("Create payment error:", error);
        throw new Error(
          error.message || "Gagal membuat transaksi pembayaran."
        );
      }

      if (!data?.payment_url) {
        throw new Error(
          data?.error || "URL pembayaran tidak diterima dari Duitku."
        );
      }

      const merchantOrderId =
        typeof data.merchant_order_id === "string"
          ? data.merchant_order_id
          : typeof data.order_id === "string"
            ? data.order_id
            : null;

      if (merchantOrderId) {
        setLastInvoice(merchantOrderId);
      }

      // Redirect langsung ke hosted checkout Duitku
      window.location.href = data.payment_url;
    } catch (error) {
      console.error("Checkout error:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat memproses pembayaran."
      );

      setCheckoutPlanId(null);
    }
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
          result?.error || "Status pembayaran belum dapat diperiksa."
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
            `Status pembayaran: ${status || "belum diketahui"}.`
          );
      }
    } catch (error) {
      console.error("Check payment status error:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat memeriksa pembayaran."
      );
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const freePlan = pricingPlans.find((plan) => plan.price === 0);

  // Perbandingan Gratis vs Premium sesuai gating nyata:
  // yang terkunci Premium hanya materi kursus Premium dan paket
  // ujian (seluruh paket ujian terbit adalah Premium). Fitur
  // belajar lain terbuka untuk akun Gratis yang sudah daftar.
  const fmt = (n: number) => n.toLocaleString("id-ID");
  const comparisonRows: {
    feature: string;
    free: string | boolean;
    premium: string | boolean;
  }[] = [
    {
      feature: "Materi belajar",
      free: catalogCounts
        ? `${fmt(catalogCounts.freeCourses)} kursus gratis SD fase awal`
        : "Kursus gratis SD fase awal",
      premium: catalogCounts
        ? `Semua ${fmt(catalogCounts.courses)} kursus · ${fmt(catalogCounts.lessons)} pelajaran SD, SMP & SMA`
        : "Semua kursus SD, SMP & SMA",
    },
    {
      feature: "Paket ujian & try out",
      free: false,
      premium: catalogCounts
        ? `${fmt(catalogCounts.exams)} paket ujian SD, SMP & SMA`
        : "Paket ujian SD, SMP & SMA",
    },
    {
      feature: "Pembahasan setiap soal ujian",
      free: false,
      premium: true,
    },
    {
      feature: "Ulangi soal yang salah sampai bisa",
      free: false,
      premium: true,
    },
    {
      feature: "Coba soal gratis tanpa daftar",
      free: true,
      premium: true,
    },
    {
      feature: "Target belajar mingguan, streak, XP & badge",
      free: true,
      premium: true,
    },
    {
      feature: "Rekomendasi materi sesuai kelas",
      free: true,
      premium: true,
    },
    {
      feature: "Game belajar (Matematika Kilat, Teka-Teki Silang, dll.)",
      free: true,
      premium: true,
    },
    {
      feature: "Sertifikat kursus & laporan untuk orang tua",
      free: true,
      premium: true,
    },
    {
      feature: "Riwayat pembayaran, invoice & email bukti bayar",
      free: false,
      premium: true,
    },
    {
      feature: "Pengingat sebelum Premium berakhir",
      free: false,
      premium: true,
    },
  ];
  const hasAnyPromo = plans.some(
    (plan) =>
      discountPercent(plan.price, plan.compare_at_price) !== null ||
      Boolean(plan.promo_label?.trim())
  );

  return (
    <div className="mx-auto max-w-6xl">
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
                  {paymentStatus.database_status || "-"}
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
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {/* Paket gratis */}
          {freePlan && (
            <div className="relative flex flex-col rounded-3xl border bg-card p-7 shadow-soft transition-all duration-300 hover:-translate-y-1">
              <h3 className="text-lg font-bold">
                {freePlan.name}
              </h3>

              <p className="mt-1 text-sm text-muted-foreground">
                {freePlan.description}
              </p>

              <p className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold tracking-tight">
                  {formatRupiah(0)}
                </span>

                <span className="text-sm text-muted-foreground">
                  {freePlan.period}
                </span>
              </p>

              <ul className="mt-6 flex-1 space-y-3 text-sm">
                {freePlan.features.map((feature) => (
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

          {/* Paket Premium */}
          {plans.map((plan) => {
            const planFeatures = Array.isArray(plan.features)
              ? plan.features.filter(
                  (feature): feature is string =>
                    typeof feature === "string" &&
                    feature.trim().length > 0
                )
              : [];
            // Bila admin belum mengisi daftar fitur paket, tampilkan
            // fitur Premium yang memang terbuka, bukan kartu kosong.
            const features =
              planFeatures.length > 0
                ? planFeatures
                : [
                    "Semua materi SD, SMP & SMA",
                    catalogCounts
                      ? `${catalogCounts.exams.toLocaleString("id-ID")} paket ujian + pembahasan`
                      : "Paket ujian + pembahasan",
                    "Ulangi soal yang salah sampai bisa",
                    "Sertifikat, laporan orang tua & pengingat Premium",
                  ];

            const hemat = discountPercent(
              plan.price,
              plan.compare_at_price
            );
            const promoLabel = plan.promo_label?.trim() || null;
            const isPopular = plan.code === "quarterly";
            const isSelected = selectedPlanId === plan.id;
            const isProcessing = checkoutPlanId === plan.id;

            return (
              <div
                key={plan.id}
                className={cn(
                  "relative flex flex-col rounded-3xl border bg-card p-7 shadow-soft transition-all duration-300 hover:-translate-y-1",
                  isPopular && "border-primary shadow-glow",
                  isSelected && "ring-2 ring-primary"
                )}
              >
                {isPopular && (
                  <Badge
                    variant="solid"
                    className="absolute -top-3 left-1/2 -translate-x-1/2 bg-brand-gradient px-3 py-1 text-[11px] tracking-wider"
                  >
                    <Crown className="mr-1 h-3 w-3" />
                    POPULER
                  </Badge>
                )}

                <h3 className="text-lg font-bold">
                  {plan.name}
                </h3>

                <p className="mt-1 min-h-10 text-sm text-muted-foreground">
                  {plan.description}
                </p>

                {hasAnyPromo && (
                  <div className="mt-5 flex min-h-6 flex-wrap items-center gap-2">
                    {hemat !== null && (
                      <>
                        <span className="text-sm font-medium text-muted-foreground line-through">
                          {formatRupiah(Number(plan.compare_at_price))}
                        </span>
                        <Badge
                          variant="solid"
                          className="bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white"
                        >
                          Hemat {hemat}%
                        </Badge>
                      </>
                    )}
                    {promoLabel && (
                      <Badge
                        variant="outline"
                        className="border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                      >
                        {promoLabel}
                      </Badge>
                    )}
                  </div>
                )}

                <p
                  className={cn(
                    "flex items-baseline gap-1",
                    hasAnyPromo ? "mt-1" : "mt-6"
                  )}
                >
                  <span className="text-4xl font-extrabold tracking-tight">
                    {formatRupiah(Number(plan.price))}
                  </span>

                  <span className="text-sm font-medium text-muted-foreground">
                    / {plan.duration_months} bulan
                  </span>
                </p>

                <ul className="mt-6 flex-1 space-y-3 text-sm">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-soft text-primary dark:text-accent">
                      <Check
                        className="h-3 w-3"
                        strokeWidth={3.5}
                      />
                    </span>

                    Akses Premium selama {plan.duration_months} bulan
                  </li>

                  {features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2.5"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-soft text-primary dark:text-accent">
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
                  variant={isPopular ? "default" : "outline"}
                  size="lg"
                  className="mt-8 w-full"
                  disabled={Boolean(checkoutPlanId)}
                  onClick={() => handleChoosePlan(plan)}
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Menyiapkan pembayaran...
                    </>
                  ) : isSelected ? (
                    "Lanjutkan Pembayaran"
                  ) : (
                    "Pilih Paket"
                  )}
                </Button>

                {isCheapPlanAmount(
                  Math.round(Number(plan.price))
                ) && (
                  <p className="mt-3 text-center text-xs font-medium text-primary">
                    {CHEAP_PLAN_METHOD_NOTICE}
                  </p>
                )}
              </div>
            );
          })}
        </div>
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
        </div>
      )}

      {!isLoading && !loadingError && plans.length === 0 && (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Belum ada paket Premium yang tersedia.
        </p>
      )}
    </div>
  );
}
