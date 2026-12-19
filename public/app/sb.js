// Cliente mínimo do Supabase (login, tabelas e funções), sem dependências.
import { SUPABASE_URL, SUPABASE_CHAVE } from './config.js';

const LS = 'tez.sessao';
let sessao = ler();

function ler() { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } }
function grava(s) {
  sessao = s;
  try { s ? localStorage.setItem(LS, JSON.stringify(s)) : localStorage.removeItem(LS); } catch { /* modo privado */ }
}

export class ErroTez extends Error {
  constructor(msg, status, dados) { super(msg); this.status = status; this.dados = dados; }
}

const TRADUZ = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/user already registered|already been registered/i, 'Já existe uma conta com esse e-mail. Entre com a sua senha.'],
  [/password should be at least/i, 'A senha precisa ter pelo menos 8 caracteres.'],
  [/email not confirmed/i, 'Confirme o seu e-mail pelo link que enviamos antes de entrar.'],
  [/unable to validate email|invalid format/i, 'Confira o e-mail digitado.'],
  [/token has expired|otp.*expired|invalid.*otp|token.*invalid/i, 'Código errado ou vencido. Confira os 6 números ou peça um novo.'],
  [/weak.?password|password.*(characters|contain)/i, 'Senha fraca. Use pelo menos 8 caracteres, com letra maiúscula, minúscula e número.'],
  [/same_password|should be different/i, 'A senha nova precisa ser diferente da anterior.'],
  [/rate limit|too many/i, 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'],
  [/negocios_dono_fkey|user.*not.*found|user_not_found/i, 'Sua conta não foi encontrada. Entre ou crie a conta de novo.'],
  [/negocios_slug_key/i, 'Esse endereço de link já está em uso. Escolha outro.'],
  [/negocios_dono_key/i, 'Esta conta já tem um negócio cadastrado.'],
];

function mensagem(d, status) {
  const bruto = (d && (d.msg || d.error_description || d.message || d.error)) || '';
  if (d && d.code === 'P0001' && d.message) return d.message;
  if (d && d.message && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(d.message) && /[.!]$/.test(d.message) && !/[a-z]+_[a-z]+/.test(d.message)) return d.message;
  for (const [re, txt] of TRADUZ) if (re.test(bruto) || re.test(d?.details || '')) return txt;
  if (status === 401 || status === 403) return 'Sua sessão expirou. Entre de novo.';
  if (status === 429) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  return 'Não deu certo agora. Confira a conexão e tente de novo.';
}

