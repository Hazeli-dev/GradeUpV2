/**
 * Turunan WebP sampul kursus (hemat bandwidth, gambar asli tidak diganti).
 *
 * Sampul asli JPG di bucket publik `course-thumbnails` tetap menjadi
 * sumbernya. Untuk pengunjung dikirim turunan ringan yang sudah
 * diunggah ke prefix `webp-640/` (kartu katalog/beranda) dan
 * `webp-1024/` (detail kursus) dengan cache immutable 1 tahun,
 * dibuat oleh skrip buat-turunan-webp.py (WebP q80).
 *
 * Bila URL bukan sampul bucket tersebut (mis. URL eksternal atau
 * sampul baru yang turunannya belum dibuat), fungsi mengembalikan
 * null dan pemanggil memakai URL asli apa adanya; komponen juga
 * wajib jatuh kembali ke JPG asli lewat onError bila turunan gagal
 * dimuat.
 */

const COURSE_THUMBNAIL_RE =
  /^(https?:\/\/[^/]+\/storage\/v1\/object\/public\/course-thumbnails\/)([^/?#]+)\.(?:jpe?g|png)$/i;

export function courseThumbnailWebp(
  thumbnail: string | null | undefined,
  width: 640 | 1024
): string | null {
  if (!thumbnail) return null;
  const match = COURSE_THUMBNAIL_RE.exec(thumbnail.trim());
  if (!match) return null;
  return `${match[1]}webp-${width}/${match[2]}.webp`;
}

export function courseThumbnailSrcSet(
  thumbnail: string | null | undefined
): string | undefined {
  const webp640 = courseThumbnailWebp(thumbnail, 640);
  const webp1024 = courseThumbnailWebp(thumbnail, 1024);
  if (!webp640 || !webp1024) return undefined;
  return `${webp640} 640w, ${webp1024} 1024w`;
}

/**
 * Penangan onError bersama: turunan WebP gagal -> muat JPG asli;
 * JPG asli pun gagal -> sembunyikan gambar (perilaku lama).
 * Mengembalikan true bila fallback ke asli dilakukan.
 */
export function fallbackToOriginalThumbnail(
  event: { currentTarget: HTMLImageElement },
  thumbnail: string | null | undefined
): boolean {
  const img = event.currentTarget;
  if (thumbnail && img.dataset.thumbnailFallback !== "original") {
    img.dataset.thumbnailFallback = "original";
    img.removeAttribute("srcset");
    img.src = thumbnail;
    return true;
  }
  img.style.display = "none";
  return false;
}
