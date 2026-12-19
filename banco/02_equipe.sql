-- Tez Agência · banco, etapa 2: equipe e agenda por profissional.
-- Cada negócio tem profissionais (o dono é o primeiro). Serviços, horários e agendamentos passam a ser por profissional.
-- Papéis: dono (tudo), recepcao (agenda de todos, sem mexer em configuração), profissional (só a própria agenda).

create table public.profissionais (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 60),
  cor text not null default '#d62976' check (cor ~ '^#[0-9a-f]{6}$'),
  papel text not null default 'profissional' check (papel in ('dono','profissional','recepcao')),
  atende boolean not null default true,
  comissao_pct numeric(5,2) not null default 0 check (comissao_pct between 0 and 100),
  email text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 120),
  usuario_id uuid references auth.users(id) on delete set null,
  ativo boolean not null default true,
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);
create index on public.profissionais (negocio_id);
create unique index profissionais_email_negocio on public.profissionais (negocio_id, lower(email)) where ativo and email is not null;
-- uma pessoa com login participa de um negócio só
create unique index profissionais_usuario_unico on public.profissionais (usuario_id) where ativo and usuario_id is not null;

create table public.profissional_servicos (
  profissional_id uuid not null references public.profissionais(id) on delete cascade,
  servico_id uuid not null references public.servicos(id) on delete cascade,
  primary key (profissional_id, servico_id)
);

-- horários passam a ser de cada profissional (as tabelas ainda estão vazias)
alter table public.expediente drop constraint expediente_pkey;
alter table public.expediente add column profissional_id uuid not null references public.profissionais(id) on delete cascade;
alter table public.expediente add primary key (profissional_id, dia_semana);

alter table public.agendamentos add column profissional_id uuid not null references public.profissionais(id) on delete restrict;
alter table public.agendamentos drop constraint agendamentos_negocio_id_tstzrange_excl;
-- o mesmo profissional nunca tem dois horários sobrepostos; profissionais diferentes podem atender ao mesmo tempo
alter table public.agendamentos add constraint agendamentos_sem_sobreposicao
  exclude using gist (profissional_id with =, tstzrange(inicio, fim) with &&) where (status <> 'cancelado');
create index on public.agendamentos (profissional_id, inicio);

-- ---------- quem é quem ----------
create or replace function public.meu_negocio() returns uuid
language sql stable security definer set search_path = public as
$$ select coalesce(
     (select id from public.negocios where dono = auth.uid()),
     (select negocio_id from public.profissionais where usuario_id = auth.uid() and ativo limit 1)) $$;

create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as
$$ select case when exists (select 1 from public.negocios where dono = auth.uid()) then 'dono'
     else (select papel from public.profissionais where usuario_id = auth.uid() and ativo limit 1) end $$;

create or replace function public.meu_profissional() returns uuid
language sql stable security definer set search_path = public as
$$ select id from public.profissionais where usuario_id = auth.uid() and ativo and negocio_id = public.meu_negocio() limit 1 $$;

-- ---------- regras de acesso ----------
alter table public.profissionais enable row level security;
alter table public.profissional_servicos enable row level security;

drop policy "dono vê" on public.negocios;
drop policy "dono cria" on public.negocios;
revoke insert on public.negocios from authenticated; -- o negócio nasce pela função criar_negocio
create policy "equipe vê" on public.negocios for select to authenticated using (id = public.meu_negocio());

drop policy "dono" on public.servicos;
create policy "equipe vê" on public.servicos for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono cria" on public.servicos for insert to authenticated with check (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono');
create policy "dono edita" on public.servicos for update to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono') with check (negocio_id = public.meu_negocio());
create policy "dono apaga" on public.servicos for delete to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono');

drop policy "dono" on public.expediente;
create policy "equipe vê" on public.expediente for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono cria" on public.expediente for insert to authenticated with check (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono'
  and exists (select 1 from public.profissionais p where p.id = profissional_id and p.negocio_id = public.meu_negocio()));
create policy "dono edita" on public.expediente for update to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono')
  with check (negocio_id = public.meu_negocio() and exists (select 1 from public.profissionais p where p.id = profissional_id and p.negocio_id = public.meu_negocio()));
create policy "dono apaga" on public.expediente for delete to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono');

