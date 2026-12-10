-- ============================================================
-- MIGRASI DOKUMENTASI — SUDAH DITERAPKAN DI PRODUCTION
-- Tanggal penerapan: 2026-12-09 (WIB)
-- Sumber file asal: ~/workspace/gradeup/harga-coret/harga-coret.sql
-- Dicatat ke repo 2026-12-10 oleh Divisi Website GradeUp.
-- Perubahan ini dulu diterapkan langsung ke database production
-- (Supabase gradeup.web.id) tanpa file migrasi di repo.
-- JANGAN menjalankan ulang SQL ini ke production: file ini
-- hanya catatan sejarah agar skema bisa direproduksi dari repo.
-- ============================================================

-- Harga coret (compare-at price) + label promo untuk paket Premium.
-- Keputusan user Golfly 2026-12-09: "Buat harga coret saja tanpa hitung mundur".
--
-- PENTING:
-- * TIDAK mengubah harga jual (price) yang ada.
-- * TIDAK mengisi harga coret awal apa pun — semua NULL, user yang
--   menentukan angkanya sendiri di admin.
-- * Pembayaran Duitku tetap membaca price; kolom baru murni tampilan.
-- * RLS/grant tidak berubah: grant tabel premium_plans yang sudah ada
--   (anon/authenticated/service_role) mencakup kolom baru, dan policy
--   premium_plans_public_read (is_active) + premium_plans_admin_manage
--   (is_gradeup_admin()) tetap berlaku apa adanya.
-- * Terapkan SQL ini SEBELUM merge/deploy frontend, karena kartu harga
--   dan modal upgrade kini memilih kolom compare_at_price/promo_label.

alter table public.premium_plans
  add column if not exists compare_at_price numeric,
  add column if not exists promo_label text;

comment on column public.premium_plans.compare_at_price is
  'Harga normal sebelum promo, ditampilkan dicoret di kartu harga. NULL = tanpa harga coret. Murni tampilan; yang dibayar siswa tetap price.';
comment on column public.premium_plans.promo_label is
  'Label promo opsional di kartu harga (mis. Promo Pembukaan), maks 40 karakter. NULL = tanpa label.';

-- Harga coret wajib lebih besar dari harga jual bila diisi.
alter table public.premium_plans
  drop constraint if exists premium_plans_compare_at_price_check;
alter table public.premium_plans
  add constraint premium_plans_compare_at_price_check
  check (
    compare_at_price is null
    or (price is not null and compare_at_price > price)
  );

-- Label promo terbatas wajar dan tidak boleh hanya spasi.
alter table public.premium_plans
  drop constraint if exists premium_plans_promo_label_check;
alter table public.premium_plans
  add constraint premium_plans_promo_label_check
  check (
    promo_label is null
    or (char_length(btrim(promo_label)) between 1 and 40)
  );

-- Audit log: catat juga perubahan harga coret + label promo.
-- (Trigger trg_admin_audit_premium_plans sudah ada; fungsi diperluas,
-- kunci lama dipertahankan.)
create or replace function public.admin_audit_premium_plans_trigger()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if tg_op = 'DELETE' then
    perform public.admin_audit_write(
      'hapus_paket_premium',
      coalesce(old.name, old.id::text),
      jsonb_build_object(
        'plan_id', old.id,
        'harga', old.price,
        'harga_coret', old.compare_at_price,
        'label_promo', old.promo_label,
        'durasi_bulan', old.duration_months
      )
    );
    return old;
  end if;

  perform public.admin_audit_write(
    case when tg_op = 'INSERT' then 'tambah_paket_premium'
         else 'ubah_paket_premium' end,
    coalesce(new.name, new.id::text),
    jsonb_build_object(
      'plan_id', new.id,
      'harga_lama', case when tg_op = 'UPDATE' then old.price end,
      'harga_baru', new.price,
      'harga_coret_lama',
        case when tg_op = 'UPDATE' then old.compare_at_price end,
      'harga_coret_baru', new.compare_at_price,
      'label_promo', new.promo_label,
      'durasi_bulan', new.duration_months,
      'aktif', new.is_active
    )
  );
  return new;
end;
$function$;
