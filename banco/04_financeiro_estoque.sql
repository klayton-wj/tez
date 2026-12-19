-- Tez Agência · banco, etapa 4: financeiro e estoque.
-- Financeiro: o valor cobrado entra quando o atendimento é concluído; despesas e outras entradas são lançadas à mão.
-- Estoque: material com lotes e validade; cada baixa fica ligada ao atendimento em que o lote foi usado.

-- ---------- financeiro ----------
alter table public.agendamentos add column valor_centavos int check (valor_centavos between 0 and 10000000),
  add column forma_pagamento text check (forma_pagamento in ('pix','cartao','dinheiro','outro')),
  add column concluido_em timestamptz;
grant update (valor_centavos, forma_pagamento) on public.agendamentos to authenticated;

-- ao concluir sem valor informado, vale o preço do serviço; ao sair de concluído, o valor deixa de contar
create or replace function public._ao_concluir() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  if new.status = 'concluido' and old.status <> 'concluido' then
    new.concluido_em := now();
    if new.valor_centavos is null then new.valor_centavos := (select preco_centavos from public.servicos where id = new.servico_id); end if;
  elsif new.status <> 'concluido' and old.status = 'concluido' then
    new.concluido_em := null;
  end if;
  return new; end $$;
create trigger ao_concluir before update on public.agendamentos for each row execute function public._ao_concluir();