async function chamar(caminho, { method = 'GET', body, headers = {}, auth = true } = {}) {
  const h = { apikey: SUPABASE_CHAVE, 'Content-Type': 'application/json', ...headers };
  if (auth && sessao) { await renovar(); if (sessao) h.Authorization = 'Bearer ' + sessao.access_token; }
  let r;
  try {
    r = await fetch(SUPABASE_URL + caminho, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ErroTez('Sem conexão com a internet. Confira e tente de novo.', 0, null);
  }
  const txt = await r.text();
  let dados = null;
  try { dados = txt ? JSON.parse(txt) : null; } catch { dados = txt; }
  if (!r.ok) throw new ErroTez(mensagem(dados, r.status), r.status, dados);
  return dados;
}

function guardaSessao(d) {
  if (!d || !d.access_token) return null;
  const s = { access_token: d.access_token, refresh_token: d.refresh_token,
    expires_at: d.expires_at || Math.floor(Date.now() / 1000) + Number(d.expires_in || 3600), user: d.user || null };
  if (!s.user) { try { s.user = { id: JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub }; } catch { s.user = null; } }
  grava(s);
  return s;
}

let renovando = null;
async function renovar() {
  if (!sessao || sessao.expires_at * 1000 - Date.now() > 60000) return;
  renovando ||= (async () => {
    try {
      const r = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', headers: { apikey: SUPABASE_CHAVE, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: sessao.refresh_token }) });
      if (r.ok) guardaSessao(await r.json()); else grava(null);
    } catch { /* sem rede: tenta de novo na próxima chamada */ }
    finally { renovando = null; }
  })();
  await renovando;
}

export const auth = {
  sessao: () => sessao,
  usuario: () => sessao?.user || null,
  async criarConta(email, senha, voltarPara) {
    const d = await chamar('/auth/v1/signup?redirect_to=' + encodeURIComponent(voltarPara), { method: 'POST', body: { email, password: senha }, auth: false });
    return { logado: !!guardaSessao(d) };
  },
  async entrar(email, senha) {
    guardaSessao(await chamar('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: senha }, auth: false }));
  },
  // confirma o código de 6 dígitos que chegou no e-mail (tipo: 'signup' ou 'recovery') e já entra na conta
  async verificar(email, codigo, tipo) {
    guardaSessao(await chamar('/auth/v1/verify', { method: 'POST', body: { type: tipo, email, token: codigo }, auth: false }));
  },
  async reenviar(email) { await chamar('/auth/v1/resend', { method: 'POST', body: { type: 'signup', email }, auth: false }); },
  async esqueci(email, voltarPara) {
    await chamar('/auth/v1/recover?redirect_to=' + encodeURIComponent(voltarPara), { method: 'POST', body: { email }, auth: false });
  },
  // confere no servidor se a conta do login guardado ainda existe; se não existir, sai
  async conferir() {
    if (!sessao) return false;
    await renovar();
    if (!sessao) return false;
    try {
      const r = await fetch(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: SUPABASE_CHAVE, Authorization: 'Bearer ' + sessao.access_token } });
      if ([401, 403, 404].includes(r.status)) { grava(null); return false; }
    } catch { /* sem internet: segue com o login guardado */ }
    return true;
  },
  async novaSenha(senha) { await chamar('/auth/v1/user', { method: 'PUT', body: { password: senha } }); },
  async sair() { try { await chamar('/auth/v1/logout', { method: 'POST' }); } catch { /* já saiu */ } grava(null); },
  // volta do e-mail de confirmação ou de nova senha: a sessão chega no endereço depois do #
  lerRetorno() {
    if (!location.hash.includes('access_token=')) return null;
    const p = new URLSearchParams(location.hash.slice(1));
    const s = guardaSessao({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_at: Number(p.get('expires_at')) || undefined, expires_in: p.get('expires_in') });
    history.replaceState(null, '', location.pathname + location.search);
    return s ? (p.get('type') || 'login') : null;
  },
};

const q = (o) => Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

export const db = {
  ler: (tabela, filtros = {}) => chamar(`/rest/v1/${tabela}?${q(filtros)}`),
  inserir: (tabela, linhas) => chamar(`/rest/v1/${tabela}`, { method: 'POST', body: linhas, headers: { Prefer: 'return=representation' } }),
  atualizar: (tabela, filtros, campos) => chamar(`/rest/v1/${tabela}?${q(filtros)}`, { method: 'PATCH', body: campos, headers: { Prefer: 'return=representation' } }),
  apagar: (tabela, filtros) => chamar(`/rest/v1/${tabela}?${q(filtros)}`, { method: 'DELETE' }),
  rpc: (nome, args = {}) => chamar(`/rest/v1/rpc/${nome}`, { method: 'POST', body: args }),
  // funções do servidor (cobrança)
  funcao: (nome, corpo = {}) => chamar(`/functions/v1/${nome}`, { method: 'POST', body: corpo }),
};

// arquivos (Supabase Storage)
export const arquivos = {
  publico: (balde, caminho) => `${SUPABASE_URL}/storage/v1/object/public/${balde}/${caminho.split('/').map(encodeURIComponent).join('/')}`,
  async enviar(balde, caminho, blob) {
    const h = { apikey: SUPABASE_CHAVE, 'Content-Type': blob.type || 'image/jpeg', 'x-upsert': 'false' };
    if (sessao) { await renovar(); if (sessao) h.Authorization = 'Bearer ' + sessao.access_token; }
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${balde}/${caminho}`, { method: 'POST', headers: h, body: blob });
    if (!r.ok) throw new ErroTez(r.status === 413 ? 'Foto grande demais. Use uma de até 5 MB.' : 'Não deu para enviar a foto. Tente de novo.', r.status, null);
    return caminho;
  },
  async apagar(balde, caminho) {
    await renovar();
    await fetch(`${SUPABASE_URL}/storage/v1/object/${balde}/${caminho}`, { method: 'DELETE', headers: { apikey: SUPABASE_CHAVE, Authorization: 'Bearer ' + sessao?.access_token } });
  },
  // arquivo privado: baixa com o login e devolve um endereço temporário para mostrar na tela
  async verPrivado(balde, caminho) {
    await renovar();
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/authenticated/${balde}/${caminho}`, { headers: { apikey: SUPABASE_CHAVE, Authorization: 'Bearer ' + sessao?.access_token } });
    if (!r.ok) return null;
    return URL.createObjectURL(await r.blob());
  },
};

// reduz a foto no próprio aparelho antes de enviar (lado maior até 1600 px, JPEG)
export async function reduzFoto(arquivo, max = 1600) {
  const img = await createImageBitmap(arquivo).catch(() => null);
  if (!img) throw new ErroTez('Não consegui abrir essa imagem. Use JPG ou PNG.', 0, null);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
}
