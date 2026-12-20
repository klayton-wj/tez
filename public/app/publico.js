// O que o cliente vê pelo link do negócio: horário, cadastro, ficha e confirmação.
import { db, arquivos, reduzFoto } from './sb.js';
import { brCode, qrSvg } from './pix.js';
import { comemora } from './movimento.js';
import { TEMAS, FICHAS, TEXTOS, CUIDADOS, aplicaTema, marca } from './temas.js';
import { caminho, esc, $, $$, dinheiro, duracao, hoje, somaDias, diaSemana, dataLonga, dataCurta, noFuso, mascaraZap, mascaraData, lerData, linkZap, copiar, ocupado, aviso } from './util.js';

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
      <div><b>${esc(n.nome)}${n.parceiro ? ' <span class="selo" title="Estúdio Parceiro Tez">Parceiro Tez</span>' : ''}</b><span>${esc([n.bairro, n.cidade].filter(Boolean).join(', ') || TEMAS[n.area].nome)}${n.avaliacoes?.total ? ` · ★ ${String(n.avaliacoes.media).replace('.', ',')} (${n.avaliacoes.total})` : ''}</span></div></div>
    ${n.bio && etapa === 0 ? `<p class="suave pequeno bio">${esc(n.bio)}${n.instagram ? ` · <a href="https://instagram.com/${esc(n.instagram)}" target="_blank" rel="noopener">@${esc(n.instagram)}</a>` : ''}</p>` : ''}
    ${etapa >= 0 ? `<ol class="etapas" aria-label="Etapas">${etapas.map((e, i) => `<li class="${i < etapa ? 'feita' : i === etapa ? 'atual' : ''}" ${i === etapa ? 'aria-current="step"' : ''}><span></span>${e}</li>`).join('')}</ol>` : ''}
  </header>`;
}

const rodape = () => `<footer class="pub-rodape">Agendamento por <a href="/inicio" class="logo-link" style="min-height:auto">${marca('master', 14)}</a></footer>`;

export async function telaAgendar(app, slug) {
  app.innerHTML = '<p class="carregando">Carregando…</p>';
  let n;
  try { n = await db.rpc('pagina_publica', { p_slug: slug }); } catch (e) { return erroTela(app, e.message); }
  if (!n) return erroTela(app, 'Este link de agendamento não existe ou não está ativo. Confira o endereço com quem te mandou.');
  aplicaTema(n.design || n.area);
  document.title = `Agendar · ${n.nome}`;
  const fuso = 'America/Sao_Paulo';
  const hj = hoje(fuso);
  const ultimo = somaDias(hj, n.dias_a_frente);
  const st = { servico: n.servicos[0] || null, pro: null, data: null, hora: null, mes: hj.slice(0, 7), horas: null, passo: 'horario', espera: null };
  const vista = new URLSearchParams(location.search).get('ver');
  if (vista && vista !== 'agendar') return telaPaginaExtra(app, n, vista);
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
      else if (!st.horas.length) horas = st.espera === 'ok' ? '<p class="caixa">Você está na lista de espera deste dia. Se vagar um horário, avisamos no seu WhatsApp.</p>'
        : `<p class="suave">Nenhum horário livre nesse dia. Escolha outro dia ou entre na lista de espera.</p>
        ${st.espera === 'form' ? `<form id="espera" class="form card" novalidate><b>Lista de espera de ${esc(dataLonga(st.data))}</b>
          <label class="campo"><span>Nome completo</span><input name="nome" autocomplete="name"></label>
          <label class="campo"><span>WhatsApp com DDD</span><input name="whatsapp" inputmode="tel" autocomplete="tel"></label>
          <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Entrar na lista</button></form>`
        : '<button type="button" class="btn sec" id="quer-espera">Entrar na lista de espera</button>'}`;
      else horas = `<div class="horas">${st.horas.map((h) => `<button type="button" class="hora${h === st.hora ? ' sel' : ''}" data-hora="${h}" aria-pressed="${h === st.hora}">${h}</button>`).join('')}</div>`;
    }
    return `<main class="pub">
      ${abasPagina(n, 'agendar')}
      <h1>Agende seu horário</h1>
      ${n.sinal_pct ? `<p class="suave pequeno">Para garantir o horário, ${esc(n.nome)} pede um sinal de ${n.sinal_pct}% por Pix depois do agendamento.</p>` : ''}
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
    $$('[data-dia]', app).forEach((b) => b.addEventListener('click', () => { st.data = b.dataset.dia; st.hora = null; st.espera = null; if (st.servico) buscaHoras(); else desenha(); }));
    $$('[data-hora]', app).forEach((b) => b.addEventListener('click', () => { st.hora = b.dataset.hora; desenha(); $('#continuar', app)?.focus(); }));
    ligaAbasPagina(app, n);
    $('#quer-espera', app)?.addEventListener('click', () => { st.espera = 'form'; desenha(); $('#espera input', app)?.focus(); });
    $('#espera', app)?.addEventListener('submit', async (ev) => {
      ev.preventDefault(); const f = ev.target; const er = f.querySelector('.erro');
      await ocupado(f.querySelector('[type=submit]'), async () => {
        try { await db.rpc('entrar_lista_espera', { p_slug: slug, p_servico: st.servico.id, p_data: st.data, p_nome: f.nome.value.trim(), p_whatsapp: f.whatsapp.value, p_profissional: st.pro }); st.espera = 'ok'; desenha(); }
        catch (e) { er.textContent = e.message; er.hidden = false; }
      });
    });
    $('#espera input[name=whatsapp]', app)?.addEventListener('input', (ev) => { ev.target.value = mascaraZap(ev.target.value); });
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
          history.pushState(null, '', caminho('/a/' + r.codigo));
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
  const n = a.negocio; aplicaTema(n.design || n.area);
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
  let outros = [];
  try { outros = await db.rpc('meus_horarios', { p_codigo: codigo }); } catch { /* opcional */ }
  const jaFoi = new Date(a.inicio) < new Date() || a.status === 'concluido';
  const cuidados = (a.cuidados ? a.cuidados.split('\n').map((x) => x.replace(/^[-•\s]+/, '').trim()).filter(Boolean) : CUIDADOS[n.area]) || [];
  const statusTxt = { marcado: 'Horário reservado', confirmado: 'Horário confirmado', concluido: 'Atendimento concluído', faltou: 'Horário perdido', cancelado: 'Horário cancelado' }[a.status];
  const titulo = aberto && !jaFoi ? `Tudo certo, ${esc(a.cliente)}` : jaFoi && aberto ? `Obrigado, ${esc(a.cliente)}` : esc(statusTxt);
  app.innerHTML = topo(n, -1) + `<main class="pub">
    <div class="ok-topo"><span class="ok-ico" aria-hidden="true">${aberto ? '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 17l5.5 5.5L24 11"/></svg>' : '!'}</span>
      <h1>${titulo}</h1>
      <p class="suave">${aberto && !jaFoi ? `Seu horário em ${esc(n.nome)} está reservado${a.remarcacoes ? ' (remarcado)' : ''}. Guarde este link: é por ele que você vê, remarca ou cancela o seu horário.` : jaFoi && aberto ? 'Siga os cuidados abaixo para um bom resultado.' : 'Se quiser, marque um novo horário pelo link.'}</p></div>
    <section class="card resumo" aria-label="Resumo">
      <div class="data-box"><span>${esc(dataCurta(data).split(',')[0])}</span><b>${data.slice(8)}</b><span>${MESES[Number(data.slice(5, 7)) - 1].slice(0, 3)}</span></div>
      <div><p class="r1">${hora} · ${esc(a.servico)}</p>${a.profissional && a.profissional !== 'Eu' ? `<p class="suave">com ${esc(a.profissional)}</p>` : ''}<p class="suave">${duracao(a.duracao_min)} · ${dinheiro(a.preco_centavos)}</p>
      ${n.endereco || n.bairro ? `<p class="suave">${esc([n.endereco, n.bairro, n.cidade].filter(Boolean).join(' · '))}</p>` : ''}</div>
    </section>
    ${a.projeto ? `<section class="card"><h2 class="h3">${esc(a.projeto.titulo)}</h2><p>Sessão ${a.projeto.sessao}${a.projeto.sessoes_previstas ? ' de ' + a.projeto.sessoes_previstas : ''}${a.projeto.valor_total_centavos ? ` · ${dinheiro(a.projeto.pago_centavos) === 'Grátis' ? 'R$ 0,00' : dinheiro(a.projeto.pago_centavos)} pago de ${dinheiro(a.projeto.valor_total_centavos)}` : ''}</p>
      ${a.projeto.valor_total_centavos ? `<i class="nivel"><em style="width:${Math.min(100, Math.round((a.projeto.pago_centavos / a.projeto.valor_total_centavos) * 100))}%"></em></i>` : ''}</section>` : ''}
    ${a.retoque ? '<p class="caixa">Este é o seu retoque grátis.</p>' : ''}
    ${a.tem_retoque ? `<section class="card"><h2 class="h3">Retoque grátis</h2><p class="suave">Este atendimento tem retoque sem custo. Marque quando chegar o prazo.</p><a class="btn largo" href="/r/${esc(a.codigo)}" data-link>Marcar meu retoque</a></section>` : ''}
    ${aberto && !jaFoi && a.sinal_status === 'pendente' && a.pix_auto ? `<section class="card pix" aria-labelledby="pix-t"><h2 class="h3" id="pix-t">Pague o sinal de ${dinheiro(a.sinal_centavos)} por Pix</h2>
      <p class="suave pequeno">O sinal garante o seu horário e é descontado do valor final. A confirmação aparece aqui sozinha assim que o Pix cair.${a.sinal_prazo_min ? ` Se não for pago em ${a.sinal_prazo_min >= 60 ? a.sinal_prazo_min / 60 + (a.sinal_prazo_min === 60 ? ' hora' : ' horas') : a.sinal_prazo_min + ' minutos'} depois de agendar, o horário é liberado.` : ''}</p>
      <div id="pix-auto"><button type="button" class="btn largo" id="gerar-pix">Gerar Pix</button></div></section>`
    : aberto && !jaFoi && a.sinal_status === 'pendente' && a.pix ? `<section class="card pix" aria-labelledby="pix-t"><h2 class="h3" id="pix-t">Pague o sinal de ${dinheiro(a.sinal_centavos)} por Pix</h2>
      <p class="suave pequeno">O sinal garante o seu horário e é descontado do valor final. ${esc(n.nome)} confirma o pagamento e o aviso aparece aqui.</p>
      <div class="qr" id="qr" aria-label="QR Code do Pix"></div>
      <button type="button" class="btn largo" id="copiar-pix">Copiar código Pix (copia e cola)</button></section>` : ''}
    ${aberto && !jaFoi ? `<section class="card"><h2 class="h3">Antes do seu horário</h2>
      <p class="item ok"><span aria-hidden="true">✓</span>Cadastro feito</p>
      <p class="item ok"><span aria-hidden="true">✓</span>Ficha de anamnese assinada</p>
      ${a.sinal_status ? `<p class="item ${a.sinal_status !== 'pendente' ? 'ok' : ''}"><span aria-hidden="true">${a.sinal_status !== 'pendente' ? '✓' : '○'}</span>${a.sinal_status === 'pendente' ? 'Sinal por Pix: aguardando' : 'Sinal confirmado'}</p>` : ''}
      <p class="item ${a.confirmado_cliente ? 'ok' : ''}"><span aria-hidden="true">${a.confirmado_cliente ? '✓' : '○'}</span>${a.confirmado_cliente ? 'Presença confirmada' : 'Confirme que você vai'}
        ${a.confirmado_cliente ? '' : '<button type="button" class="btn-link" id="confirmar-presenca">Confirmo que vou</button>'}</p></section>` : ''}
    ${(a.status === 'concluido' || (jaFoi && aberto)) && !a.avaliado ? `<form class="card form" id="avaliar" novalidate style="margin-top:0"><h2 class="h3">Como foi o seu atendimento?</h2>
      <fieldset class="estrelas"><legend class="sr">Nota de 1 a 5</legend>${[1, 2, 3, 4, 5].map((i) => `<label><input type="radio" name="nota" value="${i}"><span aria-hidden="true">★</span><i class="sr">${i} ${i === 1 ? 'estrela' : 'estrelas'}</i></label>`).join('')}</fieldset>
      <label class="campo"><span>Comentário (opcional)</span><textarea name="comentario" rows="3" maxlength="500"></textarea></label>
      <p class="erro" role="alert" hidden></p><button class="btn" type="submit">Enviar avaliação</button></form>` : ''}
    ${a.avaliado ? '<p class="caixa">Obrigado pela sua avaliação!</p>' : ''}
    ${jaFoi && a.status !== 'cancelado' && a.status !== 'faltou' && cuidados.length ? `<section class="card"><h2 class="h3">Cuidados depois do atendimento</h2>
      ${cuidados.map((c) => `<p class="item"><span aria-hidden="true">•</span>${esc(c)}</p>`).join('')}
      <form id="duvida" class="form" novalidate style="margin-top:10px"><label class="campo"><span>Ficou com dúvida sobre os cuidados?</span><input name="pergunta" maxlength="300" placeholder="Ex.: posso ir à academia amanhã?"></label>
      <button class="btn sec" type="submit">Perguntar</button><div id="resposta" aria-live="polite"></div></form></section>` : ''}
    <div class="acoes">
      ${aberto && !jaFoi ? '<button type="button" class="btn largo" id="ics">Salvar na agenda do celular</button>' : ''}
      ${aberto && !jaFoi && a.pode_mudar ? '<div class="duas"><button type="button" class="btn sec" id="remarcar">Remarcar</button><button type="button" class="btn sec" id="cancelar">Cancelar horário</button></div>' : ''}
      ${aberto && !jaFoi && !a.pode_mudar ? `<p class="suave pequeno">Para remarcar ou cancelar com menos de ${a.limite_remarcar_horas} horas de antecedência, fale com ${esc(n.nome)} pelo WhatsApp.</p>` : ''}
      ${!aberto || jaFoi ? `<a class="btn largo" href="/e/${esc(n.slug)}" data-link>Marcar novo horário</a>` : ''}
      ${n.whatsapp ? `<a class="btn sec largo" href="${linkZap(n.whatsapp, `Oi! Agendei ${a.servico} para ${dataCurta(data)} às ${hora} pelo link.`)}" target="_blank" rel="noopener">Falar no WhatsApp</a>` : ''}
      <button type="button" class="btn-link" id="copiar">Copiar o link deste horário</button>
    </div>
    ${outros.length ? `<section class="card outros"><h2 class="h3">Seus outros horários em ${esc(n.nome)}</h2>
      ${outros.map((o) => { const x = noFuso(o.inicio, n.fuso); return `<a class="item" href="/a/${o.codigo}" data-link><span aria-hidden="true">${o.status === 'cancelado' ? '✕' : '›'}</span>${esc(dataCurta(x.data))} · ${x.hora} · ${esc(o.servico)}${o.status === 'cancelado' ? ' (cancelado)' : ''}</a>`; }).join('')}
    </section>` : ''}
  </main>` + rodape();
  if (aberto && !jaFoi && !sessionStorage.getItem('tez.festa.' + a.codigo)) { sessionStorage.setItem('tez.festa.' + a.codigo, '1'); comemora($('.ok-ico', app)); }
  $('#ics', app)?.addEventListener('click', ics);
  if (a.pix && a.sinal_status === 'pendente') {
    const codigoPix = brCode({ ...a.pix, valorCentavos: a.sinal_centavos, txid: 'TEZ' + a.codigo.slice(0, 12) });
    qrSvg(codigoPix).then((svg) => { const q = $('#qr', app); if (!q) return; if (svg) q.innerHTML = svg; else { q.classList.add('sem'); q.innerHTML = '<p class="suave pequeno">Use o código abaixo no app do seu banco, em Pix → Copia e cola.</p>'; } });
    $('#copiar-pix', app)?.addEventListener('click', () => copiar(codigoPix));
  }
  $('#gerar-pix', app)?.addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
    const box = $('#pix-auto', app);
    try {
      const r = await db.funcao('pix-mp', { codigo: a.codigo });
      box.innerHTML = `${r.qr_base64 ? `<img class="qr-img" src="data:image/png;base64,${r.qr_base64}" alt="QR Code do Pix">` : ''}<button type="button" class="btn largo" id="copiar-pix2">Copiar código Pix (copia e cola)</button>
        <p class="suave pequeno" aria-live="polite" id="pix-st">Esperando o pagamento…</p>`;
      $('#copiar-pix2', app).addEventListener('click', () => copiar(r.qr_code));
      let voltas = 0;
      const t = setInterval(async () => {
        if (!document.body.contains(box) || ++voltas > 120) return clearInterval(t);
        try { const x = await db.rpc('ver_agendamento', { p_codigo: a.codigo }); if (x.sinal_status !== 'pendente' || x.status === 'cancelado') { clearInterval(t); telaAgendamento(app, a.codigo); } } catch { /* tenta de novo */ }
      }, 5000);
    } catch (e) { box.insertAdjacentHTML('beforeend', `<p class="erro">${esc(e.message)}</p>`); }
  }));
  $('#duvida', app)?.addEventListener('submit', async (ev) => {
    ev.preventDefault(); const f = ev.target; const out = $('#resposta', app);
    if (f.pergunta.value.trim().length < 5) return;
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try { const r = await db.funcao('ia', { modo: 'cuidados', codigo: a.codigo, pergunta: f.pergunta.value.trim() });
        out.innerHTML = `<p class="caixa">${esc(r.resposta)}</p><p class="suave pequeno">Resposta automática com base nos cuidados de ${esc(n.nome)}. Se sentir dor forte, inchaço, pus ou febre, fale com ${esc(TEXTOS[n.area].equipe)} e procure um médico.</p>`; }
      catch (e) { out.innerHTML = `<p class="erro">${esc(e.message)}</p>`; }
    });
  });
  $('#confirmar-presenca', app)?.addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
    try { await db.rpc('confirmar_presenca', { p_codigo: a.codigo }); telaAgendamento(app, a.codigo); } catch (e) { alert(e.message); }
  }));
  $('#avaliar', app)?.addEventListener('submit', async (ev) => {
    ev.preventDefault(); const f = ev.target; const er = f.querySelector('.erro');
    const nota = f.querySelector('input[name=nota]:checked');
    if (!nota) { er.textContent = 'Escolha de 1 a 5 estrelas.'; er.hidden = false; return; }
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try { await db.rpc('avaliar', { p_codigo: a.codigo, p_nota: Number(nota.value), p_comentario: f.comentario.value }); telaAgendamento(app, a.codigo); }
      catch (e) { er.textContent = e.message; er.hidden = false; }
    });
  });
  $('#remarcar', app)?.addEventListener('click', () => telaRemarcar(app, a));
  $('#cancelar', app)?.addEventListener('click', (ev) => {
    if (!confirm(`Cancelar ${a.servico} em ${dataCurta(data)} às ${hora}?`)) return;
    ocupado(ev.currentTarget, async () => {
      try { await db.rpc('cancelar', { p_codigo: a.codigo }); telaAgendamento(app, a.codigo); }
      catch (e) { alert(e.message); }
    });
  });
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

