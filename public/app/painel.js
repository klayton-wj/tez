// Área do dono: entrar, configurar o negócio e acompanhar a agenda.
import { auth, db } from './sb.js';
import { AREAS, TEMAS, SUGESTOES, FICHAS, aplicaTema, marca, simbolo } from './temas.js';
import { esc, $, $$, dinheiro, lerDinheiro, duracao, hoje, somaDias, dataLonga, noFuso, mascaraZap, soDigitos, linkZap, slugDe, aviso, copiar, ocupado } from './util.js';

const ir = (caminho) => { history.pushState(null, '', caminho); window.dispatchEvent(new Event('popstate')); };
const linkDe = (slug) => `${location.origin}/e/${slug}`;
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const DURACOES = [15, 20, 30, 40, 45, 50, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480];

// ---------------- Entrar e criar conta ----------------
export function telaEntrar(app, params) {
  const area = AREAS.includes(params.get('area')) ? params.get('area') : null;
  if (area) sessionStorage.setItem('tez.area', area);
  aplicaTema(area || 'master');
  if (auth.sessao()) return ir('/painel');
  let modo = params.get('modo') === 'entrar' ? 'entrar' : 'criar';
  const desenha = (msg) => {
    app.innerHTML = `<main class="entrar">
      <a href="/" class="logo-link">${marca(area || 'master', 24)}</a>
      ${msg ? `<div class="caixa">${msg}</div>` : `
      <h1>${modo === 'criar' ? 'Comece seus 14 dias grátis' : 'Entrar na sua conta'}</h1>
      <p class="suave">${modo === 'criar' ? 'Sem cartão. Em 5 minutos o seu link de agendamento está no ar.' : 'Use o e-mail e a senha que você cadastrou.'}</p>
      <div class="abas" role="tablist"><button role="tab" aria-selected="${modo === 'criar'}" data-modo="criar">Criar conta</button><button role="tab" aria-selected="${modo === 'entrar'}" data-modo="entrar">Já tenho conta</button></div>
      <form id="f" class="form" novalidate>
        <label class="campo"><span>E-mail</span><input name="email" type="email" autocomplete="email" required></label>
        <label class="campo"><span>Senha</span><input name="senha" type="password" autocomplete="${modo === 'criar' ? 'new-password' : 'current-password'}" required minlength="8">${modo === 'criar' ? '<small>Pelo menos 8 caracteres.</small>' : ''}</label>
        <p class="erro" id="erro" role="alert" hidden></p>
        <button class="btn largo" type="submit">${modo === 'criar' ? 'Criar conta' : 'Entrar'}</button>
        ${modo === 'entrar' ? '<button type="button" class="btn-link" id="esqueci">Esqueci a senha</button>' : ''}
      </form>`}
    </main>`;
    $$('[data-modo]', app).forEach((b) => b.addEventListener('click', () => { modo = b.dataset.modo; desenha(); }));
    const f = $('#f', app); if (!f) return;
    const erro = $('#erro', app);
    const falha = (m, el) => { erro.textContent = m; erro.hidden = false; el?.focus(); };
    $('#esqueci', app)?.addEventListener('click', async () => {
      if (!f.email.checkValidity() || !f.email.value) return falha('Escreva o seu e-mail acima e toque em "Esqueci a senha" de novo.', f.email);
      try { await auth.esqueci(f.email.value.trim(), location.origin + '/painel'); desenha(`Se existir uma conta com <b>${esc(f.email.value)}</b>, enviamos um link para criar uma senha nova. Confira também a caixa de spam.`); }
      catch (e) { falha(e.message); }
    });
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault(); erro.hidden = true;
      if (!f.email.value || !f.email.checkValidity()) return falha('Confira o e-mail.', f.email);
      if (f.senha.value.length < 8) return falha('A senha precisa ter pelo menos 8 caracteres.', f.senha);
      await ocupado(f.querySelector('[type=submit]'), async () => {
        try {
          if (modo === 'criar') {
            const r = await auth.criarConta(f.email.value.trim(), f.senha.value, location.origin + '/painel');
            if (r.logado) return ir('/painel');
            desenha(`Enviamos um link de confirmação para <b>${esc(f.email.value)}</b>. Abra o e-mail e toque no link para continuar. Confira também a caixa de spam.`);
          } else { await auth.entrar(f.email.value.trim(), f.senha.value); ir('/painel'); }
        } catch (e) { falha(e.message); }
      });
    });
  };
  desenha();
}

