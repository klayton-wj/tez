// Endereço do banco e chave pública (pode ficar no site: o banco é protegido pelas regras de acesso).
// Nunca coloque aqui a chave service_role nem outra chave secreta.
export const SUPABASE_URL = 'https://pegqaumiebuinhlpnlcz.supabase.co';
export const SUPABASE_CHAVE = 'sb_publishable_m_22huB_tFGgdW9vrUd2vg_SP53FkTb';

// No GitHub Pages o site fica em /nome-do-repositorio; no Cloudflare ou num domínio próprio, na raiz.
export const BASE = location.hostname.endsWith('github.io') ? '/' + location.pathname.split('/')[1] : '';
