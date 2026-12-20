// Movimento do app: anima a entrada só quando a tela muda, faz o item escolhido dar um pulinho
// e mostra os blocos que chegam depois (horários, Pix, fotos). Tudo respeita "reduzir movimento".
const app = document.getElementById('app');
const raiz = document.documentElement;
let chave = '';
let tEntra = 0;
let clique = null;

const chaveDaTela = () => location.pathname + '|' + new URLSearchParams(location.search).get('aba') + '|' + (app.querySelector('main h1, .p-corpo h1, .entrar h1')?.textContent || '');

function entra() {
  raiz.classList.remove('entra'); void raiz.offsetWidth; raiz.classList.add('entra');
  clearTimeout(tEntra); tEntra = setTimeout(() => raiz.classList.remove('entra'), 900);
}

// lembra o que foi tocado para achar o mesmo item depois que a tela é redesenhada
document.addEventListener('pointerdown', (ev) => {
  const el = ev.target.closest('[data-dia],[data-hora],[data-flash],label.servico,label.opcao,.design');
  if (!el) return;
  const inp = el.querySelector('input');
  clique = { sel: el.dataset.dia ? `[data-dia="${el.dataset.dia}"]` : el.dataset.hora ? `[data-hora="${el.dataset.hora}"]` : el.dataset.flash ? `[data-flash="${el.dataset.flash}"]`
    : inp ? `input[name="${inp.name}"][value="${CSS.escape(inp.value)}"]` : null, t: Date.now() };
}, true);

const vistos = new WeakSet();
new MutationObserver((registros) => {
  if (registros.every((r) => [...r.addedNodes].every((n) => n.classList?.contains('confete')))) return;
  const k = chaveDaTela();
  if (k !== chave) { chave = k; entra(); }
  else raiz.classList.remove('entra'); // a mesma tela redesenhada (escolheu um dia, por exemplo): sem repetir a entrada
  if (clique?.sel && Date.now() - clique.t < 2500) {
    const alvo = app.querySelector(clique.sel);
    const caixa = alvo?.closest('label') || alvo;
    if (caixa && (caixa.classList.contains('sel') || alvo.checked || caixa.matches(':has(input:checked)'))) { caixa.classList.remove('pop'); void caixa.offsetWidth; caixa.classList.add('pop'); clique = null; }
  }
  for (const bloco of app.querySelectorAll('.horas, .dias-lista, .galeria, #pix-auto, .designs')) {
    if (vistos.has(bloco)) continue;
    vistos.add(bloco);
    // anima quando o conteúdo é novo (outro dia, outras fotos), não quando só muda a seleção
    const tipo = chave + '|' + bloco.className.replace(/\s*aparece/, '') + '|' + (bloco.previousElementSibling?.textContent || '') + '|' + bloco.textContent.slice(0, 300);
    if (!(app._tipos ||= new Set()).has(tipo)) { app._tipos.add(tipo); bloco.classList.add('aparece'); setTimeout(() => bloco.classList.remove('aparece'), 800); }
  }
}).observe(app, { childList: true, subtree: true });

// confete no "tudo certo"
export function comemora(alvo) {
  if (!alvo || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cores = ['var(--acc)', 'var(--btn)', '#ffd166', '#7dd3fc', 'var(--acc-soft)'];
  for (let i = 0; i < 18; i++) {
    const c = document.createElement('i'); c.className = 'confete';
    const ang = (Math.PI * 2 * i) / 18 + Math.random() * .4; const dist = 46 + Math.random() * 46;
    c.style.cssText = `--x:${Math.cos(ang) * dist}px;--y:${Math.sin(ang) * dist - 10}px;--r:${Math.random() * 540 - 270}deg;--c:${cores[i % cores.length]};--d:${.3 + Math.random() * .15}s`;
    alvo.append(c);
  }
}
