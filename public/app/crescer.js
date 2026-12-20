// Painel: lembretes, lista de espera, orçamentos, página do negócio (portfólio e avaliações), clientes, pacotes e vales.
import { db, arquivos, reduzFoto } from './sb.js';
import { secaoTodos, secaoImportar, orcamentoParaProjeto, sugestaoIA } from './mais.js';
import { esc, $, $$, dinheiro, lerDinheiro, hoje, somaDias, dataCurta, dataLonga, noFuso, linkZap, endereco, aviso, ocupado, copiar, soDigitos } from './util.js';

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

// ---------------- Lembretes de amanhã e lista de espera (no topo da agenda) ----------------
export async function blocoAvisos(n, todos) {
  const amanha = somaDias(hoje(), 1);
  const lembrar = todos.filter((a) => ['marcado', 'confirmado'].includes(a.status) && noFuso(a.inicio).data === amanha && !a.lembrete_em);
  let espera = [];
  try { espera = await db.ler('lista_espera', { select: 'id,data,nome,whatsapp,avisado_em,servicos(nome)', data: 'gte.' + hoje(), order: 'data.asc,criado_em.asc' }); } catch { /* sem permissão */ }
  const html = `${lembrar.length ? `<section class="card avisos"><div class="p-titulo"><h2 class="h3">Lembrar os clientes de amanhã</h2><span class="contador">${lembrar.length}</span></div>
      <p class="suave pequeno">Cada mensagem leva o link do horário, onde o cliente confirma, remarca${n.sinal_pct ? ', paga o sinal' : ''} ou cancela.</p>
      ${lembrar.map((a) => { const { hora } = noFuso(a.inicio); const msg = `Oi, ${primeiro(a.clientes?.nome)}! Passando para lembrar do seu horário amanhã às ${hora} em ${n.nome} (${a.servicos?.nome}). Confirme por aqui: ${endereco('/a/' + a.codigo)}`;
        return `<div class="linha-pro"><div><b>${hora} · ${esc(a.clientes?.nome)}</b><small class="suave">${esc(a.servicos?.nome)}</small></div>
        <a class="btn sec" href="${linkZap(a.clientes?.whatsapp || '', msg)}" target="_blank" rel="noopener" data-lembrei="${a.id}">Lembrar</a></div>`; }).join('')}</section>` : ''}
    ${espera.length ? `<section class="card avisos"><div class="p-titulo"><h2 class="h3">Lista de espera</h2><span class="contador">${espera.length}</span></div>
      <p class="suave pequeno">Quando alguém cancelar, avise quem está esperando aquele dia.</p>
      ${espera.map((e) => { const msg = `Oi, ${primeiro(e.nome)}! Vagou horário em ${n.nome} no dia ${dataCurta(e.data)}. Se ainda quiser, agende por aqui: ${endereco('/e/' + n.slug)}`;
        return `<div class="linha-pro"><div><b>${esc(dataCurta(e.data))} · ${esc(e.nome)}</b><small class="suave">${esc(e.servicos?.nome || '')}${e.avisado_em ? ' · avisado' : ''}</small></div>
        <a class="btn sec" href="${linkZap(e.whatsapp, msg)}" target="_blank" rel="noopener" data-avisei="${e.id}">Avisar</a>
        <button type="button" class="ico" data-tira-espera="${e.id}" aria-label="Tirar ${esc(e.nome)} da lista">✕</button></div>`; }).join('')}</section>` : ''}`;
  const ligar = (corpo, recarrega) => {
    $$('[data-lembrei]', corpo).forEach((b) => b.addEventListener('click', () => { db.atualizar('agendamentos', { id: 'eq.' + b.dataset.lembrei }, { lembrete_em: new Date().toISOString() }).then(recarrega).catch(() => {}); }));
    $$('[data-avisei]', corpo).forEach((b) => b.addEventListener('click', () => { db.atualizar('lista_espera', { id: 'eq.' + b.dataset.avisei }, { avisado_em: new Date().toISOString() }).then(recarrega).catch(() => {}); }));
    $$('[data-tira-espera]', corpo).forEach((b) => b.addEventListener('click', async () => { try { await db.apagar('lista_espera', { id: 'eq.' + b.dataset.tiraEspera }); recarrega(); } catch (e) { aviso(e.message, 'erro'); } }));
  };
  return { html, ligar };
}

