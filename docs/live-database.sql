-- Orbit CRM live schema. Run once in Supabase SQL Editor on a new project.
-- Demo records are deliberately not seeded into live workspaces.
create extension if not exists pgcrypto;

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 100),
  created_at timestamptz not null default now()
);
create table if not exists public.workspace_memberships (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id,user_id)
);
create index if not exists membership_user_idx on public.workspace_memberships(user_id);

create or replace function public.can_manage_workspace(wid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.workspace_memberships m
    where m.workspace_id=wid and m.user_id=(select auth.uid())
      and m.role in ('owner','admin','member'));
$$;
revoke all on function public.can_manage_workspace(uuid) from public;
grant execute on function public.can_manage_workspace(uuid) to authenticated;
create or replace function public.can_admin_workspace(wid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.workspace_memberships m
    where m.workspace_id=wid and m.user_id=(select auth.uid()) and m.role in ('owner','admin'));
$$;
revoke all on function public.can_admin_workspace(uuid) from public;
grant execute on function public.can_admin_workspace(uuid) to authenticated;

create sequence if not exists public.orbit_customer_number;
grant usage on sequence public.orbit_customer_number to authenticated;
create table if not exists public.crm_customers (
  id uuid primary key default gen_random_uuid(),
  customer_id text not null unique default ('ORB-C-' || lpad(nextval('public.orbit_customer_number')::text,6,'0')),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  account_user_id uuid unique references auth.users(id) on delete set null,
  name text not null check (length(trim(name)) between 2 and 120),
  company text not null check (length(trim(company)) between 2 and 120),
  email text not null check (length(email) <= 254),
  phone text not null default '',
  status text not null default 'Prospect' check (status in ('Active','Prospect','Inactive')),
  industry text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crm_customers_workspace_idx on public.crm_customers(workspace_id);
create table if not exists public.crm_deals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid not null references public.crm_customers(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  value numeric(14,2) not null check (value >= 0),
  currency text not null default 'USD',
  stage text not null default 'Lead' check (stage in ('Lead','Contacted','Proposal','Negotiation','Won','Lost')),
  close_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crm_deals_workspace_idx on public.crm_deals(workspace_id,close_date);
create table if not exists public.crm_tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid references public.crm_customers(id) on delete set null,
  title text not null check (length(trim(title)) between 2 and 160),
  priority text not null default 'Medium' check (priority in ('Low','Medium','High')),
  status text not null default 'To do' check (status in ('To do','In progress','Completed')),
  due_date date,
  created_at timestamptz not null default now()
);
create index if not exists crm_tasks_workspace_idx on public.crm_tasks(workspace_id,due_date);
create table if not exists public.crm_activities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid not null references public.crm_customers(id) on delete cascade,
  title text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.crm_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid not null references public.crm_customers(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.crm_contact_changes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid not null references public.crm_customers(id) on delete cascade,
  field text not null check (field in ('email','phone')),
  old_value text not null,
  new_value text not null,
  changed_by uuid references auth.users(id),
  changed_by_email text not null,
  changed_at timestamptz not null default now(),
  email_status text not null default 'pending' check (email_status in ('pending','sent','failed'))
);
create index if not exists contact_changes_customer_idx on public.crm_contact_changes(customer_id,changed_at desc);
create table if not exists public.crm_notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid not null references public.crm_customers(id) on delete cascade,
  change_id uuid references public.crm_contact_changes(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.crm_subscriptions (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  plan text not null default 'Starter' check (plan in ('Starter','Pro','Business')),
  status text not null default 'active' check (status in ('active','cancelled')),
  updated_at timestamptz not null default now()
);

-- A workspace can only be created by its signed-in owner.
create or replace function public.create_orbit_workspace(workspace_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare wid uuid;
begin
  if (select auth.uid()) is null or length(trim(workspace_name)) not between 2 and 100 then
    raise exception 'Invalid workspace';
  end if;
  insert into public.workspaces(name) values(trim(workspace_name)) returning id into wid;
  insert into public.workspace_memberships(workspace_id,user_id,role) values(wid,(select auth.uid()),'owner');
  insert into public.crm_subscriptions(workspace_id) values(wid);
  return wid;
end $$;
revoke all on function public.create_orbit_workspace(text) from public,anon;
grant execute on function public.create_orbit_workspace(text) to authenticated;

-- The record ID, owner, identity fields and membership are immutable after creation.
-- Only email and phone may be edited on a customer record, and edits are audited in one transaction.
create or replace function public.audit_customer_contact()
returns trigger language plpgsql security definer set search_path = '' as $$
declare actor text; change_id uuid;
begin
  if new.id is distinct from old.id or new.customer_id is distinct from old.customer_id
     or new.workspace_id is distinct from old.workspace_id
     or (new.account_user_id is distinct from old.account_user_id and current_setting('orbit.allow_link',true) is distinct from 'on')
     or new.name is distinct from old.name or new.company is distinct from old.company
     or new.status is distinct from old.status or new.industry is distinct from old.industry
     or new.created_at is distinct from old.created_at then
    raise exception 'Only email and phone may be edited';
  end if;
  if not public.can_admin_workspace(old.workspace_id) then raise exception 'Not authorized'; end if;
  actor:=coalesce((select email from auth.users where id=(select auth.uid())),'unknown');
  if new.email is distinct from old.email then
    insert into public.crm_contact_changes(workspace_id,customer_id,field,old_value,new_value,changed_by,changed_by_email)
    values(old.workspace_id,old.id,'email',old.email,new.email,(select auth.uid()),actor) returning id into change_id;
    insert into public.crm_notifications(workspace_id,customer_id,change_id,title,body)
    values(old.workspace_id,old.id,change_id,'Email changed','Previous: '||old.email||' · New: '||new.email||' · By: '||actor);
  end if;
  if new.phone is distinct from old.phone then
    insert into public.crm_contact_changes(workspace_id,customer_id,field,old_value,new_value,changed_by,changed_by_email)
    values(old.workspace_id,old.id,'phone',old.phone,new.phone,(select auth.uid()),actor) returning id into change_id;
    insert into public.crm_notifications(workspace_id,customer_id,change_id,title,body)
    values(old.workspace_id,old.id,change_id,'Phone changed','Previous: '||old.phone||' · New: '||new.phone||' · By: '||actor);
  end if;
  new.updated_at:=now();
  return new;
end $$;
drop trigger if exists audit_customer_contact on public.crm_customers;
create trigger audit_customer_contact before update on public.crm_customers
for each row execute function public.audit_customer_contact();

create or replace function public.link_orbit_customer(target_customer uuid,target_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare wid uuid; expected_email text;
begin
  select workspace_id,email into wid,expected_email from public.crm_customers where id=target_customer;
  if wid is null or not exists(select 1 from public.workspace_memberships m
    where m.workspace_id=wid and m.user_id=(select auth.uid()) and m.role in ('owner','admin')) then
    raise exception 'Not authorized';
  end if;
  if not exists(select 1 from auth.users u where u.id=target_user and lower(u.email)=lower(expected_email)) then
    raise exception 'Invited email does not match customer';
  end if;
  perform set_config('orbit.allow_link','on',true);
  update public.crm_customers set account_user_id=target_user where id=target_customer and account_user_id is null;
  if not found then raise exception 'Customer is already linked'; end if;
end $$;
revoke all on function public.link_orbit_customer(uuid,uuid) from public,anon;
grant execute on function public.link_orbit_customer(uuid,uuid) to authenticated;

create or replace function public.edit_orbit_customer_contact(target_customer uuid,next_email text,next_phone text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare previous public.crm_customers%rowtype; started timestamptz; result jsonb;
begin
  started:=now();
  select * into previous from public.crm_customers where id=target_customer for update;
  if not found or not public.can_admin_workspace(previous.workspace_id) then raise exception 'Not authorized'; end if;
  next_email:=lower(trim(next_email));next_phone:=trim(next_phone);
  if next_email is null or next_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or length(next_email)>254 or next_phone is null or length(next_phone)>30 then
    raise exception 'Invalid contact information';
  end if;
  update public.crm_customers set email=next_email,phone=next_phone where id=target_customer;
  select coalesce(jsonb_agg(to_jsonb(c)),'[]'::jsonb) into result
    from public.crm_contact_changes c where c.customer_id=target_customer and c.changed_at>=started;
  return jsonb_build_object('old_email',previous.email,'changes',result);
end $$;
revoke all on function public.edit_orbit_customer_contact(uuid,text,text) from public,anon;
grant execute on function public.edit_orbit_customer_contact(uuid,text,text) to authenticated;

create or replace function public.mark_orbit_notification_read(notification_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.crm_notifications n set read_at=now()
  where n.id=notification_id and exists(select 1 from public.crm_customers c
    where c.id=n.customer_id and c.account_user_id=(select auth.uid()));
  if not found then raise exception 'Notification not found'; end if;
end $$;
revoke all on function public.mark_orbit_notification_read(uuid) from public,anon;
grant execute on function public.mark_orbit_notification_read(uuid) to authenticated;

-- A deal/task/note must reference a customer inside the same workspace.
create or replace function public.guard_orbit_relation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.customer_id is not null and not exists
    (select 1 from public.crm_customers c where c.id=new.customer_id and c.workspace_id=new.workspace_id) then
    raise exception 'Customer belongs to another workspace';
  end if;
  if tg_op='UPDATE' and new.workspace_id is distinct from old.workspace_id then
    raise exception 'Workspace cannot change';
  end if;
  return new;
end $$;
do $$ declare tab text; begin
  foreach tab in array array['crm_deals','crm_tasks','crm_activities','crm_notes'] loop
    execute format('drop trigger if exists guard_orbit_relation on public.%I',tab);
    execute format('create trigger guard_orbit_relation before insert or update on public.%I for each row execute function public.guard_orbit_relation()',tab);
  end loop;
end $$;

do $$ declare tab text; begin
  foreach tab in array array['workspaces','workspace_memberships','crm_customers','crm_deals','crm_tasks','crm_activities','crm_notes','crm_contact_changes','crm_notifications','crm_subscriptions'] loop
    execute format('alter table public.%I enable row level security',tab);
  end loop;
end $$;
create policy "membership own read" on public.workspace_memberships for select to authenticated using (user_id=(select auth.uid()));
create policy "workspace member read" on public.workspaces for select to authenticated using (public.can_manage_workspace(id));
create policy "customer member read" on public.crm_customers for select to authenticated using (public.can_manage_workspace(workspace_id) or account_user_id=(select auth.uid()));
create policy "customer member insert" on public.crm_customers for insert to authenticated with check (public.can_manage_workspace(workspace_id) and account_user_id is null);
create policy "customer admin update" on public.crm_customers for update to authenticated using (public.can_admin_workspace(workspace_id)) with check (public.can_admin_workspace(workspace_id));
create policy "deal scope read" on public.crm_deals for select to authenticated using (public.can_manage_workspace(workspace_id) or exists(select 1 from public.crm_customers c where c.id=crm_deals.customer_id and c.account_user_id=(select auth.uid())));
create policy "deal member insert" on public.crm_deals for insert to authenticated with check (public.can_manage_workspace(workspace_id));
create policy "deal member update" on public.crm_deals for update to authenticated using (public.can_manage_workspace(workspace_id)) with check (public.can_manage_workspace(workspace_id));
create policy "deal member delete" on public.crm_deals for delete to authenticated using (public.can_manage_workspace(workspace_id));
create policy "task member all" on public.crm_tasks for all to authenticated using (public.can_manage_workspace(workspace_id)) with check (public.can_manage_workspace(workspace_id));
create policy "activity scope read" on public.crm_activities for select to authenticated using (public.can_manage_workspace(workspace_id) or exists(select 1 from public.crm_customers c where c.id=crm_activities.customer_id and c.account_user_id=(select auth.uid())));
create policy "activity member insert" on public.crm_activities for insert to authenticated with check (public.can_manage_workspace(workspace_id));
create policy "note member all" on public.crm_notes for all to authenticated using (public.can_manage_workspace(workspace_id)) with check (public.can_manage_workspace(workspace_id));
create policy "change scope read" on public.crm_contact_changes for select to authenticated using (public.can_manage_workspace(workspace_id) or exists(select 1 from public.crm_customers c where c.id=crm_contact_changes.customer_id and c.account_user_id=(select auth.uid())));
create policy "notification scope read" on public.crm_notifications for select to authenticated using (public.can_manage_workspace(workspace_id) or exists(select 1 from public.crm_customers c where c.id=crm_notifications.customer_id and c.account_user_id=(select auth.uid())));
create policy "subscription member read" on public.crm_subscriptions for select to authenticated using (public.can_manage_workspace(workspace_id));
create policy "subscription owner update" on public.crm_subscriptions for update to authenticated
  using (exists(select 1 from public.workspace_memberships m where m.workspace_id=crm_subscriptions.workspace_id and m.user_id=(select auth.uid()) and m.role='owner'))
  with check (exists(select 1 from public.workspace_memberships m where m.workspace_id=crm_subscriptions.workspace_id and m.user_id=(select auth.uid()) and m.role='owner'));

-- No client-side INSERT/UPDATE permissions on audit events or notifications.
-- Only the contact trigger may create these rows.
revoke all on public.workspaces,public.workspace_memberships,public.crm_customers,
  public.crm_deals,public.crm_tasks,public.crm_activities,public.crm_notes,
  public.crm_contact_changes,public.crm_notifications,public.crm_subscriptions
  from public,anon,authenticated;
grant select on public.workspaces,public.workspace_memberships,public.crm_customers,
  public.crm_deals,public.crm_tasks,public.crm_activities,public.crm_notes,
  public.crm_contact_changes,public.crm_notifications,public.crm_subscriptions to authenticated;
grant insert (workspace_id,name,company,email,phone,status,industry) on public.crm_customers to authenticated;
grant update (email,phone,updated_at,account_user_id) on public.crm_customers to authenticated;
grant insert,update,delete on public.crm_deals,public.crm_tasks,public.crm_notes to authenticated;
grant insert on public.crm_activities to authenticated;
grant update (plan,updated_at) on public.crm_subscriptions to authenticated;
