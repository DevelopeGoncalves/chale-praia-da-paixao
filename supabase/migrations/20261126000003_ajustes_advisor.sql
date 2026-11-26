-- Ajustes sugeridos pelo "Security/Performance Advisor" do Supabase
--  (criar_pre_reserva e ocupacao continuam abertas ao público de propósito: é assim que o site reserva)

-- funções com search_path fixo
create or replace function public.master_email() returns text
language sql immutable set search_path = '' as $$ select 'alexgoncalves_21@hotmail.com'::text $$;

create or replace function public.tocar_atualizado_em() returns trigger
language plpgsql set search_path = '' as $$ begin new.atualizado_em := now(); return new; end $$;

-- is_admin / is_master: só quem fez login precisa (as regras de acesso usam)
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_master() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_master() to authenticated, service_role;

-- regras que usam auth.uid(): calcula uma vez por consulta (mais rápido)
drop policy admins_leitura on public.admins;
create policy admins_leitura on public.admins for select to authenticated
  using ((select public.is_admin()) or id = (select auth.uid()));
drop policy admins_altera on public.admins;
create policy admins_altera on public.admins for update to authenticated
  using ((select public.is_admin()) and id <> (select auth.uid()))
  with check ((select public.is_admin()) and id <> (select auth.uid()));
drop policy push_leitura on public.push_subscriptions;
create policy push_leitura on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
drop policy push_apaga on public.push_subscriptions;
create policy push_apaga on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

drop policy chales_insere on public.chales;
create policy chales_insere on public.chales for insert to authenticated with check ((select public.is_admin()));
drop policy chales_altera on public.chales;
create policy chales_altera on public.chales for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy chales_apaga on public.chales;
create policy chales_apaga on public.chales for delete to authenticated using ((select public.is_admin()));
drop policy reservas_admin on public.reservas;
create policy reservas_admin on public.reservas for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
