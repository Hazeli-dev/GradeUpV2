// Push transaksi berhasil: admin dan siswa menerima isi berbeda.
// Anti-dobel: klaim atomik claim_transaction_push per invoice —
// callback Duitku ulangan dan rekonsiliasi admin yang balapan
// hanya satu yang berhasil klaim dan mengirim. Best-effort:
// kegagalan push tidak menggagalkan aktivasi Premium.

// deno-lint-ignore no-explicit-any
type AdminClient = any;

async function sendPush(
  supabaseUrl: string,
  userId: string,
  expectedRole: "admin" | "student",
  title: string,
  body: string,
  url: string,
  tag: string,
) {
  const secret = Deno.env.get("PUSH_INTERNAL_SECRET") ?? "";
  if (!secret) return false;
  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/send-push`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-gradeup-push-secret": secret,
      },
      body: JSON.stringify({
        user_id: userId,
        expected_role: expectedRole,
        title,
        body,
        url,
        tag,
        ttl: 86400,
      }),
    });
    if (!res.ok) {
      // Jangan telan kegagalan HTTP (mis. 401 secret tidak cocok):
      // catat statusnya agar terlihat di log Edge Function.
      console.error("Push transaksi ditolak send-push:", res.status);
      return false;
    }
    return true;
  } catch (err) {
    console.error("Push transaksi gagal:", err instanceof Error ? err.message : err);
    return false;
  }
}

export async function notifyTransactionSuccessBestEffort(
  supabase: AdminClient,
  supabaseUrl: string,
  invoiceNumber: string,
) {
  try {
    // Secret kosong = push pasti gagal; jangan bakar klaim
    // anti-dobel, supaya callback/rekonsiliasi berikutnya
    // masih bisa mengirim sesudah konfigurasi diperbaiki.
    if (!Deno.env.get("PUSH_INTERNAL_SECRET")) {
      console.error("Push transaksi dilewati: PUSH_INTERNAL_SECRET kosong.");
      return;
    }
    const { data: claimed, error } = await supabase.rpc(
      "claim_transaction_push",
      { p_invoice_number: invoiceNumber },
    );
    if (error || !claimed) return; // sudah pernah di-push / belum lunas

    const { data: tx } = await supabase
      .from("transactions")
      .select("user_id, amount, plan_name")
      .eq("invoice_number", invoiceNumber)
      .maybeSingle();
    if (!tx?.user_id) return;

    const amount = Number(tx.amount || 0).toLocaleString("id-ID");
    const plan = tx.plan_name ? ` ${tx.plan_name}` : "";
    const tag = `transaksi-${invoiceNumber}`.replace(/[^a-z0-9-]/gi, "-").slice(0, 80);

    // Siswa: kabar Premium aktif, tautan ke pengaturan/pembayaran.
    await sendPush(
      supabaseUrl,
      tx.user_id,
      "student",
      "Pembayaran berhasil 🎉",
      `Premium${plan} kamu sudah aktif. Terima kasih sudah belajar di GradeUp!`,
      "/dashboard/settings",
      tag,
    );

    // Admin: kabar operasional, tautan ke daftar transaksi.
    const { data: admins } = await supabase
      .from("profiles")
      .select("id")
      .eq("role", "admin");
    for (const admin of admins ?? []) {
      await sendPush(
        supabaseUrl,
        admin.id,
        "admin",
        "Transaksi berhasil 💰",
        `Pembayaran Premium${plan} Rp${amount} lunas (${invoiceNumber}).`,
        "/admin/transactions",
        tag,
      );
    }
  } catch (err) {
    console.error(
      "Notifikasi transaksi gagal:",
      err instanceof Error ? err.message : err,
    );
  }
}
