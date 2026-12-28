import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// =====================================================
// KIRIM NOTIFIKASI PUSH WEB GRADEUP
// - verify_jwt=false; pemanggil wajib header
//   x-gradeup-push-secret (nilai dari Edge secret PUSH_INTERNAL_SECRET;
//   nilai secret tidak pernah ditulis di kode/komentar)
//   (hanya fungsi pengingat internal + uji pimpinan).
// - Body { user_id, title, body, url } -> kirim ke semua
//   langganan siswa itu; langganan mati (404/410) dihapus.
// - Web Push manual RFC 8291 (aes128gcm) + VAPID RFC 8292
//   memakai WebCrypto Deno, tanpa pustaka luar/berbayar.
// - Kunci privat VAPID hanya di Edge secrets:
//   VAPID_PRIVATE_JWK, VAPID_PUBLIC_KEY, VAPID_SUBJECT.
// =====================================================

function json(data: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
function secretMatches(given: string, expected: string): boolean {
  if (!given || !expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function bytesToB64url(bytes: Uint8Array): string {
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

interface Sub { id: string; endpoint: string; p256dh: string; auth: string }

async function encryptPayload(sub: Sub, plaintext: Uint8Array): Promise<Uint8Array> {
  const uaPublic = b64urlToBytes(sub.p256dh);
  const authSecret = b64urlToBytes(sub.auth);
  const asKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey));
  const uaKey = await crypto.subtle.importKey(
    "raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: uaKey }, asKeys.privateKey, 256));
  const keyInfo = new Uint8Array([
    ...new TextEncoder().encode("WebPush: info\0"), ...uaPublic, ...asPublic]);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm,
    new TextEncoder().encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm,
    new TextEncoder().encode("Content-Encoding: nonce\0"), 12);
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const padded = new Uint8Array([...plaintext, 0x02]);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce }, aesKey, padded));
  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return new Uint8Array([...header, ...ciphertext]);
}

async function vapidHeader(endpoint: string): Promise<string> {
  const jwk = JSON.parse(Deno.env.get("VAPID_PRIVATE_JWK") ?? "{}");
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
  const subject = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@gradeup.web.id";
  const key = await crypto.subtle.importKey("jwk", jwk,
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const enc = (obj: unknown) =>
    bytesToB64url(new TextEncoder().encode(JSON.stringify(obj)));
  const unsigned = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: subject,
  })}`;
  const sig = new Uint8Array(await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned)));
  return `vapid t=${unsigned}.${bytesToB64url(sig)}, k=${publicKey}`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ success: false, error: "Metode tidak diizinkan." }, 405);
  if (!secretMatches(req.headers.get("x-gradeup-push-secret") ?? "",
      Deno.env.get("PUSH_INTERNAL_SECRET") ?? "")) {
    return json({ success: false, error: "Tidak diizinkan." }, 401);
  }
  const body = await req.json().catch(() => ({}));
  const userId = typeof body.user_id === "string" ? body.user_id : "";
  const title = String(body.title ?? "GradeUp").slice(0, 80);
  const text = String(body.body ?? "").slice(0, 240);
  const rawUrl = String(body.url ?? "/dashboard").slice(0, 300);
  const url = rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl : "/dashboard";
  const tag = /^[a-z0-9-]{1,80}$/i.test(String(body.tag ?? ""))
    ? String(body.tag)
    : "gradeup-pengingat";
  const ttl = Math.min(86400, Math.max(60, Number(body.ttl) || 86400));
  // Peran yang dituju kejadian ini; langganan peran lain di
  // perangkat bersama tidak boleh menerima notifikasi ini.
  const expectedRole = body.expected_role === "admin" || body.expected_role === "student"
    ? body.expected_role
    : null;
  if (!userId) return json({ success: false, error: "user_id wajib." }, 400);

  const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } });
  if (expectedRole) {
    const { data: profile } = await supabase
      .from("profiles").select("role").eq("id", userId).maybeSingle();
    const actualRole = profile?.role === "admin" ? "admin" : "student";
    if (!profile || actualRole !== expectedRole) {
      return json({ success: true, delivered: 0, subscriptions: 0, skipped: "role" }, 200);
    }
  }
  let subsQuery = supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);
  if (expectedRole) subsQuery = subsQuery.eq("role", expectedRole);
  const { data: subs, error } = await subsQuery
    .order("last_seen_at", { ascending: false }).limit(5);
  if (error) return json({ success: false, error: "Gagal membaca langganan." }, 500);
  if (!subs?.length) return json({ success: true, delivered: 0, subscriptions: 0 }, 200);

  const payload = new TextEncoder().encode(JSON.stringify({ title, body: text, url, tag }));
  let delivered = 0;
  for (const sub of subs as Sub[]) {
    try {
      const encrypted = await encryptPayload(sub, payload);
      const res = await fetch(sub.endpoint, {
        method: "POST",
        headers: {
          Authorization: await vapidHeader(sub.endpoint),
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          TTL: String(ttl),
          // high: pengingat harus membangunkan perangkat tidur;
          // normal dapat ditahan FCM sampai aplikasi dibuka.
          Urgency: "high",
          // Topic = collapse key: push sejenis yang tertahan di FCM
          // digantikan yang terbaru, antrean tidak menumpuk.
          Topic: tag.slice(0, 32),
        },
        body: encrypted,
      });
      if (res.ok) delivered += 1;
      else if (res.status === 404 || res.status === 410) {
        await supabase.from("push_subscriptions").delete().eq("id", sub.id);
      } else {
        console.error("Push ditolak layanan:", res.status);
      }
    } catch (e) {
      console.error("Push gagal:", e instanceof Error ? e.message : String(e));
    }
  }
  return json({ success: true, delivered, subscriptions: subs.length }, 200);
});
