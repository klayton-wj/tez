// Financeiro e estoque do painel.
import { db } from './sb.js';
import { caminho, esc, $, $$, dinheiro, lerDinheiro, hoje, somaDias, dataCurta, noFuso, aviso, ocupado } from './util.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const FORMAS = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro', outro: 'Outro', sem: 'Sem forma informada' };
const CATEGORIAS_LANC = { aluguel: 'Aluguel', material: 'Material', contas: 'Contas (luz, água, internet)', marketing: 'Divulgação', equipe: 'Equipe', impostos: 'Impostos', vendas: 'Venda de produto', outros: 'Outros' };
const CATEGORIAS_MAT = { tinta: 'Tintas', pigmento: 'Pigmentos', agulha: 'Agulhas e cartuchos', descartavel: 'Descartáveis', joia: 'Joias', cosmetico: 'Cosméticos', outro: 'Outros' };
const UNIDADES = { un: 'unidade', ml: 'ml', g: 'g', caixa: 'caixa', frasco: 'frasco', par: 'par', pacote: 'pacote' };
const num = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

function modal(html) {
  const d = document.createElement('dialog'); d.className = 'modal'; d.innerHTML = html;
  document.body.append(d); d.showModal();
  d.querySelector('[data-fechar]')?.addEventListener('click', () => d.close());
  d.addEventListener('close', () => d.remove());
  return d;
}
const topoModal = (t) => `<div class="modal-topo"><h2 class="h3">${t}</h2><button type="button" class="ico" data-fechar aria-label="Fechar">✕</button></div>`;
const erroEm = (d, m) => { const e = d.querySelector('.erro'); e.textContent = m; e.hidden = false; };

