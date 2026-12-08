-- =====================================================================
-- RepsLift — log every set (weight × reps), not just one weight per exercise
-- Run after 20261207000000_stats.sql.
--
-- exercise_logs stays the one row per exercise per day. Its weight_kg /
-- reps / done now summarise the sets (heaviest completed set), so PRs,
-- charts and streaks keep working unchanged.
-- =====================================================================

alter table public.exercise_logs
  add constraint exercise_logs_id_user unique (id, user_id),
  -- Client save counter: a slower, older save can never overwrite a newer one.
  add column sets_rev bigint not null default 0;

create table public.exercise_sets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_id     uuid not null,
  set_no     smallint not null check (set_no between 1 and 20),
  weight_kg  numeric(6, 2) not null check (weight_kg >= 0 and weight_kg <= 1000),
  reps       smallint check (reps between 1 and 100),
  done       boolean not null default false,
  constraint exercise_sets_unique unique (log_id, set_no),
  constraint exercise_sets_log_fk foreign key (log_id, user_id)
    references public.exercise_logs (id, user_id) on delete cascade
);

alter table public.exercise_sets enable row level security;
create policy "exercise_sets: select own" on public.exercise_sets for select to authenticated using ((select auth.uid()) = user_id);
create policy "exercise_sets: insert own" on public.exercise_sets for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "exercise_sets: update own" on public.exercise_sets for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "exercise_sets: delete own" on public.exercise_sets for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.exercise_sets from anon;
grant select, insert, update, delete on public.exercise_sets to authenticated;

-- Replace all sets of one exercise on one day, in one round trip.
-- p_sets: [{ "weightKg": 60, "reps": 10, "done": true }, …] in set order.
-- p_rev:  increasing number from the client; older saves are ignored.
create function public.save_exercise_sets(p_date date, p_exercise_id uuid, p_sets jsonb, p_rev bigint)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_log    uuid;
  v_rev    bigint;
  v_count  int := jsonb_array_length(p_sets);
  v_top    record;
begin
  if v_count < 1 or v_count > 20 then
    raise exception 'An exercise needs 1 to 20 sets.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.exercises e where e.id = p_exercise_id) then
    raise exception 'That exercise no longer exists.' using errcode = 'P0002';
  end if;

  insert into public.exercise_logs (workout_id, exercise_id, weight_kg, done)
  values (public.workout_for(p_date), p_exercise_id, 0, false)
  on conflict (workout_id, exercise_id) do nothing;

  select l.id, l.sets_rev into v_log, v_rev
  from public.exercise_logs l
  join public.workouts w on w.id = l.workout_id
  where w.workout_date = p_date and l.exercise_id = p_exercise_id
  for update of l;

  if p_rev <= v_rev then
    return;  -- a newer save already landed
  end if;

  delete from public.exercise_sets s where s.log_id = v_log and s.set_no > v_count;
  insert into public.exercise_sets (log_id, set_no, weight_kg, reps, done)
  select v_log, x.ord::smallint, (x.v ->> 'weightKg')::numeric, nullif(x.v ->> 'reps', '')::smallint, coalesce((x.v ->> 'done')::boolean, false)
  from jsonb_array_elements(p_sets) with ordinality as x(v, ord)
  on conflict (log_id, set_no) do update
    set weight_kg = excluded.weight_kg, reps = excluded.reps, done = excluded.done;

  -- Summary for stats: the heaviest completed set (or heaviest entered, if none done).
  select s.weight_kg, s.reps into v_top
  from public.exercise_sets s
  where s.log_id = v_log
  order by s.done desc, s.weight_kg desc, s.reps desc nulls last
  limit 1;

  update public.exercise_logs l
  set weight_kg = v_top.weight_kg,
      reps = v_top.reps,
      sets = (select count(*) from public.exercise_sets s where s.log_id = v_log and s.done)::smallint,
      done = exists (select 1 from public.exercise_sets s where s.log_id = v_log and s.done),
      sets_rev = p_rev,
      updated_at = now()
  where l.id = v_log;
end;
$$;

revoke execute on function public.save_exercise_sets(date, uuid, jsonb, bigint) from public, anon;
grant execute on function public.save_exercise_sets(date, uuid, jsonb, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- dashboard_stats: also return today's sets and last session's sets, so the
-- set list pre-fills. Logs from before per-set logging have no sets rows;
-- the app shows those as N identical sets of the logged weight.
-- ---------------------------------------------------------------------
create or replace function public.dashboard_stats()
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
    ),
    -- Most recent log per exercise before today, and today's logs.
    last_log as (
      select distinct on (l.exercise_id) l.id, l.exercise_id, l.weight_kg, l.reps, l.sets
      from public.exercise_logs l
      join public.workouts w on w.id = l.workout_id
      where w.workout_date < v_today
      order by l.exercise_id, w.workout_date desc
    ),
    today_log as (
      select l.id, l.exercise_id, l.weight_kg, l.reps, l.done, l.sets
      from public.exercise_logs l
      join public.workouts w on w.id = l.workout_id
      where w.workout_date = v_today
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
      -- Unchanged shape, so the app version still live while this runs keeps working.
      'lastBefore', coalesce((
        select jsonb_object_agg(lb.exercise_id, lb.weight_kg) from last_log lb
      ), '{}'::jsonb),
      'lastSessions', coalesce((
        select jsonb_object_agg(lb.exercise_id, jsonb_build_object(
          'weightKg', lb.weight_kg, 'reps', lb.reps, 'sets', lb.sets,
          'setList', (select jsonb_agg(jsonb_build_object('weightKg', s.weight_kg, 'reps', s.reps) order by s.set_no)
                      from public.exercise_sets s where s.log_id = lb.id)))
        from last_log lb
      ), '{}'::jsonb),
      'todayLogs', coalesce((
        select jsonb_agg(jsonb_build_object(
          'exerciseId', l.exercise_id, 'weightKg', l.weight_kg, 'reps', l.reps, 'done', l.done, 'sets', l.sets,
          'setList', (select jsonb_agg(jsonb_build_object('weightKg', s.weight_kg, 'reps', s.reps, 'done', s.done) order by s.set_no)
                      from public.exercise_sets s where s.log_id = l.id)))
        from today_log l
      ), '[]'::jsonb),
      'finishedToday', exists (
        select 1 from public.workouts w where w.workout_date = v_today and w.completed_at is not null
      ),
      'trainedDates', to_jsonb(public.trained_dates())
    )
  );
end;
$$;