// Remarcar: mesmo serviço, escolhe outro dia e hora (de preferência com o mesmo profissional)
async function telaRemarcar(app, a) {
  const n = a.negocio;
  let pag;
  try { pag = await db.rpc('pagina_publica', { p_slug: n.slug }); } catch (e) { return alert(e.message); }
  if (!pag) return alert('O link deste negócio não está ativo. Fale com ele pelo WhatsApp.');
  const pros = pag.profissionais.filter((p) => p.servicos.includes(a.servico_id));
  const st = { pro: pros.some((p) => p.id === a.profissional_id) ? a.profissional_id : null, data: null, hora: null, horas: null };
  const hj = hoje(n.fuso);
  const dias = () => {
    const abertos = new Set((st.pro ? pros.filter((p) => p.id === st.pro) : pros).flatMap((p) => p.dias));
    const out = [];
    for (let i = 0; out.length < 21 && i <= pag.dias_a_frente; i++) { const d = somaDias(hj, i); if (abertos.has(diaSemana(d))) out.push(d); }
    return out;
  };
  const desenha = () => {
    const lista = dias();
    app.innerHTML = topo(n, -1) + `<main class="pub">
      <button type="button" class="voltar" id="voltar">‹ Voltar</button>
      <h1>Remarcar horário</h1>
      <p class="suave">${esc(a.servico)}. Escolha o novo dia e a nova hora.</p>
      ${pros.length > 1 ? `<fieldset class="servicos pros"><legend>Com quem?</legend>
        ${pros.map((p) => `<label class="servico${st.pro === p.id ? ' sel' : ''}"><input type="radio" name="pro" value="${p.id}" ${st.pro === p.id ? 'checked' : ''}><span class="radio"></span><span class="s-nome"><b><i class="bolinha" style="background:${esc(p.cor)}"></i>${esc(p.nome)}</b></span></label>`).join('')}
        <label class="servico${!st.pro ? ' sel' : ''}"><input type="radio" name="pro" value="" ${!st.pro ? 'checked' : ''}><span class="radio"></span><span class="s-nome"><b>Qualquer profissional</b></span></label></fieldset>` : ''}
      <h2 class="h3" style="margin-top:18px">Dia</h2>
      <div class="dias-lista">${lista.map((d) => `<button type="button" class="dia-chip${d === st.data ? ' sel' : ''}" data-dia="${d}" aria-pressed="${d === st.data}">${esc(dataCurta(d))}</button>`).join('') || '<p class="suave">Nenhum dia aberto nas próximas semanas.</p>'}</div>
      ${st.data ? `<section aria-live="polite"><h2 class="h3">Horários em ${esc(dataLonga(st.data))}</h2>
        ${st.horas === null ? '<p class="suave">Procurando horários livres…</p>' : st.horas.length ? `<div class="horas">${st.horas.map((h) => `<button type="button" class="hora${h === st.hora ? ' sel' : ''}" data-hora="${h}" aria-pressed="${h === st.hora}">${h}</button>`).join('')}</div>` : '<p class="suave">Nenhum horário livre nesse dia. Escolha outro dia.</p>'}</section>` : ''}
      <p class="erro" id="erro" role="alert" hidden></p>
    </main>
    <div class="barra"><div><b>${esc(a.servico)}</b><span>${st.data && st.hora ? esc(dataCurta(st.data)) + ' · ' + st.hora : 'Escolha o dia e o horário'}</span></div>
      <button type="button" class="btn" id="confirmar" ${st.data && st.hora ? '' : 'disabled'}>Confirmar</button></div>`;
    $('#voltar', app).addEventListener('click', () => telaAgendamento(app, a.codigo));
    $$('input[name=pro]', app).forEach((r) => r.addEventListener('change', () => { st.pro = r.value || null; st.hora = null; if (st.data && !dias().includes(st.data)) st.data = null; st.data ? busca() : desenha(); }));
    $$('[data-dia]', app).forEach((b) => b.addEventListener('click', () => { st.data = b.dataset.dia; st.hora = null; busca(); }));
    $$('[data-hora]', app).forEach((b) => b.addEventListener('click', () => { st.hora = b.dataset.hora; desenha(); }));
    $('#confirmar', app).addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
      try {
        await db.rpc('remarcar', { p_codigo: a.codigo, p_data: st.data, p_hora: st.hora, p_profissional: st.pro });
        scrollTo(0, 0); telaAgendamento(app, a.codigo);
      } catch (e) { const er = $('#erro', app); er.textContent = e.message; er.hidden = false; if (/ocupado/.test(e.message)) { st.hora = null; busca(); } }
    }));
  };
  const busca = async () => {
    st.horas = null; desenha();
    const pedido = st.data + st.pro; st._p = pedido;
    try {
      const r = await db.rpc('horarios_livres', { p_slug: n.slug, p_servico: a.servico_id, p_data: st.data, p_profissional: st.pro });
      if (st._p !== pedido) return;
      st.horas = (r || []).map((x) => (typeof x === 'string' ? x : x.horarios_livres));
    } catch { st.horas = []; }
    desenha();
  };
  desenha();
}

