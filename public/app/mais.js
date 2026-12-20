// Painel, etapa 7: projetos em várias sessões, flash day, repasse da equipe, design da página, conexões
// (Google Agenda, WhatsApp automático, Pix automático, instalar app), fotos antes/depois, retoques e importação de clientes.
import { db, arquivos, reduzFoto } from './sb.js';
import { SUPABASE_URL } from './config.js';
import { DESIGNS, TEMAS, aplicaTema } from './temas.js';
import { caminho, esc, $, $$, dinheiro, lerDinheiro, duracao, hoje, somaDias, dataCurta, dataLonga, noFuso, linkZap, endereco, aviso, ocupado, copiar, soDigitos } from './util.js';

const modal = (html) => {
  const d = document.createElement('dialog'); d.className = 'modal'; d.innerHTML = html;
  document.body.append(d); d.showModal();
  d.querySelector('[data-fechar]')?.addEventListener('click', () => d.close());
  d.addEventListener('close', () => d.remove());
  return d;
};
const topoModal = (t) => `<div class="modal-topo"><h2 class="h3">${t}</h2><button type="button" class="ico" data-fechar aria-label="Fechar">✕</button></div>`;
const erroEm = (d, m) => { const e = d.querySelector('.erro'); e.textContent = m; e.hidden = false; };
const primeiro = (nome) => String(nome || '').split(' ')[0];
const reais = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));
const brl = (c) => (c ? dinheiro(c) : 'R$ 0,00');
const ir = (destino) => { history.pushState(null, '', caminho(destino)); window.dispatchEvent(new Event('popstate')); };
const dataBR = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');

// ======================= Projetos (uma tatuagem grande em várias sessões) =======================
export async function abaProjetos(corpo, n, params) {
  const filtro = params.get('st') || 'aberto';
  const [projetos, sessoes, clientes, pros] = await Promise.all([
    db.ler('projetos', { select: '*,clientes(nome,whatsapp),profissionais(nome,cor)', order: 'criado_em.desc', limit: '300' }),
    db.ler('agendamentos', { select: 'id,projeto_id,inicio,status,valor_centavos,codigo', projeto_id: 'not.is.null', order: 'inicio.asc', limit: '3000' }),
    db.ler('clientes', { select: 'id,nome,whatsapp', order: 'nome.asc', limit: '5000' }),
    db.ler('profissionais', { select: 'id,nome', ativo: 'eq.true', atende: 'eq.true', order: 'ordem.asc' })]);
  const de = (p) => sessoes.filter((s) => s.projeto_id === p.id);
  const vis = projetos.filter((p) => p.status === filtro);
  const agora = new Date();
  corpo.innerHTML = `<div class="p-titulo"><h1>Projetos</h1><button type="button" class="btn" id="novo">Novo projeto</button></div>
    <p class="suave">Um trabalho grande dividido em várias sessões: valor total, quanto já foi pago e quanto falta. Ligue cada horário da agenda ao projeto em "Ligar a projeto".</p>
    <nav class="filtros">${[['aberto', 'Em andamento'], ['concluido', 'Concluídos'], ['cancelado', 'Cancelados']].map(([k, t]) => `<a href="/painel?aba=projetos&st=${k}" data-link ${k === filtro ? 'aria-current="true"' : ''}>${t}</a>`).join('')}</nav>
    ${vis.length ? vis.map((p) => {
      const ss = de(p); const feitas = ss.filter((s) => s.status === 'concluido');
      const pago = feitas.reduce((t, s) => t + (s.valor_centavos || 0), 0);
      const prox = ss.find((s) => ['marcado', 'confirmado'].includes(s.status) && new Date(s.inicio) > agora);
      const pct = p.valor_total_centavos ? Math.min(100, Math.round((pago / p.valor_total_centavos) * 100)) : p.sessoes_previstas ? Math.round((feitas.length / p.sessoes_previstas) * 100) : 0;
      return `<article class="ag"><div class="ag-info"><b>${esc(p.titulo)} · ${esc(p.clientes?.nome)}</b>
        <span>${feitas.length}${p.sessoes_previstas ? ' de ' + p.sessoes_previstas : ''} ${(p.sessoes_previstas || feitas.length) === 1 ? 'sessão feita' : 'sessões feitas'} · ${brl(pago)} pago${p.valor_total_centavos ? ' de ' + dinheiro(p.valor_total_centavos) + ` · falta ${brl(Math.max(0, p.valor_total_centavos - pago))}` : ''}</span>
        <i class="nivel"><em style="width:${pct}%"></em></i>
        <span class="suave pequeno">${prox ? 'Próxima sessão: ' + esc(dataCurta(noFuso(prox.inicio).data)) + ' às ' + noFuso(prox.inicio).hora : 'Nenhuma sessão marcada'}${p.profissionais ? ' · ' + esc(p.profissionais.nome) : ''}</span>
        <span class="ag-acoes"><button type="button" class="btn-link" data-abrir="${p.id}">Abrir</button>
        ${p.clientes?.whatsapp && p.status === 'aberto' ? `<a class="btn-link" target="_blank" rel="noopener" href="${linkZap(p.clientes.whatsapp, `Oi, ${primeiro(p.clientes.nome)}! Vamos marcar a próxima sessão do seu projeto (${p.titulo}) em ${n.nome}? Escolha o horário por aqui: ${endereco('/e/' + n.slug)}`)}">Chamar para a próxima sessão</a>` : ''}</span></div></article>`;
    }).join('') : `<div class="vazio-card"><p class="suave">${filtro === 'aberto' ? 'Nenhum projeto em andamento. Crie um aqui ou transforme um orçamento aceito em projeto.' : 'Nada por aqui.'}</p></div>`}`;
  const recarrega = () => abaProjetos(corpo, n, params);
  $('#novo', corpo).addEventListener('click', () => formProjeto(n, null, clientes, pros, recarrega));
  $$('[data-abrir]', corpo).forEach((b) => b.addEventListener('click', () => { const p = projetos.find((x) => x.id === b.dataset.abrir); formProjeto(n, p, clientes, pros, recarrega, de(p)); }));
}