// ---------------- Financeiro ----------------
export async function abaFinanceiro(corpo, n, params) {
  const mes = /^\d{4}-\d{2}$/.test(params.get('mes') || '') ? params.get('mes') : hoje().slice(0, 7);
  const [ano, m] = mes.split('-').map(Number);
  const outro = (k) => { const d = new Date(Date.UTC(ano, m - 1 + k, 1)); return d.toISOString().slice(0, 7); };
  const ini = new Date(mes + '-01T00:00:00-03:00').toISOString(); const fimM = new Date(outro(1) + '-01T00:00:00-03:00').toISOString();
  const [r, lancs, faltaram] = await Promise.all([
    db.rpc('resumo_financeiro', { p_mes: mes + '-01' }),
    db.ler('lancamentos', { select: '*', data: 'gte.' + mes + '-01', and: `(data.lt.${outro(1)}-01)`, order: 'data.desc,criado_em.desc' }),
    db.ler('agendamentos', { select: 'valor_centavos,servicos(preco_centavos)', status: 'eq.faltou', inicio: 'gte.' + ini, and: `(inicio.lt.${fimM})`, limit: '2000' }).catch(() => [])]);
  const perdido = faltaram.reduce((t, a) => t + (a.valor_centavos ?? a.servicos?.preco_centavos ?? 0), 0);
  const fat = r.atendimentos + r.outras_entradas;
  const lucro = fat - r.despesas - r.comissoes;
  const ticket = r.qtd_concluidos ? Math.round(r.atendimentos / r.qtd_concluidos) : 0;
  const faltas = r.qtd_concluidos + r.faltas ? Math.round((r.faltas / (r.qtd_concluidos + r.faltas)) * 100) : 0;
  const maxSem = Math.max(1, ...r.semanas.map((s) => s.valor));
  const melhor = r.semanas.reduce((a, s) => (s.valor > a.valor ? s : a), r.semanas[0]);
  corpo.innerHTML = `<div class="p-titulo"><h1>Financeiro</h1>
      <span class="mes-nav"><a class="ico" href="/painel?aba=financeiro&mes=${outro(-1)}" data-link aria-label="Mês anterior">‹</a><b>${MESES[m - 1].slice(0, 3)} ${ano}</b><a class="ico" href="/painel?aba=financeiro&mes=${outro(1)}" data-link aria-label="Próximo mês">›</a></span></div>
    <p class="suave pequeno" style="margin:6px 0 2px">Faturamento do mês</p>
    <p class="numero-grande">${dinheiro(fat) === 'Grátis' ? 'R$ 0,00' : dinheiro(fat)}</p>
    ${perdido ? `<p class="perdido">Você deixou de ganhar <b>${fmt(perdido)}</b> com ${faltaram.length} ${faltaram.length === 1 ? 'falta' : 'faltas'} neste mês. Pedir sinal por Pix e ligar o lembrete automático reduz isso.</p>` : ''}
    <p class="suave">${r.qtd_concluidos} ${r.qtd_concluidos === 1 ? 'atendimento concluído' : 'atendimentos concluídos'}${r.outras_entradas ? ` e ${dinheiro(r.outras_entradas)} em outras entradas` : ''}.${r.previstos ? ` Ainda há ${dinheiro(r.previstos)} previstos em horários marcados.` : ''}</p>
    ${r.sem_valor ? `<p class="caixa">${r.sem_valor} ${r.sem_valor === 1 ? 'atendimento concluído está' : 'atendimentos concluídos estão'} sem valor (serviço sob orçamento). Informe o valor na agenda para entrar no faturamento.</p>` : ''}
    <div class="kpis">
      <div class="kpi"><span>Lucro</span><b class="${lucro < 0 ? 'neg' : ''}">${fmt(lucro)}</b><small>O que sobra depois das despesas e comissões.</small></div>
      <div class="kpi"><span>Ticket médio</span><b>${fmt(ticket)}</b><small>Quanto cada atendimento rendeu, em média.</small></div>
      <div class="kpi"><span>Despesas</span><b>${fmt(r.despesas)}</b><small>Lançadas no mês.</small></div>
      <div class="kpi"><span>Taxa de faltas</span><b>${faltas}%</b><small>${r.faltas} ${r.faltas === 1 ? 'cliente faltou' : 'clientes faltaram'}.</small></div>
    </div>
    <section class="card"><h2 class="h3">Entradas por semana</h2>
      ${fat ? `<p class="suave pequeno">A semana do dia ${melhor.de} ao ${Math.min(melhor.ate, new Date(Date.UTC(ano, m, 0)).getUTCDate())} foi a melhor do mês.</p>` : ''}
      ${r.semanas.map((s) => `<div class="barra-sem${s === melhor && fat ? ' destaque' : ''}"><span>${s.de} a ${Math.min(s.ate, new Date(Date.UTC(ano, m, 0)).getUTCDate())}</span><i><em style="width:${Math.round((s.valor / maxSem) * 100)}%"></em></i><b>${fmt(s.valor)}</b></div>`).join('')}
    </section>
    ${r.por_profissional.length ? `<section class="card"><div class="p-titulo"><h2 class="h3">Comissões a repassar</h2><b>${fmt(r.comissoes)}</b></div>
      ${r.por_profissional.map((p) => `<div class="linha-pro"><i class="bolinha" style="background:${esc(p.cor)}"></i><div><b>${esc(p.nome)}</b><small class="suave">${num(p.comissao_pct)}% de ${fmt(p.valor)} · ${p.qtd} ${p.qtd === 1 ? 'atendimento' : 'atendimentos'}</small></div><b>${fmt(p.comissao)}</b></div>`).join('')}</section>` : ''}
    ${Object.keys(r.formas).length ? `<section class="card"><h2 class="h3">Como os clientes pagaram</h2>${Object.entries(r.formas).map(([k, v]) => `<div class="linha-pro"><div><b>${FORMAS[k] || k}</b></div><b>${fmt(v)}</b></div>`).join('')}</section>` : ''}
    <section class="card"><div class="p-titulo"><h2 class="h3">Lançamentos do mês</h2><button type="button" class="btn" id="lancar">Lançar entrada ou despesa</button></div>
      ${lancs.length ? lancs.map((l) => `<div class="linha-pro"><span class="sinal ${l.tipo}">${l.tipo === 'entrada' ? '+' : '−'}</span><div><b>${esc(l.descricao)}</b><small class="suave">${esc(dataCurta(l.data))} · ${CATEGORIAS_LANC[l.categoria]}${l.forma_pagamento ? ' · ' + FORMAS[l.forma_pagamento] : ''}</small></div><b class="${l.tipo === 'despesa' ? 'neg' : ''}">${l.tipo === 'despesa' ? '− ' : '+ '}${fmt(l.valor_centavos)}</b><button type="button" class="ico" data-apagar="${l.id}" aria-label="Apagar ${esc(l.descricao)}">✕</button></div>`).join('')
        : '<p class="suave">Nenhum lançamento neste mês. Os atendimentos concluídos entram sozinhos; aqui ficam aluguel, compras e outras entradas.</p>'}
    </section>`;
  $('#lancar', corpo).addEventListener('click', () => formLancamento(n, () => abaFinanceiro(corpo, n, params)));
  $$('[data-apagar]', corpo).forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Apagar este lançamento?')) return;
    try { await db.apagar('lancamentos', { id: 'eq.' + b.dataset.apagar }); aviso('Lançamento apagado.'); abaFinanceiro(corpo, n, params); }
    catch (e) { aviso(e.message, 'erro'); }
  }));
}
const fmt = (c) => (c < 0 ? '− ' : '') + (Math.abs(c) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function formLancamento(n, depois) {
  const d = modal(`${topoModal('Novo lançamento')}<form class="form" novalidate style="margin-top:8px">
    <div class="abas" role="radiogroup" aria-label="Tipo"><label class="aba-op"><input type="radio" name="tipo" value="despesa" checked><span>Despesa</span></label><label class="aba-op"><input type="radio" name="tipo" value="entrada"><span>Entrada</span></label></div>
    <label class="campo"><span>Descrição</span><input name="descricao" maxlength="120" placeholder="Ex.: Aluguel de dezembro"></label>
    <div class="duas"><label class="campo"><span>Valor (R$)</span><input name="valor" inputmode="decimal" placeholder="0,00"></label>
    <label class="campo"><span>Data</span><input name="data" type="date" value="${hoje()}"></label></div>
    <label class="campo"><span>Categoria</span><select name="categoria">${Object.entries(CATEGORIAS_LANC).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
    <label class="campo"><span>Forma de pagamento</span><select name="forma"><option value="">Não informar</option>${['pix', 'cartao', 'dinheiro', 'outro'].map((k) => `<option value="${k}">${FORMAS[k]}</option>`).join('')}</select></label>
    <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Salvar lançamento</button></form>`);
  const f = d.querySelector('form');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const valor = lerDinheiro(f.valor.value);
    if (f.descricao.value.trim().length < 2) return erroEm(d, 'Escreva uma descrição.');
    if (!valor || valor <= 0) return erroEm(d, 'Informe o valor.');
    if (!f.data.value) return erroEm(d, 'Escolha a data.');
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        await db.inserir('lancamentos', { negocio_id: n.id, tipo: f.tipo.value, descricao: f.descricao.value.trim(), valor_centavos: valor, data: f.data.value, categoria: f.categoria.value, forma_pagamento: f.forma.value || null });
        d.close(); aviso('Lançamento salvo.'); depois();
      } catch (e) { erroEm(d, e.message); }
    });
  });
}

