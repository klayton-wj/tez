-- Tez Agência · banco, etapa 6: sinal por Pix, lembretes, lista de espera, portfólio, orçamentos,
-- retornos, avaliações, pacotes, vale-presente e vitrine de parceiros.

-- ---------- dados novos do negócio, serviço e agendamento ----------
alter table public.negocios
  add column sinal_pct int not null default 0 check (sinal_pct between 0 and 100),
  add column pix_nome text check (char_length(pix_nome) <= 25),
  add column pix_cidade text check (char_length(pix_cidade) <= 15),
  add column bio text check (char_length(bio) <= 400),
  add column instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$');
grant update (sinal_pct, pix_nome, pix_cidade, bio, instagram) on public.negocios to authenticated;

alter table public.servicos add column retorno_dias int check (retorno_dias between 1 and 365);

alter table public.agendamentos
  add column sinal_centavos int check (sinal_centavos >= 0),
  add column sinal_status text check (sinal_status in ('pendente','pago','dispensado')),
  add column lembrete_em timestamptz,
  add column confirmado_cliente_em timestamptz;
grant update (sinal_status, lembrete_em) on public.agendamentos to authenticated;

-- sinal: calculado na hora do agendamento pelo link, se o negócio pedir sinal e o serviço tiver preço
create or replace function public._calcula_sinal() returns trigger language plpgsql security definer set search_path = public as
$$
declare pct int; preco int;
begin
  if new.origem <> 'link' then return new; end if;
  select sinal_pct into pct from public.negocios where id = new.negocio_id;
  select preco_centavos into preco from public.servicos where id = new.servico_id;
  if coalesce(pct, 0) > 0 and coalesce(preco, 0) > 0 then
    new.sinal_centavos := round(preco * pct / 100.0); new.sinal_status := 'pendente';
  end if;
  return new;
end $$;
create trigger calcula_sinal before insert on public.agendamentos for each row execute function public._calcula_sinal();

-- ---------- lista de espera ----------
create table public.lista_espera (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  servico_id uuid not null references public.servicos(id) on delete cascade,
  profissional_id uuid references public.profissionais(id) on delete set null,
  data date not null,
  nome text not null check (char_length(nome) between 3 and 80),
  whatsapp text not null check (whatsapp ~ '^[0-9]{10,13}$'),
  avisado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (negocio_id, data, whatsapp)
);
alter table public.lista_espera enable row level security;
create policy "equipe vê" on public.lista_espera for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono e recepção avisam" on public.lista_espera for update to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao')) with check (negocio_id = public.meu_negocio());
create policy "dono e recepção apagam" on public.lista_espera for delete to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'));
revoke insert, update on public.lista_espera from authenticated;
grant update (avisado_em) on public.lista_espera to authenticated;