// ---------------- Página do negócio: trabalhos, avaliações e orçamento ----------------
function abasPagina(n, atual) {
  const abas = [['agendar', 'Agendar'], n.flash?.length ? ['flash', 'Flash day'] : null, n.portfolio?.length ? ['trabalhos', 'Trabalhos'] : null, n.avaliacoes?.total ? ['avaliacoes', 'Avaliações'] : null, ['orcamento', 'Pedir orçamento']].filter(Boolean);
  return `<nav class="filtros pub-abas" aria-label="Seções da página">${abas.map(([k, t]) => `<a href="/e/${esc(n.slug)}${k === 'agendar' ? '' : '?ver=' + k}" data-link ${k === atual ? 'aria-current="true"' : ''}>${t}</a>`).join('')}</nav>`;
}
function ligaAbasPagina() { /* os links usam data-link e o roteador cuida */ }

async function telaPaginaExtra(app, n, vista) {
  document.title = `${n.nome} · ${{ trabalhos: 'Trabalhos', avaliacoes: 'Avaliações', orcamento: 'Orçamento', flash: 'Flash day' }[vista] || ''}`;
  if (vista === 'flash') return telaFlashPub(app, n);
  if (vista === 'trabalhos') {
    const estilos = [...new Set(n.portfolio.map((f) => f.estilo).filter(Boolean))];
    const desenha = (filtro) => {
      app.innerHTML = topo(n, -1) + `<main class="pub">${abasPagina(n, 'trabalhos')}<h1>Trabalhos</h1>
        ${estilos.length > 1 ? `<div class="filtros">${['', ...estilos].map((e) => `<button type="button" class="filtro-b" data-estilo="${esc(e)}" aria-pressed="${e === filtro}">${esc(e || 'Todos')}</button>`).join('')}</div>` : ''}
        <div class="galeria">${n.portfolio.filter((f) => !filtro || f.estilo === filtro).map((f) => `<figure><img src="${arquivos.publico('portfolio', f.caminho)}" alt="${esc(f.legenda || f.estilo || 'Trabalho de ' + n.nome)}" loading="lazy">
          ${f.legenda || f.profissional || f.estilo ? `<figcaption>${esc([f.estilo, f.profissional].filter(Boolean).join(' · '))}${f.legenda ? `<br>${esc(f.legenda)}` : ''}</figcaption>` : ''}</figure>`).join('')}</div>
        <a class="btn largo" href="/e/${esc(n.slug)}" data-link>Agendar horário</a></main>` + rodape();
      $$('[data-estilo]', app).forEach((b) => b.addEventListener('click', () => desenha(b.dataset.estilo)));
    };
    return desenha('');
  }
  if (vista === 'avaliacoes') {
    const av = n.avaliacoes;
    app.innerHTML = topo(n, -1) + `<main class="pub">${abasPagina(n, 'avaliacoes')}<h1>Avaliações</h1>
      <p class="nota-grande">★ ${String(av.media).replace('.', ',')} <span class="suave">de 5 · ${av.total} ${av.total === 1 ? 'avaliação' : 'avaliações'}</span></p>
      ${av.ultimas.map((v) => `<article class="card"><p class="estrelas-txt" aria-label="${v.nota} de 5">${'★'.repeat(v.nota)}${'☆'.repeat(5 - v.nota)}</p><p>${esc(v.comentario)}</p>
        <p class="suave pequeno">${esc(v.nome)}${v.profissional && v.profissional !== 'Eu' ? ' · atendido por ' + esc(v.profissional) : ''} · ${new Date(v.criado_em).toLocaleDateString('pt-BR')}</p></article>`).join('')}
      <a class="btn largo" href="/e/${esc(n.slug)}" data-link>Agendar horário</a></main>` + rodape();
    return;
  }
  // pedir orçamento
  const fotos = [];
  app.innerHTML = topo(n, -1) + `<main class="pub">${abasPagina(n, 'orcamento')}<h1>Pedir orçamento</h1>
    <p class="suave">Conte o que você quer. ${esc(n.nome)} responde com o valor e o tempo, e você recebe o aviso no WhatsApp.</p>
    <form id="orc" class="form" novalidate>
      <label class="campo"><span>Nome completo</span><input name="nome" autocomplete="name" maxlength="80"></label>
      <label class="campo"><span>WhatsApp com DDD</span><input name="whatsapp" inputmode="tel" autocomplete="tel"></label>
      ${n.profissionais.length > 1 ? `<label class="campo"><span>Com quem? (opcional)</span><select name="pro"><option value="">Tanto faz</option>${n.profissionais.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select></label>` : ''}
      <label class="campo"><span>O que você quer fazer</span><textarea name="descricao" rows="4" maxlength="1000" placeholder="${n.area === 'tatuagem' ? 'Ex.: rosa em fineline, só traço, sem sombra' : 'Descreva o que você procura'}"></textarea></label>
      <div class="duas"><label class="campo"><span>${n.area === 'clinica' ? 'Região' : 'Local do corpo'}</span><input name="local" maxlength="60" placeholder="Ex.: antebraço"></label>
      <label class="campo"><span>Tamanho</span><input name="tamanho" maxlength="30" placeholder="Ex.: 10 cm"></label></div>
      <label class="campo"><span>Fotos de referência (até 3)</span><input name="fotos" type="file" accept="image/*" multiple></label>
      <div class="miniaturas" id="mini"></div>
      <p class="erro" id="erro" role="alert" hidden></p>
      <button class="btn largo" type="submit">Enviar pedido</button>
    </form></main>` + rodape();
  const f = $('#orc', app); const erro = $('#erro', app);
  const falha = (m, el) => { erro.textContent = m; erro.hidden = false; el?.focus(); };
  f.whatsapp.addEventListener('input', () => { f.whatsapp.value = mascaraZap(f.whatsapp.value); });
  f.fotos.addEventListener('change', async () => {
    for (const arq of [...f.fotos.files].slice(0, 3 - fotos.length)) {
      try { fotos.push(await reduzFoto(arq, 1400)); } catch (e) { falha(e.message); }
    }
    f.fotos.value = '';
    $('#mini', app).innerHTML = fotos.map((b, i) => `<span><img src="${URL.createObjectURL(b)}" alt="Referência ${i + 1}"><button type="button" class="ico" data-tira="${i}" aria-label="Tirar foto ${i + 1}">✕</button></span>`).join('');
    $$('[data-tira]', app).forEach((b) => b.addEventListener('click', () => { fotos.splice(Number(b.dataset.tira), 1); f.fotos.dispatchEvent(new Event('change')); }));
  });
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault(); erro.hidden = true;
    if (f.nome.value.trim().length < 3) return falha('Escreva o seu nome completo.', f.nome);
    if (!/^\d{10,11}$/.test(f.whatsapp.value.replace(/\D/g, ''))) return falha('Confira o WhatsApp: DDD e número.', f.whatsapp);
    if (f.descricao.value.trim().length < 10) return falha('Conte um pouco mais sobre o que você quer.', f.descricao);
    await ocupado(f.querySelector('[type=submit]'), async () => {
      try {
        const caminhos = [];
        for (const b of fotos) caminhos.push(await arquivos.enviar('referencias', `${n.id}/${crypto.randomUUID()}.jpg`, b));
        const r = await db.rpc('pedir_orcamento', { p_slug: n.slug, p_nome: f.nome.value.trim(), p_whatsapp: f.whatsapp.value, p_descricao: f.descricao.value.trim(),
          p_local: f.local.value, p_tamanho: f.tamanho.value, p_fotos: caminhos, p_profissional: f.pro?.value || null });
        history.pushState(null, '', caminho('/o/' + r.codigo)); telaOrcamento(app, r.codigo);
      } catch (e) { falha(e.message); }
    });
  });
}

