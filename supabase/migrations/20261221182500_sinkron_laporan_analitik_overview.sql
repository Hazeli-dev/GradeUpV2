-- Sinkronisasi Laporan & Analitik dengan Overview Admin
-- (21 Des 2026, perintah user).
--
-- Definisi kanonis yang kini dipakai SEMUA halaman admin:
--   hari        tanggal Asia/Jakarta (WIB); "7 hari" =
--               hari ini + 6 hari sebelumnya, "30 hari" =
--               hari ini + 29 hari sebelumnya (kalender,
--               bukan 7x24 jam bergeser).
--   siswa       role = 'student' (admin tidak terhitung).
--   belajar/    siswa unik yang membuka/menyelesaikan
--   aktif       materi atau latihan, atau memulai ujian
--               (definisi panel Perkembangan Harian).
--   premium     is_premium dan premium_until masih lewat
--   aktif       sekarang (kolom plan tidak lagi syarat).
--   pendapatan  hanya transaksi Duitku Production
--               berstatus settlement (Sandbox dan tanpa
--               Merchant Code Production tidak dihitung),
--               bulan menurut WIB.
--   paket       is_published atau status Published.
--   terbit
--
-- Sebelumnya Laporan berbeda: "Siswa Aktif 30 Hari" 13
-- vs Overview 3 (Overview hanya penyelesaian ujian),
-- pendapatan Laporan Rp375.000 termasuk Rp360.000
-- transaksi Sandbox Nov 2026 vs Overview Production
-- saja, jendela 7/30 hari bergeser 24 jam, aktivitas
-- admin bisa ikut terhitung, dan tidak ada angka
-- online/promo 100. Laporan kini juga mengembalikan
-- online hari ini, aktif 1 jam, dan klaim promo 100
-- dari sumber yang sama dengan Overview.