create policy "equipe vê" on public.profissionais for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono cria" on public.profissionais for insert to authenticated with check (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono' and papel <> 'dono');
create policy "dono edita" on public.profissionais for update to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono')
  with check (negocio_id = public.meu_negocio());
-- quem tem login só entra pelo convite; o dono não liga contas de outras pessoas nem cria outro dono
revoke insert, update on public.profissionais from authenticated;
grant insert (negocio_id, nome, cor, papel, atende, comissao_pct, email, ativo, ordem) on public.profissionais to authenticated;
grant update (nome, cor, papel, atende, comissao_pct, email, ativo, ordem) on public.profissionais to authenticated;
create or replace function public._protege_dono() returns trigger language plpgsql as
$$ begin
  if old.papel = 'dono' and (new.papel <> 'dono' or not new.ativo) then raise exception 'O dono não pode ser removido da equipe.' using errcode = 'P0001'; end if;
  if old.papel <> 'dono' and new.papel = 'dono' then raise exception 'Só existe um dono por negócio.' using errcode = 'P0001'; end if;
  if new.email is distinct from old.email and old.usuario_id is not null then new.usuario_id := null; end if; -- trocou o e-mail: o convite vale de novo
  if not new.ativo then new.usuario_id := null; end if; -- removido da equipe perde o acesso
  return new; end $$;
create trigger protege_dono before update on public.profissionais for each row execute function public._protege_dono();

create policy "equipe vê" on public.profissional_servicos for select to authenticated
  using (exists (select 1 from public.profissionais p where p.id = profissional_id and p.negocio_id = public.meu_negocio()));
create policy "dono liga" on public.profissional_servicos for insert to authenticated with check (public.meu_papel() = 'dono'
  and exists (select 1 from public.profissionais p where p.id = profissional_id and p.negocio_id = public.meu_negocio())
  and exists (select 1 from public.servicos s where s.id = servico_id and s.negocio_id = public.meu_negocio()));
create policy "dono desliga" on public.profissional_servicos for delete to authenticated using (public.meu_papel() = 'dono'
  and exists (select 1 from public.profissionais p where p.id = profissional_id and p.negocio_id = public.meu_negocio()));

drop policy "dono" on public.clientes;
create policy "equipe vê" on public.clientes for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono e recepção cadastram" on public.clientes for insert to authenticated with check (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'));
create policy "dono e recepção editam" on public.clientes for update to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'))
  with check (negocio_id = public.meu_negocio());

drop policy "dono" on public.agendamentos;
create policy "agenda" on public.agendamentos for select to authenticated
  using (negocio_id = public.meu_negocio() and (public.meu_papel() in ('dono','recepcao') or profissional_id = public.meu_profissional()));
create policy "dono e recepção marcam" on public.agendamentos for insert to authenticated
  with check (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao')
    and exists (select 1 from public.profissionais p where p.id = profissional_id and p.negocio_id = public.meu_negocio()));
create policy "atualiza" on public.agendamentos for update to authenticated
  using (negocio_id = public.meu_negocio() and (public.meu_papel() in ('dono','recepcao') or profissional_id = public.meu_profissional()))
  with check (negocio_id = public.meu_negocio() and exists (select 1 from public.profissionais p where p.id = profissional_id and p.negocio_id = public.meu_negocio()));
-- da equipe, só o status e a observação mudam; horário e profissional mudam pela remarcação
revoke update on public.agendamentos from authenticated;
grant update (status, observacao) on public.agendamentos to authenticated;

drop policy "dono lê" on public.fichas;
create policy "ficha" on public.fichas for select to authenticated using (negocio_id = public.meu_negocio()
  and (public.meu_papel() in ('dono','recepcao') or exists (select 1 from public.agendamentos a where a.id = agendamento_id and a.profissional_id = public.meu_profissional())));

revoke all on public.profissionais, public.profissional_servicos from anon;