// ---------------- Orçamentos ----------------
const ST_ORC = { novo: 'Novo', respondido: 'Respondido', aceito: 'Aceito', recusado: 'Recusado', arquivado: 'Arquivado' };
export async function abaOrcamentos(corpo, n, params) {
  const filtro = params.get('st') || 'abertos';
  const [lista, pros] = await Promise.all([
    db.ler('orcamentos', { select: '*', order: 'criado_em.desc', limit: '200' }),
    db.ler('profissionais', { select: 'id,nome', ativo: 'eq.true', atende: 'eq.true' })]);
  const vis = lista.filter((o) => (filtro === 'abertos' ? ['novo', 'respondido'].includes(o.status) : o.status === filtro));
  const novos = lista.filter((o) => o.status === 'novo').length;
  corpo.innerHTML = `<h1>Orçamentos</h1>
    <p class="suave">Pedidos que chegam pela aba "Pedir orçamento" do seu link. Responda com valor e tempo; o cliente vê a resposta no link dele.</p>
    <nav class="filtros">${[['abertos', `Em aberto${novos ? ` (${novos} novos)` : ''}`], ['aceito', 'Aceitos'], ['recusado', 'Recusados'], ['arquivado', 'Arquivados']].map(([k, t]) => `<a href="/painel?aba=orcamentos&st=${k}" data-link ${k === filtro ? 'aria-current="true"' : ''}>${t}</a>`).join('')}</nav>
    ${vis.length ? vis.map((o) => `<article class="ag"><div class="ag-info"><b>${esc(o.nome)} <span class="chip ${o.status === 'novo' ? 'vence' : 'pend'}">${ST_ORC[o.status]}</span></b>
      <span>${esc(o.descricao.slice(0, 140))}${o.descricao.length > 140 ? '…' : ''}</span>
      <span class="suave pequeno">${[o.local_corpo, o.tamanho].filter(Boolean).map(esc).join(' · ')}${o.fotos.length ? ` · ${o.fotos.length} ${o.fotos.length === 1 ? 'foto' : 'fotos'}` : ''} · ${new Date(o.criado_em).toLocaleDateString('pt-BR')}</span>
      ${o.valor_centavos != null ? `<span class="pequeno">Respondido: ${dinheiro(o.valor_centavos)}${o.sessoes ? ` · ${o.sessoes} ${o.sessoes === 1 ? 'sessão' : 'sessões'}` : ''}</span>` : ''}
      <span class="ag-acoes"><button type="button" class="btn-link" data-abrir="${o.id}">${o.status === 'novo' ? 'Responder' : 'Abrir'}</button></span></div></article>`).join('')
      : '<div class="vazio-card"><p class="suave">Nenhum pedido aqui. Divulgue o seu link: a aba "Pedir orçamento" já está nele.</p></div>'}`;
  $$('[data-abrir]', corpo).forEach((b) => b.addEventListener('click', () => abrirOrcamento(lista.find((o) => o.id === b.dataset.abrir), n, pros, () => abaOrcamentos(corpo, n, params))));
}

