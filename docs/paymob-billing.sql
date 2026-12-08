-- Apply after docs/live-database.sql. Required before enabling ORBIT_BILLING_ENABLED.
create table if not exists public.orbit_checkout_orders (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email=lower(email) and length(email)<=254),
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  company text not null check (length(trim(company)) between 2 and 100),
  phone text not null check (length(trim(phone)) between 8 and 24),
  plan text not null check (plan in ('Starter','Pro','Business')),
  amount_cents integer not null check (
    (plan='Starter' and amount_cents=500000) or
    (plan='Pro' and amount_cents=800000) or
    (plan='Business' and amount_cents=1000000)
  ),
  currency text not null default 'EGP' check (currency='EGP'),
  paymob_order_id text unique,
  paymob_transaction_id text unique,
  status text not null default 'pending' check (status in ('pending','paid','active','failed')),
  workspace_id uuid references public.workspaces(id),
  renewal_workspace_id uuid references public.workspaces(id),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists orbit_checkout_email_idx on public.orbit_checkout_orders(email,created_at desc);
alter table public.orbit_checkout_orders enable row level security;
revoke all on public.orbit_checkout_orders from public,anon,authenticated;

-- Close the previous self-service paths once billing is enabled. The server
-- creates workspaces only after a verified Paymob transaction.
revoke execute on function public.create_orbit_workspace(text) from authenticated;
revoke update (plan,updated_at) on public.crm_subscriptions from authenticated;
drop policy if exists "subscription owner update" on public.crm_subscriptions;

create or replace function public.orbit_account_for_email(target_email text)
returns uuid language sql stable security definer set search_path='' as $$
  select id from auth.users where lower(email)=lower(target_email) limit 1;
$$;
revoke all on function public.orbit_account_for_email(text) from public,anon,authenticated;
grant execute on function public.orbit_account_for_email(text) to service_role;

alter table public.crm_subscriptions
  add column if not exists amount_cents integer,
  add column if not exists currency text default 'EGP',
  add column if not exists paid_until timestamptz,
  add column if not exists paymob_transaction_id text;

create or replace function public.orbit_subscription_active(wid uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.crm_subscriptions s where s.workspace_id=wid
    and s.status='active' and (s.paid_until is null or s.paid_until>now()));
$$;
revoke all on function public.orbit_subscription_active(uuid) from public,anon;
grant execute on function public.orbit_subscription_active(uuid) to authenticated;

