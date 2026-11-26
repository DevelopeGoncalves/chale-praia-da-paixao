-- =====================================================================
--  Pousada Encanto do Sol — banco no Supabase (migração do Firebase)
--
--  Tabelas
--    chales              cadastro dos chalés (leitura pública, escrita só admin)
--    reservas            reservas/bloqueios com dados do hóspede (só admin)
--    admins              administradores do painel (o MASTER não fica aqui)
--    push_subscriptions  aparelhos com o painel instalado que recebem notificação
--
--  Funções públicas (visitante do site)
--    ocupacao()                 datas ocupadas a partir de hoje (sem dados pessoais)
--    criar_pre_reserva(dados)   cria a pré-reserva conferindo tudo no servidor
--
--  MASTER: login com o e-mail abaixo. Não aparece em "admins", então nenhum
--  administrador consegue vê-lo, bloqueá-lo ou apagá-lo.
-- =====================================================================

create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_net with schema extensions;

-- ------------------------------------------------------------------ QUEM É QUEM
create or replace function public.master_email() returns text
language sql immutable as $$ select 'alexgoncalves_21@hotmail.com'::text $$;

create or replace function public.is_master() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid() and lower(u.email) = public.master_email()
  );
$$;

create table public.admins (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 80),
  email text not null check (char_length(email) <= 120),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  constraint admins_nao_master check (lower(email) <> 'alexgoncalves_21@hotmail.com')
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_master()
      or exists (select 1 from public.admins a where a.id = auth.uid() and a.ativo);
$$;

