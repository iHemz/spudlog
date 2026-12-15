-- Cost quantities to 8 decimals. "Fill from DDRs" charges hours as days
-- (20 h = 0.83333333 d); at 4 decimals 20 h of an $18,000 day rate came to
-- $14,999.40 instead of $15,000.00; 8 decimals keep any rate under
-- about $1m a day exact to the cent. The generated amount depends on quantity,
-- so it is dropped and re-added around the type change (amounts recompute).

alter table public.cost_lines drop column amount;
alter table public.cost_lines alter column quantity type numeric(18, 8);
alter table public.cost_lines
  add column amount numeric(18, 2) generated always as (round(quantity * rate, 2)) stored;
