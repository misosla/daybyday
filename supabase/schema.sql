-- 데이바이데이 Supabase 스키마
-- 사용법: Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여넣고 Run.
-- 여러 번 실행해도 안전하게 작성함.

-- ───────── 테이블 ─────────

-- 회원 프로필 (가입하면 자동 생성)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null default '여행자',
  created_at timestamptz not null default now()
);

-- 여행 일정. 화면에 필요한 내용은 data(jsonb)에 통째로 저장
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  region text not null,
  title text not null check (char_length(title) between 1 and 60),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 좋아요 · 저장 (trip_id는 샘플 일정 id도 받을 수 있게 text)
create table if not exists public.likes (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  trip_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, trip_id)
);
create table if not exists public.saves (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  trip_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, trip_id)
);

-- 댓글
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  trip_id text not null,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);

-- 신고 (관리자는 대시보드 Table Editor에서 확인)
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  trip_id text not null,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists trips_region_idx on public.trips (region);
create index if not exists comments_trip_idx on public.comments (trip_id, created_at);
create index if not exists likes_trip_idx on public.likes (trip_id);
create index if not exists saves_trip_idx on public.saves (trip_id);

-- ───────── 가입하면 프로필 자동 생성 ─────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'nickname'), ''), '여행자'))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- 수정 시각 자동 갱신
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists trips_touch on public.trips;
create trigger trips_touch before update on public.trips
  for each row execute function public.touch_updated_at();

-- ───────── 권한 (RLS): 누구나 읽기, 쓰기·수정·삭제는 본인 것만 ─────────
alter table public.profiles enable row level security;
alter table public.trips    enable row level security;
alter table public.likes    enable row level security;
alter table public.saves    enable row level security;
alter table public.comments enable row level security;
alter table public.reports  enable row level security;

grant select on public.profiles, public.trips, public.likes, public.saves, public.comments to anon, authenticated;
grant insert, update, delete on public.trips, public.likes, public.saves, public.comments to authenticated;
grant update on public.profiles to authenticated;
grant insert on public.reports to authenticated;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (true);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "trips read" on public.trips;
create policy "trips read" on public.trips for select using (true);
drop policy if exists "trips insert own" on public.trips;
create policy "trips insert own" on public.trips for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "trips update own" on public.trips;
create policy "trips update own" on public.trips for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "trips delete own" on public.trips;
create policy "trips delete own" on public.trips for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "likes read" on public.likes;
create policy "likes read" on public.likes for select using (true);
drop policy if exists "likes insert own" on public.likes;
create policy "likes insert own" on public.likes for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "likes delete own" on public.likes;
create policy "likes delete own" on public.likes for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "saves read" on public.saves;
create policy "saves read" on public.saves for select using (true);
drop policy if exists "saves insert own" on public.saves;
create policy "saves insert own" on public.saves for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "saves delete own" on public.saves;
create policy "saves delete own" on public.saves for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "comments read" on public.comments;
create policy "comments read" on public.comments for select using (true);
drop policy if exists "comments insert own" on public.comments;
create policy "comments insert own" on public.comments for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "comments delete own" on public.comments;
create policy "comments delete own" on public.comments for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "reports insert own" on public.reports;
create policy "reports insert own" on public.reports for insert to authenticated with check (auth.uid() = user_id);

-- ───────── 사진 저장소: 누구나 보기, 업로드·삭제는 본인 폴더(사용자 id)만 ─────────
insert into storage.buckets (id, name, public)
values ('trip-photos', 'trip-photos', true)
on conflict (id) do nothing;

drop policy if exists "trip photos read" on storage.objects;
create policy "trip photos read" on storage.objects for select
  using (bucket_id = 'trip-photos');
drop policy if exists "trip photos upload own" on storage.objects;
create policy "trip photos upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "trip photos delete own" on storage.objects;
create policy "trip photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'trip-photos' and (storage.foldername(name))[1] = auth.uid()::text);