function formProjeto(n, p, clientes, pros, depois, sessoes = [], fixo = null) {
  const novo = !p;
  p ||= { titulo: fixo?.titulo || '', valor_total_centavos: fixo?.valor ?? null, sessoes_previstas: fixo?.sessoes || null, profissional_id: fixo?.pro || null, obs: '', cliente_id: fixo?.cliente_id || null, orcamento_id: fixo?.orcamento_id || null };
  const cli = clientes.find((c) => c.id === p.cliente_id);
  const d = modal(`${topoModal(novo ? 'Novo projeto' : esc(p.titulo))}<form class="form" novalidate style="margin-top:8px">
    ${novo && !cli ? `<label class="campo"><span>Cliente</span><input name="busca" list="lista-cli-p" placeholder="Digite o nome" autocomplete="off"><datalist id="lista-cli-p">${clientes.map((c) => `<option value="${esc(c.nome)} · ${esc(c.whatsapp.slice(-4))}"></option>`).join('')}</datalist></label>`
      : `<p class="suave">Cliente: <b>${esc(cli?.nome || p.clientes?.nome || '')}</b></p>`}
    <label class="campo"><span>Nome do projeto</span><input name="titulo" maxlength="80" value="${esc(p.titulo)}" placeholder="Ex.: fechamento de braço, dragão nas costas"></label>
    <div class="duas"><label class="campo"><span>Valor total (R$)</span><input name="valor" inputmode="decimal" value="${reais(p.valor_total_centavos)}"></label>
    <label class="campo"><span>Sessões previstas</span><input name="sessoes" inputmode="numeric" value="${p.sessoes_previstas || ''}"></label></div>
    ${pros.length > 1 ? `<label class="campo"><span>Quem faz</span><select name="pro"><option value="">A definir</option>${pros.map((x) => `<option value="${x.id}" ${x.id === p.profissional_id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>` : ''}
    <label class="campo"><span>Anotações</span><textarea name="obs" rows="2" maxlength="500">${esc(p.obs || '')}</textarea></label>
    ${sessoes.length ? `<h3 class="h3" style="margin:6px 0 0">Sessões</h3>${sessoes.map((s, i) => { const x = noFuso(s.inicio); return `<div class="linha-pro"><div><b>${i + 1}ª · ${esc(dataCurta(x.data))} às ${x.hora}</b><small class="suave">${{ marcado: 'Marcada', confirmado: 'Confirmada', concluido: 'Feita', faltou: 'Faltou', cancelado: 'Cancelada' }[s.status]}${s.status === 'concluido' ? ' · ' + brl(s.valor_centavos) : ''}</small></div></div>`; }).join('')}` : ''}
    <p class="erro" role="alert" hidden></p>
    <button class="btn" type="submit">${novo ? 'Criar projeto' : 'Salvar'}</button>
    ${!novo && p.status === 'aberto' ? '<div class="link-acoes"><button type="button" class="btn sec" data-st="concluido">Marcar como concluído</button><button type="button" class="btn sec" data-st="cancelado">Cancelar projeto</button></div>' : ''}
    ${!novo && p.status !== 'aberto' ? '<div class="link-acoes"><button type="button" class="btn sec" data-st="aberto">Reabrir</button></div>' : ''}
  </form>`);
  const f = d.querySelector('form');
  $$('[data-st]', d).forEach((b) => b.addEventListener('click', async () => { try { await db.atualizar('projetos', { id: 'eq.' + p.id }, { status: b.dataset.st }); d.close(); aviso('Projeto atualizado.'); depois(); } catch (e) { erroEm(d, e.message); } }));
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    let clienteId = p.cliente_id;
    if (novo && !cli) { const c = clientes.find((x) => `${x.nome} · ${x.whatsapp.slice(-4)}` === f.busca.value); if (!c) return erroEm(d, 'Escolha o cliente na lista.'); clienteId = c.id; }
    if (f.titulo.value.trim().length < 2) return erroEm(d, 'Dê um nome ao projeto.');
    const sess = f.sessoes.value ? Number(f.sessoes.value) : null;
    if (sess != null && !(sess >= 1 && sess <= 50)) return erroEm(d, 'As sessões vão de 1 a 50.');
    const campos = { titulo: f.titulo.value.trim(), valor_total_centavos: lerDinheiro(f.valor.value), sessoes_previstas: sess, profissional_id: f.pro?.value || p.profissional_id || null, obs: f.obs.value.trim() || null };
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        let criado = null;
        if (novo) [criado] = await db.inserir('projetos', { ...campos, negocio_id: n.id, cliente_id: clienteId, orcamento_id: p.orcamento_id });
        else await db.atualizar('projetos', { id: 'eq.' + p.id }, campos);
        d.close(); aviso(novo ? 'Projeto criado.' : 'Projeto salvo.'); depois(criado);
      } catch (e) { erroEm(d, e.message); }
    });
  });
}

// liga um horário da agenda a um projeto do mesmo cliente (ou cria um projeto novo para ele)
export async function modalProjeto(n, a, depois) {
  const [projetos, pros] = await Promise.all([
    db.ler('projetos', { select: 'id,titulo,status,sessoes_previstas,valor_total_centavos', cliente_id: 'eq.' + a.cliente_id, order: 'criado_em.desc' }),
    db.ler('profissionais', { select: 'id,nome', ativo: 'eq.true', atende: 'eq.true' })]);
  const abertos = projetos.filter((p) => p.status === 'aberto' || p.id === a.projeto_id);
  const d = modal(`${topoModal('Projeto de ' + esc(a.clientes?.nome || ''))}<form class="form" novalidate style="margin-top:8px">
    <p class="suave">Ligue este horário (${esc(a.servicos?.nome || '')}) a um projeto. Assim o cliente vê no link "sessão 2 de 4" e quanto já pagou.</p>
    ${abertos.length ? `<fieldset class="servicos"><legend>Projetos do cliente</legend>${abertos.map((p) => `<label class="servico${p.id === a.projeto_id ? ' sel' : ''}"><input type="radio" name="pj" value="${p.id}" ${p.id === a.projeto_id ? 'checked' : ''}><span class="radio"></span><span class="s-nome"><b>${esc(p.titulo)}</b><small>${p.sessoes_previstas ? p.sessoes_previstas + ' sessões' : ''}${p.valor_total_centavos ? ' · ' + dinheiro(p.valor_total_centavos) : ''}</small></span></label>`).join('')}
      <label class="servico"><input type="radio" name="pj" value=""><span class="radio"></span><span class="s-nome"><b>Nenhum projeto</b></span></label></fieldset>` : '<p class="caixa">Este cliente ainda não tem projeto.</p>'}
    <p class="erro" role="alert" hidden></p>
    <div class="onb-botoes"><button type="button" class="btn sec" id="criar-pj">Criar projeto novo</button>${abertos.length ? '<button class="btn" type="submit">Salvar</button>' : ''}</div></form>`);
  const liga = async (id) => { await db.atualizar('agendamentos', { id: 'eq.' + a.id }, { projeto_id: id }); };
  d.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const v = d.querySelector('input[name=pj]:checked')?.value ?? a.projeto_id;
    try { await liga(v || null); d.close(); aviso(v ? 'Horário ligado ao projeto.' : 'Horário tirado do projeto.'); depois(); } catch (e) { erroEm(d, e.message); }
  });
  $('#criar-pj', d).addEventListener('click', () => {
    d.close();
    formProjeto(n, null, [{ id: a.cliente_id, nome: a.clientes?.nome || '', whatsapp: a.clientes?.whatsapp || '' }], pros,
      async (criado) => { if (criado) { try { await liga(criado.id); } catch (e) { aviso(e.message, 'erro'); } } depois(); },
      [], { cliente_id: a.cliente_id, titulo: a.servicos?.nome || '' });
  });
}

// orçamento aceito vira projeto (cria o cliente se ainda não existir)
export async function orcamentoParaProjeto(n, o, depois) {
  const zap = soDigitos(o.whatsapp).replace(/^55(?=\d{10,11}$)/, '');
  let [c] = await db.ler('clientes', { select: 'id,nome,whatsapp', whatsapp: 'in.(' + [zap, '55' + zap].join(',') + ')' });
  if (!c) [c] = await db.inserir('clientes', { negocio_id: n.id, nome: o.nome, whatsapp: zap });
  const pros = await db.ler('profissionais', { select: 'id,nome', ativo: 'eq.true', atende: 'eq.true' });
  formProjeto(n, null, [c], pros, async () => {
    try { await db.atualizar('orcamentos', { id: 'eq.' + o.id }, { status: 'aceito' }); } catch { /* segue */ }
    depois?.(); ir('/painel?aba=projetos');
  }, [], { cliente_id: c.id, titulo: o.descricao.slice(0, 60), valor: o.valor_centavos, sessoes: o.sessoes, pro: o.profissional_id, orcamento_id: o.id });
}

// ======================= Flash day =======================
export async function abaFlash(corpo, n) {
  const desde = somaDias(hoje(), -30);
  const [eventos, desenhos, usados] = await Promise.all([
    db.ler('flash_eventos', { select: '*', data: 'gte.' + desde, order: 'data.asc' }),
    db.ler('flashes', { select: '*', order: 'ordem.asc,criado_em.asc' }),
    db.ler('agendamentos', { select: 'flash_id,status,inicio,clientes(nome)', flash_id: 'not.is.null', status: 'neq.cancelado' })]);
  const link = endereco(`/e/${n.slug}?ver=flash`);
  corpo.innerHTML = `<div class="p-titulo"><h1>Flash day</h1><button type="button" class="btn" id="novo">Novo flash day</button></div>
    <p class="suave">Um dia com desenhos prontos, preço fechado e vagas limitadas. O cliente escolhe o desenho e o horário pela aba "Flash day" do seu link.</p>
    ${eventos.length ? eventos.map((e) => {
      const ds = desenhos.filter((x) => x.evento_id === e.id);
      const passou = e.data < hoje();
      return `<section class="card"><div class="p-titulo"><h2 class="h3">${esc(e.titulo)} · ${esc(dataCurta(e.data))}</h2>${passou ? '<span class="chip pend">Já passou</span>' : e.ativo ? '<span class="chip ok">No ar</span>' : '<span class="chip pend">Pausado</span>'}</div>
        ${e.descricao ? `<p class="suave pequeno">${esc(e.descricao)}</p>` : ''}
        <div class="galeria edit">${ds.map((x) => { const u = usados.filter((a) => a.flash_id === x.id); return `<figure>${x.caminho ? `<img src="${arquivos.publico('portfolio', x.caminho)}" alt="${esc(x.titulo)}" loading="lazy">` : '<span class="sem-foto">Sem foto</span>'}
          <figcaption><b>${esc(x.titulo)}</b><br>${dinheiro(x.preco_centavos)} · ${duracao(x.duracao_min)}${x.unico ? ' · único' : ''}<br>
          ${u.length ? `<span class="chip ok">${x.unico ? 'Escolhido por' : u.length + ' marcados:'} ${esc(u.map((a) => primeiro(a.clientes?.nome)).join(', '))}</span>` : '<span class="chip pend">Livre</span>'}
          <button type="button" class="btn-link" data-tira-flash="${x.id}">Apagar</button></figcaption></figure>`; }).join('')}</div>
        <div class="link-acoes">${!passou ? `<button type="button" class="btn sec" data-desenho="${e.id}">+ Desenho</button>
          <button type="button" class="btn sec" data-copiar-flash="${e.id}">Copiar texto de divulgação</button>
          <button type="button" class="btn sec" data-pausa="${e.id}" data-ativo="${e.ativo}">${e.ativo ? 'Pausar' : 'Pôr no ar'}</button>` : ''}
          <button type="button" class="btn-link" data-apaga-evento="${e.id}">Apagar flash day</button></div></section>`;
    }).join('') : '<div class="vazio-card"><h2 class="h3">Nenhum flash day ainda</h2><p class="suave">Crie um dia, suba as fotos dos desenhos com preço e tempo, e divulgue o link. Os horários usam a agenda de quem atende.</p></div>'}
    <p class="suave pequeno">Link do flash day: <b>${esc(link.replace(/^https?:\/\//, ''))}</b> <button type="button" class="btn-link" id="copiar-link">Copiar</button></p>`;
  const recarrega = () => abaFlash(corpo, n);
  $('#copiar-link', corpo).addEventListener('click', () => copiar(link));
  $('#novo', corpo).addEventListener('click', () => {
    const d = modal(`${topoModal('Novo flash day')}<form class="form" novalidate style="margin-top:8px">
      <label class="campo"><span>Nome</span><input name="titulo" maxlength="80" placeholder="Ex.: Flash day de sexta 13"></label>
      <label class="campo"><span>Dia</span><input name="data" type="date" min="${hoje()}" value="${somaDias(hoje(), 7)}"></label>
      <label class="campo"><span>Recado (opcional)</span><textarea name="descricao" rows="2" maxlength="300" placeholder="Ex.: ordem de chegada para quem não marcou, pagamento só no Pix"></textarea></label>
      <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Criar</button></form>`);
    const f = d.querySelector('form');
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (f.titulo.value.trim().length < 3) return erroEm(d, 'Dê um nome ao flash day.');
      if (!f.data.value || f.data.value < hoje()) return erroEm(d, 'Escolha um dia a partir de hoje.');
      await ocupado(f.querySelector('[type=submit]'), async () => {
        try { await db.inserir('flash_eventos', { negocio_id: n.id, titulo: f.titulo.value.trim(), data: f.data.value, descricao: f.descricao.value.trim() || null }); d.close(); aviso('Flash day criado. Agora adicione os desenhos.'); recarrega(); }
        catch (e) { erroEm(d, e.message); }
      });
    });
  });
  $$('[data-desenho]', corpo).forEach((b) => b.addEventListener('click', () => {
    const d = modal(`${topoModal('Novo desenho')}<form class="form" novalidate style="margin-top:8px">
      <label class="campo"><span>Foto do desenho</span><input name="foto" type="file" accept="image/*"></label>
      <label class="campo"><span>Nome</span><input name="titulo" maxlength="60" placeholder="Ex.: Andorinha old school"></label>
      <div class="duas"><label class="campo"><span>Preço (R$)</span><input name="preco" inputmode="decimal" placeholder="250,00"></label>
      <label class="campo"><span>Tempo</span><select name="dur">${[30, 45, 60, 90, 120, 180].map((m) => `<option value="${m}" ${m === 60 ? 'selected' : ''}>${duracao(m)}</option>`).join('')}</select></label></div>
      <label class="check"><input type="checkbox" name="unico" checked><span>Desenho único<small>Sai da lista depois que alguém escolher.</small></span></label>
      <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Adicionar</button></form>`);
    const f = d.querySelector('form');
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const preco = lerDinheiro(f.preco.value);
      if (f.titulo.value.trim().length < 2) return erroEm(d, 'Dê um nome ao desenho.');
      if (preco == null) return erroEm(d, 'Informe o preço.');
      await ocupado(f.querySelector('[type=submit]'), async () => {
        try {
          let cam = null;
          if (f.foto.files[0]) cam = await arquivos.enviar('portfolio', `${n.id}/flash/${crypto.randomUUID()}.jpg`, await reduzFoto(f.foto.files[0], 1400));
          await db.inserir('flashes', { negocio_id: n.id, evento_id: b.dataset.desenho, titulo: f.titulo.value.trim(), caminho: cam, preco_centavos: preco, duracao_min: Number(f.dur.value), unico: f.unico.checked, ordem: desenhos.length });
          d.close(); aviso('Desenho adicionado.'); recarrega();
        } catch (e) { erroEm(d, e.message); }
      });
    });
  }));
  $$('[data-tira-flash]', corpo).forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Apagar este desenho? Quem já marcou continua na agenda.')) return;
    const x = desenhos.find((y) => y.id === b.dataset.tiraFlash);
    try { await db.apagar('flashes', { id: 'eq.' + x.id }); if (x.caminho) await arquivos.apagar('portfolio', x.caminho); recarrega(); } catch (e) { aviso(e.message, 'erro'); }
  }));
  $$('[data-pausa]', corpo).forEach((b) => b.addEventListener('click', async () => {
    try { await db.atualizar('flash_eventos', { id: 'eq.' + b.dataset.pausa }, { ativo: b.dataset.ativo !== 'true' }); recarrega(); } catch (e) { aviso(e.message, 'erro'); }
  }));
  $$('[data-apaga-evento]', corpo).forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Apagar este flash day e os desenhos? Quem já marcou continua na agenda.')) return;
    try { await db.apagar('flash_eventos', { id: 'eq.' + b.dataset.apagaEvento }); recarrega(); } catch (e) { aviso(e.message, 'erro'); }
  }));
  $$('[data-copiar-flash]', corpo).forEach((b) => b.addEventListener('click', () => {
    const e = eventos.find((x) => x.id === b.dataset.copiarFlash); const ds = desenhos.filter((x) => x.evento_id === e.id);
    copiar(`⚡ ${e.titulo} em ${n.nome}, ${dataLonga(e.data)}!\n${ds.map((x) => `• ${x.titulo}: ${dinheiro(x.preco_centavos)}`).join('\n')}\nEscolha o desenho e o horário aqui: ${link}`);
  }));
}

