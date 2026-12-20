// Área do dono: entrar, configurar o negócio e acompanhar a agenda.
import { auth, db } from './sb.js';
import { AREAS, TEMAS, SUGESTOES, FICHAS, aplicaTema, marca, simbolo } from './temas.js';
import { abaPlano, situacao } from './plano.js';
import { blocoAvisos, abaOrcamentos, abaPagina, abaClientes } from './crescer.js';
import { campoSenha, ligaSenha, confereSenhaNova } from './senha.js';
import { abaFinanceiro, abaEstoque, modalConcluir, modalMaterial } from './negocio.js';
import { abaProjetos, abaFlash, abaRepasse, abaDesign, abaConexoes, avisosNovos, modalFotos, modalProjeto, blocoRetoques } from './mais.js';
import { BASE } from './config.js';
import { caminho, endereco, esc, $, $$, dinheiro, lerDinheiro, duracao, hoje, somaDias, dataLonga, dataCurta, noFuso, mascaraZap, soDigitos, linkZap, slugDe, aviso, copiar, ocupado } from './util.js';

const ir = (destino) => { history.pushState(null, '', caminho(destino)); window.dispatchEvent(new Event('popstate')); };
const linkDe = (slug) => endereco(`/e/${slug}`);
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const DURACOES = [15, 20, 30, 40, 45, 50, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480];

// ---------------- Entrar, criar conta e recuperar senha ----------------
// Cadastro e recuperação usam um código de 6 dígitos enviado por e-mail.
export function telaEntrar(app, params, inicio = {}) {
  const area = AREAS.includes(params.get('area')) ? params.get('area') : null;
  if (area) sessionStorage.setItem('tez.area', area);
  aplicaTema(area || 'master');
  if (auth.sessao() && !inicio.etapa) return ir('/painel');
  const convite = params.has('convite');
  const st = { modo: params.get('modo') === 'entrar' ? 'entrar' : 'criar', etapa: 'form', email: '', tipo: 'signup', espera: 0, ...inicio };
  let relogio = null;

  const topo = `<a href="/" class="logo-link">${marca(area || 'master', 24)}</a>`;
  const telas = {
    form: () => `
      <h1>${convite ? (st.modo === 'criar' ? 'Crie sua conta na equipe' : 'Entrar na sua conta') : st.modo === 'criar' ? 'Comece seus 14 dias grátis' : 'Entrar na sua conta'}</h1>
      <p class="suave">${convite ? 'Você foi convidado para uma equipe. Use o mesmo e-mail em que recebeu o convite.' : st.modo === 'criar' ? 'Sem cartão. Em 5 minutos o seu link de agendamento está no ar.' : 'Use o e-mail e a senha que você cadastrou.'}</p>
      <div class="abas" role="tablist"><button type="button" role="tab" aria-selected="${st.modo === 'criar'}" data-modo="criar">Criar conta</button><button type="button" role="tab" aria-selected="${st.modo === 'entrar'}" data-modo="entrar">Já tenho conta</button></div>
      <form id="f" class="form" novalidate>
        <label class="campo"><span>E-mail</span><input name="email" type="email" autocomplete="email" value="${esc(st.email)}" required></label>
        ${st.modo === 'criar' ? campoSenha({ rotulo: 'Crie uma senha', nova: true, auto: 'new-password' }) : campoSenha({ rotulo: 'Senha' })}
        <p class="erro" id="erro" role="alert" hidden></p>
        <button class="btn largo" type="submit">${st.modo === 'criar' ? 'Criar conta' : 'Entrar'}</button>
        ${st.modo === 'entrar' ? '<button type="button" class="btn-link" id="esqueci">Esqueci a senha</button>' : '<p class="suave pequeno">Vamos mandar um código de 6 números para o seu e-mail para confirmar a conta.</p>'}
      </form>`,
    esqueci: () => `
      <h1>Recuperar a senha</h1>
      <p class="suave">Escreva o e-mail da sua conta. Vamos mandar um código de 6 números para você criar uma senha nova.</p>
      <form id="f" class="form" novalidate>
        <label class="campo"><span>E-mail</span><input name="email" type="email" autocomplete="email" value="${esc(st.email)}"></label>
        <p class="erro" id="erro" role="alert" hidden></p>
        <button class="btn largo" type="submit">Enviar código</button>
        <button type="button" class="btn-link" data-voltar>Voltar para entrar</button>
      </form>`,
    codigo: () => `
      <h1>Digite o código</h1>
      <p class="suave">Mandamos um código de 6 números para <b>${esc(st.email)}</b>. Ele vale por 1 hora. Se não aparecer, confira a caixa de spam.</p>
      <form id="f" class="form" novalidate>
        <label class="campo"><span>Código de 6 números</span><input name="codigo" class="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" placeholder="······"></label>
        <p class="erro" id="erro" role="alert" hidden></p>
        <button class="btn largo" type="submit">${st.tipo === 'signup' ? 'Confirmar e entrar' : 'Continuar'}</button>
        <button type="button" class="btn-link" id="reenviar" ${st.espera > 0 ? 'disabled' : ''}>${st.espera > 0 ? `Reenviar código em ${st.espera}s` : 'Reenviar código'}</button>
        <button type="button" class="btn-link" data-voltar>Usar outro e-mail</button>
      </form>`,
    nova: () => `
      <h1>Crie uma senha nova</h1>
      <p class="suave">Depois disso você já entra no painel.</p>
      <form id="f" class="form" novalidate>
        ${campoSenha({ rotulo: 'Senha nova', nova: true, auto: 'new-password' })}
        <p class="erro" id="erro" role="alert" hidden></p>
        <button class="btn largo" type="submit">Salvar senha e entrar</button>
      </form>`,
    aviso: () => `<div class="caixa">${st.aviso}</div>`,
  };

  const contagem = (seg) => {
    st.espera = seg; clearInterval(relogio);
    relogio = setInterval(() => {
      st.espera--; const b = $('#reenviar', app);
      if (!b) return clearInterval(relogio);
      if (st.espera <= 0) { clearInterval(relogio); b.disabled = false; b.textContent = 'Reenviar código'; } else b.textContent = `Reenviar código em ${st.espera}s`;
    }, 1000);
  };
  const vaiCodigo = (tipo) => { st.tipo = tipo; st.etapa = 'codigo'; st.espera = 60; desenha(); contagem(60); $('input[name=codigo]', app)?.focus(); };

  const desenha = () => {
    app.innerHTML = `<main class="entrar">${topo}${telas[st.etapa]()}</main>`;
    const f = $('#f', app); const erro = $('#erro', app);
    const falha = (m, el) => { erro.textContent = m; erro.hidden = false; el?.focus(); };
    $$('[data-modo]', app).forEach((b) => b.addEventListener('click', () => { st.email = f?.email?.value || st.email; st.modo = b.dataset.modo; desenha(); }));
    $$('[data-voltar]', app).forEach((b) => b.addEventListener('click', () => { st.etapa = 'form'; st.modo = 'entrar'; desenha(); }));
    if (!f) return;
    ligaSenha(app, () => f.email?.value || st.email);

    if (st.etapa === 'form') {
      $('#esqueci', app)?.addEventListener('click', () => { st.email = f.email.value.trim(); st.etapa = 'esqueci'; desenha(); });
      f.addEventListener('submit', async (ev) => {
        ev.preventDefault(); erro.hidden = true;
        const email = f.email.value.trim().toLowerCase(); st.email = email;
        if (!email || !f.email.checkValidity()) return falha('Confira o e-mail.', f.email);
        await ocupado(f.querySelector('[type=submit]'), async () => {
          try {
            if (st.modo === 'criar') {
              const problema = await confereSenhaNova(f.senha.value, email);
              if (problema) return falha(problema, f.senha);
              const r = await auth.criarConta(email, f.senha.value, endereco('/painel'));
              if (r.logado) return ir('/painel');
              vaiCodigo('signup');
            } else {
              if (!f.senha.value) return falha('Escreva a sua senha.', f.senha);
              await auth.entrar(email, f.senha.value); ir('/painel');
            }
          } catch (e) {
            if (/Confirme o seu e-mail/.test(e.message)) {
              erro.innerHTML = `${esc(e.message)} <button type="button" class="btn-link" id="mandar">Receber um código novo</button>`; erro.hidden = false;
              $('#mandar', app).addEventListener('click', async () => { try { await auth.reenviar(email); vaiCodigo('signup'); } catch (x) { falha(x.message); } });
            } else falha(e.message);
          }
        });
      });
    }

    if (st.etapa === 'esqueci') {
      f.addEventListener('submit', async (ev) => {
        ev.preventDefault(); erro.hidden = true;
        const email = f.email.value.trim().toLowerCase(); st.email = email;
        if (!email || !f.email.checkValidity()) return falha('Confira o e-mail.', f.email);
        await ocupado(f.querySelector('[type=submit]'), async () => {
          try { await auth.esqueci(email, endereco('/painel')); vaiCodigo('recovery'); } catch (e) { falha(e.message); }
        });
      });
    }

    if (st.etapa === 'codigo') {
      const inp = f.codigo;
      inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); if (inp.value.length === 6) f.requestSubmit(); });
      $('#reenviar', app).addEventListener('click', async (ev) => {
        try { st.tipo === 'signup' ? await auth.reenviar(st.email) : await auth.esqueci(st.email, endereco('/painel')); aviso('Código reenviado.'); contagem(60); ev.target.disabled = true; }
        catch (e) { falha(e.message); }
      });
      f.addEventListener('submit', async (ev) => {
        ev.preventDefault(); erro.hidden = true;
        if (!/^\d{6}$/.test(inp.value)) return falha('Digite os 6 números do código.', inp);
        await ocupado(f.querySelector('[type=submit]'), async () => {
          try {
            await auth.verificar(st.email, inp.value, st.tipo);
            clearInterval(relogio);
            if (st.tipo === 'recovery') { st.etapa = 'nova'; desenha(); $('input[name=senha]', app)?.focus(); }
            else { aviso('E-mail confirmado.'); ir('/painel'); }
          } catch (e) { inp.value = ''; falha(e.message, inp); }
        });
      });
    }

    if (st.etapa === 'nova') {
      f.addEventListener('submit', async (ev) => {
        ev.preventDefault(); erro.hidden = true;
        await ocupado(f.querySelector('[type=submit]'), async () => {
          const problema = await confereSenhaNova(f.senha.value, st.email || auth.usuario()?.email || '');
          if (problema) return falha(problema, f.senha);
          try { await auth.novaSenha(f.senha.value); aviso('Senha salva.'); ir('/painel'); } catch (e) { falha(e.message); }
        });
      });
    }
  };
  desenha();
}