// Ao concluir um atendimento: quanto foi cobrado e como pagou
export function modalConcluir(a, depois) {
  const preco = a.valor_centavos ?? a.servicos?.preco_centavos;
  const d = modal(`${topoModal('Atendimento concluído')}<form class="form" novalidate style="margin-top:8px">
    <p class="suave">${esc(a.clientes?.nome || '')} · ${esc(a.servicos?.nome || '')}</p>
    <label class="campo"><span>Valor cobrado (R$)</span><input name="valor" inputmode="decimal" value="${preco == null ? '' : (preco / 100).toFixed(2).replace('.', ',')}" placeholder="0,00"><small>${preco == null ? 'Serviço sob orçamento: informe o valor combinado.' : 'Mude se cobrou diferente do preço do serviço.'}</small></label>
    <div id="pacote-area"></div>
    ${a.cliente_id ? '<label class="campo"><span>Código de vale-presente (opcional)</span><input name="vale" maxlength="12" autocapitalize="characters" placeholder="Ex.: 71ADB3F0"><small>O valor do vale é descontado do valor cobrado.</small></label>' : ''}
    <fieldset><legend>Forma de pagamento</legend><div class="formas">${['pix', 'cartao', 'dinheiro', 'outro'].map((k, i) => `<label class="aba-op"><input type="radio" name="forma" value="${k}" ${(a.forma_pagamento || 'pix') === k ? 'checked' : ''}><span>${FORMAS[k]}</span></label>`).join('')}</div></fieldset>
    <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Concluir atendimento</button></form>`);
  const f = d.querySelector('form');
  d.addEventListener('close', () => depois(false), { once: true });
  // pacote de sessões do mesmo cliente e serviço
  let pacote = null;
  if (a.cliente_id && a.servico_id) db.ler('pacotes', { select: 'id,total,usadas,validade', cliente_id: 'eq.' + a.cliente_id, servico_id: 'eq.' + a.servico_id, order: 'criado_em.asc' }).then((ps) => {
    pacote = ps.find((p) => p.usadas < p.total && (!p.validade || p.validade >= hoje()));
    if (pacote) d.querySelector('#pacote-area').innerHTML = `<label class="check"><input type="checkbox" name="pacote" checked><span>Usar 1 sessão do pacote (${pacote.usadas + 1} de ${pacote.total}). O atendimento fica com valor R$ 0,00, porque o pacote já foi pago.</span></label>`;
  }).catch(() => {});
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    let valor = lerDinheiro(f.valor.value);
    const usaPacote = pacote && f.pacote?.checked;
    if (valor === null && !usaPacote) return erroEm(d, 'Informe o valor cobrado. Se foi de graça, escreva 0.');
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        let forma = f.forma.value;
        if (usaPacote) { await db.rpc('usar_sessao_pacote', { p_pacote: pacote.id, p_agendamento: a.id }); valor = 0; forma = 'outro'; }
        else if (f.vale?.value.trim()) {
          const r = await db.rpc('usar_vale', { p_codigo: f.vale.value.trim(), p_valor: valor });
          aviso(`Vale usado: ${(r.usado / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}. Saldo do vale: ${(r.saldo / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`);
          valor = Math.max(0, valor - r.usado); if (!valor) forma = 'outro';
        }
        await db.atualizar('agendamentos', { id: 'eq.' + a.id }, { status: 'concluido', valor_centavos: valor, forma_pagamento: forma });
        aviso('Atendimento concluído.'); depois(true); d.close();
      } catch (e) { erroEm(d, e.message); }
    });
  });
}