-- ---------- portfólio (fotos no Storage, bucket público "portfolio") ----------
create table public.portfolio (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  profissional_id uuid references public.profissionais(id) on delete set null,
  caminho text not null check (char_length(caminho) <= 200),
  estilo text check (char_length(estilo) <= 40),
  legenda text check (char_length(legenda) <= 140),
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);
create index on public.portfolio (negocio_id);
alter table public.portfolio enable row level security;
create policy "equipe vê" on public.portfolio for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono e recepção cuidam" on public.portfolio for all to authenticated
  using (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'))
  with check (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao') and caminho like public.meu_negocio()::text || '/%');

-- ---------- pedidos de orçamento (fotos de referência no bucket privado "referencias") ----------
create table public.orcamentos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  profissional_id uuid references public.profissionais(id) on delete set null,
  nome text not null check (char_length(nome) between 3 and 80),
  whatsapp text not null check (whatsapp ~ '^[0-9]{10,13}$'),
  descricao text not null check (char_length(descricao) between 10 and 1000),
  local_corpo text check (char_length(local_corpo) <= 60),
  tamanho text check (char_length(tamanho) <= 30),
  fotos text[] not null default '{}',
  status text not null default 'novo' check (status in ('novo','respondido','aceito','recusado','arquivado')),
  valor_centavos int check (valor_centavos >= 0),
  sessoes int check (sessoes between 1 and 50),
  resposta text check (char_length(resposta) <= 600),
  codigo text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  criado_em timestamptz not null default now(),
  respondido_em timestamptz
);
create index on public.orcamentos (negocio_id, criado_em desc);
alter table public.orcamentos enable row level security;
create policy "equipe vê" on public.orcamentos for select to authenticated using (negocio_id = public.meu_negocio());
create policy "equipe responde" on public.orcamentos for update to authenticated using (negocio_id = public.meu_negocio()) with check (negocio_id = public.meu_negocio());
revoke insert, update on public.orcamentos from authenticated;
grant update (status, valor_centavos, sessoes, resposta, respondido_em, profissional_id) on public.orcamentos to authenticated;

-- ---------- avaliações ----------
create table public.avaliacoes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  agendamento_id uuid not null unique references public.agendamentos(id) on delete cascade,
  profissional_id uuid references public.profissionais(id) on delete set null,
  nota int not null check (nota between 1 and 5),
  comentario text check (char_length(comentario) <= 500),
  publica boolean not null default true,
  criado_em timestamptz not null default now()
);
create index on public.avaliacoes (negocio_id, criado_em desc);
alter table public.avaliacoes enable row level security;
create policy "equipe vê" on public.avaliacoes for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono esconde" on public.avaliacoes for update to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono') with check (negocio_id = public.meu_negocio());
revoke insert, update on public.avaliacoes from authenticated;
grant update (publica) on public.avaliacoes to authenticated;

