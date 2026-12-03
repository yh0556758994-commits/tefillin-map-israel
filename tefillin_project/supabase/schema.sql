-- Tefillin Map Israel: initial database schema
-- Run in Supabase SQL Editor. Enable PostGIS in the project if you later want geo-radius queries.
create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.stations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null,
  address text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  kind text not null default 'מרחב ציבורי',
  "hasTefillin" boolean not null default false,
  hours text not null default 'לא ידוע',
  notes text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected','needs_review')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  verified_at timestamptz,
  verified_by uuid references auth.users(id) on delete set null
);

create table if not exists public.station_reports (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations(id) on delete cascade,
  reporter_id uuid references auth.users(id) on delete set null,
  report_type text not null check (report_type in ('closed','no_tefillin','wrong_address','wrong_hours','duplicate','other')),
  details text not null default '',
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','moderator'))
);

alter table public.stations enable row level security;
alter table public.station_reports enable row level security;
alter table public.user_roles enable row level security;

create or replace function public.has_staff_role()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(select 1 from public.user_roles where user_id = auth.uid() and role in ('admin','moderator'));
$$;

-- Everyone can read approved locations only.
drop policy if exists "Public reads approved stations" on public.stations;
create policy "Public reads approved stations" on public.stations for select using (status = 'approved' or created_by = auth.uid() or public.has_staff_role());

-- Signed-in users may submit pending locations; they cannot self-approve.
drop policy if exists "Signed-in users submit stations" on public.stations;
create policy "Signed-in users submit stations" on public.stations for insert to authenticated
with check (created_by = auth.uid() and status = 'pending');

drop policy if exists "Owners update pending stations" on public.stations;
create policy "Owners update pending stations" on public.stations for update to authenticated
using (created_by = auth.uid() and status = 'pending')
with check (created_by = auth.uid() and status = 'pending');

drop policy if exists "Staff manage stations" on public.stations;
create policy "Staff manage stations" on public.stations for all to authenticated
using (public.has_staff_role()) with check (public.has_staff_role());

drop policy if exists "Signed-in users submit reports" on public.station_reports;
create policy "Signed-in users submit reports" on public.station_reports for insert to authenticated
with check (
  reporter_id = auth.uid()
  and exists (select 1 from public.stations s where s.id = station_id and s.status = 'approved')
);

drop policy if exists "Users read own reports and staff read all" on public.station_reports;
create policy "Users read own reports and staff read all" on public.station_reports for select to authenticated
using (reporter_id = auth.uid() or public.has_staff_role());

drop policy if exists "Staff manage reports" on public.station_reports;
create policy "Staff manage reports" on public.station_reports for update to authenticated
using (public.has_staff_role()) with check (public.has_staff_role());

drop policy if exists "Users read own role" on public.user_roles;
create policy "Users read own role" on public.user_roles for select to authenticated
using (user_id = auth.uid());

drop trigger if exists stations_set_updated_at on public.stations;
create trigger stations_set_updated_at
before update on public.stations
for each row execute function public.set_updated_at();

create index if not exists stations_status_city_idx on public.stations(status, city);
create index if not exists stations_created_at_idx on public.stations(created_at desc);
create index if not exists station_reports_status_idx on public.station_reports(status, created_at desc);
create index if not exists station_reports_station_id_idx on public.station_reports(station_id);

-- IMPORTANT: add the first admin manually after creating your user:
-- insert into public.user_roles(user_id, role) values ('AUTH-USER-UUID', 'admin');