// Material usado num atendimento (baixa no estoque ligada ao cliente)
export async function modalMaterial(a) {
  const [usados, lotes] = await Promise.all([
    db.ler('movimentos', { select: 'quantidade,criado_em,lotes(codigo,materiais(nome,unidade))', agendamento_id: 'eq.' + a.id, order: 'criado_em.asc' }),
    db.ler('lotes', { select: 'id,codigo,validade,quantidade,materiais!inner(nome,unidade,ativo)', quantidade: 'gt.0', 'materiais.ativo': 'eq.true', order: 'validade.asc.nullslast' })]);
  const validos = lotes.filter((l) => !l.validade || l.validade >= hoje());
  const d = modal(`${topoModal('Material da sessão')}
    <p class="suave">${esc(a.clientes?.nome || '')} · ${esc(a.servicos?.nome || '')}. Cada lote fica ligado a este cliente.</p>
    ${usados.length ? `<div class="usados">${usados.map((u) => `<div class="linha-pro"><div><b>${esc(u.lotes?.materiais?.nome || '')}</b><small class="suave">Lote ${esc(u.lotes?.codigo || 'sem código')}</small></div><b>${num(-u.quantidade)} ${UNIDADES[u.lotes?.materiais?.unidade] || ''}</b></div>`).join('')}</div>` : '<p class="suave pequeno">Nenhum material lançado ainda.</p>'}
    ${validos.length ? `<form class="form" novalidate>
      <label class="campo"><span>Material e lote</span><select name="lote">${validos.map((l) => `<option value="${l.id}">${esc(l.materiais.nome)} · lote ${esc(l.codigo || 's/ código')}${l.validade ? ' · vence ' + esc(dataCurta(l.validade).split(', ').pop()) : ''} · ${num(l.quantidade)} ${UNIDADES[l.materiais.unidade]}</option>`).join('')}</select></label>
      <label class="campo"><span>Quantidade usada</span><input name="qtd" inputmode="decimal" placeholder="Ex.: 15"></label>
      <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Dar baixa</button></form>` : '<p class="caixa">Não há material válido no estoque. Cadastre na aba Estoque.</p>'}`);
  const f = d.querySelector('form');
  f?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const q = Number(String(f.qtd.value).replace(',', '.'));
    if (!(q > 0)) return erroEm(d, 'Informe a quantidade usada.');
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try { await db.rpc('dar_baixa', { p_lote: f.lote.value, p_quantidade: q, p_agendamento: a.id }); d.close(); aviso('Baixa registrada.'); modalMaterial(a); }
      catch (e) { erroEm(d, e.message); }
    });
  });
}

