
create extension if not exists pgcrypto;

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  active boolean not null default false,
  timezone text not null default 'Asia/Jerusalem',
  created_at timestamptz not null default now()
);
create table public.counters (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  number int not null,
  label text not null,
  active boolean not null default true,
  unique (branch_id, number)
);
create table public.staff_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text not null check (role in ('admin','agent')),
  branch_id uuid references public.branches(id) on delete restrict,
  pin_hash text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.staff_sessions (
  token_hash text primary key,
  staff_id uuid not null references public.staff_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on public.staff_sessions(staff_id);
create table public.display_devices (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  kind text not null check (kind in ('kiosk','display')),
  name text not null,
  token text not null unique,
  active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.display_devices(branch_id);
create table public.daily_counters (
  branch_id uuid not null references public.branches(id) on delete cascade,
  day date not null,
  last_number int not null default 0,
  primary key (branch_id, day)
);
create table public.queue_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number int not null,
  branch_id uuid not null references public.branches(id) on delete restrict,
  day date not null,
  status text not null default 'WAITING' check (status in ('WAITING','CALLED','SERVING','COMPLETED','CANCELLED','NO_SHOW')),
  service_type text not null default 'regular' check (service_type in ('regular','noa')),
  language text not null default 'he',
  counter_id uuid references public.counters(id),
  customer_list_id uuid,
  kiosk_device_id uuid references public.display_devices(id),
  created_at timestamptz not null default now(),
  queued_at timestamptz not null default now(),
  called_at timestamptz,
  serving_at timestamptz,
  completed_at timestamptz,
  recall_count int not null default 0,
  unique (branch_id, day, ticket_number)
);
create index on public.queue_tickets(branch_id, day, status, queued_at);
create index on public.queue_tickets(counter_id);
create table public.queue_events (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.queue_tickets(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  event text not null,
  counter_id uuid references public.counters(id),
  staff_id uuid references public.staff_users(id),
  created_at timestamptz not null default now()
);
create index on public.queue_events(branch_id, id desc);
create index on public.queue_events(ticket_id);
create table public.customer_requests (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null unique references public.queue_tickets(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  short_code text not null,
  access_token text not null unique,
  noa_summary text,
  created_at timestamptz not null default now()
);
create index on public.customer_requests(branch_id, short_code);
create table public.customer_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.customer_requests(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  sku text,
  product_name text not null,
  quantity numeric not null check (quantity > 0),
  unit text not null default 'יח''',
  customer_note text,
  created_at timestamptz not null default now()
);
create index on public.customer_request_items(request_id);
create table public.system_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  staff_id uuid references public.staff_users(id) on delete set null,
  action text not null,
  branch_id uuid references public.branches(id) on delete set null,
  details jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_logs(created_at desc);
create index on public.audit_logs(action, created_at desc);

do $$ declare t text; begin
  foreach t in array array['branches','counters','staff_users','staff_sessions','display_devices','daily_counters','queue_tickets','queue_events','customer_requests','customer_request_items','system_settings','audit_logs'] loop
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;

-- Atomic ticket issue (per-branch daily counter)
create or replace function public.issue_ticket(_branch uuid, _service text, _lang text, _device uuid)
returns public.queue_tickets language plpgsql security definer set search_path = public as $$
declare _day date; _tz text; _n int; _t public.queue_tickets;
begin
  select timezone into _tz from branches where id = _branch and active;
  if _tz is null then raise exception 'BRANCH_INACTIVE'; end if;
  _day := (now() at time zone _tz)::date;
  insert into daily_counters(branch_id, day, last_number) values (_branch, _day, 1)
  on conflict (branch_id, day) do update set last_number = daily_counters.last_number + 1
  returning last_number into _n;
  insert into queue_tickets(ticket_number, branch_id, day, service_type, language, kiosk_device_id)
  values (_n, _branch, _day, _service, _lang, _device) returning * into _t;
  insert into queue_events(ticket_id, branch_id, event) values (_t.id, _branch, 'CREATED');
  return _t;
end $$;

-- Atomic call-next: one active ticket per counter, skip-locked selection
create or replace function public.call_next(_counter uuid, _staff uuid)
returns public.queue_tickets language plpgsql security definer set search_path = public as $$
declare _branch uuid; _tz text; _t public.queue_tickets;
begin
  select c.branch_id, b.timezone into _branch, _tz from counters c join branches b on b.id = c.branch_id where c.id = _counter and c.active;
  if _branch is null then raise exception 'COUNTER_NOT_FOUND'; end if;
  perform pg_advisory_xact_lock(hashtext(_counter::text));
  if exists (select 1 from queue_tickets where counter_id = _counter and status in ('CALLED','SERVING')) then
    raise exception 'COUNTER_BUSY';
  end if;
  select * into _t from queue_tickets
   where branch_id = _branch and day = (now() at time zone _tz)::date and status = 'WAITING'
   order by queued_at, ticket_number limit 1 for update skip locked;
  if _t.id is null then return null; end if;
  update queue_tickets set status='CALLED', counter_id=_counter, called_at=now() where id=_t.id returning * into _t;
  insert into queue_events(ticket_id, branch_id, event, counter_id, staff_id) values (_t.id, _branch, 'CALLED', _counter, _staff);
  return _t;
end $$;

revoke execute on function public.issue_ticket(uuid,text,text,uuid) from public, anon, authenticated;
revoke execute on function public.call_next(uuid,uuid) from public, anon, authenticated;
grant execute on function public.issue_ticket(uuid,text,text,uuid) to service_role;
grant execute on function public.call_next(uuid,uuid) to service_role;

insert into public.branches(code, name, active) values ('student','התלמיד 6', true), ('harash','החרש 10', false);
insert into public.counters(branch_id, number, label)
select id, n, 'דלפק ' || n from public.branches, generate_series(1,3) n;
insert into public.system_settings(key, value) values
 ('catalog_source', '{"spreadsheetUrl":"","catalogRange":"","coverageRange":"","columns":{"sku":"","name":"","unit":"","aliases":""}}'::jsonb),
 ('reset_policy', '{"mode":"daily","timezone":"Asia/Jerusalem"}'::jsonb),
 ('retention', '{"customerRequestsDays":30}'::jsonb);
