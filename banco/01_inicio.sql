-- Tez Agência · banco, etapa 1
-- Negócio, serviços, expediente, clientes, agendamentos e fichas.
-- O dono mexe nas tabelas pelo login (RLS). O cliente do link só usa as funções públicas no fim do arquivo.

create extension if not exists btree_gist with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.negocios (
  id uuid primary key default gen_random_uuid(),
  dono uuid not null unique references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40),
  area text not null check (area in ('clinica','micro','tatuagem','piercing')),
  cidade text check (char_length(cidade) <= 80),
  bairro text check (char_length(bairro) <= 80),
  endereco text check (char_length(endereco) <= 160),
  whatsapp text check (whatsapp ~ '^[0-9]{10,13}$'),
  chave_pix text check (char_length(chave_pix) <= 120),
  fuso text not null default 'America/Sao_Paulo',
  intervalo_min int not null default 30 check (intervalo_min in (15,30,60)),
  antecedencia_horas int not null default 2 check (antecedencia_horas between 0 and 72),
  dias_a_frente int not null default 60 check (dias_a_frente between 7 and 180),
  plano text not null default 'teste' check (plano in ('teste','solo','estudio','parceiro','cancelado')),
  teste_ate date not null default (current_date + 14),
  criado_em timestamptz not null default now()
);

create table public.servicos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 80),
  duracao_min int not null check (duracao_min between 10 and 720),
  preco_centavos int check (preco_centavos between 0 and 10000000),
  descricao text check (char_length(descricao) <= 160),
  ativo boolean not null default true,
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);
create index on public.servicos (negocio_id);

create table public.expediente (
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  dia_semana smallint not null check (dia_semana between 0 and 6), -- 0 = domingo
  abre time not null,
  fecha time not null,
  primary key (negocio_id, dia_semana),
  check (fecha > abre)
);

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nome text not null check (char_length(nome) between 3 and 80),
  whatsapp text not null check (whatsapp ~ '^[0-9]{10,13}$'),
  email text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 120),
  nascimento date not null,
  aceite_termos_em timestamptz not null,
  criado_em timestamptz not null default now(),
  unique (negocio_id, whatsapp)
);

create table public.agendamentos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  servico_id uuid not null references public.servicos(id) on delete restrict,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  inicio timestamptz not null,
  fim timestamptz not null,
  status text not null default 'marcado' check (status in ('marcado','confirmado','concluido','faltou','cancelado')),
  origem text not null default 'link' check (origem in ('link','balcao')),
  codigo text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  observacao text check (char_length(observacao) <= 300),
  criado_em timestamptz not null default now(),
  check (fim > inicio),
  -- dois horários do mesmo negócio nunca se sobrepõem (cancelados não contam)
  exclude using gist (negocio_id with =, tstzrange(inicio, fim) with &&) where (status <> 'cancelado')
);
create index on public.agendamentos (negocio_id, inicio);

create table public.fichas (
  id uuid primary key default gen_random_uuid(),
  agendamento_id uuid not null unique references public.agendamentos(id) on delete cascade,
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  modelo text not null,
  respostas jsonb not null,
  assinatura_nome text not null check (char_length(assinatura_nome) between 3 and 80),
  assinada_em timestamptz not null default now(),
  ip text,
  navegador text
);

-- ---------- RLS: cada dono só enxerga o próprio negócio ----------
alter table public.negocios enable row level security;
alter table public.servicos enable row level security;
alter table public.expediente enable row level security;
alter table public.clientes enable row level security;
alter table public.agendamentos enable row level security;
alter table public.fichas enable row level security;

create or replace function public.meu_negocio() returns uuid
language sql stable security definer set search_path = public as
$$ select id from public.negocios where dono = auth.uid() $$;

create policy "dono vê" on public.negocios for select to authenticated using (dono = auth.uid());
create policy "dono cria" on public.negocios for insert to authenticated with check (dono = auth.uid());
create policy "dono edita" on public.negocios for update to authenticated using (dono = auth.uid()) with check (dono = auth.uid());

create policy "dono" on public.servicos for all to authenticated using (negocio_id = public.meu_negocio()) with check (negocio_id = public.meu_negocio());
create policy "dono" on public.expediente for all to authenticated using (negocio_id = public.meu_negocio()) with check (negocio_id = public.meu_negocio());
create policy "dono" on public.clientes for all to authenticated using (negocio_id = public.meu_negocio()) with check (negocio_id = public.meu_negocio());
create policy "dono" on public.agendamentos for all to authenticated using (negocio_id = public.meu_negocio()) with check (negocio_id = public.meu_negocio());
create policy "dono lê" on public.fichas for select to authenticated using (negocio_id = public.meu_negocio());

