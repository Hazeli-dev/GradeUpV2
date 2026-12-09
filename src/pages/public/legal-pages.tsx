import type { ReactNode } from "react";
import { Link } from "react-router-dom";

// Halaman legal publik GradeUp: Syarat & Ketentuan dan
// Kebijakan Refund. Kontak memakai kontak publik resmi
// GradeUp; sesuaikan bila badan usaha/alamat resmi berubah.

const CONTACT_EMAIL = "zaqicemerlang@gmail.com";
const CONTACT_PHONE = "+62 812-3377-3620";
const LAST_UPDATED = "9 Desember 2026";

function LegalShell({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden">
      <div className="container max-w-3xl py-16 sm:py-24">
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-400">
          {eyebrow}
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
          {title}
        </h1>
        <p className="mt-4 leading-relaxed text-slate-600 dark:text-slate-300">
          {intro}
        </p>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Terakhir diperbarui: {LAST_UPDATED}
        </p>
        <div className="mt-10 space-y-8">{children}</div>
      </div>
    </section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-lg font-bold text-slate-950 dark:text-white">
        {title}
      </h2>
      <div className="mt-2 space-y-3 leading-relaxed text-slate-600 dark:text-slate-300">
        {children}
      </div>
    </div>
  );
}

function ContactBlock() {
  return (
    <p>
      Hubungi kami melalui email{" "}
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        className="font-semibold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400"
      >
        {CONTACT_EMAIL}
      </a>{" "}
      atau telepon/WhatsApp {CONTACT_PHONE}. GradeUp berdomisili di
      Tanjunganom, Nganjuk, Jawa Timur.
    </p>
  );
}

export function TermsPage() {
  return (
    <LegalShell
      eyebrow="Legal"
      title="Syarat & Ketentuan"
      intro="Syarat ini mengatur penggunaan platform belajar GradeUp (gradeup.web.id), termasuk akun gratis dan paket Premium. Dengan membuat akun atau membeli paket Premium, Anda menyetujui syarat berikut."
    >
      <Section title="1. Layanan GradeUp">
        <p>
          GradeUp adalah platform belajar digital yang menyediakan materi
          pelajaran terstruktur, latihan dan simulasi ujian, serta evaluasi
          progres belajar untuk siswa SD, SMP, SMA, dan SMK. Sebagian fitur
          tersedia gratis, sebagian hanya untuk pengguna paket Premium.
        </p>
        <p>
          Kami berupaya menjaga layanan tetap berjalan dan materi tetap
          akurat, tetapi tidak menjamin layanan bebas gangguan setiap saat
          atau hasil belajar tertentu.
        </p>
      </Section>

      <Section title="2. Akun pengguna">
        <p>
          Satu akun untuk satu pengguna. Anda bertanggung jawab atas
          kerahasiaan kata sandi dan seluruh aktivitas pada akun Anda.
          Berikan data yang benar saat mendaftar, dan perbarui bila berubah.
          Akun gratis yang tidak aktif dalam jangka waktu lama dapat kami
          hapus sesuai kebijakan pembersihan akun; akun Premium aktif tidak
          dihapus karena ketidakaktifan.
        </p>
        <p>
          Dilarang menyalahgunakan layanan, antara lain mencoba mengakses
          akun orang lain, mengganggu sistem, atau menyalin dan
          memperjualbelikan materi GradeUp tanpa izin tertulis.
        </p>
      </Section>

      <Section title="3. Paket Premium dan pembayaran">
        <p>
          Harga paket Premium yang berlaku adalah harga yang tampil pada{" "}
          <Link
            to="/pricing"
            className="font-semibold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400"
          >
            halaman harga
          </Link>{" "}
          saat pembayaran dibuat. Pembayaran diproses melalui gerbang
          pembayaran Duitku dengan metode yang tersedia pada halaman
          pembayaran (antara lain QRIS, transfer/virtual account, dan
          e-wallet). GradeUp tidak menyimpan data kartu atau kredensial
          pembayaran Anda.
        </p>
        <p>
          Paket Premium aktif setelah pembayaran terkonfirmasi lunas oleh
          Duitku. Tagihan yang tidak dibayar sampai batas waktu pembayaran
          akan kedaluwarsa dengan sendirinya dan tidak menimbulkan kewajiban
          apa pun.
        </p>
      </Section>

      <Section title="4. Masa aktif dan perpanjangan">
        <p>
          Masa aktif Premium berjalan sejak pembayaran lunas selama durasi
          paket yang dibeli. Membeli paket lagi saat Premium masih aktif
          akan memperpanjang masa aktif dari tanggal berakhir yang lama,
          sehingga sisa masa aktif tidak hangus. Setelah masa aktif habis,
          akun kembali menjadi gratis dan akses fitur Premium berhenti;
          riwayat dan hasil belajar Anda tetap tersimpan.
        </p>
        <p>
          Paket Premium tidak diperpanjang otomatis dan tidak ada penagihan
          berulang tanpa tindakan Anda.
        </p>
      </Section>

      <Section title="5. Pengembalian dana (refund)">
        <p>
          Pengembalian dana diatur dalam{" "}
          <Link
            to="/kebijakan-refund"
            className="font-semibold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400"
          >
            Kebijakan Refund
          </Link>{" "}
          yang merupakan bagian tidak terpisahkan dari syarat ini.
        </p>
      </Section>

      <Section title="6. Perubahan harga dan syarat">
        <p>
          Kami dapat mengubah harga paket dan syarat ini dari waktu ke
          waktu. Perubahan harga tidak berlaku surut untuk paket yang sudah
          dibayar. Perubahan syarat berlaku sejak ditampilkan di halaman
          ini; penggunaan layanan setelahnya berarti Anda menyetujui syarat
          yang baru.
        </p>
      </Section>

      <Section title="7. Privasi ringkas">
        <p>
          Kami mengumpulkan data akun (nama, email, jenjang/kelas, sekolah
          bila diisi), aktivitas belajar, dan catatan transaksi yang
          diperlukan untuk menjalankan layanan. Data tersebut tidak kami
          jual kepada pihak lain. Tautan laporan orang tua hanya dapat
          dibuat dan dicabut oleh pemilik akun. Anda dapat meminta
          penghapusan akun melalui kontak di bawah.
        </p>
      </Section>

      <Section title="8. Kontak">
        <ContactBlock />
      </Section>
    </LegalShell>
  );
}

