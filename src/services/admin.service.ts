
import { supabase } from "@/lib/supabase";
import { delay } from "./delay";

// =====================================================
// KONFIGURASI DUITKU
// =====================================================

// Merchant Code khusus Production GradeUp.
// Transaksi Sandbox dan transaksi yang tidak diketahui
// environment-nya tidak akan ditampilkan di halaman admin.
const DUITKU_PRODUCTION_MERCHANT_CODE = "D25895";

// =====================================================
// INTERFACE
// =====================================================

export interface ProfileRecord {
  id: string;
  email: string;
  full_name: string;
  name: string;
  role: "admin" | "student";
  created_at: string;
  joinedAt: string;
  plan: any;
  status: any;
  level: any;
  examsTaken: number;
  avgScore: number;
}

export interface TransactionRecord {
  id: string;
  user_id: string;
  user_email: string;
  userEmail: string;
  userName: string;
  plan_name: string;
  plan: string;
  amount: number;
  status: "Berhasil" | "Menunggu" | "Gagal" | "Refund";
  created_at: string;
  date: string;
  merchant_order_id: string;
  invoice: string;
  method: string;
  payment_url?: string;
  reference?: string;
  refund_amount?: number | null;
  refund_reason?: string | null;
  refunded_at?: string | null;
}

// =====================================================
// NORMALISASI STATUS TRANSAKSI
// =====================================================

function normalizeTransactionStatus(
  status: unknown
): TransactionRecord["status"] {
  const value = String(status ?? "").toLowerCase().trim();

  if (
    [
      "success",
      "paid",
      "settlement",
      "completed",
      "berhasil",
    ].includes(value)
  ) {
    return "Berhasil";
  }

  if (
    [
      "refund",
      "refunded",
      "partial_refund",
    ].includes(value)
  ) {
    return "Refund";
  }

  if (
    [
      "failed",
      "failure",
      "deny",
      "denied",
      "cancel",
      "cancelled",
      "canceled",
      "expire",
      "expired",
      "gagal",
    ].includes(value)
  ) {
    return "Gagal";
  }

  return "Menunggu";
}

// =====================================================
// 1. DAFTAR PENGGUNA
// =====================================================

export async function listUsers(): Promise<ProfileRecord[]> {
  await delay();

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, email, full_name, name, role, plan, level, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    console.error("Gagal mengambil data pengguna:", error.message);
    return [];
  }

  return (data || []).map((user: any) => ({
    ...user,
    full_name: user.full_name || user.name || user.email || "",
    name: user.full_name || user.name || user.email || "",
    created_at: user.created_at || new Date().toISOString(),
    joinedAt: user.created_at || new Date().toISOString(),
    plan: user.plan || "Gratis",
    status: user.status || "active",
    level: user.level || "Beginner",
    examsTaken: user.examsTaken || 0,
    avgScore: user.avgScore || 0,
  })) as ProfileRecord[];
}

// =====================================================
// 2. DAFTAR TRANSAKSI DUITKU PRODUCTION
// =====================================================

export interface TransactionPageParams {
  page: number;
  pageSize?: number;
  q?: string;
  status?: string;
  plan?: string;
}

export interface TransactionPageResult {
  rows: TransactionRecord[];
  total: number;
  plans: string[];
  stats: {
    revenue: number;
    successful: number;
    pending: number;
    failed: number;
    filteredRevenue: number;
  };
}

// Status mentah di database per label filter yang tampil di UI.
// Label dinormalisasi sama seperti normalizeTransactionStatus:
// selain Berhasil/Refund/Gagal, sisanya dianggap Menunggu.
const RAW_STATUS_BY_LABEL: Record<string, string[]> = {
  berhasil: ["success", "paid", "settlement", "completed", "berhasil"],
  success: ["success", "paid", "settlement", "completed", "berhasil"],
  refund: ["refund", "refunded", "partial_refund"],
  gagal: ["failed", "failure", "deny", "denied", "cancel", "cancelled", "canceled", "expire", "expired", "gagal"],
  failed: ["failed", "failure", "deny", "denied", "cancel", "cancelled", "canceled", "expire", "expired", "gagal"],
  expired: ["failed", "failure", "deny", "denied", "cancel", "cancelled", "canceled", "expire", "expired", "gagal"],
};

const KNOWN_RAW_STATUSES = [
  ...RAW_STATUS_BY_LABEL.berhasil,
  ...RAW_STATUS_BY_LABEL.refund,
  ...RAW_STATUS_BY_LABEL.gagal,
];

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

// Nama paket untuk filter: daftar kecil yang jarang berubah.
// Cache 60 detik agar ganti halaman/filter transaksi tidak
// menembak query yang sama berulang-ulang.
let planNamesCache: { at: number; names: string[] } | null = null;

