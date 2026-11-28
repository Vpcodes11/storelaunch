-- Production fixes

-- 3. New columns.
alter table public.stores add column if not exists primary_domain text;
alter table public.stores add column if not exists billing_subscription_id text;
alter table public.stores add column if not exists billing_customer_id text;
alter table public.stores add column if not exists subscription_status text;
alter table public.stores alter column goal drop not null;


-- 1. Admin checks: the old policies queried profiles from inside a profiles policy (infinite recursion).
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

drop policy if exists "Admins can view all profiles" on public.profiles;
create policy "Admins can view all profiles" on public.profiles for select using (public.is_admin());
drop policy if exists "Admins can view all stores" on public.stores;
create policy "Admins can view all stores" on public.stores for select using (public.is_admin());
drop policy if exists "Only admins can modify channels" on public.channels;
create policy "Only admins can modify channels" on public.channels for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Admins can view all billing orders" on public.orders;
create policy "Admins can view all billing orders" on public.orders for select using (public.is_admin());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, coalesce(new.email, ''), new.raw_user_meta_data->>'full_name', 'user')
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 2. Users may edit their store's launch profile but never its plan, token or billing ids.
drop policy if exists "Users can manage own stores" on public.stores;
create policy "Users read own stores" on public.stores for select using (auth.uid() = user_id);
create policy "Users update own stores" on public.stores for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own stores" on public.stores for delete using (auth.uid() = user_id);
revoke update on public.stores from anon, authenticated;
grant update (niche, target_country, audience, price_range, goal, updated_at) on public.stores to authenticated;
-- The encrypted Shopify token is only ever read with the service role.
revoke select on public.stores from anon, authenticated;
grant select (id, user_id, shop_domain, shop_name, shop_email, primary_domain, currency, installed, niche, target_country, audience,
  price_range, goal, has_refund_policy, has_shipping_policy, has_privacy_policy, has_contact_page, has_favicon, has_og_image,
  readiness_score, readiness_issues, plan_tier, last_synced_at, billing_subscription_id, billing_customer_id, subscription_status, created_at, updated_at)
  on public.stores to authenticated;

-- Matched channels and the plan are written by the server (service role); users only change status.
drop policy if exists "Users can manage own store_channels" on public.store_channels;
create policy "Users read own store_channels" on public.store_channels for select using (exists (select 1 from public.stores s where s.id = store_id and s.user_id = auth.uid()));
create policy "Users update own store_channels" on public.store_channels for update using (exists (select 1 from public.stores s where s.id = store_id and s.user_id = auth.uid()));
revoke update on public.store_channels from anon, authenticated;
grant update (status, live_url, updated_at) on public.store_channels to authenticated;

drop policy if exists "Users can manage own launch_tasks" on public.launch_tasks;
create policy "Users read own launch_tasks" on public.launch_tasks for select using (exists (select 1 from public.stores s where s.id = store_id and s.user_id = auth.uid()));
create policy "Users update own launch_tasks" on public.launch_tasks for update using (exists (select 1 from public.stores s where s.id = store_id and s.user_id = auth.uid()));
revoke update on public.launch_tasks from anon, authenticated;
grant update (done) on public.launch_tasks to authenticated;

drop policy if exists "Users can manage own products" on public.products;
create policy "Users read own products" on public.products for select using (exists (select 1 from public.stores s where s.id = store_id and s.user_id = auth.uid()));

-- 4. Payments moved to Dodo Payments.
alter table public.orders drop constraint if exists orders_provider_check;
alter table public.orders add constraint orders_provider_check check (provider in ('razorpay', 'stripe', 'dodo'));

create table if not exists public.webhook_events (
  id text primary key,
  type text,
  created_at timestamptz not null default now()
);
alter table public.webhook_events enable row level security; -- no policies: service role only
