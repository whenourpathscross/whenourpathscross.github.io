-- CrossPaths plans: one person creates a plan, anyone holding its link can answer without an account.
-- The three tables have no policies on purpose: the browser can only reach them through the functions below.
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  title text not null check (char_length(title) between 1 and 120),
  note text not null default '' check (char_length(note) <= 500),
  kind text not null default 'group' check (kind in ('group', 'casual')),
  host_name text not null check (char_length(host_name) between 1 and 60),
  status text not null default 'open' check (status in ('open', 'confirmed', 'cancelled')),
  final uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index plans_owner_idx on public.plans (owner_id);

create table public.plan_options (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  kind text not null check (kind in ('activity', 'time', 'place')),
  label text not null default '' check (char_length(label) <= 120),
  starts_at timestamptz,
  ends_at timestamptz,
  cost numeric(8,2) check (cost >= 0),
  benefit text check (char_length(benefit) <= 40),              -- which benefit lowers the price, if any
  cost_after numeric(8,2) check (cost_after between 0 and cost), -- the price for someone who has it
  area text check (area in ('Central', 'North', 'North-East', 'East', 'West')),
  activity_id text check (char_length(activity_id) <= 60),
  suggested_by text check (char_length(suggested_by) <= 60),
  pos bigint generated always as identity, -- keeps options in the order they were added
  created_at timestamptz not null default now(),
  check (kind <> 'time' or (starts_at is not null and ends_at > starts_at)),
  check (kind = 'time' or label <> '')
);
create index plan_options_plan_idx on public.plan_options (plan_id);

create table public.plan_replies (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  guest_key uuid,
  name text not null check (char_length(name) between 1 and 60),
  answer text not null check (answer in ('going', 'maybe', 'no')),
  votes uuid[] not null default '{}',
  budget numeric(8,2) check (budget >= 0),
  benefits text[] not null default '{}' check (char_length(array_to_string(benefits, ',')) <= 200),
  area text check (area in ('Central', 'North', 'North-East', 'East', 'West')),
  updated_at timestamptz not null default now(),
  check (user_id is not null or guest_key is not null)
);
create unique index plan_replies_user_idx on public.plan_replies (plan_id, user_id) where user_id is not null;
create unique index plan_replies_guest_idx on public.plan_replies (plan_id, guest_key) where user_id is null;
create index plan_replies_by_user_idx on public.plan_replies (user_id);

alter table public.plans enable row level security;
alter table public.plan_options enable row level security;
alter table public.plan_replies enable row level security;
revoke all on public.plans, public.plan_options, public.plan_replies from anon, authenticated;

-- which reply is the caller's: their account if signed in, otherwise the secret key kept in their browser
create function private.my_reply(p_plan uuid, p_key uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.id from public.plan_replies r
  where r.plan_id = p_plan
    and (r.user_id = (select auth.uid()) or (r.user_id is null and r.guest_key = p_key))
  order by r.user_id nulls last limit 1
$$;

-- what one person would pay for one option: the lower price only if they said they have the benefit
create function private.pays(p_cost numeric, p_after numeric, p_benefit text, p_has text[]) returns numeric
language sql immutable set search_path = '' as $$
  select case when p_benefit = any (p_has) then coalesce(p_after, p_cost) else p_cost end
$$;

-- everything a page may show. Budgets and benefits never leave the database next to a name, only as totals per option.
create function private.plan_json(p_plan uuid, p_key uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'token', p.token, 'title', p.title, 'note', p.note, 'kind', p.kind, 'host', p.host_name,
    'status', p.status, 'final', p.final, 'created_at', p.created_at, 'is_owner', p.owner_id = (select auth.uid()),
    'options', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'kind', o.kind, 'label', o.label, 'starts_at', o.starts_at, 'ends_at', o.ends_at,
        'cost', o.cost, 'area', o.area, 'activity_id', o.activity_id, 'suggested_by', o.suggested_by,
        'benefit', o.benefit,
        'over', (select count(*) from public.plan_replies r where r.plan_id = p.id and r.answer <> 'no' and r.budget < private.pays(o.cost, o.cost_after, o.benefit, r.benefits)),
        -- the average for the friends coming, to break ties. The host isn't asked, so they don't count
        'pays', (select round(avg(private.pays(o.cost, o.cost_after, o.benefit, r.benefits)), 2) from public.plan_replies r where r.plan_id = p.id and r.answer <> 'no' and r.user_id is distinct from p.owner_id),
        'near', (select count(*) from public.plan_replies r where r.plan_id = p.id and r.answer <> 'no' and r.area = o.area)
      ) order by o.starts_at nulls first, o.pos) from public.plan_options o where o.plan_id = p.id), '[]'),
    'replies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', r.name, 'answer', r.answer, 'votes', r.votes, 'updated_at', r.updated_at,
        'host', r.user_id is not distinct from p.owner_id, 'me', r.id is not distinct from private.my_reply(p.id, p_key)
      ) order by r.updated_at) from public.plan_replies r where r.plan_id = p.id), '[]'),
    'mine', (select jsonb_build_object('budget', r.budget, 'area', r.area, 'benefits', r.benefits) from public.plan_replies r where r.id = private.my_reply(p.id, p_key))
  ) from public.plans p where p.id = p_plan