create or replace function public.can_manage_workspace(wid uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select public.orbit_subscription_active(wid) and exists(
    select 1 from public.workspace_memberships m where m.workspace_id=wid and m.user_id=(select auth.uid())
      and m.role in ('owner','admin','member'));
$$;
create or replace function public.can_admin_workspace(wid uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select public.orbit_subscription_active(wid) and exists(
    select 1 from public.workspace_memberships m where m.workspace_id=wid and m.user_id=(select auth.uid())
      and m.role in ('owner','admin'));
$$;

-- Customer identities also lose direct read access when their workspace expires.
drop policy if exists "customer member read" on public.crm_customers;
create policy "customer member read" on public.crm_customers for select to authenticated
  using (public.can_manage_workspace(workspace_id) or
    (account_user_id=(select auth.uid()) and public.orbit_subscription_active(workspace_id)));
drop policy if exists "deal scope read" on public.crm_deals;
create policy "deal scope read" on public.crm_deals for select to authenticated
  using (public.can_manage_workspace(workspace_id) or
    (public.orbit_subscription_active(workspace_id) and exists(select 1 from public.crm_customers c
      where c.id=crm_deals.customer_id and c.account_user_id=(select auth.uid()))));
drop policy if exists "activity scope read" on public.crm_activities;
create policy "activity scope read" on public.crm_activities for select to authenticated
  using (public.can_manage_workspace(workspace_id) or
    (public.orbit_subscription_active(workspace_id) and exists(select 1 from public.crm_customers c
      where c.id=crm_activities.customer_id and c.account_user_id=(select auth.uid()))));
drop policy if exists "change scope read" on public.crm_contact_changes;
create policy "change scope read" on public.crm_contact_changes for select to authenticated
  using (public.can_manage_workspace(workspace_id) or
    (public.orbit_subscription_active(workspace_id) and exists(select 1 from public.crm_customers c
      where c.id=crm_contact_changes.customer_id and c.account_user_id=(select auth.uid()))));
drop policy if exists "notification scope read" on public.crm_notifications;
create policy "notification scope read" on public.crm_notifications for select to authenticated
  using (public.can_manage_workspace(workspace_id) or
    (public.orbit_subscription_active(workspace_id) and exists(select 1 from public.crm_customers c
      where c.id=crm_notifications.customer_id and c.account_user_id=(select auth.uid()))));

-- Only a server with the service role can call these functions. The payment state
-- is compared and changed inside Postgres, preventing callback replay from creating
-- multiple workspaces or treating an unrelated order as paid.
create or replace function public.orbit_record_payment(order_uuid uuid, provider_order text,
  transaction_id text, settled_cents integer, settled_currency text)
returns boolean language plpgsql security definer set search_path='' as $$
declare purchase public.orbit_checkout_orders%rowtype;
begin
  if (select auth.role()) is distinct from 'service_role' then raise exception 'Forbidden'; end if;
  select * into purchase from public.orbit_checkout_orders where id=order_uuid for update;
  if not found or purchase.paymob_order_id is distinct from provider_order
    or purchase.amount_cents<>settled_cents or purchase.currency<>settled_currency then
    raise exception 'Payment does not match checkout order';
  end if;
  if purchase.status in ('paid','active') then
    if purchase.paymob_transaction_id is distinct from transaction_id then raise exception 'Different payment already recorded'; end if;
    return true;
  end if;
  if purchase.status<>'pending' then raise exception 'Order cannot be paid'; end if;
  update public.orbit_checkout_orders set status='paid',paymob_transaction_id=transaction_id,paid_at=now()
    where id=order_uuid;
  return true;
end $$;

create or replace function public.orbit_activate_purchase(order_uuid uuid, account_uuid uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare purchase public.orbit_checkout_orders%rowtype; wid uuid; account_email text;
begin
  if (select auth.role()) is distinct from 'service_role' then raise exception 'Forbidden'; end if;
  select * into purchase from public.orbit_checkout_orders where id=order_uuid for update;
  if not found or purchase.status not in ('paid','active') then raise exception 'Payment not recorded'; end if;
  if purchase.workspace_id is not null then return purchase.workspace_id; end if;
  select lower(email) into account_email from auth.users where id=account_uuid;
  if account_email is distinct from purchase.email then raise exception 'Account email mismatch'; end if;
  -- A second successful checkout for the same newly invited email extends its
  -- first workspace rather than creating an inaccessible duplicate workspace.
  if purchase.renewal_workspace_id is null then
    select m.workspace_id into wid from public.workspace_memberships m
      where m.user_id=account_uuid and m.role='owner' order by m.created_at limit 1;
    if wid is not null then
      purchase.renewal_workspace_id:=wid;
      update public.orbit_checkout_orders set renewal_workspace_id=wid where id=order_uuid;
    end if;
  end if;
  if purchase.renewal_workspace_id is not null then
    if not exists(select 1 from public.workspace_memberships m where m.workspace_id=purchase.renewal_workspace_id
      and m.user_id=account_uuid and m.role='owner') then raise exception 'Only the owner can renew'; end if;
    update public.crm_subscriptions set plan=purchase.plan,status='active',amount_cents=purchase.amount_cents,
      currency=purchase.currency,paid_until=greatest(coalesce(paid_until,now()),now())+interval '30 days',
      paymob_transaction_id=purchase.paymob_transaction_id,updated_at=now()
      where workspace_id=purchase.renewal_workspace_id;
    update public.orbit_checkout_orders set status='active',workspace_id=purchase.renewal_workspace_id where id=order_uuid;
    return purchase.renewal_workspace_id;
  end if;
  insert into public.workspaces(name) values(purchase.company) returning id into wid;
  insert into public.workspace_memberships(workspace_id,user_id,role) values(wid,account_uuid,'owner');
  insert into public.crm_subscriptions(workspace_id,plan,status,amount_cents,currency,paid_until,paymob_transaction_id)
    values(wid,purchase.plan,'active',purchase.amount_cents,purchase.currency,purchase.paid_at+interval '30 days',purchase.paymob_transaction_id);
  update public.orbit_checkout_orders set status='active',workspace_id=wid where id=order_uuid;
  return wid;
end $$;

create or replace function public.orbit_reverse_payment(provider_order text, transaction_id text)
returns boolean language plpgsql security definer set search_path='' as $$
declare purchase public.orbit_checkout_orders%rowtype;
begin
  if (select auth.role()) is distinct from 'service_role' then raise exception 'Forbidden'; end if;
  select * into purchase from public.orbit_checkout_orders where paymob_order_id=provider_order for update;
  if not found or purchase.paymob_transaction_id is distinct from transaction_id then
    raise exception 'Reverse transaction mismatch';
  end if;
  if purchase.workspace_id is not null then
    update public.crm_subscriptions set status='cancelled',updated_at=now()
      where workspace_id=purchase.workspace_id and paymob_transaction_id=transaction_id;
  end if;
  return true;
end $$;

revoke all on function public.orbit_record_payment(uuid,text,text,integer,text) from public,anon,authenticated;
revoke all on function public.orbit_activate_purchase(uuid,uuid) from public,anon,authenticated;
revoke all on function public.orbit_reverse_payment(text,text) from public,anon,authenticated;
grant execute on function public.orbit_record_payment(uuid,text,text,integer,text) to service_role;
grant execute on function public.orbit_activate_purchase(uuid,uuid) to service_role;
grant execute on function public.orbit_reverse_payment(text,text) to service_role;
