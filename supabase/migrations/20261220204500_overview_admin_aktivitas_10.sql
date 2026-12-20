-- Overview Admin: Aktivitas Ujian Terbaru diperbanyak dari 5
-- menjadi 10 baris atas permintaan pemilik (20 Des 2026).
--
-- Temuan audit 20 Des 2026: overview hanya menampilkan
-- active_students_30d (siswa unik yang MENYELESAIKAN ujian dalam
-- 30 hari) tanpa penanda siapa yang sedang mengerjakan ujian
-- sekarang, sehingga angka itu mudah dibaca sebagai aktivitas
-- saat ini padahal bukan.
--
-- Perubahan ini HANYA menambah tiga field ke hasil
-- get_admin_overview(); seluruh field lama dipertahankan apa
-- adanya (termasuk generated_at dan active_students_30d):
--   * exam_students_in_progress : siswa unik yang sesi
--     in_progress-nya masih dalam batas durasi paket.
--   * exam_sessions_in_progress : jumlah sesi seperti itu.
--   * recent_exam_activity      : maks. 10 aktivitas ujian
--     terbaru (nama siswa, judul paket, status, waktu mulai).
--     Sesi in_progress yang kedaluwarsa atau paketnya sudah
--     hilang berstatus 'expired', bukan 'in_progress', dan
--     judul paket yang hilang memakai fallback jujur
--     'Paket ujian sudah tidak tersedia'.
--
-- Batas sesi mengikuti start_exam_secure:
-- greatest(1, coalesce(duration, duration_minutes, 30)) menit
-- sejak exam_attempts.created_at (waktu mulai sesi; tabel ini
-- tidak punya completed_at/updated_at).
--
-- Tidak ada data siswa yang diubah; ini murni definisi fungsi.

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
      and t.created_at >= date_trunc('month', v_now) - interval '5 months'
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
      select count(distinct user_id)
      from public.exam_attempts
      where status = 'completed'
        and created_at >= v_now - interval '30 days'
        and user_id is not null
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
$function$;

-- Hak eksekusi sama seperti kondisi live sebelum perubahan:
-- hanya pengguna terautentikasi (admin dicek di dalam fungsi)
-- dan service_role; anon tidak boleh memanggil RPC ini.
revoke all on function public.get_admin_overview() from public;
revoke all on function public.get_admin_overview() from anon;
grant execute on function public.get_admin_overview()
  to authenticated, service_role;
