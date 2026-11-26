-- Este projeto não dá acesso automático às tabelas novas pela API.
-- Aqui fica explícito o que cada papel pode fazer (o RLS da migração 1 filtra as linhas).
--   anon           = visitante do site (sem login)
--   authenticated  = quem fez login (o RLS confere se é admin/master)
--   service_role   = funções do servidor e script de migração

revoke all on public.chales, public.reservas, public.admins, public.push_subscriptions from anon, authenticated;

grant select on public.chales to anon, authenticated;
grant insert, update, delete on public.chales to authenticated;

grant select, insert, update, delete on public.reservas to authenticated;

grant select on public.admins to authenticated;
grant update (nome, ativo) on public.admins to authenticated;

grant select, delete on public.push_subscriptions to authenticated;

grant all on public.chales, public.reservas, public.admins, public.push_subscriptions to service_role;
grant usage on all sequences in schema public to service_role;
