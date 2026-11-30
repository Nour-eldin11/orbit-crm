-- Run in a Supabase SQL editor. Contact edits are made only through the server RPC.
-- The CRM sample IDs are stable text keys; real customer accounts can be linked
-- to a record after their email address is confirmed.
create extension if not exists pgcrypto;
create table if not exists public.customer_contact_records (
  id text primary key,
  email text not null,
  phone text not null,
  account_user_id uuid unique references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint valid_customer_email check (length(email) <= 254 and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  constraint valid_customer_phone check (length(phone) between 7 and 30)
);

create table if not exists public.customer_contact_changes (
  id uuid primary key default gen_random_uuid(),
  customer_id text not null references public.customer_contact_records(id),
  field text not null check (field in ('email','phone')),
  old_value text not null,
  new_value text not null,
  changed_by text not null,
  changed_at timestamptz not null default now(),
  email_status text not null default 'pending' check (email_status in ('pending','sent','failed'))
);
create index if not exists customer_contact_changes_customer_time_idx
  on public.customer_contact_changes(customer_id,changed_at desc);
alter table public.customer_contact_records enable row level security;
alter table public.customer_contact_changes enable row level security;
-- No direct browser writes or reads. The server uses its private service role.

create or replace function public.change_customer_contact(
  target_id text, next_email text, next_phone text, actor_email text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare previous public.customer_contact_records%rowtype;
declare changes jsonb := '[]'::jsonb;
declare event_id uuid;
declare event_time timestamptz;
begin
  select * into previous from public.customer_contact_records where id=target_id for update;
  if not found then raise exception 'Customer contact record not found'; end if;
  next_email := lower(trim(next_email));
  next_phone := trim(next_phone);
  if next_email is null or next_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or length(next_email)>254 or next_phone is null or length(next_phone) not between 7 and 30
    or next_phone !~ '^\+?[0-9 ()-]+$' or length(trim(actor_email))=0 then
    raise exception 'Invalid contact update';
  end if;
  if previous.email is distinct from next_email then
    insert into public.customer_contact_changes(customer_id,field,old_value,new_value,changed_by)
      values(target_id,'email',previous.email,next_email,actor_email)
      returning id,changed_at into event_id,event_time;
    changes := changes || jsonb_build_array(jsonb_build_object('id',event_id,'field','email','old_value',previous.email,'new_value',next_email,'changed_by',actor_email,'changed_at',event_time));
  end if;
  if previous.phone is distinct from next_phone then
    insert into public.customer_contact_changes(customer_id,field,old_value,new_value,changed_by)
      values(target_id,'phone',previous.phone,next_phone,actor_email)
      returning id,changed_at into event_id,event_time;
    changes := changes || jsonb_build_array(jsonb_build_object('id',event_id,'field','phone','old_value',previous.phone,'new_value',next_phone,'changed_by',actor_email,'changed_at',event_time));
  end if;
  perform set_config('orbit.audit_write','on',true);
  update public.customer_contact_records set email=next_email,phone=next_phone,updated_at=now() where id=target_id;
  return jsonb_build_object('email',next_email,'phone',next_phone,'previous_email',previous.email,'changes',changes);
end $$;
revoke all on function public.change_customer_contact(text,text,text,text) from public, anon, authenticated;
grant execute on function public.change_customer_contact(text,text,text,text) to service_role;

-- Block updates to permanent identity fields even when called by the service role.
create or replace function public.guard_customer_contact_record() returns trigger
language plpgsql set search_path = '' as $$ begin
  if new.id is distinct from old.id then raise exception 'Customer ID cannot change'; end if;
  if (new.email is distinct from old.email or new.phone is distinct from old.phone)
     and current_setting('orbit.audit_write',true) is distinct from 'on' then
    raise exception 'Contact edits must create an audit event';
  end if;
  return new;
end $$;
drop trigger if exists customer_contact_id_immutable on public.customer_contact_records;
create trigger customer_contact_id_immutable before update on public.customer_contact_records
for each row execute function public.guard_customer_contact_record();