export async function telaOrcamento(app, codigo) {
  app.innerHTML = '<p class="carregando">Carregando…</p>';
  let o;
  try { o = await db.rpc('ver_orcamento', { p_codigo: codigo }); } catch (e) { return erroTela(app, e.message); }
  if (!o) return erroTela(app, 'Não encontramos esse pedido de orçamento. Confira o link.');
  const n = o.negocio; aplicaTema(n.design || n.area); document.title = `Orçamento · ${n.nome}`;
  const resp = o.status !== 'novo';
  app.innerHTML = `<main class="pub"><div class="ok-topo"><span class="ok-ico" aria-hidden="true">${resp ? '✓' : '…'}</span>
    <h1>${resp ? `Seu orçamento chegou, ${esc(o.cliente)}` : `Pedido enviado, ${esc(o.cliente)}`}</h1>
    <p class="suave">${resp ? `${esc(n.nome)} respondeu o seu pedido.` : `${esc(n.nome)} vai responder pelo WhatsApp. Guarde este link para ver a resposta aqui também.`}</p></div>
    <section class="card"><h2 class="h3">O que você pediu</h2><p>${esc(o.descricao)}</p></section>
    ${resp ? `<section class="card"><h2 class="h3">Resposta${o.profissional ? ' de ' + esc(o.profissional) : ''}</h2>
      ${o.valor_centavos != null ? `<p class="numero-grande">${dinheiro(o.valor_centavos)}</p>` : ''}${o.sessoes ? `<p class="suave">${o.sessoes} ${o.sessoes === 1 ? 'sessão' : 'sessões'}</p>` : ''}
      ${o.resposta ? `<p>${esc(o.resposta)}</p>` : ''}</section>` : ''}
    <div class="acoes">${resp ? `<a class="btn largo" href="/e/${esc(n.slug)}" data-link>Agendar horário</a>` : ''}
      ${n.whatsapp ? `<a class="btn sec largo" href="${linkZap(n.whatsapp, 'Oi! Sobre o meu pedido de orçamento: ' + location.href)}" target="_blank" rel="noopener">Falar no WhatsApp</a>` : ''}</div>
  </main>` + rodape();
}

