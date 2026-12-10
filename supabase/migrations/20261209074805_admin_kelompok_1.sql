-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/admin-kelompok-1/admin-kelompok-1.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- ============================================================
-- Admin Kelompok 1 — GradeUp (2026-12-09)
-- Keputusan user: bereskan kelompok 1 hasil evaluasi admin.
--
-- Isi:
--   1. RPC get_admin_analytics()  — agregat halaman Laporan &
--      Analitik (menggantikan duplikat halaman Paket Premium).
--   2. RPC get_admin_overview()   — agregat Overview Admin,
--      menggantikan tarik-semua-profil/paket/attempt/transaksi
--      ke browser (PostgREST mentok 1.000 baris diam-diam).
--   3. Cabut EXECUTE cleanup_old_work_history() dari PUBLIC /
--      anon / authenticated. pg_cron berjalan sebagai postgres
--      (pemilik fungsi), jadi jadwal pembersihan tetap jalan.
--
-- Pengaman: kedua RPC SECURITY DEFINER, search_path kosong,
-- cek admin di dalam fungsi (is_gradeup_admin), REVOKE PUBLIC,
-- GRANT EXECUTE hanya authenticated. Tanpa tabel baru.
-- Indeks: tidak ditambah — tabel yang diagregat masih kecil
-- (profiles/exam_attempts/learning_activities/transactions
-- ratusan baris); indeks yang sudah ada cukup. Tinjau lagi
-- bila siswa aktif sudah ribuan.
-- Idempoten: aman dijalankan ulang.
-- ============================================================

