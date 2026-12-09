import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { LOAD_TIMEOUT_MS } from "@/lib/with-timeout";

// Ambil dari .env - WAJIB ganti ke project baru Singapore setelah ini
const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || "https://placeholder-project.supabase.co";
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY || "placeholder-anon-key";

// Cek apakah sudah pakai URL Singapore atau masih placeholder/Stockholm
export const isSupabaseConfigured = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
  import.meta.env.VITE_SUPABASE_ANON_KEY &&
  !supabaseUrl.includes("placeholder-project")
);

// --- SINGLETON PATTERN biar koneksi gak bocor jadi 10/60 ---
// Ini yang bikin tadi Memory commitment 1.18GB WARNING
// Tiap import { supabase } sekarang pakai 1 client yang sama, bukan bikin baru

declare global {
  interface Window {
    __supabase_client__?: SupabaseClient;
  }
}


// Batas muat 15 detik untuk permintaan BACA (GET/HEAD dan RPC baca
// get_/search_/verify_): koneksi menggantung tidak lagi membuat
// skeleton halaman siswa tampil selamanya; permintaan dibatalkan,
// finally halaman jalan, pesan jujur + Coba Lagi tampil.
// Permintaan tulis (POST/PATCH/DELETE, RPC mutasi, Edge Function,
// login) TIDAK dibatasi agar tidak mengganggu penilaian/pembayaran.
function fetchWithLoadTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const url = typeof input === "string" ? input : input.toString();
  const rpcMatch = url.match(/\/rest\/v1\/rpc\/([a-z_]+)/);
  const isReadRpc =
    rpcMatch !== null && /^(get_|search_|verify_)/.test(rpcMatch[1]);
  const isRead = method === "GET" || method === "HEAD" || isReadRpc;
  if (!isRead) return fetch(input, init);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOAD_TIMEOUT_MS);
  const upstream = init?.signal;
  if (upstream) {
    if (upstream.aborted) controller.abort();
    else upstream.addEventListener("abort", () => controller.abort(), { once: true });
  }
  return fetch(input, { ...init, signal: controller.signal }).finally(() =>
    clearTimeout(timer),
  );
}

function getSupabaseClient(): SupabaseClient {
  // Di browser, simpan di window biar gak bikin baru tiap HMR / hot reload
  if (typeof window !== "undefined") {
    if (window.__supabase_client__) {
      return window.__supabase_client__;
    }
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { fetch: fetchWithLoadTimeout },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
      // Biar gak makan koneksi terus-terusan
      realtime: {
        params: {
          eventsPerSecond: 2,
        },
      },
    });
    window.__supabase_client__ = client;
    return client;
  }

  // Di SSR / build time
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: fetchWithLoadTimeout },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

export const supabase = getSupabaseClient();

// Helper buat cek apakah sudah pindah ke Singapore
export const getSupabaseRegionInfo = () => {
  if (supabaseUrl.includes("supabase.co")) {
    // Project ref ada di URL: https://abcdefgh.supabase.co
    const ref = supabaseUrl.split(".")[0].split("//")[1];
    return {
      url: supabaseUrl,
      ref,
      isSingapore: true, // anggap Singapore setelah kamu ganti .env
      message: supabaseUrl.includes("placeholder") 
        ? "⚠️ Masih pakai placeholder - ganti .env ke URL Singapore baru!" 
        : "✅ Supabase client siap"
    };
  }
  return { url: supabaseUrl, isSingapore: false, message: "URL tidak valid" };
};
