// Lencana akses portal TKA: "Gratis" (hijau) atau "Premium"
// (kuning, ikon kunci). Dipakai kartu set latihan, kartu
// tryout, kartu topik portal, dan halaman pengerjaan supaya
// siswa Free selalu tahu mana yang bisa langsung dikerjakan
// dan mana yang butuh Premium aktif. Pilihan gratisnya di
// src/data/tka/akses.ts.
//
// `label` opsional untuk konteks yang lebih spesifik, mis.
// kartu topik yang memuat set gratis menampilkan satu lencana
// "Mudah Gratis" saja (bukan Gratis + Premium sekaligus).

import { Crown, Gift } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function TkaAksesBadge({
  gratis,
  label,
}: {
  gratis: boolean;
  label?: string;
}) {
  return gratis ? (
    <Badge variant="success" className="gap-1">
      <Gift className="h-3.5 w-3.5" /> {label ?? "Gratis"}
    </Badge>
  ) : (
    <Badge variant="warning" className="gu-premium-chip gap-1">
      <Crown className="h-3.5 w-3.5" /> {label ?? "Premium"}
    </Badge>
  );
}
