-- =====================================================================
-- Học Pinyin – khởi tạo database
-- Cách dùng: Supabase Dashboard → SQL Editor → New query → dán toàn bộ
-- file này → Run. Chạy lại nhiều lần cũng không sao.
-- =====================================================================

-- 1. Bảng từ vựng ------------------------------------------------------
create table if not exists public.words (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  hanzi            text not null check (char_length(hanzi) between 1 and 200),
  pinyin           text not null default '',          -- dạng có dấu, vd "nǐ hǎo"
  meaning_vi       text not null default '',
  lesson           text,
  correct_count    integer not null default 0 check (correct_count >= 0),
  wrong_count      integer not null default 0 check (wrong_count >= 0),
  last_reviewed_at timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists words_user_id_idx on public.words (user_id);
create index if not exists words_user_lesson_idx on public.words (user_id, lesson);

-- Tự cập nhật updated_at mỗi khi sửa
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists words_set_updated_at on public.words;
create trigger words_set_updated_at
  before update on public.words
  for each row execute function public.set_updated_at();

-- 2. Row Level Security: mỗi người chỉ đọc/ghi từ vựng của chính mình ---
alter table public.words enable row level security;

drop policy if exists "words_select_own" on public.words;
drop policy if exists "words_insert_own" on public.words;
drop policy if exists "words_update_own" on public.words;
drop policy if exists "words_delete_own" on public.words;

create policy "words_select_own" on public.words
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "words_insert_own" on public.words
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "words_update_own" on public.words
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "words_delete_own" on public.words
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Hàm cộng dồn thống kê đúng/sai ------------------------------------
-- Ứng dụng gửi phần "cộng thêm" (không gửi tổng) để nhiều thiết bị
-- luyện offline rồi đồng bộ sau vẫn không ghi đè số liệu của nhau.
-- security invoker → vẫn chịu RLS, chỉ cập nhật được từ của chính mình.
create or replace function public.apply_word_stats(updates jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.words w
  set correct_count    = w.correct_count + u.correct,
      wrong_count      = w.wrong_count + u.wrong,
      last_reviewed_at = greatest(coalesce(w.last_reviewed_at, '-infinity'::timestamptz), u.reviewed_at)
  from (
    select (e->>'id')::uuid                         as id,
           sum(greatest(coalesce((e->>'correct')::int, 0), 0))::int as correct,
           sum(greatest(coalesce((e->>'wrong')::int, 0), 0))::int   as wrong,
           max((e->>'reviewed_at')::timestamptz)    as reviewed_at
    from jsonb_array_elements(updates) e
    group by 1
  ) u
  where w.id = u.id
    and w.user_id = (select auth.uid());
$$;

revoke all on function public.apply_word_stats(jsonb) from public, anon;
grant execute on function public.apply_word_stats(jsonb) to authenticated;

-- 4. Quyền cho Data API -------------------------------------------------
grant select, insert, update, delete on public.words to authenticated;
revoke all on public.words from anon;
