// Campo de senha: mostrar/esconder, medidor de força e checagem de vazamento (Have I Been Pwned).
// A checagem manda só os 5 primeiros caracteres do SHA-1 da senha; a senha nunca sai do aparelho.
import { esc, $ } from './util.js';

const REGRAS = [
  ['tam', 'Pelo menos 8 caracteres', (s) => s.length >= 8],
  ['mai', 'Uma letra maiúscula', (s) => /[A-ZÀ-Ý]/.test(s)],
  ['min', 'Uma letra minúscula', (s) => /[a-zß-ÿ]/.test(s)],
  ['num', 'Um número', (s) => /\d/.test(s)],
];
const COMUNS = /^(123456|senha|password|qwerty|abc123|111111|12345678|iloveyou|admin|tez)/i;

export function forca(s, email = '') {
  const ok = REGRAS.map(([id, , t]) => [id, t(s)]);
  const base = ok.filter(([, v]) => v).length;
  let pts = base + (/[^A-Za-z0-9À-ÿ]/.test(s) ? 1 : 0) + (s.length >= 12 ? 1 : 0) + (s.length >= 16 ? 1 : 0);
  const usuario = email.split('@')[0].toLowerCase();
  const fraca = COMUNS.test(s) || /(.)\1{3,}/.test(s) || (usuario.length >= 4 && s.toLowerCase().includes(usuario));
  if (fraca) pts = Math.min(pts, 2);
  const minimo = ok.every(([, v]) => v) && !fraca;
  const nivel = !s ? 0 : !minimo ? 1 : pts <= 4 ? 2 : pts <= 5 ? 3 : 4;
  return { ok: Object.fromEntries(ok), minimo, nivel, fraca };
}

export async function vazamentos(s) {
  try {
    const h = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const r = await fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { headers: { 'Add-Padding': 'true' } });
    if (!r.ok) return 0;
    const linha = (await r.text()).split('\n').find((l) => l.startsWith(h.slice(5)));
    return linha ? Number(linha.split(':')[1]) || 0 : 0;
  } catch { return 0; } // sem internet ou serviço fora: não bloqueia
}

const NIVEIS = ['', 'Fraca', 'Boa', 'Forte', 'Muito forte'];

// nome: name do input; nova: mostra medidor e regras; rotulo: texto do campo
export function campoSenha({ nome = 'senha', rotulo = 'Senha', nova = false, auto = 'current-password' } = {}) {
  return `<div class="campo campo-senha" data-senha="${nome}">
    <label for="${nome}">${esc(rotulo)}</label>
    <div class="senha-caixa"><input id="${nome}" name="${nome}" type="password" autocomplete="${auto}" ${nova ? 'aria-describedby="' + nome + '-regras"' : ''} spellcheck="false" autocapitalize="off">
      <button type="button" class="olho" aria-label="Mostrar senha" aria-pressed="false">${OLHO}</button></div>
    ${nova ? `<div class="medidor" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <p class="nivel pequeno" aria-live="polite"></p>
    <ul class="regras" id="${nome}-regras">${REGRAS.map(([id, t]) => `<li data-regra="${id}">${t}</li>`).join('')}</ul>` : ''}
  </div>`;
}
const OLHO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const OLHO_FECHADO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

// liga os comportamentos; email() devolve o e-mail digitado (para não aceitar senha igual ao e-mail)
export function ligaSenha(raiz, email = () => '') {
  raiz.querySelectorAll('.campo-senha').forEach((c) => {
    const inp = c.querySelector('input'); const olho = c.querySelector('.olho');
    olho.addEventListener('click', () => {
      const ver = inp.type === 'password';
      inp.type = ver ? 'text' : 'password';
      olho.setAttribute('aria-pressed', String(ver)); olho.setAttribute('aria-label', ver ? 'Esconder senha' : 'Mostrar senha');
      olho.innerHTML = ver ? OLHO_FECHADO : OLHO; inp.focus();
    });
    const nivel = c.querySelector('.nivel'); if (!nivel) return;
    const atualiza = () => {
      const f = forca(inp.value, email());
      c.dataset.nivel = f.nivel;
      nivel.textContent = inp.value ? `Força: ${NIVEIS[f.nivel]}${f.fraca ? ' (muito fácil de adivinhar)' : ''}` : '';
      c.querySelectorAll('[data-regra]').forEach((li) => li.classList.toggle('ok', !!f.ok[li.dataset.regra]));
    };
    inp.addEventListener('input', atualiza); atualiza();
  });
}

// valida antes de salvar: devolve uma mensagem de erro ou vazio
export async function confereSenhaNova(senha, email = '') {
  const f = forca(senha, email);
  if (!Object.values(f.ok).every(Boolean)) return 'A senha precisa ter pelo menos 8 caracteres, com letra maiúscula, minúscula e número.';
  if (f.fraca) return 'Essa senha é muito fácil de adivinhar. Evite sequências, repetições e partes do seu e-mail.';
  const n = await vazamentos(senha);
  if (n) return `Essa senha já apareceu ${n.toLocaleString('pt-BR')} ${n === 1 ? 'vez' : 'vezes'} em vazamentos de dados na internet. Escolha outra.`;
  return '';
}
