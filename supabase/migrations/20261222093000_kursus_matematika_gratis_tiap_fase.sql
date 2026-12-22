-- Keputusan pemilik 22 Desember 2026: buka gratis 1 kursus
-- Matematika "Bilangan & Operasi Hitung" di tiap Fase B, C, D, E, F.
-- Total kursus gratis terbit 11 -> 16. Paket ujian tidak berubah
-- (tetap Premium, kecuali jatah coba TKA yang sudah ada).
-- Sudah diterapkan langsung ke database 22 Desember 2026.

update public.courses
set premium = false
where id in (
  '3159d684-b238-4b3e-8ea0-2feab7aacfdc', -- Level 2 (Fase B: Kelas 3-4 SD)
  '7c85bd48-9ca6-425d-85fe-85bb09d4fa53', -- Level 3 (Fase C: Kelas 5-6 SD)
  'd1b54f88-7204-4d8d-b245-03c745d06c2e', -- Level 4 (Fase D: Kelas 7-9 SMP)
  'c2f5c030-c591-4af3-8e65-f780b2f13072', -- Level 5 (Fase E: Kelas 10 SMA)
  '32f4037c-0b95-45a3-b504-329fdbcec16b'  -- Level 6 (Fase F: Kelas 11-12 SMA)
)
and status = 'Published';

-- Pengumuman terjadwal berangka 11 diperbarui ke 16.
update public.announcements
set content = replace(content, '11 kursus gratis', '16 kursus gratis')
where id = '20975e4a-831f-45d1-b2e9-6fbd2f53c28c';

update public.announcements
set title = '16 Kursus Gratis untuk Memulai Belajar',
    content = 'Baru mulai belajar di GradeUp? Ada 16 kursus gratis untukmu: kursus Level 1 SD kelas 1-2 meliputi Matematika, Bahasa Inggris, Pendidikan Pancasila, Pendidikan Agama Islam, PJOK, dan Seni, ditambah kursus Matematika Bilangan & Operasi Hitung gratis di tiap fase berikutnya, dari SD kelas 3-4 dan 5-6, SMP kelas 7-9, sampai SMA kelas 10 dan 11-12. Kursus gratis ini cocok untuk mengenal cara belajar di GradeUp sebelum melangkah lebih jauh.

Buka menu Materi Belajar dan mulai dari kursus yang paling kamu sukai. Ajak juga temanmu untuk belajar bersama, ya!'
where id = '51fff582-7aea-4dfd-8182-5b4ad935f69f';
