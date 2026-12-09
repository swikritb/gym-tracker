-- The app fetches only exercise logs written since its last copy
-- (app/api/replica?since=…), paged by (updated_at, id): this index serves it.
create index if not exists exercise_logs_user_updated_idx on public.exercise_logs (user_id, updated_at, id);
