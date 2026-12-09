import { supabase } from "@/lib/supabase";

// Notifikasi push web: izin browser HANYA diminta saat siswa
// menekan tombol aktifkan di Pengaturan.

export type PushStatus =
  | "unsupported"
  | "denied"
  | "active"
  | "inactive";

export function pushSupported(): boolean {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function getPushStatus(): Promise<PushStatus> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "active" : "inactive";
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function enablePush(): Promise<PushStatus> {
  if (!pushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "inactive";

  const { data: publicKey, error: keyError } = await supabase.rpc(
    "get_vapid_public_key",
  );
  if (keyError || !publicKey) {
    throw new Error("Notifikasi belum siap di server. Coba lagi nanti.");
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey as string),
  });
  const json = sub.toJSON();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user || !json.endpoint || !json.keys) {
    throw new Error("Sesi tidak ditemukan. Masuk lagi lalu coba kembali.");
  }
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: userData.user.id,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      user_agent: navigator.userAgent.slice(0, 200),
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" },
  );
  if (error) throw new Error("Gagal menyimpan langganan notifikasi.");
  return "active";
}

export async function disablePush(): Promise<PushStatus> {
  if (!pushSupported()) return "unsupported";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
  }
  return "inactive";
}
