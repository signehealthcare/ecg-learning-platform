-- Applied to project umwjewgokxgzlfutunrf on 2026-12-17.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  role text not null default 'learner' check (role in ('learner','reviewer','admin')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "update own name" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create function public.is_reviewer() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role in ('reviewer','admin'));
$$;
revoke execute on function public.is_reviewer() from public, anon;
grant execute on function public.is_reviewer() to authenticated;

create table public.progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb check (pg_column_size(state) < 1000000),
  updated_at timestamptz not null default now()
);
alter table public.progress enable row level security;
create policy "own progress select" on public.progress for select to authenticated using ((select auth.uid()) = user_id);
create policy "own progress insert" on public.progress for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own progress update" on public.progress for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table public.review_decisions (
  unit_id text not null check (char_length(unit_id) <= 120),
  reviewer uuid not null references auth.users(id) on delete cascade default auth.uid(),
  decision text not null check (decision in ('approve','flag')),
  note text check (char_length(note) <= 2000),
  fingerprint text check (char_length(fingerprint) <= 128),
  decided_at timestamptz not null default now(),
  primary key (unit_id, reviewer)
);
alter table public.review_decisions enable row level security;
create policy "reviewers read" on public.review_decisions for select to authenticated using ((select public.is_reviewer()));
create policy "reviewers write own" on public.review_decisions for insert to authenticated with check ((select public.is_reviewer()) and reviewer = (select auth.uid()));
create policy "reviewers update own" on public.review_decisions for update to authenticated using ((select public.is_reviewer()) and reviewer = (select auth.uid())) with check (reviewer = (select auth.uid()));
create policy "reviewers delete own" on public.review_decisions for delete to authenticated using ((select public.is_reviewer()) and reviewer = (select auth.uid()));
create index review_decisions_reviewer_idx on public.review_decisions(reviewer);

create table public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  page text check (char_length(page) <= 200),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
create policy "anyone can send feedback" on public.feedback for insert to anon, authenticated with check (user_id is null or user_id = (select auth.uid()));
create index feedback_user_id_idx on public.feedback(user_id);