-- o dono não escolhe o próprio plano nem a data do teste
revoke insert, update on public.negocios from authenticated;
grant insert (dono, nome, slug, area, cidade, bairro, endereco, whatsapp, chave_pix, intervalo_min, antecedencia_horas, dias_a_frente)
  on public.negocios to authenticated;
grant update (nome, slug, area, cidade, bairro, endereco, whatsapp, chave_pix, intervalo_min, antecedencia_horas, dias_a_frente)
  on public.negocios to authenticated;
revoke all on public.negocios, public.servicos, public.expediente, public.clientes, public.agendamentos, public.fichas from anon;

-- ---------- funções do link público ----------
create or replace function public.slug_livre(p_slug text) returns boolean
language sql stable security definer set search_path = public as
$$ select not exists (select 1 from public.negocios where slug = lower(p_slug)) $$;

create or replace function public._negocio_ativo(p_slug text) returns public.negocios
language sql stable security definer set search_path = public as
$$ select * from public.negocios where slug = lower(p_slug) and plano <> 'cancelado'
     and (plano <> 'teste' or teste_ate >= current_date) $$;

create or replace function public.pagina_publica(p_slug text) returns json
language plpgsql stable security definer set search_path = public as
$$
declare n public.negocios;
begin
  n := public._negocio_ativo(p_slug);
  if n.id is null then return null; end if;
  return json_build_object(
    'nome', n.nome, 'slug', n.slug, 'area', n.area, 'cidade', n.cidade, 'bairro', n.bairro,
    'endereco', n.endereco, 'whatsapp', n.whatsapp, 'dias_a_frente', n.dias_a_frente,
    'servicos', coalesce((select json_agg(json_build_object('id', s.id, 'nome', s.nome, 'duracao_min', s.duracao_min,
                 'preco_centavos', s.preco_centavos, 'descricao', s.descricao) order by s.ordem, s.criado_em)
                 from public.servicos s where s.negocio_id = n.id and s.ativo), '[]'::json),
    'dias_abertos', coalesce((select json_agg(e.dia_semana order by e.dia_semana) from public.expediente e where e.negocio_id = n.id), '[]'::json)
  );
end $$;

create or replace function public.horarios_livres(p_slug text, p_servico uuid, p_data date) returns setof text
language plpgsql stable security definer set search_path = public as
$$
declare n public.negocios; s public.servicos; e public.expediente; t time; v_ini timestamptz; v_fim timestamptz;
begin
  n := public._negocio_ativo(p_slug);
  if n.id is null or p_data < (now() at time zone n.fuso)::date or p_data > current_date + n.dias_a_frente then return; end if;
  select * into s from public.servicos where id = p_servico and negocio_id = n.id and ativo;
  if s.id is null then return; end if;
  select * into e from public.expediente where negocio_id = n.id and dia_semana = extract(dow from p_data);
  if e.negocio_id is null then return; end if;
  t := e.abre;
  while t + make_interval(mins => s.duracao_min) <= e.fecha and t >= e.abre loop
    v_ini := (p_data + t) at time zone n.fuso;
    v_fim := v_ini + make_interval(mins => s.duracao_min);
    if v_ini >= now() + make_interval(hours => n.antecedencia_horas)
       and not exists (select 1 from public.agendamentos a where a.negocio_id = n.id and a.status <> 'cancelado'
                       and tstzrange(a.inicio, a.fim) && tstzrange(v_ini, v_fim)) then
      return next to_char(t, 'HH24:MI');
    end if;
    exit when t + make_interval(mins => n.intervalo_min) <= t; -- passou da meia-noite
    t := t + make_interval(mins => n.intervalo_min);
  end loop;
end $$;

create or replace function public.agendar(p_slug text, p_servico uuid, p_data date, p_hora text,
  p_nome text, p_whatsapp text, p_email text, p_nascimento date, p_aceite boolean) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare n public.negocios; s public.servicos; c_id uuid; zap text; ini timestamptz; ag public.agendamentos;
