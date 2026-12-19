-- Tez Agência · banco, etapa 3: área do cliente, remarcação, cancelamento e cuidados depois do procedimento.

alter table public.negocios add column limite_remarcar_horas int not null default 24 check (limite_remarcar_horas between 0 and 168);
grant update (limite_remarcar_horas) on public.negocios to authenticated;

alter table public.servicos add column cuidados text check (char_length(cuidados) <= 2000);

alter table public.agendamentos add column remarcacoes int not null default 0,
  add column cancelado_por text check (cancelado_por in ('cliente','equipe'));

-- a equipe do negócio (dono ou recepção) pode remarcar e cancelar a qualquer hora; o cliente, só até o limite
create or replace function public._equipe_do(p_negocio uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select auth.uid() is not null and public.meu_negocio() = p_negocio and public.meu_papel() in ('dono','recepcao') $$;

create or replace function public.ver_agendamento(p_codigo text) returns json
language sql stable security definer set search_path = public as
$$
  select json_build_object(
    'codigo', a.codigo, 'status', a.status, 'inicio', a.inicio, 'fim', a.fim, 'remarcacoes', a.remarcacoes, 'cancelado_por', a.cancelado_por,
    'servico', s.nome, 'servico_id', s.id, 'duracao_min', s.duracao_min, 'preco_centavos', s.preco_centavos, 'cuidados', s.cuidados,
    'cliente', split_part(c.nome, ' ', 1), 'profissional', p.nome, 'profissional_id', p.id,
    'limite_remarcar_horas', n.limite_remarcar_horas,
    'pode_mudar', a.status in ('marcado','confirmado') and a.inicio - now() >= make_interval(hours => n.limite_remarcar_horas),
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

-- todos os horários do mesmo cliente no mesmo negócio (quem tem o código de um vê os outros)
create or replace function public.meus_horarios(p_codigo text) returns json
language sql stable security definer set search_path = public as
$$
  select coalesce(json_agg(json_build_object('codigo', b.codigo, 'inicio', b.inicio, 'status', b.status, 'servico', s.nome, 'profissional', p.nome,
           'ficha_assinada', exists (select 1 from public.fichas f where f.agendamento_id = b.id)) order by b.inicio desc), '[]'::json)
  from public.agendamentos a
  join public.agendamentos b on b.cliente_id = a.cliente_id and b.negocio_id = a.negocio_id and b.id <> a.id
  join public.servicos s on s.id = b.servico_id
  join public.profissionais p on p.id = b.profissional_id
  where a.codigo = p_codigo and b.inicio > now() - interval '1 year'
$$;

create or replace function public.remarcar(p_codigo text, p_data date, p_hora text, p_profissional uuid default null) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare a public.agendamentos; n public.negocios; s public.servicos; equipe boolean; pro uuid; ini timestamptz;
begin
  select * into a from public.agendamentos where codigo = p_codigo for update;
  if a.id is null then raise exception 'Agendamento não encontrado.' using errcode = 'P0001'; end if;
  select * into n from public.negocios where id = a.negocio_id;
  equipe := public._equipe_do(a.negocio_id);
  if a.status not in ('marcado','confirmado') then raise exception 'Este horário não pode mais ser remarcado.' using errcode = 'P0001'; end if;
  if not equipe then
    if (public._negocio_ativo(n.slug)).id is null then
      raise exception 'Este link de agendamento não está ativo.' using errcode = 'P0001'; end if;
    if a.inicio - now() < make_interval(hours => n.limite_remarcar_horas) then
      raise exception 'Faltam menos de % horas para o seu horário. Para remarcar, fale com o negócio pelo WhatsApp.', n.limite_remarcar_horas using errcode = 'P0001'; end if;
    if a.remarcacoes >= 3 then raise exception 'Este horário já foi remarcado 3 vezes. Fale com o negócio pelo WhatsApp.' using errcode = 'P0001'; end if;
    if p_data > current_date + n.dias_a_frente then raise exception 'Escolha uma data mais próxima.' using errcode = 'P0001'; end if;
  end if;
  if p_hora !~ '^[0-2][0-9]:[0-5][0-9]$' then raise exception 'Escolha um horário da lista.' using errcode = 'P0001'; end if;
  select * into s from public.servicos where id = a.servico_id;

  -- libera o horário atual enquanto procura o novo; se nada servir, a transação inteira volta atrás
  update public.agendamentos set status = 'cancelado' where id = a.id;
  select p.id into pro from public.profissionais p
   where p.negocio_id = n.id and (p_profissional is null or p.id = p_profissional) and public._pode_atender(p.id, s.id)
     and p_hora::time in (select public._livres_do(n, p.id, s, p_data))
   order by (p.id = a.profissional_id) desc, p.ordem, p.criado_em limit 1;
  if pro is null then raise exception 'Esse horário acabou de ser ocupado. Escolha outro.' using errcode = 'P0001'; end if;

  ini := (p_data + p_hora::time) at time zone n.fuso;
  update public.agendamentos set inicio = ini, fim = ini + make_interval(mins => s.duracao_min), profissional_id = pro,
         status = 'marcado', remarcacoes = remarcacoes + 1
   where id = a.id;
  return json_build_object('codigo', a.codigo);
end $$;

create or replace function public.cancelar(p_codigo text) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare a public.agendamentos; n public.negocios; equipe boolean;
begin
  select * into a from public.agendamentos where codigo = p_codigo for update;
  if a.id is null then raise exception 'Agendamento não encontrado.' using errcode = 'P0001'; end if;
  if a.status not in ('marcado','confirmado') then raise exception 'Este horário não pode mais ser cancelado.' using errcode = 'P0001'; end if;
  select * into n from public.negocios where id = a.negocio_id;
  equipe := public._equipe_do(a.negocio_id);
  if not equipe and a.inicio - now() < make_interval(hours => n.limite_remarcar_horas) then
    raise exception 'Faltam menos de % horas para o seu horário. Para cancelar, fale com o negócio pelo WhatsApp.', n.limite_remarcar_horas using errcode = 'P0001'; end if;
  update public.agendamentos set status = 'cancelado', cancelado_por = case when equipe then 'equipe' else 'cliente' end where id = a.id;
  return json_build_object('ok', true);
end $$;

revoke execute on function public._equipe_do(uuid), public.ver_agendamento(text), public.meus_horarios(text),
  public.remarcar(text, date, text, uuid), public.cancelar(text) from public, anon, authenticated;
grant execute on function public.ver_agendamento(text), public.meus_horarios(text), public.remarcar(text, date, text, uuid), public.cancelar(text)
  to anon, authenticated;
