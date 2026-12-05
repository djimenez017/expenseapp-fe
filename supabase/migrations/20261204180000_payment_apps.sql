-- Payment apps and the money moved in or out of them.
-- Run this in the Supabase SQL editor after the earlier migrations.

alter type public.expense_kind add value if not exists 'PAYMENT_APP';

create table if not exists public.transfers (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  expense_id bigint not null references public.expenses (id) on delete cascade,
  direction text not null check (direction in ('SENT', 'RECEIVED')),
  amount numeric(12, 2) not null check (amount > 0),
  transferred_on date not null default current_date,
  counterparty text,
  reason text,
  created_at timestamptz not null default now(),
  constraint transfers_counterparty_length
    check (counterparty is null or char_length(btrim(counterparty)) between 1 and 80),
  constraint transfers_reason_length
    check (reason is null or char_length(btrim(reason)) between 1 and 120)
);

create index if not exists transfers_user_id_transferred_on_idx
  on public.transfers (user_id, transferred_on);

alter table public.transfers enable row level security;

revoke all on public.transfers from anon, authenticated;
grant select, insert, delete on public.transfers to authenticated;
grant usage, select on sequence public.transfers_id_seq to authenticated;

drop policy if exists "Users read their own transfers" on public.transfers;
create policy "Users read their own transfers"
  on public.transfers
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users insert their own transfers" on public.transfers;
create policy "Users insert their own transfers"
  on public.transfers
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users delete their own transfers" on public.transfers;
create policy "Users delete their own transfers"
  on public.transfers
  for delete
  to authenticated
  using (auth.uid() = user_id);

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
begin
  uid := auth.uid();

  if uid is null then
    raise exception 'Not signed in';
  end if;

  delete from public.transfers where user_id = uid;
  delete from public.spending where user_id = uid;
  delete from public.expenses where user_id = uid;
  delete from public.paychecks where user_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end;
$$;
