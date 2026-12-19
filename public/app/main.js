// Rotas do app. As páginas de apresentação (/inicio, /clinica…) são arquivos estáticos.
import { auth } from './sb.js';
import { telaAgendar, telaAgendamento, telaOrcamento, telaVitrine, erroTela } from './publico.js';
import { telaEntrar, telaPainel, telaNovaSenha } from './painel.js';
import { aplicaTema, marca } from './temas.js';
import { BASE } from './config.js';
import { caminho } from './util.js';

const app = document.getElementById('app');

function textoLegal(tipo) {
  aplicaTema('master');
  const termos = tipo === 'termos';
  app.innerHTML = `<main class="pub legal"><a href="/" class="logo-link">${marca('master', 22)}</a>
    <h1>${termos ? 'Termos de uso' : 'Política de privacidade'}</h1>
    <p class="caixa">Versão de teste. O texto final precisa ser revisado por um advogado antes do lançamento.</p>
    ${termos ? `
    <p>A Tez Agência é uma ferramenta de agenda usada por clínicas e estúdios. Quando você agenda por um link, o horário é marcado direto com o negócio dono do link. Preço, atendimento, remarcação e cancelamento são combinados com ele.</p>
    <p>Ao agendar, você confirma que tem pelo menos 18 anos e que as informações enviadas são verdadeiras.</p>` : `
    <p><b>Quais dados guardamos:</b> nome, WhatsApp, e-mail (se você informar), data de nascimento, os horários marcados e as respostas da ficha de anamnese, com a data, a hora e o aparelho da assinatura.</p>
    <p><b>Para quê:</b> para o negócio confirmar e lembrar o seu horário e cuidar da sua segurança no atendimento. Só o negócio em que você agendou vê os seus dados e as respostas de saúde.</p>
    <p><b>Seus direitos (LGPD):</b> você pode pedir uma cópia ou a exclusão dos seus dados ao negócio em que agendou, pelo WhatsApp dele.</p>`}
  </main>`;
}

async function rota() {
  const pathname = location.pathname.slice(BASE.length) || '/';
  const params = new URLSearchParams(location.search);
  window.scrollTo(0, 0);
  try {
    if (pathname === '/' || pathname === '/index.html') return location.replace(caminho('/inicio'));
    let m;
    if ((m = pathname.match(/^\/e\/([a-z0-9-]{3,40})\/?$/))) return telaAgendar(app, m[1]);
    if ((m = pathname.match(/^\/a\/([a-f0-9]{24})\/?$/))) return telaAgendamento(app, m[1]);
    if ((m = pathname.match(/^\/o\/([a-f0-9]{24})\/?$/))) return telaOrcamento(app, m[1]);
    if (pathname === '/vitrine') return telaVitrine(app, params);
    if (pathname === '/entrar') return telaEntrar(app, params);
    if (pathname === '/painel') return telaPainel(app, params);
    if (pathname === '/nova-senha') return telaNovaSenha(app);
    if (pathname === '/termos' || pathname === '/privacidade') return textoLegal(pathname.slice(1));
    erroTela(app, 'Esta página não existe. Confira o endereço.');
  } catch (e) {
    console.error(e);
    erroTela(app, 'Algo deu errado ao abrir esta tela. Recarregue a página.');
  }
}

// links internos sem recarregar a página
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('a[data-link]');
  if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey || a.target) return;
  ev.preventDefault();
  history.pushState(null, '', caminho(a.getAttribute('href')));
  rota();
});
window.addEventListener('popstate', rota);

// volta do e-mail de confirmação ou de nova senha
const retorno = auth.lerRetorno();
if (retorno === 'recovery') history.replaceState(null, '', caminho('/nova-senha'));
else if (retorno && !location.pathname.startsWith(caminho('/painel'))) history.replaceState(null, '', caminho('/painel'));

// links escritos como "/algo" ganham a pasta do site quando ele roda no GitHub Pages
if (BASE) {
  const ajusta = (raiz) => raiz.querySelectorAll?.('a[href^="/"]:not([href^="//"])').forEach((a) => { a.setAttribute('href', caminho(a.getAttribute('href'))); });
  ajusta(document);
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && (n.matches?.('a[href^="/"]') ? n.setAttribute('href', caminho(n.getAttribute('href'))) : ajusta(n))))).observe(document.body, { childList: true, subtree: true });
}
rota();