// ---------------- Estoque ----------------
export async function abaEstoque(corpo, n, params) {
  const [mats, lotes] = await Promise.all([
    db.ler('materiais', { select: '*', ativo: 'eq.true', order: 'nome.asc' }),
    db.ler('lotes', { select: '*', quantidade: 'gt.0', order: 'validade.asc.nullslast' })]);
  const hj = hoje(); const em30 = somaDias(hj, 30);
  const filtro = params.get('cat') || ''; const busca = (params.get('q') || '').toLowerCase();
  const info = mats.map((m) => {
    const ls = lotes.filter((l) => l.material_id === m.id);
    const validos = ls.filter((l) => !l.validade || l.validade >= hj);
    const total = validos.reduce((s, l) => s + Number(l.quantidade), 0);
    const vencido = ls.some((l) => l.validade && l.validade < hj);
    const vencendo = validos.find((l) => l.validade && l.validade <= em30);
    const baixo = Number(m.minimo) > 0 && total < Number(m.minimo);
    return { m, ls, total, vencido, vencendo, baixo };
  });
  const alertas = { vencido: info.filter((i) => i.vencido).length, vencendo: info.filter((i) => i.vencendo).length, baixo: info.filter((i) => i.baixo).length };
  const nAlerta = alertas.vencido + alertas.vencendo + alertas.baixo;
  const visiveis = info.filter((i) => (!filtro || i.m.categoria === filtro) && (!busca || i.m.nome.toLowerCase().includes(busca) || i.ls.some((l) => (l.codigo || '').toLowerCase().includes(busca))));
  const cats = [...new Set(mats.map((m) => m.categoria))];
  corpo.innerHTML = `<div class="p-titulo"><h1>Estoque</h1><button type="button" class="btn" id="novo">Novo material</button></div>
    ${nAlerta ? `<div class="alerta"><b>${nAlerta} ${nAlerta === 1 ? 'item pede' : 'itens pedem'} atenção</b><span>${[alertas.vencido && `${alertas.vencido} com lote vencido`, alertas.vencendo && `${alertas.vencendo} vencendo em até 30 dias`, alertas.baixo && `${alertas.baixo} abaixo do mínimo`].filter(Boolean).join(', ')}.</span></div>` : ''}
    <form class="busca" id="busca"><label class="sr" for="q">Buscar material ou lote</label><input id="q" name="q" type="search" value="${esc(params.get('q') || '')}" placeholder="Buscar material ou lote"></form>
    ${cats.length > 1 ? `<nav class="filtros" aria-label="Categoria"><a href="/painel?aba=estoque" data-link ${!filtro ? 'aria-current="true"' : ''}>Todos</a>${cats.map((c) => `<a href="/painel?aba=estoque&cat=${c}" data-link ${filtro === c ? 'aria-current="true"' : ''}>${CATEGORIAS_MAT[c]}</a>`).join('')}</nav>` : ''}
    ${!mats.length ? '<div class="vazio-card"><h2 class="h3">Nenhum material cadastrado</h2><p class="suave">Cadastre tintas, agulhas, pigmentos, joias e descartáveis com lote e validade. Assim você sabe o que vence e qual lote foi usado em cada cliente.</p></div>' : ''}
    <div class="mats">${visiveis.map(({ m, ls, total, vencido, vencendo, baixo }) => `<article class="mat${vencido ? ' perigo' : ''}">
      <div class="p-titulo"><b>${esc(m.nome)}</b>${vencido ? '<span class="chip ruim">Lote vencido</span>' : vencendo ? `<span class="chip vence">Vence ${esc(dataCurta(vencendo.validade).split(', ').pop())}</span>` : baixo ? '<span class="chip vence">Estoque baixo</span>' : total ? '<span class="chip ok">Ok</span>' : '<span class="chip pend">Sem estoque</span>'}</div>
      <span class="suave pequeno">${num(total)} ${UNIDADES[m.unidade]}${Number(m.minimo) ? ` · mínimo ${num(m.minimo)}` : ''} · ${CATEGORIAS_MAT[m.categoria]}${m.tipo === 'joia' ? [m.metal, m.bitola, m.tamanho].filter(Boolean).map((x) => ' · ' + esc(x)).join('') + (m.preco_venda_centavos ? ' · venda ' + dinheiro(m.preco_venda_centavos) : '') : ''}</span>
      ${Number(m.minimo) ? `<i class="nivel"><em style="width:${Math.min(100, Math.round((total / Number(m.minimo)) * 50))}%" class="${baixo ? 'baixo' : ''}"></em></i>` : ''}
      ${ls.map((l) => `<div class="lote${l.validade && l.validade < hj ? ' vencido' : ''}"><span>Lote ${esc(l.codigo || 'sem código')}${l.validade ? ` · ${l.validade < hj ? 'venceu' : 'vence'} ${esc(l.validade.split('-').reverse().join('/'))}` : ''}</span><b>${num(l.quantidade)}</b><button type="button" class="btn-link" data-lote="${l.id}">Ver usos</button></div>`).join('')}
      <div class="ag-acoes"><button type="button" class="btn-link" data-entrada="${m.id}">+ Entrada</button></div>
    </article>`).join('')}</div>`;
  $('#busca', corpo).addEventListener('submit', (ev) => { ev.preventDefault(); history.pushState(null, '', caminho(`/painel?aba=estoque${filtro ? '&cat=' + filtro : ''}&q=${encodeURIComponent($('#q', corpo).value)}`)); window.dispatchEvent(new Event('popstate')); });
  const recarrega = () => abaEstoque(corpo, n, params);
  $('#novo', corpo).addEventListener('click', () => formMaterial(n, null, recarrega));
  $$('[data-entrada]', corpo).forEach((b) => b.addEventListener('click', () => formMaterial(n, mats.find((m) => m.id === b.dataset.entrada), recarrega)));
  $$('[data-lote]', corpo).forEach((b) => b.addEventListener('click', () => verLote(lotes.find((l) => l.id === b.dataset.lote), mats, recarrega)));
}

