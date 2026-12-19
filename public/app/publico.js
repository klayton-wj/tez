// O que o cliente vê pelo link do negócio: horário, cadastro, ficha e confirmação.
import { db } from './sb.js';
import { TEMAS, FICHAS, TEXTOS, aplicaTema, marca } from './temas.js';
import { esc, $, $$, dinheiro, duracao, hoje, somaDias, diaSemana, dataLonga, dataCurta, noFuso, mascaraZap, mascaraData, lerData, linkZap, copiar, ocupado } from './util.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const GENERICAS = /^(estudio|estúdio|studio|clinica|clínica|atelie|ateliê|espaco|espaço|instituto|centro|casa|de|da|do|das|dos|e)$/i;
const sigla = (nome) => {
  const p = nome.split(/\s+/).filter(Boolean); const fortes = p.filter((x) => !GENERICAS.test(x));
  return ((fortes.length ? fortes : p).slice(0, 2).map((x) => x[0]).join('') || nome.slice(0, 2)).toUpperCase();
};

function topo(n, etapa) {
  const etapas = ['Horário', 'Cadastro', 'Ficha'];
  return `<header class="pub-topo">
    <div class="pub-negocio"><span class="avatar">${esc(sigla(n.nome))}</span>
      <div><b>${esc(n.nome)}</b><span>${esc([n.bairro, n.cidade].filter(Boolean).join(', ') || TEMAS[n.area].nome)}</span></div></div>
    ${etapa >= 0 ? `<ol class="etapas" aria-label="Etapas">${etapas.map((e, i) => `<li class="${i < etapa ? 'feita' : i === etapa ? 'atual' : ''}" ${i === etapa ? 'aria-current="step"' : ''}><span></span>${e}</li>`).join('')}</ol>` : ''}
  </header>`;
}

const rodape = () => `<footer class="pub-rodape">Agendamento por ${marca('master', 14)}</footer>`;

