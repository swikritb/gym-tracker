-- =====================================================================
-- RepsLift — compute workout stats in the database
-- The dashboard and progress pages used to download every exercise log
-- and crunch it in the app; these return only what the screens show.
-- Everything is security invoker, so the usual row level security applies.
-- Run after 20261206000000_google_names.sql.
-- =====================================================================

-- Every completed lift, with the best weight before it and whether it set
-- a personal record. The first ever lift of an exercise is a baseline, not a PR.
create view public.lift_points with (security_invoker = true) as
select user_id, exercise_id, date, weight_kg, reps, prev_best,
       coalesce(weight_kg > prev_best, false) as is_pr
from (
  select l.user_id, l.exercise_id, w.workout_date as date, l.weight_kg, l.reps,
         max(l.weight_kg) over (
           partition by l.user_id, l.exercise_id
           order by w.workout_date
           rows between unbounded preceding and 1 preceding
         ) as prev_best
  from public.exercise_logs l
  join public.workouts w on w.id = l.workout_id and w.user_id = l.user_id
  where l.done
) p;

-- Per exercise: number of completed sessions and all-time best.
create view public.exercise_stats with (security_invoker = true) as
select user_id, exercise_id, count(*)::int as sessions, max(weight_kg) as best_kg
from public.lift_points
group by user_id, exercise_id;

revoke all on public.lift_points, public.exercise_stats from anon;
grant select on public.lift_points, public.exercise_stats to authenticated;

-- Days trained: an exercise ticked off, or the workout marked finished.
-- Returned as one array so it isn't cut off at the API's 1000-row limit.
create function public.trained_dates()
returns date[]
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(array_agg(w.workout_date order by w.workout_date), '{}')
  from public.workouts w
  where w.completed_at is not null
     or exists (select 1 from public.exercise_logs l where l.workout_id = w.id and l.done);
$$;

-- Today's date in the signed-in user's saved timezone.
create function public.user_today()
returns date
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz text;
begin
  select p.timezone into v_tz from public.profiles p where p.id = (select auth.uid());
  return (now() at time zone coalesce(v_tz, 'UTC'))::date;
exception when others then
  return (now() at time zone 'UTC')::date;  -- unknown timezone name
end;
$$;

-- Everything the dashboard needs in one round trip. "Today" is worked out
-- from the user's saved timezone, so the app doesn't have to load the
-- profile first.
create function public.dashboard_stats()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_today date := public.user_today();
begin
  return (
    with top as (
      select s.exercise_id, s.sessions, s.best_kg
      from public.exercise_stats s
      order by s.sessions desc, s.exercise_id
      limit 4
    ),
    series as (
      select x.exercise_id,
             jsonb_agg(jsonb_build_object('date', x.date, 'weightKg', x.weight_kg, 'reps', x.reps, 'isPr', x.is_pr) order by x.date) as points
      from (
        select p.*, row_number() over (partition by p.exercise_id order by p.date desc) as rn
        from public.lift_points p
        where p.exercise_id in (select t.exercise_id from top t)
      ) x
      where x.rn <= 12
      group by x.exercise_id
    )
    select jsonb_build_object(
      'today', v_today,
      'lifts', coalesce((
        select jsonb_agg(jsonb_build_object('id', t.exercise_id, 'bestKg', t.best_kg, 'points', s.points) order by t.sessions desc, t.exercise_id)
        from top t join series s on s.exercise_id = t.exercise_id
      ), '[]'::jsonb),
      'records', coalesce((
        select jsonb_agg(jsonb_build_object('exerciseId', r.exercise_id, 'date', r.date, 'weightKg', r.weight_kg, 'previousKg', r.prev_best) order by r.date desc, r.weight_kg desc)
        from (
          select p.exercise_id, p.date, p.weight_kg, p.prev_best
          from public.lift_points p
          where p.is_pr
          order by p.date desc, p.weight_kg desc
          limit 4
        ) r
      ), '[]'::jsonb),
      'bestBefore', coalesce((
        select jsonb_object_agg(b.exercise_id, b.best)
        from (select p.exercise_id, max(p.weight_kg) as best from public.lift_points p where p.date < v_today group by p.exercise_id) b
      ), '{}'::jsonb),
      'lastBefore', coalesce((
        select jsonb_object_agg(lb.exercise_id, lb.weight_kg)
        from (
          select distinct on (l.exercise_id) l.exercise_id, l.weight_kg
          from public.exercise_logs l
          join public.workouts w on w.id = l.workout_id
          where w.workout_date < v_today
          order by l.exercise_id, w.workout_date desc
        ) lb
      ), '{}'::jsonb),
      'todayLogs', coalesce((
        select jsonb_agg(jsonb_build_object('exerciseId', l.exercise_id, 'weightKg', l.weight_kg, 'reps', l.reps, 'done', l.done))
        from public.exercise_logs l
        join public.workouts w on w.id = l.workout_id
        where w.workout_date = v_today
      ), '[]'::jsonb),
      'finishedToday', exists (
        select 1 from public.workouts w where w.workout_date = v_today and w.completed_at is not null
      ),
      'trainedDates', to_jsonb(public.trained_dates())
    )
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Saving from today's workout in one round trip instead of five.
-- ---------------------------------------------------------------------

-- The day's workout row (created if needed). Never in the future.
create function public.workout_for(p_date date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_date > public.user_today() then
    raise exception 'You can''t log a workout in the future.' using errcode = '22023';
  end if;
  insert into public.workouts (workout_date) values (p_date)
  on conflict (user_id, workout_date) do nothing;
  select w.id into v_id from public.workouts w where w.workout_date = p_date;
  return v_id;
end;
$$;

-- Tick / untick an exercise, with its weight.
create function public.log_exercise(p_date date, p_exercise_id uuid, p_weight_kg numeric, p_done boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_sets smallint;
  v_reps smallint;
begin
  select e.target_sets, e.rep_max into v_sets, v_reps from public.exercises e where e.id = p_exercise_id;
  if not found then
    raise exception 'That exercise no longer exists.' using errcode = 'P0002';
  end if;
  insert into public.exercise_logs (workout_id, exercise_id, weight_kg, done, sets, reps)
  values (public.workout_for(p_date), p_exercise_id, p_weight_kg, p_done, v_sets, v_reps)
  on conflict (workout_id, exercise_id) do update
    set weight_kg = excluded.weight_kg, done = excluded.done, sets = excluded.sets,
        reps = excluded.reps, updated_at = now();
end;
$$;

-- Save only the weight while typing. Never touches `done`, so a tick saved
-- at the same moment can't be overwritten.
create function public.save_weight_draft(p_date date, p_exercise_id uuid, p_weight_kg numeric)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.exercise_logs (workout_id, exercise_id, weight_kg, done)
  values (public.workout_for(p_date), p_exercise_id, p_weight_kg, false)
  on conflict (workout_id, exercise_id) do update
    set weight_kg = excluded.weight_kg, updated_at = now();
end;
$$;

revoke execute on function
  public.trained_dates(), public.user_today(), public.dashboard_stats(),
  public.workout_for(date), public.log_exercise(date, uuid, numeric, boolean),
  public.save_weight_draft(date, uuid, numeric)
from public, anon;
grant execute on function
  public.trained_dates(), public.user_today(), public.dashboard_stats(),
  public.workout_for(date), public.log_exercise(date, uuid, numeric, boolean),
  public.save_weight_draft(date, uuid, numeric)
to authenticated;
