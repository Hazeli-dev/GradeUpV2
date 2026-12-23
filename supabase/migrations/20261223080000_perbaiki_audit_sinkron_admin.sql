-- Perbaiki 5 cacat audit sinkron admin (23 Des 2026)
-- Laporan: audit sinkron admin 23 Des 2026 pagi.
-- Hanya label/hitungan tampilan dan RPC status; TIDAK
-- mengubah data, hadiah, atau syarat siapa pun.
-- 1. daily_cap pengingat belajar 50 -> 20 (batas nyata claim).
-- 3. Daftar penerima promo: campaign per penerima (penanda
--    masa promo 100) + recent_recipients_total.
-- 5. Premium Dijeda kategori sendiri di Laporan & badge
--    Registrasi Terbaru Overview (bukan Gratis).
-- Cacat 2 & 4 diperbaiki di frontend (label tombol dari
-- total; Reward Menunggu dari referrals pending berhak).
-- Cacat laten 6-9 sengaja TIDAK disentuh.

CREATE OR REPLACE FUNCTION public.get_learning_reminder_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_monday date :=
    (date_trunc('week', (now() at time zone 'Asia/Jakarta')))::date;
  v_result jsonb;
begin
  if not public.is_gradeup_admin() then
    raise exception
      'Hanya admin yang boleh melihat status pengingat belajar.';
  end if;

  select jsonb_build_object(
    'sent_this_week', (
      select count(*) from public.learning_reminder_log
      where status = 'sent' and week_start = v_monday
    ),
    'failed_this_week', (
      select count(*) from public.learning_reminder_log
      where status = 'failed' and week_start = v_monday
    ),
    'sent_last_30_days', (
      select count(*) from public.learning_reminder_log
      where status = 'sent'
        and sent_at >= now() - interval '30 days'
    ),
    'last_sent_at', (
      select max(sent_at) from public.learning_reminder_log
      where status = 'sent'
    ),
    'claimed_today', (
      select count(*) from public.learning_reminder_log
      where (claimed_at at time zone 'Asia/Jakarta')::date = v_today
    ),
    -- Batas nyata claim_due_learning_reminders: 20/hari
    -- (hemat kuota Resend, 22 Des 2026). Label status harus
    -- sama dengan batas fungsi claim.
    'daily_cap', 20,
    'students_enabled_with_target', (
      select count(*) from public.profiles
      where role = 'student'
        and learning_reminder_enabled is true
        and weekly_target is not null
    ),
    'cron', (
      select jsonb_build_object(
        'schedule', j.schedule,
        'active', j.active,
        'last_run_at', (
          select max(d.start_time) from cron.job_run_details d
          where d.jobid = j.jobid
        ),
        'last_status', (
          select d.status from cron.job_run_details d
          where d.jobid = j.jobid
          order by d.start_time desc limit 1
        )
      )
      from cron.job j
      where j.jobname = 'gradeup-pengingat-belajar'
      limit 1
    )
  ) into v_result;

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_referral_phase2_admin_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_recent jsonb;
  v_recent_total integer;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang dapat melihat status referral fase 2';
  end if;

  with penerima as (
    -- Pendaftar baru fase 2: tanpa referral 7 hari, atau lewat
    -- referral naik menjadi 14 hari (klaim 7 hari yang sama,
    -- dibedakan dari ada/tidaknya referral yang terbit).
    select
      case when f.id is not null then 'referral' else 'signup' end
        as kind,
      coalesce(
        nullif(btrim(p.full_name), ''),
        nullif(btrim(p.name), ''),
        '(tanpa nama)'
      ) as display_name,
      p.created_at as registered_at,
      k.claimed_at as event_at,
      case when f.id is not null
        then coalesce(f.invited_reward_days, 14)
        else k.days
      end as days,
      case when f.id is not null then coalesce(
        nullif(btrim(pengundang.full_name), ''),
        nullif(btrim(pengundang.name), ''),
        '(tanpa nama)'
      ) end as inviter_name,
      null::text as referred_name,
      'phase2'::text as campaign
    from public.phase2_signup_claims k
    join public.profiles p on p.id = k.user_id
    left join public.referrals f
      on f.referred_user_id = k.user_id
     and f.campaign = 'phase2'
     and f.invited_granted_at is not null
    left join public.profiles pengundang
      on pengundang.id = f.referrer_user_id

    union all

    -- Hadiah pengundang yang sudah cair.
    select
      'referrer_reward' as kind,
      coalesce(
        nullif(btrim(p.full_name), ''),
        nullif(btrim(p.name), ''),
        '(tanpa nama)'
      ) as display_name,
      p.created_at as registered_at,
      coalesce(r.issued_at, r.created_at) as event_at,
      r.reward_days as days,
      null::text as inviter_name,
      coalesce(
        nullif(btrim(teman.full_name), ''),
        nullif(btrim(teman.name), ''),
        '(tanpa nama)'
      ) as referred_name,
      f.campaign as campaign
    from public.referral_rewards r
    join public.referrals f
      on f.id = r.referral_id
    join public.profiles p on p.id = r.user_id
    left join public.profiles teman
      on teman.id = f.referred_user_id
    where r.status = 'issued'
  ),
  terbaru as (
    select *
    from penerima
    order by event_at desc nulls last
    limit 10
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'kind', t.kind,
        'display_name', t.display_name,
        'registered_at', t.registered_at,
        'event_at', t.event_at,
        'days', t.days,
        'inviter_name', t.inviter_name,
        'referred_name', t.referred_name,
        'campaign', t.campaign
      )
      order by t.event_at desc nulls last
    ),
    '[]'::jsonb
  ),
  (select count(*) from penerima)
  into v_recent, v_recent_total
  from terbaru t;

  return public.get_referral_phase2_status() || jsonb_build_object(
    -- Penerima 7 hari murni: klaim pendaftar baru yang tidak
    -- naik menjadi 14 hari lewat referral.
    'signup_recipients',
      (select count(*)
         from public.phase2_signup_claims k
        where not exists (
          select 1
            from public.referrals f
           where f.referred_user_id = k.user_id
             and f.campaign = 'phase2'
             and f.invited_granted_at is not null
        )),
    'referral_invited_recipients',
      (select count(*) from public.referrals
        where campaign = 'phase2' and invited_granted_at is not null),
    -- Definisi kanonis pendaftar lewat referral (sama dengan
    -- Total Referral di halaman Laporan/Referral): semua baris
    -- referrals, dengan rincian fase 2 dan sebelum fase 2.
    'referral_total_all',
      (select count(*) from public.referrals),
    'referral_phase2_total',
      (select count(*) from public.referrals
        where campaign = 'phase2'),
    'referral_before_phase2',
      (select count(*) from public.referrals
        where campaign is distinct from 'phase2'),
    'referrer_rewards',
      (select count(*) from public.referral_rewards r
        where r.status = 'issued'),
    -- Total seluruh penerima promo (daftar recent_recipients
    -- dibatasi 10 terakhir; label tombol memakai total ini).
    'recent_recipients_total', coalesce(v_recent_total, 0),
    'recent_recipients', v_recent
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_admin_analytics()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    -- Premium Dijeda: is_premium tanpa premium_until (30 hari
    -- mulai login pertama). Kategori sendiri, BUKAN Gratis,
    -- sama dengan badge Manajemen Pengguna.
    'premium_paused', (
      select count(*) from public.profiles
       where role = 'student'
         and is_premium is true
         and premium_until is null
    ),
    'free_students', (
      select count(*) from public.profiles
       where role = 'student'
         and not (
           is_premium is true
           and premium_until is not null
           and premium_until > v_now
         )
         and not (
           is_premium is true
           and premium_until is null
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
    -- Sinkron Laporan: Premium Dijeda kategori sendiri,
    -- bukan Gratis (is_premium tanpa premium_until).
    'premium_paused', (
      select count(*) from public.profiles
      where role = 'student'
        and is_premium is true
        and premium_until is null
    ),
    'free_students', (
      select count(*) from public.profiles
      where role = 'student'
        and not (
          is_premium is true
          and premium_until is not null
          and premium_until > v_now
        )
        and not (
          is_premium is true
          and premium_until is null
        )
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
            then 'Premium'
            when is_premium is true
             and premium_until is null
            then 'Premium Dijeda'
            else 'Gratis'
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
$function$;
