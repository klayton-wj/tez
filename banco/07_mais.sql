-- Tez Agência · banco, etapa 7: 5 designs, estoque opcional, projetos em várias sessões, retoque grátis,
-- fotos antes/depois, repasse e convidados, flash day, joias, importação de clientes, agenda no Google (ICS),
-- WhatsApp automático, Pix automático (Mercado Pago) e IA no orçamento.

-- ---------- negócio ----------
alter table public.negocios
  add column design text check (design in ('clinica','micro','tatuagem','piercing','cobalto')),
  add column usa_estoque boolean,
  add column zap_auto boolean not null default false,
  add column sinal_prazo_min int not null default 0 check (sinal_prazo_min in (0,30,60,120,1440)),
  add column ics_token text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  add column mp_conectado boolean not null default false;
update public.negocios set design = area where design is null;
update public.negocios set usa_estoque = area in ('clinica','micro') where usa_estoque is null;
grant update (design, usa_estoque, zap_auto, sinal_prazo_min) on public.negocios to authenticated;

create or replace function public._padroes_negocio() returns trigger language plpgsql as
$$ begin
  if new.design is null then new.design := new.area; end if;
  if new.usa_estoque is null then new.usa_estoque := new.area in ('clinica','micro'); end if;
  return new; end $$;
create trigger padroes_negocio before insert on public.negocios for each row execute function public._padroes_negocio();

create or replace function public.novo_link_agenda() returns text
language plpgsql security definer set search_path = public as
$$ declare t text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  if public.meu_papel() <> 'dono' then raise exception 'Só o dono troca este link.' using errcode = 'P0001'; end if;
  update public.negocios set ics_token = t where id = public.meu_negocio();
  return t;
end $$;

-- ---------- clientes importados não têm nascimento nem aceite ainda ----------
alter table public.clientes alter column nascimento drop not null, alter column aceite_termos_em drop not null;

create or replace function public.importar_clientes(p jsonb) returns json
language plpgsql security definer set search_path = public as
$$
declare v_neg uuid := public.meu_negocio(); c jsonb; zap text; novos int := 0; ign int := 0; nasc date;
begin
  if v_neg is null or public.meu_papel() not in ('dono','recepcao') then raise exception 'Sem permissão para importar.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 2000 then raise exception 'Envie até 2.000 contatos por vez.' using errcode = 'P0001'; end if;
  for c in select * from jsonb_array_elements(p) loop
    zap := regexp_replace(coalesce(c->>'whatsapp', ''), '\D', '', 'g');
    if length(zap) in (12, 13) and zap like '55%' then zap := substr(zap, 3); end if;
    begin nasc := nullif(c->>'nascimento', '')::date; exception when others then nasc := null; end;
    if zap !~ '^[0-9]{10,13}$' or char_length(trim(coalesce(c->>'nome', ''))) < 3 then ign := ign + 1; continue; end if;
    insert into public.clientes (negocio_id, nome, whatsapp, email, nascimento)
    values (v_neg, left(trim(c->>'nome'), 80), zap,
            case when (c->>'email') ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then left(trim(c->>'email'), 120) end, nasc)
    on conflict (negocio_id, whatsapp) do nothing;
    if found then novos := novos + 1; else ign := ign + 1; end if;
  end loop;
  return json_build_object('novos', novos, 'ignorados', ign);
end $$;

-- cliente vindo do link: cria ou atualiza pelo WhatsApp
create or replace function public._cliente_link(p_neg uuid, p_nome text, p_whatsapp text, p_email text, p_nascimento date, p_aceite boolean) returns uuid
language plpgsql security definer set search_path = public as
$$
declare zap text; c_id uuid;
begin
  if coalesce(p_aceite, false) is false then raise exception 'Para agendar, aceite os termos de uso e a política de privacidade.' using errcode = 'P0001'; end if;
  if p_nascimento is null or p_nascimento > (current_date - interval '18 years')::date then
    raise exception 'O agendamento pelo link é só para maiores de 18 anos.' using errcode = 'P0001'; end if;
  zap := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  if zap !~ '^[0-9]{10,13}$' then raise exception 'Confira o número do WhatsApp com DDD.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(p_nome, ''))) < 3 then raise exception 'Escreva seu nome completo.' using errcode = 'P0001'; end if;
  insert into public.clientes as c (negocio_id, nome, whatsapp, email, nascimento, aceite_termos_em)
  values (p_neg, trim(p_nome), zap, nullif(trim(p_email), ''), p_nascimento, now())
  on conflict (negocio_id, whatsapp) do update set nome = excluded.nome, email = coalesce(excluded.email, c.email),
     nascimento = excluded.nascimento, aceite_termos_em = now()
  returning id into c_id;
  if (select count(*) from public.agendamentos where cliente_id = c_id and status in ('marcado','confirmado') and inicio > now()) >= 3 then
    raise exception 'Você já tem 3 horários marcados aqui. Fale com o negócio pelo WhatsApp para marcar mais.' using errcode = 'P0001'; end if;
  return c_id;