begin
  n := public._negocio_ativo(p_slug);
  if n.id is null then raise exception 'Este link de agendamento não está ativo.' using errcode = 'P0001'; end if;
  select * into s from public.servicos where id = p_servico and negocio_id = n.id and ativo;
  if s.id is null then raise exception 'Escolha um serviço da lista.' using errcode = 'P0001'; end if;
  if coalesce(p_aceite, false) is false then raise exception 'Para agendar, aceite os termos de uso e a política de privacidade.' using errcode = 'P0001'; end if;
  if p_nascimento is null or p_nascimento > (current_date - interval '18 years')::date then
    raise exception 'O agendamento pelo link é só para maiores de 18 anos.' using errcode = 'P0001'; end if;
  zap := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  if zap !~ '^[0-9]{10,13}$' then raise exception 'Confira o número do WhatsApp com DDD.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(p_nome, ''))) < 3 then raise exception 'Escreva seu nome completo.' using errcode = 'P0001'; end if;
  if p_hora not in (select public.horarios_livres(p_slug, p_servico, p_data)) then
    raise exception 'Esse horário acabou de ser ocupado. Escolha outro.' using errcode = 'P0001'; end if;

  insert into public.clientes as c (negocio_id, nome, whatsapp, email, nascimento, aceite_termos_em)
  values (n.id, trim(p_nome), zap, nullif(trim(p_email), ''), p_nascimento, now())
  on conflict (negocio_id, whatsapp) do update set nome = excluded.nome, email = coalesce(excluded.email, c.email),
     nascimento = excluded.nascimento, aceite_termos_em = now()
  returning id into c_id;

  if (select count(*) from public.agendamentos where cliente_id = c_id and status in ('marcado','confirmado') and inicio > now()) >= 3 then
    raise exception 'Você já tem 3 horários marcados aqui. Fale com o negócio pelo WhatsApp para marcar mais.' using errcode = 'P0001'; end if;

  ini := (p_data + p_hora::time) at time zone n.fuso;
  begin
    insert into public.agendamentos (negocio_id, servico_id, cliente_id, inicio, fim)
    values (n.id, s.id, c_id, ini, ini + make_interval(mins => s.duracao_min)) returning * into ag;
  exception when exclusion_violation then
    raise exception 'Esse horário acabou de ser ocupado. Escolha outro.' using errcode = 'P0001';
  end;
  return json_build_object('codigo', ag.codigo);
end $$;

create or replace function public.ver_agendamento(p_codigo text) returns json
language sql stable security definer set search_path = public as
$$
  select json_build_object(
    'codigo', a.codigo, 'status', a.status, 'inicio', a.inicio, 'fim', a.fim,
    'servico', s.nome, 'duracao_min', s.duracao_min, 'preco_centavos', s.preco_centavos,
    'cliente', split_part(c.nome, ' ', 1),
    'negocio', json_build_object('nome', n.nome, 'slug', n.slug, 'area', n.area, 'bairro', n.bairro, 'cidade', n.cidade,
                                 'endereco', n.endereco, 'whatsapp', n.whatsapp, 'fuso', n.fuso),
    'ficha_assinada', exists (select 1 from public.fichas f where f.agendamento_id = a.id))
  from public.agendamentos a
  join public.servicos s on s.id = a.servico_id
  join public.clientes c on c.id = a.cliente_id
  join public.negocios n on n.id = a.negocio_id
  where a.codigo = p_codigo
$$;

create or replace function public.enviar_ficha(p_codigo text, p_modelo text, p_respostas jsonb, p_assinatura text) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare a public.agendamentos; h json;
begin
  select * into a from public.agendamentos where codigo = p_codigo;
  if a.id is null then raise exception 'Agendamento não encontrado.' using errcode = 'P0001'; end if;
  if a.status in ('cancelado','concluido','faltou') then raise exception 'Este agendamento não aceita mais ficha.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_respostas) <> 'object' or pg_column_size(p_respostas) > 20000 then
    raise exception 'Respostas inválidas.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(p_assinatura, ''))) < 3 then raise exception 'Assine com seu nome completo.' using errcode = 'P0001'; end if;
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  insert into public.fichas (agendamento_id, negocio_id, cliente_id, modelo, respostas, assinatura_nome, ip, navegador)
  values (a.id, a.negocio_id, a.cliente_id, left(p_modelo, 40), p_respostas, trim(p_assinatura),
          left(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1), 60), left(h->>'user-agent', 300))
  on conflict (agendamento_id) do nothing;
  if not found then raise exception 'A ficha deste horário já foi enviada.' using errcode = 'P0001'; end if;
  return json_build_object('ok', true);
end $$;

-- só as funções do link ficam abertas para quem não tem login
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.pagina_publica(text), public.horarios_livres(text, uuid, date),
  public.agendar(text, uuid, date, text, text, text, text, date, boolean),
  public.ver_agendamento(text), public.enviar_ficha(text, text, jsonb, text) to anon, authenticated;
grant execute on function public.slug_livre(text), public.meu_negocio() to authenticated;
