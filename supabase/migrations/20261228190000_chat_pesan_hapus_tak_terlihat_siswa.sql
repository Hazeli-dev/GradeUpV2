-- Pesan Chat Siswa yang dihapus tidak boleh terlihat siswa sama sekali
-- (perintah pemilik 28 Des 2026: "jangan sampai siswa tau kalo pesan di hapus").
-- Baris tetap disimpan (soft-delete, isi kosong) agar admin tetap melihat
-- penanda untuk audit; sisi siswa: RLS menyembunyikan baris terhapus,
-- hitungan belum dibaca mengabaikannya, pratinjau percakapan dihitung ulang
-- dari pesan terakhir yang masih ada, dan notifikasi pribadi balasan admin
-- untuk pesan yang dihapus ikut dicabut.

-- 1) RLS: siswa hanya membaca pesan yang belum dihapus di percakapannya;
--    admin tetap membaca semua (penanda audit).
drop policy if exists chat_messages_select on public.chat_messages;
create policy chat_messages_select
  on public.chat_messages
  for select
  to authenticated
  using (
    coalesce(public.is_gradeup_admin(), false)
    or (
      deleted_at is null
      and exists (
        select 1
        from public.chat_conversations c
        where c.id = chat_messages.conversation_id
          and c.student_id = (select auth.uid())
      )
    )
  );

-- 2) Hitungan belum dibaca: pesan terhapus tidak dihitung.
create or replace function public.get_gradeup_chat_unread_count()
returns integer
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  unread_count integer;
begin
  if auth.uid() is null then
    return 0;
  end if;

  select count(*)::integer
  into unread_count
  from public.chat_messages m
  inner join public.chat_conversations c
    on c.id = m.conversation_id
  where c.student_id = auth.uid()
    and m.sender_type = 'admin'
    and m.read_at is null
    and m.deleted_at is null;

  return coalesce(unread_count, 0);
end;
$function$;

-- 3) Tandai dibaca: hanya pesan yang masih ada.
create or replace function public.mark_gradeup_chat_as_read(p_conversation_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  updated_count integer;
begin
  if auth.uid() is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  update public.chat_messages m
  set read_at = now()
  from public.chat_conversations c
  where m.conversation_id = c.id
    and c.id = p_conversation_id
    and c.student_id = auth.uid()
    and m.sender_type = 'admin'
    and m.read_at is null
    and m.deleted_at is null;

  get diagnostics updated_count = row_count;

  return updated_count;
end;
$function$;

-- 4) Hapus pesan: pratinjau dihitung ulang dari pesan terakhir yang masih
--    ada (bukan teks "Pesan telah dihapus"), notifikasi pribadi balasan
--    admin untuk pesan ini dicabut, dan percakapan disentuh updated_at
--    agar realtime sisi siswa memuat ulang dan gelembung langsung hilang.
create or replace function public.delete_gradeup_chat_message(
  p_message_id uuid
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_conversation_id uuid;
begin
  if v_uid is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  update public.chat_messages
  set content = '',
      deleted_at = now()
  where id = p_message_id
    and sender_id = v_uid
    and sender_type in ('student', 'admin')
    and deleted_at is null
  returning conversation_id
    into v_conversation_id;

  if not found then
    return false;
  end if;

  -- Cabut notifikasi "Ada balasan untuk pertanyaanmu" milik pesan ini.
  delete from public.personal_notifications
  where dedupe_key = 'chat-reply:' || p_message_id::text;

  update public.chat_conversations c
  set last_message_preview = (
        select left(m.content, 180)
        from public.chat_messages m
        where m.conversation_id = v_conversation_id
          and m.deleted_at is null
        order by m.created_at desc
        limit 1
      ),
      last_message_at = coalesce(
        (
          select m.created_at
          from public.chat_messages m
          where m.conversation_id = v_conversation_id
            and m.deleted_at is null
          order by m.created_at desc
          limit 1
        ),
        c.last_message_at
      ),
      updated_at = now()
  where c.id = v_conversation_id;

  return true;
end;
$function$;

revoke all on function public.delete_gradeup_chat_message(uuid) from public, anon;
grant execute on function public.delete_gradeup_chat_message(uuid) to authenticated;

-- 5) Bersihkan sisa lama: pratinjau yang masih berbunyi penanda hapus
--    dihitung ulang, notifikasi balasan untuk pesan yang sudah terhapus
--    dicabut. Baris pesan tidak dihapus dari database.
update public.chat_conversations c
set last_message_preview = (
      select left(m.content, 180)
      from public.chat_messages m
      where m.conversation_id = c.id
        and m.deleted_at is null
      order by m.created_at desc
      limit 1
    )
where c.last_message_preview = 'Pesan telah dihapus';

delete from public.personal_notifications pn
using public.chat_messages m
where m.deleted_at is not null
  and pn.dedupe_key = 'chat-reply:' || m.id::text;
