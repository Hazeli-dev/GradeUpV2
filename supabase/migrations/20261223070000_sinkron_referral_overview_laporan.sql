-- Sinkron referral Overview = Laporan (23 Des 2026)
-- Overview hanya menghitung penerima referral fase 2 (0),
-- sedangkan Laporan/Referral menghitung semua pendaftar
-- lewat referral (4 dari masa promo 100, campaign legacy).
-- Tambahkan total kanonis + rincian agar kedua halaman sama.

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
     and f.campaign = 'phase2'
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
         join public.referrals f on f.id = r.referral_id
        where f.campaign = 'phase2' and r.status = 'issued'),
    'recent_recipients', v_recent
  );
end;
$function$;
