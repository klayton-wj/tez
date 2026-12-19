// Pequenas funções usadas em todas as telas.
import { BASE } from './config.js';
// caminho dentro do site (soma a pasta do GitHub Pages quando houver) e endereço completo
export const caminho = (p) => (BASE && p.startsWith('/') && !p.startsWith(BASE + '/') && !p.startsWith('//') ? BASE + p : p);
export const endereco = (p) => location.origin + caminho(p);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export function dinheiro(centavos) {
  if (centavos === null || centavos === undefined) return 'Sob orçamento';
  if (centavos === 0) return 'Grátis';
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function lerDinheiro(txt) {
  const s = String(txt || '').replace(/[^\d,]/g, '').replace(',', '.');
  if (!s) return null;
  const v = Math.round(parseFloat(s) * 100);
  return Number.isFinite(v) ? v : null;
}

export function duracao(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

export const FUSO = 'America/Sao_Paulo';
export const hoje = (fuso = FUSO) => new Intl.DateTimeFormat('en-CA', { timeZone: fuso }).format(new Date());
export function somaDias(iso, n) {
  const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
export const diaSemana = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
export function dataLonga(iso) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' });
}
export function dataCurta(iso) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' }).replace('.', '');
}
export function noFuso(ts, fuso = FUSO) {
  const d = new Date(ts);
  const data = new Intl.DateTimeFormat('en-CA', { timeZone: fuso }).format(d);
  const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit' }).format(d);
  return { data, hora };
}

export const soDigitos = (s) => String(s || '').replace(/\D/g, '');
export function mascaraZap(s) {
  const d = soDigitos(s).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}
export function mascaraData(s) {
  const d = soDigitos(s).slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}
export function lerData(br) {
  const m = String(br).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(iso + 'T12:00:00Z');
  return d.getUTCDate() === Number(m[1]) && d.getUTCMonth() + 1 === Number(m[2]) ? iso : null;
}
export const linkZap = (numero, texto) => `https://wa.me/55${soDigitos(numero).replace(/^55(?=\d{10,11}$)/, '')}?text=${encodeURIComponent(texto)}`;

export function slugDe(txt) {
  return String(txt || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
}

export function aviso(texto, tipo = 'ok') {
  let el = $('#aviso');
  if (!el) { el = document.createElement('div'); el.id = 'aviso'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = texto; el.className = 'aviso ' + tipo; el.hidden = false;
  clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 4200);
}

export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); aviso('Link copiado.'); }
  catch { prompt('Copie o link:', texto); }
}

// Botão ocupado enquanto a chamada roda; devolve o erro como texto no campo de erro do formulário.
export async function ocupado(botao, fn) {
  const txt = botao.textContent; botao.disabled = true; botao.dataset.ocupado = '1'; botao.textContent = 'Aguarde…';
  try { return await fn(); } finally { botao.disabled = false; delete botao.dataset.ocupado; botao.textContent = txt; }
}