export async function telaAgendar(app, slug) {
  app.innerHTML = '<p class="carregando">Carregando…</p>';
  let n;
  try { n = await db.rpc('pagina_publica', { p_slug: slug }); } catch (e) { return erroTela(app, e.message); }
  if (!n) return erroTela(app, 'Este link de agendamento não existe ou não está ativo. Confira o endereço com quem te mandou.');
  aplicaTema(n.area);
  document.title = `Agendar · ${n.nome}`;
  const fuso = 'America/Sao_Paulo';
  const hj = hoje(fuso);
  const ultimo = somaDias(hj, n.dias_a_frente);
  const st = { servico: n.servicos[0] || null, pro: null, data: null, hora: null, mes: hj.slice(0, 7), horas: null, passo: 'horario' };
  // profissionais que fazem o serviço escolhido; dias abertos de quem pode atender
  const prosDo = () => (st.servico ? n.profissionais.filter((p) => p.servicos.includes(st.servico.id)) : []);
  const diasAbertos = () => {
    const ps = st.pro ? n.profissionais.filter((p) => p.id === st.pro) : prosDo();
    return new Set(ps.flatMap((p) => p.dias));
  };

  const passoHorario = () => {
    const [ano, mes] = st.mes.split('-').map(Number);
    const primeiro = `${st.mes}-01`;
    const nDias = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    const vazios = diaSemana(primeiro);
    const abertos = diasAbertos(); const pros = prosDo();
    let dias = '<span></span>'.repeat(vazios);
    for (let d = 1; d <= nDias; d++) {
      const iso = `${st.mes}-${String(d).padStart(2, '0')}`;
      const aberto = iso >= hj && iso <= ultimo && abertos.has(diaSemana(iso));
      const sel = iso === st.data;
      dias += `<button type="button" class="dia${sel ? ' sel' : ''}" data-dia="${iso}" ${aberto ? '' : 'disabled'} aria-pressed="${sel}" aria-label="${d} de ${MESES[mes - 1]}${aberto ? '' : ', fechado'}">${d}</button>`;
    }
    const podeVoltar = st.mes > hj.slice(0, 7), podeIr = st.mes < ultimo.slice(0, 7);
    let horas = '';
    if (st.data) {
      if (st.horas === null) horas = '<p class="suave">Procurando horários livres…</p>';
      else if (!st.horas.length) horas = '<p class="suave">Nenhum horário livre nesse dia. Escolha outro dia.</p>';
      else horas = `<div class="horas">${st.horas.map((h) => `<button type="button" class="hora${h === st.hora ? ' sel' : ''}" data-hora="${h}" aria-pressed="${h === st.hora}">${h}</button>`).join('')}</div>`;
    }
    return `<main class="pub">
      <h1>Agende seu horário</h1>
      ${n.servicos.length ? `<fieldset class="servicos"><legend>Serviço</legend>
        ${n.servicos.map((s) => `<label class="servico${st.servico?.id === s.id ? ' sel' : ''}"><input type="radio" name="servico" value="${s.id}" ${st.servico?.id === s.id ? 'checked' : ''}>
          <span class="radio"></span><span class="s-nome"><b>${esc(s.nome)}</b><small>${duracao(s.duracao_min)}${s.descricao ? ' · ' + esc(s.descricao) : ''}</small></span><span class="s-preco">${dinheiro(s.preco_centavos)}</span></label>`).join('')}
      </fieldset>` : '<p class="caixa">Este negócio ainda não cadastrou serviços. Fale com ele pelo WhatsApp.</p>'}
      ${pros.length > 1 ? `<fieldset class="servicos pros"><legend>Com quem?</legend>
        <label class="servico${!st.pro ? ' sel' : ''}"><input type="radio" name="pro" value="" ${!st.pro ? 'checked' : ''}><span class="radio"></span><span class="s-nome"><b>Qualquer profissional</b><small>Mostra mais horários livres</small></span></label>
        ${pros.map((p) => `<label class="servico${st.pro === p.id ? ' sel' : ''}"><input type="radio" name="pro" value="${p.id}" ${st.pro === p.id ? 'checked' : ''}><span class="radio"></span><span class="s-nome"><b><i class="bolinha" style="background:${esc(p.cor)}"></i>${esc(p.nome)}</b></span></label>`).join('')}
      </fieldset>` : ''}
      <section class="cal" aria-label="Escolha o dia">
        <div class="cal-topo"><b>${MESES[mes - 1][0].toUpperCase() + MESES[mes - 1].slice(1)} de ${ano}</b>
          <span><button type="button" class="ico" data-mes="-1" ${podeVoltar ? '' : 'disabled'} aria-label="Mês anterior">‹</button><button type="button" class="ico" data-mes="1" ${podeIr ? '' : 'disabled'} aria-label="Próximo mês">›</button></span></div>
        <div class="cal-sem" aria-hidden="true"><span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span></div>
        <div class="cal-dias">${dias}</div>
      </section>
      ${st.data ? `<section aria-live="polite"><h2 class="h3">Horários em ${esc(dataLonga(st.data))}</h2>${horas}</section>` : ''}
    </main>
    <div class="barra"><div><b>${st.servico ? esc(st.servico.nome) : 'Escolha um serviço'}</b><span>${st.data && st.hora ? esc(dataCurta(st.data)) + ' · ' + st.hora : 'Escolha o dia e o horário'}</span></div>
      <button type="button" class="btn" id="continuar" ${st.servico && st.data && st.hora ? '' : 'disabled'}>Continuar</button></div>`;
  };

  const passoCadastro = () => `<main class="pub">
      <button type="button" class="voltar" id="voltar">‹ Trocar horário</button>
      <h1>Seus dados</h1>
      <p class="suave">${esc(st.servico.nome)}${st.pro ? ' com ' + esc(n.profissionais.find((p) => p.id === st.pro)?.nome || '') : ''} · ${esc(dataLonga(st.data))} às ${st.hora}</p>
      <form id="cad" class="form" novalidate>
        <label class="campo"><span>Nome completo</span><input name="nome" autocomplete="name" required minlength="3" maxlength="80"></label>
        <label class="campo"><span>WhatsApp com DDD</span><input name="whatsapp" inputmode="tel" autocomplete="tel" required placeholder="(11) 91234-5678"><small>${esc(TEXTOS[n.area].equipe[0].toUpperCase() + TEXTOS[n.area].equipe.slice(1))} usa esse número para confirmar e lembrar o seu horário.</small></label>
        <label class="campo"><span>E-mail (opcional)</span><input name="email" type="email" autocomplete="email" maxlength="120"></label>
        <label class="campo"><span>Data de nascimento</span><input name="nascimento" inputmode="numeric" autocomplete="bday" placeholder="dd/mm/aaaa" required><small>O agendamento pelo link é só para maiores de 18 anos.</small></label>
        <label class="check"><input type="checkbox" name="aceite" required><span>Li e aceito os <a href="/termos" target="_blank">termos de uso</a> e a <a href="/privacidade" target="_blank">política de privacidade</a>.</span></label>
        <p class="erro" id="erro" role="alert" hidden></p>
        <button class="btn largo" type="submit">Agendar e ir para a ficha</button>
      </form>
    </main>`;

  const desenha = () => {
    app.innerHTML = topo(n, st.passo === 'horario' ? 0 : 1) + (st.passo === 'horario' ? passoHorario() : passoCadastro()) + rodape();
    if (st.passo === 'horario') ligaHorario(); else ligaCadastro();
  };

  const buscaHoras = async () => {
    st.horas = null; desenha();
    const pedido = st.data + st.servico.id + st.pro; st._pedido = pedido;
    try {
      const r = await db.rpc('horarios_livres', { p_slug: slug, p_servico: st.servico.id, p_data: st.data, p_profissional: st.pro });
      if (st._pedido !== pedido) return;
      st.horas = (r || []).map((x) => (typeof x === 'string' ? x : x.horarios_livres));
    } catch (e) { st.horas = []; }
    desenha();
  };

  function ligaHorario() {
    $$('input[name=pro]', app).forEach((r) => r.addEventListener('change', () => {
      st.pro = r.value || null; st.hora = null;
      if (st.data && !diasAbertos().has(diaSemana(st.data))) st.data = null;
      if (st.data) buscaHoras(); else desenha();
    }));
    $$('input[name=servico]', app).forEach((r) => r.addEventListener('change', () => {
      st.servico = n.servicos.find((s) => s.id === r.value); st.hora = null;
      if (st.pro && !prosDo().some((p) => p.id === st.pro)) st.pro = null;
      if (st.data && !diasAbertos().has(diaSemana(st.data))) st.data = null;
      if (st.data) buscaHoras(); else desenha();
    }));
    $$('[data-mes]', app).forEach((b) => b.addEventListener('click', () => {
      const [a, m] = st.mes.split('-').map(Number); const d = new Date(Date.UTC(a, m - 1 + Number(b.dataset.mes), 1));
      st.mes = d.toISOString().slice(0, 7); desenha();
    }));
    $$('[data-dia]', app).forEach((b) => b.addEventListener('click', () => { st.data = b.dataset.dia; st.hora = null; if (st.servico) buscaHoras(); else desenha(); }));
    $$('[data-hora]', app).forEach((b) => b.addEventListener('click', () => { st.hora = b.dataset.hora; desenha(); $('#continuar', app)?.focus(); }));
    $('#continuar', app)?.addEventListener('click', () => { st.passo = 'cadastro'; desenha(); scrollTo(0, 0); $('input[name=nome]', app)?.focus(); });
  }

  function ligaCadastro() {
    const f = $('#cad', app);
    const salvo = JSON.parse(sessionStorage.getItem('tez.cad') || 'null');
    if (salvo) for (const k of ['nome', 'whatsapp', 'email', 'nascimento']) if (salvo[k]) f[k].value = salvo[k];
    f.whatsapp.addEventListener('input', () => { f.whatsapp.value = mascaraZap(f.whatsapp.value); });
    f.nascimento.addEventListener('input', () => { f.nascimento.value = mascaraData(f.nascimento.value); });
    $('#voltar', app).addEventListener('click', () => { st.passo = 'horario'; desenha(); });
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const erro = $('#erro', app);
      const falha = (msg, campo) => { erro.textContent = msg; erro.hidden = false; campo?.focus(); };
      erro.hidden = true;
      const nasc = lerData(f.nascimento.value);
      if (f.nome.value.trim().length < 3) return falha('Escreva o seu nome completo.', f.nome);
      if (!/^\d{10,11}$/.test(f.whatsapp.value.replace(/\D/g, ''))) return falha('Confira o WhatsApp: DDD e número.', f.whatsapp);
      if (f.email.value && !f.email.checkValidity()) return falha('Confira o e-mail ou deixe em branco.', f.email);
      if (!nasc) return falha('Escreva a data de nascimento como dd/mm/aaaa.', f.nascimento);
      if (!f.aceite.checked) return falha('Para agendar, aceite os termos de uso e a política de privacidade.', f.aceite);
      sessionStorage.setItem('tez.cad', JSON.stringify({ nome: f.nome.value, whatsapp: f.whatsapp.value, email: f.email.value, nascimento: f.nascimento.value }));
      await ocupado(f.querySelector('button[type=submit]'), async () => {
        try {
          const r = await db.rpc('agendar', { p_slug: slug, p_servico: st.servico.id, p_data: st.data, p_hora: st.hora,
            p_nome: f.nome.value.trim(), p_whatsapp: f.whatsapp.value, p_email: f.email.value.trim() || null, p_nascimento: nasc, p_aceite: true, p_profissional: st.pro });
          history.pushState(null, '', '/a/' + r.codigo);
          telaAgendamento(app, r.codigo);
        } catch (e) {
          if (/ocupado/.test(e.message)) { st.passo = 'horario'; st.hora = null; await buscaHoras(); return; }
          falha(e.message);
        }
      });
    });
  }

  desenha();
}

