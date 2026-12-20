// Tez Agência · movimento do site de apresentação: o celular que se agenda sozinho e o revelar ao rolar.
(function () {
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // topo ganha linha quando rola
  const topo = document.querySelector('.topo');
  const marca = () => topo && topo.classList.toggle('rolou', scrollY > 8);
  addEventListener('scroll', marca, { passive: true }); marca();

  // revela cada bloco uma vez
  const blocos = document.querySelectorAll('[data-revela]');
  if (!('IntersectionObserver' in window) || calmo) blocos.forEach((b) => b.classList.add('visto'));
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visto'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    blocos.forEach((b) => io.observe(b));
  }

  // o celular: escolhe serviço, dia, horário, confirma e mostra "Horário reservado"
  document.querySelectorAll('[data-demo]').forEach((demo) => {
    const tela = demo.querySelector('.tela'); const dedo = demo.querySelector('.dedo');
    const temas = demo.dataset.temas ? JSON.parse(demo.dataset.temas) : null; const nomes = temas ? Object.keys(temas) : [];
    let vez = 0;
    const final = () => { demo.className = 'demo s5'; demo.querySelectorAll('.d-s')[1]?.classList.add('sel'); };
    if (calmo) return final();
    const mira = (el) => { const a = tela.getBoundingClientRect(), b = el.getBoundingClientRect(); demo.style.setProperty('--x', (b.left - a.left + b.width / 2) + 'px'); demo.style.setProperty('--y', (b.top - a.top + b.height / 2) + 'px'); };
    const toque = () => { dedo.classList.add('toca'); setTimeout(() => dedo.classList.remove('toca'), 160); };
    const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const aplica = (k) => {
      const t = temas[k];
      for (const [c, v] of Object.entries(t)) if (typeof v === 'string' && !['negocio', 'sigla', 'area'].includes(c)) demo.style.setProperty('--d-' + c, v);
      if (!t.titulo) demo.style.removeProperty('--d-titulo');
      demo.querySelector('.d-nome').textContent = t.negocio; demo.querySelector('.d-av').textContent = t.sigla;
      demo.querySelectorAll('.d-s').forEach((s, i) => { const [n, d, p] = t.servicos[i]; s.querySelector('b').textContent = n; s.querySelector('small').textContent = d; s.querySelector('em').textContent = p; });
      const rot = demo.querySelector('.demo-area'); if (rot) rot.textContent = t.area;
    };
    const ciclo = async () => {
      if (temas) aplica(nomes[vez % nomes.length]);
      demo.className = 'demo s0'; demo.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel'));
      demo.style.setProperty('--x', '70%'); demo.style.setProperty('--y', '108%');
      await espera(900);
      const s = demo.querySelectorAll('.d-s')[1 + (vez % 2)]; mira(s); await espera(800); toque(); s.classList.add('sel'); demo.className = 'demo s1';
      await espera(700);
      const d = demo.querySelectorAll('.d-d')[2]; mira(d); await espera(800); toque(); d.classList.add('sel'); demo.className = 'demo s1 s2';
      await espera(800);
      const h = demo.querySelectorAll('.d-h')[1]; mira(h); await espera(800); toque(); h.classList.add('sel'); demo.className = 'demo s1 s2 s3';
      await espera(600);
      const btn = demo.querySelector('.d-btn'); mira(btn); await espera(800); toque(); demo.className = 'demo s1 s2 s3 s4';
      await espera(350); demo.className = 'demo s1 s5'; demo.style.setProperty('--y', '130%');
      await espera(3200); vez++; ciclo();
    };
    // só anima quando aparece na tela
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting && !demo.dataset.rodando) { demo.dataset.rodando = '1'; ciclo(); } });
    io.observe(demo);
  });
})();