// ---------------- Vitrine de parceiros ----------------
export async function telaVitrine(app, params) {
  aplicaTema('master'); document.title = 'Vitrine Tez Agência';
  const area = TEMAS[params.get('area')] ? params.get('area') : ''; const cidade = params.get('cidade') || '';
  app.innerHTML = '<p class="carregando">Carregando…</p>';
  let lista = [];
  let aberta = false;
  try { aberta = await db.rpc('vitrine_aberta'); } catch { /* fechada */ }
  if (!aberta) {
    app.innerHTML = `<main class="pub vazio"><a href="/" class="logo-link">${marca('master', 22)}</a><h1>Vitrine em breve</h1><p class="suave">Aqui você vai encontrar estúdios e clínicas parceiros da Tez Agência para agendar online. Estamos reunindo os primeiros parceiros.</p><a class="btn" href="/inicio">Conhecer a Tez Agência</a></main>`;
    return;
  }
  try { lista = await db.rpc('vitrine', { p_area: area || null, p_cidade: cidade || null }); } catch (e) { return erroTela(app, e.message); }
  const url = (extra) => '/vitrine?' + new URLSearchParams({ ...(area ? { area } : {}), ...(cidade ? { cidade } : {}), ...extra });
  app.innerHTML = `<main class="pub vitrine"><a href="/" class="logo-link">${marca('master', 22)}</a>
    <h1>Encontre onde agendar</h1><p class="suave">Estúdios e clínicas Parceiros da Tez Agência, com agenda online e ficha no celular.</p>
    <nav class="filtros">${[['', 'Todas'], ['clinica', 'Estética'], ['micro', 'Micropigmentação'], ['tatuagem', 'Tatuagem'], ['piercing', 'Piercing']].map(([k, t]) => `<a href="${url({ area: k })}" data-link ${k === area ? 'aria-current="true"' : ''}>${t}</a>`).join('')}</nav>
    <form id="busca-cidade" class="busca"><label class="sr" for="cid">Cidade</label><input id="cid" type="search" value="${esc(cidade)}" placeholder="Buscar por cidade"></form>
    ${lista.length ? `<div class="vit-lista">${lista.map((v) => `<a class="vit" href="/e/${esc(v.slug)}" data-link>
      ${v.foto ? `<img src="${arquivos.publico('portfolio', v.foto)}" alt="" loading="lazy">` : `<span class="vit-sem">${esc(v.nome.slice(0, 1))}</span>`}
      <div><b>${esc(v.nome)}</b><span class="suave pequeno">${esc(TEMAS[v.area].nome)} · ${esc([v.bairro, v.cidade].filter(Boolean).join(', '))}</span>
      ${v.total ? `<span class="pequeno">★ ${String(v.media).replace('.', ',')} (${v.total})</span>` : ''}${v.bio ? `<span class="suave pequeno">${esc(v.bio.slice(0, 90))}</span>` : ''}</div></a>`).join('')}</div>`
      : '<p class="caixa">Ainda não há Parceiros com esses filtros.</p>'}
  </main>`;
  $('#busca-cidade', app).addEventListener('submit', (ev) => { ev.preventDefault(); history.pushState(null, '', caminho(url({ cidade: $('#cid', app).value.trim() }))); window.dispatchEvent(new Event('popstate')); });
}

