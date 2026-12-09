import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BellOff, CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/lib/supabase";

/**
 * Halaman publik berhenti pengingat belajar:
 * /berhenti-pengingat/:token
 * Tanpa login; token dari email. Berhenti hanya setelah tombol
 * ditekan (bukan otomatis saat halaman dibuka) agar pemindaian
 * tautan oleh layanan email tidak mematikan pengingat tanpa
 * sepengetahuan siswa. RPC unsubscribe_learning_reminder
 * benar-benar mematikan toggle di profil.
 */
export default function UnsubscribeLearningReminderPage() {
  const { token } = useParams<{ token: string }>();
  const [state, setState] = useState<
    "idle" | "working" | "done" | "invalid" | "error"
  >("idle");

  async function unsubscribe() {
    if (!token) {
      setState("invalid");
      return;
    }
    setState("working");
    const { data, error } = await supabase.rpc(
      "unsubscribe_learning_reminder",
      { p_token: token },
    );
    if (error) {
      // Token bukan UUID valid juga masuk sini.
      setState(
        error.message.toLowerCase().includes("uuid")
          ? "invalid"
          : "error",
      );
      return;
    }
    setState(data ? "done" : "invalid");
  }

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-xl items-center px-4 py-12">
      <Card className="w-full">
        <CardContent className="space-y-4 p-6 text-center sm:p-8">
          {state === "done" ? (
            <>
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h1 className="text-2xl font-extrabold">
                Pengingat belajar dimatikan
              </h1>
              <p className="text-sm text-muted-foreground">
                Kamu tidak akan menerima email pengingat belajar lagi.
                Email penting lain, seperti bukti bayar dan pengingat
                Premium berakhir, tetap dikirim bila berlaku. Kamu bisa
                menyalakannya lagi kapan saja di Pengaturan &gt;
                Preferensi Belajar setelah masuk.
              </p>
              <Button asChild>
                <Link to="/dashboard">Ke Dashboard</Link>
              </Button>
            </>
          ) : (
            <>
              <BellOff className="mx-auto h-12 w-12 text-emerald-600" />
              <h1 className="text-2xl font-extrabold">
                Berhenti menerima pengingat belajar?
              </h1>
              <p className="text-sm text-muted-foreground">
                Pengingat belajar paling banyak dikirim sekali seminggu,
                hanya bila target mingguanmu belum tercapai atau streak
                belajarmu terancam putus. Kalau kamu berhenti, email
                pengingat itu tidak akan dikirim lagi sampai kamu
                menyalakannya kembali di Pengaturan.
              </p>
              {state === "invalid" ? (
                <p className="text-sm font-semibold text-red-600">
                  Tautan ini tidak valid atau sudah tidak berlaku. Kamu
                  tetap bisa mematikan pengingat di Pengaturan &gt;
                  Preferensi Belajar setelah masuk.
                </p>
              ) : null}
              {state === "error" ? (
                <p className="text-sm font-semibold text-red-600">
                  Gagal memproses permintaan. Coba lagi sebentar lagi,
                  atau matikan lewat Pengaturan &gt; Preferensi Belajar
                  setelah masuk.
                </p>
              ) : null}
              <div className="flex flex-col justify-center gap-3 sm:flex-row">
                <Button
                  type="button"
                  onClick={() => void unsubscribe()}
                  disabled={state === "working"}
                >
                  {state === "working"
                    ? "Memproses..."
                    : "Ya, berhenti menerima pengingat"}
                </Button>
                <Button asChild variant="outline">
                  <Link to="/dashboard">Tetap terima, ke Dashboard</Link>
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
