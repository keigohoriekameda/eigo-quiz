-- Apply once to a fresh, dedicated Supabase project before creating users.
begin;

do $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'The Pre pilot requires a new Supabase project with no Auth users';
  end if;
end;
$$;

create table public.eigo_pre_environment (
  pilot text primary key check (pilot = 'pre-first40')
);
insert into public.eigo_pre_environment (pilot) values ('pre-first40');

-- Minimal Skyline table contract for the synthetic pilot accounts.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  login_id text not null unique,
  display_name text not null,
  user_type text not null,
  is_active boolean not null default true
);

create table public.products (
  product_code text primary key,
  name text not null,
  is_active boolean not null default true
);

create table public.user_product_access (
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id text not null references public.products(product_code) on delete cascade,
  is_active boolean not null default true,
  expires_at timestamptz,
  primary key (user_id, product_id)
);

create table public.admin_users (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  is_active boolean not null default true
);

alter table public.eigo_pre_environment enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.user_product_access enable row level security;
alter table public.admin_users enable row level security;

revoke all on public.eigo_pre_environment, public.profiles, public.products,
  public.user_product_access, public.admin_users from public, anon, authenticated, service_role;
grant select on public.eigo_pre_environment, public.profiles, public.products,
  public.user_product_access, public.admin_users to service_role;



create table public.eigo_pre_approvals (
  curriculum_commit text not null check (curriculum_commit ~ '^[0-9a-f]{40}$'),
  unit_key text not null check (unit_key in ('1-1', '1-2')),
  approved_by uuid not null,
  approved_name text not null,
  approved_at timestamptz not null,
  primary key (curriculum_commit, unit_key)
);

create table public.eigo_pre_progress (
  curriculum_commit text not null check (curriculum_commit ~ '^[0-9a-f]{40}$'),
  learner_id uuid not null references public.profiles(id) on delete cascade,
  unit_key text not null check (unit_key in ('1-1', '1-2')),
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  revision integer not null check (revision >= 1),
  primary key (curriculum_commit, learner_id, unit_key)
);

create table public.eigo_pre_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('teacher', 'student')),
  expires_at timestamptz not null
);

create index eigo_pre_progress_learner_idx on public.eigo_pre_progress (learner_id);
create index eigo_pre_sessions_user_idx on public.eigo_pre_sessions (user_id);
create index eigo_pre_sessions_expiry_idx on public.eigo_pre_sessions (expires_at);

alter table public.eigo_pre_approvals enable row level security;
alter table public.eigo_pre_progress enable row level security;
alter table public.eigo_pre_sessions enable row level security;

revoke all on public.eigo_pre_approvals, public.eigo_pre_progress, public.eigo_pre_sessions
  from public, anon, authenticated, service_role;
grant select, insert on public.eigo_pre_approvals to service_role;
grant select, insert, update on public.eigo_pre_progress to service_role;
grant select, insert, delete on public.eigo_pre_sessions to service_role;

commit;