end $$;
revoke execute on function public._cliente_link(uuid, text, text, text, date, boolean) from public, anon, authenticated;

-- ---------- serviços: retoque e serviços internos ----------
alter table public.servicos
  add column retoque_servico_id uuid references public.servicos(id) on delete set null,
  add column retoque_dias int check (retoque_dias between 7 and 180),
  add column interno boolean not null default false;

-- ---------- profissionais: aluguel de cadeira e convidado ----------
alter table public.profissionais
  add column aluguel_centavos int check (aluguel_centavos between 0 and 10000000),
  add column convidado_ate date;
grant insert (aluguel_centavos, convidado_ate) on public.profissionais to authenticated;
grant update (aluguel_centavos, convidado_ate) on public.profissionais to authenticated;

create or replace function public._pode_atender(p_pro uuid, p_servico uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.profissional_servicos ps join public.profissionais p on p.id = ps.profissional_id
                  where ps.profissional_id = p_pro and ps.servico_id = p_servico and p.ativo and p.atende
                    and (p.convidado_ate is null or p.convidado_ate >= current_date)) $$;

-- ---------- projetos (uma tatuagem grande em várias sessões) ----------
create table public.projetos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  profissional_id uuid references public.profissionais(id) on delete set null,
  orcamento_id uuid references public.orcamentos(id) on delete set null,
  titulo text not null check (char_length(titulo) between 2 and 80),
  valor_total_centavos int check (valor_total_centavos between 0 and 100000000),
  sessoes_previstas int check (sessoes_previstas between 1 and 50),
  status text not null default 'aberto' check (status in ('aberto','concluido','cancelado')),
  obs text check (char_length(obs) <= 500),
  criado_em timestamptz not null default now()
);
create index on public.projetos (negocio_id, criado_em desc);
alter table public.projetos enable row level security;
create policy "equipe vê" on public.projetos for select to authenticated using (negocio_id = public.meu_negocio());
create policy "equipe cuida" on public.projetos for all to authenticated using (negocio_id = public.meu_negocio()) with check (negocio_id = public.meu_negocio());
revoke all on public.projetos from anon;

-- ---------- agendamentos: projeto, retoque, flash, Pix automático ----------
create table public.flash_eventos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  titulo text not null check (char_length(titulo) between 3 and 80),
  data date not null,
  descricao text check (char_length(descricao) <= 300),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create table public.flashes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  evento_id uuid not null references public.flash_eventos(id) on delete cascade,
  titulo text not null check (char_length(titulo) between 2 and 60),
  caminho text check (char_length(caminho) <= 200),
  preco_centavos int not null check (preco_centavos between 0 and 10000000),
  duracao_min int not null check (duracao_min between 10 and 480),
  unico boolean not null default true,
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);
create index on public.flashes (evento_id);
alter table public.flash_eventos enable row level security;
alter table public.flashes enable row level security;
create policy "equipe vê" on public.flash_eventos for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono e recepção cuidam" on public.flash_eventos for all to authenticated
  using (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao')) with check (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'));
