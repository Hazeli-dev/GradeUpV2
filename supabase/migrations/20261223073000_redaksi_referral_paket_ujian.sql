-- Perjelas redaksi promo referral fase 2 (23 Des 2026):
-- "mengerjakan paket pertama" membingungkan siswa. Logika sistem
-- (referral_phase2_try_qualify) menghitung satu paket UJIAN yang
-- selesai (exam_attempts berstatus completed), bukan
-- latihan/checkpoint di dalam kursus. Redaksi pengumuman dan
-- jawaban cepat Chat Siswa disamakan dengan logika itu.

update public.announcements
   set content = replace(
         content,
         'mengisi kelas dan mengerjakan paket pertamanya.',
         'mengisi kelas dan menyelesaikan satu paket ujian pertamanya di menu Paket Ujian (bukan latihan/checkpoint di dalam kursus).'
       ),
       updated_at = now()
 where title = 'Ajak Teman, Sama-Sama Dapat Premium Gratis!'
   and content like '%mengerjakan paket pertamanya%';

update public.chat_faqs
   set answer = replace(
         answer,
         'menyelesaikan paket pertamanya.',
         'menyelesaikan satu paket ujian pertamanya di menu Paket Ujian (bukan latihan/checkpoint di dalam kursus).'
       )
 where answer like '%menyelesaikan paket pertamanya%';
