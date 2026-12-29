import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { notifyTransactionSuccessBestEffort } from "../_shared/transaction-push.ts";

// =====================================================
// DUITKU HMAC-SHA256 SIGNATURE
// =====================================================

async function generateHmacSha256(
  input: string,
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

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(input)
  );

  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

// =====================================================
// CONSTANT-TIME SIGNATURE COMPARISON
// =====================================================

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }

  let result = 0;

  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return result === 0;
}

// =====================================================
// RESPONSE HELPER
// =====================================================

function response(message: string, status = 200) {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain",
    },
  });
}

// =====================================================
// DUITKU CALLBACK
// =====================================================


// Kirim email bukti bayar secara best-effort: kegagalan email
// tidak boleh menggagalkan aktivasi Premium / respons callback.
async function sendReceiptBestEffort(
  supabaseUrl: string,
  serviceRoleKey: string,
  invoiceNumber: string,
) {
  try {
    const res = await fetch(
      `${supabaseUrl}/functions/v1/send-payment-receipt`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ invoice_number: invoiceNumber }),
      },
    );
    if (!res.ok) {
      console.error("Email bukti bayar belum terkirim:", res.status);
    }
  } catch (err) {
    console.error("Email bukti bayar gagal dipanggil:", err);
  }
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return response("Method Not Allowed", 405);
    }

    const formData = await req.formData();

    const merchantCode =
      formData.get("merchantCode")?.toString() || "";

    const amount =
      formData.get("amount")?.toString() || "";

    const merchantOrderId =
      formData.get("merchantOrderId")?.toString() || "";

    const resultCode =
      formData.get("resultCode")?.toString() || "";

    const signature =
      formData.get("signature")?.toString() || "";

    const reference =
      formData.get("reference")?.toString() || "";

    const apiKey = Deno.env.get("DUITKU_API_KEY") || "";

    const expectedMerchantCode =
      Deno.env.get("DUITKU_MERCHANT_CODE") || "";

    if (!apiKey || !expectedMerchantCode) {
      console.error("Duitku environment variables are incomplete");
      return response("Server Configuration Error", 500);
    }

    // 1. Validasi parameter.
    if (
      !merchantCode ||
      !amount ||
      !merchantOrderId ||
      !resultCode ||
      !signature
    ) {
      return response("Missing Callback Parameters", 400);
    }

    // 2. Validasi merchant.
    if (merchantCode !== expectedMerchantCode) {
      console.error("Invalid Merchant Code");
      return response("Invalid Merchant Code", 400);
    }

    // 3. Validasi nominal callback.
    const callbackAmount = Number(amount);

    if (
      !Number.isSafeInteger(callbackAmount) ||
      callbackAmount <= 0
    ) {
      return response("Invalid Payment Amount", 400);
    }

    // 4. Verifikasi signature HMAC-SHA256.
    // Format Duitku:
    // merchantCode + amount + merchantOrderId
    // Secret: API Key

    const signatureString =
      `${merchantCode}${amount}${merchantOrderId}`;

    const expectedSignature = await generateHmacSha256(
      signatureString,
      apiKey
    );

    if (
      !constantTimeEqual(
        signature.trim().toLowerCase(),
        expectedSignature
      )
    ) {
      console.error("Invalid Duitku Callback Signature");
      return response("Invalid Signature", 400);
    }

    // 5. Inisialisasi Supabase Admin.
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";

    const serviceRoleKey =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

    if (!supabaseUrl || !serviceRoleKey) {
      console.error("Supabase configuration incomplete");
      return response("Server Configuration Error", 500);
    }

    const supabaseAdmin = createClient(
      supabaseUrl,
      serviceRoleKey
    );

    // 6. Ambil transaksi.
    const { data: transaction, error: txError } =
      await supabaseAdmin
        .from("transactions")
        .select(`
          id,
          user_id,
          amount,
          status,
          payment_method,
          paid_at
        `)
        .eq("invoice_number", merchantOrderId)
        .eq("payment_provider", "duitku")
        .maybeSingle();

    if (txError) {
      console.error("Transaction lookup error:", txError);
      return response("Database Lookup Error", 500);
    }

    if (!transaction) {
      console.error("Transaction not found:", merchantOrderId);
      return response("Transaction Not Found", 404);
    }

    // 7. Ambil detail pembayaran.
    const { data: paymentTransaction, error: paymentError } =
      await supabaseAdmin
        .from("payment_transactions")
        .select("id, user_id, amount, status")
        .eq("merchant_order_id", merchantOrderId)
        .maybeSingle();

    if (paymentError) {
      console.error("Payment lookup error:", paymentError);
      return response("Payment Lookup Error", 500);
    }

    if (!paymentTransaction) {
      console.error("Payment detail not found:", merchantOrderId);
      return response("Payment Detail Not Found", 404);
    }

    // 8. Validasi nominal akhir setelah diskon promo.
    const expectedAmount = Number(transaction.amount);

    if (
      !Number.isSafeInteger(expectedAmount) ||
      expectedAmount <= 0 ||
      (
        transaction.user_id !== null &&
        transaction.user_id !== paymentTransaction.user_id
      ) ||
      Number(paymentTransaction.amount) !== callbackAmount ||
      expectedAmount !== callbackAmount
    ) {
      console.error("Payment data mismatch:", merchantOrderId);
      return response("Payment Data Mismatch", 400);
    }

    // 9. Persiapkan data callback.
    // Signature tidak pernah disimpan: signature Duitku tidak mengikat
    // resultCode, menyimpannya (terbaca pemilik transaksi) membuka
    // replay callback gagal/pending menjadi sukses.
    const rawResponse = Object.fromEntries(formData.entries());
    delete rawResponse.signature;

    // 10. Referensi wajib untuk pembayaran berhasil.
    if (resultCode === "00" && !reference) {
      console.error("Missing Duitku reference");
      return response("Missing Payment Reference", 400);
    }

    // =================================================
    // 11. SATU RPC UNTUK SEMUA STATUS CALLBACK
    // =================================================

    const { data: processResult, error: processError } =
      await supabaseAdmin.rpc("process_duitku_callback", {
        p_invoice_number: merchantOrderId,
        p_provider_transaction_id: reference || null,
        p_gross_amount: callbackAmount,
        p_payment_method: transaction.payment_method || null,
        p_result_code: resultCode,
        p_reference: reference || null,
        p_raw_response: rawResponse,
      });

    if (processError) {
      console.error(
        "Atomic callback processing failed:",
        processError
      );

      return response("Payment Processing Error", 500);
    }

    if (!processResult?.success) {
      console.error(
        "Unexpected callback RPC response:",
        processResult
      );

      return response("Payment Processing Failed", 500);
    }

    if (resultCode === "00") {
      await sendReceiptBestEffort(supabaseUrl, serviceRoleKey, merchantOrderId);
    }
      await notifyTransactionSuccessBestEffort(supabaseAdmin, supabaseUrl, merchantOrderId);

    console.log("Duitku callback processed:", {
      merchantOrderId,
      resultCode,
      alreadyProcessed:
        processResult.already_processed ?? false,
      failed: processResult.failed ?? false,
      pending: processResult.pending ?? false,
    });

    return response("OK", 200);

  } catch (err) {
    console.error("Duitku Callback Exception:", err);
    return response("Internal Server Error", 500);
  }
});
