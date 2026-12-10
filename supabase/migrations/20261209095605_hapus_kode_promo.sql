-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/hapus-kode-promo/hapus-kode-promo.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- ============================================================
-- Hapus kode promo + kampanye promo (admin) — GradeUp
-- Keputusan user (2026-12-09): tambahkan tombol hapus kode promo.
--
-- PENGAMAN RIWAYAT:
--   - Kode promo hanya bisa dihapus permanen bila BELUM PERNAH
--     ditukar (tidak ada baris promo_redemptions untuk kode itu,
--     status apa pun: reserved/used/cancelled).
--   - Kampanye hanya bisa dihapus bila tidak ada kode di
--     dalamnya yang pernah ditukar; kode di dalamnya yang belum
--     pernah ditukar ikut terhapus bersama kampanye.
--   - Bila syarat tidak terpenuhi, fungsi MENOLAK dengan alasan
--     yang jelas (deleted=false), tidak menghapus apa pun.
--     Kode/kampanye yang sudah pernah dipakai cukup
--     dinonaktifkan agar riwayat transaksi tetap utuh.
--
-- KEAMANAN:
--   - Hanya admin (cek is_gradeup_admin() di dalam fungsi),
--     SECURITY DEFINER, search_path kosong.
--   - Penghapusan tercatat di audit log admin.
--   - Frontend tidak menghapus langsung dari tabel.
--
-- Idempoten: aman dijalankan ulang.
-- ============================================================

-- 1. Hapus satu kode promo ----------------------------------
create or replace function public.admin_delete_promo_code(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_redemptions integer;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh menghapus kode promo.';
  end if;

  select pc.code into v_code
  from public.promo_codes pc
  where pc.id = p_id
  for update;

  if not found then
    return jsonb_build_object(
      'deleted', false,
      'reason', 'not_found',
      'message', 'Kode promo tidak ditemukan (mungkin sudah terhapus).'
    );
  end if;

  select count(*) into v_redemptions
  from public.promo_redemptions pr
  where pr.promo_code_id = p_id;

  if v_redemptions > 0 then
    return jsonb_build_object(
      'deleted', false,
      'reason', 'already_redeemed',
      'code', v_code,
      'redemption_count', v_redemptions,
      'message', 'Kode ' || v_code || ' sudah pernah dipakai ' ||
        v_redemptions || ' kali sehingga tidak bisa dihapus ' ||
        'agar riwayat transaksi tetap utuh. Nonaktifkan saja.'
    );
  end if;

  delete from public.promo_codes where id = p_id;

  perform public.admin_audit_write(
    'hapus_kode_promo',
    v_code,
    jsonb_build_object('promo_code_id', p_id, 'code', v_code)
  );

  return jsonb_build_object(
    'deleted', true,
    'code', v_code,
    'message', 'Kode promo ' || v_code || ' berhasil dihapus permanen.'
  );
end;
$$;

-- 2. Hapus satu kampanye promo ------------------------------
create or replace function public.admin_delete_promo_campaign(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_codes integer;
  v_redeemed_codes integer;
  v_deleted_codes integer;
begin
  if not public.is_gradeup_admin() then
    raise exception 'Hanya admin yang boleh menghapus kampanye promo.';
  end if;

  select c.name into v_name
  from public.promo_campaigns c
  where c.id = p_id
  for update;

  if not found then
    return jsonb_build_object(
      'deleted', false,
      'reason', 'not_found',
      'message', 'Kampanye promo tidak ditemukan (mungkin sudah terhapus).'
    );
  end if;

  select count(*) into v_codes
  from public.promo_codes pc
  where pc.campaign_id = p_id;

  select count(distinct pc.id) into v_redeemed_codes
  from public.promo_codes pc
  join public.promo_redemptions pr on pr.promo_code_id = pc.id
  where pc.campaign_id = p_id;

  if v_redeemed_codes > 0 then
    return jsonb_build_object(
      'deleted', false,
      'reason', 'already_redeemed',
      'name', v_name,
      'code_count', v_codes,
      'redeemed_code_count', v_redeemed_codes,
      'message', 'Kampanye ' || v_name || ' tidak bisa dihapus karena ' ||
        v_redeemed_codes || ' kode di dalamnya sudah pernah dipakai. ' ||
        'Nonaktifkan saja agar riwayat transaksi tetap utuh.'
    );
  end if;

  delete from public.promo_codes where campaign_id = p_id;
  get diagnostics v_deleted_codes = row_count;

  delete from public.promo_campaigns where id = p_id;

  perform public.admin_audit_write(
    'hapus_kampanye_promo',
    v_name,
    jsonb_build_object(
      'campaign_id', p_id,
      'name', v_name,
      'deleted_codes', v_deleted_codes
    )
  );

  return jsonb_build_object(
    'deleted', true,
    'name', v_name,
    'deleted_codes', v_deleted_codes,
    'message', 'Kampanye ' || v_name || ' berhasil dihapus permanen' ||
      case when v_deleted_codes > 0
        then ' beserta ' || v_deleted_codes || ' kode promo di dalamnya.'
        else '.'
      end
  );
end;
$$;

-- 3. Hak akses: RPC admin saja ------------------------------
revoke all on function public.admin_delete_promo_code(uuid) from public;
revoke all on function public.admin_delete_promo_campaign(uuid) from public;
revoke all on function public.admin_delete_promo_code(uuid) from anon;
revoke all on function public.admin_delete_promo_campaign(uuid) from anon;

grant execute on function public.admin_delete_promo_code(uuid) to authenticated;
grant execute on function public.admin_delete_promo_campaign(uuid) to authenticated;