async function abrirOrcamento(o, n, pros, depois) {
  const d = modal(`${topoModal('Orçamento de ' + esc(o.nome))}
    <p>${esc(o.descricao)}</p><p class="suave pequeno">${[o.local_corpo, o.tamanho].filter(Boolean).map(esc).join(' · ')}</p>
    <div class="galeria" id="refs">${o.fotos.map(() => '<figure><span class="carregando pequeno">Carregando foto…</span></figure>').join('')}</div>
    <form class="form" novalidate>
      <div class="duas"><label class="campo"><span>Valor (R$)</span><input name="valor" inputmode="decimal" value="${o.valor_centavos != null ? (o.valor_centavos / 100).toFixed(2).replace('.', ',') : ''}"></label>
      <label class="campo"><span>Sessões</span><input name="sessoes" inputmode="numeric" value="${o.sessoes || ''}" placeholder="1"></label></div>
      ${pros.length > 1 ? `<label class="campo"><span>Quem vai fazer</span><select name="pro"><option value="">A definir</option>${pros.map((p) => `<option value="${p.id}" ${p.id === o.profissional_id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label>` : ''}
      <label class="campo"><span>Mensagem</span><textarea name="resposta" rows="3" maxlength="600" placeholder="Ex.: dá para fazer em uma sessão de 3 horas.">${esc(o.resposta || '')}</textarea></label>
      <p class="erro" role="alert" hidden></p>
      <div class="ia-box" id="ia-box"><button type="button" class="btn sec" id="ia">Pedir sugestão da IA</button><small class="suave">A IA olha a descrição, as fotos e os seus preços e sugere valor, sessões e uma mensagem. Você decide.</small></div>
      <button class="btn" type="submit">Salvar e mandar no WhatsApp</button>
      <div class="link-acoes"><button type="button" class="btn sec" id="virar-projeto">Cliente aceitou: virar projeto</button><button type="button" class="btn sec" data-st="aceito">Cliente aceitou</button><button type="button" class="btn sec" data-st="recusado">Recusado</button><button type="button" class="btn sec" data-st="arquivado">Arquivar</button></div>
    </form>`);
  o.fotos.forEach(async (c, i) => { const u = await arquivos.verPrivado('referencias', c); const fig = d.querySelectorAll('#refs figure')[i]; if (fig) fig.innerHTML = u ? `<a href="${u}" target="_blank"><img src="${u}" alt="Referência ${i + 1}"></a>` : '<span class="suave pequeno">Foto indisponível</span>'; });
  const f = d.querySelector('form');
  $('#virar-projeto', d).addEventListener('click', async () => { d.close(); try { await orcamentoParaProjeto(n, o, depois); } catch (e) { aviso(e.message, 'erro'); } });
  $('#ia', d).addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
    const box = $('#ia-box', d);
    try {
      const s = await sugestaoIA(o.id);
      box.innerHTML = `<b>Sugestão da IA</b><p>${s.preco_min != null ? `Entre ${dinheiro(s.preco_min)} e ${dinheiro(s.preco_max)}` : 'Sem valor sugerido'}${s.sessoes ? ` · ${s.sessoes} ${s.sessoes === 1 ? 'sessão' : 'sessões'}` : ''}${s.horas ? ` · cerca de ${s.horas} h` : ''}</p>
        ${s.observacao ? `<p class="suave pequeno">${esc(s.observacao)}</p>` : ''}<button type="button" class="btn sec" id="usar-ia">Usar sugestão</button>`;
      $('#usar-ia', d).addEventListener('click', () => {
        if (s.preco_max != null) f.valor.value = ((Math.round((s.preco_min + s.preco_max) / 2 / 1000) * 1000) / 100).toFixed(2).replace('.', ',');
        if (s.sessoes) f.sessoes.value = s.sessoes; if (s.mensagem) f.resposta.value = s.mensagem.slice(0, 600);
      });
    } catch (e) { box.insertAdjacentHTML('beforeend', `<p class="erro">${esc(e.message)}</p>`); }
  }));
  $$('[data-st]', d).forEach((b) => b.addEventListener('click', async () => { try { await db.atualizar('orcamentos', { id: 'eq.' + o.id }, { status: b.dataset.st }); d.close(); depois(); } catch (e) { erroEm(d, e.message); } }));
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const valor = lerDinheiro(f.valor.value); const sessoes = Number(f.sessoes.value) || null;
    if (valor == null && !f.resposta.value.trim()) return erroEm(d, 'Informe o valor ou escreva uma mensagem.');
    const zap = window.open('', '_blank');
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        await db.atualizar('orcamentos', { id: 'eq.' + o.id }, { status: 'respondido', valor_centavos: valor, sessoes, resposta: f.resposta.value.trim() || null, respondido_em: new Date().toISOString(), profissional_id: f.pro?.value || o.profissional_id || null });
        const msg = `Oi, ${primeiro(o.nome)}! Seu orçamento em ${n.nome} está pronto${valor != null ? `: ${dinheiro(valor)}` : ''}. Veja os detalhes e agende por aqui: ${endereco('/o/' + o.codigo)}`;
        if (zap) zap.location = linkZap(o.whatsapp, msg); else location.href = linkZap(o.whatsapp, msg);
        d.close(); aviso('Orçamento respondido.'); depois();
      } catch (e) { zap?.close(); erroEm(d, e.message); }
    });
  });
}

// ---------------- Página do negócio ----------------
const ESTILOS = { tatuagem: ['Fineline', 'Blackwork', 'Realismo', 'Old school', 'Aquarela', 'Lettering'], micro: ['Fio a fio', 'Shadow', 'Lábios', 'Olhos'], clinica: ['Antes e depois', 'Facial', 'Corporal'], piercing: ['Orelha', 'Nariz', 'Boca', 'Corpo'] };
export async function abaPagina(corpo, n) {
  const [fotos, avs, pros] = await Promise.all([
    db.ler('portfolio', { select: '*', order: 'ordem.asc,criado_em.desc' }),
    db.ler('avaliacoes', { select: 'id,nota,comentario,publica,criado_em,agendamentos(clientes(nome))', order: 'criado_em.desc', limit: '50' }),
    db.ler('profissionais', { select: 'id,nome', ativo: 'eq.true', atende: 'eq.true' })]);
  const media = avs.length ? (avs.reduce((s, v) => s + v.nota, 0) / avs.length).toFixed(1).replace('.', ',') : null;
  corpo.innerHTML = `<div class="p-titulo"><h1>Sua página</h1><a class="btn sec" href="/e/${esc(n.slug)}" target="_blank">Ver como cliente</a></div>
    <form id="fp" class="form card" novalidate><h2 class="h3">Apresentação e sinal</h2>
      <label class="campo"><span>Sobre o negócio</span><textarea name="bio" rows="3" maxlength="400" placeholder="Ex.: fineline e blackwork em Pinheiros, ambiente reservado.">${esc(n.bio || '')}</textarea></label>
      <label class="campo"><span>Instagram</span><span class="prefixo"><span>@</span><input name="instagram" value="${esc(n.instagram || '')}" maxlength="30"></span></label>
      <label class="campo"><span>Sinal por Pix ao agendar</span><select name="sinal">${[0, 10, 20, 30, 50, 100].map((p) => `<option value="${p}" ${n.sinal_pct === p ? 'selected' : ''}>${p ? p + '% do valor do serviço' : 'Não pedir sinal'}</option>`).join('')}</select>
        <small>O cliente vê o QR Code do Pix no link do horário. Você marca "Sinal pago" na agenda quando cair na sua conta.</small></label>
      <div class="duas"><label class="campo"><span>Chave Pix</span><input name="chave" value="${esc(n.chave_pix || '')}" maxlength="120"></label>
      <label class="campo"><span>Nome no Pix</span><input name="pix_nome" value="${esc(n.pix_nome || '')}" maxlength="25" placeholder="Como aparece no banco"></label></div>
      <label class="campo"><span>Cidade no Pix</span><input name="pix_cidade" value="${esc(n.pix_cidade || '')}" maxlength="15" placeholder="Ex.: SAO PAULO"></label>
      <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Salvar</button></form>
    <section class="card"><div class="p-titulo"><h2 class="h3">Trabalhos (${fotos.length})</h2><label class="btn sec">Adicionar fotos<input type="file" accept="image/*" multiple hidden id="novas"></label></div>
      <p class="suave pequeno">Aparecem na aba "Trabalhos" do seu link e na vitrine.</p>
      <div class="galeria edit">${fotos.map((f) => `<figure><img src="${arquivos.publico('portfolio', f.caminho)}" alt="${esc(f.legenda || f.estilo || 'Trabalho')}" loading="lazy">
        <figcaption><select data-estilo="${f.id}" aria-label="Estilo"><option value="">Sem estilo</option>${(ESTILOS[n.area] || []).concat(f.estilo && !(ESTILOS[n.area] || []).includes(f.estilo) ? [f.estilo] : []).map((e) => `<option ${e === f.estilo ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select>
        ${pros.length > 1 ? `<select data-pro="${f.id}" aria-label="Profissional"><option value="">Equipe</option>${pros.map((p) => `<option value="${p.id}" ${p.id === f.profissional_id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>` : ''}
        <button type="button" class="btn-link" data-apaga="${f.id}">Apagar</button></figcaption></figure>`).join('')}</div></section>
    <section class="card"><div class="p-titulo"><h2 class="h3">Avaliações</h2>${media ? `<b>★ ${media} (${avs.length})</b>` : ''}</div>
      ${avs.length ? avs.map((v) => `<div class="linha-pro"><div><b>${'★'.repeat(v.nota)}${'☆'.repeat(5 - v.nota)} · ${esc(primeiro(v.agendamentos?.clientes?.nome))}</b><small class="suave">${esc(v.comentario || 'Sem comentário')}</small></div>
        <label class="check pequeno"><input type="checkbox" data-publica="${v.id}" ${v.publica ? 'checked' : ''}><span>Mostrar</span></label></div>`).join('')
      : '<p class="suave">Depois de cada atendimento concluído, o cliente pode avaliar pelo link do horário.</p>'}</section>`;
  const recarrega = () => abaPagina(corpo, n);
  const f = $('#fp', corpo);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault(); const er = f.querySelector('.erro'); er.hidden = true;
    const sinal = Number(f.sinal.value); const chave = f.chave.value.trim();
    if (sinal && !chave) { er.textContent = 'Para pedir sinal, informe a chave Pix.'; er.hidden = false; return f.chave.focus(); }
    const ig = f.instagram.value.trim().replace(/^@/, '');
    if (ig && !/^[A-Za-z0-9._]{1,30}$/.test(ig)) { er.textContent = 'Confira o Instagram: só letras, números, ponto e sublinhado.'; er.hidden = false; return; }
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        const campos = { bio: f.bio.value.trim() || null, instagram: ig || null, sinal_pct: sinal, chave_pix: chave || null, pix_nome: f.pix_nome.value.trim() || null, pix_cidade: f.pix_cidade.value.trim() || null };
        await db.atualizar('negocios', { id: 'eq.' + n.id }, campos); Object.assign(n, campos); aviso('Página salva.');
      } catch (e) { er.textContent = e.message; er.hidden = false; }
    });
  });
  $('#novas', corpo).addEventListener('change', async (ev) => {
    const arqs = [...ev.target.files].slice(0, 12); if (!arqs.length) return;
    aviso(`Enviando ${arqs.length} ${arqs.length === 1 ? 'foto' : 'fotos'}…`);
    try {
      for (const a of arqs) {
        const caminho = await arquivos.enviar('portfolio', `${n.id}/${crypto.randomUUID()}.jpg`, await reduzFoto(a, 1600));
        await db.inserir('portfolio', { negocio_id: n.id, caminho });
      }
      aviso('Fotos adicionadas.'); recarrega();
    } catch (e) { aviso(e.message, 'erro'); }
  });
  $$('[data-estilo]', corpo).forEach((s) => s.addEventListener('change', () => db.atualizar('portfolio', { id: 'eq.' + s.dataset.estilo }, { estilo: s.value || null }).catch((e) => aviso(e.message, 'erro'))));
  $$('[data-pro]', corpo).forEach((s) => s.addEventListener('change', () => db.atualizar('portfolio', { id: 'eq.' + s.dataset.pro }, { profissional_id: s.value || null }).catch((e) => aviso(e.message, 'erro'))));
  $$('[data-apaga]', corpo).forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Apagar esta foto?')) return;
    const f2 = fotos.find((x) => x.id === b.dataset.apaga);
    try { await db.apagar('portfolio', { id: 'eq.' + f2.id }); await arquivos.apagar('portfolio', f2.caminho); recarrega(); } catch (e) { aviso(e.message, 'erro'); }
  }));
  $$('[data-publica]', corpo).forEach((c) => c.addEventListener('change', () => db.atualizar('avaliacoes', { id: 'eq.' + c.dataset.publica }, { publica: c.checked }).then(() => aviso(c.checked ? 'Avaliação visível.' : 'Avaliação escondida.')).catch((e) => aviso(e.message, 'erro'))));
}

// ---------------- Clientes: retornos, sumidos, relatórios, pacotes e vales ----------------
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export async function abaClientes(corpo, n, params) {
  const sec = params.get('sec') || 'todos';
  const desde = new Date(Date.now() - 400 * 864e5).toISOString();
  const [ags, clientes, servicos] = await Promise.all([
    db.ler('agendamentos', { select: 'id,inicio,status,cliente_id,servico_id,valor_centavos,servicos(nome,retorno_dias,preco_centavos),clientes(nome,whatsapp)', inicio: 'gte.' + desde, order: 'inicio.asc', limit: '5000' }),
    db.ler('clientes', { select: 'id,nome,whatsapp', order: 'nome.asc', limit: '5000' }),
    db.ler('servicos', { select: 'id,nome,preco_centavos', ativo: 'eq.true', order: 'ordem.asc' })]);
  const hj = hoje(); const agora = Date.now();
  const futuros = new Set(ags.filter((a) => ['marcado', 'confirmado'].includes(a.status) && new Date(a.inicio) > agora).map((a) => a.cliente_id));
  const conc = ags.filter((a) => a.status === 'concluido');
  const abas = [['todos', 'Todos'], ['retornos', 'Retornos'], ['sumidos', 'Sumidos'], ['relatorios', 'Relatórios'], ['pacotes', 'Pacotes'], ['vales', 'Vale-presente'], ...(n.papel !== 'profissional' ? [['importar', 'Importar']] : [])];
  let extra = null;
  if (sec === 'todos') extra = secaoTodos(n, clientes, ags, params);
  if (sec === 'importar') extra = secaoImportar(n);
  let html = '';
  if (sec === 'retornos') {
    const ultimo = {};
    for (const a of conc) if (a.servicos?.retorno_dias) ultimo[a.cliente_id + a.servico_id] = a;
    const itens = Object.values(ultimo).map((a) => ({ a, quando: somaDias(noFuso(a.inicio).data, a.servicos.retorno_dias) }))
      .filter((x) => x.quando <= somaDias(hj, 7) && !futuros.has(x.a.cliente_id)).sort((x, y) => (x.quando < y.quando ? -1 : 1));
    html = `<p class="suave">Clientes que já deveriam voltar (ou voltam nos próximos 7 dias) e ainda não marcaram. O prazo de retorno fica em cada serviço, na aba Serviços.</p>
      ${itens.length ? itens.map(({ a, quando }) => { const msg = `Oi, ${primeiro(a.clientes?.nome)}! Está na hora do seu retorno de ${a.servicos.nome} em ${n.nome}. Agende por aqui: ${endereco('/e/' + n.slug)}`;
        return `<div class="linha-pro"><div><b>${esc(a.clientes?.nome)}</b><small class="suave">${esc(a.servicos.nome)} · ${quando < hj ? 'atrasado desde' : 'até'} ${esc(dataCurta(quando))}</small></div><a class="btn sec" href="${linkZap(a.clientes?.whatsapp || '', msg)}" target="_blank" rel="noopener">Chamar</a></div>`; }).join('')
      : '<div class="vazio-card"><p class="suave">Nenhum retorno pendente. Defina o prazo de retorno dos serviços (ex.: retoque em 30 dias) na aba Serviços.</p></div>'}`;
  }
  if (sec === 'sumidos') {
    const ultimaVez = {};
    for (const a of conc) ultimaVez[a.cliente_id] = a;
    const lim = new Date(agora - 90 * 864e5);
    const itens = Object.values(ultimaVez).filter((a) => new Date(a.inicio) < lim && !futuros.has(a.cliente_id)).sort((x, y) => (x.inicio < y.inicio ? 1 : -1));
    html = `<p class="suave">Clientes que vieram pelo menos uma vez e não voltam há mais de 90 dias.</p>
      ${itens.length ? itens.map((a) => { const msg = `Oi, ${primeiro(a.clientes?.nome)}! Sentimos sua falta em ${n.nome}. Quer marcar um horário? ${endereco('/e/' + n.slug)}`;
        return `<div class="linha-pro"><div><b>${esc(a.clientes?.nome)}</b><small class="suave">Última vez: ${esc(new Date(a.inicio).toLocaleDateString('pt-BR'))} · ${esc(a.servicos?.nome)}</small></div><a class="btn sec" href="${linkZap(a.clientes?.whatsapp || '', msg)}" target="_blank" rel="noopener">Chamar</a></div>`; }).join('')
      : '<div class="vazio-card"><p class="suave">Ninguém sumido por enquanto.</p></div>'}`;
  }
  if (sec === 'relatorios') {
    const ult90 = conc.filter((a) => new Date(a.inicio) > agora - 90 * 864e5);
    const porServ = {};
    for (const a of ult90) { const k = a.servicos?.nome || '?'; porServ[k] ||= { qtd: 0, valor: 0 }; porServ[k].qtd++; porServ[k].valor += a.valor_centavos || 0; }
    const top = Object.entries(porServ).sort((x, y) => y[1].valor - x[1].valor);
    const maxV = Math.max(1, ...top.map(([, v]) => v.valor));
    const mapa = {}; let maxM = 0;
    for (const a of ags.filter((x) => x.status !== 'cancelado' && new Date(x.inicio) > agora - 90 * 864e5)) {
      const d = new Date(a.inicio); const dia = new Date(d.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
      const k = dia.getDay() + '-' + dia.getHours(); mapa[k] = (mapa[k] || 0) + 1; maxM = Math.max(maxM, mapa[k]);
    }
    const horas = [...new Set(Object.keys(mapa).map((k) => Number(k.split('-')[1])))].sort((a, b) => a - b);
    const novos = new Set(); const voltaram = new Set(); const visto = {};
    for (const a of conc) { visto[a.cliente_id] = (visto[a.cliente_id] || 0) + 1; }
    Object.entries(visto).forEach(([c, q]) => (q > 1 ? voltaram : novos).add(c));
    const taxa = Object.keys(visto).length ? Math.round((voltaram.size / Object.keys(visto).length) * 100) : 0;
    html = `<p class="suave">Últimos 90 dias.</p>
      <div class="kpis"><div class="kpi"><span>Atendimentos</span><b>${ult90.length}</b></div><div class="kpi"><span>Clientes que voltaram</span><b>${taxa}%</b><small>Vieram mais de uma vez no último ano.</small></div></div>
      <section class="card"><h2 class="h3">Serviços que mais rendem</h2>${top.length ? top.map(([nome, v]) => `<div class="barra-sem destaque" style="grid-template-columns:1fr 1.2fr auto"><span>${esc(nome)} (${v.qtd})</span><i><em style="width:${Math.round((v.valor / maxV) * 100)}%"></em></i><b>${dinheiro(v.valor) === 'Grátis' ? 'R$ 0,00' : dinheiro(v.valor)}</b></div>`).join('') : '<p class="suave">Ainda sem atendimentos concluídos.</p>'}</section>
      <section class="card"><h2 class="h3">Horários mais procurados</h2>${horas.length ? `<div class="mapa" style="grid-template-columns:40px repeat(${horas.length}, 1fr)"><span></span>${horas.map((h) => `<span class="pequeno suave">${h}h</span>`).join('')}
        ${SEMANA.map((d, i) => `<span class="pequeno suave">${d}</span>${horas.map((h) => { const q = mapa[i + '-' + h] || 0; return `<i title="${d} ${h}h: ${q}" style="opacity:${q ? 0.2 + (0.8 * q) / maxM : 0.06}"></i>`; }).join('')}`).join('')}</div>
        <p class="suave pequeno">Quanto mais forte a cor, mais horários marcados naquele dia e hora.</p>` : '<p class="suave">Ainda sem dados.</p>'}</section>`;
  }
  if (sec === 'pacotes') {
    const pacotes = await db.ler('pacotes', { select: '*,clientes(nome),servicos(nome)', order: 'criado_em.desc' });
    html = `<div class="p-titulo"><p class="suave" style="margin:0">Pacotes de sessões vendidos. Ao concluir um atendimento do mesmo serviço, o app oferece usar uma sessão.</p><button type="button" class="btn" id="novo-pacote">Novo pacote</button></div>
      ${pacotes.length ? pacotes.map((p) => `<div class="linha-pro"><div><b>${esc(p.clientes?.nome)}</b><small class="suave">${esc(p.servicos?.nome)} · ${p.usadas} de ${p.total} usadas${p.validade ? ' · vale até ' + esc(p.validade.split('-').reverse().join('/')) : ''}${p.valor_centavos ? ' · ' + dinheiro(p.valor_centavos) : ''}</small></div>
        <i class="nivel" style="width:80px"><em style="width:${Math.round((p.usadas / p.total) * 100)}%"></em></i></div>`).join('') : '<div class="vazio-card"><p class="suave">Nenhum pacote ainda. Ex.: 10 sessões de drenagem com desconto.</p></div>'}`;
  }
  if (sec === 'vales') {
    const vales = await db.ler('vales', { select: '*', order: 'criado_em.desc' });
    html = `<div class="p-titulo"><p class="suave" style="margin:0">Vale-presente com código. Na hora de concluir o atendimento, digite o código para descontar.</p><button type="button" class="btn" id="novo-vale">Novo vale</button></div>
      ${vales.length ? vales.map((v) => `<div class="linha-pro"><div><b>${esc(v.codigo)} · ${dinheiro(v.saldo_centavos) === 'Grátis' ? 'R$ 0,00' : dinheiro(v.saldo_centavos)} de ${dinheiro(v.valor_centavos)}</b><small class="suave">${esc([v.presenteado && 'para ' + v.presenteado, v.comprador && 'de ' + v.comprador, v.validade && 'vale até ' + v.validade.split('-').reverse().join('/')].filter(Boolean).join(' · ') || 'Sem nome')}</small></div>
        <button type="button" class="btn sec" data-copia-vale="${esc(v.codigo)}" data-valor="${v.valor_centavos}" data-para="${esc(v.presenteado || '')}">Mensagem</button></div>`).join('') : '<div class="vazio-card"><p class="suave">Nenhum vale ainda. Ótimo para datas como Dia das Mães e Natal.</p></div>'}`;
  }
  corpo.innerHTML = `<h1>Clientes</h1><nav class="filtros">${abas.map(([k, t]) => `<a href="/painel?aba=clientes&sec=${k}" data-link ${k === sec ? 'aria-current="true"' : ''}>${t}</a>`).join('')}</nav>${extra ? extra.html : html}`;
  extra?.ligar(corpo);
  const recarrega = () => abaClientes(corpo, n, params);
  $('#novo-pacote', corpo)?.addEventListener('click', () => formPacote(n, clientes, servicos, recarrega));
  $('#novo-vale', corpo)?.addEventListener('click', () => formVale(n, recarrega));
  $$('[data-copia-vale]', corpo).forEach((b) => b.addEventListener('click', () => copiar(`🎁 Vale-presente ${n.nome}${b.dataset.para ? ' para ' + b.dataset.para : ''}: ${dinheiro(Number(b.dataset.valor))}. Código: ${b.dataset.copiaVale}. Agende em ${endereco('/e/' + n.slug)}`)));
}

function formPacote(n, clientes, servicos, depois) {
  const d = modal(`${topoModal('Novo pacote')}<form class="form" novalidate style="margin-top:8px">
    <label class="campo"><span>Cliente</span><input name="busca" list="lista-cli" placeholder="Digite o nome" autocomplete="off"><datalist id="lista-cli">${clientes.map((c) => `<option value="${esc(c.nome)} · ${esc(c.whatsapp.slice(-4))}"></option>`).join('')}</datalist><small>Só clientes que já agendaram aparecem aqui.</small></label>
    <label class="campo"><span>Serviço</span><select name="servico">${servicos.map((s) => `<option value="${s.id}">${esc(s.nome)}</option>`).join('')}</select></label>
    <div class="duas"><label class="campo"><span>Sessões</span><input name="total" inputmode="numeric" value="10"></label><label class="campo"><span>Valor pago (R$)</span><input name="valor" inputmode="decimal"></label></div>
    <label class="campo"><span>Validade (opcional)</span><input name="validade" type="date"></label>
    ${n.papel === 'dono' ? '<label class="check"><input type="checkbox" name="entrada" checked><span>Lançar o valor pago como entrada no financeiro</span></label>' : ''}
    <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Criar pacote</button></form>`);
  const f = d.querySelector('form');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const c = clientes.find((x) => `${x.nome} · ${x.whatsapp.slice(-4)}` === f.busca.value);
    const total = Number(f.total.value);
    if (!c) return erroEm(d, 'Escolha o cliente na lista.');
    if (!(total >= 1 && total <= 100)) return erroEm(d, 'O pacote vai de 1 a 100 sessões.');
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        const valor = lerDinheiro(f.valor.value);
        await db.inserir('pacotes', { negocio_id: n.id, cliente_id: c.id, servico_id: f.servico.value, total, valor_centavos: valor, validade: f.validade.value || null });
        if (f.entrada?.checked && valor) await db.inserir('lancamentos', { negocio_id: n.id, tipo: 'entrada', descricao: `Pacote ${total}x · ${c.nome}`.slice(0, 120), categoria: 'vendas', valor_centavos: valor, data: hoje() });
        d.close(); aviso('Pacote criado.'); depois();
      }
      catch (e) { erroEm(d, e.message); }
    });
  });
}

function formVale(n, depois) {
  const d = modal(`${topoModal('Novo vale-presente')}<form class="form" novalidate style="margin-top:8px">
    <label class="campo"><span>Valor (R$)</span><input name="valor" inputmode="decimal" placeholder="200,00"></label>
    <div class="duas"><label class="campo"><span>Para quem</span><input name="para" maxlength="80"></label><label class="campo"><span>Quem comprou</span><input name="de" maxlength="80"></label></div>
    <label class="campo"><span>Validade (opcional)</span><input name="validade" type="date" value="${somaDias(hoje(), 180)}"></label>
    ${n.papel === 'dono' ? '<label class="check"><input type="checkbox" name="entrada" checked><span>Lançar a venda como entrada no financeiro</span></label>' : ''}
    <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Criar vale</button></form>`);
  const f = d.querySelector('form');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const valor = lerDinheiro(f.valor.value);
    if (!valor) return erroEm(d, 'Informe o valor do vale.');
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        const [v] = await db.inserir('vales', { negocio_id: n.id, valor_centavos: valor, saldo_centavos: valor, presenteado: f.para.value.trim() || null, comprador: f.de.value.trim() || null, validade: f.validade.value || null });
        if (f.entrada?.checked) await db.inserir('lancamentos', { negocio_id: n.id, tipo: 'entrada', descricao: 'Vale-presente ' + v.codigo, categoria: 'vendas', valor_centavos: valor, data: hoje() });
        d.close(); aviso(`Vale ${v.codigo} criado.`); depois();
      } catch (e) { erroEm(d, e.message); }
    });
  });
}
