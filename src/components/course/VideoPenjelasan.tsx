import { useEffect, useState } from "react";
import { MonitorPlay, Play } from "lucide-react";

// Pemutar "Video Penjelasan" di atas materi bagian.
//
// - Hanya ID video (11 karakter) yang disimpan di database
//   (lesson_sections.youtube_video_id), bukan URL/embed penuh.
// - ID kosong/tidak valid: blok ini tidak tampil sama sekali.
// - Lazy facade: thumbnail + tombol putar dulu; iframe
//   youtube-nocookie baru dimuat sesudah diklik, tanpa autoplay,
//   supaya halaman materi tetap ringan di HP.
// - Komponen ini hanya dirender di halaman belajar siswa; ID hanya
//   terbaca siswa yang berhak lewat RLS lesson_sections dan tidak
//   pernah diminta di katalog/halaman publik.

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function isValidYoutubeVideoId(
  value: string | null | undefined
): value is string {
  return typeof value === "string" && YOUTUBE_VIDEO_ID_PATTERN.test(value);
}

// Terima ID mentah maupun tautan YouTube yang ditempel admin
// (youtube.com/watch?v=..., youtu.be/..., /embed/..., /shorts/...),
// kembalikan ID 11 karakter atau null bila tidak dikenali.
export function parseYoutubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (YOUTUBE_VIDEO_ID_PATTERN.test(trimmed)) return trimmed;

  const match = trimmed.match(
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?[^#]*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

type VideoPenjelasanProps = {
  videoId: string | null | undefined;
  sectionTitle?: string;
};

export function VideoPenjelasan({
  videoId,
  sectionTitle,
}: VideoPenjelasanProps) {
  const [playing, setPlaying] = useState(false);

  // Pindah bagian materi: kembali ke facade, jangan bawa iframe lama.
  useEffect(() => {
    setPlaying(false);
  }, [videoId]);

  if (!isValidYoutubeVideoId(videoId)) return null;

  const label = sectionTitle
    ? `Video Penjelasan: ${sectionTitle}`
    : "Video Penjelasan";

  return (
    <div className="px-4 pt-5 sm:px-7 sm:pt-7 lg:px-9">
      <div className="mx-auto w-full max-w-4xl">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">
          <MonitorPlay className="h-5 w-5" aria-hidden="true" />
          Video Penjelasan
        </div>

        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-emerald-100 bg-slate-950 shadow-sm dark:border-emerald-400/10">
          {playing ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0`}
              title={label}
              className="absolute inset-0 h-full w-full border-0"
              allow="accelerometer; encrypted-media; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              aria-label={`Putar ${label}`}
              className="group absolute inset-0 block h-full w-full cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-emerald-500/70"
            >
              <img
                src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                alt=""
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-slate-950/20 transition group-hover:from-slate-950/60 motion-reduce:transition-none"
              />
              <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg ring-4 ring-white/30 transition group-hover:scale-105 group-hover:bg-emerald-500 motion-reduce:transition-none sm:h-[72px] sm:w-[72px]">
                  <Play
                    className="ml-1 h-8 w-8 fill-current"
                    aria-hidden="true"
                  />
                </span>
                <span className="text-sm font-bold text-white drop-shadow sm:text-base">
                  Putar video penjelasan
                </span>
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