// ---------------- Flash day: escolhe o desenho, o horário e faz o cadastro ----------------
const camposCadastro = (n) => `
  <label class="campo"><span>Nome completo</span><input name="nome" autocomplete="name" required minlength="3" maxlength="80"></label>
  <label class="campo"><span>WhatsApp com DDD</span><input name="whatsapp" inputmode="tel" autocomplete="tel" required placeholder="(11) 91234-5678"></label>
  <label class="campo"><span>E-mail (opcional)</span><input name="email" type="email" autocomplete="email" maxlength="120"></label>
  <label class="campo"><span>Data de nascimento</span><input name="nascimento" inputmode="numeric" autocomplete="bday" placeholder="dd/mm/aaaa" required><small>O agendamento pelo link é só para maiores de 18 anos.</small></label>
  <label class="check"><input type="checkbox" name="aceite" required><span>Li e aceito os <a href="/termos" target="_blank">termos de uso</a> e a <a href="/privacidade" target="_blank">política de privacidade</a>.</span></label>`;
function leCadastro(f, falha) {
  const nasc = lerData(f.nascimento.value);
  if (f.nome.value.trim().length < 3) return falha('Escreva o seu nome completo.', f.nome);
  if (!/^\d{10,11}$/.test(f.whatsapp.value.replace(/\D/g, ''))) return falha('Confira o WhatsApp: DDD e número.', f.whatsapp);
  if (f.email.value && !f.email.checkValidity()) return falha('Confira o e-mail ou deixe em branco.', f.email);
  if (!nasc) return falha('Escreva a data de nascimento como dd/mm/aaaa.', f.nascimento);
  if (!f.aceite.checked) return falha('Para agendar, aceite os termos de uso e a política de privacidade.', f.aceite);
  sessionStorage.setItem('tez.cad', JSON.stringify({ nome: f.nome.value, whatsapp: f.whatsapp.value, email: f.email.value, nascimento: f.nascimento.value }));
  return { p_nome: f.nome.value.trim(), p_whatsapp: f.whatsapp.value, p_email: f.email.value.trim() || null, p_nascimento: nasc, p_aceite: true };
}
function ligaCampos(f) {
  const salvo = JSON.parse(sessionStorage.getItem('tez.cad') || 'null');
  if (salvo) for (const k of ['nome', 'whatsapp', 'email', 'nascimento']) if (salvo[k]) f[k].value = salvo[k];
  f.whatsapp.addEventListener('input', () => { f.whatsapp.value = mascaraZap(f.whatsapp.value); });
  f.nascimento.addEventListener('input', () => { f.nascimento.value = mascaraData(f.nascimento.value); });
}