create or replace function public.get_admin_analytics()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_now timestamptz := now();
  v_today date := (v_now at time zone 'Asia/Jakarta')::date;
  v_result jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh melihat analitik.';
  end if;

  with produksi as (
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
  ),
  belajar as (
    select la.user_id,
           (la.created_at at time zone 'Asia/Jakarta')::date as day
      from public.learning_activities la
      join public.profiles p
        on p.id = la.user_id and p.role = 'student'
    union
    select ea.user_id,
           (ea.created_at at time zone 'Asia/Jakarta')::date
      from public.exam_attempts ea
      join public.profiles p
        on p.id = ea.user_id and p.role = 'student'
  )
  select jsonb_build_object(
    'generated_at', v_now,
    'students_total', (
      select count(*) from public.profiles where role = 'student'
    ),
    'registrations_today', (
      select count(*) from public.profiles
       where role = 'student'
         and (created_at at time zone 'Asia/Jakarta')::date = v_today
    ),
    'students_new_7d', (
      select count(*) from public.profiles
       where role = 'student'
         and (created_at at time zone 'Asia/Jakarta')::date
             > v_today - 7
    ),
    'students_new_30d', (
      select count(*) from public.profiles
       where role = 'student'
         and (created_at at time zone 'Asia/Jakarta')::date
             > v_today - 30
    ),
    'students_learning_today', (
      select count(distinct user_id) from belajar where day = v_today
    ),
    'students_active_7d', (
      select count(distinct user_id) from belajar
       where day > v_today - 7
    ),
    'students_active_30d', (
      select count(distinct user_id) from belajar
       where day > v_today - 30
    ),
    'online_today', (
      select online_students from public.daily_online_stats
       where day = v_today
    ),
    'online_60m', (
      select count(*) from public.profiles
       where role = 'student'
         and last_seen_at >= v_now - interval '60 minutes'
    ),
    'promo100_claimed', (
      select count(*) from public.first100_promo_claims
    ),
    'promo100_quota', (
      select coalesce((value ->> 'quota')::integer, 100)
        from public.system_settings where key = 'first100_promo'
    ),
    'promo100_enabled', (
      select coalesce((value ->> 'enabled')::boolean, false)
        from public.system_settings where key = 'first100_promo'
    ),
    'lessons_completed_total', (
      select count(*)
        from public.learning_activities la
        join public.profiles p
          on p.id = la.user_id and p.role = 'student'
       where la.status = 'completed'
    ),
    'lessons_completed_30d', (
      select count(*)
        from public.learning_activities la
        join public.profiles p
          on p.id = la.user_id and p.role = 'student'
       where la.status = 'completed'
         and (la.created_at at time zone 'Asia/Jakarta')::date
             > v_today - 30
    ),
    'exams_taken_total', (
      select count(*)
        from public.exam_attempts ea
        join public.profiles p
          on p.id = ea.user_id and p.role = 'student'
    ),
    'exams_taken_30d', (
      select count(*)
        from public.exam_attempts ea
        join public.profiles p
          on p.id = ea.user_id and p.role = 'student'
       where (ea.created_at at time zone 'Asia/Jakarta')::date
             > v_today - 30
    ),
    'exam_avg_score', (
      select round(avg(ea.score)::numeric, 1)
        from public.exam_attempts ea
        join public.profiles p
          on p.id = ea.user_id and p.role = 'student'
       where coalesce(ea.correct_count, 0)
           + coalesce(ea.wrong_count, 0) > 0
    ),
    'exam_answered_count', (
      select count(*)
        from public.exam_attempts ea
        join public.profiles p
          on p.id = ea.user_id and p.role = 'student'
       where coalesce(ea.correct_count, 0)
           + coalesce(ea.wrong_count, 0) > 0
    ),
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
    'revenue_success_total', (
      select coalesce(sum(coalesce(amount, gross_amount, 0)), 0)
        from transaksi_settlement
    ),
    'revenue_success_30d', (
      select coalesce(sum(coalesce(amount, gross_amount, 0)), 0)
        from transaksi_settlement
       where (coalesce(paid_at, created_at)
                at time zone 'Asia/Jakarta')::date
             > v_today - 30
    ),
    'revenue_current_month', (
      select coalesce(sum(coalesce(amount, gross_amount, 0)), 0)
        from transaksi_settlement
       where (coalesce(paid_at, created_at)
                at time zone 'Asia/Jakarta')
               >= date_trunc(
                    'month',
                    (v_now at time zone 'Asia/Jakarta'))
         and (coalesce(paid_at, created_at)
                at time zone 'Asia/Jakarta')
               < date_trunc(
                    'month',
                    (v_now at time zone 'Asia/Jakarta'))
                   + interval '1 month'
    ),
    'payments_success_count', (
      select count(*) from transaksi_settlement
    ),
    'courses_published', (
      select count(*) from public.courses where status = 'Published'
    ),
    'courses_total', (
      select count(*) from public.courses
    ),
    'exam_packages_published', (
      select count(*) from public.exam_packages
       where is_published is true
          or lower(coalesce(status, '')) = 'published'
    ),
    'exam_packages_total', (
      select count(*) from public.exam_packages
    ),
    'trend_30d', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'date', to_char(hari.tanggal, 'YYYY-MM-DD'),
          'registrations', coalesce(daftar.jumlah, 0),
          'learning_students', coalesce(belajar_hari.jumlah, 0),
          'online', case
            when hari.tanggal < (
              select min(day) from public.daily_online_stats
            ) then null
            else coalesce(online_hari.online_students, 0)
          end,
          'activities', coalesce(aktivitas.jumlah, 0)
        ) order by hari.tanggal
      ), '[]'::jsonb)
      from (
        select generate_series(
          v_today - 29, v_today, interval '1 day'
        )::date as tanggal
      ) hari
      left join (
        select (created_at at time zone 'Asia/Jakarta')::date
                 as tanggal,
               count(*) as jumlah
          from public.profiles
         where role = 'student'
           and (created_at at time zone 'Asia/Jakarta')::date
               > v_today - 30
         group by 1
      ) daftar on daftar.tanggal = hari.tanggal
      left join (
        select day as tanggal,
               count(distinct user_id) as jumlah
          from belajar
         where day > v_today - 30
         group by day
      ) belajar_hari on belajar_hari.tanggal = hari.tanggal
      left join public.daily_online_stats online_hari
        on online_hari.day = hari.tanggal
      left join (
        select tanggal, sum(jumlah) as jumlah from (
          select (la.created_at at time zone 'Asia/Jakarta')::date
                   as tanggal,
                 count(*) as jumlah
            from public.learning_activities la
            join public.profiles p
              on p.id = la.user_id and p.role = 'student'
           where la.status = 'completed'
             and (la.created_at at time zone 'Asia/Jakarta')::date
                 > v_today - 30
           group by 1
          union all
          select (ea.created_at at time zone 'Asia/Jakarta')::date,
                 count(*)
            from public.exam_attempts ea
            join public.profiles p
              on p.id = ea.user_id and p.role = 'student'
           where (ea.created_at at time zone 'Asia/Jakarta')::date
                 > v_today - 30
           group by 1
        ) gabung
        group by tanggal
      ) aktivitas on aktivitas.tanggal = hari.tanggal
    )
  ) into v_result;

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_admin_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      and t.created_at >= date_trunc('month', v_now) - interval '6 months'
  ),
  -- Sesi yang BENAR-BENAR sedang dikerjakan sekarang: status
  -- in_progress, paketnya masih ada, dan waktu mulai sesi
  -- (exam_attempts.created_at) + durasi paket belum lewat.
  -- Durasi mengikuti start_exam_secure:
  -- greatest(1, coalesce(duration, duration_minutes, 30)) menit.
  -- Sesi kedaluwarsa dan sesi yang paketnya sudah hilang
  -- TIDAK dihitung sedang mengerjakan.
  sesi_berjalan as (
    select a.id, a.user_id
    from public.exam_attempts a
    join public.exam_packages p on p.id = a.exam_id
    where a.status = 'in_progress'
      and a.user_id is not null
      and a.created_at
          + make_interval(mins => greatest(
              1, coalesce(p.duration, p.duration_minutes, 30)
            )) > v_now
  ),
  -- Aktivitas ujian terbaru (maks. 10) menurut waktu MULAI sesi.
  -- Tidak ada completed_at/updated_at di exam_attempts, jadi
  -- started_at adalah created_at apa adanya. Sesi in_progress
  -- yang sudah kedaluwarsa / paketnya hilang ditandai
  -- 'expired', bukan 'in_progress'.
  aktivitas_ujian_terbaru as (
    select
      a.id,
      coalesce(
        nullif(btrim(pr.full_name), ''),
        nullif(btrim(pr.name), ''),
        pr.email,
        'Siswa GradeUp'
      ) as student_name,
      coalesce(
        nullif(btrim(p.title), ''),
        case
          when p.id is null
            then 'Paket ujian sudah tidak tersedia'
          else 'Paket ujian tanpa judul'
        end
      ) as exam_title,
      case
        when a.status = 'completed' then 'completed'
        when a.status = 'in_progress'
         and p.id is not null
         and a.created_at
             + make_interval(mins => greatest(
                 1, coalesce(p.duration, p.duration_minutes, 30)
               )) > v_now
          then 'in_progress'
        when a.status = 'in_progress' then 'expired'
        else a.status
      end as status,
      a.created_at as started_at,
      case
        when a.status = 'in_progress' and p.id is not null
          then a.created_at
               + make_interval(mins => greatest(
                   1, coalesce(p.duration, p.duration_minutes, 30)
                 ))
        else null
      end as expires_at
    from public.exam_attempts a
    left join public.exam_packages p on p.id = a.exam_id
    left join public.profiles pr on pr.id = a.user_id
    where a.status in ('completed', 'in_progress')
    order by a.created_at desc nulls last
    limit 10
  )
  select jsonb_build_object(
    'generated_at', v_now,
    'total_students', (
      select count(*) from public.profiles where role = 'student'
    ),
    'active_students_30d', (
      -- Definisi kanonis "siswa belajar" (sama dengan panel
      -- Perkembangan Harian & Laporan): siswa unik yang
      -- membuka/menyelesaikan materi atau latihan, atau
      -- memulai ujian, dalam 30 hari kalender WIB termasuk
      -- hari ini.
      select count(distinct user_id) from (
        select la.user_id
          from public.learning_activities la
          join public.profiles p
            on p.id = la.user_id and p.role = 'student'
         where (la.created_at at time zone 'Asia/Jakarta')::date
               > (v_now at time zone 'Asia/Jakarta')::date - 30
        union
        select ea.user_id
          from public.exam_attempts ea
          join public.profiles p
            on p.id = ea.user_id and p.role = 'student'
         where (ea.created_at at time zone 'Asia/Jakarta')::date
               > (v_now at time zone 'Asia/Jakarta')::date - 30
      ) belajar
    ),
    'exam_students_in_progress', (
      select count(distinct user_id) from sesi_berjalan
    ),
    'exam_sessions_in_progress', (
      select count(*) from sesi_berjalan
    ),
    'recent_exam_activity', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', id,
          'student_name', student_name,
          'exam_title', exam_title,
          'status', status,
          'started_at', started_at,
          'expires_at', expires_at
        ) order by started_at desc nulls last
      ), '[]'::jsonb)
      from aktivitas_ujian_terbaru
    ),
    'premium_active', (
      select count(*) from public.profiles
      where role = 'student'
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
      where (coalesce(paid_at, created_at)
               at time zone 'Asia/Jakarta')
              >= date_trunc(
                   'month',
                   (v_now at time zone 'Asia/Jakarta'))
        and (coalesce(paid_at, created_at)
               at time zone 'Asia/Jakarta')
              < date_trunc(
                   'month',
                   (v_now at time zone 'Asia/Jakarta'))
                  + interval '1 month'
    ),
    -- 6 bulan terakhir: pendaftar baru, kumulatif, pendapatan.
    'monthly', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'month_start', to_char(bulan.awal, 'YYYY-MM-DD'),
          'registrations', (
            select count(*) from public.profiles
            where role = 'student'
              and (created_at at time zone 'Asia/Jakarta')
                    >= bulan.awal
              and (created_at at time zone 'Asia/Jakarta')
                    < bulan.awal + interval '1 month'
          ),
          'cumulative_students', (
            select count(*) from public.profiles
            where role = 'student'
              and (created_at at time zone 'Asia/Jakarta')
                    < bulan.awal + interval '1 month'
          ),
          'revenue', (
            select coalesce(sum(coalesce(amount, gross_amount, 0)), 0)
            from transaksi_settlement
            where (coalesce(paid_at, created_at)
                     at time zone 'Asia/Jakarta') >= bulan.awal
              and (coalesce(paid_at, created_at)
                     at time zone 'Asia/Jakarta')
                    < bulan.awal + interval '1 month'
          )
        ) order by bulan.awal
      ), '[]'::jsonb)
      from (
        select generate_series(
          date_trunc(
            'month', (v_now at time zone 'Asia/Jakarta'))
            - interval '5 months',
          date_trunc(
            'month', (v_now at time zone 'Asia/Jakarta')),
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
            when is_premium is true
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
$function$
;