-- 1. Analitik admin ------------------------------------------
create or replace function public.get_admin_analytics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_result jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat analitik.';
  end if;

  select jsonb_build_object(
    'generated_at', v_now,
    -- Siswa
    'students_total', (
      select count(*) from public.profiles where role = 'student'
    ),
    'students_new_7d', (
      select count(*) from public.profiles
      where role = 'student' and created_at >= v_now - interval '7 days'
    ),
    'students_new_30d', (
      select count(*) from public.profiles
      where role = 'student' and created_at >= v_now - interval '30 days'
    ),
    'students_active_7d', (
      select count(distinct user_id) from (
        select user_id from public.learning_activities
        where status = 'completed'
          and created_at >= v_now - interval '7 days'
        union
        select user_id from public.exam_attempts
        where created_at >= v_now - interval '7 days'
      ) aktif
      where user_id is not null
    ),
    'students_active_30d', (
      select count(distinct user_id) from (
        select user_id from public.learning_activities
        where status = 'completed'
          and created_at >= v_now - interval '30 days'
        union
        select user_id from public.exam_attempts
        where created_at >= v_now - interval '30 days'
      ) aktif
      where user_id is not null
    ),
    -- Belajar
    'lessons_completed_total', (
      select count(*) from public.learning_activities
      where status = 'completed'
    ),
    'lessons_completed_30d', (
      select count(*) from public.learning_activities
      where status = 'completed'
        and created_at >= v_now - interval '30 days'
    ),
    'exams_taken_total', (
      select count(*) from public.exam_attempts
    ),
    'exams_taken_30d', (
      select count(*) from public.exam_attempts
      where created_at >= v_now - interval '30 days'
    ),
    -- Rata-rata hanya dari ujian yang benar-benar dijawab
    -- (attempt kosong tidak mengotori rata-rata).
    'exam_avg_score', (
      select round(avg(score)::numeric, 1)
      from public.exam_attempts
      where coalesce(correct_count, 0) + coalesce(wrong_count, 0) > 0
    ),
    'exam_answered_count', (
      select count(*) from public.exam_attempts
      where coalesce(correct_count, 0) + coalesce(wrong_count, 0) > 0
    ),
    -- Paket siswa: Premium aktif vs Free
    'premium_active', (
      select count(*) from public.profiles
      where role = 'student'
        and is_premium is true
        and premium_until is not null
        and premium_until > v_now
    ),
    'free_students', (
      select count(*) from public.profiles
      where role = 'student'
        and not (
          is_premium is true
          and premium_until is not null
          and premium_until > v_now
        )
    ),
    -- Pendapatan: transaksi pembayaran berstatus success
    'revenue_success_total', (
      select coalesce(sum(amount), 0)
      from public.payment_transactions
      where status = 'success'
    ),
    'revenue_success_30d', (
      select coalesce(sum(amount), 0)
      from public.payment_transactions
      where status = 'success'
        and created_at >= v_now - interval '30 days'
    ),
    'payments_success_count', (
      select count(*) from public.payment_transactions
      where status = 'success'
    ),
    -- Konten terbit
    'courses_published', (
      select count(*) from public.courses where status = 'Published'
    ),
    'courses_total', (
      select count(*) from public.courses
    ),
    'exam_packages_published', (
      select count(*) from public.exam_packages
      where is_published is true and status is distinct from 'Draft'
    ),
    'exam_packages_total', (
      select count(*) from public.exam_packages
    ),
    -- Tren 30 hari per hari (zona Asia/Jakarta):
    -- pendaftaran siswa baru + aktivitas belajar selesai + ujian.
    'trend_30d', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'date', to_char(hari.tanggal, 'YYYY-MM-DD'),
          'registrations', coalesce(daftar.jumlah, 0),
          'activities', coalesce(aktivitas.jumlah, 0)
        ) order by hari.tanggal
      ), '[]'::jsonb)
      from (
        select generate_series(
          (v_now at time zone 'Asia/Jakarta')::date - 29,
          (v_now at time zone 'Asia/Jakarta')::date,
          interval '1 day'
        )::date as tanggal
      ) hari
      left join (
        select (created_at at time zone 'Asia/Jakarta')::date as tanggal,
               count(*) as jumlah
        from public.profiles
        where role = 'student'
          and created_at >= v_now - interval '31 days'
        group by 1
      ) daftar on daftar.tanggal = hari.tanggal
      left join (
        select tanggal, sum(jumlah) as jumlah from (
          select (created_at at time zone 'Asia/Jakarta')::date as tanggal,
                 count(*) as jumlah
          from public.learning_activities
          where status = 'completed'
            and created_at >= v_now - interval '31 days'
          group by 1
          union all
          select (created_at at time zone 'Asia/Jakarta')::date,
                 count(*)
          from public.exam_attempts
          where created_at >= v_now - interval '31 days'
          group by 1
        ) gabung
        group by tanggal
      ) aktivitas on aktivitas.tanggal = hari.tanggal
    )
  ) into v_result;

  return v_result;
end;
$$;

