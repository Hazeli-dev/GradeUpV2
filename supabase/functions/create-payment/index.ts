
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// =====================================================
// HMAC-SHA256
// =====================================================

async function generateHmacSha256Signature(
  message: string,
  secret: string
): Promise<string> {
  const encoder = new TextEncoder();

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    {
      name: "HMAC",
      hash: "SHA-256",
    },
    false,
    ["sign"]
  );

  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message)
  );

  return Array.from(new Uint8Array(signatureBuffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

// =====================================================
// WAKTU JAKARTA UNTUK DUITKU
// =====================================================

function getJakartaDateTime(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return (
    `${values.year}-${values.month}-${values.day} ` +
    `${values.hour}:${values.minute}:${values.second}`
  );
}

// =====================================================
// JSON RESPONSE
// =====================================================

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

// =====================================================
// PEMETAAN ERROR PROMO
// =====================================================

function getPromoErrorResponse(errorMessage: string) {
  const promoErrorMessages: Record<string, string> = {
    PROMO_NOT_FOUND:
      "Kode promo tidak ditemukan.",

    PROMO_INACTIVE:
      "Kode promo sudah tidak aktif.",

    PROMO_NOT_STARTED:
      "Kode promo belum memasuki masa berlaku.",

    PROMO_EXPIRED:
      "Masa berlaku kode promo sudah berakhir.",

    PROMO_NOT_ASSIGNED:
      "Kode promo ini tidak tersedia untuk akun Anda.",

    PROMO_MINIMUM_NOT_MET:
      "Minimum transaksi untuk menggunakan promo belum terpenuhi.",

    PROMO_USAGE_LIMIT_REACHED:
      "Kuota penggunaan kode promo sudah habis.",

    PROMO_USER_LIMIT_REACHED:
      "Kode promo ini sudah pernah digunakan oleh akun Anda dan hanya dapat digunakan satu kali.",

    PROMO_INVALID_CONFIGURATION:
      "Konfigurasi kode promo tidak valid. Silakan hubungi administrator.",

    PROMO_INVALID_PERCENTAGE:
      "Persentase diskon promo tidak valid.",

    PAYMENT_PENDING_LIMIT:
      "Masih ada invoice yang belum dibayar. Selesaikan atau tunggu invoice sebelumnya kedaluwarsa, lalu coba lagi.",

    PAYMENT_RATE_LIMIT:
      "Terlalu banyak percobaan pembayaran. Silakan coba lagi setelah satu jam.",

    PROMO_INVALID_DISCOUNT_AMOUNT:
      "Nominal diskon promo tidak valid.",
  };

  for (const [code, message] of Object.entries(
    promoErrorMessages
  )) {
    if (errorMessage.includes(code)) {
      return {
        code,
        message,
      };
    }
  }

  return null;
}


// =====================================================
// KEBIJAKAN METODE PAKET MURAH
// Paket di bawah ambang hanya QRIS/e-wallet berbiaya
// persen/rendah; VA/retail/kartu berbiaya tetap ditolak.
// Daftar kode sama dengan src/utils/payment-methods.ts.
// Ambang dari system_settings "payment_method_policy",
// bawaan Rp20.000 bila belum diatur admin.
// =====================================================

const DEFAULT_CHEAP_PLAN_THRESHOLD_IDR = 20_000;

const CHEAP_PLAN_ALLOWED_METHODS = new Set([
  "SP", "NQ", "SQ", "GQ", "DQ", "LQ", // QRIS
  "OV", "SA", "DA", "LA", "SL", "OL", // e-wallet
]);

function isCheapPlanAmount(amount: number, threshold: number) {
  return amount > 0 && threshold > 0 && amount < threshold;
}

function isMethodAllowedForAmount(
  paymentMethod: string,
  amount: number,
  threshold: number,
) {
  if (!isCheapPlanAmount(amount, threshold)) return true;
  return CHEAP_PLAN_ALLOWED_METHODS.has(
    paymentMethod.trim().toUpperCase(),
  );
}

async function getCheapPlanThreshold(
  supabaseAdmin: {
    from: (table: string) => {
      select: (columns: string) => {
        eq: (column: string, value: string) => {
          maybeSingle: () => Promise<{
            data: { value: unknown } | null;
            error: unknown;
          }>;
        };
      };
    };
  },
): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin
      .from("system_settings")
      .select("value")
      .eq("key", "payment_method_policy")
      .maybeSingle();
    if (error || !data?.value || typeof data.value !== "object") {
      return DEFAULT_CHEAP_PLAN_THRESHOLD_IDR;
    }
    const value = data.value as Record<string, unknown>;
    if (value.enabled === false) return 0;
    const threshold = Number(value.cheap_threshold_idr);
    return Number.isSafeInteger(threshold) && threshold > 0
      ? threshold
      : DEFAULT_CHEAP_PLAN_THRESHOLD_IDR;
  } catch {
    return DEFAULT_CHEAP_PLAN_THRESHOLD_IDR;
  }
}

