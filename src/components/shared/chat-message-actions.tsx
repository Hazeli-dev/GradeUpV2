import { useState } from "react";
import { Check, Loader2, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";

/**
 * Tombol edit/hapus untuk pesan chat milik sendiri.
 * Keamanan ditegakkan server (RPC hanya mengubah pesan dengan
 * sender_id = pengguna login; balasan otomatis tidak bisa disentuh),
 * komponen ini hanya tampilannya.
 */
export function ChatMessageActions({
  messageId,
  content,
  onChanged,
}: {
  messageId: string;
  content: string;
  onChanged: () => void | Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(content);
  const [busy, setBusy] = useState(false);

  const saveEdit = async () => {
    const trimmed = draft.trim();

    if (!trimmed) {
      toast.error("Pesan tidak boleh kosong.");
      return;
    }

    if (trimmed.length > 2000) {
      toast.error("Pesan maksimal 2.000 karakter.");
      return;
    }

    if (trimmed === content) {
      setEditing(false);
      return;
    }

    setBusy(true);

    try {
      const { data, error } = await supabase.rpc(
        "edit_gradeup_chat_message",
        { p_message_id: messageId, p_content: trimmed }
      );

      if (error) throw error;
      if (!data) {
        throw new Error(
          "Pesan ini tidak bisa diedit. Mungkin sudah dihapus."
        );
      }

      setEditing(false);
      await onChanged();
      toast.success("Pesan berhasil diedit.");
    } catch (error) {
      console.error("Gagal mengedit pesan:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Pesan gagal diedit. Silakan coba lagi."
      );
    } finally {
      setBusy(false);
    }
  };

  const deleteMessage = async () => {
    const confirmed = window.confirm(
      "Hapus pesan ini? Isinya akan hilang untuk semua pihak dan tidak dapat dipulihkan."
    );

    if (!confirmed) return;

    setBusy(true);

    try {
      const { data, error } = await supabase.rpc(
        "delete_gradeup_chat_message",
        { p_message_id: messageId }
      );

      if (error) throw error;
      if (!data) {
        throw new Error("Pesan ini tidak bisa dihapus.");
      }

      await onChanged();
      toast.success("Pesan berhasil dihapus.");
    } catch (error) {
      console.error("Gagal menghapus pesan:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Pesan gagal dihapus. Silakan coba lagi."
      );
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <div className="mt-2 space-y-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={Math.min(6, Math.max(2, draft.split("\n").length))}
          maxLength={2000}
          autoFocus
          className="w-full resize-y rounded-lg border border-emerald-200 bg-white px-2.5 py-2 text-sm leading-relaxed text-slate-900 outline-none focus:border-emerald-500 dark:border-emerald-800 dark:bg-slate-900 dark:text-slate-100"
          aria-label="Edit pesan"
        />

        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={() => {
              setDraft(content);
              setEditing(false);
            }}
            disabled={busy}
            className="flex items-center gap-1 rounded-md bg-white/20 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/30 disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
            Batal
          </button>

          <button
            type="button"
            onClick={() => void saveEdit()}
            disabled={busy || !draft.trim()}
            className="flex items-center gap-1 rounded-md bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            Simpan
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-1 flex justify-end gap-1">
      <button
        type="button"
        onClick={() => {
          setDraft(content);
          setEditing(true);
        }}
        disabled={busy}
        title="Edit pesan"
        aria-label="Edit pesan"
        className="rounded-md p-1.5 text-emerald-100 transition-colors hover:bg-white/20 hover:text-white disabled:opacity-50"
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={() => void deleteMessage()}
        disabled={busy}
        title="Hapus pesan"
        aria-label="Hapus pesan"
        className="rounded-md p-1.5 text-emerald-100 transition-colors hover:bg-white/20 hover:text-white disabled:opacity-50"
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Trash2 className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}
