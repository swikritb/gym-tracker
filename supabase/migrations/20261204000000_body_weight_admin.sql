-- =====================================================================
-- RepsLift — body weight tracking + admin portal
-- Run after 20261203000000_init.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- body_weights: one entry per user per calendar day
-- ---------------------------------------------------------------------
create table public.body_weights (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_on date not null,
  weight_kg   numeric(5, 2) not null check (weight_kg between 20 and 400),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint body_weights_user_date unique (user_id, measured_on)
);

alter table public.body_weights enable row level security;
create policy "body_weights: select own" on public.body_weights for select to authenticated using ((select auth.uid()) = user_id);
create policy "body_weights: insert own" on public.body_weights for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "body_weights: update own" on public.body_weights for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "body_weights: delete own" on public.body_weights for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.body_weights from anon;
grant select, insert, update, delete on public.body_weights to authenticated;

-- ---------------------------------------------------------------------
-- Admins
-- ---------------------------------------------------------------------
alter table public.profiles add column is_admin boolean not null default false;

-- Users may still edit their own name and timezone, but never is_admin.
-- (Admin rights are granted by SQL or by another admin via the server.)
revoke update on public.profiles from authenticated;
grant update (display_name, timezone) on public.profiles to authenticated;
-- The server-only secret key (admin portal) grants and removes admin rights.
grant select, update on public.profiles to service_role;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = (select auth.uid())), false);
$$;

-- Admin overview: counts only.
create function public.admin_overview()
returns table (
  total_users     bigint,
  new_users_7d    bigint,
  active_users_7d bigint,
  workouts_7d     bigint,
  disabled_users  bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    (select count(*) from auth.users),
    (select count(*) from auth.users u where u.created_at >= now() - interval '7 days'),
    (select count(distinct l.user_id) from public.exercise_logs l where l.updated_at >= now() - interval '7 days'),
    (select count(*) from public.workouts w
      where w.workout_date >= current_date - 6
        and (w.completed_at is not null
             or exists (select 1 from public.exercise_logs l where l.workout_id = w.id and l.done))),
    (select count(*) from auth.users u where u.banned_until is not null and u.banned_until > now());
end;
$$;

-- Admin user list: account info and activity counts only — no workout,
-- routine or body-weight details.
create function public.admin_users()
returns table (
  id              uuid,
  email           text,
  display_name    text,
  is_admin        boolean,
  created_at      timestamptz,
  last_sign_in_at timestamptz,
  disabled        boolean,
  workouts        bigint,
  last_workout_on date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    u.id,
    u.email::text,
    p.display_name,
    coalesce(p.is_admin, false),
    u.created_at,
    u.last_sign_in_at,
    coalesce(u.banned_until > now(), false),
    count(w.id),
    max(w.workout_date)
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.workouts w
    on w.user_id = u.id
   and (w.completed_at is not null
        or exists (select 1 from public.exercise_logs l where l.workout_id = w.id and l.done))
  group by u.id, u.email, p.display_name, p.is_admin, u.created_at, u.last_sign_in_at, u.banned_until
  order by u.created_at desc;
end;
$$;

revoke execute on function public.is_admin(), public.admin_overview(), public.admin_users() from public, anon;
grant execute on function public.is_admin(), public.admin_overview(), public.admin_users() to authenticated;

-- ---------------------------------------------------------------------
-- Make yourself the first admin (run once, with your email):
--   update public.profiles set is_admin = true
--   where id = (select id from auth.users where email = 'you@example.com');
-- ---------------------------------------------------------------------
