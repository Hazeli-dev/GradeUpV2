-- Pengingat Premium masa coba 7 hari pendaftar baru fase 2
-- (tanpa referral): banner + email mulai H-3, bukan H-7,
-- agar tidak mengingatkan sejak hari pertama dan hemat kuota
-- Resend. Premium 14 hari referral dan berbayar tetap
-- H-7/H-3/H-1/hari berakhir.

-- Masa Premium saat ini murni masa coba 7 hari fase 2:
-- ada klaim 7 hari yang premium_until-nya sama dengan masa
-- Premium berjalan (toleransi 1 hari), dan belum dinaikkan
-- referral 14 hari / perpanjangan berbayar (keduanya
-- menggeser premium_until jauh melewati klaim 7 hari).
create or replace function public.is_phase2_signup_trial(
  p_user_id uuid,
  p_premium_until timestamptz
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
      from public.phase2_signup_claims k
     where k.user_id = p_user_id
       and k.days = 7
       and p_premium_until is not null
       and abs(extract(epoch from (p_premium_until - k.premium_until))) <= 86400
  )
  and not exists (
    select 1
      from public.referrals r
     where r.referred_user_id = p_user_id
       and r.campaign = 'phase2'
       and r.invited_granted_at is not null
  );
$function$;

revoke all on function public.is_phase2_signup_trial(uuid, timestamptz)
  from public, anon, authenticated;

-- Jendela banner untuk siswa yang sedang login: masa coba
-- 7 hari mulai H-3, lainnya H-7. Dipanggil frontend hanya
-- saat sisa Premium 4-7 hari, jadi hemat database.
create or replace function public.get_my_premium_reminder_window()
returns integer
language sql
stable
security definer
set search_path to ''
as $function$
  select case
    when public.is_phase2_signup_trial(p.id, p.premium_until) then 3
    else 7
  end
  from public.profiles p
  where p.id = auth.uid();
$function$;

revoke all on function public.get_my_premium_reminder_window()
  from public, anon;
grant execute on function public.get_my_premium_reminder_window()
  to authenticated;

-- Email: masa coba 7 hari tidak diklaim pada tahap H-7
-- (sisa 4-7 hari); tahap H-3/H-1/hari berakhir tetap.
-- Batas 30 per jalan dipertahankan (hemat kuota Resend).
create or replace function public.claim_due_premium_reminders(
  p_limit integer default 50,
  p_only_user_id uuid default null
)
returns table(
  user_id uuid,
  email text,
  name text,
  premium_until timestamptz,
  stage text,
  is_promo_free boolean
)
language plpgsql
security definer
set search_path to ''
as $function$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  delete from public.premium_reminder_log
  where created_at < now() - interval '180 days';

  return query
  with due as (
    select
      p.id as uid,
      p.email as uemail,
      coalesce(nullif(p.full_name, ''), nullif(p.name, ''), 'Siswa GradeUp') as uname,
      p.premium_until as puntil,
      case
        when ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today) <= 0 then 'expired'
        when ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today) = 1 then 'h1'
        when ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today) <= 3 then 'h3'
        else 'h7'
      end as ustage,
      exists (
        select 1
        from public.first100_promo_claims c
        where c.user_id = p.id
          and c.premium_until >= p.premium_until - interval '1 day'
      ) as upromo
    from public.profiles p
    where p.role = 'student'
      and p.plan = 'Premium'
      and p.is_premium is true
      and p.premium_until is not null
      and p.email is not null
      and p.email <> ''
      and (p_only_user_id is null or p.id = p_only_user_id)
      and ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today)
            between 0 and 7
      and not (
        ((p.premium_until at time zone 'Asia/Jakarta')::date - v_today) > 3
        and public.is_phase2_signup_trial(p.id, p.premium_until)
      )
    order by p.premium_until asc
    limit greatest(1, least(coalesce(p_limit, 30), 30))
  ),
  claimed as (
    insert into public.premium_reminder_log as log
      (user_id, premium_until, stage, status, attempts, claimed_at)
    select d.uid, d.puntil, d.ustage, 'claimed', 1, now()
    from due d
    on conflict (user_id, premium_until, stage) do update
      set status = 'claimed',
          attempts = log.attempts + 1,
          claimed_at = now(),
          last_error = null
      where log.status = 'failed'
        and log.attempts < 3
        and log.claimed_at < now() - interval '20 hours'
    returning log.user_id, log.premium_until, log.stage
  )
  select d.uid, d.uemail, d.uname, d.puntil, d.ustage, d.upromo
  from due d
  join claimed c
    on c.user_id = d.uid
   and c.premium_until = d.puntil
   and c.stage = d.ustage;
end;
$function$;

revoke all on function public.claim_due_premium_reminders(integer, uuid)
  from public, anon, authenticated;