// ======================= Repasse da equipe (comissão e aluguel de cadeira) =======================
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export async function abaRepasse(corpo, n, params) {
  const mes = /^\d{4}-\d{2}$/.test(params.get('mes') || '') ? params.get('mes') : hoje().slice(0, 7);
  const [ano, m] = mes.split('-').map(Number);
  const outro = (k) => new Date(Date.UTC(ano, m - 1 + k, 1)).toISOString().slice(0, 7);
  const ini = new Date(mes + '-01T00:00:00-03:00').toISOString(); const fim = new Date(outro(1) + '-01T00:00:00-03:00').toISOString();
  const [pros, ags] = await Promise.all([
    db.ler('profissionais', { select: 'id,nome,cor,papel,comissao_pct,aluguel_centavos,convidado_ate,ativo', order: 'ordem.asc' }),
    db.ler('agendamentos', { select: 'profissional_id,status,valor_centavos', inicio: 'gte.' + ini, and: `(inicio.lt.${fim})`, limit: '5000' })]);
  const linhas = pros.filter((p) => p.papel !== 'dono' || ags.some((a) => a.profissional_id === p.id)).map((p) => {
    const feitos = ags.filter((a) => a.profissional_id === p.id && a.status === 'concluido');
    const total = feitos.reduce((t, a) => t + (a.valor_centavos || 0), 0);
    const comissao = p.papel === 'dono' ? 0 : Math.round(total * Number(p.comissao_pct || 0) / 100);
    const aluguel = p.ativo ? p.aluguel_centavos || 0 : 0;
    return { p, qtd: feitos.length, total, comissao, aluguel, saldo: comissao - aluguel };
  }).filter((l) => l.qtd || l.aluguel || l.p.ativo);
  const pagar = linhas.filter((l) => l.saldo > 0).reduce((t, l) => t + l.saldo, 0);
  const receber = linhas.filter((l) => l.saldo < 0).reduce((t, l) => t - l.saldo, 0);
  corpo.innerHTML = `<div class="p-titulo"><h1>Equipe e cadeiras</h1>
      <span class="mes-nav"><a class="ico" href="/painel?aba=repasse&mes=${outro(-1)}" data-link aria-label="Mês anterior">‹</a><b>${MESES[m - 1].slice(0, 3)} ${ano}</b><a class="ico" href="/painel?aba=repasse&mes=${outro(1)}" data-link aria-label="Próximo mês">›</a></span></div>
    <p class="suave">O acerto do mês de cada pessoa: a comissão dos atendimentos menos o aluguel da cadeira. A comissão e o aluguel ficam no cadastro da pessoa, em Minha página › Equipe.</p>
    <div class="kpis"><div class="kpi"><span>Você paga à equipe</span><b>${brl(pagar)}</b></div><div class="kpi"><span>A equipe paga ao estúdio</span><b>${brl(receber)}</b><small>Aluguel de cadeira maior que a comissão.</small></div></div>
    ${linhas.length ? linhas.map((l) => `<div class="linha-pro"><i class="bolinha" style="background:${esc(l.p.cor)}"></i><div><b>${esc(l.p.nome)}${l.p.convidado_ate ? ' <span class="chip pend">Convidado</span>' : ''}</b>
      <small class="suave">${l.qtd} ${l.qtd === 1 ? 'atendimento' : 'atendimentos'} · ${brl(l.total)}${l.comissao ? ` · comissão ${String(Number(l.p.comissao_pct)).replace('.', ',')}% = ${brl(l.comissao)}` : ''}${l.aluguel ? ` · cadeira ${brl(l.aluguel)}` : ''}</small></div>
      <b class="${l.saldo < 0 ? 'neg' : ''}">${l.saldo >= 0 ? 'Receber ' + brl(l.saldo) : 'Pagar ' + brl(-l.saldo)}</b>
      <button type="button" class="btn-link" data-texto="${l.p.id}">Copiar</button></div>`).join('') : '<div class="vazio-card"><p class="suave">Ninguém da equipe com comissão ou aluguel. Ajuste em Minha página › Equipe.</p></div>'}`;
  $$('[data-texto]', corpo).forEach((b) => b.addEventListener('click', () => {
    const l = linhas.find((x) => x.p.id === b.dataset.texto);
    copiar(`Acerto de ${MESES[m - 1]}/${ano} · ${n.nome}\n${l.p.nome}: ${l.qtd} atendimentos, ${brl(l.total)}.\nComissão: ${brl(l.comissao)}\nAluguel da cadeira: ${brl(l.aluguel)}\n${l.saldo >= 0 ? `Valor a receber: ${brl(l.saldo)}` : `Valor a pagar ao estúdio: ${brl(-l.saldo)}`}`);
  }));
}

