create type public.app_role as enum ('investor', 'admin');
create type public.kyc_status as enum ('pending_review', 'verified');
create type public.pool_status as enum ('draft', 'open', 'closed');
create type public.request_status as enum ('pending', 'approved', 'rejected');

create table public.app_settings (
  id boolean primary key default true check (id),
  admin_email text not null
);

-- Replace this email before creating the first administrator account.
insert into public.app_settings (id, admin_email)
values (true, 'admin@example.com');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default 'Investor',
  role public.app_role not null default 'investor',
  kyc_status public.kyc_status not null default 'pending_review',
  created_at timestamptz not null default now()
);

create table public.pools (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 140),
  description text not null check (char_length(description) between 10 and 1200),
  target_amount numeric(14, 2) not null check (target_amount > 0),
  raised_amount numeric(14, 2) not null default 0 check (raised_amount >= 0),
  return_rate text not null check (char_length(return_rate) between 3 and 60),
  term_months integer not null check (term_months between 1 and 120),
  risk_level text not null check (risk_level in ('low', 'medium', 'high')),
  status public.pool_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.investment_requests (
  id uuid primary key default gen_random_uuid(),
  pool_id uuid not null references public.pools (id) on delete restrict,
  investor_id uuid not null references public.profiles (id) on delete restrict,
  amount numeric(14, 2) not null check (amount >= 100),
  status public.request_status not null default 'pending',
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  constraint review_fields_match_status check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status in ('approved', 'rejected') and reviewed_by is not null and reviewed_at is not null)
  )
);

create index investment_requests_investor_idx on public.investment_requests (investor_id, created_at desc);
create index investment_requests_status_idx on public.investment_requests (status, created_at desc);
create index pools_status_idx on public.pools (status, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger pools_set_updated_at
before update on public.pools
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  configured_admin_email text;
begin
  select admin_email into configured_admin_email from public.app_settings where id = true;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Investor'),
    case when lower(new.email) = lower(configured_admin_email) then 'admin'::public.app_role else 'investor'::public.app_role end
  );
  return new;
end;
$$;

create trigger auth_user_profile
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.review_investment_request(
  p_request_id uuid,
  p_decision public.request_status
)
returns public.investment_requests
language plpgsql
security definer set search_path = public
as $$
declare
  request_row public.investment_requests;
  reviewed_row public.investment_requests;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can review investment requests';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;

  select * into request_row
  from public.investment_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Investment request not found';
  end if;

  if request_row.status <> 'pending' then
    raise exception 'Investment request has already been reviewed';
  end if;

  if p_decision = 'approved' then
    update public.pools
    set raised_amount = raised_amount + request_row.amount
    where id = request_row.pool_id
      and status = 'open'
      and raised_amount + request_row.amount <= target_amount;

    if not found then
      raise exception 'Pool is closed or does not have enough remaining capacity';
    end if;
  end if;

  update public.investment_requests
  set status = p_decision,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = request_row.id
  returning * into reviewed_row;

  return reviewed_row;
end;
$$;

alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.pools enable row level security;
alter table public.investment_requests enable row level security;

create policy "profiles are visible to owner or admin"
on public.profiles for select to authenticated
using (id = auth.uid() or public.is_admin());

create policy "pools are visible to authenticated users"
on public.pools for select to authenticated
using (true);

create policy "admins manage pools"
on public.pools for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "investors read own requests and admins read all"
on public.investment_requests for select to authenticated
using (investor_id = auth.uid() or public.is_admin());

create policy "investors create their own pending requests"
on public.investment_requests for insert to authenticated
with check (investor_id = auth.uid() and status = 'pending');

grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.pools, public.investment_requests to authenticated;
grant insert on public.investment_requests to authenticated;
grant insert, update, delete on public.pools to authenticated;
grant execute on function public.review_investment_request(uuid, public.request_status) to authenticated;