-- ---------- pacotes de sessões e vale-presente ----------
create table public.pacotes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  servico_id uuid not null references public.servicos(id) on delete cascade,
  total int not null check (total between 1 and 100),
  usadas int not null default 0 check (usadas >= 0),
  valor_centavos int check (valor_centavos >= 0),
  validade date,
  criado_em timestamptz not null default now(),
  check (usadas <= total)
);
create table public.vales (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  codigo text not null unique default upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8)),
  valor_centavos int not null check (valor_centavos > 0),
  saldo_centavos int not null check (saldo_centavos >= 0),
  comprador text check (char_length(comprador) <= 80),
  presenteado text check (char_length(presenteado) <= 80),
  validade date,
  criado_em timestamptz not null default now()
);
alter table public.pacotes enable row level security;
alter table public.vales enable row level security;
create policy "equipe vê" on public.pacotes for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono e recepção cuidam" on public.pacotes for all to authenticated
  using (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'))
  with check (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'));
create policy "dono e recepção cuidam" on public.vales for all to authenticated
  using (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'))
  with check (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'));
revoke all on public.lista_espera, public.portfolio, public.orcamentos, public.avaliacoes, public.pacotes, public.vales from anon;

-- usar sessão de pacote ao concluir (qualquer pessoa da equipe que pode concluir o atendimento)
create or replace function public.usar_sessao_pacote(p_pacote uuid, p_agendamento uuid) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare pk public.pacotes; a public.agendamentos;
begin
  select * into pk from public.pacotes where id = p_pacote and negocio_id = public.meu_negocio() for update;
  select * into a from public.agendamentos where id = p_agendamento and negocio_id = public.meu_negocio();
  if pk.id is null or a.id is null or pk.cliente_id <> a.cliente_id or pk.servico_id <> a.servico_id then
    raise exception 'Pacote não serve para este atendimento.' using errcode = 'P0001'; end if;
  if public.meu_papel() = 'profissional' and a.profissional_id <> public.meu_profissional() then
    raise exception 'Você só pode usar pacotes nos seus atendimentos.' using errcode = 'P0001'; end if;
  if pk.usadas >= pk.total then raise exception 'Este pacote já foi todo usado.' using errcode = 'P0001'; end if;
  if pk.validade is not null and pk.validade < current_date then raise exception 'Este pacote venceu.' using errcode = 'P0001'; end if;
  update public.pacotes set usadas = usadas + 1 where id = pk.id;
  return json_build_object('restam', pk.total - pk.usadas - 1);
end $$;

-- descontar vale-presente; devolve quanto foi usado
create or replace function public.usar_vale(p_codigo text, p_valor int) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare v public.vales; usado int;
begin
  if public.meu_papel() not in ('dono','recepcao') then raise exception 'Só o dono e a recepção usam vales.' using errcode = 'P0001'; end if;
  select * into v from public.vales where upper(codigo) = upper(trim(p_codigo)) and negocio_id = public.meu_negocio() for update;
  if v.id is null then raise exception 'Vale não encontrado. Confira o código.' using errcode = 'P0001'; end if;
  if v.validade is not null and v.validade < current_date then raise exception 'Este vale venceu.' using errcode = 'P0001'; end if;
  if v.saldo_centavos = 0 then raise exception 'Este vale já foi todo usado.' using errcode = 'P0001'; end if;
  usado := least(v.saldo_centavos, greatest(coalesce(p_valor, 0), 0));
  update public.vales set saldo_centavos = saldo_centavos - usado where id = v.id;
  return json_build_object('usado', usado, 'saldo', v.saldo_centavos - usado);
end $$;

-- ---------- funções do link público ----------
create or replace function public.confirmar_presenca(p_codigo text) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare a public.agendamentos;
begin
  select * into a from public.agendamentos where codigo = p_codigo for update;
  if a.id is null then raise exception 'Agendamento não encontrado.' using errcode = 'P0001'; end if;
  if a.status not in ('marcado','confirmado') or a.inicio < now() then raise exception 'Este horário não pode mais ser confirmado.' using errcode = 'P0001'; end if;
  update public.agendamentos set status = 'confirmado', confirmado_cliente_em = coalesce(confirmado_cliente_em, now()) where id = a.id;
  return json_build_object('ok', true);
end $$;

create or replace function public.entrar_lista_espera(p_slug text, p_servico uuid, p_data date, p_nome text, p_whatsapp text, p_profissional uuid default null) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare n public.negocios; zap text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
begin
  n := public._negocio_ativo(p_slug);
  if n.id is null then raise exception 'Este link de agendamento não está ativo.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.servicos where id = p_servico and negocio_id = n.id and ativo) then raise exception 'Escolha um serviço da lista.' using errcode = 'P0001'; end if;
  if p_data < (now() at time zone n.fuso)::date or p_data > current_date + n.dias_a_frente then raise exception 'Escolha outra data.' using errcode = 'P0001'; end if;
  if zap !~ '^[0-9]{10,13}$' then raise exception 'Confira o número do WhatsApp com DDD.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(p_nome, ''))) < 3 then raise exception 'Escreva seu nome completo.' using errcode = 'P0001'; end if;
  if (select count(*) from public.lista_espera where negocio_id = n.id and data = p_data) >= 30 then raise exception 'A lista de espera deste dia está cheia.' using errcode = 'P0001'; end if;
  insert into public.lista_espera (negocio_id, servico_id, profissional_id, data, nome, whatsapp)
  values (n.id, p_servico, (select id from public.profissionais where id = p_profissional and negocio_id = n.id), p_data, trim(p_nome), zap)
  on conflict (negocio_id, data, whatsapp) do update set servico_id = excluded.servico_id, nome = excluded.nome;
  return json_build_object('ok', true);
end $$;

create or replace function public.pedir_orcamento(p_slug text, p_nome text, p_whatsapp text, p_descricao text, p_local text, p_tamanho text, p_fotos text[], p_profissional uuid default null) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare n public.negocios; zap text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g'); o public.orcamentos; f text;
begin
  n := public._negocio_ativo(p_slug);
  if n.id is null then raise exception 'Este link não está ativo.' using errcode = 'P0001'; end if;
  if zap !~ '^[0-9]{10,13}$' then raise exception 'Confira o número do WhatsApp com DDD.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(p_nome, ''))) < 3 then raise exception 'Escreva seu nome completo.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(p_descricao, ''))) < 10 then raise exception 'Conte um pouco mais sobre o que você quer (pelo menos 10 letras).' using errcode = 'P0001'; end if;
  if coalesce(array_length(p_fotos, 1), 0) > 3 then raise exception 'Mande até 3 fotos.' using errcode = 'P0001'; end if;
  foreach f in array coalesce(p_fotos, '{}') loop
    if f not like n.id::text || '/%' then raise exception 'Foto inválida.' using errcode = 'P0001'; end if;
  end loop;
  if (select count(*) from public.orcamentos where negocio_id = n.id and whatsapp = zap and criado_em > now() - interval '1 day') >= 3 then
    raise exception 'Você já mandou 3 pedidos hoje. Aguarde a resposta.' using errcode = 'P0001'; end if;
  insert into public.orcamentos (negocio_id, profissional_id, nome, whatsapp, descricao, local_corpo, tamanho, fotos)
  values (n.id, (select id from public.profissionais where id = p_profissional and negocio_id = n.id), trim(p_nome), zap, trim(p_descricao),
          nullif(trim(p_local), ''), nullif(trim(p_tamanho), ''), coalesce(p_fotos, '{}'))
  returning * into o;
  return json_build_object('codigo', o.codigo);
end $$;

create or replace function public.ver_orcamento(p_codigo text) returns json
language sql stable security definer set search_path = public as
$$ select json_build_object('status', o.status, 'descricao', o.descricao, 'valor_centavos', o.valor_centavos, 'sessoes', o.sessoes,
     'resposta', o.resposta, 'criado_em', o.criado_em, 'respondido_em', o.respondido_em, 'cliente', split_part(o.nome, ' ', 1),
     'profissional', p.nome, 'negocio', json_build_object('nome', n.nome, 'slug', n.slug, 'area', n.area, 'whatsapp', n.whatsapp))
   from public.orcamentos o join public.negocios n on n.id = o.negocio_id left join public.profissionais p on p.id = o.profissional_id
   where o.codigo = p_codigo $$;

create or replace function public.avaliar(p_codigo text, p_nota int, p_comentario text) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare a public.agendamentos;
begin
  select * into a from public.agendamentos where codigo = p_codigo;
  if a.id is null then raise exception 'Agendamento não encontrado.' using errcode = 'P0001'; end if;
  if a.status in ('cancelado','faltou') or (a.status <> 'concluido' and a.inicio > now()) then
    raise exception 'Você pode avaliar depois do atendimento.' using errcode = 'P0001'; end if;
  if p_nota is null or p_nota not between 1 and 5 then raise exception 'Escolha de 1 a 5 estrelas.' using errcode = 'P0001'; end if;
  insert into public.avaliacoes (negocio_id, agendamento_id, profissional_id, nota, comentario)
  values (a.negocio_id, a.id, a.profissional_id, p_nota, nullif(left(trim(coalesce(p_comentario, '')), 500), ''))
  on conflict (agendamento_id) do nothing;
  if not found then raise exception 'Você já avaliou este atendimento. Obrigado!' using errcode = 'P0001'; end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.ver_agendamento(p_codigo text) returns json
language sql stable security definer set search_path = public as
$$
  select json_build_object(
    'codigo', a.codigo, 'status', a.status, 'inicio', a.inicio, 'fim', a.fim, 'remarcacoes', a.remarcacoes, 'cancelado_por', a.cancelado_por,
    'servico', s.nome, 'servico_id', s.id, 'duracao_min', s.duracao_min, 'preco_centavos', s.preco_centavos, 'cuidados', s.cuidados,
    'cliente', split_part(c.nome, ' ', 1), 'profissional', p.nome, 'profissional_id', p.id,
    'limite_remarcar_horas', n.limite_remarcar_horas,
    'pode_mudar', a.status in ('marcado','confirmado') and a.inicio - now() >= make_interval(hours => n.limite_remarcar_horas),
    'confirmado_cliente', a.confirmado_cliente_em is not null,
    'sinal_centavos', a.sinal_centavos, 'sinal_status', a.sinal_status,
    'pix', case when a.sinal_status = 'pendente' and n.chave_pix is not null then
             json_build_object('chave', n.chave_pix, 'nome', coalesce(n.pix_nome, left(n.nome, 25)), 'cidade', coalesce(n.pix_cidade, left(coalesce(n.cidade, 'SAO PAULO'), 15))) end,
    'avaliado', exists (select 1 from public.avaliacoes v where v.agendamento_id = a.id),
    'negocio', json_build_object('nome', n.nome, 'slug', n.slug, 'area', n.area, 'bairro', n.bairro, 'cidade', n.cidade,
                                 'endereco', n.endereco, 'whatsapp', n.whatsapp, 'fuso', n.fuso),
    'ficha_assinada', exists (select 1 from public.fichas f where f.agendamento_id = a.id))
  from public.agendamentos a
  join public.servicos s on s.id = a.servico_id
  join public.clientes c on c.id = a.cliente_id
  join public.negocios n on n.id = a.negocio_id
  join public.profissionais p on p.id = a.profissional_id
  where a.codigo = p_codigo
$$;

create or replace function public._resumo_avaliacoes(p_negocio uuid) returns json
language sql stable security definer set search_path = public as
$$ select json_build_object(
     'media', (select round(avg(nota)::numeric, 1) from public.avaliacoes where negocio_id = p_negocio and publica),
     'total', (select count(*) from public.avaliacoes where negocio_id = p_negocio and publica),
     'ultimas', coalesce((select json_agg(x) from (
        select split_part(c.nome, ' ', 1) as nome, v.nota, v.comentario, v.criado_em, p.nome as profissional
        from public.avaliacoes v join public.agendamentos a on a.id = v.agendamento_id join public.clientes c on c.id = a.cliente_id
        left join public.profissionais p on p.id = v.profissional_id
        where v.negocio_id = p_negocio and v.publica and v.comentario is not null order by v.criado_em desc limit 10) x), '[]'::json)) $$;

create or replace function public.pagina_publica(p_slug text) returns json
language plpgsql stable security definer set search_path = public as
$$
declare n public.negocios;
begin
  n := public._negocio_ativo(p_slug);
  if n.id is null then return null; end if;
  return json_build_object(
    'nome', n.nome, 'slug', n.slug, 'area', n.area, 'cidade', n.cidade, 'bairro', n.bairro, 'bio', n.bio, 'instagram', n.instagram,
    'endereco', n.endereco, 'whatsapp', n.whatsapp, 'dias_a_frente', n.dias_a_frente, 'sinal_pct', n.sinal_pct,
    'parceiro', n.plano = 'parceiro',
    'servicos', coalesce((select json_agg(json_build_object('id', s.id, 'nome', s.nome, 'duracao_min', s.duracao_min,
                 'preco_centavos', s.preco_centavos, 'descricao', s.descricao) order by s.ordem, s.criado_em)
                 from public.servicos s where s.negocio_id = n.id and s.ativo
                   and exists (select 1 from public.profissional_servicos ps where ps.servico_id = s.id and public._pode_atender(ps.profissional_id, s.id))), '[]'::json),
    'profissionais', coalesce((select json_agg(json_build_object('id', p.id, 'nome', p.nome, 'cor', p.cor,
                 'servicos', (select coalesce(json_agg(ps.servico_id), '[]'::json) from public.profissional_servicos ps where ps.profissional_id = p.id),
                 'dias', (select coalesce(json_agg(e.dia_semana), '[]'::json) from public.expediente e where e.profissional_id = p.id)) order by p.ordem, p.criado_em)
                 from public.profissionais p where p.negocio_id = n.id and p.ativo and p.atende), '[]'::json),
    'portfolio', coalesce((select json_agg(json_build_object('caminho', f.caminho, 'estilo', f.estilo, 'legenda', f.legenda, 'profissional', p.nome) order by f.ordem, f.criado_em desc)
                 from public.portfolio f left join public.profissionais p on p.id = f.profissional_id where f.negocio_id = n.id), '[]'::json),
    'avaliacoes', public._resumo_avaliacoes(n.id)
  );
end $$;

-- vitrine: negócios do plano Parceiro em dia, por área e cidade
create or replace function public.vitrine(p_area text default null, p_cidade text default null) returns json
language sql stable security definer set search_path = public as
$$ select coalesce(json_agg(x order by x.media desc nulls last, x.total desc), '[]'::json) from (
     select n.nome, n.slug, n.area, n.bairro, n.cidade, n.bio,
            (select round(avg(nota)::numeric, 1) from public.avaliacoes v where v.negocio_id = n.id and v.publica) as media,
            (select count(*) from public.avaliacoes v where v.negocio_id = n.id and v.publica) as total,
            (select f.caminho from public.portfolio f where f.negocio_id = n.id order by f.ordem, f.criado_em desc limit 1) as foto
     from public.negocios n
     where n.plano = 'parceiro' and coalesce(n.assinatura_status, 'active') in ('active','trialing','past_due')
       and (p_area is null or n.area = p_area)
       and (p_cidade is null or lower(n.cidade) like '%' || lower(trim(p_cidade)) || '%')
     limit 60) x $$;

-- ---------- Storage: portfólio público e referências privadas ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio', 'portfolio', true, 3145728, array['image/jpeg','image/png','image/webp']),
       ('referencias', 'referencias', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "tez portfolio envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio' and (storage.foldername(name))[1] = public.meu_negocio()::text and public.meu_papel() in ('dono','recepcao'));
create policy "tez portfolio apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio' and (storage.foldername(name))[1] = public.meu_negocio()::text and public.meu_papel() in ('dono','recepcao'));
-- qualquer pessoa manda referência para um negócio ativo; só a equipe daquele negócio vê
create policy "tez referencias envia" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'referencias' and exists (select 1 from public.negocios n where n.id::text = (storage.foldername(name))[1]));
create policy "tez referencias ve" on storage.objects for select to authenticated
  using (bucket_id = 'referencias' and (storage.foldername(name))[1] = public.meu_negocio()::text);

revoke execute on function public._calcula_sinal(), public._resumo_avaliacoes(uuid) from public, anon, authenticated;
revoke execute on function public.usar_sessao_pacote(uuid, uuid), public.usar_vale(text, int), public.confirmar_presenca(text),
  public.entrar_lista_espera(text, uuid, date, text, text, uuid), public.pedir_orcamento(text, text, text, text, text, text, text[], uuid),
  public.ver_orcamento(text), public.avaliar(text, int, text), public.vitrine(text, text) from public;
grant execute on function public.confirmar_presenca(text), public.entrar_lista_espera(text, uuid, date, text, text, uuid),
  public.pedir_orcamento(text, text, text, text, text, text, text[], uuid), public.ver_orcamento(text), public.avaliar(text, int, text),
  public.vitrine(text, text) to anon, authenticated;
grant execute on function public.usar_sessao_pacote(uuid, uuid), public.usar_vale(text, int) to authenticated;
revoke execute on function public.usar_sessao_pacote(uuid, uuid), public.usar_vale(text, int) from anon;

-- a página pública passa a devolver o id do negócio (usado na pasta das fotos de referência)
do $$
declare d text;
begin
  select pg_get_functiondef('public.pagina_publica(text)'::regprocedure) into d;
  d := replace(d, '''nome'', n.nome, ''slug'', n.slug,', '''id'', n.id, ''nome'', n.nome, ''slug'', n.slug,');
  execute d;
end $$;