function telaFlashPub(app, n) {
  const st = { desenho: null, evento: null, hora: null, horas: null, passo: 'escolha' };
  const desenha = () => {
    if (st.passo === 'cadastro') {
      app.innerHTML = topo(n, 1) + `<main class="pub"><button type="button" class="voltar" id="voltar">‹ Trocar horário</button>
        <h1>Seus dados</h1><p class="suave">${esc(st.desenho.titulo)} · ${esc(dataLonga(st.evento.data))} às ${st.hora} · ${dinheiro(st.desenho.preco_centavos)}</p>
        <form id="cad" class="form" novalidate>${camposCadastro(n)}<p class="erro" id="erro" role="alert" hidden></p><button class="btn largo" type="submit">Agendar e ir para a ficha</button></form></main>` + rodape();
      const f = $('#cad', app); ligaCampos(f);
      $('#voltar', app).addEventListener('click', () => { st.passo = 'escolha'; desenha(); });
      f.addEventListener('submit', async (ev) => {
        ev.preventDefault(); const erro = $('#erro', app); erro.hidden = true;
        const falha = (m, el) => { erro.textContent = m; erro.hidden = false; el?.focus?.(); };
        const dados = leCadastro(f, falha); if (!dados) return;
        await ocupado(f.querySelector('[type=submit]'), async () => {
          try {
            const r = await db.rpc('agendar_flash', { p_slug: n.slug, p_flash: st.desenho.id, p_hora: st.hora, ...dados, p_profissional: null });
            history.pushState(null, '', caminho('/a/' + r.codigo)); telaAgendamento(app, r.codigo);
          } catch (e) {
            if (/ocupado|escolhido|disponível/.test(e.message)) { st.passo = 'escolha'; st.hora = null; aviso(e.message, 'erro'); return buscar(); }
            falha(e.message);
          }
        });
      });
      return;
    }
    app.innerHTML = topo(n, 0) + `<main class="pub">${abasPagina(n, 'flash')}
      ${n.flash.map((e) => `<section><h1>${esc(e.titulo)}</h1><p class="suave">${esc(dataLonga(e.data))}${e.descricao ? ' · ' + esc(e.descricao) : ''}</p>
        <div class="galeria flash">${e.desenhos.map((x) => `<button type="button" class="flash-item${st.desenho?.id === x.id ? ' sel' : ''}" data-flash="${x.id}" ${x.esgotado ? 'disabled' : ''} aria-pressed="${st.desenho?.id === x.id}">
          ${x.caminho ? `<img src="${arquivos.publico('portfolio', x.caminho)}" alt="" loading="lazy">` : '<span class="sem-foto">⚡</span>'}
          <b>${esc(x.titulo)}</b><span>${x.esgotado ? 'Já escolhido' : `${dinheiro(x.preco_centavos)} · ${duracao(x.duracao_min)}`}</span></button>`).join('') || '<p class="suave">Os desenhos ainda vão ser publicados.</p>'}</div></section>`).join('')}
      ${st.desenho ? `<section aria-live="polite"><h2 class="h3">Horários para ${esc(st.desenho.titulo)}</h2>
        ${st.horas === null ? '<p class="suave">Procurando horários livres…</p>' : st.horas.length ? `<div class="horas">${st.horas.map((h) => `<button type="button" class="hora${h === st.hora ? ' sel' : ''}" data-hora="${h}" aria-pressed="${h === st.hora}">${h}</button>`).join('')}</div>` : '<p class="suave">Não sobrou horário para este desenho. Escolha outro ou fale pelo WhatsApp.</p>'}</section>` : ''}
    </main>
    <div class="barra"><div><b>${st.desenho ? esc(st.desenho.titulo) : 'Escolha um desenho'}</b><span>${st.hora ? esc(dataCurta(st.evento.data)) + ' · ' + st.hora : 'Escolha o horário'}</span></div>
      <button type="button" class="btn" id="continuar" ${st.desenho && st.hora ? '' : 'disabled'}>Continuar</button></div>` + rodape();
    $$('[data-flash]', app).forEach((b) => b.addEventListener('click', () => {
      for (const e of n.flash) { const x = e.desenhos.find((y) => y.id === b.dataset.flash); if (x) { st.desenho = x; st.evento = e; } }
      st.hora = null; buscar();
    }));
    $$('[data-hora]', app).forEach((b) => b.addEventListener('click', () => { st.hora = b.dataset.hora; desenha(); $('#continuar', app)?.focus(); }));
    $('#continuar', app)?.addEventListener('click', () => { st.passo = 'cadastro'; desenha(); scrollTo(0, 0); });
  };
  const buscar = async () => {
    st.horas = null; desenha();
    try { const r = await db.rpc('horarios_flash', { p_slug: n.slug, p_flash: st.desenho.id, p_profissional: null }); st.horas = (r || []).map((x) => (typeof x === 'string' ? x : x.horarios_flash)); }
    catch { st.horas = []; }
    desenha();
  };
  desenha();
}

