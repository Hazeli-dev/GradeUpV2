import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, BellOff, MessageCircle, ReceiptText, UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PushPermissionDialog } from "@/components/shared/push-permission-dialog";
import {
  syncPushSubscription,
  type PushStatus,
} from "@/lib/push-notifications";
import { supabase } from "@/lib/supabase";

/**
 * Lonceng notifikasi admin — tampil di header semua ukuran layar
 * (termasuk HP). Berbeda dari lonceng pengumuman siswa: isinya
 * kebutuhan admin (chat menunggu, pengguna baru, transaksi) dan
 * status izin push akun admin di perangkat ini.
 */
export function AdminNotificationBell() {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [waitingChats, setWaitingChats] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  const loadWaiting = useCallback(async () => {
    const { count } = await supabase
      .from("chat_conversations")
      .select("id", { count: "exact", head: true })
      .eq("status", "waiting");
    setWaitingChats(count ?? 0);
  }, []);

  useEffect(() => {
    syncPushSubscription().then(setStatus).catch(() => setStatus("unsupported"));
    void loadWaiting();
    // Head-count ringan; 3 menit cukup dan jangan jalan saat
    // tab admin tersembunyi.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadWaiting();
    }, 3 * 60_000);
    return () => window.clearInterval(timer);
  }, [loadWaiting]);

  return (
    <>
      <DropdownMenu onOpenChange={(open) => open && void loadWaiting()}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={
              waitingChats > 0
                ? `Notifikasi admin, ${waitingChats} chat menunggu`
                : "Notifikasi admin"
            }
            className="relative h-11 w-11 shrink-0"
          >
            {status === "active" ? (
              <Bell className="h-[18px] w-[18px]" />
            ) : (
              <BellOff className="h-[18px] w-[18px]" />
            )}
            {waitingChats > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-background">
                {waitingChats > 99 ? "99+" : waitingChats}
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-[320px] max-w-[calc(100vw-2rem)] border-emerald-200/70 p-2 shadow-xl dark:border-emerald-900/50"
        >
          <div className="px-2 py-2">
            <p className="text-sm font-bold">Notifikasi admin</p>
            <p className="text-xs text-muted-foreground">
              {status === "active"
                ? "Push aktif untuk akun admin ini: chat murid, pengguna baru, transaksi berhasil."
                : "Push belum aktif untuk akun admin ini di perangkat ini."}
            </p>
            {status !== "active" && status !== "unsupported" && (
              <Button
                type="button"
                size="sm"
                className="mt-2 w-full"
                onClick={() => setDialogOpen(true)}
              >
                Izinkan notifikasi
              </Button>
            )}
            {status === "unsupported" && (
              <p className="mt-2 text-xs text-muted-foreground">
                Browser ini belum mendukung push. Di iPhone/iPad, instal
                GradeUp ke Layar Utama dulu.
              </p>
            )}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/admin/chats" className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4" />
              Chat murid
              {waitingChats > 0 && (
                <span className="ml-auto rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                  {waitingChats} menunggu
                </span>
              )}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/admin/users" className="flex items-center gap-2">
              <UserPlus className="h-4 w-4" /> Pengguna baru
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/admin/transactions" className="flex items-center gap-2">
              <ReceiptText className="h-4 w-4" /> Transaksi
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <PushPermissionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        role="admin"
        onStatus={setStatus}
      />
    </>
  );
}