export async function telaAgendamento(app, codigo) {
  app.innerHTML = '<p class="carregando">Carregando…</p>';
  let a;
  try { a = await db.rpc('ver_agendamento', { p_codigo: codigo }); } catch (e) { return erroTela(app, e.message); }
  if (!a) return erroTela(app, 'Não encontramos esse agendamento. Confira o link que você recebeu.');
  const n = a.negocio; aplicaTema(n.area);
  document.title = `Seu horário · ${n.nome}`;
  const { data, hora } = noFuso(a.inicio, n.fuso);
  const aberto = !['cancelado', 'concluido', 'faltou'].includes(a.status);
  if (!a.ficha_assinada && aberto) return telaFicha(app, a, data, hora);

  const ics = () => {
    const z = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tez Agencia//PT-BR', 'BEGIN:VEVENT', `UID:${a.codigo}@tez`, `DTSTAMP:${z(Date.now())}`,
      `DTSTART:${z(a.inicio)}`, `DTEND:${z(a.fim)}`, `SUMMARY:${a.servico} · ${n.nome}`, `LOCATION:${[n.endereco, n.bairro, n.cidade].filter(Boolean).join(', ')}`,
      `DESCRIPTION:${location.href}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const url = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' }));
    const l = document.createElement('a'); l.href = url; l.download = 'meu-horario.ics'; l.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const statusTxt = { marcado: 'Horário reservado', confirmado: 'Horário confirmado', concluido: 'Atendimento concluído', faltou: 'Horário perdido', cancelado: 'Horário cancelado' }[a.status];
  app.innerHTML = topo(n, -1) + `<main class="pub">
    <div class="ok-topo"><span class="ok-ico" aria-hidden="true">${aberto ? '✓' : '!'}</span>
      <h1>${aberto ? `Tudo certo, ${esc(a.cliente)}` : esc(statusTxt)}</h1>
      <p class="suave">${aberto ? `Seu horário em ${esc(n.nome)} está reservado. Guarde este link: é por ele que você vê o seu horário.` : 'Se precisar de um novo horário, fale com o negócio pelo WhatsApp.'}</p></div>
    <section class="card resumo" aria-label="Resumo">
      <div class="data-box"><span>${esc(dataCurta(data).split(',')[0])}</span><b>${data.slice(8)}</b><span>${MESES[Number(data.slice(5, 7)) - 1].slice(0, 3)}</span></div>
      <div><p class="r1">${hora} · ${esc(a.servico)}</p>${a.profissional && a.profissional !== 'Eu' ? `<p class="suave">com ${esc(a.profissional)}</p>` : ''}<p class="suave">${duracao(a.duracao_min)} · ${dinheiro(a.preco_centavos)}</p>
      ${n.endereco || n.bairro ? `<p class="suave">${esc([n.endereco, n.bairro, n.cidade].filter(Boolean).join(' · '))}</p>` : ''}</div>
    </section>
    ${aberto ? `<section class="card"><h2 class="h3">Antes do seu horário</h2>
      <p class="item ok"><span aria-hidden="true">✓</span>Cadastro feito</p>
      <p class="item ok"><span aria-hidden="true">✓</span>Ficha de anamnese assinada</p></section>` : ''}
    <div class="acoes">
      ${aberto ? '<button type="button" class="btn largo" id="ics">Salvar na agenda do celular</button>' : ''}
      ${n.whatsapp ? `<a class="btn sec largo" href="${linkZap(n.whatsapp, `Oi! Agendei ${a.servico} para ${dataCurta(data)} às ${hora} pelo link.`)}" target="_blank" rel="noopener">Falar no WhatsApp</a>` : ''}
      <button type="button" class="btn-link" id="copiar">Copiar o link deste horário</button>
    </div>
  </main>` + rodape();
  $('#ics', app)?.addEventListener('click', ics);
  $('#copiar', app).addEventListener('click', () => copiar(location.href));
  sessionStorage.removeItem('tez.cad');
}

function telaFicha(app, a, data, hora) {
  const n = a.negocio; const modelo = FICHAS[n.area];
  const perg = modelo.perguntas.map((p, i) => {
    const id = 'p' + i;
    if (p.tipo === 'multi') return `<fieldset class="pergunta"><legend>${esc(p.titulo)}</legend>${p.ajuda ? `<p class="suave">${esc(p.ajuda)}</p>` : ''}
      ${p.opcoes.map((o) => `<label class="opcao"><input type="checkbox" name="${p.id}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('')}
      <label class="opcao"><input type="checkbox" name="${p.id}" value="nenhuma" data-nenhuma><span>Nenhuma dessas</span></label></fieldset>`;
    if (p.tipo === 'sim_nao') return `<fieldset class="pergunta"><legend>${esc(p.titulo)}</legend><div class="simnao">
      <label class="opcao"><input type="radio" name="${p.id}" value="sim" required><span>Sim</span></label>
      <label class="opcao"><input type="radio" name="${p.id}" value="nao"><span>Não</span></label></div></fieldset>`;
    return `<label class="campo pergunta" for="${id}"><span>${esc(p.titulo)}</span>${p.ajuda ? `<small>${esc(p.ajuda)}</small>` : ''}<textarea id="${id}" name="${p.id}" rows="2" maxlength="500"></textarea></label>`;
  }).join('');
  app.innerHTML = topo(n, 2) + `<main class="pub">
    <h1>Ficha de anamnese</h1>
    <p class="suave">${esc(a.servico)} · ${esc(dataLonga(data))} às ${hora}. Suas respostas vão direto para ${esc(TEXTOS[n.area].equipe)} e ajudam a cuidar de você com segurança.</p>
    <form id="ficha" class="form" novalidate>
      ${perg}
      <section class="termo"><h2 class="h3">Termo</h2><p>${esc(modelo.termo)}</p></section>
      <label class="check"><input type="checkbox" name="concordo"><span>Li o termo e concordo com o que está escrito.</span></label>
      <label class="campo"><span>Assinatura: escreva seu nome completo</span><input name="assinatura" autocomplete="name" maxlength="80"><small>Vamos registrar a data, a hora e o aparelho junto com a sua assinatura.</small></label>
      <p class="erro" id="erro" role="alert" hidden></p>
      <button class="btn largo" type="submit">Assinar e enviar ficha</button>
    </form>
    <p class="suave pequeno">Suas respostas de saúde ficam protegidas. Só ${esc(TEXTOS[n.area].equipe)} vê.</p>
  </main>` + rodape();
  const f = $('#ficha', app);
  $$('[data-nenhuma]', f).forEach((nen) => {
    const grupo = $$(`input[name="${nen.name}"]`, f).filter((x) => x !== nen);
    nen.addEventListener('change', () => { if (nen.checked) grupo.forEach((x) => { x.checked = false; }); });
    grupo.forEach((x) => x.addEventListener('change', () => { if (x.checked) nen.checked = false; }));
  });
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const erro = $('#erro', app); erro.hidden = true;
    const falha = (msg, el) => { erro.textContent = msg; erro.hidden = false; el?.focus?.(); };
    const respostas = {};
    for (const p of modelo.perguntas) {
      if (p.tipo === 'multi') {
        const v = $$(`input[name="${p.id}"]:checked`, f).map((x) => x.value);
        if (!v.length) return falha(`Responda: ${p.titulo} Se nenhuma vale para você, marque "Nenhuma dessas".`, $(`input[name="${p.id}"]`, f));
        respostas[p.id] = v.includes('nenhuma') ? [] : v;
      } else if (p.tipo === 'sim_nao') {
        const v = $(`input[name="${p.id}"]:checked`, f);
        if (!v) return falha(`Responda: ${p.titulo}`, $(`input[name="${p.id}"]`, f));
        respostas[p.id] = v.value === 'sim';
      } else respostas[p.id] = f[p.id].value.trim();
    }
    if (!f.concordo.checked) return falha('Para enviar, marque que leu e concorda com o termo.', f.concordo);
    if (f.assinatura.value.trim().length < 3) return falha('Assine escrevendo o seu nome completo.', f.assinatura);
    await ocupado(f.querySelector('button[type=submit]'), async () => {
      try {
        await db.rpc('enviar_ficha', { p_codigo: a.codigo, p_modelo: modelo.modelo, p_respostas: respostas, p_assinatura: f.assinatura.value.trim() });
        scrollTo(0, 0); telaAgendamento(app, a.codigo);
      } catch (e) {
        if (/já foi enviada/.test(e.message)) return telaAgendamento(app, a.codigo);
        falha(e.message);
      }
    });
  });
}

export function erroTela(app, msg) {
  aplicaTema('master');
  app.innerHTML = `<main class="pub vazio"><a href="/" class="logo-link">${marca('master', 22)}</a><h1>Não deu para abrir</h1><p class="suave">${esc(msg)}</p></main>`;
}
