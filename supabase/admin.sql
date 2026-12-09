-- 데이바이데이 관리자 기능
-- schema.sql 다음에 SQL Editor에서 한 번 실행하세요. 여러 번 실행해도 괜찮아요.

-- 1) 프로필에 관리자 표시
alter table public.profiles add column if not exists is_admin boolean not null default false;

-- 회원이 스스로 관리자가 되지 못하게: 프로필은 닉네임만 고칠 수 있음
revoke update on public.profiles from authenticated;
grant update (nickname) on public.profiles to authenticated;

-- 2) 지금 로그인한 사람이 관리자인지
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- 3) 관리자는 누구의 일정·댓글이든 삭제, 신고 목록 보기·정리
drop policy if exists "trips delete admin" on public.trips;
create policy "trips delete admin" on public.trips for delete to authenticated using (public.is_admin());
drop policy if exists "trips update admin" on public.trips;
create policy "trips update admin" on public.trips for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "comments delete admin" on public.comments;
create policy "comments delete admin" on public.comments for delete to authenticated using (public.is_admin());

grant select, delete on public.reports to authenticated;
drop policy if exists "reports read admin" on public.reports;
create policy "reports read admin" on public.reports for select to authenticated using (public.is_admin());
drop policy if exists "reports delete admin" on public.reports;
create policy "reports delete admin" on public.reports for delete to authenticated using (public.is_admin());

drop policy if exists "trip photos delete admin" on storage.objects;
create policy "trip photos delete admin" on storage.objects for delete to authenticated
  using (bucket_id = 'trip-photos' and public.is_admin());

-- 4) 나를 관리자로 지정: 사이트에서 먼저 회원가입한 뒤, 아래 이메일을 내 것으로 바꿔서 이 줄만 실행
-- update public.profiles set is_admin = true
-- where id = (select id from auth.users where email = '내이메일@example.com');
