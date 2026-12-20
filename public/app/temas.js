// Aparência e textos de cada área. As cores vêm das telas do canvas.

export const AREAS = ['clinica', 'micro', 'tatuagem', 'piercing'];

export const TEMAS = {
  clinica: { nome: 'Clínica de estética', curto: 'Clínica', modo: 'claro', bg: '#f8fbfa', sup: '#ffffff', sup2: '#f1f6f4', linha: '#e1e8e5', tinta: '#16201d', suave: '#55635f', mudo: '#84918c', btn: '#2f6f62', acc: '#2f6f62', accSoft: '#e3efeb', perigo: '#b3412a', peso: 600, rCard: '28px', rCampo: '16px', sw: 7 },
  micro: { nome: 'Micropigmentação', curto: 'Micro', modo: 'claro', bg: '#fcf7f4', sup: '#ffffff', sup2: '#f7eee9', linha: '#eadfd8', tinta: '#2a1e1b', suave: '#6e5d57', mudo: '#9a8a84', btn: '#9c4f62', acc: '#9c4f62', accSoft: '#f5e3e7', perigo: '#b3412a', peso: 600, rCard: '24px', rCampo: '14px', sw: 7 },
  tatuagem: { nome: 'Tatuagem', curto: 'Tatuagem', modo: 'escuro', bg: '#17151f', sup: '#221f2c', sup2: '#1c1a25', linha: '#34303f', tinta: '#f2eff7', suave: '#a9a4b6', mudo: '#7d778c', btn: '#d62976', acc: '#ff5c9d', accSoft: '#3a1729', perigo: '#ff7a59', peso: 800, rCard: '22px', rCampo: '14px', sw: 9 },
  piercing: { nome: 'Body piercing', curto: 'Piercing', modo: 'escuro', bg: '#0e1013', sup: '#171a1f', sup2: '#121519', linha: '#2a2f37', tinta: '#eef1f5', suave: '#9aa3ae', mudo: '#6c747f', btn: '#6d4ae0', acc: '#a98bff', accSoft: '#241c3d', perigo: '#ff7a59', peso: 800, rCard: '12px', rCampo: '8px', sw: 9 },
  cobalto: { nome: 'Cobalto', modo: 'claro', bg: '#f3f5fa', sup: '#ffffff', sup2: '#e9edf7', linha: '#d3daea', tinta: '#0f1a36', suave: '#47536f', mudo: '#77819a', btn: '#2346d8', acc: '#2346d8', accSoft: '#e2e8fc', perigo: '#c2410c', peso: 700, rCard: '8px', rCampo: '6px', sw: 8, titulo: "Fraunces, 'Iowan Old Style', Georgia, serif" },
  master: { nome: 'Tez Agência', modo: 'claro', bg: '#f7f5fa', sup: '#ffffff', sup2: '#f1eef6', linha: '#e4dfec', tinta: '#17151f', suave: '#5e5a6b', mudo: '#8b8698', btn: '#b81f63', acc: '#b81f63', accSoft: '#fce4ee', perigo: '#c2410c', peso: 800, rCard: '22px', rCampo: '14px', sw: 9 },
};

export function aplicaTema(area) {
  const t = TEMAS[area] || TEMAS.master;
  const r = document.documentElement.style;
  const mapa = { bg: t.bg, sup: t.sup, sup2: t.sup2, linha: t.linha, tinta: t.tinta, suave: t.suave, mudo: t.mudo, btn: t.btn, acc: t.acc, 'acc-soft': t.accSoft, perigo: t.perigo, peso: t.peso, 'r-card': t.rCard, 'r-campo': t.rCampo };
  for (const [k, v] of Object.entries(mapa)) r.setProperty('--' + k, v);
  r.setProperty('--fonte-titulo', t.titulo || 'inherit');
  document.documentElement.dataset.modo = t.modo;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bg);
}

// Os 5 visuais que o negócio pode escolher para a página (independe da área).
export const DESIGNS = [
  ['clinica', 'Sálvia', 'Claro, verde-sálvia, cantos bem arredondados. Calmo e limpo.'],
  ['micro', 'Rosé', 'Claro, rosa queimado, delicado. Bom para beleza e sobrancelha.'],
  ['tatuagem', 'Noite', 'Escuro com rosa neon, letras fortes. Cara de estúdio.'],
  ['piercing', 'Grafite', 'Escuro com violeta, cantos retos. Moderno e metálico.'],
  ['cobalto', 'Cobalto', 'Claro, azul cobalto, títulos com serifa e cantos retos. Ar de ateliê.'],
];