create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  tipo text not null check (tipo in ('entrada','despesa')),
  descricao text not null check (char_length(descricao) between 2 and 120),
  categoria text not null default 'outros' check (categoria in ('aluguel','material','contas','marketing','equipe','impostos','vendas','outros')),
  valor_centavos int not null check (valor_centavos between 1 and 100000000),
  data date not null default current_date,
  forma_pagamento text check (forma_pagamento in ('pix','cartao','dinheiro','outro')),
  criado_em timestamptz not null default now()
);
create index on public.lancamentos (negocio_id, data);
alter table public.lancamentos enable row level security;
create policy "dono" on public.lancamentos for all to authenticated
  using (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono')
  with check (negocio_id = public.meu_negocio() and public.meu_papel() = 'dono');
revoke all on public.lancamentos from anon;

-- resumo do mês, só para o dono
create or replace function public.resumo_financeiro(p_mes date) returns json
language plpgsql stable security definer set search_path = public as
$$
declare v_neg uuid := public.meu_negocio(); v_ini date := date_trunc('month', p_mes)::date; v_fim date := (date_trunc('month', p_mes) + interval '1 month')::date;
  v_fuso text; r json;
begin
  if v_neg is null or public.meu_papel() <> 'dono' then raise exception 'Só o dono vê o financeiro.' using errcode = 'P0001'; end if;
  select n.fuso into v_fuso from public.negocios n where n.id = v_neg;
  with ag as (
    select a.*, (a.inicio at time zone v_fuso)::date as dia, p.nome as pro_nome, p.cor as pro_cor, p.comissao_pct
    from public.agendamentos a join public.profissionais p on p.id = a.profissional_id
    where a.negocio_id = v_neg and (a.inicio at time zone v_fuso)::date   >= v_ini and (a.inicio at time zone v_fuso)::date < v_fim
  ), conc as (select * from ag where status = 'concluido'),
  lan as (select * from public.lancamentos l where l.negocio_id = v_neg and l.data   >= v_ini and l.data < v_fim)
  select json_build_object(
    'mes', v_ini,
    'atendimentos', (select coalesce(sum(valor_centavos), 0) from conc),
    'qtd_concluidos', (select count(*) from conc),
    'sem_valor', (select count(*) from conc where valor_centavos is null),
    'outras_entradas', (select coalesce(sum(valor_centavos), 0) from lan where tipo = 'entrada'),
    'despesas', (select coalesce(sum(valor_centavos), 0) from lan where tipo = 'despesa'),
    'comissoes', (select coalesce(sum(round(coalesce(valor_centavos, 0) * comissao_pct / 100)), 0) from conc),
    'faltas', (select count(*) from ag where status = 'faltou'),
    'previstos', (select coalesce(sum(coalesce(s.preco_centavos, 0)), 0) from ag join public.servicos s on s.id = ag.servico_id where ag.status in ('marcado','confirmado')),
    'semanas', (select json_agg(json_build_object('de', w.de, 'ate', w.ate,
                  'valor', (select coalesce(sum(valor_centavos), 0) from conc where extract(day from conc.dia) between w.de and w.ate)
                         + (select coalesce(sum(valor_centavos), 0) from lan where tipo = 'entrada' and extract(day from lan.data) between w.de and w.ate)) order by w.de)
                from (values (1, 7), (8, 14), (15, 21), (22, 31)) w(de, ate)),
    'por_profissional', (select coalesce(json_agg(x order by x.valor desc), '[]'::json) from (
                  select pro_nome as nome, pro_cor as cor, comissao_pct, count(*) as qtd, coalesce(sum(valor_centavos), 0) as valor,
                         coalesce(sum(round(coalesce(valor_centavos, 0) * comissao_pct / 100)), 0) as comissao
                  from conc group by pro_nome, pro_cor, comissao_pct) x),
    'formas', (select coalesce(json_object_agg(f, v), '{}'::json) from (
                  select coalesce(forma_pagamento, 'sem') f, sum(valor_centavos) v from (
                    select forma_pagamento, valor_centavos from conc where valor_centavos is not null
                    union all select forma_pagamento, valor_centavos from lan where tipo = 'entrada') t group by 1) y)
  ) into r;
  return r;
end $$;

-- ---------- estoque ----------
create table public.materiais (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 80),
  categoria text not null default 'outro' check (categoria in ('tinta','pigmento','agulha','descartavel','joia','cosmetico','outro')),
  unidade text not null default 'un' check (unidade in ('un','ml','g','caixa','frasco','par','pacote')),
  minimo numeric(10,2) not null default 0 check (minimo >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index on public.materiais (negocio_id);

create table public.lotes (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  material_id uuid not null references public.materiais(id) on delete cascade,
  codigo text check (char_length(codigo) <= 40),
  validade date,
  quantidade numeric(10,2) not null default 0 check (quantidade >= 0),
  custo_centavos int check (custo_centavos >= 0),
  criado_em timestamptz not null default now()
);
create index on public.lotes (material_id);

create table public.movimentos (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  lote_id uuid not null references public.lotes(id) on delete cascade,
  tipo text not null check (tipo in ('entrada','saida','ajuste')),
  quantidade numeric(10,2) not null check (quantidade <> 0),
  agendamento_id uuid references public.agendamentos(id) on delete set null,
  usuario_id uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now()
);
create index on public.movimentos (agendamento_id);
create index on public.movimentos (lote_id);

alter table public.materiais enable row level security;
alter table public.lotes enable row level security;
alter table public.movimentos enable row level security;
create policy "equipe vê" on public.materiais for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono e recepção cadastram" on public.materiais for insert to authenticated with check (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao'));
create policy "dono e recepção editam" on public.materiais for update to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao')) with check (negocio_id = public.meu_negocio());
create policy "equipe vê" on public.lotes for select to authenticated using (negocio_id = public.meu_negocio());
create policy "dono e recepção editam" on public.lotes for update to authenticated using (negocio_id = public.meu_negocio() and public.meu_papel() in ('dono','recepcao')) with check (negocio_id = public.meu_negocio());
create policy "equipe vê" on public.movimentos for select to authenticated using (negocio_id = public.meu_negocio());
-- quantidade só muda pelas funções de entrada, baixa e ajuste (com registro)
revoke insert, update, delete on public.lotes, public.movimentos from authenticated;
grant update (codigo, validade) on public.lotes to authenticated;
revoke all on public.materiais, public.lotes, public.movimentos from anon;

create or replace function public.entrada_material(p_material uuid, p_quantidade numeric, p_lote text, p_validade date, p_custo int, p_lancar_despesa boolean) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare m public.materiais; l_id uuid;
begin
  select * into m from public.materiais where id = p_material and negocio_id = public.meu_negocio();
  if m.id is null or public.meu_papel() not in ('dono','recepcao') then raise exception 'Sem permissão para mexer no estoque.' using errcode = 'P0001'; end if;
  if coalesce(p_quantidade, 0) <= 0 then raise exception 'Informe a quantidade que chegou.' using errcode = 'P0001'; end if;
  insert into public.lotes (negocio_id, material_id, codigo, validade, quantidade, custo_centavos)
  values (m.negocio_id, m.id, nullif(trim(p_lote), ''), p_validade, p_quantidade, p_custo) returning id into l_id;
  insert into public.movimentos (negocio_id, lote_id, tipo, quantidade, usuario_id) values (m.negocio_id, l_id, 'entrada', p_quantidade, auth.uid());
  if p_lancar_despesa and coalesce(p_custo, 0) > 0 and public.meu_papel() = 'dono' then
    insert into public.lancamentos (negocio_id, tipo, descricao, categoria, valor_centavos)
    values (m.negocio_id, 'despesa', left('Compra: ' || m.nome, 120), 'material', p_custo);
  end if;
  return json_build_object('lote_id', l_id);
end $$;

-- baixa de material numa sessão: dono e recepção em qualquer uma; profissional só nas próprias
create or replace function public.dar_baixa(p_lote uuid, p_quantidade numeric, p_agendamento uuid) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare l public.lotes; a public.agendamentos;
begin
  select * into l from public.lotes where id = p_lote and negocio_id = public.meu_negocio() for update;
  if l.id is null then raise exception 'Lote não encontrado.' using errcode = 'P0001'; end if;
  if p_agendamento is not null then
    select * into a from public.agendamentos where id = p_agendamento and negocio_id = l.negocio_id;
    if a.id is null then raise exception 'Atendimento não encontrado.' using errcode = 'P0001'; end if;
    if public.meu_papel() = 'profissional' and a.profissional_id <> public.meu_profissional() then
      raise exception 'Você só pode dar baixa nos seus atendimentos.' using errcode = 'P0001'; end if;
  elsif public.meu_papel() not in ('dono','recepcao') then
    raise exception 'Sem permissão para mexer no estoque.' using errcode = 'P0001';
  end if;
  if coalesce(p_quantidade, 0) <= 0 then raise exception 'Informe a quantidade usada.' using errcode = 'P0001'; end if;
  if p_quantidade > l.quantidade then raise exception 'Esse lote só tem % no estoque.', l.quantidade using errcode = 'P0001'; end if;
  if l.validade is not null and l.validade < current_date then raise exception 'Este lote está vencido. Não use.' using errcode = 'P0001'; end if;
  update public.lotes set quantidade = quantidade - p_quantidade where id = l.id;
  insert into public.movimentos (negocio_id, lote_id, tipo, quantidade, agendamento_id, usuario_id)
  values (l.negocio_id, l.id, 'saida', -p_quantidade, p_agendamento, auth.uid());
  return json_build_object('restante', l.quantidade - p_quantidade);
end $$;

-- ajuste de contagem (perda, quebra, descarte de vencido)
create or replace function public.ajustar_lote(p_lote uuid, p_nova_quantidade numeric) returns json
language plpgsql volatile security definer set search_path = public as
$$
declare l public.lotes;
begin
  select * into l from public.lotes where id = p_lote and negocio_id = public.meu_negocio() for update;
  if l.id is null or public.meu_papel() not in ('dono','recepcao') then raise exception 'Sem permissão para mexer no estoque.' using errcode = 'P0001'; end if;
  if p_nova_quantidade is null or p_nova_quantidade < 0 then raise exception 'A quantidade não pode ser negativa.' using errcode = 'P0001'; end if;
  if p_nova_quantidade = l.quantidade then return json_build_object('ok', true); end if;
  update public.lotes set quantidade = p_nova_quantidade where id = l.id;
  insert into public.movimentos (negocio_id, lote_id, tipo, quantidade, usuario_id) values (l.negocio_id, l.id, 'ajuste', p_nova_quantidade - l.quantidade, auth.uid());
  return json_build_object('ok', true);
end $$;

revoke execute on function public._ao_concluir(), public.resumo_financeiro(date), public.entrada_material(uuid, numeric, text, date, int, boolean),
  public.dar_baixa(uuid, numeric, uuid), public.ajustar_lote(uuid, numeric) from public, anon, authenticated;
grant execute on function public.resumo_financeiro(date), public.entrada_material(uuid, numeric, text, date, int, boolean),
  public.dar_baixa(uuid, numeric, uuid), public.ajustar_lote(uuid, numeric) to authenticated;