$$;

create function public.create_plan(p_title text, p_note text, p_kind text, p_options jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text; n int := jsonb_array_length(p_options);
begin
  if (select auth.uid()) is null then raise exception 'Sign in to create a plan.'; end if;
  if n is null or n not between 1 and 15 then raise exception 'Add at least one option.'; end if;
  if (select count(*) from public.plans where owner_id = (select auth.uid())) >= 100 then raise exception 'You have 100 plans already. Remove an old one first.'; end if;
  select display_name into v_name from public.profiles where id = (select auth.uid());
  v_name := coalesce(nullif(trim(v_name), ''), 'A friend');
  insert into public.plans (title, note, kind, host_name)
    values (trim(p_title), coalesce(trim(p_note), ''), p_kind, v_name) returning id into v_id;
  insert into public.plan_options (plan_id, kind, label, starts_at, ends_at, cost, benefit, cost_after, area, activity_id)
    select v_id, o.kind, coalesce(trim(o.label), ''), o.starts_at, o.ends_at, o.cost, o.benefit, o.cost_after, o.area, o.activity_id
    from jsonb_to_recordset(p_options) as o(kind text, label text, starts_at timestamptz, ends_at timestamptz, cost numeric, benefit text, cost_after numeric, area text, activity_id text);
  -- the host is happy with everything they offered
  insert into public.plan_replies (plan_id, user_id, name, answer, votes)
    select v_id, (select auth.uid()), v_name, 'going', array_agg(id) from public.plan_options where plan_id = v_id;
  return private.plan_json(v_id, null);
end $$;

create function public.get_plan(p_token text, p_key uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.plan_json(p.id, p_key) from public.plans p where p.token = p_token
$$;

create function public.my_plans() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.plan_json(p.id, null) order by p.created_at desc), '[]')
  from public.plans p
  where (select auth.uid()) is not null
    and (p.owner_id = (select auth.uid()) or exists (select 1 from public.plan_replies r where r.plan_id = p.id and r.user_id = (select auth.uid())))
$$;