async function listPlanNames(): Promise<string[]> {
  if (planNamesCache && Date.now() - planNamesCache.at < 60_000) {
    return planNamesCache.names;
  }
  const { data } = await supabase
    .from("premium_plans")
    .select("name")
    .order("name");
  const names = (data ?? [])
    .map((row: any) => row.name)
    .filter(Boolean);
  planNamesCache = { at: Date.now(), names };
  return names;
}

/**
 * Daftar transaksi admin berpaginasi server (50/halaman):
 * filter pencarian/status/paket diterapkan di query Supabase,
 * total memakai count exact, statistik + pendapatan filter
 * dihitung RPC get_admin_transaction_summary agar jujur
 * walau transaksi sudah di atas 1.000 baris.
 */
export async function listTransactionsPage(
  params: TransactionPageParams,
): Promise<TransactionPageResult> {
  const pageSize = params.pageSize ?? 50;
  const page = Math.max(1, params.page);
  const q = (params.q ?? "").trim();
  const status = (params.status ?? "all").trim();
  const plan = (params.plan ?? "all").trim();

  // Pencarian nama/email: cari profil yang cocok dulu, lalu
  // transaksi dicocokkan lewat user_id atau Order ID.
  let matchingUserIds: string[] = [];
  if (q) {
    const like = `%${escapeLike(q)}%`;
    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("id")
      .or(`full_name.ilike.${like},name.ilike.${like},email.ilike.${like}`)
      .limit(1000);
    if (profileError) {
      throw new Error(`Gagal mencari pengguna: ${profileError.message}`);
    }
    matchingUserIds = (profiles ?? []).map((profile: any) => profile.id);
  }

  let query = supabase
    .from("payment_transactions")
    // Join dalam hanya saat filter paket aktif, agar transaksi
    // tanpa paket tetap tampil pada daftar tanpa filter.
    .select(
      // Kolom yang dipakai daftar saja. raw_response (JSON Duitku,
      // rata-rata ±378 byte/baris) tidak ikut diunduh 50 baris.
      plan !== "all"
        ? "id, user_id, merchant_order_id, amount, status, payment_method, payment_url, reference, created_at, premium_plans!inner ( name )"
        : "id, user_id, merchant_order_id, amount, status, payment_method, payment_url, reference, created_at, premium_plans ( name )",
      { count: "exact" },
    )
    // Hanya transaksi Merchant Code Production, sama seperti sebelumnya.
    .eq("raw_response->>merchantCode", DUITKU_PRODUCTION_MERCHANT_CODE)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  const statusKey = status.toLowerCase();
  if (statusKey !== "all") {
    const rawStatuses = RAW_STATUS_BY_LABEL[statusKey];
    if (rawStatuses) {
      query = query.in("status", rawStatuses);
    } else {
      // Menunggu/pending: semua status di luar kelompok yang dikenal.
      query = query.not("status", "in", `(${KNOWN_RAW_STATUSES.join(",")})`);
    }
  }
  if (plan !== "all") {
    query = query.eq("premium_plans.name", plan);
  }
  if (q) {
    const like = `%${escapeLike(q)}%`;
    query =
      matchingUserIds.length > 0
        ? query.or(
            `merchant_order_id.ilike.${like},user_id.in.(${matchingUserIds.join(",")})`,
          )
        : query.ilike("merchant_order_id", like);
  }

  const from = (page - 1) * pageSize;
  const [pageResult, summaryResult, plansResult] = await Promise.all([
    query.range(from, from + pageSize - 1),
    supabase.rpc("get_admin_transaction_summary", {
      p_q: q,
      p_status: status,
      p_plan: plan,
    }),
    listPlanNames(),
  ]);

  if (pageResult.error) {
    throw new Error(`Gagal mengambil data transaksi: ${pageResult.error.message}`);
  }
  if (summaryResult.error) {
    throw new Error(
      `Gagal mengambil ringkasan transaksi: ${summaryResult.error.message}`,
    );
  }

  const transactions = pageResult.data ?? [];
  const userIds = [
    ...new Set(
      transactions.map((tx: any) => tx.user_id).filter(Boolean),
    ),
  ];
  let profilesById = new Map<string, any>();
  if (userIds.length > 0) {
    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("id, email, full_name, name")
      .in("id", userIds);
    if (profileError) {
      throw new Error(`Gagal mengambil profil pengguna: ${profileError.message}`);
    }
    profilesById = new Map(
      (profiles || []).map((profile: any) => [profile.id, profile]),
    );
  }

  // Info refund tersimpan di transactions (invoice = Order ID).
  const orderIds = transactions.map((tx: any) => tx.merchant_order_id).filter(Boolean);
  let refundsByOrder = new Map<string, any>();
  if (orderIds.length > 0) {
    const { data: refundRows } = await supabase
      .from("transactions")
      .select("invoice_number, refund_amount, refund_reason, refunded_at")
      .in("invoice_number", orderIds);
    refundsByOrder = new Map(
      (refundRows || []).map((row: any) => [row.invoice_number, row]),
    );
  }

  const rows = transactions.map((tx: any) => {
    const profile = tx.user_id ? profilesById.get(tx.user_id) : null;
    const email = profile?.email || "";
    const name =
      profile?.full_name || profile?.name || email || "Pengguna tidak diketahui";
    const createdAt = tx.created_at || new Date().toISOString();
    const orderId =
      tx.merchant_order_id || `INV-${String(tx.id).slice(0, 8).toUpperCase()}`;
    const planName = tx.premium_plans?.name || tx.plan_name || "Paket Premium";
    return {
      id: tx.id,
      user_id: tx.user_id || "",
      user_email: email,
      userEmail: email,
      userName: name,
      plan_name: planName,
      plan: planName,
      amount: Number(tx.amount ?? 0),
      status: normalizeTransactionStatus(tx.status),
      created_at: createdAt,
      date: createdAt,
      merchant_order_id: orderId,
      invoice: orderId,
      method: tx.payment_method || "Duitku",
      payment_url: tx.payment_url,
      reference: tx.reference,
      refund_amount: refundsByOrder.get(tx.merchant_order_id)?.refund_amount ?? null,
      refund_reason: refundsByOrder.get(tx.merchant_order_id)?.refund_reason ?? null,
      refunded_at: refundsByOrder.get(tx.merchant_order_id)?.refunded_at ?? null,
    } as TransactionRecord;
  });

  const summary = (summaryResult.data ?? {}) as Record<string, unknown>;
  return {
    rows,
    total: pageResult.count ?? rows.length,
    plans: plansResult,
    stats: {
      revenue: Number(summary.revenue ?? 0),
      successful: Number(summary.successful ?? 0),
      pending: Number(summary.pending ?? 0),
      failed: Number(summary.failed ?? 0),
      filteredRevenue: Number(summary.filtered_revenue ?? 0),
    },
  };
}

