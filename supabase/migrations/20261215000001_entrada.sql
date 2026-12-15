-- Valor da entrada (sinal) já recebido de cada reserva.
-- Restante a pagar = total - entrada (calculado no painel).
-- Rode esta migração UMA vez: `supabase db push` ou cole no SQL Editor do Supabase.

alter table public.reservas
  add column if not exists entrada numeric(10, 2) not null default 0 check (entrada >= 0);

-- a entrada nunca passa do valor total
alter table public.reservas
  add constraint reservas_entrada_ate_total check (entrada <= total);