// Símbolo: o "t" é sempre o mesmo; o traço horizontal muda em cada área.
let uid = 0;
export function simbolo(area, tam = 32, cores = {}) {
  const t = TEMAS[area] || TEMAS.master;
  const ink = cores.ink || t.tinta, acc = cores.acc || t.acc, bg = cores.bg || t.bg, sw = t.sw;
  const haste = `<path d="M26 8V40C26 49 31 54 40 54H46" fill="none" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
  let traco = '';
  if (area === 'clinica') {
    traco = `<path d="M11 27C17 16 33 11 53 16C46 31 27 36 11 27Z" fill="${acc}" stroke="${bg}" stroke-width="4" stroke-linejoin="round"/><path d="M15 26C26 24 37 21 47 17" fill="none" stroke="${bg}" stroke-width="1.6" stroke-linecap="round"/>`;
  } else if (area === 'micro') {
    traco = `<path d="M9 30C15 20 29 13 41 14C48 14.6 53 18 57 23C51 20.5 45 19.5 39 20.2C29 21.4 19 26 12 33C10 33.5 8 32 9 30Z" fill="${acc}" stroke="${bg}" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke"/>`;
  } else if (area === 'tatuagem') {
    traco = `<path d="M14 24H34" stroke="${bg}" stroke-width="${sw + 5}" stroke-linecap="round"/><path d="M14 24H34" stroke="${acc}" stroke-width="${sw}" stroke-linecap="round"/>` +
      [[42.5, 3.7], [50, 2.9], [56.5, 2.2], [62, 1.5]].map(([x, r]) => `<circle cx="${x}" cy="24" r="${r}" fill="${acc}"/>`).join('');
  } else if (area === 'piercing') {
    traco = `<path d="M12 24H52" stroke="${bg}" stroke-width="8" stroke-linecap="round"/><path d="M12 24H52" stroke="${ink}" stroke-opacity=".55" stroke-width="3.2" stroke-linecap="round"/><circle cx="9" cy="24" r="6.4" fill="${acc}" stroke="${bg}" stroke-width="2.5"/><circle cx="55" cy="24" r="6.4" fill="${acc}" stroke="${bg}" stroke-width="2.5"/>`;
  } else {
    const id = 'tzg' + (++uid);
    return `<svg width="${tam}" height="${tam}" viewBox="0 0 64 64" fill="none" aria-hidden="true" class="simbolo"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="13" y1="24" x2="49" y2="24"><stop offset="0" stop-color="#ff4d8d"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs>${haste}<path d="M13 24H49" stroke="${bg}" stroke-width="${sw + 5}" stroke-linecap="round"/><path d="M13 24H49" stroke="url(#${id})" stroke-width="${sw}" stroke-linecap="round"/></svg>`;
  }
  return `<svg width="${tam}" height="${tam}" viewBox="0 0 64 64" fill="none" aria-hidden="true" class="simbolo">${haste}${traco}</svg>`;
}

export function marca(area, tam = 30) {
  const t = TEMAS[area] || TEMAS.master;
  return `<span class="marca" aria-label="Tez Agência">${simbolo(area, Math.round(tam * 1.3))}<span class="marca-txt"><b style="font-size:${tam}px;font-weight:${t.peso}">tez</b><span style="font-size:${Math.max(12, Math.round(tam * 0.44))}px">agência</span></span></span>`;
}

// Serviços sugeridos no primeiro acesso (o dono edita tudo).
export const SUGESTOES = {
  clinica: [['Limpeza de pele', 60, 18000], ['Peeling químico', 40, 25000], ['Drenagem linfática', 50, 15000]],
  micro: [['Sobrancelha fio a fio', 120, 65000], ['Lábios', 150, 75000], ['Retoque', 60, 20000]],
  tatuagem: [['Orçamento de tatuagem', 30, 0], ['Sessão de tatuagem', 240, null], ['Retoque', 60, 15000]],
  piercing: [['Helix', 30, 12000], ['Septo', 30, 15000], ['Troca de joia', 15, 4000]],
};

// Ficha de anamnese de cada área. Tipos: sim_nao, multi, texto.
const SAUDE = { id: 'saude', tipo: 'multi', titulo: 'Você tem alguma dessas condições?', ajuda: 'Marque todas que valem para você.',
  opcoes: ['Diabetes', 'Pressão alta', 'Problema no coração', 'Epilepsia ou convulsões', 'Hemofilia ou uso de anticoagulante', 'Hepatite ou HIV', 'Gestante ou amamentando'] };
const ALERGIAS = { id: 'alergias', tipo: 'texto', titulo: 'Tem alguma alergia?', ajuda: 'Remédios, látex, cosméticos, metais, alimentos. Deixe em branco se não tiver.' };
const IMAGEM = { id: 'uso_imagem', tipo: 'sim_nao', titulo: 'Autoriza o uso de fotos do resultado no portfólio e nas redes do negócio?', ajuda: 'Sem mostrar seu rosto, se você preferir. Você pode mudar de ideia quando quiser.' };
const REMEDIOS = { id: 'medicamentos', tipo: 'texto', titulo: 'Usa algum medicamento?', ajuda: 'Escreva o nome. Deixe em branco se não usar.' };

