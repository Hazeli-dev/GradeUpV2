-- Edit & hapus pesan Chat Siswa (admin dan siswa, hanya pesan sendiri).
-- Hemat database: dua kolom penanda saja, tanpa tabel riwayat.
-- Hapus = soft-delete: isi dikosongkan permanen, baris tinggal penanda
-- "Pesan telah dihapus" agar urutan percakapan tetap jujur.
-- Balasan otomatis (sender_type='system', sender_id NULL) tidak bisa
-- diedit/dihapus siapa pun lewat RPC ini.

alter table public.chat_messages
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;

-- Isi kosong hanya boleh untuk pesan yang sudah dihapus.
alter table public.chat_messages
  drop constraint if exists chat_messages_content_check;
alter table public.chat_messages
  add constraint chat_messages_content_check
  check (deleted_at is not null or length(btrim(content)) > 0);

create or replace function public.edit_gradeup_chat_message(
  p_message_id uuid,
  p_content text
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_content text := btrim(coalesce(p_content, ''));
  v_conversation_id uuid;
  v_created_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  if length(v_content) = 0 then
    raise exception 'Pesan tidak boleh kosong.';
  end if;

  if length(v_content) > 2000 then
    raise exception 'Pesan maksimal 2.000 karakter.';
  end if;

  update public.chat_messages
  set content = v_content,
      edited_at = now()
  where id = p_message_id
    and sender_id = v_uid
    and sender_type in ('student', 'admin')
    and deleted_at is null
  returning conversation_id, created_at
    into v_conversation_id, v_created_at;

  if not found then
    return false;
  end if;

  -- Pratinjau percakapan mengikuti bila pesan ini yang terakhir.
  update public.chat_conversations c
  set last_message_preview = left(v_content, 180),
      updated_at = now()
  where c.id = v_conversation_id
    and not exists (
      select 1
      from public.chat_messages m
      where m.conversation_id = v_conversation_id
        and m.created_at > v_created_at
    );

  return true;
end;
$function$;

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
  v_created_at timestamptz;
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
  returning conversation_id, created_at
    into v_conversation_id, v_created_at;

  if not found then
    return false;
  end if;

  update public.chat_conversations c
  set last_message_preview = 'Pesan telah dihapus',
      updated_at = now()
  where c.id = v_conversation_id
    and not exists (
      select 1
      from public.chat_messages m
      where m.conversation_id = v_conversation_id
        and m.created_at > v_created_at
    );

  return true;
end;
$function$;

revoke all on function public.edit_gradeup_chat_message(uuid, text) from public, anon;
revoke all on function public.delete_gradeup_chat_message(uuid) from public, anon;
grant execute on function public.edit_gradeup_chat_message(uuid, text) to authenticated;
grant execute on function public.delete_gradeup_chat_message(uuid) to authenticated;
