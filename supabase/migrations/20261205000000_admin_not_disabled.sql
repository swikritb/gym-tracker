-- =====================================================================
-- A disabled (banned) admin loses admin rights immediately, rather than
-- keeping them until their current session token expires.
-- Run after 20261204000000_body_weight_admin.sql.
-- =====================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.is_admin
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = (select auth.uid())
      and (u.banned_until is null or u.banned_until <= now())
  ), false);
$$;
