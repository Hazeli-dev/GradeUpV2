// Lencana akses portal TKA: "Gratis" (hijau) atau "Premium"
// (kuning, ikon kunci). Dipakai kartu set latihan, kartu
// tryout, kartu topik portal, dan halaman pengerjaan supaya
// siswa Free selalu tahu mana yang bisa langsung dikerjakan
// dan mana yang butuh Premium aktif. Pilihan gratisnya di
// src/data/tka/akses.ts.

import { Crown, Gift } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function TkaAksesBadge({ gratis }: { gratis: boolean }) {
  return gratis ? (
    <Badge variant="success" className="gap-1">
      <Gift className="h-3.5 w-3.5" /> Gratis
    </Badge>
  ) : (
    <Badge variant="warning" className="gap-1">
      <Crown className="h-3.5 w-3.5" /> Premium
    </Badge>
  );
}
