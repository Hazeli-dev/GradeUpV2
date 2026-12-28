
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (
  body: Record<string, unknown>,
  status = 200,
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });

// Format waktu sesuai zona waktu Jakarta.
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
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`;
}

// HMAC-SHA256 dengan hasil hexadecimal lowercase.
async function createHmacSha256(
  message: string,
  secret: string,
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
    ["sign"],
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message),
  );

  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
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

interface DuitkuPaymentMethod {
  paymentMethod: string;
  paymentName: string;
  paymentImage?: string;
  totalFee?: string | number;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      {
        success: false,
        error: "Method tidak diizinkan.",
      },
      405,
    );
  }

  try {
    // Wajib login: anon key saja tidak cukup. Halaman harga sudah
    // mengarahkan pengguna belum login ke /login sebelum modal
    // pembayaran dibuka, jadi auth ini tidak merusak alur publik.
    const authHeader = req.headers.get("Authorization");
    const supabaseUrlAuth = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    if (!authHeader || !supabaseUrlAuth || !supabaseAnonKey) {
      return jsonResponse(
        { success: false, error: "Silakan login terlebih dahulu." },
        401,
      );
    }
    const supabaseAuth = createClient(supabaseUrlAuth, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: userError,
    } = await supabaseAuth.auth.getUser();
    if (userError || !user) {
      return jsonResponse(
        { success: false, error: "Silakan login terlebih dahulu." },
        401,
      );
    }

    // Ambil konfigurasi dari Supabase Secrets.
    const merchantCode = Deno.env.get("DUITKU_MERCHANT_CODE");
    const apiKey = Deno.env.get("DUITKU_API_KEY");
    const environment = (
      Deno.env.get("DUITKU_ENV") || "sandbox"
    ).toLowerCase();

    if (!merchantCode || !apiKey) {
      console.error("Konfigurasi Duitku belum lengkap.");

      return jsonResponse(
        {
          success: false,
          error: "Konfigurasi pembayaran belum tersedia.",
        },
        500,
      );
    }

    if (!["sandbox", "production"].includes(environment)) {
      return jsonResponse(
        {
          success: false,
          error: "Konfigurasi environment Duitku tidak valid.",
        },
        500,
      );
    }

    // Nominal digunakan Duitku untuk menghitung biaya kanal.
    const body = await req.json().catch(() => null);
    const amount = Number(body?.amount);

    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      amount > 1_000_000_000
    ) {
      return jsonResponse(
        {
          success: false,
          error: "Nominal pembayaran tidak valid.",
        },
        400,
      );
    }

    // Nominal hanya boleh harga paket Premium aktif, agar fungsi
    // ini tidak dipakai menandatangani request Duitku nominal bebas.
    const supabaseServiceKeyEarly =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!supabaseServiceKeyEarly) {
      return jsonResponse(
        { success: false, error: "Konfigurasi pembayaran belum tersedia." },
        500,
      );
    }
    const { data: activePlans, error: plansError } = await createClient(
      supabaseUrlAuth,
      supabaseServiceKeyEarly,
    )
      .from("premium_plans")
      .select("price")
      .eq("is_active", true);
    if (
      plansError ||
      !Array.isArray(activePlans) ||
      !activePlans.some(
        (plan: { price: unknown }) => Math.round(Number(plan.price)) === amount,
      )
    ) {
      return jsonResponse(
        { success: false, error: "Nominal pembayaran tidak valid." },
        400,
      );
    }

    const datetime = getJakartaDateTime();

    // Format signature sesuai dokumentasi Duitku:
    // merchantCode + amount + datetime
    const stringToSign =
      `${merchantCode}${amount}${datetime}`;

    const signature = await createHmacSha256(
      stringToSign,
      apiKey,
    );

    const endpoint =
      environment === "production"
        ? "https://passport.duitku.com/webapi/api/merchant/paymentmethod/getpaymentmethod"
        : "https://sandbox.duitku.com/webapi/api/merchant/paymentmethod/getpaymentmethod";

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      15000,
    );

    let duitkuResponse: Response;

    try {
      duitkuResponse = await fetch(endpoint, {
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
    } finally {
      clearTimeout(timeout);
    }

    const result = await duitkuResponse.json().catch(() => null);

    if (!duitkuResponse.ok) {
      console.error("Duitku Get Payment Method HTTP error:", {
        status: duitkuResponse.status,
        message: result?.Message || result?.message || null,
      });

      return jsonResponse(
        {
          success: false,
          error: "Gagal mengambil metode pembayaran dari Duitku.",
        },
        502,
      );
    }

    if (String(result?.responseCode) !== "00") {
      console.error("Duitku Get Payment Method rejected:", {
        responseCode: result?.responseCode,
        responseMessage: result?.responseMessage,
      });

      return jsonResponse(
        {
          success: false,
          error:
            result?.responseMessage ||
            "Duitku belum dapat memberikan daftar metode pembayaran.",
          response_code: result?.responseCode || null,
        },
        502,
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const cheapThreshold =
      supabaseUrl && supabaseServiceKey
        ? await getCheapPlanThreshold(
            createClient(supabaseUrl, supabaseServiceKey),
          )
        : DEFAULT_CHEAP_PLAN_THRESHOLD_IDR;
    const restricted = isCheapPlanAmount(amount, cheapThreshold);

    const paymentMethods = Array.isArray(result?.paymentFee)
  ? result.paymentFee
      .filter(
        (item: DuitkuPaymentMethod) =>
          typeof item.paymentMethod === "string" &&
          typeof item.paymentName === "string" &&
          isMethodAllowedForAmount(
            item.paymentMethod,
            amount,
            cheapThreshold,
          ),
      )
      .map((item: DuitkuPaymentMethod) => ({
        payment_method: item.paymentMethod,
        payment_name: item.paymentName,
        payment_image:
          typeof item.paymentImage === "string"
            ? item.paymentImage
            : null,
        total_fee:
          item.totalFee !== undefined
            ? Number(item.totalFee)
            : 0,
      }))
  : [];

    return jsonResponse({
      success: true,
      environment,
      amount,
      total: paymentMethods.length,
      cheap_threshold_idr: cheapThreshold,
      restricted,
      notice: restricted
        ? "Untuk paket ini pembayaran via QRIS/e-wallet."
        : null,
      payment_methods: paymentMethods,
    });
  } catch (error) {
    console.error(
      "Get payment methods error:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return jsonResponse(
      {
        success: false,
        error:
          error instanceof Error && error.name === "AbortError"
            ? "Permintaan ke Duitku melewati batas waktu."
            : "Terjadi kesalahan saat mengambil metode pembayaran.",
      },
      500,
    );
  }
});