// ======================= Design da página (5 opções) =======================
export async function abaDesign(corpo, n) {
  const atual = n.design || n.area;
  const mini = (k) => { const t = TEMAS[k]; return `<span class="mini" style="background:${t.bg};color:${t.tinta};border-radius:${t.rCard}">
    <span class="mini-topo" style="border-color:${t.linha}"><i style="background:${t.acc}"></i><b style="font-family:${t.titulo || 'inherit'};font-weight:${t.peso}">${esc(n.nome.slice(0, 22))}</b></span>
    <span class="mini-card" style="background:${t.sup};border-color:${t.linha};border-radius:${t.rCampo}"><b>Serviço</b><small style="color:${t.suave}">1h · R$ 150</small></span>
    <span class="mini-dias">${[1, 2, 3, 4, 5].map((i) => `<i style="background:${i === 3 ? t.btn : t.sup2};border-radius:${t.rCampo}"></i>`).join('')}</span>
    <span class="mini-btn" style="background:${t.btn};border-radius:${t.rCampo}">Agendar</span></span>`; };
  corpo.innerHTML = `<div class="p-titulo"><h1>Design da página</h1><a class="btn sec" href="/e/${esc(n.slug)}" target="_blank">Ver como cliente</a></div>
    <p class="suave">Escolha como o seu link aparece para os clientes. Vale para a página de agendamento, a ficha e o painel.</p>
    <div class="designs">${DESIGNS.map(([k, nome, txt]) => `<label class="design${k === atual ? ' sel' : ''}"><input type="radio" name="design" value="${k}" ${k === atual ? 'checked' : ''}>
      ${mini(k)}<span class="design-txt"><b>${nome}${k === n.area ? ' <span class="chip pend">da sua área</span>' : ''}</b><small class="suave">${txt}</small></span></label>`).join('')}</div>`;
  $$('input[name=design]', corpo).forEach((r) => r.addEventListener('change', async () => {
    try {
      await db.atualizar('negocios', { id: 'eq.' + n.id }, { design: r.value }); n.design = r.value; aplicaTema(r.value);
      $$('.design', corpo).forEach((l) => l.classList.toggle('sel', l.contains(r))); aviso('Design trocado. Seu link já está com a cara nova.');
    } catch (e) { aviso(e.message, 'erro'); }
  }));
}