-- ---------- primeira configuração em uma chamada só ----------
create or replace function public.criar_negocio(p jsonb) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare uid uuid := auth.uid(); n_id uuid; pro_id uuid; s jsonb; s_id uuid; e jsonb; v_slug text := lower(trim(p->>'slug'));
begin
  if uid is null then raise exception 'Entre na sua conta para continuar.' using errcode = 'P0001'; end if;
  if public.meu_negocio() is not null then raise exception 'Esta conta já participa de um negócio.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.negocios where negocios.slug = v_slug) then
    raise exception 'Esse endereço de link já está em uso. Escolha outro.' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(p->'servicos', '[]')) = 0 then raise exception 'Cadastre pelo menos um serviço.' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(p->'expediente', '[]')) = 0 then raise exception 'Marque pelo menos um dia de atendimento.' using errcode = 'P0001'; end if;

  insert into public.negocios (dono, nome, slug, area, whatsapp, bairro, cidade)
  values (uid, trim(p->>'nome'), v_slug, p->>'area', nullif(regexp_replace(coalesce(p->>'whatsapp', ''), '\D', '', 'g'), ''),
          nullif(trim(p->>'bairro'), ''), nullif(trim(p->>'cidade'), ''))
  returning id into n_id;
  insert into public.profissionais (negocio_id, nome, papel, usuario_id, email, cor)
  values (n_id, coalesce(nullif(trim(p->>'seu_nome'), ''), 'Eu'), 'dono', uid, (select email from auth.users where id = uid),
          case p->>'area' when 'clinica' then '#2f6f62' when 'micro' then '#9c4f62' when 'piercing' then '#6d4ae0' else '#d62976' end)
  returning id into pro_id;
  for s in select * from jsonb_array_elements(p->'servicos') loop
    insert into public.servicos (negocio_id, nome, duracao_min, preco_centavos, ordem)
    values (n_id, trim(s->>'nome'), (s->>'duracao_min')::int, (s->>'preco_centavos')::int, coalesce((s->>'ordem')::int, 0))
    returning id into s_id;
    insert into public.profissional_servicos values (pro_id, s_id);
  end loop;
  for e in select * from jsonb_array_elements(p->'expediente') loop
    insert into public.expediente (negocio_id, profissional_id, dia_semana, abre, fecha)
    values (n_id, pro_id, (e->>'dia_semana')::smallint, (e->>'abre')::time, (e->>'fecha')::time);
  end loop;
  return json_build_object('id', n_id, 'slug', v_slug);
end $$;

-- ---------- convite: a pessoa cria a conta com o e-mail convidado e aceita ----------
create or replace function public.meus_convites() returns json
language sql stable security definer set search_path = public as
$$ select coalesce(json_agg(json_build_object('id', p.id, 'negocio', n.nome, 'area', n.area, 'papel', p.papel)), '[]'::json)
   from public.profissionais p join public.negocios n on n.id = p.negocio_id
   where p.ativo and p.usuario_id is null and lower(p.email) = lower(auth.jwt()->>'email') $$;

create or replace function public.aceitar_convite(p_id uuid) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare pr public.profissionais;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para aceitar o convite.' using errcode = 'P0001'; end if;
  if public.meu_negocio() is not null then raise exception 'Esta conta já participa de um negócio. Use outro e-mail para entrar nesta equipe.' using errcode = 'P0001'; end if;
  select * into pr from public.profissionais where id = p_id and ativo and usuario_id is null and lower(email) = lower(auth.jwt()->>'email');
  if pr.id is null then raise exception 'Convite não encontrado. Peça para o dono conferir o seu e-mail.' using errcode = 'P0001'; end if;
  update public.profissionais set usuario_id = auth.uid() where id = pr.id;
  return json_build_object('ok', true);
end $$;

-- ---------- link público com profissionais ----------
drop function public.horarios_livres(text, uuid, date);
drop function public.agendar(text, uuid, date, text, text, text, text, date, boolean);

create or replace function public._pode_atender(p_pro uuid, p_servico uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.profissional_servicos ps join public.profissionais p on p.id = ps.profissional_id
                  where ps.profissional_id = p_pro and ps.servico_id = p_servico and p.ativo and p.atende) $$;