-- ------------------------------------------------------------------ CHALÉS
create table public.chales (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  nome text not null check (char_length(nome) between 1 and 80),
  descricao text not null default '' check (char_length(descricao) <= 1000),
  capacidade int not null default 2 check (capacidade between 1 and 50),
  quartos int not null default 1 check (quartos between 0 and 50),
  preco numeric(10,2) not null default 0 check (preco >= 0),
  max_criancas int check (max_criancas between 0 and 49),
  idade_crianca int check (idade_crianca between 0 and 17),
  camas_casal int not null default 0 check (camas_casal between 0 and 10),
  camas_solteiro int not null default 0 check (camas_solteiro between 0 and 20),
  fotos jsonb not null default '[]'::jsonb check (jsonb_typeof(fotos) = 'array'),
  comodidades jsonb not null default '[]'::jsonb check (jsonb_typeof(comodidades) = 'array'),
  destaques jsonb not null default '[]'::jsonb check (jsonb_typeof(destaques) = 'array'),
  categorias jsonb not null default '[]'::jsonb check (jsonb_typeof(categorias) = 'array'),
  -- [{ id, nome, inicio: "AAAA-MM-DD", fim: "AAAA-MM-DD" (inclusive), preco }]
  temporadas jsonb not null default '[]'::jsonb check (jsonb_typeof(temporadas) = 'array'),
  ativo boolean not null default true,
  ordem int not null default 99,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create or replace function public.tocar_atualizado_em() returns trigger
language plpgsql as $$ begin new.atualizado_em := now(); return new; end $$;
create trigger chales_atualizado before update on public.chales
  for each row execute function public.tocar_atualizado_em();

-- valor da estadia somado noite a noite (temporada que cobre a noite ou diária padrão)
create or replace function public.preco_estadia(p_chale public.chales, p_in date, p_out date) returns numeric
language sql stable set search_path = '' as $$
  select round(coalesce(sum(coalesce(
    (select (t.v->>'preco')::numeric
       from jsonb_array_elements(p_chale.temporadas) with ordinality as t(v, ord)
      where d::date between (t.v->>'inicio')::date and (t.v->>'fim')::date
        and coalesce((t.v->>'preco')::numeric, 0) > 0
      order by t.ord limit 1),
    p_chale.preco)), 0), 2)
  from generate_series(p_in, p_out - 1, interval '1 day') as d;
$$;

-- ------------------------------------------------------------------ RESERVAS
create table public.reservas (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  chale_id text references public.chales(id) on delete set null,
  chale_nome text not null default '',
  check_in date not null,
  check_out date not null,
  noites int not null check (noites between 1 and 366),
  hospedes int not null default 0 check (hospedes between 0 and 60),
  adultos int not null default 0 check (adultos between 0 and 60),
  criancas int[] not null default '{}',
  pets boolean not null default false,
  nome text not null default '' check (char_length(nome) <= 100),
  telefone text not null default '' check (char_length(telefone) <= 30),
  email text not null default '' check (char_length(email) <= 120),
  obs text not null default '' check (char_length(obs) <= 1000),
  total numeric(10,2) not null default 0 check (total >= 0),
  status text not null check (status in ('pendente', 'confirmada', 'cancelada', 'bloqueio')),
  origem text not null default 'admin' check (origem in ('site', 'admin')),
  criado_em timestamptz not null default now(),
  constraint reservas_periodo check (check_out > check_in),
  -- o banco NUNCA aceita duas reservas ativas no mesmo chalé com noites em comum
  -- (resolve o "duas pessoas reservando no mesmo segundo" que o Firebase não impedia)
  constraint reservas_sem_conflito exclude using gist (
    chale_id with =, daterange(check_in, check_out) with &&
  ) where (status <> 'cancelada')
);
create index reservas_criado_em_idx on public.reservas (criado_em desc);
create index reservas_check_out_idx on public.reservas (check_out);

-- datas ocupadas (público): só chalé + datas + status, a partir de ontem
create or replace function public.ocupacao()
returns table (chale_id text, check_in date, check_out date, status text)
language sql stable security definer set search_path = '' as $$
  select r.chale_id, r.check_in, r.check_out, r.status
    from public.reservas r
   where r.status <> 'cancelada'
     and r.chale_id is not null
     and r.check_out >= (now() at time zone 'America/Sao_Paulo')::date - 1;
$$;

-- pré-reserva feita pelo hóspede no site: tudo é conferido aqui, no servidor
create or replace function public.criar_pre_reserva(dados jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.chales;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_in date; v_out date; v_noites int;
  v_adultos int; v_criancas int[]; v_hosp int; v_max_kids int;
  v_nome text := btrim(coalesce(dados->>'nome', ''));
  v_tel text := btrim(coalesce(dados->>'telefone', ''));
  v_email text := lower(btrim(coalesce(dados->>'email', '')));
  v_obs text := btrim(coalesce(dados->>'obs', ''));
  v_pets boolean;
  v_total numeric; v_total_cli numeric;
  v_id text;
begin
  -- formato dos campos
  begin
    v_in := (dados->>'checkIn')::date;
    v_out := (dados->>'checkOut')::date;
    v_adultos := (dados->>'adultos')::int;
    v_pets := coalesce((dados->>'pets')::boolean, false);
    v_total_cli := (dados->>'total')::numeric;
    select coalesce(array_agg(x::int), '{}') into v_criancas
      from jsonb_array_elements_text(coalesce(dados->'criancas', '[]'::jsonb)) as x;
  exception when others then
    raise exception 'dados_invalidos';
  end;
  if v_in is null or v_out is null or v_adultos is null then raise exception 'dados_invalidos'; end if;

  -- chalé existe, está visível e não mudou de nome enquanto a página estava aberta
  select * into c from public.chales where id = dados->>'chaleId';
  if not found or not c.ativo then raise exception 'chale_indisponivel'; end if;
  if coalesce(dados->>'chaleNome', '') <> c.nome then raise exception 'chale_mudou'; end if;

  -- período: sem passado (1 dia de folga p/ fuso), até 2 anos à frente, de 1 a 30 noites
  v_noites := v_out - v_in;
  if v_noites < 1 or v_noites > 30 or v_in < v_hoje - 1 or v_in > v_hoje + 730 then
    raise exception 'periodo_invalido';
  end if;

  -- hóspede
  if char_length(v_nome) < 2 or char_length(v_nome) > 100 then raise exception 'dados_invalidos'; end if;
  if v_tel !~ '^[0-9 ()+-]{10,20}$' then raise exception 'dados_invalidos'; end if;
  if char_length(v_email) > 120 or (v_email <> '' and v_email !~ '^[^@ ]+@[^@ ]+[.][^@ ]+$') then raise exception 'dados_invalidos'; end if;
  if char_length(v_obs) > 500 then raise exception 'dados_invalidos'; end if;

  -- composição: pelo menos 1 adulto, crianças com idade de 0 a 17, dentro da capacidade
  v_max_kids := greatest(0, least(coalesce(c.max_criancas, c.capacidade - 1), c.capacidade - 1));
  v_hosp := v_adultos + coalesce(array_length(v_criancas, 1), 0);
  if v_adultos < 1 or v_adultos > 20
     or coalesce(array_length(v_criancas, 1), 0) > least(10, v_max_kids)
     or exists (select 1 from unnest(v_criancas) a where a is null or a < 0 or a > 17)
     or v_hosp > c.capacidade then
    raise exception 'hospedes_invalidos';
  end if;

  -- valor: calculado aqui; se o site mostrou outro valor, a tabela mudou -> recarregar
  v_total := public.preco_estadia(c, v_in, v_out);
  if v_total_cli is not null and abs(v_total_cli - v_total) > 0.5 then raise exception 'chale_mudou'; end if;

  -- proteção contra robôs/envios repetidos
  if (select count(*) from public.reservas r
       where r.origem = 'site' and r.criado_em > now() - interval '1 hour'
         and regexp_replace(r.telefone, '\D', '', 'g') = regexp_replace(v_tel, '\D', '', 'g')) >= 3
     or (select count(*) from public.reservas r
          where r.origem = 'site' and r.criado_em > now() - interval '10 minutes') >= 30 then
    raise exception 'limite_envios';
  end if;

  begin
    insert into public.reservas (chale_id, chale_nome, check_in, check_out, noites, hospedes, adultos, criancas,
                                 pets, nome, telefone, email, obs, total, status, origem)
    values (c.id, c.nome, v_in, v_out, v_noites, v_hosp, v_adultos, v_criancas,
            v_pets, v_nome, v_tel, v_email, v_obs, v_total, 'pendente', 'site')
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'conflito';
  end;

  return jsonb_build_object('id', v_id, 'total', v_total);
end $$;

-- ------------------------------------------------------------------ NOTIFICAÇÕES (Web Push)
create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  criado_em timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- o painel instalado registra o aparelho (só administradores ativos ou o master)
create or replace function public.registrar_push(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'sem_permissao'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_user_agent, ''), 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, criado_em = now();
end $$;

create or replace function public.remover_push(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- aparelhos que devem receber (master + admins ativos). Usada só pela função do servidor.
create or replace function public.push_destinos()
returns table (endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth
    from public.push_subscriptions s
    join auth.users u on u.id = s.user_id
   where lower(u.email) = public.master_email()
      or exists (select 1 from public.admins a where a.id = s.user_id and a.ativo);
$$;

-- toda pré-reserva do site chama a função "notificar-reserva" (que envia o push)
-- endereço e senha da chamada ficam no Vault (cofre do Supabase)
create or replace function public.notificar_nova_reserva() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  if new.origem <> 'site' then return new; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_webhook_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_webhook_secret';
  if v_url is null or v_secret is null then return new; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('reserva_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
    timeout_milliseconds := 15000
  );
  return new;
exception when others then
  raise warning 'notificar_nova_reserva: %', sqlerrm; -- notificação nunca impede a reserva
  return new;
end $$;

create trigger reservas_notificar after insert on public.reservas
  for each row execute function public.notificar_nova_reserva();

-- ------------------------------------------------------------------ PERMISSÕES (RLS)
alter table public.chales enable row level security;
alter table public.reservas enable row level security;
alter table public.admins enable row level security;
alter table public.push_subscriptions enable row level security;

-- chalés: qualquer pessoa vê; só admin altera
create policy chales_leitura on public.chales for select to anon, authenticated using (true);
create policy chales_insere on public.chales for insert to authenticated with check (public.is_admin());
create policy chales_altera on public.chales for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy chales_apaga on public.chales for delete to authenticated using (public.is_admin());

-- reservas: público NÃO lê nem grava direto (só pela função criar_pre_reserva)
create policy reservas_admin on public.reservas for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.reservas from anon;

-- admins: admin vê todos; cada um vê a si mesmo. Alterar: só nome/ativo, e nunca a si mesmo.
-- Criar e remover passam pela função "admin-usuarios" (precisa criar/apagar a conta de login).
create policy admins_leitura on public.admins for select to authenticated
  using (public.is_admin() or id = auth.uid());
create policy admins_altera on public.admins for update to authenticated
  using (public.is_admin() and id <> auth.uid()) with check (public.is_admin() and id <> auth.uid());
revoke all on public.admins from anon;
revoke insert, update, delete on public.admins from authenticated;
grant update (nome, ativo) on public.admins to authenticated;

-- push: cada um só vê/apaga os próprios aparelhos (gravação pela função registrar_push)
create policy push_leitura on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy push_apaga on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
revoke all on public.push_subscriptions from anon;
revoke insert, update on public.push_subscriptions from authenticated;

-- funções
revoke execute on function public.criar_pre_reserva(jsonb) from public;
revoke execute on function public.ocupacao() from public;
revoke execute on function public.registrar_push(text, text, text, text) from public, anon;
revoke execute on function public.remover_push(text) from public, anon;
revoke execute on function public.push_destinos() from public, anon, authenticated;
revoke execute on function public.notificar_nova_reserva() from public, anon, authenticated;
grant execute on function public.criar_pre_reserva(jsonb) to anon, authenticated;
grant execute on function public.ocupacao() to anon, authenticated;
grant execute on function public.registrar_push(text, text, text, text) to authenticated;
grant execute on function public.remover_push(text) to authenticated;
grant execute on function public.push_destinos() to service_role;

-- ------------------------------------------------------------------ TEMPO REAL (painel)
alter publication supabase_realtime add table public.reservas;

-- ------------------------------------------------------------------ FOTOS (Storage)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy fotos_admin_envia on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.is_admin());
create policy fotos_admin_altera on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and public.is_admin());
create policy fotos_admin_apaga on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.is_admin());
create policy fotos_admin_lista on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.is_admin());
