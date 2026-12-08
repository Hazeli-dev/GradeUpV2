import { useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  Crown,
  Medal,
  RefreshCw,
  Trophy,
  Zap,
} from "lucide-react";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageSkeleton } from "@/components/shared/states";
import { resolveAvatarSrc } from "@/data/avatar-options";
import {
  fetchLeaderboard,
  type Leaderboard,
  type LeaderboardEntry,
} from "@/services/gamification.service";
import { initials } from "@/utils/format";
import { cn } from "@/lib/utils";

const headingText = "text-slate-900 dark:text-white";
const mutedText = "text-slate-500 dark:text-slate-400";

function formatResetDate(resetAt: string | null): string | null {
  if (!resetAt) return null;
  const date = new Date(resetAt);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function RankAvatar({
  entry,
  sizeClass,
}: {
  entry: LeaderboardEntry;
  sizeClass: string;
}) {
  const src = resolveAvatarSrc(entry.avatarUrl);
  return (
    <Avatar className={cn("shrink-0", sizeClass)}>
      {src && <AvatarImage src={src} alt={entry.displayName} />}
      <AvatarFallback className="bg-emerald-100 font-extrabold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
        {initials(entry.displayName)}
      </AvatarFallback>
    </Avatar>
  );
}

const PODIUM_STYLES = [
  {
    ring: "ring-amber-400",
    badge: "bg-amber-400 text-amber-950",
    label: "Juara 1",
    icon: Crown,
    iconClass: "text-amber-400",
    card: "border-amber-300/70 bg-gradient-to-b from-amber-50 via-white to-white dark:border-amber-800/60 dark:from-amber-950/40 dark:via-slate-900 dark:to-slate-900",
  },
  {
    ring: "ring-slate-300",
    badge: "bg-slate-300 text-slate-800",
    label: "Juara 2",
    icon: Medal,
    iconClass: "text-slate-400",
    card: "border-slate-300/70 bg-gradient-to-b from-slate-50 via-white to-white dark:border-slate-700 dark:from-slate-800/60 dark:via-slate-900 dark:to-slate-900",
  },
  {
    ring: "ring-orange-300",
    badge: "bg-orange-300 text-orange-950",
    label: "Juara 3",
    icon: Medal,
    iconClass: "text-orange-400",
    card: "border-orange-300/70 bg-gradient-to-b from-orange-50 via-white to-white dark:border-orange-900/60 dark:from-orange-950/40 dark:via-slate-900 dark:to-slate-900",
  },
] as const;

export default function LeaderboardPage() {
  const [loading, setLoading] = useState(true);
  const [board, setBoard] = useState<Leaderboard | null>(null);

  useEffect(() => {
    let cancelled = false;

    void fetchLeaderboard(50).then((data) => {
      if (!cancelled) {
        setBoard(data);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <PageSkeleton />;

  if (!board) {
    return (
      <div className="mx-auto flex min-h-[55vh] w-full max-w-xl items-center justify-center px-4">
        <Card className="card-premium w-full rounded-3xl">
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertCircle className="h-7 w-7" />
            </div>
            <div>
              <h2 className={cn("font-bold", headingText)}>
                Papan peringkat belum tersedia
              </h2>
              <p className={cn("mt-1 text-sm", mutedText)}>
                Peringkat belum bisa dimuat saat ini. Coba muat ulang
                sebentar lagi, ya.
              </p>
            </div>
            <Button
              onClick={() => window.location.reload()}
              className="gap-2 rounded-xl bg-teal-700 font-bold text-white hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <RefreshCw className="h-4 w-4" />
              Muat ulang
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const resetLabel = formatResetDate(board.resetAt);
  const podium = board.entries.slice(0, 3);
  const meInList = board.entries.some((entry) => entry.isMe);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 px-1 pb-12 sm:px-2 sm:space-y-8">
      {/* Judul + musim */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-600 p-6 text-white shadow-lg sm:p-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-amber-300/25 blur-3xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              <Trophy className="h-7 w-7 text-amber-300" />
              Papan Peringkat
            </h1>
            <p className="mt-1.5 text-sm font-medium text-emerald-50/90">
              {board.seasonName
                ? `${board.seasonName} — kumpulkan XP sebanyak-banyaknya musim ini!`
                : "Kumpulkan XP sebanyak-banyaknya musim ini!"}
            </p>
            {resetLabel && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">
                <CalendarClock className="h-3.5 w-3.5" />
                XP musim direset pada {resetLabel}
              </p>
            )}
          </div>

          {board.me && (
            <div className="rounded-2xl bg-white/15 px-5 py-3.5 text-center backdrop-blur-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-50/85">
                Peringkatmu
              </p>
              <p className="text-2xl font-extrabold leading-tight">
                #{board.me.rank}
              </p>
              <p className="inline-flex items-center gap-1 text-xs font-bold text-amber-200">
                <Zap className="h-3.5 w-3.5 fill-current" />
                {board.me.totalXp.toLocaleString("id-ID")} XP
              </p>
            </div>
          )}
        </div>
      </div>

      {board.entries.length === 0 ? (
        <Card className="card-premium rounded-3xl">
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <Trophy className="h-10 w-10 text-amber-400" />
            <h2 className={cn("font-bold", headingText)}>
              Belum ada peringkat
            </h2>
            <p className={cn("max-w-md text-sm", mutedText)}>
              Jadilah yang pertama! Selesaikan materi, ujian, atau
              bermain game untuk mengumpulkan XP dan masuk papan
              peringkat.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Podium 3 teratas */}
          <div className="grid gap-4 sm:grid-cols-3">
            {podium.map((entry, index) => {
              const style = PODIUM_STYLES[index];
              const Icon = style.icon;
              return (
                <Card
                  key={entry.rank}
                  className={cn(
                    "relative overflow-hidden rounded-3xl border shadow-sm",
                    style.card,
                    entry.isMe &&
                      "outline outline-2 outline-emerald-500"
                  )}
                >
                  <CardContent className="flex flex-col items-center gap-2 p-6 text-center">
                    <Icon
                      className={cn("h-7 w-7", style.iconClass)}
                    />
                    <div
                      className={cn(
                        "rounded-full ring-4",
                        style.ring
                      )}
                    >
                      <RankAvatar
                        entry={entry}
                        sizeClass="h-16 w-16 text-lg"
                      />
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider",
                        style.badge
                      )}
                    >
                      {style.label}
                    </span>
                    <p
                      className={cn(
                        "max-w-full truncate text-base font-extrabold",
                        headingText
                      )}
                    >
                      {entry.displayName}
                      {entry.isMe && (
                        <span className="ml-1.5 rounded-full bg-emerald-500 px-2 py-0.5 align-middle text-[10px] font-extrabold text-white">
                          Kamu
                        </span>
                      )}
                    </p>
                    <p className={cn("text-xs font-semibold", mutedText)}>
                      Level {entry.level}
                    </p>
                    <p className="inline-flex items-center gap-1 text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                      <Zap className="h-4 w-4 fill-current" />
                      {entry.totalXp.toLocaleString("id-ID")} XP
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Daftar peringkat */}
          <Card className="card-premium overflow-hidden rounded-3xl">
            <CardContent className="p-0">
              <ol className="divide-y divide-emerald-100/80 dark:divide-slate-800">
                {board.entries.map((entry) => (
                  <li
                    key={entry.rank}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 sm:px-6",
                      entry.isMe &&
                        "bg-emerald-50/90 dark:bg-emerald-950/40"
                    )}
                  >
                    <span
                      className={cn(
                        "w-10 shrink-0 text-center text-sm font-extrabold",
                        entry.rank <= 3
                          ? "text-amber-500"
                          : mutedText
                      )}
                    >
                      #{entry.rank}
                    </span>
                    <RankAvatar
                      entry={entry}
                      sizeClass="h-10 w-10 text-xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-sm font-bold",
                          headingText
                        )}
                      >
                        {entry.displayName}
                        {entry.isMe && (
                          <span className="ml-1.5 rounded-full bg-emerald-500 px-2 py-0.5 align-middle text-[10px] font-extrabold text-white">
                            Kamu
                          </span>
                        )}
                      </p>
                      <p
                        className={cn(
                          "text-xs font-medium",
                          mutedText
                        )}
                      >
                        Level {entry.level}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                      <Zap className="h-4 w-4 fill-current" />
                      {entry.totalXp.toLocaleString("id-ID")} XP
                    </span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          {board.me && !meInList && (
            <Card className="rounded-3xl border border-emerald-300/70 bg-emerald-50/80 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-950/30">
              <CardContent className="flex items-center justify-between gap-3 p-5">
                <div>
                  <p
                    className={cn(
                      "text-sm font-extrabold",
                      headingText
                    )}
                  >
                    Peringkatmu saat ini #{board.me.rank}
                  </p>
                  <p className={cn("mt-0.5 text-xs", mutedText)}>
                    Terus kumpulkan XP untuk naik ke daftar teratas!
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                  <Zap className="h-4 w-4 fill-current" />
                  {board.me.totalXp.toLocaleString("id-ID")} XP
                </span>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