// =====================================================
// 3. PEMBUATAN TRANSAKSI
// =====================================================

export async function createTransaction(_payload: {
  user_id: string;
  user_email: string;
  plan_name: string;
  amount: number;
  status?: any;
  method?: string;
}) {
  throw new Error(
    "Pembuatan transaksi harus dilakukan melalui backend Edge Function create-payment."
  );
}

// =====================================================
// 4. PEMBARUAN STATUS TRANSAKSI
// =====================================================

export async function updateTransactionStatus(
  _transactionId: string,
  _newStatus: any
) {
  throw new Error(
    "Perubahan status transaksi disinkronkan otomatis oleh webhook Duitku."
  );
}

// =====================================================
// 5. MENGUBAH ROLE PENGGUNA
// =====================================================

export async function updateUserRole(
  userId: string,
  newRole: "admin" | "student"
) {
  if (!userId) {
    throw new Error("ID pengguna tidak valid.");
  }

  if (!["admin", "student"].includes(newRole)) {
    throw new Error("Role pengguna tidak valid.");
  }

  const { error } = await supabase.rpc(
    "admin_update_user_role",
    {
      p_target_user_id: userId,
      p_new_role: newRole,
    }
  );

  if (error) {
    console.error("Gagal mengubah role pengguna:", error.message);
    throw new Error(error.message);
  }

  return true;
}

// =====================================================
// INTERFACE PAKET UJIAN
// =====================================================

export interface ExamPackageRecord {
  id: string;
  title: string;
  description: string;
  price: number;
  duration_minutes: number;
  total_questions: number;
  category: string;
  is_active: boolean;
  created_at: string;
}

// =====================================================
// 6. DAFTAR PAKET UJIAN
// =====================================================

export async function listExamPackages(): Promise<ExamPackageRecord[]> {
  await delay();

  const { data, error } = await supabase
    .from("exam_packages")
    .select(
      "id, title, description, price, duration_minutes, total_questions, category, is_active, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    console.error(
      "Gagal mengambil data paket ujian:",
      error.message
    );

    return [];
  }

  return (data as ExamPackageRecord[]) || [];
}

// =====================================================
// 7. MEMBUAT PAKET UJIAN
// =====================================================

export async function createExamPackage(payload: {
  title: string;
  description?: string;
  price?: number;
  duration_minutes?: number;
  total_questions?: number;
  category?: string;
  is_active?: boolean;
}) {
  const { data, error } = await supabase
    .from("exam_packages")
    .insert([
      {
        title: payload.title,
        description: payload.description || "",
        price: payload.price || 0,
        duration_minutes: payload.duration_minutes || 120,
        total_questions: payload.total_questions || 0,
        category: payload.category || "Umum",
        is_active: payload.is_active ?? true,
      },
    ])
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

// =====================================================
// 8. MENGHAPUS PAKET UJIAN
// =====================================================

export async function deleteExamPackage(packageId: string) {
  const { error } = await supabase
    .from("exam_packages")
    .delete()
    .eq("id", packageId);

  if (error) {
    throw new Error(error.message);
  }

  return true;
}