function formMaterial(n, m, depois) {
  const novo = !m;
  const d = modal(`${topoModal(novo ? 'Novo material' : 'Entrada de ' + esc(m.nome))}<form class="form" novalidate style="margin-top:8px">
    ${novo ? `<label class="campo"><span>Nome</span><input name="nome" maxlength="80" placeholder="Ex.: Tinta preta Triple Black 240 ml"></label>
    <div class="duas"><label class="campo"><span>Categoria</span><select name="categoria">${Object.entries(CATEGORIAS_MAT).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
    <label class="campo"><span>Contar em</span><select name="unidade">${Object.entries(UNIDADES).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label></div>
    <label class="campo"><span>Estoque mínimo</span><input name="minimo" inputmode="decimal" placeholder="0"><small>Avisamos quando ficar abaixo disso.</small></label>
    <div class="joia-campos" ${n.area === 'piercing' ? '' : 'hidden'}><div class="duas"><label class="campo"><span>Metal</span><select name="metal"><option value="">—</option>${['Titânio ASTM F136', 'Aço cirúrgico 316L', 'Ouro 18k', 'Niobio', 'Bioplast', 'Prata'].map((x) => `<option>${x}</option>`).join('')}</select></label>
    <label class="campo"><span>Bitola</span><input name="bitola" maxlength="20" placeholder="Ex.: 1,2 mm (16G)"></label></div>
    <div class="duas"><label class="campo"><span>Tamanho</span><input name="tamanho" maxlength="20" placeholder="Ex.: 8 mm"></label>
    <label class="campo"><span>Preço de venda (R$)</span><input name="venda" inputmode="decimal"></label></div></div>
    <h3 class="h3" style="margin:6px 0 0">Primeira entrada</h3>` : ''}
    <div class="duas"><label class="campo"><span>Quantidade</span><input name="qtd" inputmode="decimal"></label>
    <label class="campo"><span>Lote</span><input name="lote" maxlength="40" placeholder="Código no rótulo"></label></div>
    <div class="duas"><label class="campo"><span>Validade</span><input name="validade" type="date"></label>
    <label class="campo"><span>Custo total (R$)</span><input name="custo" inputmode="decimal" placeholder="Opcional"></label></div>
    ${n.papel === 'dono' ? '<label class="check"><input type="checkbox" name="despesa" checked><span>Lançar o custo como despesa no financeiro</span></label>' : ''}
    <p class="erro" role="alert" hidden></p><button class="btn" type="submit">${novo ? 'Cadastrar material' : 'Registrar entrada'}</button></form>`);
  const f = d.querySelector('form');
  if (novo) {
    if (n.area === 'piercing') f.categoria.value = 'joia';
    const mostra = () => { d.querySelector('.joia-campos').hidden = f.categoria.value !== 'joia'; };
    f.categoria.addEventListener('change', mostra); mostra();
  }
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const qtd = Number(String(f.qtd.value).replace(',', '.'));
    if (novo && f.nome.value.trim().length < 2) return erroEm(d, 'Escreva o nome do material.');
    if (!(qtd > 0)) return erroEm(d, 'Informe a quantidade que chegou.');
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        let id = m?.id;
        if (novo) {
          const joia = f.categoria.value === 'joia';
          const [criado] = await db.inserir('materiais', { negocio_id: n.id, nome: f.nome.value.trim(), categoria: f.categoria.value, unidade: f.unidade.value, minimo: Number(String(f.minimo.value).replace(',', '.')) || 0,
            ...(joia ? { tipo: 'joia', metal: f.metal.value || null, bitola: f.bitola.value.trim() || null, tamanho: f.tamanho.value.trim() || null, preco_venda_centavos: lerDinheiro(f.venda.value) } : {}) });
          id = criado.id;
        }
        await db.rpc('entrada_material', { p_material: id, p_quantidade: qtd, p_lote: f.lote.value.trim() || null, p_validade: f.validade.value || null, p_custo: lerDinheiro(f.custo.value), p_lancar_despesa: !!f.despesa?.checked });
        d.close(); aviso(novo ? 'Material cadastrado.' : 'Entrada registrada.'); depois();
      } catch (e) { erroEm(d, e.message); }
    });
  });
}