// ---------------- Retoque grátis: link /r/código ----------------
export async function telaRetoque(app, codigo) {
  app.innerHTML = '<p class="carregando">Carregando…</p>';
  let r, pag;
  try { r = await db.rpc('ver_retoque', { p_codigo: codigo }); } catch (e) { return erroTela(app, e.message); }
  if (!r || r.erro) return erroTela(app, r?.erro || 'Link de retoque não encontrado.');
  const n = r.negocio; aplicaTema(n.design || n.area); document.title = `Retoque · ${n.nome}`;
  if (r.ja) { history.replaceState(null, '', caminho('/a/' + r.ja)); return telaAgendamento(app, r.ja); }
  try { pag = await db.rpc('pagina_publica', { p_slug: n.slug }); } catch { pag = null; }
  const pros = (pag?.profissionais || []).filter((p) => p.servicos.includes(r.servico.id));
  const pro = r.profissional && pros.some((p) => p.id === r.profissional.id) ? r.profissional.id : null;
  const abertos = new Set((pro ? pros.filter((p) => p.id === pro) : pros).flatMap((p) => p.dias));
  const hj = hoje(); const ini = r.desde > hj ? r.desde : hj; const fim = [r.ate, somaDias(hj, n.dias_a_frente)].sort()[0];
  const dias = []; for (let d = ini; d <= fim && dias.length < 30; d = somaDias(d, 1)) if (abertos.has(diaSemana(d))) dias.push(d);
  const st = { data: null, hora: null, horas: null };
  const desenha = () => {
    app.innerHTML = `<main class="pub"><div class="ok-topo"><span class="ok-ico" aria-hidden="true"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 17l5.5 5.5L24 11"/></svg></span><h1>Seu retoque grátis, ${esc(r.cliente)}</h1>
      <p class="suave">${esc(r.servico.nome)} em ${esc(n.nome)}${r.profissional ? ' com ' + esc(r.profissional.nome) : ''}. Sem custo, até ${esc(dataCurta(r.ate))}.</p></div>
      ${r.desde > hj ? `<p class="caixa">O ideal é fazer a partir de ${esc(dataCurta(r.desde))}, quando a pele já cicatrizou.</p>` : ''}
      <h2 class="h3">Dia</h2><div class="dias-lista">${dias.map((d) => `<button type="button" class="dia-chip${d === st.data ? ' sel' : ''}" data-dia="${d}" aria-pressed="${d === st.data}">${esc(dataCurta(d))}</button>`).join('') || `<p class="suave">Nenhum dia aberto no prazo. Fale com ${esc(n.nome)} pelo WhatsApp.</p>`}</div>
      ${st.data ? `<section aria-live="polite"><h2 class="h3">Horários em ${esc(dataLonga(st.data))}</h2>${st.horas === null ? '<p class="suave">Procurando horários livres…</p>' : st.horas.length ? `<div class="horas">${st.horas.map((h) => `<button type="button" class="hora${h === st.hora ? ' sel' : ''}" data-hora="${h}" aria-pressed="${h === st.hora}">${h}</button>`).join('')}</div>` : '<p class="suave">Nenhum horário livre nesse dia.</p>'}</section>` : ''}
      <p class="erro" id="erro" role="alert" hidden></p>
      ${n.whatsapp ? `<a class="btn sec largo" href="${linkZap(n.whatsapp, `Oi! Quero marcar meu retoque de ${r.servico.nome}.`)}" target="_blank" rel="noopener">Falar no WhatsApp</a>` : ''}</main>
      <div class="barra"><div><b>Retoque grátis</b><span>${st.data && st.hora ? esc(dataCurta(st.data)) + ' · ' + st.hora : 'Escolha o dia e o horário'}</span></div>
      <button type="button" class="btn" id="confirmar" ${st.data && st.hora ? '' : 'disabled'}>Marcar retoque</button></div>` + rodape();
    $$('[data-dia]', app).forEach((b) => b.addEventListener('click', () => { st.data = b.dataset.dia; st.hora = null; busca(); }));
    $$('[data-hora]', app).forEach((b) => b.addEventListener('click', () => { st.hora = b.dataset.hora; desenha(); }));
    $('#confirmar', app).addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
      try { const x = await db.rpc('marcar_retoque', { p_codigo: codigo, p_data: st.data, p_hora: st.hora }); history.pushState(null, '', caminho('/a/' + x.codigo)); telaAgendamento(app, x.codigo); }
      catch (e) { const er = $('#erro', app); er.textContent = e.message; er.hidden = false; if (/ocupado/.test(e.message)) { st.hora = null; busca(); } }
    }));
  };
  const busca = async () => {
    st.horas = null; desenha(); const pedido = st.data; st._p = pedido;
    try { const x = await db.rpc('horarios_livres', { p_slug: n.slug, p_servico: r.servico.id, p_data: st.data, p_profissional: pro }); if (st._p !== pedido) return; st.horas = (x || []).map((y) => (typeof y === 'string' ? y : y.horarios_livres)); }
    catch { st.horas = []; }
    desenha();
  };
  desenha();
}
