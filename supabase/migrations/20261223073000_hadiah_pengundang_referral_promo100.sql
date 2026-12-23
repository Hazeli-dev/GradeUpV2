-- Hadiah pengundang referral masa promo 100 (23 Des 2026)
-- Keputusan pemilik: pengundang pada masa promo 100 juga diberi
-- hadiah Premium 7 hari, syarat sama dengan fase 2 (teman
-- mengisi jenjang/kelas + menyelesaikan paket ujian pertama).
-- 4 referral legacy (21 Des 2026 WIB, satu pengundang) belum
-- pernah menerima hadiah; anti-dobel lewat unique referral_id
-- di referral_rewards + status pending.
-- Yang diundang TIDAK diberi tambahan: sudah Premium 30 hari
-- dari promo 100.

CREATE OR REPLACE FUNCTION public.referral_phase2_try_qualify(p_referred_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_referral_id uuid;
  v_referrer_user_id uuid;
  v_referral_created_at timestamptz;
  v_referrer_days integer;
  v_reward_id uuid;
  v_current_premium_until timestamptz;
  v_premium_until timestamptz;
begin
  if p_referred_user_id is null then
    return false;
  end if;

  select r.id,
         r.referrer_user_id,
         r.created_at,
         coalesce(r.referrer_reward_days, c.referrer_days)
    into v_referral_id,
         v_referrer_user_id,
         v_referral_created_at,
         v_referrer_days
    from public.referrals r
    cross join public.referral_phase2_config() c
   where r.referred_user_id = p_referred_user_id
     and (
       r.campaign = 'phase2'
       -- Keputusan pemilik 23 Des 2026: pengundang masa promo 100
       -- (referral legacy sebelum fase 2 aktif 22 Des 2026
       -- 09.28 WIB) juga berhak hadiah pengundang 7 hari dengan
       -- syarat yang sama. Yang diundang tidak diberi hadiah
       -- tambahan (sudah Premium 30 hari promo 100).
       or (r.campaign = 'legacy'
           and r.created_at < timestamptz '2026-12-22T02:28:34Z')
     )
     and r.status = 'pending'
   for update of r;

  if v_referral_id is null or v_referrer_user_id is null then
    return false;
  end if;

  -- Syarat 1: jenjang dan kelas benar-benar terisi.
  if not exists (
    select 1
      from public.profiles p
     where p.id = p_referred_user_id
       and lower(coalesce(p.role, '')) = 'student'
       and (
         (p.education_level = 'SD' and p.grade between 1 and 6)
         or (p.education_level = 'SMP' and p.grade between 7 and 9)
         or (p.education_level in ('SMA', 'SMK')
             and p.grade between 10 and 12)
       )
  ) then
    return false;
  end if;

  -- Syarat 2: paket pertama selesai sesudah referral tercatat.
  -- Tanpa syarat skor dan tanpa syarat pembayaran.
  if not exists (
    select 1
      from public.exam_attempts a
     where a.user_id = p_referred_user_id
       and a.exam_id is not null
       and a.status = 'completed'
       and coalesce(a.total_questions, 0) > 0
       and a.created_at >= v_referral_created_at
  ) then
    return false;
  end if;

  select p.premium_until
    into v_current_premium_until
    from public.profiles p
   where p.id = v_referrer_user_id
     and lower(coalesce(p.role, '')) = 'student'
   for update;

  if not found then
    return false;
  end if;

  insert into public.referral_rewards (
    referral_id,
    user_id,
    reward_type,
    reward_days,
    status,
    issued_at
  )
  values (
    v_referral_id,
    v_referrer_user_id,
    'premium_days',
    v_referrer_days,
    'issued',
    now()
  )
  on conflict (referral_id) do nothing
  returning id into v_reward_id;

  if v_reward_id is null then
    -- Reward sudah pernah dibuat; jangan beri dua kali.
    update public.referrals
       set status = 'rewarded',
           qualified_at = coalesce(qualified_at, now())
     where id = v_referral_id;
    return false;
  end if;

  v_premium_until :=
    greatest(coalesce(v_current_premium_until, now()), now())
    + make_interval(days => v_referrer_days);

  update public.profiles
     set is_premium = true,
         plan = 'Premium',
         premium_until = v_premium_until
   where id = v_referrer_user_id;

  update public.referrals
     set status = 'rewarded',
         qualified_at = now()
   where id = v_referral_id;

  perform public.admin_audit_write(
    'referral_fase2_pengundang',
    v_referrer_user_id::text,
    jsonb_build_object(
      'referral_id', v_referral_id,
      'referred_user_id', p_referred_user_id,
      'days', v_referrer_days,
      'premium_until', v_premium_until
    )
  );

  return true;
end;
$function$;

-- Panel Overview: "hadiah pengundang cair" menghitung semua
-- hadiah pengundang yang terbit (fase 2 + masa promo 100),
-- dan daftar penerima terakhir menampilkannya, agar sinkron.
CREATE OR REPLACE FUNCTION public.get_referral_phase2_admin_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_recent jsonb;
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
      null::text as referred_name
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
      ) as referred_name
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
        'referred_name', t.referred_name
      )
      order by t.event_at desc nulls last
    ),
    '[]'::jsonb
  )
  into v_recent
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
    'recent_recipients', v_recent
  );
end;
$function$;

-- Tandai hak hadiah 7 hari pada referral masa promo 100 yang
-- masih pending, lalu cairkan yang syaratnya sudah terpenuhi.
-- Dua sisanya cair otomatis lewat trigger yang sama begitu
-- temannya menyelesaikan paket ujian pertama.
update public.referrals
   set referrer_reward_days = 7
 where campaign = 'legacy'
   and status = 'pending'
   and created_at < timestamptz '2026-12-22T02:28:34Z'
   and referrer_reward_days is null;

do $$
declare
  v_referred uuid;
begin
  for v_referred in
    select referred_user_id from public.referrals
     where campaign = 'legacy' and status = 'pending'
       and created_at < timestamptz '2026-12-22T02:28:34Z'
     order by created_at
  loop
    perform public.referral_phase2_try_qualify(v_referred);
  end loop;
end $$;