async function verLote(l, mats, depois) {
  const m = mats.find((x) => x.id === l.material_id);
  const movs = await db.ler('movimentos', { select: 'tipo,quantidade,criado_em,agendamentos(inicio,clientes(nome))', lote_id: 'eq.' + l.id, order: 'criado_em.desc', limit: '100' });
  const d = modal(`${topoModal(esc(m.nome) + ' · lote ' + esc(l.codigo || 'sem código'))}
    <p class="suave">${num(l.quantidade)} ${UNIDADES[m.unidade]} no estoque${l.validade ? ` · validade ${esc(l.validade.split('-').reverse().join('/'))}` : ''}.</p>
    <div class="usados">${movs.map((x) => `<div class="linha-pro"><div><b>${x.tipo === 'entrada' ? 'Entrada' : x.tipo === 'ajuste' ? 'Ajuste de contagem' : esc(x.agendamentos?.clientes?.nome || 'Baixa sem cliente')}</b>
      <small class="suave">${esc(new Date(x.criado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }))}${x.agendamentos ? ' · sessão de ' + esc(noFuso(x.agendamentos.inicio).data.split('-').reverse().join('/')) : ''}</small></div><b>${x.quantidade > 0 ? '+' : ''}${num(x.quantidade)}</b></div>`).join('')}</div>
    <form class="form" novalidate><label class="campo"><span>Corrigir contagem (perda, quebra, descarte)</span><input name="nova" inputmode="decimal" value="${num(l.quantidade)}"></label>
    <p class="erro" role="alert" hidden></p><button class="btn sec" type="submit">Salvar contagem</button></form>`);
  const f = d.querySelector('form');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const q = Number(String(f.nova.value).replace(/\./g, '').replace(',', '.'));
    if (!(q >= 0)) return erroEm(d, 'Informe a quantidade contada.');
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try { await db.rpc('ajustar_lote', { p_lote: l.id, p_nova_quantidade: q }); d.close(); aviso('Contagem corrigida.'); depois(); }
      catch (e) { erroEm(d, e.message); }
    });
  });
}
