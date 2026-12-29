import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Moon, Settings, Sun, User } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { resolveAvatarSrc } from "@/data/avatar-options";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { initials } from "@/utils/format";
import { useTheme } from "@/utils/theme-provider";
import { pesanErrorSiswa } from "@/lib/pesan-error";

export function UserMenu({
  name,
  email,
  avatarUrl,
  settingsTo,
}: {
  name: string;
  email: string;
  avatarUrl?: string | null;
  settingsTo: string;
}) {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  const avatarSrc = resolveAvatarSrc(avatarUrl);

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      toast.success("Berhasil keluar dari akun.");
      navigate("/login", { replace: true });
    } catch (error) {
      const message =
        pesanErrorSiswa(error, "Terjadi kesalahan.");

      toast.error("Gagal keluar: " + message);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Menu akun" className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl p-1 pr-2 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Avatar className="h-9 w-9">
          {avatarSrc && (
            <AvatarImage src={avatarSrc} alt={name} />
          )}
          <AvatarFallback>{initials(name)}</AvatarFallback>
        </Avatar>

        <span className="hidden text-left leading-tight md:block">
          <span className="block text-sm font-bold">{name}</span>
          <span className="block text-xs text-muted-foreground">
            {email}
          </span>
        </span>

        <ChevronDown className="hidden h-4 w-4 text-muted-foreground md:block" />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Akun Saya</DropdownMenuLabel>

        <DropdownMenuItem asChild>
          <Link to={settingsTo}>
            <User />
            Profil
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem asChild>
          <Link to={settingsTo}>
            <Settings />
            Pengaturan
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            setTheme(isDark ? "light" : "dark");
          }}
        >
          {isDark ? <Sun /> : <Moon />}
          {isDark ? "Mode terang" : "Mode gelap"}
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          destructive
          onSelect={(event) => {
            event.preventDefault();
            void handleLogout();
          }}
        >
          <LogOut />
          Keluar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