// ======================= Conexões: Google Agenda, WhatsApp, Mercado Pago, app e avisos =======================
let pedidoInstalar = null;
window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); pedidoInstalar = ev; });

export async function abaConexoes(corpo, n) {
  let st = {};
  try { st = await db.funcao('tez-status', {}); } catch { /* mostra como não ligado */ }
  let envios = [];
  try { envios = await db.ler('envios', { select: 'tipo,status,erro,criado_em', order: 'criado_em.desc', limit: '8' }); } catch { /* sem envios */ }
  const ics = `${SUPABASE_URL}/functions/v1/agenda-ics?t=${n.ics_token}`;
  const instalado = matchMedia('(display-mode: standalone)').matches;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const avisosOn = typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem('tez.avisos') === '1';
  corpo.innerHTML = `<h1>Conexões</h1>
    <section class="card"><h2 class="h3">Google Agenda e agenda do celular</h2>
      <p class="suave pequeno">Seus horários aparecem sozinhos no Google Agenda, no iPhone ou no Outlook. A agenda do Google atualiza a cada poucas horas.</p>
      <p class="ics-url">${esc(ics)}</p>
      <div class="link-acoes"><button type="button" class="btn sec" id="copiar-ics">Copiar link da agenda</button><button type="button" class="btn-link" id="trocar-ics">Trocar o link</button></div>
      <details><summary class="btn-link">Como colocar no Google Agenda</summary><ol class="suave pequeno"><li>No computador, abra calendar.google.com.</li><li>Em "Outras agendas", toque em + e depois em "Do URL".</li><li>Cole o link e toque em "Adicionar agenda".</li></ol>
      <p class="suave pequeno">No iPhone: Ajustes › Calendário › Contas › Adicionar conta › Outra › Adicionar calendário assinado.</p></details>
      <p class="suave pequeno">Quem tiver este link vê nomes e horários da agenda. Se ele vazar, toque em "Trocar o link".</p></section>

    <section class="card"><h2 class="h3">WhatsApp automático</h2>
      <p class="suave pequeno">Manda sozinho o lembrete 24 horas antes, o link do retoque grátis no prazo e o pedido de avaliação no dia seguinte. Sem você tocar em nada.</p>
      ${st.zap ? '' : '<p class="caixa">O envio automático ainda está sendo ligado pela Tez. Você já pode deixar marcado: começa a funcionar assim que ficar pronto.</p>'}
      <label class="check"><input type="checkbox" id="zap-auto" ${n.zap_auto ? 'checked' : ''}><span>Mandar mensagens automáticas pelo WhatsApp</span></label>
      ${envios.length ? `<p class="suave pequeno" style="margin-top:8px">Últimos envios: ${envios.map((e) => `${{ lembrete: 'lembrete', retoque: 'retoque', avaliacao: 'avaliação', sinal_cancelado: 'sinal vencido' }[e.tipo]} ${e.status === 'enviado' ? '✓' : e.status === 'erro' ? '✕' : '–'}`).join(', ')}</p>` : ''}</section>

    <section class="card"><h2 class="h3">Pix automático (Mercado Pago)</h2>
      ${n.mp_conectado ? `<p class="item ok"><span aria-hidden="true">✓</span>Conectado. O sinal é confirmado sozinho quando o Pix cai.</p>
        <label class="campo"><span>Se o cliente não pagar o sinal, liberar o horário depois de</span><select id="prazo">${[[0, 'Nunca liberar'], [30, '30 minutos'], [60, '1 hora'], [120, '2 horas'], [1440, '24 horas']].map(([v, t]) => `<option value="${v}" ${n.sinal_prazo_min === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <button type="button" class="btn-link" id="desconectar-mp">Desconectar</button>`
      : `<p class="suave pequeno">Com o Mercado Pago, o cliente paga o sinal por um Pix gerado na hora e o horário fica confirmado sozinho. O dinheiro cai na sua conta do Mercado Pago.</p>
        <form id="mp" class="form" novalidate style="margin-top:0"><label class="campo"><span>Access Token de produção</span><input name="token" type="password" autocomplete="off" placeholder="APP_USR-..."><small>No Mercado Pago: Seu negócio › Configurações › Gestão e administração › Credenciais › Credenciais de produção. Ele fica guardado no servidor e não aparece mais aqui.</small></label>
        <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Conectar</button></form>`}</section>

    <section class="card"><h2 class="h3">App no celular</h2>
      ${instalado ? '<p class="item ok"><span aria-hidden="true">✓</span>Você já está usando o app instalado.</p>'
        : ios ? '<p class="suave pequeno">No iPhone: abra este site no Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início".</p>'
        : '<p class="suave pequeno">Instale o painel como app: abre direto, em tela cheia, sem procurar o link.</p><button type="button" class="btn sec" id="instalar">Instalar app</button>'}
      <label class="check" style="margin-top:8px"><input type="checkbox" id="avisos" ${avisosOn ? 'checked' : ''}><span>Avisar neste aparelho quando chegar agendamento novo<small>Funciona com o painel aberto ou o app em segundo plano.</small></span></label></section>`;
  $('#copiar-ics', corpo).addEventListener('click', () => copiar(ics));
  $('#trocar-ics', corpo).addEventListener('click', async () => {
    if (!confirm('Trocar o link? Quem assinou o link antigo para de receber a agenda e precisa colocar o novo.')) return;
    try { n.ics_token = await db.rpc('novo_link_agenda'); aviso('Link trocado.'); abaConexoes(corpo, n); } catch (e) { aviso(e.message, 'erro'); }
  });
  $('#zap-auto', corpo).addEventListener('change', async (ev) => {
    try { await db.atualizar('negocios', { id: 'eq.' + n.id }, { zap_auto: ev.target.checked }); n.zap_auto = ev.target.checked; aviso(ev.target.checked ? 'Mensagens automáticas ligadas.' : 'Mensagens automáticas desligadas.'); }
    catch (e) { ev.target.checked = !ev.target.checked; aviso(e.message, 'erro'); }
  });
  $('#prazo', corpo)?.addEventListener('change', async (ev) => {
    try { await db.atualizar('negocios', { id: 'eq.' + n.id }, { sinal_prazo_min: Number(ev.target.value) }); n.sinal_prazo_min = Number(ev.target.value); aviso('Prazo salvo.'); } catch (e) { aviso(e.message, 'erro'); }
  });
  $('#desconectar-mp', corpo)?.addEventListener('click', async () => {
    if (!confirm('Desconectar o Mercado Pago? O sinal volta a ser pelo Pix com QR fixo e você confirma na mão.')) return;
    try { await db.rpc('desconectar_mp'); n.mp_conectado = false; aviso('Mercado Pago desconectado.'); abaConexoes(corpo, n); } catch (e) { aviso(e.message, 'erro'); }
  });
  $('#mp', corpo)?.addEventListener('submit', async (ev) => {
    ev.preventDefault(); const f = ev.target; const er = f.querySelector('.erro'); er.hidden = true;
    if (!/^APP_USR-/.test(f.token.value.trim())) { er.textContent = 'O Access Token de produção começa com APP_USR-.'; er.hidden = false; return; }
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try { const r = await db.funcao('mp-conectar', { token: f.token.value.trim() }); f.token.value = ''; n.mp_conectado = true; aviso(`Mercado Pago conectado${r.conta ? ' (' + r.conta + ')' : ''}.`); abaConexoes(corpo, n); }
      catch (e) { er.textContent = e.message; er.hidden = false; }
    });
  });
  $('#instalar', corpo)?.addEventListener('click', async () => {
    if (!pedidoInstalar) return aviso('Use o menu do navegador e toque em "Instalar app" ou "Adicionar à tela inicial".');
    pedidoInstalar.prompt(); await pedidoInstalar.userChoice; pedidoInstalar = null;
  });
  $('#avisos', corpo).addEventListener('change', async (ev) => {
    if (!ev.target.checked) { localStorage.removeItem('tez.avisos'); return; }
    if (typeof Notification === 'undefined') { ev.target.checked = false; return aviso('Este navegador não mostra avisos.', 'erro'); }
    const p = await Notification.requestPermission();
    if (p !== 'granted') { ev.target.checked = false; return aviso('O navegador bloqueou os avisos. Libere nas configurações do site.', 'erro'); }
    localStorage.setItem('tez.avisos', '1'); avisosNovos(n); aviso('Pronto. Avisamos quando chegar horário novo.');
  });
}

// confere de minuto em minuto se chegou agendamento novo e mostra um aviso do sistema
let vigia = null;
export function avisosNovos(n) {
  if (vigia || typeof Notification === 'undefined' || Notification.permission !== 'granted' || localStorage.getItem('tez.avisos') !== '1') return;
  let desde = new Date().toISOString();
  vigia = setInterval(async () => {
    try {
      const novos = await db.ler('agendamentos', { select: 'id,inicio,criado_em,origem,observacao,flash_id,servicos(nome),clientes(nome)', criado_em: 'gt.' + desde, origem: 'eq.link', order: 'criado_em.asc' });
      for (const a of novos) {
        const x = noFuso(a.inicio); desde = a.criado_em;
        const titulo = `Novo horário: ${primeiro(a.clientes?.nome)}`; const corpo = `${a.flash_id ? a.observacao : a.servicos?.nome} · ${dataCurta(x.data)} às ${x.hora}`;
        const reg = await navigator.serviceWorker?.getRegistration();
        if (reg) reg.showNotification(titulo, { body: corpo, tag: a.id, icon: caminho('/favicon.svg') }); else new Notification(titulo, { body: corpo, tag: a.id });
      }
    } catch { /* tenta de novo no próximo minuto */ }
  }, 60000);
}

// ======================= Fotos antes e depois =======================
export async function modalFotos(n, clienteId, nome, agendamentoId = null) {
  const d = modal(`${topoModal('Fotos de ' + esc(nome || 'cliente'))}<div id="fotos-corpo"><p class="carregando">Carregando…</p></div>`);
  const desenha = async () => {
    const fotos = await db.ler('fotos_cliente', { select: '*', cliente_id: 'eq.' + clienteId, order: 'criado_em.desc' });
    const fichas = await db.ler('fichas', { select: 'respostas,assinada_em', cliente_id: 'eq.' + clienteId, order: 'assinada_em.desc', limit: '1' }).catch(() => []);
    const autorizou = fichas[0]?.respostas?.uso_imagem;
    const c = $('#fotos-corpo', d);
    c.innerHTML = `<p class="${autorizou ? 'item ok' : 'caixa'}">${autorizou ? '<span aria-hidden="true">✓</span>O cliente autorizou o uso das fotos na última ficha.' : autorizou === false ? 'O cliente <b>não</b> autorizou o uso das fotos. Guarde só para o histórico.' : 'A última ficha não tem a autorização de uso de imagem.'}</p>
      <form class="form" novalidate style="margin-top:8px"><div class="duas"><label class="campo"><span>Tipo</span><select name="tipo"><option value="antes">Antes</option><option value="depois" selected>Depois</option><option value="outra">Outra</option></select></label>
      <label class="campo"><span>Foto</span><input name="foto" type="file" accept="image/*" multiple></label></div><p class="erro" role="alert" hidden></p></form>
      <div class="galeria edit">${fotos.map((f) => `<figure data-f="${f.id}"><span class="carregando pequeno">Carregando…</span><figcaption><b>${{ antes: 'Antes', depois: 'Depois', outra: 'Foto' }[f.tipo]}</b> · ${esc(new Date(f.criado_em).toLocaleDateString('pt-BR'))}<br>
        ${autorizou ? `<button type="button" class="btn-link" data-portfolio="${f.id}">Pôr nos trabalhos</button>` : ''}<button type="button" class="btn-link" data-apaga-foto="${f.id}">Apagar</button></figcaption></figure>`).join('') || '<p class="suave">Nenhuma foto ainda. As fotos ficam guardadas em sigilo, só a equipe vê.</p>'}</div>`;
    const urls = {};
    fotos.forEach(async (f) => { const u = await arquivos.verPrivado('fotos', f.caminho); urls[f.id] = u; const fig = c.querySelector(`[data-f="${f.id}"] .carregando`); if (fig) fig.outerHTML = u ? `<a href="${u}" target="_blank"><img src="${u}" alt="Foto ${f.tipo}"></a>` : '<span class="suave pequeno">Indisponível</span>'; });
    const f = c.querySelector('form');
    f.foto.addEventListener('change', async () => {
      const arqs = [...f.foto.files].slice(0, 6); if (!arqs.length) return;
      aviso('Enviando…');
      try {
        for (const a of arqs) {
          const cam = await arquivos.enviar('fotos', `${n.id}/${clienteId}/${crypto.randomUUID()}.jpg`, await reduzFoto(a, 1800));
          await db.inserir('fotos_cliente', { negocio_id: n.id, cliente_id: clienteId, agendamento_id: agendamentoId, tipo: f.tipo.value, caminho: cam });
        }
        aviso('Fotos guardadas.'); desenha();
      } catch (e) { erroEm(c, e.message); }
    });
    $$('[data-apaga-foto]', c).forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Apagar esta foto?')) return;
      const x = fotos.find((y) => y.id === b.dataset.apagaFoto);
      try { await db.apagar('fotos_cliente', { id: 'eq.' + x.id }); await arquivos.apagar('fotos', x.caminho); desenha(); } catch (e) { aviso(e.message, 'erro'); }
    }));
    $$('[data-portfolio]', c).forEach((b) => b.addEventListener('click', () => ocupado(b, async () => {
      try {
        const blob = await (await fetch(urls[b.dataset.portfolio])).blob();
        const cam = await arquivos.enviar('portfolio', `${n.id}/${crypto.randomUUID()}.jpg`, blob);
        await db.inserir('portfolio', { negocio_id: n.id, caminho: cam }); aviso('Foto adicionada aos trabalhos da sua página.');
      } catch (e) { aviso(e.message, 'erro'); }
    })));
  };
  desenha().catch((e) => { $('#fotos-corpo', d).innerHTML = `<p class="erro">${esc(e.message)}</p>`; });
}

// ======================= Retoque grátis (no topo da agenda) =======================
export async function blocoRetoques(n) {
  let ags = [], feitos = [];
  try {
    [ags, feitos] = await Promise.all([
      db.ler('agendamentos', { select: 'id,codigo,inicio,cliente_id,servicos!inner(nome,retoque_servico_id,retoque_dias),clientes(nome,whatsapp)', status: 'eq.concluido', 'servicos.retoque_servico_id': 'not.is.null', inicio: 'gte.' + new Date(Date.now() - 220 * 864e5).toISOString(), limit: '1000' }),
      db.ler('agendamentos', { select: 'retoque_de', retoque_de: 'not.is.null', status: 'neq.cancelado', limit: '2000' })]);
  } catch { return { html: '', ligar: () => {} }; }
  const ja = new Set(feitos.map((x) => x.retoque_de)); const hj = hoje();
  const itens = ags.filter((a) => a.servicos?.retoque_servico_id && !ja.has(a.id)).map((a) => {
    const dia = noFuso(a.inicio).data; const dias = a.servicos.retoque_dias || 30;
    return { a, desde: somaDias(dia, Math.max(1, dias - 7)), ate: somaDias(dia, dias + 30) };
  }).filter((x) => x.desde <= hj && hj <= x.ate).sort((x, y) => (x.ate < y.ate ? -1 : 1));
  if (!itens.length) return { html: '', ligar: () => {} };
  const html = `<section class="card avisos"><div class="p-titulo"><h2 class="h3">Retoques grátis para marcar</h2><span class="contador">${itens.length}</span></div>
    <p class="suave pequeno">${n.zap_auto ? 'O WhatsApp automático já manda o link no prazo. Se quiser, mande você mesmo.' : 'Mande o link: o cliente escolhe o horário do retoque sem pagar nada.'}</p>
    ${itens.map(({ a, ate }) => { const msg = `Oi, ${primeiro(a.clientes?.nome)}! Chegou a hora do seu retoque grátis de ${a.servicos.nome} em ${n.nome}. Escolha o horário por aqui (vale até ${dataCurta(ate)}): ${endereco('/r/' + a.codigo)}`;
      return `<div class="linha-pro"><div><b>${esc(a.clientes?.nome)}</b><small class="suave">${esc(a.servicos.nome)} · até ${esc(dataCurta(ate))}</small></div>
      <a class="btn sec" href="${linkZap(a.clientes?.whatsapp || '', msg)}" target="_blank" rel="noopener">Mandar link</a></div>`; }).join('')}</section>`;
  return { html, ligar: () => {} };
}

// ======================= Clientes: lista com fotos e importação =======================
export function secaoTodos(n, clientes, ags, params) {
  const q = (params.get('q') || '').toLowerCase();
  const visitas = {}; for (const a of ags) if (a.status === 'concluido') visitas[a.cliente_id] = (visitas[a.cliente_id] || 0) + 1;
  const lista = clientes.filter((c) => !q || c.nome.toLowerCase().includes(q) || c.whatsapp.includes(q.replace(/\D/g, '') || '#')).slice(0, 300);
  const html = `<form class="busca" id="busca-cli"><label class="sr" for="qc">Buscar cliente</label><input id="qc" type="search" value="${esc(params.get('q') || '')}" placeholder="Buscar por nome ou WhatsApp"></form>
    <p class="suave pequeno">${clientes.length} ${clientes.length === 1 ? 'cliente' : 'clientes'}${q ? ` · ${lista.length} encontrados` : ''}.</p>
    ${lista.map((c) => `<div class="linha-pro"><div><b>${esc(c.nome)}</b><small class="suave">${visitas[c.id] ? `${visitas[c.id]} ${visitas[c.id] === 1 ? 'visita' : 'visitas'}` : 'Sem atendimento concluído'}</small></div>
      <button type="button" class="btn-link" data-fotos-cli="${c.id}">Fotos</button><a class="btn-link" href="${linkZap(c.whatsapp, `Oi, ${primeiro(c.nome)}!`)}" target="_blank" rel="noopener">WhatsApp</a></div>`).join('') || '<div class="vazio-card"><p class="suave">Nenhum cliente. Quem agenda pelo link entra aqui sozinho, ou importe sua lista.</p></div>'}`;
  return { html, ligar(corpo) {
    $('#busca-cli', corpo)?.addEventListener('submit', (ev) => { ev.preventDefault(); ir(`/painel?aba=clientes&sec=todos&q=${encodeURIComponent($('#qc', corpo).value)}`); });
    $$('[data-fotos-cli]', corpo).forEach((b) => b.addEventListener('click', () => { const c = clientes.find((x) => x.id === b.dataset.fotosCli); modalFotos(n, c.id, c.nome); }));
  } };
}

// lê CSV (planilha) ou VCF (contatos do celular)
function lerContatos(txt, nome) {
  const out = [];
  if (/\.vcf$/i.test(nome) || /BEGIN:VCARD/i.test(txt)) {
    for (const bloco of txt.split(/END:VCARD/i)) {
      const fn = bloco.match(/^FN[^:]*:(.+)$/im)?.[1]?.trim();
      const tel = bloco.match(/^TEL[^:]*:(.+)$/im)?.[1]?.trim();
      const em = bloco.match(/^EMAIL[^:]*:(.+)$/im)?.[1]?.trim();
      if (fn && tel) out.push({ nome: fn, whatsapp: tel, email: em || null });
    }
    return out;
  }
  const linhas = txt.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (!linhas.length) return out;
  const sep = (linhas[0].match(/;/g) || []).length >= (linhas[0].match(/,/g) || []).length ? ';' : ',';
  const partes = (l) => l.split(sep).map((x) => x.replace(/^"|"$/g, '').trim());
  const cab = partes(linhas[0]).map((h) => h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const temCab = cab.some((h) => /nome|name|whats|telefone|celular|phone/.test(h));
  const idx = (re, pad) => { const i = cab.findIndex((h) => re.test(h)); return i >= 0 ? i : temCab ? -1 : pad; };
  const iN = idx(/nome|name/, 0), iW = idx(/whats|telefone|celular|phone|fone/, 1), iE = idx(/e-?mail/, 2), iD = idx(/nasc|aniver|birth/, 3);
  for (const l of linhas.slice(temCab ? 1 : 0)) {
    const p = partes(l); const nasc = p[iD]?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    out.push({ nome: p[iN] || '', whatsapp: p[iW] || '', email: iE >= 0 ? p[iE] || null : null, nascimento: nasc ? `${nasc[3]}-${nasc[2]}-${nasc[1]}` : null });
  }
  return out;
}

export function secaoImportar(n) {
  const html = `<section class="card"><h2 class="h3">Importar clientes</h2>
    <p class="suave pequeno">Traga sua lista de uma planilha (CSV com as colunas nome, whatsapp, email e nascimento) ou dos contatos do celular (arquivo .vcf). Quem já está cadastrado com o mesmo WhatsApp fica como está.</p>
    <label class="btn sec">Escolher arquivo<input type="file" id="arq-cli" accept=".csv,.txt,.vcf,text/csv,text/vcard" hidden></label>
    <div id="previa"></div>
    <details><summary class="btn-link">Como exportar os contatos do celular</summary><p class="suave pequeno">Android: app Contatos › Corrigir e gerenciar › Exportar para arquivo (.vcf). iPhone: icloud.com › Contatos › selecione › Exportar vCard. Na planilha do Excel ou Google: Arquivo › Fazer download › CSV.</p></details></section>`;
  return { html, ligar(corpo) {
    $('#arq-cli', corpo).addEventListener('change', async (ev) => {
      const arq = ev.target.files[0]; if (!arq) return;
      const lista = lerContatos(await arq.text(), arq.name).filter((c) => c.nome.trim().length >= 3 && soDigitos(c.whatsapp).length >= 10);
      const prev = $('#previa', corpo);
      if (!lista.length) { prev.innerHTML = '<p class="erro">Não achei contatos com nome e telefone nesse arquivo.</p>'; return; }
      prev.innerHTML = `<p>${lista.length} ${lista.length === 1 ? 'contato encontrado' : 'contatos encontrados'}. Primeiros: ${lista.slice(0, 3).map((c) => esc(c.nome)).join(', ')}.</p><button type="button" class="btn" id="importar">Importar ${lista.length}</button>`;
      $('#importar', corpo).addEventListener('click', (e2) => ocupado(e2.currentTarget, async () => {
        let novos = 0, ign = 0;
        try {
          for (let i = 0; i < lista.length; i += 500) {
            const r = await db.rpc('importar_clientes', { p: lista.slice(i, i + 500).map((c) => ({ ...c, whatsapp: soDigitos(c.whatsapp).replace(/^55(?=\d{10,11}$)/, '') })) });
            novos += r.novos; ign += r.ignorados;
          }
          prev.innerHTML = `<p class="caixa">${novos} ${novos === 1 ? 'cliente novo' : 'clientes novos'}${ign ? `, ${ign} já existiam ou estavam incompletos` : ''}.</p>`;
        } catch (e) { prev.innerHTML = `<p class="erro">${esc(e.message)}</p>`; }
      }));
    });
  } };
}

// ======================= IA: sugestão para o orçamento =======================
export async function sugestaoIA(orcamentoId) {
  return db.funcao('ia', { modo: 'orcamento', orcamento_id: orcamentoId });
}