-- 2. Overview admin ------------------------------------------
-- Meniru persis definisi lama Overview (termasuk filter
-- transaksi Production Duitku merchant D25895 dan status
-- settlement untuk pendapatan), tetapi dihitung di server.
create or replace function public.get_admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_result jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat overview admin.';
  end if;

  with produksi as (
    -- Order ID transaksi Production saja.
    select distinct merchant_order_id
    from public.payment_transactions
    where raw_response ->> 'merchantCode' = 'D25895'
      and merchant_order_id is not null
  ),
  transaksi_settlement as (
    select t.*
    from public.transactions t
    join produksi p on p.merchant_order_id = t.invoice_number
    where t.status = 'settlement'
      and t.created_at >= date_trunc('month', v_now) - interval '5 months'
  )
  select jsonb_build_object(
    'generated_at', v_now,
    'total_students', (
      select count(*) from public.profiles where role = 'student'
    ),
    'active_students_30d', (
      select count(distinct user_id)
      from public.exam_attempts
      where status = 'completed'
        and created_at >= v_now - interval '30 days'
        and user_id is not null
    ),
    'premium_active', (
      select count(*) from public.profiles
      where role = 'student'
        and lower(coalesce(plan, '')) = 'premium'
        and is_premium is true
        and premium_until is not null
        and premium_until > v_now
    ),
    'exam_packages_total', (
      select count(*) from public.exam_packages
    ),
    'exam_packages_published', (
      select count(*) from public.exam_packages
      where is_published is true
         or lower(coalesce(status, '')) = 'published'
    ),
    'revenue_current_month', (
      select coalesce(sum(coalesce(amount, gross_amount, 0)), 0)
      from transaksi_settlement
      where coalesce(paid_at, created_at) >= date_trunc('month', v_now)
        and coalesce(paid_at, created_at)
            < date_trunc('month', v_now) + interval '1 month'
    ),
    -- 6 bulan terakhir: pendaftar baru, kumulatif, pendapatan.
    'monthly', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'month_start', to_char(bulan.awal, 'YYYY-MM-DD'),
          'registrations', (
            select count(*) from public.profiles
            where role = 'student'
              and created_at >= bulan.awal
              and created_at < bulan.awal + interval '1 month'
          ),
          'cumulative_students', (
            select count(*) from public.profiles
            where role = 'student'
              and created_at < bulan.awal + interval '1 month'
          ),
          'revenue', (
            select coalesce(sum(coalesce(amount, gross_amount, 0)), 0)
            from transaksi_settlement
            where coalesce(paid_at, created_at) >= bulan.awal
              and coalesce(paid_at, created_at)
                  < bulan.awal + interval '1 month'
          )
        ) order by bulan.awal
      ), '[]'::jsonb)
      from (
        select generate_series(
          date_trunc('month', v_now) - interval '5 months',
          date_trunc('month', v_now),
          interval '1 month'
        ) as awal
      ) bulan
    ),
    'revenue_by_plan', (
      select coalesce(jsonb_agg(
        jsonb_build_object('name', nama, 'value', nilai)
        order by nilai desc
      ), '[]'::jsonb)
      from (
        select coalesce(nullif(btrim(plan_name), ''), 'Paket lainnya') as nama,
               sum(coalesce(amount, gross_amount, 0)) as nilai
        from transaksi_settlement
        group by 1
      ) per_paket
    ),
    'recent_students', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', id,
          'name', coalesce(
            nullif(btrim(full_name), ''),
            nullif(btrim(name), ''),
            email,
            'Pengguna GradeUp'
          ),
          'joined_at', created_at,
          'plan', case
            when lower(coalesce(plan, '')) = 'premium'
             and is_premium is true
             and premium_until is not null
             and premium_until > v_now
            then 'Premium' else 'Gratis'
          end
        ) order by created_at desc nulls last
      ), '[]'::jsonb)
      from (
        select id, full_name, name, email, plan, is_premium,
               premium_until, created_at
        from public.profiles
        where role = 'student'
        order by created_at desc nulls last
        limit 5
      ) terbaru
    ),
    'recent_transactions', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'user_name', coalesce(
            nullif(btrim(p.full_name), ''),
            nullif(btrim(p.name), ''),
            p.email,
            'Pengguna'
          ),
          'amount', coalesce(t.amount, t.gross_amount, 0),
          'status', coalesce(t.status, 'pending'),
          'created_at', coalesce(t.paid_at, t.created_at)
        ) order by t.created_at desc nulls last
      ), '[]'::jsonb)
      from (
        select tr.*
        from public.transactions tr
        join produksi pr on pr.merchant_order_id = tr.invoice_number
        order by tr.created_at desc nulls last
        limit 5
      ) t
      left join public.profiles p on p.id = t.user_id
    )
  ) into v_result;

  return v_result;
end;
$$;

-- 3. Hak akses RPC -------------------------------------------
revoke all on function public.get_admin_analytics() from public;
revoke all on function public.get_admin_overview() from public;
revoke all on function public.get_admin_analytics() from anon;
revoke all on function public.get_admin_overview() from anon;
grant execute on function public.get_admin_analytics() to authenticated;
grant execute on function public.get_admin_overview() to authenticated;

-- 4. Tutup pemicu pembersihan riwayat dari publik ------------
-- pg_cron menjalankan fungsi ini sebagai postgres (pemilik),
-- jadi pencabutan ini tidak menghentikan jadwal pembersihan.
revoke execute on function public.cleanup_old_work_history()
  from public, anon, authenticated;
