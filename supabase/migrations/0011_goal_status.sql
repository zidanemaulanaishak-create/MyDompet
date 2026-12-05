-- Langkah 11: status target keuangan (active/ready/used/returned) -> Supabase
-- Jalankan di Supabase SQL Editor setelah 0010_occupation_irt.sql.

alter table public.financial_goals
  add column if not exists status text not null default 'active';

alter table public.financial_goals
  add column if not exists resolved_at timestamptz;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'financial_goals_status_check'
  ) then
    alter table public.financial_goals
      add constraint financial_goals_status_check
      check (status in ('active', 'ready', 'used', 'returned'));
  end if;
end $$;

update public.financial_goals
  set status = 'ready'
  where saved_amount >= target_amount
    and status = 'active';
