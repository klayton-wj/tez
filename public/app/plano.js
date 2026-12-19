// Plano e assinatura do negócio (cobrança pelo Stripe).
import { db } from './sb.js';
import { esc, $, $$, aviso, ocupado, endereco } from './util.js';

export const PLANOS = {
  solo: { nome: 'Solo', mensal: 49, anual: 490, para: 'Para quem atende sozinho.', itens: ['1 profissional atendendo', 'Agenda, link e ficha de anamnese', 'Remarcação pelo cliente', 'Financeiro do mês'] },
  estudio: { nome: 'Estúdio', mensal: 129, anual: 1290, para: 'Para quem tem equipe.', itens: ['Até 5 profissionais atendendo', 'Comissões e agenda por profissional', 'Estoque com lote e validade', 'Recepção com acesso à agenda'] },
  parceiro: { nome: 'Parceiro', mensal: 249, anual: 2490, para: 'Para crescer sem limite.', itens: ['Profissionais sem limite', 'Tudo do Estúdio', 'Selo Parceiro e destaque na vitrine (em breve)', 'Suporte prioritário'] },
};
const STATUS = { active: 'Em dia', trialing: 'Em dia (primeira cobrança no fim do teste)', past_due: 'Pagamento atrasado', canceled: 'Cancelada', unpaid: 'Não paga', incomplete: 'Aguardando pagamento' };
const real = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const data = (iso) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

// situação do plano em uma frase, para a faixa do painel
export function situacao(n, diasTeste) {
  if (n.plano === 'teste') return diasTeste >= 0
    ? { tipo: 'info', txt: diasTeste ? `Teste grátis: faltam ${diasTeste} ${diasTeste === 1 ? 'dia' : 'dias'}.` : 'Teste grátis: acaba hoje.', acao: 'Escolher plano' }
    : { tipo: 'erro', txt: 'Seu teste grátis acabou e o link de agendamento está pausado.', acao: 'Escolher plano' };
  if (n.plano === 'cancelado') return { tipo: 'erro', txt: 'Sua assinatura foi encerrada e o link de agendamento está pausado.', acao: 'Assinar de novo' };
  if (n.assinatura_status === 'past_due') return { tipo: 'erro', txt: 'Não conseguimos cobrar a assinatura. Atualize o cartão para o link não sair do ar.', acao: 'Ver assinatura' };
  if (n.cancela_no_fim && n.assinatura_ate) return { tipo: 'info', txt: `Sua assinatura termina em ${data(n.assinatura_ate)}.`, acao: 'Ver assinatura' };
  return null;
}

export async function abaPlano(corpo, n, params) {
  let periodo = params.get('periodo') === 'anual' ? 'anual' : (n.periodo || 'mensal');
  const assinante = ['solo', 'estudio', 'parceiro'].includes(n.plano) && ['active', 'trialing', 'past_due'].includes(n.assinatura_status);
  const desenha = () => {
    corpo.innerHTML = `<h1>Plano</h1>
      ${params.get('ok') ? '<p class="caixa">Pagamento recebido. O plano aparece aqui em alguns segundos; se não aparecer, recarregue a página.</p>' : ''}
      <section class="card"><h2 class="h3">${assinante ? `Plano ${PLANOS[n.plano].nome} · ${n.periodo === 'anual' ? 'anual' : 'mensal'}` : n.plano === 'teste' ? 'Teste grátis de 14 dias' : 'Sem plano ativo'}</h2>
        <p class="suave">${assinante ? `${STATUS[n.assinatura_status] || n.assinatura_status}${n.assinatura_ate ? ` · ${n.cancela_no_fim ? 'termina' : 'renova'} em ${data(n.assinatura_ate)}` : ''}`
          : n.plano === 'teste' ? `Vai até ${n.teste_ate.split('-').reverse().join('/')}. Assinando agora, a primeira cobrança só acontece quando o teste acabar.` : 'Escolha um plano para colocar o seu link de agendamento no ar de novo.'}</p>
        ${n.stripe_customer_id ? '<button type="button" class="btn sec" id="portal">Cartão, faturas e cancelamento</button>' : ''}
      </section>
      <div class="abas periodo" role="radiogroup" aria-label="Período"><label class="aba-op"><input type="radio" name="periodo" value="mensal" ${periodo === 'mensal' ? 'checked' : ''}><span>Mensal</span></label><label class="aba-op"><input type="radio" name="periodo" value="anual" ${periodo === 'anual' ? 'checked' : ''}><span>Anual · 2 meses grátis</span></label></div>
      <div class="planos">${Object.entries(PLANOS).map(([k, p]) => {
        const atual = assinante && n.plano === k && n.periodo === periodo;
        return `<article class="plano${k === 'estudio' ? ' destaque' : ''}${atual ? ' atual' : ''}">
          <div class="p-titulo"><h2 class="h3" style="margin:0">${p.nome}</h2>${atual ? '<span class="chip ok">Seu plano</span>' : k === 'estudio' ? '<span class="chip vence">Mais escolhido</span>' : ''}</div>
          <p class="suave pequeno">${p.para}</p>
          <p class="preco"><b>${real(periodo === 'anual' ? p.anual : p.mensal)}</b><span>/${periodo === 'anual' ? 'ano' : 'mês'}</span></p>
          <p class="suave pequeno">${periodo === 'anual' ? `Equivale a ${real(p.anual / 12)} por mês` : `Ou ${real(p.anual)} por ano, com 2 meses grátis`}</p>
          <ul class="lista-plano">${p.itens.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
          <button type="button" class="btn ${k === 'estudio' ? '' : 'sec'} largo" data-plano="${k}" ${atual ? 'disabled' : ''}>${atual ? 'Plano atual' : assinante ? 'Mudar para este plano' : 'Assinar o ' + p.nome}</button>
        </article>`; }).join('')}</div>
      <p class="suave pequeno">Pagamento por cartão, processado pelo Stripe. Cancele quando quiser: o acesso continua até o fim do período pago.</p>`;
    $$('input[name=periodo]', corpo).forEach((r) => r.addEventListener('change', () => { periodo = r.value; desenha(); }));
    $$('[data-plano]', corpo).forEach((b) => b.addEventListener('click', () => ocupado(b, async () => {
      if (assinante && !confirm(`Mudar para o plano ${PLANOS[b.dataset.plano].nome} ${periodo}? O Stripe ajusta a diferença na próxima fatura.`)) return;
      try {
        const r = await db.funcao('assinar', { plano: b.dataset.plano, periodo, voltar: endereco('') });
        if (r.url) { location.href = r.url; return; }
        aviso('Plano alterado. Pode levar alguns segundos para aparecer.');
        setTimeout(() => location.reload(), 2500);
      } catch (e) { aviso(e.message, 'erro'); }
    })));
    $('#portal', corpo)?.addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
      try { const r = await db.funcao('portal', { voltar: endereco('') }); location.href = r.url; } catch (e) { aviso(e.message, 'erro'); }
    }));
  };
  desenha();
}
