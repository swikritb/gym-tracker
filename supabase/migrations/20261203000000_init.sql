-- =====================================================================
-- RepsLift — initial schema
-- Every table is owned by a user and protected by Row Level Security.
-- Weekdays use ISO order: 0 = Monday … 6 = Sunday.
-- =====================================================================

-- ---------------------------------------------------------------------
-- profiles: one row per auth user (created by trigger on sign-up)
-- ---------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 50),
  timezone     text not null default 'UTC' check (char_length(timezone) <= 64),
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- exercises: the user's exercise library
-- ---------------------------------------------------------------------
create table public.exercises (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  target_sets smallint not null default 3 check (target_sets between 1 and 20),
  rep_min     smallint not null default 8 check (rep_min between 1 and 100),
  rep_max     smallint not null default 12 check (rep_max between 1 and 100),
  notes       text check (char_length(notes) <= 500),
  image_path  text check (char_length(image_path) <= 300),
  created_at  timestamptz not null default now(),
  constraint exercises_rep_range check (rep_max >= rep_min),
  constraint exercises_id_user unique (id, user_id)
);
create index exercises_user_idx on public.exercises (user_id);

-- ---------------------------------------------------------------------
-- routine_days: optional title per weekday ("Push", "Legs"…)
-- A weekday with no routine_items is a scheduled REST day.
-- ---------------------------------------------------------------------
create table public.routine_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  title   text check (char_length(title) <= 40),
  primary key (user_id, weekday)
);

-- ---------------------------------------------------------------------
-- routine_items: which exercises happen on which weekday, in order
-- ---------------------------------------------------------------------
create table public.routine_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  exercise_id uuid not null,
  position    smallint not null default 0,
  created_at  timestamptz not null default now(),
  constraint routine_items_unique unique (user_id, weekday, exercise_id),
  -- composite FK: an item can only reference the SAME user's exercise
  constraint routine_items_exercise_fk foreign key (exercise_id, user_id)
    references public.exercises (id, user_id) on delete cascade
);
create index routine_items_day_idx on public.routine_items (user_id, weekday, position);

-- ---------------------------------------------------------------------
-- workouts: one per user per calendar day (in the user's timezone)
-- ---------------------------------------------------------------------
create table public.workouts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_date date not null,
  title        text check (char_length(title) <= 40),
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  constraint workouts_user_date unique (user_id, workout_date),
  constraint workouts_id_user unique (id, user_id)
);
create index workouts_user_date_idx on public.workouts (user_id, workout_date desc);

-- ---------------------------------------------------------------------
-- exercise_logs: the weight lifted for an exercise in a workout
-- ---------------------------------------------------------------------
create table public.exercise_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id  uuid not null,
  exercise_id uuid not null,
  weight_kg   numeric(6, 2) not null check (weight_kg >= 0 and weight_kg <= 1000),
  sets        smallint check (sets between 1 and 20),
  reps        smallint check (reps between 1 and 100),
  done        boolean not null default false,
  updated_at  timestamptz not null default now(),
  constraint exercise_logs_unique unique (workout_id, exercise_id),
  constraint exercise_logs_workout_fk foreign key (workout_id, user_id)
    references public.workouts (id, user_id) on delete cascade,
  constraint exercise_logs_exercise_fk foreign key (exercise_id, user_id)
    references public.exercises (id, user_id) on delete cascade
);
create index exercise_logs_user_exercise_idx on public.exercise_logs (user_id, exercise_id);

-- =====================================================================
-- Row Level Security — users can only ever touch their own rows
-- =====================================================================
alter table public.profiles      enable row level security;
alter table public.exercises     enable row level security;
alter table public.routine_days  enable row level security;
alter table public.routine_items enable row level security;
alter table public.workouts      enable row level security;
alter table public.exercise_logs enable row level security;

create policy "profiles: read own"   on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

do $$
declare t text;
begin
  foreach t in array array['exercises', 'routine_days', 'routine_items', 'workouts', 'exercise_logs'] loop
    execute format('create policy "%1$s: select own" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: insert own" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: update own" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: delete own" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Explicit grants (newer Supabase projects don't auto-expose new tables).
revoke all on public.profiles, public.exercises, public.routine_days, public.routine_items, public.workouts, public.exercise_logs from anon;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.exercises, public.routine_days, public.routine_items, public.workouts, public.exercise_logs to authenticated;

-- =====================================================================
-- Create a profile automatically when a user signs up
-- =====================================================================
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, timezone)
  values (
    new.id,
    left(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), 50),
    coalesce(nullif(new.raw_user_meta_data ->> 'timezone', ''), 'UTC')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- Storage: private bucket for exercise photos, one folder per user
-- Path convention: <user_id>/<random>.<ext>
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-images', 'exercise-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "exercise-images: read own" on storage.objects for select to authenticated
  using (bucket_id = 'exercise-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "exercise-images: insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'exercise-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "exercise-images: update own" on storage.objects for update to authenticated
  using (bucket_id = 'exercise-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "exercise-images: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'exercise-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
