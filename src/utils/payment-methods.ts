/**
 * Kebijakan metode pembayaran paket murah.
 *
 * Paket dengan harga jual di bawah ambang hanya boleh dibayar lewat
 * QRIS/e-wallet berbiaya persen/rendah. Metode berbiaya tetap
 * (virtual account, retail, kartu, LinkAja fixed-fee, paylater)
 * disembunyikan karena biaya tetapnya memakan porsi besar harga
 * paket murah (mis. Bulanan Rp10.000).
 *
 * Ambang bawaan Rp20.000; admin dapat mengubahnya lewat
 * system_settings "payment_method_policy" (Pengaturan > Informasi
 * Platform). Penegakan utama ada di server (Edge Function
 * get-payment-methods + create-payment); daftar kode di sini harus
 * sama dengan yang di kedua Edge Function itu.
 */
export const DEFAULT_CHEAP_PLAN_THRESHOLD_IDR = 20_000;

/** Kode Duitku QRIS + e-wallet berbiaya persen/rendah. */
export const CHEAP_PLAN_ALLOWED_METHODS = new Set([
  // QRIS
  "SP", // QRIS ShopeePay
  "NQ", // QRIS Nobu
  "SQ", // QRIS Nusapay
  "GQ", // QRIS Gudang Voucher
  "DQ", // QRIS DANA
  "LQ", // QRIS LinkAja
  // E-wallet
  "OV", // OVO
  "SA", // ShopeePay
  "DA", // DANA
  "LA", // LinkAja (percentage fee)
  "SL", // ShopeePay Account Link
  "OL", // OVO Account Link
]);

export function isCheapPlanAmount(
  amount: number,
  threshold: number = DEFAULT_CHEAP_PLAN_THRESHOLD_IDR,
): boolean {
  return (
    Number.isFinite(amount) &&
    amount > 0 &&
    Number.isFinite(threshold) &&
    threshold > 0 &&
    amount < threshold
  );
}

/** Metode yang boleh tampil untuk nominal ini (fail-closed). */
export function isMethodAllowedForAmount(
  paymentMethod: string,
  amount: number,
  threshold: number = DEFAULT_CHEAP_PLAN_THRESHOLD_IDR,
): boolean {
  if (!isCheapPlanAmount(amount, threshold)) return true;
  return CHEAP_PLAN_ALLOWED_METHODS.has(
    paymentMethod.trim().toUpperCase(),
  );
}

export const CHEAP_PLAN_METHOD_NOTICE =
  "Untuk paket ini pembayaran via QRIS/e-wallet.";