create function public.answer_plan(p_token text, p_key uuid, p_name text, p_answer text, p_votes uuid[], p_budget numeric default null, p_area text default null, p_benefits text[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_plan public.plans; v_reply uuid; v_votes uuid[]; v_uid uuid := (select auth.uid());
begin
  select * into v_plan from public.plans where token = p_token for update; -- one answer at a time, so the limit below holds
  if v_plan.id is null then raise exception 'This invitation no longer exists.'; end if;
  if v_plan.status = 'cancelled' then raise exception 'This plan was cancelled.'; end if;
  if v_uid is null and p_key is null then raise exception 'Something is missing. Please reopen the link.'; end if;
  select coalesce(array_agg(o.id), '{}') into v_votes from public.plan_options o where o.plan_id = v_plan.id and o.id = any (p_votes);
  v_reply := private.my_reply(v_plan.id, p_key);
  if v_reply is null then
    if (select count(*) from public.plan_replies where plan_id = v_plan.id) >= 40 then raise exception 'This plan is full.'; end if;
    insert into public.plan_replies (plan_id, user_id, guest_key, name, answer, votes, budget, area, benefits)
      values (v_plan.id, v_uid, p_key, trim(p_name), p_answer, v_votes, p_budget, p_area, coalesce(p_benefits, '{}'));
  else
    update public.plan_replies set user_id = coalesce(user_id, v_uid), name = trim(p_name), answer = p_answer, votes = v_votes,
      budget = p_budget, area = p_area, benefits = coalesce(p_benefits, '{}'), updated_at = now() where id = v_reply;
  end if;
  return private.plan_json(v_plan.id, p_key);
end $$;

create function public.suggest_option(p_token text, p_key uuid, p_name text, p_kind text, p_label text default '', p_starts timestamptz default null, p_ends timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_plan public.plans;
begin
  select * into v_plan from public.plans where token = p_token for update;
  if v_plan.id is null then raise exception 'This invitation no longer exists.'; end if;
  if v_plan.status <> 'open' then raise exception 'This plan is already settled.'; end if;
  if (select count(*) from public.plan_options where plan_id = v_plan.id) >= 25 then raise exception 'This plan has enough options already.'; end if;
  insert into public.plan_options (plan_id, kind, label, starts_at, ends_at, suggested_by)
    values (v_plan.id, p_kind, coalesce(trim(p_label), ''), p_starts, p_ends, trim(p_name));
  return private.plan_json(v_plan.id, p_key);
end $$;

-- host only: confirm with the chosen options, reopen, cancel, or remove
create function public.settle_plan(p_plan uuid, p_status text, p_final uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_final uuid[];
begin
  if not exists (select 1 from public.plans where id = p_plan and owner_id = (select auth.uid())) then raise exception 'Only the host can do that.'; end if;
  if p_status = 'remove' then delete from public.plans where id = p_plan; return null; end if;
  select coalesce(array_agg(id), '{}') into v_final from public.plan_options where plan_id = p_plan and id = any (p_final);
  if p_status = 'confirmed' and (
    not exists (select 1 from public.plan_options where id = any (v_final) and kind = 'time')
    or exists (select 1 from public.plan_options where id = any (v_final) group by kind having count(*) > 1)
  ) then raise exception 'Pick one time to confirm.'; end if;
  update public.plans set status = p_status, final = case when p_status = 'confirmed' then v_final else '{}' end where id = p_plan;
  return private.plan_json(p_plan, null);
end $$;

revoke all on function private.my_reply(uuid, uuid), private.plan_json(uuid, uuid), private.pays(numeric, numeric, text, text[]) from public, anon, authenticated;
revoke all on function public.create_plan(text, text, text, jsonb), public.my_plans(), public.settle_plan(uuid, text, uuid[]) from public, anon;
grant execute on function public.create_plan(text, text, text, jsonb), public.my_plans(), public.settle_plan(uuid, text, uuid[]) to authenticated;
revoke all on function public.get_plan(text, uuid), public.answer_plan(text, uuid, text, text, uuid[], numeric, text, text[]), public.suggest_option(text, uuid, text, text, text, timestamptz, timestamptz) from public;
grant execute on function public.get_plan(text, uuid), public.answer_plan(text, uuid, text, text, uuid[], numeric, text, text[]), public.suggest_option(text, uuid, text, text, text, timestamptz, timestamptz) to anon, authenticated;

-- memories can remember where you were and what kind of thing you did
alter table public.moments
  add column place text check (char_length(place) <= 120),
  add column category text check (char_length(category) <= 40);