// =====================================================
// REQUEST DUITKU PAYMENT METHODS
// =====================================================

async function getDuitkuPaymentMethods(
  merchantCode: string,
  apiKey: string,
  amount: number,
  environment: string
) {
  const datetime = getJakartaDateTime();

  const signature = await generateHmacSha256Signature(
    `${merchantCode}${amount}${datetime}`,
    apiKey
  );

  const endpoint =
    environment === "production"
      ? "https://passport.duitku.com/webapi/api/merchant/paymentmethod/getpaymentmethod"
      : "https://sandbox.duitku.com/webapi/api/merchant/paymentmethod/getpaymentmethod";

  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    15000
  );

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        merchantcode: merchantCode,
        amount,
        datetime,
        signature,
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);

    return {
      httpOk: response.ok,
      data,
    };
  } finally {
    clearTimeout(timeout);
  }
}

// =====================================================
// MAIN HANDLER
// =====================================================

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  try {
    if (req.method !== "POST") {
      return jsonResponse(
        { error: "Method Not Allowed" },
        405
      );
    }

    // =================================================
    // 1. VALIDASI AUTHORIZATION DAN ENVIRONMENT
    // =================================================

    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return jsonResponse(
        { error: "Missing Authorization header" },
        401
      );
    }

    const supabaseUrl =
      Deno.env.get("SUPABASE_URL") ?? "";

    const supabaseAnonKey =
      Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    const supabaseServiceKey =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    const merchantCode =
      Deno.env.get("DUITKU_MERCHANT_CODE") ?? "";

    const apiKey =
      Deno.env.get("DUITKU_API_KEY") ?? "";

    const duitkuEnv = (
      Deno.env.get("DUITKU_ENV") ?? "sandbox"
    ).toLowerCase();

    const frontendUrl =
      Deno.env.get("FRONTEND_URL") ??
      "https://www.gradeup.web.id";

    if (
      !supabaseUrl ||
      !supabaseAnonKey ||
      !supabaseServiceKey
    ) {
      console.error("Supabase environment variables incomplete.");

      return jsonResponse(
        {
          error: "Konfigurasi server Supabase belum lengkap.",
        },
        500
      );
    }

    if (!merchantCode || !apiKey) {
      console.error("Duitku environment variables incomplete.");

      return jsonResponse(
        {
          error: "Konfigurasi Duitku belum lengkap.",
        },
        500
      );
    }

    if (
      duitkuEnv !== "sandbox" &&
      duitkuEnv !== "production"
    ) {
      return jsonResponse(
        {
          error: "Konfigurasi environment Duitku tidak valid.",
        },
        500
      );
    }

    // =================================================
    // 2. SUPABASE CLIENT
    // =================================================

    const supabaseClient = createClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        global: {
          headers: {
            Authorization: authHeader,
          },
        },
      }
    );

    const supabaseAdmin = createClient(
      supabaseUrl,
      supabaseServiceKey
    );

    // Validasi sesi pengguna.
    const {
      data: { user },
      error: userError,
    } = await supabaseClient.auth.getUser();

    if (userError || !user) {
      return jsonResponse(
        { error: "Unauthorized" },
        401
      );
    }

    // =================================================
    // 3. VALIDASI REQUEST
    // =================================================

    const body = await req.json();

    const planId = body.plan_id || body.planId;

    const inputPaymentMethod =
      body.payment_method ?? body.paymentMethod;

    const rawPromoCode =
      body.promo_code ?? body.promoCode ?? null;

    if (
      !planId ||
      typeof planId !== "string"
    ) {
      return jsonResponse(
        { error: "Valid plan_id is required" },
        400
      );
    }

    // Pengguna wajib memilih metode pembayaran.
    if (
      typeof inputPaymentMethod !== "string" ||
      !inputPaymentMethod.trim() ||
      inputPaymentMethod.length > 20
    ) {
      return jsonResponse(
        {
          error: "Silakan pilih metode pembayaran.",
        },
        400
      );
    }

    const paymentMethod = inputPaymentMethod.trim();

    if (
      rawPromoCode !== null &&
      typeof rawPromoCode !== "string"
    ) {
      return jsonResponse(
        { error: "Invalid promo code" },
        400
      );
    }

    const promoCode =
      typeof rawPromoCode === "string"
        ? rawPromoCode.trim()
        : null;

    if (promoCode && promoCode.length > 50) {
      return jsonResponse(
        {
          error: "Kode promo terlalu panjang.",
        },
        400
      );
    }

    // =================================================
    // 4. VALIDASI PAKET PREMIUM
    // =================================================

    const {
      data: plan,
      error: planError,
    } = await supabaseAdmin
      .from("premium_plans")
      .select(
        "id, code, name, price, duration_months, is_active"
      )
      .eq("id", planId)
      .eq("is_active", true)
      .single();

    if (planError || !plan) {
      return jsonResponse(
        { error: "Active plan not found" },
        404
      );
    }

    const originalPlanAmount = Math.round(
      Number(plan.price)
    );

    if (
      !Number.isSafeInteger(originalPlanAmount) ||
      originalPlanAmount <= 0 ||
      !plan.duration_months ||
      plan.duration_months <= 0
    ) {
      return jsonResponse(
        { error: "Invalid plan configuration" },
        400
      );
    }

    // =================================================
    // 5. VALIDASI METODE PEMBAYARAN DUITKU
    // =================================================

    const cheapThreshold =
      await getCheapPlanThreshold(supabaseAdmin);

    if (
      !isMethodAllowedForAmount(
        paymentMethod,
        originalPlanAmount,
        cheapThreshold
      )
    ) {
      return jsonResponse(
        {
          error:
            "Untuk paket ini pembayaran via QRIS/e-wallet. Silakan pilih metode QRIS atau e-wallet.",
          code: "PAYMENT_METHOD_RESTRICTED_CHEAP_PLAN",
        },
        400
      );
    }

    let methodResult;

    try {
      methodResult = await getDuitkuPaymentMethods(
        merchantCode,
        apiKey,
        originalPlanAmount,
        duitkuEnv
      );
    } catch (error) {
      console.error(
        "Duitku payment method request error:",
        error instanceof Error
          ? error.message
          : "Unknown error"
      );

      return jsonResponse(
        {
          error:
            "Tidak dapat menghubungi Duitku untuk memeriksa metode pembayaran.",
        },
        502
      );
    }

    const methodData = methodResult.data;

    if (
      !methodResult.httpOk ||
      String(methodData?.responseCode) !== "00" ||
      !Array.isArray(methodData?.paymentFee)
    ) {
      console.error(
        "Duitku payment method validation failed:",
        {
          responseCode: methodData?.responseCode,
          responseMessage: methodData?.responseMessage,
        }
      );

      return jsonResponse(
        {
          error:
            "Metode pembayaran belum dapat diverifikasi ke Duitku. Silakan coba lagi sebentar lagi.",
          code: "DUITKU_METHOD_CHECK_FAILED",
        },
        502
      );
    }

    const isPaymentMethodAvailable =
      methodData.paymentFee.some(
        (item: { paymentMethod?: string }) =>
          item.paymentMethod === paymentMethod
      );

    if (!isPaymentMethodAvailable) {
      return jsonResponse(
        {
          error:
            "Metode pembayaran tersebut belum tersedia. Silakan pilih metode lain.",
        },
        400
      );
    }

    // =================================================
    // 6. BUAT MERCHANT ORDER ID
    // =================================================

    const merchantOrderId =
      `PREM-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;

    // =================================================
    // 7. RESERVASI TRANSAKSI + VALIDASI PROMO
    // =================================================

    const {
      data: reservation,
      error: reservationError,
    } = await supabaseAdmin.rpc(
      "reserve_duitku_transaction_with_promo",
      {
        p_user_id: user.id,
        p_plan_id: plan.id,
        p_merchant_order_id: merchantOrderId,
        p_payment_method: paymentMethod,
        p_promo_code: promoCode,
      }
    );

    if (reservationError) {
      console.error(
        "Transaction reservation RPC failed:",
        {
          code: reservationError.code,
          message: reservationError.message,
          details: reservationError.details,
          hint: reservationError.hint,
        }
      );

      const promoError = getPromoErrorResponse(
        reservationError.message || ""
      );

      if (promoError) {
        return jsonResponse(
          {
            error: promoError.message,
            code: promoError.code,
          },
          400
        );
      }

      return jsonResponse(
        {
          error:
            "Gagal membuat reservasi transaksi. Silakan coba lagi.",
          code: "RESERVATION_FAILED",
        },
        500
      );
    }

    if (!reservation?.success) {
      const reservationMessage =
        typeof reservation?.error === "string"
          ? reservation.error
          : typeof reservation?.message === "string"
            ? reservation.message
            : "Reservasi transaksi gagal. Periksa kode promo dan paket Premium.";

      const promoError = getPromoErrorResponse(
        reservationMessage
      );

      return jsonResponse(
        {
          error: promoError?.message || reservationMessage,
          code: promoError?.code || "RESERVATION_FAILED",
        },
        400
      );
    }

    // =================================================
    // 8. VALIDASI NOMINAL DARI DATABASE
    // =================================================

    const paymentAmount = Number(
      reservation.payment_amount
    );

    const originalAmount = Number(
      reservation.original_amount ?? originalPlanAmount
    );

    const discountAmount = Number(
      reservation.discount_amount ?? 0
    );

    if (
      !Number.isSafeInteger(paymentAmount) ||
      paymentAmount <= 0 ||
      !Number.isSafeInteger(originalAmount) ||
      originalAmount <= 0 ||
      !Number.isSafeInteger(discountAmount) ||
      discountAmount < 0
    ) {
      console.error(
        "Invalid reservation amount returned by database:",
        reservation
      );

      return jsonResponse(
        {
          error:
            "Nominal transaksi tidak valid. Silakan hubungi administrator.",
          merchant_order_id: merchantOrderId,
          reservation_status: "pending",
        },
        500
      );
    }

    // Kode promo bisa menurunkan nominal akhir ke bawah ambang;
    // metode berbiaya tetap tetap ditolak dan reservasi dibatalkan
    // agar kuota promo bebas kembali.
    if (
      !isMethodAllowedForAmount(
        paymentMethod,
        paymentAmount,
        cheapThreshold
      )
    ) {
      const { error: cancelError } = await supabaseAdmin.rpc(
        "cancel_duitku_transaction_reservation",
        {
          p_user_id: user.id,
          p_merchant_order_id: merchantOrderId,
          p_failure_code: "PAYMENT_METHOD_RESTRICTED_CHEAP_PLAN",
        }
      );

      if (cancelError) {
        console.error("Failed to cancel restricted reservation:", {
          merchantOrderId,
          message: cancelError.message,
        });
      }

      return jsonResponse(
        {
          error:
            "Untuk nominal ini pembayaran via QRIS/e-wallet. Silakan pilih metode QRIS atau e-wallet.",
          code: "PAYMENT_METHOD_RESTRICTED_CHEAP_PLAN",
        },
        400
      );
    }

    // =================================================
    // 9. INQUIRY DUITKU
    // =================================================

    const signatureStr =
      `${merchantCode}${merchantOrderId}${paymentAmount}`;

    const signature =
      await generateHmacSha256Signature(
        signatureStr,
        apiKey
      );

    const duitkuEndpoint =
      duitkuEnv === "production"
        ? "https://passport.duitku.com/webapi/api/merchant/v2/inquiry"
        : "https://sandbox.duitku.com/webapi/api/merchant/v2/inquiry";

    const duitkuPayload = {
      merchantCode,
      paymentAmount,
      paymentMethod,
      merchantOrderId,
      productDetails: `Langganan ${plan.name} - GradeUp`,
      email: user.email || "user@gradeup.id",
      additionalParam: "",
      merchantUserInfo: user.id,
      customerVaName:
        user.user_metadata?.full_name || "Siswa GradeUp",
      callbackUrl:
        `${supabaseUrl}/functions/v1/duitku-callback`,
      returnUrl:
        `${frontendUrl}/pricing?payment=success&order_id=${merchantOrderId}`,
      expiryPeriod: 60,
      signature,
    };

    const inquiryController = new AbortController();

    const inquiryTimeout = setTimeout(
      () => inquiryController.abort(),
      20000
    );

    let duitkuRes: Response;
    let duitkuData: Record<string, unknown> | null;

    try {
      duitkuRes = await fetch(duitkuEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(duitkuPayload),
        signal: inquiryController.signal,
      });

      duitkuData = await duitkuRes.json().catch(() => null);
    } catch (inquiryError) {
      // Timeout/network errors are ambiguous: Duitku may have created an invoice
      // even if the response was lost. Keep the reservation pending for reconciliation.
      console.error("Duitku inquiry request failed; reservation retained:", {
        merchantOrderId,
        message:
          inquiryError instanceof Error
            ? inquiryError.message
            : "Unknown error",
      });

      return jsonResponse(
        {
          error:
            "Respons Duitku belum dapat dipastikan. Transaksi dipertahankan untuk pemeriksaan administrator.",
          merchant_order_id: merchantOrderId,
          reservation_status: "pending",
        },
        502
      );
    } finally {
      clearTimeout(inquiryTimeout);
    }

    const explicitDuitkuRejection =
      typeof duitkuData?.statusCode === "string" &&
      duitkuData.statusCode !== "00";

    if (!duitkuRes.ok || explicitDuitkuRejection) {
      // Only a definitive non-success Duitku status proves that no invoice was created.
      if (explicitDuitkuRejection) {
        const { error: cancelError } = await supabaseAdmin.rpc(
          "cancel_duitku_transaction_reservation",
          {
            p_user_id: user.id,
            p_merchant_order_id: merchantOrderId,
            p_failure_code: duitkuData.statusCode as string,
          }
        );

        if (cancelError) {
          console.error("Failed to cancel rejected Duitku reservation:", {
            merchantOrderId,
            message: cancelError.message,
          });
        }
      }

      console.error(
        "Duitku inquiry failed:",
        {
          httpStatus: duitkuRes.status,
          statusCode: duitkuData?.statusCode,
          statusMessage: duitkuData?.statusMessage,
        }
      );

      return jsonResponse(
        {
          // Pesan mentah Duitku (Inggris) tidak diteruskan ke
          // siswa; statusCode tetap dicatat di log server.
          error:
            "Pembayaran belum dapat dibuat dengan metode tersebut. Silakan pilih metode pembayaran lain.",
          code: "DUITKU_REJECTED",
          merchant_order_id: merchantOrderId,
          reservation_status: "pending",
          original_amount: originalAmount,
          discount_amount: discountAmount,
          payment_amount: paymentAmount,
          promo_code: promoCode,
        },
        502
      );
    }

    const paymentUrl = duitkuData?.paymentUrl;
    const reference = duitkuData?.reference;

    if (
      typeof paymentUrl !== "string" ||
      !paymentUrl
    ) {
      console.error(
        "Duitku response has no paymentUrl:",
        duitkuData
      );

      return jsonResponse(
        {
          error:
            "Duitku tidak mengembalikan payment URL. Reservasi tetap tercatat.",
          merchant_order_id: merchantOrderId,
          reservation_status: "pending",
          original_amount: originalAmount,
          discount_amount: discountAmount,
          payment_amount: paymentAmount,
          promo_code: promoCode,
        },
        502
      );
    }

    // =================================================
    // 10. FINALISASI CATATAN TRANSAKSI
    // =================================================

    const {
      data: finalizeResult,
      error: finalizeError,
    } = await supabaseAdmin.rpc(
      "finalize_duitku_transaction",
      {
        p_user_id: user.id,
        p_merchant_order_id: merchantOrderId,
        p_payment_url: paymentUrl,
        p_reference:
          typeof reference === "string"
            ? reference
            : null,
        p_raw_response: duitkuData,
      }
    );

    if (
      finalizeError ||
      !finalizeResult?.success
    ) {
      console.error(
        "Transaction finalize failed:",
        finalizeError
      );

      return jsonResponse(
        {
          error:
            "Invoice mungkin sudah dibuat Duitku, tetapi finalisasi database gagal. Hubungi administrator.",
          merchant_order_id: merchantOrderId,
          reservation_status: "pending",
          original_amount: originalAmount,
          discount_amount: discountAmount,
          payment_amount: paymentAmount,
          promo_code: promoCode,
        },
        500
      );
    }

    // =================================================
    // 11. RESPONSE KE FRONTEND
    // =================================================

    return jsonResponse({
      success: true,
      payment_url: paymentUrl,
      merchant_order_id: merchantOrderId,
      reference,
      statusCode: duitkuData.statusCode,

      original_amount: originalAmount,
      discount_amount: discountAmount,
      payment_amount: paymentAmount,
      promo_code: promoCode,
    });

  } catch (err) {
    console.error(
      "Unhandled create-payment error:",
      err instanceof Error
        ? err.message
        : "Unknown error"
    );

    return jsonResponse(
      {
        error:
          err instanceof Error && err.name === "AbortError"
            ? "Permintaan ke Duitku melewati batas waktu. Silakan coba lagi."
            : "Terjadi kesalahan pada server pembayaran. Silakan coba lagi sebentar lagi.",
      },
      500
    );
  }
});
