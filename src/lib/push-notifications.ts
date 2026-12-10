import { supabase } from "@/lib/supabase";

// Notifikasi push web mengikuti AKUN + PERAN yang sedang login.
// Izin browser hanya diminta saat pengguna menekan tombol di pop-up
// "Izinkan notifikasi" dalam aplikasi. Langganan diikat server ke
// akun+peran lewat RPC claim_push_subscription: bila satu perangkat
// berganti akun/peran, endpoint yang sama dipindahkan ke akun baru
// sehingga notifikasi peran lama tidak bocor ke peran baru.

export type PushStatus = "unsupported" | "denied" | "active" | "inactive";
export type PushRole = "admin" | "student";

export function pushSupported(): boolean {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Peran akun yang sedang login, dibaca dari profilnya sendiri. */
export async function currentPushRole(): Promise<PushRole | null> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userData.user.id)
    .maybeSingle();
  return data?.role === "admin" ? "admin" : data ? "student" : null;
}

/**
 * Status aktif hanya bila langganan browser ADA dan baris servernya
 * milik akun yang sedang login dengan peran yang sama. Langganan
 * peninggalan akun/peran lain di perangkat ini = belum aktif.
 */
export async function getPushStatus(): Promise<PushStatus> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const sub = await currentSubscription();
  if (!sub) return "inactive";
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return "inactive";
  const role = await currentPushRole();
  const { data } = await supabase
    .from("push_subscriptions")
    .select("user_id, role")
    .eq("endpoint", sub.endpoint)
    .maybeSingle();
  return data && data.user_id === userData.user.id && data.role === role
    ? "active"
    : "inactive";
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function claimSubscription(sub: PushSubscription): Promise<void> {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys) {
    throw new Error("Langganan notifikasi tidak lengkap. Coba lagi.");
  }
  const { error } = await supabase.rpc("claim_push_subscription", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_user_agent: navigator.userAgent.slice(0, 200),
  });
  if (error) throw new Error("Gagal menyimpan langganan notifikasi.");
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
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey as string),
    }));
  await claimSubscription(sub);
  return "active";
}

/**
 * Samakan ikatan langganan perangkat ini dengan akun yang sedang
 * login (dipanggil saat lonceng/pengaturan dibuka). Hanya berjalan
 * bila izin sudah diberikan sebelumnya; tidak pernah meminta izin.
 */
export async function syncPushSubscription(): Promise<PushStatus> {
  const status = await getPushStatus();
  if (status !== "inactive" || Notification.permission !== "granted") return status;
  const sub = await currentSubscription();
  if (!sub) return status;
  try {
    await claimSubscription(sub);
    return "active";
  } catch {
    return status;
  }
}

export async function disablePush(): Promise<PushStatus> {
  if (!pushSupported()) return "unsupported";
  const sub = await currentSubscription();
  if (sub) {
    // Hapus baris server hanya bila milik akun ini (RLS own-only);
    // baris akun lain tidak disentuh.
    const { data: userData } = await supabase.auth.getUser();
    if (userData.user) {
      await supabase
        .from("push_subscriptions")
        .delete()
        .eq("endpoint", sub.endpoint)
        .eq("user_id", userData.user.id);
    }
    await sub.unsubscribe();
  }
  return "inactive";
}