create policy "equipe vê" on public.flashes for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono e recepção cuidam" on public.flashes for all to authenticated
  using (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'))
  with check (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao') and (caminho is null or caminho like public.meu_negocio()::text || '/%'));
revoke all on public.flash_eventos, public.flashes from anon;

alter table public.agendamentos
  add column projeto_id uuid references public.projetos(id) on delete set null,
  add column retoque_de uuid references public.agendamentos(id) on delete set null,
  add column flash_id uuid references public.flashes(id) on delete set null,
  add column mp_pagamento text;
create index on public.agendamentos (projeto_id) where projeto_id is not null;
create index on public.agendamentos (retoque_de) where retoque_de is not null;
grant update (projeto_id) on public.agendamentos to authenticated;

-- o sinal usa o valor já combinado (flash) e não vale para retoque grátis
create or replace function public._calcula_sinal() returns trigger language plpgsql security definer set search_path = public as
$$
declare pct int; preco int;
begin
  if new.origem <> 'link' or new.retoque_de is not null then return new; end if;
  select sinal_pct into pct from public.negocios where id = new.negocio_id;
  preco := coalesce(new.valor_centavos, (select preco_centavos from public.servicos where id = new.servico_id));
  if coalesce(pct, 0) > 0 and coalesce(preco, 0) > 0 then
    new.sinal_centavos := round(preco * pct / 100.0); new.sinal_status := 'pendente';
  end if;
  return new;
end $$;

-- ---------- retoque grátis ----------
create or replace function public._retoque_info(p_codigo text) returns json
language plpgsql stable security definer set search_path = public as
$$
declare a public.agendamentos; s public.servicos; r public.servicos; n public.negocios; ate date; ja text;
begin
  select * into a from public.agendamentos where codigo = p_codigo;
  if a.id is null then return json_build_object('erro', 'Link não encontrado.'); end if;
  select * into s from public.servicos where id = a.servico_id;
  select * into n from public.negocios where id = a.negocio_id;
  if s.retoque_servico_id is null then return json_build_object('erro', 'Este serviço não tem retoque grátis.'); end if;
  select * into r from public.servicos where id = s.retoque_servico_id;
  if a.status <> 'concluido' then return json_build_object('erro', 'O retoque fica disponível depois do atendimento.'); end if;
  ate := (a.inicio at time zone n.fuso)::date + coalesce(s.retoque_dias, 30) + 30;
  select x.codigo into ja from public.agendamentos x where x.retoque_de = a.id and x.status <> 'cancelado' limit 1;
  return json_build_object('ok', true, 'a', row_to_json(a), 'n', row_to_json(n), 'r', row_to_json(r), 'ate', ate,
    'desde', (a.inicio at time zone n.fuso)::date + greatest(coalesce(s.retoque_dias, 30) - 7, 1), 'ja', ja);
end $$;
revoke execute on function public._retoque_info(text) from public, anon, authenticated;

create or replace function public.ver_retoque(p_codigo text) returns json
language plpgsql stable security definer set search_path = public as
$$
declare i json; n public.negocios; c public.clientes; p public.profissionais;
begin
  i := public._retoque_info(p_codigo);
  if i->>'erro' is not null then return i; end if;
  n := json_populate_record(null::public.negocios, i->'n');
  select * into c from public.clientes where id = (i->'a'->>'cliente_id')::uuid;
  select * into p from public.profissionais where id = (i->'a'->>'profissional_id')::uuid;
  if (public._negocio_ativo(n.slug)).id is null then return json_build_object('erro', 'Este negócio não está recebendo agendamentos agora.'); end if;
  return json_build_object('ok', true, 'cliente', split_part(c.nome, ' ', 1), 'ate', i->'ate', 'desde', i->'desde', 'ja', i->'ja',
    'servico', json_build_object('id', i->'r'->'id', 'nome', i->'r'->'nome', 'duracao_min', i->'r'->'duracao_min'),
    'profissional', case when public._pode_atender(p.id, (i->'r'->>'id')::uuid) then json_build_object('id', p.id, 'nome', p.nome) end,
    'negocio', json_build_object('nome', n.nome, 'slug', n.slug, 'area', n.area, 'design', n.design, 'whatsapp', n.whatsapp, 'dias_a_frente', n.dias_a_frente));
end $$;

create or replace function public.marcar_retoque(p_codigo text, p_data date, p_hora text) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare i json; n public.negocios; r public.servicos; a public.agendamentos; pro uuid; ini timestamptz; novo public.agendamentos;
begin
  perform pg_advisory_xact_lock(hashtext('retoque' || p_codigo));
  i := public._retoque_info(p_codigo);
  if i->>'erro' is not null then raise exception '%', i->>'erro' using errcode = 'P0001'; end if;
  if i->>'ja' is not null then raise exception 'Seu retoque já está marcado.' using errcode = 'P0001'; end if;
  n := public._negocio_ativo(i->'n'->>'slug');
  if n.id is null then raise exception 'Este negócio não está recebendo agendamentos agora.' using errcode = 'P0001'; end if;
  r := json_populate_record(null::public.servicos, i->'r');
  a := json_populate_record(null::public.agendamentos, i->'a');
  if p_data > (i->>'ate')::date then raise exception 'O prazo do retoque grátis vai até %.', to_char((i->>'ate')::date, 'DD/MM/YYYY') using errcode = 'P0001'; end if;
  if p_hora !~ '^[0-2][0-9]:[0-5][0-9]$' or p_data < (now() at time zone n.fuso)::date then raise exception 'Escolha um horário da lista.' using errcode = 'P0001'; end if;
  select p.id into pro from public.profissionais p
   where p.negocio_id = n.id and public._pode_atender(p.id, r.id) and p_hora::time in (select public._livres_do(n, p.id, r, p_data))
   order by (p.id = a.profissional_id) desc, p.ordem limit 1;
  if pro is null then raise exception 'Esse horário acabou de ser ocupado. Escolha outro.' using errcode = 'P0001'; end if;
  ini := (p_data + p_hora::time) at time zone n.fuso;
  begin
    insert into public.agendamentos (negocio_id, servico_id, cliente_id, profissional_id, inicio, fim, retoque_de, valor_centavos, observacao)
    values (n.id, r.id, a.cliente_id, pro, ini, ini + make_interval(mins => r.duracao_min), a.id, 0, 'Retoque grátis') returning * into novo;
  exception when exclusion_violation then
    raise exception 'Esse horário acabou de ser ocupado. Escolha outro.' using errcode = 'P0001';
  end;
  return json_build_object('codigo', novo.codigo);
end $$;

-- ---------- fotos antes e depois (bucket privado "fotos") ----------
create table public.fotos_cliente (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  agendamento_id uuid references public.agendamentos(id) on delete set null,
  tipo text not null default 'depois' check (tipo in ('antes','depois','outra')),
  caminho text not null check (char_length(caminho) <= 200),
  criado_em timestamptz not null default now()
);
create index on public.fotos_cliente (cliente_id);
alter table public.fotos_cliente enable row level security;
create policy "equipe vê" on public.fotos_cliente for select to authenticated using (negocio_id = public.meu_negocio());
create policy "equipe guarda" on public.fotos_cliente for insert to authenticated with check (negocio_id = public.meu_negocio() and caminho like public.meu_negocio()::text || '/%');
create policy "equipe apaga" on public.fotos_cliente for delete to authenticated using (negocio_id = public.meu_negocio());
revoke all on public.fotos_cliente from anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "tez fotos envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.meu_negocio()::text);
create policy "tez fotos ve" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.meu_negocio()::text);
create policy "tez fotos apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = public.meu_negocio()::text);

-- ---------- joias (piercing) no estoque ----------
alter table public.materiais
  add column tipo text not null default 'insumo' check (tipo in ('insumo','joia')),
  add column metal text check (char_length(metal) <= 40),
  add column bitola text check (char_length(bitola) <= 20),
  add column tamanho text check (char_length(tamanho) <= 20),
  add column preco_venda_centavos int check (preco_venda_centavos between 0 and 10000000);

-- ---------- flash day ----------
create or replace function public._flash_do(p_slug text, p_flash uuid) returns json
language plpgsql stable security definer set search_path = public as
$$
declare n public.negocios; f public.flashes; e public.flash_eventos;
begin
  n := public._negocio_ativo(p_slug);
  if n.id is null then return null; end if;
  select * into f from public.flashes where id = p_flash and negocio_id = n.id;
  select * into e from public.flash_eventos where id = f.evento_id and ativo;
  if f.id is null or e.id is null or e.data < (now() at time zone n.fuso)::date then return null; end if;
  return json_build_object('n', row_to_json(n), 'f', row_to_json(f), 'e', row_to_json(e),
    'esgotado', f.unico and exists (select 1 from public.agendamentos a where a.flash_id = f.id and a.status <> 'cancelado'));
end $$;
revoke execute on function public._flash_do(text, uuid) from public, anon, authenticated;

create or replace function public.horarios_flash(p_slug text, p_flash uuid, p_profissional uuid default null) returns setof text
language plpgsql stable security definer set search_path = public as
$$
declare i json; n public.negocios; s public.servicos; d date;
begin
  i := public._flash_do(p_slug, p_flash);
  if i is null or (i->>'esgotado')::boolean then return; end if;
  n := json_populate_record(null::public.negocios, i->'n');
  s.duracao_min := (i->'f'->>'duracao_min')::int; d := (i->'e'->>'data')::date;
  return query
    select distinct to_char(h, 'HH24:MI') from public.profissionais p, lateral public._livres_do(n, p.id, s, d) h
    where p.negocio_id = n.id and p.ativo and p.atende and (p.convidado_ate is null or p.convidado_ate >= current_date)
      and (p_profissional is null or p.id = p_profissional)
    order by 1;
end $$;

create or replace function public.agendar_flash(p_slug text, p_flash uuid, p_hora text,
  p_nome text, p_whatsapp text, p_email text, p_nascimento date, p_aceite boolean, p_profissional uuid default null) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare i json; n public.negocios; f public.flashes; s public.servicos; d date; pro uuid; c_id uuid; s_id uuid; ini timestamptz; ag public.agendamentos;
begin
  perform pg_advisory_xact_lock(hashtext('flash' || p_flash::text));
  i := public._flash_do(p_slug, p_flash);
  if i is null then raise exception 'Este flash não está mais disponível.' using errcode = 'P0001'; end if;
  if (i->>'esgotado')::boolean then raise exception 'Este desenho já foi escolhido por outra pessoa.' using errcode = 'P0001'; end if;
  n := json_populate_record(null::public.negocios, i->'n'); f := json_populate_record(null::public.flashes, i->'f');
  d := (i->'e'->>'data')::date; s.duracao_min := f.duracao_min;
  if p_hora !~ '^[0-2][0-9]:[0-5][0-9]$' then raise exception 'Escolha um horário da lista.' using errcode = 'P0001'; end if;
  c_id := public._cliente_link(n.id, p_nome, p_whatsapp, p_email, p_nascimento, p_aceite);
  select p.id into pro from public.profissionais p
   where p.negocio_id = n.id and p.ativo and p.atende and (p.convidado_ate is null or p.convidado_ate >= current_date)
     and (p_profissional is null or p.id = p_profissional) and p_hora::time in (select public._livres_do(n, p.id, s, d))
   order by p.ordem, p.criado_em limit 1;
  if pro is null then raise exception 'Esse horário acabou de ser ocupado. Escolha outro.' using errcode = 'P0001'; end if;
  select id into s_id from public.servicos where negocio_id = n.id and interno and nome = 'Flash day' limit 1;
  if s_id is null then
    insert into public.servicos (negocio_id, nome, duracao_min, ativo, interno, ordem) values (n.id, 'Flash day', 60, false, true, 999) returning id into s_id;
  end if;
  ini := (d + p_hora::time) at time zone n.fuso;
  begin
    insert into public.agendamentos (negocio_id, servico_id, cliente_id, profissional_id, inicio, fim, flash_id, valor_centavos, observacao)
    values (n.id, s_id, c_id, pro, ini, ini + make_interval(mins => f.duracao_min), f.id, f.preco_centavos, left('Flash: ' || f.titulo, 300)) returning * into ag;
  exception when exclusion_violation then
    raise exception 'Esse horário acabou de ser ocupado. Escolha outro.' using errcode = 'P0001';
  end;
  return json_build_object('codigo', ag.codigo);
end $$;

-- ---------- credenciais e controles do servidor (só as funções do servidor leem) ----------
create table public.credenciais (
  negocio_id uuid primary key references public.negocios(id) on delete cascade,
  mp_token text,
  mp_usuario text,
  atualizado_em timestamptz not null default now()
);
create table public.sistema (chave text primary key, valor text not null);
create table public.envios (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  agendamento_id uuid references public.agendamentos(id) on delete cascade,
  tipo text not null check (tipo in ('lembrete','retoque','avaliacao','sinal_cancelado')),
  status text not null check (status in ('enviado','erro','pulado')),
  erro text,
  criado_em timestamptz not null default now(),
  unique (agendamento_id, tipo)
);
create table public.ia_uso (negocio_id uuid not null references public.negocios(id) on delete cascade, dia date not null, qtd int not null default 0, primary key (negocio_id, dia));
alter table public.credenciais enable row level security;
alter table public.sistema enable row level security;
alter table public.envios enable row level security;
alter table public.ia_uso enable row level security;
create policy "equipe vê" on public.envios for select to authenticated using (negocio_id = public.meu_negocio());
revoke all on public.credenciais, public.sistema, public.ia_uso from anon, authenticated;
revoke all on public.envios from anon;
revoke insert, update, delete on public.envios from authenticated;
insert into public.sistema values ('cron', encode(extensions.gen_random_bytes(24), 'hex')) on conflict do nothing;

create or replace function public.desconectar_mp() returns json
language plpgsql security definer set search_path = public as
$$ begin
  if public.meu_papel() <> 'dono' then raise exception 'Só o dono mexe no Mercado Pago.' using errcode = 'P0001'; end if;
  delete from public.credenciais where negocio_id = public.meu_negocio();
  update public.negocios set mp_conectado = false where id = public.meu_negocio();
  return json_build_object('ok', true);
end $$;

-- ---------- páginas públicas com design, convidados, flash, projeto e Pix automático ----------
create or replace function public.pagina_publica(p_slug text) returns json
language plpgsql stable security definer set search_path = public as
$$
declare n public.negocios;
begin
  n := public._negocio_ativo(p_slug);
  if n.id is null then return null; end if;
  return json_build_object(
    'id', n.id, 'nome', n.nome, 'slug', n.slug, 'area', n.area, 'design', coalesce(n.design, n.area), 'cidade', n.cidade, 'bairro', n.bairro, 'bio', n.bio, 'instagram', n.instagram,
    'endereco', n.endereco, 'whatsapp', n.whatsapp, 'dias_a_frente', n.dias_a_frente, 'sinal_pct', n.sinal_pct,
    'parceiro', n.plano = 'parceiro',
    'servicos', coalesce((select json_agg(json_build_object('id', s.id, 'nome', s.nome, 'duracao_min', s.duracao_min,
                 'preco_centavos', s.preco_centavos, 'descricao', s.descricao) order by s.ordem, s.criado_em)
                 from public.servicos s where s.negocio_id = n.id and s.ativo and not s.interno
                   and exists (select 1 from public.profissional_servicos ps where ps.servico_id = s.id and public._pode_atender(ps.profissional_id, s.id))), '[]'::json),
    'profissionais', coalesce((select json_agg(json_build_object('id', p.id, 'nome', p.nome, 'cor', p.cor, 'convidado_ate', p.convidado_ate,
                 'servicos', (select coalesce(json_agg(ps.servico_id), '[]'::json) from public.profissional_servicos ps where ps.profissional_id = p.id),
                 'dias', (select coalesce(json_agg(e.dia_semana), '[]'::json) from public.expediente e where e.profissional_id = p.id)) order by p.ordem, p.criado_em)
                 from public.profissionais p where p.negocio_id = n.id and p.ativo and p.atende
                   and (p.convidado_ate is null or p.convidado_ate >= current_date)), '[]'::json),
    'portfolio', coalesce((select json_agg(json_build_object('caminho', f.caminho, 'estilo', f.estilo, 'legenda', f.legenda, 'profissional', p.nome) order by f.ordem, f.criado_em desc)
                 from public.portfolio f left join public.profissionais p on p.id = f.profissional_id where f.negocio_id = n.id), '[]'::json),
    'avaliacoes', public._resumo_avaliacoes(n.id),
    'flash', coalesce((select json_agg(json_build_object('id', e.id, 'titulo', e.titulo, 'data', e.data, 'descricao', e.descricao,
                 'desenhos', coalesce((select json_agg(json_build_object('id', f.id, 'titulo', f.titulo, 'caminho', f.caminho, 'preco_centavos', f.preco_centavos,
                      'duracao_min', f.duracao_min, 'esgotado', f.unico and exists (select 1 from public.agendamentos a where a.flash_id = f.id and a.status <> 'cancelado'))
                      order by f.ordem, f.criado_em) from public.flashes f where f.evento_id = e.id), '[]'::json)) order by e.data)
                 from public.flash_eventos e where e.negocio_id = n.id and e.ativo
                   and e.data between (now() at time zone n.fuso)::date and current_date + n.dias_a_frente), '[]'::json)
  );
end $$;

create or replace function public.ver_agendamento(p_codigo text) returns json
language sql stable security definer set search_path = public as
$$
  select json_build_object(
    'codigo', a.codigo, 'status', a.status, 'inicio', a.inicio, 'fim', a.fim, 'remarcacoes', a.remarcacoes, 'cancelado_por', a.cancelado_por,
    'servico', case when a.flash_id is not null then coalesce(a.observacao, s.nome) else s.nome end, 'servico_id', s.id, 'duracao_min', s.duracao_min,
    'preco_centavos', coalesce(a.valor_centavos, s.preco_centavos), 'cuidados', s.cuidados,
    'cliente', split_part(c.nome, ' ', 1), 'profissional', p.nome, 'profissional_id', p.id,
    'limite_remarcar_horas', n.limite_remarcar_horas,
    'pode_mudar', a.status in ('marcado','confirmado') and a.inicio - now() >= make_interval(hours => n.limite_remarcar_horas) and a.flash_id is null,
    'confirmado_cliente', a.confirmado_cliente_em is not null,
    'sinal_centavos', a.sinal_centavos, 'sinal_status', a.sinal_status,
    'pix', case when a.sinal_status = 'pendente' and n.chave_pix is not null then
             json_build_object('chave', n.chave_pix, 'nome', coalesce(n.pix_nome, left(n.nome, 25)), 'cidade', coalesce(n.pix_cidade, left(coalesce(n.cidade, 'SAO PAULO'), 15))) end,
    'pix_auto', a.sinal_status = 'pendente' and n.mp_conectado,
    'sinal_prazo_min', case when n.mp_conectado then n.sinal_prazo_min else 0 end, 'criado_em', a.criado_em,
    'avaliado', exists (select 1 from public.avaliacoes v where v.agendamento_id = a.id),
    'retoque', a.retoque_de is not null,
    'tem_retoque', s.retoque_servico_id is not null and a.status = 'concluido',
    'projeto', (select json_build_object('titulo', pj.titulo, 'sessoes_previstas', pj.sessoes_previstas, 'valor_total_centavos', pj.valor_total_centavos,
                   'sessao', (select count(*) from public.agendamentos x where x.projeto_id = pj.id and x.status <> 'cancelado' and x.inicio <= a.inicio),
                   'pago_centavos', (select coalesce(sum(x.valor_centavos), 0) from public.agendamentos x where x.projeto_id = pj.id and x.status = 'concluido'))
                from public.projetos pj where pj.id = a.projeto_id),
    'negocio', json_build_object('nome', n.nome, 'slug', n.slug, 'area', n.area, 'design', coalesce(n.design, n.area), 'bairro', n.bairro, 'cidade', n.cidade,
                                 'endereco', n.endereco, 'whatsapp', n.whatsapp, 'fuso', n.fuso),
    'ficha_assinada', exists (select 1 from public.fichas f where f.agendamento_id = a.id))
  from public.agendamentos a
  join public.servicos s on s.id = a.servico_id
  join public.clientes c on c.id = a.cliente_id
  join public.negocios n on n.id = a.negocio_id
  join public.profissionais p on p.id = a.profissional_id
  where a.codigo = p_codigo
$$;

-- a vitrine só aparece com pelo menos 30 parceiros
create or replace function public.vitrine_aberta() returns boolean
language sql stable security definer set search_path = public as
$$ select count(*) >= 30 from public.negocios where plano = 'parceiro' and coalesce(assinatura_status, 'active') in ('active','trialing','past_due') $$;

grant execute on function public.ver_retoque(text), public.marcar_retoque(text, date, text), public.horarios_flash(text, uuid, uuid),
  public.agendar_flash(text, uuid, text, text, text, text, date, boolean, uuid), public.vitrine_aberta() to anon, authenticated;
grant execute on function public.importar_clientes(jsonb), public.novo_link_agenda(), public.desconectar_mp() to authenticated;
revoke execute on function public.importar_clientes(jsonb), public.novo_link_agenda(), public.desconectar_mp() from public, anon;

alter function public._padroes_negocio() set search_path = public;

-- ---------- tarefa a cada 10 minutos: sinal vencido e WhatsApp automático (função "lembretes") ----------
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
select cron.schedule('tez-lembretes', '*/10 * * * *', $c$
  select net.http_post(
    url := 'https://pegqaumiebuinhlpnlcz.supabase.co/functions/v1/lembretes',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select valor from public.sistema where chave = 'cron')),
    body := '{}'::jsonb, timeout_milliseconds := 30000);
$c$);