export const FICHAS = {
  clinica: { modelo: 'clinica-v1', perguntas: [SAUDE, ALERGIAS, REMEDIOS,
    { id: 'acidos', tipo: 'sim_nao', titulo: 'Usou ácidos ou isotretinoína (Roacutan) nos últimos 6 meses?' },
    { id: 'sol', tipo: 'sim_nao', titulo: 'Tomou sol forte ou fez bronzeamento nos últimos 15 dias?' },
    { id: 'procedimentos', tipo: 'texto', titulo: 'Fez algum procedimento estético recente?', ajuda: 'Botox, preenchimento, laser, peeling. Conte quando foi.' }, IMAGEM],
    termo: 'Declaro que as informações acima são verdadeiras, que recebi as orientações sobre o procedimento e seus cuidados e que vou avisar a clínica se algo mudar antes do atendimento.' },
  micro: { modelo: 'micro-v1', perguntas: [SAUDE, ALERGIAS, REMEDIOS,
    { id: 'queloide', tipo: 'sim_nao', titulo: 'Tem tendência a queloide ou cicatrização difícil?' },
    { id: 'roacutan', tipo: 'sim_nao', titulo: 'Usou isotretinoína (Roacutan) nos últimos 6 meses?' },
    { id: 'herpes', tipo: 'sim_nao', titulo: 'Tem herpes labial? (importante para lábios)' },
    { id: 'anterior', tipo: 'texto', titulo: 'Já fez micropigmentação nessa região?', ajuda: 'Conte quando e se ficou algum pigmento.' }, IMAGEM],
    termo: 'Declaro que as informações acima são verdadeiras, que entendi como funciona a micropigmentação, que o resultado final depende da minha pele e do retoque, e que vou seguir os cuidados indicados.' },
  tatuagem: { modelo: 'tatuagem-v1', perguntas: [SAUDE, ALERGIAS, REMEDIOS,
    { id: 'queloide', tipo: 'sim_nao', titulo: 'Tem tendência a queloide ou cicatrização difícil?' },
    { id: 'pele', tipo: 'sim_nao', titulo: 'Tem alguma doença de pele no local da tatuagem?' },
    { id: 'alcool', tipo: 'sim_nao', titulo: 'Vai ingerir álcool nas 24 horas antes da sessão?' }, IMAGEM],
    termo: 'Declaro que as informações acima são verdadeiras, que recebi as orientações sobre o procedimento de tatuagem, seus riscos e os cuidados depois da sessão, e que a tatuagem é permanente.' },
  piercing: { modelo: 'piercing-v1', perguntas: [SAUDE, ALERGIAS, REMEDIOS,
    { id: 'metais', tipo: 'sim_nao', titulo: 'Tem alergia a algum metal, como níquel?' },
    { id: 'queloide', tipo: 'sim_nao', titulo: 'Tem tendência a queloide ou cicatrização difícil?' }, IMAGEM],
    termo: 'Declaro que as informações acima são verdadeiras, que recebi as orientações sobre a perfuração, seus riscos e os cuidados de cicatrização, e que vou seguir os cuidados indicados.' },
};

export const TEXTOS = {
  clinica: { equipe: 'a clínica', negocioExemplo: 'Clínica Pele Leve' },
  micro: { equipe: 'o ateliê', negocioExemplo: 'Ateliê Contorno' },
  tatuagem: { equipe: 'o estúdio', negocioExemplo: 'Estúdio Agulha Fina' },
  piercing: { equipe: 'o estúdio', negocioExemplo: 'Aço Piercing Studio' },
};

// Cuidados depois do procedimento, mostrados ao cliente no link do horário. O dono pode trocar por serviço.
export const CUIDADOS = {
  clinica: ['Evite sol forte e use protetor solar fator 30 ou mais por 7 dias.', 'Não use ácidos, esfoliantes nem maquiagem pesada por 48 horas.', 'Beba bastante água e mantenha a pele hidratada.', 'Se notar vermelhidão forte ou ardência que não passa, fale com a clínica.'],
  micro: ['Não molhe a região nas primeiras 24 horas.', 'Passe só o produto indicado, em camada fina, 2 vezes por dia.', 'Não arranque as casquinhas: elas caem sozinhas em 7 a 10 dias.', 'Evite sol, piscina, mar e sauna por 15 dias.', 'O retoque é feito de 30 a 45 dias depois.'],
  tatuagem: ['Tire o filme depois de 3 horas e lave com sabonete neutro e água fria.', 'Lave 2 vezes por dia e passe uma camada fina da pomada indicada.', 'Não coce nem arranque as casquinhas.', 'Evite sol, piscina e mar por 30 dias.', 'Se notar inchaço forte, pus ou febre, procure o estúdio e um médico.'],
  piercing: ['Limpe 2 vezes por dia com soro fisiológico.', 'Não gire nem troque a joia até cicatrizar.', 'Evite piscina, mar e banheira nas primeiras semanas.', 'Não durma em cima do furo.', 'Se notar inchaço forte, pus ou febre, procure o estúdio e um médico.'],
};
