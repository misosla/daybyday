-- 데이바이데이 회원 실명·연락처
-- schema.sql, admin.sql 다음에 SQL Editor에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.
-- profiles(닉네임)는 누구나 볼 수 있어서, 실명·연락처는 본인과 관리자만 보는 별도 테이블에 저장해요.

create table if not exists public.private_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  real_name text check (real_name is null or char_length(real_name) between 1 and 30),
  phone text check (phone is null or phone ~ '^01[016789]-[0-9]{3,4}-[0-9]{4}$'),
  provider text not null default 'email',   -- email | naver
  agreed_at timestamptz,                    -- 개인정보 수집 동의 시각
  updated_at timestamptz not null default now()
);

alter table public.private_profiles enable row level security;
grant select, insert, update on public.private_profiles to authenticated;

drop policy if exists "private read own or admin" on public.private_profiles;
create policy "private read own or admin" on public.private_profiles for select to authenticated
  using (auth.uid() = user_id or public.is_admin());
drop policy if exists "private insert own" on public.private_profiles;
create policy "private insert own" on public.private_profiles for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "private update own" on public.private_profiles;
create policy "private update own" on public.private_profiles for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists private_touch on public.private_profiles;
create trigger private_touch before update on public.private_profiles
  for each row execute function public.touch_updated_at();

-- 가입할 때 함께 받은 이름·연락처를 저장 (형식이 맞지 않는 값은 버려서 가입 자체가 막히지 않게)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nm text := nullif(trim(m->>'real_name'), '');
  ph text := nullif(trim(m->>'phone'), '');
begin
  insert into public.profiles (id, nickname)
  values (new.id, coalesce(nullif(trim(m->>'nickname'), ''), '여행자'))
  on conflict (id) do nothing;

  if ph is not null and ph !~ '^01[016789]-[0-9]{3,4}-[0-9]{4}$' then ph := null; end if;
  if nm is not null and char_length(nm) > 30 then nm := left(nm, 30); end if;

  if nm is not null or ph is not null then
    insert into public.private_profiles (user_id, real_name, phone, provider, agreed_at)
    values (new.id, nm, ph, coalesce(m->>'provider', 'email'), case when m->>'agreed' = 'true' then now() end)
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