export function telaNovaSenha(app) {
  aplicaTema('master');
  app.innerHTML = `<main class="entrar"><a href="/" class="logo-link">${marca('master', 24)}</a><h1>Crie uma senha nova</h1>
    <form id="f" class="form" novalidate><label class="campo"><span>Senha nova</span><input name="senha" type="password" autocomplete="new-password" minlength="8"><small>Pelo menos 8 caracteres.</small></label>
    <p class="erro" id="erro" role="alert" hidden></p><button class="btn largo" type="submit">Salvar senha</button></form></main>`;
  const f = $('#f', app);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (f.senha.value.length < 8) { $('#erro', app).textContent = 'A senha precisa ter pelo menos 8 caracteres.'; $('#erro', app).hidden = false; return; }
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try { await auth.novaSenha(f.senha.value); aviso('Senha salva.'); ir('/painel'); }
      catch (e) { $('#erro', app).textContent = e.message; $('#erro', app).hidden = false; }
    });
  });
}

// ---------------- Painel ----------------
export async function telaPainel(app, params) {
  if (!auth.sessao()) return ir('/entrar?modo=entrar');
  app.innerHTML = '<p class="carregando">Carregando…</p>';
  let negocio;
  try { [negocio] = await db.ler('negocios', { select: '*' }); }
  catch (e) {
    if (e.status === 401) { await auth.sair(); return ir('/entrar?modo=entrar'); }
    return erroPainel(app, e.message);
  }
  if (!negocio) return onboarding(app);
  aplicaTema(negocio.area);
  const aba = params.get('aba') || 'agenda';
  const ABAS = [['agenda', 'Agenda'], ['link', 'Meu link'], ['servicos', 'Serviços'], ['horarios', 'Horários'], ['dados', 'Dados']];
  const teste = negocio.plano === 'teste';
  const diasTeste = Math.round((new Date(negocio.teste_ate + 'T12:00:00Z') - new Date(hoje() + 'T12:00:00Z')) / 864e5);
  app.innerHTML = `<div class="painel">
    <header class="p-topo"><a href="/painel" class="logo-link">${marca(negocio.area, 20)}</a>
      <span class="p-nome">${esc(negocio.nome)}</span>
      <button type="button" class="btn-link" id="sair">Sair</button></header>
    ${teste ? `<p class="faixa">${diasTeste >= 0 ? `Teste grátis: ${diasTeste === 0 ? 'acaba hoje' : ''}${diasTeste ? `faltam ${diasTeste} ${diasTeste === 1 ? 'dia' : 'dias'}` : ''}. A cobrança dos planos chega na próxima etapa.` : 'O seu teste grátis acabou. O link de agendamento fica pausado até você escolher um plano.'}</p>` : ''}
    <nav class="p-abas" aria-label="Seções">${ABAS.map(([k, t]) => `<a href="/painel?aba=${k}" data-link ${k === aba ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
    <main class="p-corpo" id="corpo"><p class="carregando">Carregando…</p></main>
  </div>`;
  $('#sair', app).addEventListener('click', async () => { await auth.sair(); ir('/'); });
  const corpo = $('#corpo', app);
  const telas = { agenda: abaAgenda, link: abaLink, servicos: abaServicos, horarios: abaHorarios, dados: abaDados };
  try { await (telas[aba] || abaAgenda)(corpo, negocio, params); }
  catch (e) { corpo.innerHTML = `<p class="erro">${esc(e.message)}</p>`; }
}

function erroPainel(app, msg) {
  app.innerHTML = `<main class="entrar"><h1>Não deu para abrir o painel</h1><p class="suave">${esc(msg)}</p><button class="btn" onclick="location.reload()">Tentar de novo</button></main>`;
}

// ---------- Agenda ----------
const STATUS = { marcado: 'Marcado', confirmado: 'Confirmado', concluido: 'Concluído', faltou: 'Faltou', cancelado: 'Cancelado' };

async function abaAgenda(corpo, n, params) {
  const desde = params.get('ver') === 'antigos' ? somaDias(hoje(), -60) : hoje();
  const inicio = new Date(desde + 'T00:00:00-03:00').toISOString();
  const lista = await db.ler('agendamentos', {
    select: 'id,inicio,fim,status,codigo,observacao,servicos(nome,preco_centavos,duracao_min),clientes(nome,whatsapp,nascimento),fichas(id,assinada_em,respostas,assinatura_nome,modelo)',
    inicio: 'gte.' + inicio, order: 'inicio.asc', limit: '300' });
  const ativos = lista.filter((a) => a.status !== 'cancelado');
  const grupos = {};
  for (const a of lista) { const { data } = noFuso(a.inicio); (grupos[data] ||= []).push(a); }
  const hj = hoje();
  const totalHoje = (grupos[hj] || []).filter((a) => a.status !== 'cancelado');
  const previsto = totalHoje.reduce((s, a) => s + (a.servicos?.preco_centavos || 0), 0);
  corpo.innerHTML = `
    <div class="p-titulo"><h1>Agenda</h1><a class="btn-link" href="/painel?aba=agenda${params.get('ver') === 'antigos' ? '' : '&ver=antigos'}" data-link>${params.get('ver') === 'antigos' ? 'Ver só os próximos' : 'Ver também os últimos 60 dias'}</a></div>
    <p class="suave">${totalHoje.length ? `Hoje: ${totalHoje.length} ${totalHoje.length === 1 ? 'horário' : 'horários'} · ${dinheiro(previsto)} previstos` : 'Nenhum horário hoje.'}</p>
    ${ativos.length ? Object.entries(grupos).map(([data, itens]) => `
      <section class="dia-grupo"><h2 class="h3">${data === hj ? 'Hoje · ' : data === somaDias(hj, 1) ? 'Amanhã · ' : ''}${esc(dataLonga(data))}</h2>
      ${itens.map((a) => cartao(a, n)).join('')}</section>`).join('') : `
      <div class="vazio-card"><h2 class="h3">Sua agenda ainda está vazia</h2><p class="suave">Mande o seu link para os clientes. Cada horário marcado aparece aqui, com a ficha de anamnese junto.</p>
      <a class="btn" href="/painel?aba=link" data-link>Ver o meu link</a></div>`}`;
  $$('[data-status]', corpo).forEach((sel) => sel.addEventListener('change', async () => {
    try { await db.atualizar('agendamentos', { id: 'eq.' + sel.dataset.status }, { status: sel.value }); aviso('Status atualizado.'); abaAgenda(corpo, n, params); }
    catch (e) { aviso(e.message, 'erro'); }
  }));
  $$('[data-ficha]', corpo).forEach((b) => b.addEventListener('click', () => {
    const a = lista.find((x) => x.id === b.dataset.ficha); mostraFicha(a, n);
  }));
}

function cartao(a, n) {
  const { hora } = noFuso(a.inicio); const fimH = noFuso(a.fim).hora;
  const ficha = Array.isArray(a.fichas) ? a.fichas[0] : a.fichas;
  const c = a.clientes || {}; const s = a.servicos || {};
  const msg = `Oi, ${c.nome?.split(' ')[0] || ''}! Aqui é ${n.nome}. Confirmando seu horário de ${s.nome} em ${dataLonga(noFuso(a.inicio).data)} às ${hora}.` +
    (ficha ? '' : ` Antes de vir, preencha a ficha por este link: ${location.origin}/a/${a.codigo}`);
  return `<article class="ag${a.status === 'cancelado' ? ' cancelado' : ''}">
    <div class="ag-hora"><b>${hora}</b><span>${fimH}</span></div>
    <div class="ag-info"><b>${esc(c.nome)}</b><span>${esc(s.nome)} · ${dinheiro(s.preco_centavos)}</span>
      <span class="chips"><span class="chip ${ficha ? 'ok' : 'pend'}">${ficha ? 'Ficha assinada' : 'Ficha pendente'}</span></span>
      <span class="ag-acoes">
        ${ficha ? `<button type="button" class="btn-link" data-ficha="${a.id}">Ver ficha</button>` : ''}
        ${c.whatsapp ? `<a class="btn-link" href="${linkZap(c.whatsapp, msg)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        <label class="sel-status"><span class="sr">Status de ${esc(c.nome)}</span><select data-status="${a.id}">${Object.entries(STATUS).map(([k, t]) => `<option value="${k}" ${k === a.status ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      </span></div>
  </article>`;
}

function mostraFicha(a, n) {
  const f = Array.isArray(a.fichas) ? a.fichas[0] : a.fichas;
  const modelo = Object.values(FICHAS).find((m) => m.modelo === f.modelo) || FICHAS[n.area];
  const linhas = modelo.perguntas.map((p) => {
    let v = f.respostas[p.id];
    if (p.tipo === 'multi') v = v && v.length ? v.join(', ') : 'Nenhuma';
    else if (p.tipo === 'sim_nao') v = v ? 'Sim' : 'Não';
    else v = v || 'Nada informado';
    const alerta = (p.tipo === 'multi' && f.respostas[p.id]?.length) || (p.tipo === 'sim_nao' && f.respostas[p.id]) || (p.tipo === 'texto' && f.respostas[p.id]);
    return `<div class="resp${alerta ? ' atencao' : ''}"><dt>${esc(p.titulo)}</dt><dd>${esc(v)}</dd></div>`;
  }).join('');
  const quando = new Date(f.assinada_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
  const d = document.createElement('dialog'); d.className = 'modal';
  d.innerHTML = `<div class="modal-topo"><h2 class="h3">Ficha de ${esc(a.clientes?.nome)}</h2><button type="button" class="ico" aria-label="Fechar">✕</button></div>
    <dl class="respostas">${linhas}</dl><p class="suave pequeno">Assinada por ${esc(f.assinatura_nome)} em ${quando}.</p>`;
  document.body.append(d); d.showModal();
  d.querySelector('button').addEventListener('click', () => d.close());
  d.addEventListener('close', () => d.remove());
}

// ---------- Meu link ----------
async function abaLink(corpo, n) {
  const [servicos, exp] = await Promise.all([db.ler('servicos', { select: 'id', ativo: 'eq.true' }), db.ler('expediente', { select: 'dia_semana' })]);
  const url = linkDe(n.slug);
  const itens = [['Serviços e preços', servicos.length > 0, 'servicos'], ['Horários de atendimento', exp.length > 0, 'horarios'], ['WhatsApp do negócio', !!n.whatsapp, 'dados'], ['Chave Pix (para o sinal, em breve)', !!n.chave_pix, 'dados']];
  const feitos = itens.filter((i) => i[1]).length;
  corpo.innerHTML = `<h1>Seu link de agendamento</h1>
    <section class="link-box"><span class="suave pequeno">Quem abrir este link escolhe o serviço e o horário, faz o cadastro e preenche a ficha.</span>
      <b class="link-url">${esc(url.replace(/^https?:\/\//, ''))}</b>
      <div class="link-acoes"><button type="button" class="btn sec" id="copiar">Copiar</button>
      <a class="btn sec" href="https://wa.me/?text=${encodeURIComponent('Agende o seu horário comigo por aqui: ' + url)}" target="_blank" rel="noopener">Mandar no WhatsApp</a>
      <a class="btn sec" href="/e/${esc(n.slug)}" target="_blank">Abrir como cliente</a></div></section>
    <section class="card"><div class="p-titulo"><h2 class="h3">Antes de divulgar</h2><span class="contador">${feitos} de ${itens.length}</span></div>
      ${itens.map(([t, ok, aba]) => `<p class="item ${ok ? 'ok' : ''}"><span aria-hidden="true">${ok ? '✓' : '○'}</span>${t}${ok ? '' : ` <a href="/painel?aba=${aba}" data-link class="btn-link">Adicionar</a>`}</p>`).join('')}</section>
    <section class="card"><h2 class="h3">Dica</h2><p class="suave">Coloque o link na bio do Instagram e na mensagem automática do WhatsApp Business. Quem marcar já chega com a ficha assinada.</p></section>`;
  $('#copiar', corpo).addEventListener('click', () => copiar(url));
}

// ---------- Serviços ----------
function editorServicos(lista) {
  const opDur = (v) => DURACOES.concat(DURACOES.includes(v) ? [] : [v]).sort((a, b) => a - b).map((m) => `<option value="${m}" ${m === v ? 'selected' : ''}>${duracao(m)}</option>`).join('');
  const linha = (s, i) => `<div class="serv-linha" data-i="${i}" ${s.id ? `data-id="${s.id}"` : ''}>
    <label class="campo"><span>Serviço</span><input name="nome" value="${esc(s.nome)}" maxlength="80" required></label>
    <label class="campo curto"><span>Duração</span><select name="dur">${opDur(s.duracao_min)}</select></label>
    <label class="campo curto"><span>Preço (R$)</span><input name="preco" inputmode="decimal" value="${s.preco_centavos == null ? '' : (s.preco_centavos / 100).toFixed(2).replace('.', ',')}" placeholder="Sob orçamento"></label>
    <button type="button" class="ico remover" aria-label="Remover ${esc(s.nome || 'serviço')}">✕</button></div>`;
  return { html: `<div id="servs">${lista.map(linha).join('')}</div><button type="button" class="btn sec" id="add-serv">+ Adicionar serviço</button>
    <p class="suave pequeno">Deixe o preço em branco para mostrar "Sob orçamento". Escreva 0 para "Grátis".</p>`,
    ligar(raiz) {
      $('#add-serv', raiz).addEventListener('click', () => {
        $('#servs', raiz).insertAdjacentHTML('beforeend', linha({ nome: '', duracao_min: 60, preco_centavos: null }, Date.now()));
        ligaRemover(raiz); $$('#servs .serv-linha', raiz).at(-1).querySelector('input').focus();
      });
      ligaRemover(raiz);
    },
    ler(raiz) {
      return $$('#servs .serv-linha', raiz).map((l, ordem) => ({ id: l.dataset.id || null, nome: l.querySelector('[name=nome]').value.trim(),
        duracao_min: Number(l.querySelector('[name=dur]').value), preco_centavos: lerDinheiro(l.querySelector('[name=preco]').value), ordem }));
    } };
  function ligaRemover(raiz) { $$('.remover', raiz).forEach((b) => { b.onclick = () => b.closest('.serv-linha').remove(); }); }
}

async function abaServicos(corpo, n) {
  const lista = await db.ler('servicos', { select: '*', ativo: 'eq.true', order: 'ordem.asc,criado_em.asc' });
  const ed = editorServicos(lista);
  corpo.innerHTML = `<h1>Serviços e preços</h1><p class="suave">É o que o cliente escolhe no seu link.</p>
    <form id="f" class="form" novalidate>${ed.html}<p class="erro" id="erro" role="alert" hidden></p><button class="btn" type="submit">Salvar serviços</button></form>`;
  ed.ligar(corpo);
  $('#f', corpo).addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const novos = ed.ler(corpo); const erro = $('#erro', corpo);
    if (novos.some((s) => s.nome.length < 2)) { erro.textContent = 'Dê um nome a cada serviço ou remova a linha vazia.'; erro.hidden = false; return; }
    await ocupado(ev.submitter || $('[type=submit]', corpo), async () => {
      try {
        const ficam = new Set(novos.filter((s) => s.id).map((s) => s.id));
        for (const s of lista) if (!ficam.has(s.id)) await db.atualizar('servicos', { id: 'eq.' + s.id }, { ativo: false });
        for (const s of novos) {
          const campos = { nome: s.nome, duracao_min: s.duracao_min, preco_centavos: s.preco_centavos, ordem: s.ordem };
          if (s.id) await db.atualizar('servicos', { id: 'eq.' + s.id }, campos);
          else await db.inserir('servicos', { ...campos, negocio_id: n.id });
        }
        aviso('Serviços salvos.'); abaServicos(corpo, n);
      } catch (e) { erro.textContent = e.message; erro.hidden = false; }
    });
  });
}

// ---------- Horários ----------
function editorHorarios(exp) {
  const por = Object.fromEntries(exp.map((e) => [e.dia_semana, e]));
  const ordem = [1, 2, 3, 4, 5, 6, 0];
  return { html: `<div class="horarios-ed">${ordem.map((d) => {
      const e = por[d]; const on = !!e;
      return `<div class="h-linha" data-dia="${d}"><label class="check"><input type="checkbox" name="on" ${on ? 'checked' : ''}><span>${DIAS[d]}</span></label>
        <label class="campo curto"><span class="sr">Abre ${DIAS[d]}</span><input type="time" name="abre" value="${(e?.abre || '09:00').slice(0, 5)}" ${on ? '' : 'disabled'}></label>
        <span class="suave">até</span>
        <label class="campo curto"><span class="sr">Fecha ${DIAS[d]}</span><input type="time" name="fecha" value="${(e?.fecha || '18:00').slice(0, 5)}" ${on ? '' : 'disabled'}></label></div>`;
    }).join('')}</div>`,
    ligar(raiz) { $$('.h-linha', raiz).forEach((l) => l.querySelector('[name=on]').addEventListener('change', (ev) => l.querySelectorAll('input[type=time]').forEach((i) => { i.disabled = !ev.target.checked; }))); },
    ler(raiz) {
      return $$('.h-linha', raiz).filter((l) => l.querySelector('[name=on]').checked)
        .map((l) => ({ dia_semana: Number(l.dataset.dia), abre: l.querySelector('[name=abre]').value, fecha: l.querySelector('[name=fecha]').value }));
    } };
}

async function abaHorarios(corpo, n) {
  const exp = await db.ler('expediente', { select: '*' });
  const ed = editorHorarios(exp);
  corpo.innerHTML = `<h1>Horários de atendimento</h1><p class="suave">O link só mostra horários dentro destes intervalos e que ainda estão livres.</p>
    <form id="f" class="form" novalidate>${ed.html}
    <label class="campo"><span>Os horários começam a cada</span><select name="intervalo">${[15, 30, 60].map((m) => `<option value="${m}" ${n.intervalo_min === m ? 'selected' : ''}>${m} minutos</option>`).join('')}</select></label>
    <label class="campo"><span>O cliente pode marcar com quantas horas de antecedência?</span><select name="antecedencia">${[0, 1, 2, 4, 12, 24, 48].map((h) => `<option value="${h}" ${n.antecedencia_horas === h ? 'selected' : ''}>${h === 0 ? 'Qualquer hora' : h + (h === 1 ? ' hora' : ' horas')}</option>`).join('')}</select></label>
    <p class="erro" id="erro" role="alert" hidden></p><button class="btn" type="submit">Salvar horários</button></form>`;
  ed.ligar(corpo);
  const f = $('#f', corpo);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const linhas = ed.ler(corpo); const erro = $('#erro', corpo);
    if (linhas.some((l) => !l.abre || !l.fecha || l.fecha <= l.abre)) { erro.textContent = 'Em cada dia aberto, o horário de fechar precisa ser depois do de abrir.'; erro.hidden = false; return; }
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        await db.apagar('expediente', { negocio_id: 'eq.' + n.id });
        if (linhas.length) await db.inserir('expediente', linhas.map((l) => ({ ...l, negocio_id: n.id })));
        await db.atualizar('negocios', { id: 'eq.' + n.id }, { intervalo_min: Number(f.intervalo.value), antecedencia_horas: Number(f.antecedencia.value) });
        n.intervalo_min = Number(f.intervalo.value); n.antecedencia_horas = Number(f.antecedencia.value);
        aviso('Horários salvos.');
      } catch (e) { erro.textContent = e.message; erro.hidden = false; }
    });
  });
}

// ---------- Dados do negócio ----------
async function abaDados(corpo, n) {
  corpo.innerHTML = `<h1>Dados do negócio</h1>
    <form id="f" class="form" novalidate>
      <label class="campo"><span>Nome do negócio</span><input name="nome" value="${esc(n.nome)}" maxlength="80"></label>
      <label class="campo"><span>WhatsApp do negócio</span><input name="whatsapp" inputmode="tel" value="${esc(mascaraZap(n.whatsapp || ''))}"></label>
      <label class="campo"><span>Endereço</span><input name="endereco" value="${esc(n.endereco || '')}" maxlength="160" placeholder="Rua e número"></label>
      <div class="duas"><label class="campo"><span>Bairro</span><input name="bairro" value="${esc(n.bairro || '')}" maxlength="80"></label>
      <label class="campo"><span>Cidade</span><input name="cidade" value="${esc(n.cidade || '')}" maxlength="80"></label></div>
      <label class="campo"><span>Chave Pix</span><input name="chave_pix" value="${esc(n.chave_pix || '')}" maxlength="120"><small>Vai ser usada para o sinal antes da sessão, na próxima etapa.</small></label>
      <label class="campo"><span>Endereço do link</span><span class="prefixo"><span>${esc(location.host)}/e/</span><input name="slug" value="${esc(n.slug)}" maxlength="40"></span><small>Se mudar, o link antigo para de funcionar.</small></label>
      <p class="erro" id="erro" role="alert" hidden></p><button class="btn" type="submit">Salvar dados</button>
    </form>`;
  const f = $('#f', corpo);
  f.whatsapp.addEventListener('input', () => { f.whatsapp.value = mascaraZap(f.whatsapp.value); });
  f.slug.addEventListener('input', () => { f.slug.value = f.slug.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); });
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const erro = $('#erro', corpo); erro.hidden = true;
    const zap = soDigitos(f.whatsapp.value);
    const falha = (m, el) => { erro.textContent = m; erro.hidden = false; el?.focus(); };
    if (f.nome.value.trim().length < 2) return falha('Escreva o nome do negócio.', f.nome);
    if (zap && !/^\d{10,11}$/.test(zap)) return falha('Confira o WhatsApp: DDD e número.', f.whatsapp);
    const slug = slugDe(f.slug.value);
    if (slug.length < 3) return falha('O endereço do link precisa ter pelo menos 3 letras ou números.', f.slug);
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        if (slug !== n.slug && !(await db.rpc('slug_livre', { p_slug: slug }))) return falha('Esse endereço já está em uso. Escolha outro.', f.slug);
        const campos = { nome: f.nome.value.trim(), whatsapp: zap || null, endereco: f.endereco.value.trim() || null, bairro: f.bairro.value.trim() || null,
          cidade: f.cidade.value.trim() || null, chave_pix: f.chave_pix.value.trim() || null, slug };
        await db.atualizar('negocios', { id: 'eq.' + n.id }, campos);
        Object.assign(n, campos); aviso('Dados salvos.');
        document.querySelector('.p-nome').textContent = n.nome;
      } catch (e) { falha(e.message); }
    });
  });
}

// ---------------- Primeira configuração ----------------
function onboarding(app) {
  const st = { passo: 1, area: sessionStorage.getItem('tez.area') || null, nome: '', slug: '', slugManual: false, cidade: '', bairro: '', whatsapp: '', servicos: null, exp: null };
  const desenha = () => {
    aplicaTema(st.area || 'master');
    const t = TEMAS[st.area];
    app.innerHTML = `<main class="onb">
      <header class="onb-topo">${marca(st.area || 'master', 20)}<span class="suave pequeno">Passo ${st.passo} de 3</span></header>
      <div class="progresso" role="progressbar" aria-valuemin="1" aria-valuemax="3" aria-valuenow="${st.passo}" aria-label="Passo ${st.passo} de 3"><span style="width:${st.passo * 33.34}%"></span></div>
      <form id="f" class="form" novalidate>${[null, passo1, passo2, passo3][st.passo](t)}
        <p class="erro" id="erro" role="alert" hidden></p>
        <div class="onb-botoes">${st.passo > 1 ? '<button type="button" class="btn sec" id="voltar">Voltar</button>' : ''}<button class="btn" type="submit">${st.passo < 3 ? 'Continuar' : 'Colocar meu link no ar'}</button></div>
      </form></main>`;
    liga();
  };
  const passo1 = () => `<h1>Como é o seu negócio?</h1><p class="suave">O link, a ficha de anamnese e o visual mudam para combinar com a sua área.</p>
    <fieldset class="areas-esc"><legend>Sua área</legend>${AREAS.map((a) => `<label class="area-op${st.area === a ? ' sel' : ''}" data-area="${a}"><input type="radio" name="area" value="${a}" ${st.area === a ? 'checked' : ''}>${simbolo(a, 40, { bg: TEMAS[a].bg })}<span>${TEMAS[a].nome}</span></label>`).join('')}</fieldset>
    <label class="campo"><span>Nome do negócio</span><input name="nome" value="${esc(st.nome)}" maxlength="80" placeholder="Ex.: Estúdio Agulha Fina"></label>
    <label class="campo"><span>Endereço do seu link</span><span class="prefixo"><span>${esc(location.host)}/e/</span><input name="slug" value="${esc(st.slug)}" maxlength="40" placeholder="seu-negocio"></span><small id="slug-ok">Só letras minúsculas, números e hífen.</small></label>
    <label class="campo"><span>WhatsApp do negócio</span><input name="whatsapp" inputmode="tel" value="${esc(st.whatsapp)}" placeholder="(11) 91234-5678"></label>
    <div class="duas"><label class="campo"><span>Bairro</span><input name="bairro" value="${esc(st.bairro)}" maxlength="80"></label><label class="campo"><span>Cidade</span><input name="cidade" value="${esc(st.cidade)}" maxlength="80"></label></div>`;
  const passo2 = () => {
    st.servicos ||= (SUGESTOES[st.area] || []).map(([nome, duracao_min, preco_centavos]) => ({ nome, duracao_min, preco_centavos }));
    st._ed = editorServicos(st.servicos);
    return `<h1>O que você atende?</h1><p class="suave">Deixamos alguns exemplos da sua área. Mude nomes, tempos e preços como quiser.</p>${st._ed.html}`;
  };
  const passo3 = () => {
    st.exp ||= [1, 2, 3, 4, 5, 6].map((d) => ({ dia_semana: d, abre: '09:00', fecha: '18:00' }));
    st._ed = editorHorarios(st.exp);
    return `<h1>Quando você atende?</h1><p class="suave">O link só mostra os horários livres dentro destes intervalos. Dá para mudar depois.</p>${st._ed.html}`;
  };
  const liga = () => {
    const f = $('#f', app); const erro = $('#erro', app);
    const falha = (m, el) => { erro.textContent = m; erro.hidden = false; el?.focus(); };
    $('#voltar', app)?.addEventListener('click', () => { guarda(); st.passo--; desenha(); });
    if (st.passo === 1) {
      $$('input[name=area]', f).forEach((r) => r.addEventListener('change', () => { guarda(); st.area = r.value; st.servicos = null; desenha(); }));
      f.nome.addEventListener('input', () => { if (!st.slugManual) f.slug.value = slugDe(f.nome.value); });
      f.slug.addEventListener('input', () => { st.slugManual = true; f.slug.value = f.slug.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); });
      f.whatsapp.addEventListener('input', () => { f.whatsapp.value = mascaraZap(f.whatsapp.value); });
    } else st._ed.ligar(app);
    function guarda() {
      if (st.passo === 1) Object.assign(st, { nome: f.nome.value.trim(), slug: slugDe(f.slug.value), whatsapp: f.whatsapp.value, bairro: f.bairro.value.trim(), cidade: f.cidade.value.trim() });
      if (st.passo === 2) st.servicos = st._ed.ler(app);
      if (st.passo === 3) st.exp = st._ed.ler(app);
    }
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault(); erro.hidden = true; guarda();
      const botao = f.querySelector('[type=submit]');
      if (st.passo === 1) {
        if (!st.area) return falha('Escolha a sua área.', $('input[name=area]', f));
        if (st.nome.length < 2) return falha('Escreva o nome do negócio.', f.nome);
        if (st.slug.length < 3) return falha('O endereço do link precisa ter pelo menos 3 letras ou números.', f.slug);
        if (!/^\d{10,11}$/.test(soDigitos(st.whatsapp))) return falha('Confira o WhatsApp do negócio: DDD e número.', f.whatsapp);
        return ocupado(botao, async () => {
          try { if (!(await db.rpc('slug_livre', { p_slug: st.slug }))) return falha('Esse endereço de link já está em uso. Tente outro.', f.slug); }
          catch (e) { return falha(e.message); }
          st.passo = 2; desenha();
        });
      }
      if (st.passo === 2) {
        if (!st.servicos.length) return falha('Cadastre pelo menos um serviço.');
        if (st.servicos.some((s) => s.nome.length < 2)) return falha('Dê um nome a cada serviço ou remova a linha vazia.');
        st.passo = 3; return desenha();
      }
      if (!st.exp.length) return falha('Marque pelo menos um dia de atendimento.');
      if (st.exp.some((l) => !l.abre || !l.fecha || l.fecha <= l.abre)) return falha('Em cada dia aberto, o horário de fechar precisa ser depois do de abrir.');
      await ocupado(botao, async () => {
        try {
          const [n] = await db.inserir('negocios', { dono: auth.usuario().id, nome: st.nome, slug: st.slug, area: st.area, whatsapp: soDigitos(st.whatsapp), bairro: st.bairro || null, cidade: st.cidade || null });
          await db.inserir('servicos', st.servicos.map((s, i) => ({ negocio_id: n.id, nome: s.nome, duracao_min: s.duracao_min, preco_centavos: s.preco_centavos, ordem: i })));
          await db.inserir('expediente', st.exp.map((l) => ({ ...l, negocio_id: n.id })));
          sessionStorage.removeItem('tez.area');
          ir('/painel?aba=link&novo=1');
        } catch (e) { falha(e.message); }
      });
    });
  };
  desenha();
}
