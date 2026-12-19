-- Tez Agência · banco, etapa 5: planos e assinatura (Stripe).
-- Os campos da assinatura só são gravados pelo webhook do Stripe (chave de serviço). O dono só lê.

alter table public.negocios
  add column periodo text check (periodo in ('mensal','anual')),
  add column assinatura_status text,
  add column assinatura_ate timestamptz,
  add column cancela_no_fim boolean not null default false,
  add column stripe_customer_id text unique,
  add column stripe_subscription_id text unique;

-- o link fica no ar no teste de 14 dias ou com assinatura em dia (com tolerância enquanto o Stripe tenta cobrar de novo)
create or replace function public._negocio_ativo(p_slug text) returns public.negocios
language sql stable security definer set search_path = public as
$$ select * from public.negocios where slug = lower(p_slug)
     and ((plano = 'teste' and teste_ate >= current_date)
          or (plano in ('solo','estudio','parceiro') and coalesce(assinatura_status, 'active') in ('active','trialing','past_due'))) $$;

-- recursos por plano (o teste grátis libera o mesmo que o Estúdio)
create or replace function public.limite_profissionais(p_plano text) returns int
language sql immutable as
$$ select case p_plano when 'solo' then 1 when 'parceiro' then null else 5 end $$;

create or replace function public.plano_tem(p_plano text, p_recurso text) returns boolean
language sql immutable as
$$ select case p_recurso
     when 'estoque' then p_plano in ('teste','estudio','parceiro')
     when 'comissoes' then p_plano in ('teste','estudio','parceiro')
     when 'equipe' then p_plano in ('teste','estudio','parceiro')
     else true end $$;

create or replace function public._limite_equipe() returns trigger language plpgsql security definer set search_path = public as
$$
declare pl text; lim int; qtd int;
begin
  if not (new.ativo and new.atende) then return new; end if;
  if tg_op = 'UPDATE' and old.ativo and old.atende then return new; end if;
  select plano into pl from public.negocios where id = new.negocio_id;
  lim := public.limite_profissionais(pl);
  if lim is null then return new; end if;
  select count(*) into qtd from public.profissionais where negocio_id = new.negocio_id and ativo and atende and id <> new.id;
  if qtd >= lim then
    raise exception 'O seu plano permite até % % atendendo. Troque de plano para adicionar mais gente.', lim, case when lim = 1 then 'pessoa' else 'pessoas' end using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger limite_equipe before insert or update on public.profissionais for each row execute function public._limite_equipe();

create or replace function public._estoque_no_plano() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  if not public.plano_tem((select plano from public.negocios where id = new.negocio_id), 'estoque') then
    raise exception 'O controle de estoque faz parte dos planos Estúdio e Parceiro.' using errcode = 'P0001'; end if;
  return new; end $$;
create trigger estoque_no_plano before insert on public.materiais for each row execute function public._estoque_no_plano();
create trigger estoque_no_plano before insert on public.lotes for each row execute function public._estoque_no_plano();

revoke execute on function public._limite_equipe(), public._estoque_no_plano() from public, anon, authenticated;
grant execute on function public.limite_profissionais(text), public.plano_tem(text, text) to authenticated;
revoke execute on function public._negocio_ativo(text) from public, anon, authenticated;

alter function public.limite_profissionais(text) set search_path = public;
alter function public.plano_tem(text, text) set search_path = public;
alter function public._protege_dono() set search_path = public;
