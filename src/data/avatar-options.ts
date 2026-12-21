/**
 * Pilihan avatar profil siswa.
 * Gambar WebP 256x256 dihasilkan saat build ke public/avatars/
 * (scripts/generate-avatars.mjs dari base64 teks di scripts/) dan
 * dimuat sebagai berkas gambar biasa, BUKAN data URI di bundle JS,
 * supaya halaman siswa tidak membayar 24 gambar sekaligus di HP
 * RAM kecil. Database hanya menyimpan id avatar terpilih di kolom
 * profiles.avatar_url.
 */

export type AvatarOption = {
  id: string;
  label: string;
  src: string;
};

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: "avatar-01", label: "Siswa Ceria", src: "/avatars/avatar-01.webp" },
  { id: "avatar-02", label: "Siswi Berhijab", src: "/avatars/avatar-02.webp" },
  { id: "avatar-03", label: "Kutu Buku", src: "/avatars/avatar-03.webp" },
  { id: "avatar-04", label: "Anak Keren", src: "/avatars/avatar-04.webp" },
  { id: "avatar-05", label: "Kucing Wisuda", src: "/avatars/avatar-05.webp" },
  { id: "avatar-06", label: "Burung Hantu Pintar", src: "/avatars/avatar-06.webp" },
  { id: "avatar-07", label: "Robot Lucu", src: "/avatars/avatar-07.webp" },
  { id: "avatar-08", label: "Astronot Cilik", src: "/avatars/avatar-08.webp" },
  { id: "avatar-09", label: "Rubah", src: "/avatars/avatar-09.webp" },
  { id: "avatar-10", label: "Panda", src: "/avatars/avatar-10.webp" },
  { id: "avatar-11", label: "Superhero Cilik", src: "/avatars/avatar-11.webp" },
  { id: "avatar-12", label: "Dino Lucu", src: "/avatars/avatar-12.webp" },
  { id: "avatar-13", label: "Siswi Ceria", src: "/avatars/avatar-13.webp" },
  { id: "avatar-14", label: "Siswa Berkacamata", src: "/avatars/avatar-14.webp" },
  { id: "avatar-15", label: "Siswi Berhijab Krem", src: "/avatars/avatar-15.webp" },
  { id: "avatar-16", label: "Anak Penjelajah", src: "/avatars/avatar-16.webp" },
  { id: "avatar-17", label: "Kelinci Pintar", src: "/avatars/avatar-17.webp" },
  { id: "avatar-18", label: "Penguin Belajar", src: "/avatars/avatar-18.webp" },
  { id: "avatar-19", label: "Koala", src: "/avatars/avatar-19.webp" },
  { id: "avatar-20", label: "Singa Kecil", src: "/avatars/avatar-20.webp" },
  { id: "avatar-21", label: "Kura-kura Bijak", src: "/avatars/avatar-21.webp" },
  { id: "avatar-22", label: "Lebah Rajin", src: "/avatars/avatar-22.webp" },
  { id: "avatar-23", label: "Anak Musik", src: "/avatars/avatar-23.webp" },
  { id: "avatar-24", label: "Anak Olahraga", src: "/avatars/avatar-24.webp" },
];

/**
 * Mengubah nilai profiles.avatar_url menjadi src gambar:
 * id avatar bawaan -> path berkas avatar, URL http(s)/path absolut
 * diteruskan apa adanya. Mengembalikan null bila tidak ada avatar,
 * supaya tampilan memakai inisial nama.
 */
export function resolveAvatarSrc(
  avatarUrl: string | null | undefined
): string | null {
  if (!avatarUrl) return null;
  const option = AVATAR_OPTIONS.find((item) => item.id === avatarUrl);
  if (option) return option.src;
  if (/^https?:\/\//.test(avatarUrl) || avatarUrl.startsWith("/")) {
    return avatarUrl;
  }
  return null;
}