export function RefundPage() {
  return (
    <LegalShell
      eyebrow="Legal"
      title="Kebijakan Refund"
      intro="Kebijakan ini menjelaskan kapan pembayaran paket Premium GradeUp dapat dikembalikan, bagaimana cara mengajukannya, dan bagaimana prosesnya. Kami ingin setiap pembayaran yang tidak semestinya kembali ke Anda."
    >
      <Section title="1. Kondisi yang dapat direfund">
        <p>Pengembalian dana dapat diajukan bila:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Pembayaran ganda</strong> — Anda membayar paket yang sama
            lebih dari sekali untuk periode yang sama karena kesalahan
            sistem atau pembayaran terduplikasi.
          </li>
          <li>
            <strong>Premium tidak aktif karena gangguan teknis</strong> —
            pembayaran sudah lunas tetapi Premium tidak aktif dan kami tidak
            dapat mengaktifkannya dalam waktu wajar setelah Anda melapor.
          </li>
          <li>
            <strong>Belum memakai layanan Premium</strong> — pengajuan
            dilakukan paling lambat 3 hari sejak pembayaran lunas dan akun
            belum menggunakan fitur Premium (belum membuka materi/ujian
            Premium).
          </li>
        </ul>
        <p>
          Di luar kondisi di atas, pembayaran yang sudah lunas dan layanan
          Premium yang sudah dipakai pada umumnya tidak dapat dikembalikan,
          termasuk karena berubah pikiran setelah memakai layanan atau masa
          aktif yang tidak terpakai karena akun tidak digunakan.
        </p>
      </Section>

      <Section title="2. Cara mengajukan">
        <p>
          Kirim email ke{" "}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="font-semibold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400"
          >
            {CONTACT_EMAIL}
          </a>{" "}
          dengan subjek "Refund Premium GradeUp", berisi:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>email akun GradeUp Anda;</li>
          <li>nomor transaksi/order ID dan tanggal pembayaran;</li>
          <li>jumlah dan metode pembayaran;</li>
          <li>alasan pengajuan dan bukti pembayaran bila ada.</li>
        </ul>
        <p>
          Pengajuan paling lambat 14 hari sejak tanggal pembayaran, kecuali
          pembayaran ganda yang dapat diajukan kapan pun selama masa aktif
          paket terkait masih berjalan.
        </p>
      </Section>

      <Section title="3. Verifikasi dan proses">
        <p>
          Kami memeriksa catatan transaksi kami dan status pembayaran di
          Duitku. Hasil verifikasi kami sampaikan melalui email paling
          lambat 3 hari kerja sejak data pengajuan lengkap.
        </p>
        <p>
          Refund yang disetujui dikembalikan ke metode pembayaran asal
          melalui Duitku, sebesar jumlah yang Anda bayar untuk transaksi
          tersebut. Waktu dana diterima mengikuti kebijakan bank/penyedia
          pembayaran Anda, umumnya beberapa hari kerja setelah kami
          memprosesnya. Biaya yang sudah dipotong penyedia pembayaran dan
          tidak dapat kami tarik kembali akan kami jelaskan secara terbuka
          bila memengaruhi jumlah pengembalian.
        </p>
        <p>
          Bila refund disetujui untuk paket yang Premium-nya sudah aktif,
          masa aktif Premium dari transaksi tersebut akan dihentikan.
        </p>
      </Section>

      <Section title="4. Pembatalan">
        <p>
          Tagihan yang belum dibayar dapat dibiarkan kedaluwarsa dengan
          sendirinya tanpa biaya apa pun. Paket Premium yang sudah aktif
          tidak perlu dibatalkan karena tidak ada perpanjangan otomatis;
          akun otomatis kembali gratis setelah masa aktif habis.
        </p>
      </Section>

      <Section title="5. Kontak">
        <ContactBlock />
      </Section>
    </LegalShell>
  );
}