// quem chega pelo link antigo de "redefinir senha" do e-mail
export function telaNovaSenha(app) {
  telaEntrar(app, new URLSearchParams(), { etapa: 'nova', email: auth.usuario()?.email || '' });
}

// ---------------- Painel ----------------
export async function telaPainel(app, params) {
  if (!auth.sessao()) return ir('/entrar?modo=entrar');
  app.innerHTML = '<p class="carregando">Carregando…</p>';
  if (!(await auth.conferir())) { aviso('Sua sessão terminou. Entre de novo.'); return ir('/entrar?modo=entrar'); }
  let negocio;
  try { [negocio] = await db.ler('negocios', { select: '*' }); }
  catch (e) {
    if (e.status === 401) { await auth.sair(); return ir('/entrar?modo=entrar'); }
    return erroPainel(app, e.message);
  }
  if (!negocio) {
    let convites = [];
    try { convites = await db.rpc('meus_convites'); } catch { /* segue para a configuração */ }
    return convites.length ? telaConvite(app, convites) : onboarding(app);
  }
  let papel = 'profissional';
  try { papel = await db.rpc('meu_papel'); } catch { /* menor acesso */ }
  aplicaTema(negocio.design || negocio.area);
  let aba = params.get('aba') || 'agenda';
  // 4 grupos no topo; cada grupo tem as suas seções
  const NOMES = { agenda: 'Agenda', orcamentos: 'Orçamentos', projetos: 'Projetos', flash: 'Flash day', link: 'Meu link', clientes: 'Clientes', financeiro: 'Resumo', repasse: 'Equipe e cadeiras', estoque: negocio.area === 'piercing' ? 'Joias e estoque' : 'Estoque', plano: 'Plano', pagina: 'Página', design: 'Design', servicos: 'Serviços', horarios: 'Horários', equipe: 'Equipe', dados: 'Dados', conexoes: 'Conexões' };
  const GRUPOS = [['agenda', 'Agenda', ['agenda', 'orcamentos', 'projetos', 'flash', 'link']], ['clientes', 'Clientes', ['clientes']],
    ['dinheiro', 'Dinheiro', ['financeiro', 'repasse', 'estoque', 'plano']], ['pagina', 'Minha página', ['pagina', 'design', 'servicos', 'horarios', 'equipe', 'dados', 'conexoes']]];
  const PODE = { dono: Object.keys(NOMES), recepcao: ['agenda', 'orcamentos', 'projetos', 'flash', 'link', 'clientes', 'estoque'], profissional: ['agenda', 'orcamentos', 'projetos'] };
  const semEstoque = ['solo'].includes(negocio.plano) || negocio.usa_estoque === false;
  const pode = (k) => (PODE[papel] || PODE.profissional).includes(k) && !(k === 'estoque' && semEstoque) && !(k === 'flash' && !['tatuagem', 'piercing'].includes(negocio.area))
    && !(k === 'repasse' && negocio.plano === 'solo');
  const grupos = GRUPOS.map(([g, t, abas]) => [g, t, abas.filter(pode)]).filter(([, , abas]) => abas.length);
  if (!grupos.some(([, , abas]) => abas.includes(aba))) aba = 'agenda';
  const grupo = grupos.find(([, , abas]) => abas.includes(aba));
  negocio.papel = papel;
  const teste = negocio.plano === 'teste';
  const diasTeste = Math.round((new Date(negocio.teste_ate + 'T12:00:00Z') - new Date(hoje() + 'T12:00:00Z')) / 864e5);
  const sit = situacao(negocio, diasTeste);
  app.innerHTML = `<div class="painel">
    <header class="p-topo"><a href="/painel" class="logo-link">${marca(negocio.area, 20)}</a>
      <span class="p-nome">${esc(negocio.nome)}</span>
      <button type="button" class="btn-link" id="sair">Sair</button></header>
    ${papel === 'dono' && sit ? `<p class="faixa ${sit.tipo}">${esc(sit.txt)} ${aba !== 'plano' ? `<a href="/painel?aba=plano" data-link>${sit.acao}</a>` : ''}</p>` : ''}
    <nav class="p-abas" aria-label="Seções">${grupos.map(([g, t, abas]) => `<a href="/painel?aba=${abas[0]}" data-link ${g === grupo[0] ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
    ${grupo[2].length > 1 ? `<nav class="filtros p-sub" aria-label="${esc(grupo[1])}">${grupo[2].map((k) => `<a href="/painel?aba=${k}" data-link ${k === aba ? 'aria-current="true"' : ''}>${NOMES[k]}</a>`).join('')}</nav>` : ''}
    <main class="p-corpo" id="corpo"><p class="carregando">Carregando…</p></main>
  </div>`;
  $('#sair', app).addEventListener('click', async () => { await auth.sair(); ir('/'); });
  const corpo = $('#corpo', app);
  const telas = { orcamentos: abaOrcamentos, clientes: abaClientes, pagina: abaPagina, plano: abaPlano, agenda: abaAgenda, link: abaLink, financeiro: abaFinanceiro, estoque: abaEstoque, equipe: abaEquipe, servicos: abaServicos, horarios: abaHorarios, dados: abaDados,
    projetos: abaProjetos, flash: abaFlash, repasse: abaRepasse, design: abaDesign, conexoes: abaConexoes };
  avisosNovos(negocio);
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
  const filtroPro = params.get('pro');
  const [todos, pros] = await Promise.all([db.ler('agendamentos', {
    select: 'id,inicio,fim,status,codigo,observacao,profissional_id,servico_id,cliente_id,remarcacoes,cancelado_por,valor_centavos,forma_pagamento,sinal_centavos,sinal_status,lembrete_em,confirmado_cliente_em,projeto_id,retoque_de,flash_id,servicos(nome,preco_centavos,duracao_min),clientes(nome,whatsapp,nascimento),fichas(id,assinada_em,respostas,assinatura_nome,modelo)',
    inicio: 'gte.' + inicio, order: 'inicio.asc', limit: '500' }),
    db.ler('profissionais', { select: 'id,nome,cor,atende', ativo: 'eq.true', order: 'ordem.asc,criado_em.asc' })]);
  const proDe = Object.fromEntries(pros.map((p) => [p.id, p]));
  const lista = filtroPro ? todos.filter((a) => a.profissional_id === filtroPro) : todos;
  const atendem = pros.filter((p) => p.atende);
  const urlCom = (extra) => '/painel?' + new URLSearchParams({ aba: 'agenda', ...(params.get('ver') ? { ver: params.get('ver') } : {}), ...(filtroPro ? { pro: filtroPro } : {}), ...extra });
  const ativos = lista.filter((a) => a.status !== 'cancelado');
  const grupos = {};
  for (const a of lista) { const { data } = noFuso(a.inicio); (grupos[data] ||= []).push(a); }
  const hj = hoje();
  const totalHoje = (grupos[hj] || []).filter((a) => a.status !== 'cancelado');
  const previsto = totalHoje.reduce((s, a) => s + (a.servicos?.preco_centavos || 0), 0);
  const avisos = n.papel !== 'profissional' ? await blocoAvisos(n, todos) : { html: '', ligar: () => {} };
  const retoques = n.papel !== 'profissional' ? await blocoRetoques(n) : { html: '', ligar: () => {} };
  corpo.innerHTML = `
    <div class="p-titulo"><h1>Agenda</h1><a class="btn-link" href="${params.get('ver') === 'antigos' ? urlCom({}).replace(/&?ver=antigos/, '') : urlCom({ ver: 'antigos' })}" data-link>${params.get('ver') === 'antigos' ? 'Ver só os próximos' : 'Ver também os últimos 60 dias'}</a></div>
    ${n.papel !== 'profissional' && atendem.length > 1 ? `<nav class="filtros" aria-label="Profissional"><a href="${urlCom({ pro: '' }).replace(/&?pro=/, '')}" data-link ${!filtroPro ? 'aria-current="true"' : ''}>Todos</a>
      ${atendem.map((p) => `<a href="${urlCom({ pro: p.id })}" data-link ${filtroPro === p.id ? 'aria-current="true"' : ''}><i class="bolinha" style="background:${esc(p.cor)}"></i>${esc(p.nome)}</a>`).join('')}</nav>` : ''}
    ${avisos.html}${retoques.html}
    <p class="suave">${totalHoje.length ? `Hoje: ${totalHoje.length} ${totalHoje.length === 1 ? 'horário' : 'horários'} · ${dinheiro(previsto)} previstos` : 'Nenhum horário hoje.'}</p>
    ${ativos.length ? Object.entries(grupos).map(([data, itens]) => `
      <section class="dia-grupo"><h2 class="h3">${data === hj ? 'Hoje · ' : data === somaDias(hj, 1) ? 'Amanhã · ' : ''}${esc(dataLonga(data))}</h2>
      ${itens.map((a) => cartao(a, n, proDe[a.profissional_id], atendem.length > 1)).join('')}</section>`).join('') : `
      <div class="vazio-card"><h2 class="h3">Sua agenda ainda está vazia</h2><p class="suave">Mande o seu link para os clientes. Cada horário marcado aparece aqui, com a ficha de anamnese junto.</p>
      <a class="btn" href="/painel?aba=link" data-link>Ver o meu link</a></div>`}`;
  $$('[data-status]', corpo).forEach((sel) => sel.addEventListener('change', async () => {
    const ag = lista.find((x) => x.id === sel.dataset.status);
    try {
      if (sel.value === 'concluido') return modalConcluir(ag, (ok) => { if (!ok) sel.value = ag.status; else abaAgenda(corpo, n, params); });
      if (sel.value === 'cancelado' && n.papel !== 'profissional') await db.rpc('cancelar', { p_codigo: ag.codigo });
      else await db.atualizar('agendamentos', { id: 'eq.' + ag.id }, { status: sel.value });
      aviso('Status atualizado.'); abaAgenda(corpo, n, params);
    }
    catch (e) { aviso(e.message, 'erro'); }
  }));
  avisos.ligar(corpo, () => abaAgenda(corpo, n, params));
  retoques.ligar(corpo);
  $$('[data-fotos]', corpo).forEach((b) => b.addEventListener('click', () => { const a = lista.find((x) => x.id === b.dataset.fotos); modalFotos(n, a.cliente_id, a.clientes?.nome, a.id); }));
  $$('[data-projeto]', corpo).forEach((b) => b.addEventListener('click', () => modalProjeto(n, lista.find((x) => x.id === b.dataset.projeto), () => abaAgenda(corpo, n, params))));
  $$('[data-sinal]', corpo).forEach((b) => b.addEventListener('click', async () => {
    try { await db.atualizar('agendamentos', { id: 'eq.' + b.dataset.sinal }, { sinal_status: b.dataset.sinalSt }); aviso(b.dataset.sinalSt === 'pago' ? 'Sinal marcado como pago.' : 'Sinal dispensado.'); abaAgenda(corpo, n, params); }
    catch (e) { aviso(e.message, 'erro'); }
  }));
  $$('[data-material]', corpo).forEach((b) => b.addEventListener('click', () => modalMaterial(lista.find((x) => x.id === b.dataset.material)).catch((e) => aviso(e.message, 'erro'))));
  $$('[data-valor]', corpo).forEach((b) => b.addEventListener('click', () => modalConcluir(lista.find((x) => x.id === b.dataset.valor), (ok) => ok && abaAgenda(corpo, n, params))));
  $$('[data-remarcar]', corpo).forEach((b) => b.addEventListener('click', () => {
    remarcarEquipe(lista.find((x) => x.id === b.dataset.remarcar), n, atendem, () => abaAgenda(corpo, n, params));
  }));
  $$('[data-ficha]', corpo).forEach((b) => b.addEventListener('click', () => {
    const a = lista.find((x) => x.id === b.dataset.ficha); mostraFicha(a, n);
  }));
}

function cartao(a, n, pro, mostraPro) {
  const { hora } = noFuso(a.inicio); const fimH = noFuso(a.fim).hora;
  const ficha = Array.isArray(a.fichas) ? a.fichas[0] : a.fichas;
  const c = a.clientes || {}; const s = a.servicos || {};
  const msg = `Oi, ${c.nome?.split(' ')[0] || ''}! Aqui é ${n.nome}. Confirmando seu horário de ${s.nome} em ${dataLonga(noFuso(a.inicio).data)} às ${hora}.` +
    (ficha ? '' : ` Antes de vir, preencha a ficha por este link: ${endereco('/a/' + a.codigo)}`);
  return `<article class="ag${a.status === 'cancelado' ? ' cancelado' : ''}">
    <div class="ag-hora"><b>${hora}</b><span>${fimH}</span></div>
    <div class="ag-info"><b>${esc(c.nome)}</b><span>${esc(s.nome)} · ${a.status === 'concluido' && a.valor_centavos != null ? `${dinheiro(a.valor_centavos)} cobrado${a.forma_pagamento ? ' no ' + { pix: 'Pix', cartao: 'cartão', dinheiro: 'dinheiro', outro: 'outro meio' }[a.forma_pagamento] : ''}` : dinheiro(s.preco_centavos)}</span>
      ${mostraPro && pro ? `<span class="ag-pro"><i class="bolinha" style="background:${esc(pro.cor)}"></i>${esc(pro.nome)}</span>` : ''}
      <span class="chips"><span class="chip ${ficha ? 'ok' : 'pend'}">${ficha ? 'Ficha assinada' : 'Ficha pendente'}</span>${a.remarcacoes ? '<span class="chip pend">Remarcado</span>' : ''}${a.confirmado_cliente_em ? '<span class="chip ok">Confirmou presença</span>' : ''}${a.sinal_status === 'pendente' && a.status !== 'cancelado' ? `<span class="chip vence">Sinal ${dinheiro(a.sinal_centavos)} pendente</span>` : a.sinal_status === 'pago' ? '<span class="chip ok">Sinal pago</span>' : ''}${a.status === 'cancelado' && a.cancelado_por === 'cliente' ? '<span class="chip pend">Cancelado pelo cliente</span>' : ''}${a.retoque_de ? '<span class="chip ok">Retoque grátis</span>' : ''}${a.flash_id ? '<span class="chip ok">Flash day</span>' : ''}${a.projeto_id ? '<span class="chip pend">Projeto</span>' : ''}${ficha?.respostas?.uso_imagem === true ? '<span class="chip ok">Autorizou fotos</span>' : ''}</span>
      <span class="ag-acoes">
        ${ficha ? `<button type="button" class="btn-link" data-ficha="${a.id}">Ver ficha</button>` : ''}
        ${n.papel !== 'profissional' && ['marcado', 'confirmado'].includes(a.status) ? `<button type="button" class="btn-link" data-remarcar="${a.id}">Remarcar</button>` : ''}
        ${a.sinal_status === 'pendente' && a.status !== 'cancelado' && n.papel !== 'profissional' ? `<button type="button" class="btn-link" data-sinal="${a.id}" data-sinal-st="pago">Sinal pago</button><button type="button" class="btn-link" data-sinal="${a.id}" data-sinal-st="dispensado">Dispensar sinal</button>` : ''}
        ${a.status !== 'cancelado' && n.usa_estoque !== false && n.plano !== 'solo' ? `<button type="button" class="btn-link" data-material="${a.id}">Material</button>` : ''}
        ${a.status !== 'cancelado' ? `<button type="button" class="btn-link" data-fotos="${a.id}">Fotos</button><button type="button" class="btn-link" data-projeto="${a.id}">${a.projeto_id ? 'Projeto' : 'Ligar a projeto'}</button>` : ''}
        ${a.status === 'concluido' ? `<button type="button" class="btn-link" data-valor="${a.id}">${a.valor_centavos == null ? 'Informar valor' : 'Valor'}</button>` : ''}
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
    else if (p.tipo === 'sim_nao') v = v === undefined ? 'Não perguntado' : v ? 'Sim' : 'Não';
    else v = v || 'Nada informado';
    const alerta = p.id !== 'uso_imagem' && ((p.tipo === 'multi' && f.respostas[p.id]?.length) || (p.tipo === 'sim_nao' && f.respostas[p.id]) || (p.tipo === 'texto' && f.respostas[p.id]));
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
    <button type="button" class="ico remover" aria-label="Remover ${esc(s.nome || 'serviço')}">✕</button>
    <details class="cuidados-ed" ${s.cuidados || s.retorno_dias || s.retoque_servico_id ? 'open' : ''}><summary>Cuidados, retorno e retoque (opcional)</summary>
      <label class="campo"><span>Lembrar o cliente de voltar depois de</span><select name="retorno">${[['', 'Sem retorno'], [15, '15 dias'], [30, '30 dias'], [45, '45 dias'], [60, '60 dias'], [90, '90 dias'], [180, '6 meses'], [365, '1 ano']].map(([v, t]) => `<option value="${v}" ${String(s.retorno_dias || '') === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      ${s.id ? `<div class="duas"><label class="campo"><span>Retoque grátis</span><select name="retoque"><option value="">Sem retoque grátis</option>${lista.filter((x) => x.id && x.id !== s.id).map((x) => `<option value="${x.id}" ${x.id === s.retoque_servico_id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
      <label class="campo"><span>Liberar o retoque depois de</span><select name="retoque_dias">${[15, 21, 30, 45, 60, 90].map((d) => `<option value="${d}" ${(s.retoque_dias || 30) === d ? 'selected' : ''}>${d} dias</option>`).join('')}</select></label></div>
      <p class="suave pequeno">Com retoque grátis, o cliente recebe um link para marcar o retoque sem pagar nada, até 30 dias depois do prazo.</p>` : ''}
      <label class="campo"><span class="sr">Cuidados depois de ${esc(s.nome)}</span><textarea name="cuidados" rows="3" maxlength="2000" placeholder="Um cuidado por linha. Em branco, usamos os cuidados padrão da sua área.">${esc(s.cuidados || '')}</textarea></label></details></div>`;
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
        duracao_min: Number(l.querySelector('[name=dur]').value), preco_centavos: lerDinheiro(l.querySelector('[name=preco]').value), ordem,
        cuidados: l.querySelector('[name=cuidados]')?.value.trim() || null, retorno_dias: Number(l.querySelector('[name=retorno]')?.value) || null,
        retoque_servico_id: l.querySelector('[name=retoque]')?.value || null, retoque_dias: l.querySelector('[name=retoque]')?.value ? Number(l.querySelector('[name=retoque_dias]').value) : null }));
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
          const campos = { nome: s.nome, duracao_min: s.duracao_min, preco_centavos: s.preco_centavos, ordem: s.ordem, cuidados: s.cuidados, retorno_dias: s.retorno_dias, ...(s.id ? { retoque_servico_id: s.retoque_servico_id, retoque_dias: s.retoque_dias } : {}) };
          if (s.id) await db.atualizar('servicos', { id: 'eq.' + s.id }, campos);
          else {
            const [novo] = await db.inserir('servicos', { ...campos, negocio_id: n.id });
            const quem = await db.ler('profissionais', { select: 'id', ativo: 'eq.true', atende: 'eq.true' });
            if (quem.length) await db.inserir('profissional_servicos', quem.map((p) => ({ profissional_id: p.id, servico_id: novo.id })));
          }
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

async function abaHorarios(corpo, n, params) {
  const pros = await db.ler('profissionais', { select: 'id,nome,cor', ativo: 'eq.true', atende: 'eq.true', order: 'ordem.asc,criado_em.asc' });
  if (!pros.length) { corpo.innerHTML = '<h1>Horários de atendimento</h1><p class="suave">Ninguém da equipe está marcado para atender clientes. Ajuste na aba Equipe.</p>'; return; }
  const proId = pros.some((p) => p.id === params.get('pro')) ? params.get('pro') : pros[0].id;
  const exp = await db.ler('expediente', { select: '*', profissional_id: 'eq.' + proId });
  const ed = editorHorarios(exp);
  corpo.innerHTML = `<h1>Horários de atendimento</h1><p class="suave">O link só mostra horários dentro destes intervalos e que ainda estão livres.</p>
    ${pros.length > 1 ? `<nav class="filtros" aria-label="Profissional">${pros.map((p) => `<a href="/painel?aba=horarios&pro=${p.id}" data-link ${p.id === proId ? 'aria-current="true"' : ''}><i class="bolinha" style="background:${esc(p.cor)}"></i>${esc(p.nome)}</a>`).join('')}</nav>` : ''}
    <form id="f" class="form" novalidate>${pros.length > 1 ? `<h2 class="h3">Horários de ${esc(pros.find((p) => p.id === proId).nome)}</h2>` : ''}${ed.html}
    <label class="campo"><span>Os horários começam a cada</span><select name="intervalo">${[15, 30, 60].map((m) => `<option value="${m}" ${n.intervalo_min === m ? 'selected' : ''}>${m} minutos</option>`).join('')}</select></label>
    <label class="campo"><span>O cliente pode marcar com quantas horas de antecedência?</span><select name="antecedencia">${[0, 1, 2, 4, 12, 24, 48].map((h) => `<option value="${h}" ${n.antecedencia_horas === h ? 'selected' : ''}>${h === 0 ? 'Qualquer hora' : h + (h === 1 ? ' hora' : ' horas')}</option>`).join('')}</select></label>
    <label class="campo"><span>O cliente pode remarcar ou cancelar pelo link até</span><select name="limite">${[2, 6, 12, 24, 48, 72].map((h) => `<option value="${h}" ${n.limite_remarcar_horas === h ? 'selected' : ''}>${h} horas antes</option>`).join('')}</select><small>Depois disso, só falando com você pelo WhatsApp.</small></label>
    <p class="erro" id="erro" role="alert" hidden></p><button class="btn" type="submit">Salvar horários</button></form>`;
  ed.ligar(corpo);
  const f = $('#f', corpo);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const linhas = ed.ler(corpo); const erro = $('#erro', corpo);
    if (linhas.some((l) => !l.abre || !l.fecha || l.fecha <= l.abre)) { erro.textContent = 'Em cada dia aberto, o horário de fechar precisa ser depois do de abrir.'; erro.hidden = false; return; }
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        await db.apagar('expediente', { profissional_id: 'eq.' + proId });
        if (linhas.length) await db.inserir('expediente', linhas.map((l) => ({ ...l, negocio_id: n.id, profissional_id: proId })));
        await db.atualizar('negocios', { id: 'eq.' + n.id }, { intervalo_min: Number(f.intervalo.value), antecedencia_horas: Number(f.antecedencia.value), limite_remarcar_horas: Number(f.limite.value) });
        n.intervalo_min = Number(f.intervalo.value); n.antecedencia_horas = Number(f.antecedencia.value); n.limite_remarcar_horas = Number(f.limite.value);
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
      <label class="campo"><span>Chave Pix</span><input name="chave_pix" value="${esc(n.chave_pix || '')}" maxlength="120"><small>Usada no sinal por Pix. Também dá para mudar na aba Página.</small></label>
      ${n.plano !== 'solo' ? `<label class="check"><input type="checkbox" name="usa_estoque" ${n.usa_estoque !== false ? 'checked' : ''}><span>Usar controle de estoque<small>Lotes, validade e material usado em cada cliente. Desligue se não precisar.</small></span></label>` : ''}
      <label class="campo"><span>Endereço do link</span><span class="prefixo"><span>${esc(location.host + BASE)}/e/</span><input name="slug" value="${esc(n.slug)}" maxlength="40"></span><small>Se mudar, o link antigo para de funcionar.</small></label>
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
          cidade: f.cidade.value.trim() || null, chave_pix: f.chave_pix.value.trim() || null, slug, ...(f.usa_estoque ? { usa_estoque: f.usa_estoque.checked } : {}) };
        await db.atualizar('negocios', { id: 'eq.' + n.id }, campos);
        const mudouEstoque = f.usa_estoque && f.usa_estoque.checked !== (n.usa_estoque !== false);
        Object.assign(n, campos); aviso('Dados salvos.');
        if (mudouEstoque) return ir('/painel?aba=dados');
        document.querySelector('.p-nome').textContent = n.nome;
      } catch (e) { falha(e.message); }
    });
  });
}

// ---------------- Primeira configuração ----------------
function onboarding(app) {
  const st = { passo: 1, seuNome: '', area: sessionStorage.getItem('tez.area') || null, nome: '', slug: '', slugManual: false, cidade: '', bairro: '', whatsapp: '', servicos: null, exp: null };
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
    <label class="campo"><span>Seu nome</span><input name="seu_nome" value="${esc(st.seuNome)}" maxlength="60" autocomplete="given-name"><small>É como o cliente vê quem vai atender. Depois você adiciona a sua equipe.</small></label>
    <label class="campo"><span>Endereço do seu link</span><span class="prefixo"><span>${esc(location.host + BASE)}/e/</span><input name="slug" value="${esc(st.slug)}" maxlength="40" placeholder="seu-negocio"></span><small id="slug-ok">Só letras minúsculas, números e hífen.</small></label>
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
      if (st.passo === 1) Object.assign(st, { seuNome: f.seu_nome.value.trim(), nome: f.nome.value.trim(), slug: slugDe(f.slug.value), whatsapp: f.whatsapp.value, bairro: f.bairro.value.trim(), cidade: f.cidade.value.trim() });
      if (st.passo === 2) st.servicos = st._ed.ler(app);
      if (st.passo === 3) st.exp = st._ed.ler(app);
    }
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault(); erro.hidden = true; guarda();
      const botao = f.querySelector('[type=submit]');
      if (st.passo === 1) {
        if (!st.area) return falha('Escolha a sua área.', $('input[name=area]', f));
        if (st.nome.length < 2) return falha('Escreva o nome do negócio.', f.nome);
        if (st.seuNome.length < 2) return falha('Escreva o seu nome.', f.seu_nome);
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
          await db.rpc('criar_negocio', { p: { nome: st.nome, seu_nome: st.seuNome, slug: st.slug, area: st.area, whatsapp: soDigitos(st.whatsapp), bairro: st.bairro, cidade: st.cidade,
            servicos: st.servicos.map((s, i) => ({ nome: s.nome, duracao_min: s.duracao_min, preco_centavos: s.preco_centavos, ordem: i })), expediente: st.exp } });
          sessionStorage.removeItem('tez.area');
          ir('/painel?aba=link&novo=1');
        } catch (e) {
          if (/conta não foi encontrada/.test(e.message)) { await auth.sair(); aviso(e.message); return ir('/entrar'); }
          falha(e.message);
        }
      });
    });
  };
  desenha();
}

// ---------------- Convite para a equipe ----------------
function telaConvite(app, convites) {
  const c = convites[0];
  aplicaTema(c.area);
  const papel = { profissional: 'profissional', recepcao: 'recepção' }[c.papel] || c.papel;
  app.innerHTML = `<main class="entrar"><a href="/" class="logo-link">${marca(c.area, 24)}</a>
    <h1>Você foi convidado para a equipe de ${esc(c.negocio)}</h1>
    <p class="suave">Ao aceitar, você entra como ${esc(papel)} e passa a ver ${c.papel === 'recepcao' ? 'a agenda de toda a equipe' : 'a sua agenda e as fichas dos seus clientes'}.</p>
    <p class="erro" id="erro" role="alert" hidden></p>
    <div class="onb-botoes"><button type="button" class="btn sec" id="nao">Agora não</button><button type="button" class="btn" id="sim">Entrar na equipe</button></div>
  </main>`;
  $('#nao', app).addEventListener('click', async () => { await auth.sair(); ir('/'); });
  $('#sim', app).addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
    try { await db.rpc('aceitar_convite', { p_id: c.id }); aviso('Bem-vindo à equipe.'); ir('/painel'); }
    catch (e) { $('#erro', app).textContent = e.message; $('#erro', app).hidden = false; }
  }));
}

// ---------------- Equipe ----------------
const CORES = ['#d62976', '#8b5cf6', '#2f6f62', '#9c4f62', '#2563eb', '#d97706', '#0f766e', '#64748b'];
const PAPEIS = { dono: 'Dono', profissional: 'Profissional', recepcao: 'Recepção' };

async function abaEquipe(corpo, n) {
  const [pros, servicos] = await Promise.all([
    db.ler('profissionais', { select: '*,profissional_servicos(servico_id)', ativo: 'eq.true', order: 'ordem.asc,criado_em.asc' }),
    db.ler('servicos', { select: 'id,nome', ativo: 'eq.true', order: 'ordem.asc,criado_em.asc' })]);
  const acesso = (p) => p.usuario_id ? 'Acessa o painel' : p.email ? 'Convite pendente' : 'Sem acesso ao painel';
  corpo.innerHTML = `<div class="p-titulo"><h1>Equipe</h1><button type="button" class="btn" id="novo">Adicionar pessoa</button></div>
    <p class="suave">Quem atende aparece no seu link para o cliente escolher. A comissão é usada no repasse do mês.</p>
    <div class="equipe">${pros.map((p) => `<article class="pessoa">
      <span class="avatar" style="background:${esc(p.cor)}">${esc(p.nome.slice(0, 2).toUpperCase())}</span>
      <div class="pessoa-info"><b>${esc(p.nome)}</b>
        <span>${PAPEIS[p.papel]}${p.atende ? ` · ${p.profissional_servicos.length} ${p.profissional_servicos.length === 1 ? 'serviço' : 'serviços'}` : ' · não atende clientes'}${Number(p.comissao_pct) ? ` · comissão ${String(Number(p.comissao_pct)).replace('.', ',')}%` : ''}${p.aluguel_centavos ? ` · cadeira ${dinheiro(p.aluguel_centavos)}/mês` : ''}${p.convidado_ate ? ` · convidado até ${esc(p.convidado_ate.split('-').reverse().join('/'))}` : ''}</span>
        <span class="pequeno suave">${acesso(p)}${p.email ? ' · ' + esc(p.email) : ''}</span></div>
      <button type="button" class="btn-link" data-editar="${p.id}">Editar</button></article>`).join('')}</div>`;
  $('#novo', corpo).addEventListener('click', () => formPessoa(null));
  $$('[data-editar]', corpo).forEach((b) => b.addEventListener('click', () => formPessoa(pros.find((p) => p.id === b.dataset.editar))));

  function formPessoa(p) {
    const novo = !p;
    p ||= { nome: '', cor: CORES[pros.length % CORES.length], papel: 'profissional', atende: true, comissao_pct: 0, email: '', profissional_servicos: servicos.map((s) => ({ servico_id: s.id })) };
    const faz = new Set(p.profissional_servicos.map((x) => x.servico_id));
    const d = document.createElement('dialog'); d.className = 'modal';
    d.innerHTML = `<form class="form" novalidate style="margin:0">
      <div class="modal-topo"><h2 class="h3">${novo ? 'Adicionar pessoa' : 'Editar ' + esc(p.nome)}</h2><button type="button" class="ico" data-fechar aria-label="Fechar">✕</button></div>
      <label class="campo"><span>Nome</span><input name="nome" value="${esc(p.nome)}" maxlength="60" required></label>
      ${p.papel === 'dono' ? '' : `<label class="campo"><span>Função</span><select name="papel"><option value="profissional" ${p.papel === 'profissional' ? 'selected' : ''}>Profissional</option><option value="recepcao" ${p.papel === 'recepcao' ? 'selected' : ''}>Recepção</option></select><small>Profissional vê só a própria agenda. Recepção vê a agenda de todos.</small></label>`}
      <fieldset><legend>Cor na agenda</legend><div class="cores">${CORES.map((c) => `<label><input type="radio" name="cor" value="${c}" ${c === p.cor ? 'checked' : ''}><span style="background:${c}"></span><i class="sr">${c}</i></label>`).join('')}</div></fieldset>
      <label class="check"><input type="checkbox" name="atende" ${p.atende ? 'checked' : ''}><span>Atende clientes (aparece no link)</span></label>
      <fieldset class="faz" ${p.atende ? '' : 'hidden'}><legend>Serviços que faz</legend>${servicos.map((s) => `<label class="check"><input type="checkbox" name="servico" value="${s.id}" ${faz.has(s.id) ? 'checked' : ''}><span>${esc(s.nome)}</span></label>`).join('') || '<p class="suave">Cadastre serviços na aba Serviços.</p>'}</fieldset>
      <label class="campo" ${n.plano === 'solo' ? 'hidden' : ''}><span>Comissão (%)</span><input name="comissao" inputmode="decimal" value="${String(Number(p.comissao_pct) || 0).replace('.', ',')}"><small>Parte do valor de cada atendimento que fica com a pessoa.</small></label>
      ${p.papel === 'dono' ? '' : `<div class="duas" ${n.plano === 'solo' ? 'hidden' : ''}><label class="campo"><span>Aluguel de cadeira por mês (R$)</span><input name="aluguel" inputmode="decimal" value="${p.aluguel_centavos ? (p.aluguel_centavos / 100).toFixed(2).replace('.', ',') : ''}" placeholder="Não paga"><small>Valor fixo que a pessoa paga ao estúdio.</small></label>
      <label class="campo"><span>Convidado até (guest)</span><input name="convidado" type="date" value="${esc(p.convidado_ate || '')}"><small>Depois dessa data some do link sozinho.</small></label></div>`}
      ${p.papel === 'dono' ? '' : `<label class="campo"><span>E-mail para acessar o painel (opcional)</span><input name="email" type="email" value="${esc(p.email || '')}" maxlength="120"><small>A pessoa cria a conta com este e-mail e entra direto na sua equipe.</small></label>`}
      <p class="erro" role="alert" hidden></p>
      <div class="onb-botoes">${!novo && p.papel !== 'dono' ? '<button type="button" class="btn sec" data-remover>Remover da equipe</button>' : ''}<button class="btn" type="submit">Salvar</button></div>
    </form>`;
    document.body.append(d); d.showModal();
    const f = d.querySelector('form'); const erro = d.querySelector('.erro');
    const falha = (m, el) => { erro.textContent = m; erro.hidden = false; el?.focus(); };
    d.querySelector('[data-fechar]').addEventListener('click', () => d.close());
    d.addEventListener('close', () => d.remove());
    f.atende.addEventListener('change', () => { d.querySelector('.faz').hidden = !f.atende.checked; });
    f.papel?.addEventListener('change', () => { if (f.papel.value === 'recepcao') { f.atende.checked = false; d.querySelector('.faz').hidden = true; } });
    d.querySelector('[data-remover]')?.addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
      if (!confirm(`Remover ${p.nome} da equipe? Os horários já marcados continuam na agenda.`)) return;
      try { await db.atualizar('profissionais', { id: 'eq.' + p.id }, { ativo: false }); d.close(); aviso('Removido da equipe.'); abaEquipe(corpo, n); }
      catch (e) { falha(e.message); }
    }));
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault(); erro.hidden = true;
      const nome = f.nome.value.trim(); const email = f.email ? f.email.value.trim().toLowerCase() : p.email;
      const com = Number(String(f.comissao.value).replace(',', '.') || 0);
      const escolhidos = $$('input[name=servico]:checked', f).map((x) => x.value);
      if (nome.length < 2) return falha('Escreva o nome.', f.nome);
      if (!(com >= 0 && com <= 100)) return falha('A comissão vai de 0 a 100.', f.comissao);
      if (f.email && email && !f.email.checkValidity()) return falha('Confira o e-mail ou deixe em branco.', f.email);
      if (f.atende.checked && !escolhidos.length && servicos.length) return falha('Marque pelo menos um serviço que a pessoa faz.');
      await ocupado(f.querySelector('[type=submit]'), async () => {
        try {
          const campos = { nome, cor: f.cor.value, atende: f.atende.checked, comissao_pct: com, ...(p.papel === 'dono' ? {} : { papel: f.papel.value, email: email || null, aluguel_centavos: lerDinheiro(f.aluguel.value) || null, convidado_ate: f.convidado.value || null }) };
          let id = p.id;
          if (novo) {
            const [criado] = await db.inserir('profissionais', { ...campos, negocio_id: n.id, ordem: pros.length });
            id = criado.id;
            // começa com os mesmos horários do dono; dá para mudar na aba Horários
            const dono = pros.find((x) => x.papel === 'dono');
            const base = dono ? await db.ler('expediente', { select: 'dia_semana,abre,fecha', profissional_id: 'eq.' + dono.id }) : [];
            if (campos.atende && base.length) await db.inserir('expediente', base.map((e) => ({ ...e, negocio_id: n.id, profissional_id: id })));
          } else await db.atualizar('profissionais', { id: 'eq.' + id }, campos);
          await db.apagar('profissional_servicos', { profissional_id: 'eq.' + id });
          if (campos.atende && escolhidos.length) await db.inserir('profissional_servicos', escolhidos.map((sid) => ({ profissional_id: id, servico_id: sid })));
          d.close();
          if (email && email !== (p.email || '') ) mostraConvite(nome, email, n); else aviso('Equipe atualizada.');
          abaEquipe(corpo, n);
        } catch (e) { falha(/profissionais_email_negocio/.test(JSON.stringify(e.dados || '')) ? 'Já tem alguém da equipe com esse e-mail.' : e.message); }
      });
    });
  }
}

function mostraConvite(nome, email, n) {
  const url = endereco('/entrar?convite=1');
  const texto = `Oi, ${nome.split(' ')[0]}! Te adicionei na equipe de ${n.nome} na Tez Agência. Crie sua conta com o e-mail ${email} por este link para ver sua agenda: ${url}`;
  const d = document.createElement('dialog'); d.className = 'modal';
  d.innerHTML = `<div class="modal-topo"><h2 class="h3">Mande o convite para ${esc(nome)}</h2><button type="button" class="ico" aria-label="Fechar">✕</button></div>
    <p class="suave">A pessoa precisa criar a conta com o e-mail <b>${esc(email)}</b>. Ao entrar, ela já cai na sua equipe.</p>
    <div class="termo"><p>${esc(texto)}</p></div>
    <div class="link-acoes" style="margin-top:14px"><button type="button" class="btn sec" data-copiar>Copiar mensagem</button>
    <a class="btn" href="https://wa.me/?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">Mandar no WhatsApp</a></div>`;
  document.body.append(d); d.showModal();
  d.querySelector('.ico').addEventListener('click', () => d.close());
  d.querySelector('[data-copiar]').addEventListener('click', () => copiar(texto));
  d.addEventListener('close', () => d.remove());
}

// ---------------- Remarcar pela equipe ----------------
function remarcarEquipe(a, n, pros, depois) {
  const st = { data: noFuso(a.inicio).data, pro: a.profissional_id, hora: null, horas: null };
  const quem = pros.length ? pros : [];
  const d = document.createElement('dialog'); d.className = 'modal';
  document.body.append(d); d.showModal();
  d.addEventListener('close', () => d.remove());
  const desenha = () => {
    d.innerHTML = `<div class="modal-topo"><h2 class="h3">Remarcar ${esc(a.clientes?.nome || '')}</h2><button type="button" class="ico" aria-label="Fechar">✕</button></div>
      <p class="suave">${esc(a.servicos?.nome || '')} · marcado para ${esc(dataLonga(noFuso(a.inicio).data))} às ${noFuso(a.inicio).hora}</p>
      <div class="form" style="margin-top:8px">
        <div class="duas"><label class="campo"><span>Novo dia</span><input type="date" name="data" value="${st.data}" min="${hoje()}"></label>
        ${quem.length > 1 ? `<label class="campo"><span>Profissional</span><select name="pro">${quem.map((p) => `<option value="${p.id}" ${p.id === st.pro ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label>` : ''}</div>
        <div aria-live="polite">${st.horas === null ? '<p class="suave">Procurando horários livres…</p>' : st.horas.length ? `<div class="horas">${st.horas.map((h) => `<button type="button" class="hora${h === st.hora ? ' sel' : ''}" data-hora="${h}">${h}</button>`).join('')}</div>` : '<p class="suave">Nenhum horário livre nesse dia.</p>'}</div>
        <p class="erro" role="alert" hidden></p>
        <button type="button" class="btn" id="ok" ${st.hora ? '' : 'disabled'}>Remarcar para ${st.hora ? esc(dataCurta(st.data)) + ' às ' + st.hora : '…'}</button>
      </div>`;
    d.querySelector('.ico').addEventListener('click', () => d.close());
    d.querySelector('[name=data]').addEventListener('change', (ev) => { st.data = ev.target.value; st.hora = null; busca(); });
    d.querySelector('[name=pro]')?.addEventListener('change', (ev) => { st.pro = ev.target.value; st.hora = null; busca(); });
    d.querySelectorAll('[data-hora]').forEach((b) => b.addEventListener('click', () => { st.hora = b.dataset.hora; desenha(); }));
    d.querySelector('#ok').addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
      try { await db.rpc('remarcar', { p_codigo: a.codigo, p_data: st.data, p_hora: st.hora, p_profissional: st.pro }); d.close(); aviso('Horário remarcado.'); depois(); }
      catch (e) { const er = d.querySelector('.erro'); er.textContent = e.message; er.hidden = false; }
    }));
  };
  const busca = async () => {
    st.horas = null; desenha();
    if (!st.data) return;
    try {
      const r = await db.rpc('horarios_livres', { p_slug: n.slug, p_servico: a.servico_id, p_data: st.data, p_profissional: st.pro });
      st.horas = (r || []).map((x) => (typeof x === 'string' ? x : x.horarios_livres));
    } catch { st.horas = []; }
    desenha();
  };
  busca();
}
