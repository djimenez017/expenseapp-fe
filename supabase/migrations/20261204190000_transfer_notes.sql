-- Who a transfer was with, and an optional reason.
-- Run this in the Supabase SQL editor after the payment apps migration.

alter table public.transfers
  add column if not exists counterparty text,
  add column if not exists reason text;

alter table public.transfers
  drop constraint if exists transfers_counterparty_length;

alter table public.transfers
  add constraint transfers_counterparty_length
    check (counterparty is null or char_length(btrim(counterparty)) between 1 and 80);

alter table public.transfers
  drop constraint if exists transfers_reason_length;

alter table public.transfers
  add constraint transfers_reason_length
    check (reason is null or char_length(btrim(reason)) between 1 and 120);