-- horários de um profissional num dia (hora local) que cabem o serviço e estão livres
create or replace function public._livres_do(n public.negocios, p_pro uuid, s public.servicos, p_data date) returns setof time
language plpgsql stable security definer set search_path = public as
$$
declare e public.expediente; t time; v_ini timestamptz; v_fim timestamptz;
begin
  select * into e from public.expediente where profissional_id = p_pro and dia_semana = extract(dow from p_data);
  if e.profissional_id is null then return; end if;
  t := e.abre;
  while t + make_interval(mins => s.duracao_min) <= e.fecha and t >= e.abre loop
    v_ini := (p_data + t) at time zone n.fuso;
    v_fim := v_ini + make_interval(mins => s.duracao_min);
    if v_ini >= now() + make_interval(hours => n.antecedencia_horas)
       and not exists (select 1 from public.agendamentos a where a.profissional_id = p_pro and a.status <> 'cancelado'
                       and tstzrange(a.inicio, a.fim) && tstzrange(v_ini, v_fim)) then
      return next t;
    end if;
    exit when t + make_interval(mins => n.intervalo_min) <= t;
    t := t + make_interval(mins => n.intervalo_min);
  end loop;
end $$;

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
                 from public.servicos s where s.negocio_id = n.id and s.ativo
                   and exists (select 1 from public.profissional_servicos ps where ps.servico_id = s.id and public._pode_atender(ps.profissional_id, s.id))), '[]'::json),
    'profissionais', coalesce((select json_agg(json_build_object('id', p.id, 'nome', p.nome, 'cor', p.cor,
                 'servicos', (select coalesce(json_agg(ps.servico_id), '[]'::json) from public.profissional_servicos ps where ps.profissional_id = p.id),
                 'dias', (select coalesce(json_agg(e.dia_semana), '[]'::json) from public.expediente e where e.profissional_id = p.id)) order by p.ordem, p.criado_em)
                 from public.profissionais p where p.negocio_id = n.id and p.ativo and p.atende), '[]'::json)
  );
end $$;

create or replace function public.horarios_livres(p_slug text, p_servico uuid, p_data date, p_profissional uuid default null) returns setof text
language plpgsql stable security definer set search_path = public as
$$
declare n public.negocios; s public.servicos;
begin
  n := public._negocio_ativo(p_slug);
  if n.id is null or p_data < (now() at time zone n.fuso)::date or p_data > current_date + n.dias_a_frente then return; end if;
  select * into s from public.servicos where id = p_servico and negocio_id = n.id and ativo;
  if s.id is null then return; end if;
  return query
    select distinct to_char(h, 'HH24:MI') from public.profissionais p, lateral public._livres_do(n, p.id, s, p_data) h
    where p.negocio_id = n.id and (p_profissional is null or p.id = p_profissional) and public._pode_atender(p.id, s.id)
    order by 1;
end $$;

create or replace function public.agendar(p_slug text, p_servico uuid, p_data date, p_hora text,
  p_nome text, p_whatsapp text, p_email text, p_nascimento date, p_aceite boolean, p_profissional uuid default null) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare n public.negocios; s public.servicos; c_id uuid; zap text; ini timestamptz; ag public.agendamentos; pro uuid;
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
  if p_hora !~ '^[0-2][0-9]:[0-5][0-9]$' then raise exception 'Escolha um horário da lista.' using errcode = 'P0001'; end if;

  -- o profissional escolhido, ou o primeiro livre nesse horário
  select p.id into pro from public.profissionais p
   where p.negocio_id = n.id and (p_profissional is null or p.id = p_profissional) and public._pode_atender(p.id, s.id)
     and p_hora::time in (select public._livres_do(n, p.id, s, p_data))
   order by p.ordem, p.criado_em limit 1;
  if pro is null or p_data < (now() at time zone n.fuso)::date or p_data > current_date + n.dias_a_frente then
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
    insert into public.agendamentos (negocio_id, servico_id, cliente_id, profissional_id, inicio, fim)
    values (n.id, s.id, c_id, pro, ini, ini + make_interval(mins => s.duracao_min)) returning * into ag;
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
    'cliente', split_part(c.nome, ' ', 1), 'profissional', p.nome,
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

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.pagina_publica(text), public.horarios_livres(text, uuid, date, uuid),
  public.agendar(text, uuid, date, text, text, text, text, date, boolean, uuid),
  public.ver_agendamento(text), public.enviar_ficha(text, text, jsonb, text) to anon, authenticated;
grant execute on function public.slug_livre(text), public.meu_negocio(), public.meu_papel(), public.meu_profissional(),
  public.criar_negocio(jsonb), public.meus_convites(), public.aceitar_convite(uuid) to authenticated;
