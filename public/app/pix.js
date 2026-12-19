// Pix "copia e cola" (BR Code estático com valor) e QR Code.
const limpa = (s, n) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 .\-@+_]/g, '').toUpperCase().slice(0, n).trim();
const campo = (id, v) => id + String(v.length).padStart(2, '0') + v;

function crc16(txt) {
  let crc = 0xffff;
  for (const ch of txt) {
    crc ^= ch.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function brCode({ chave, nome, cidade, valorCentavos, txid = '***' }) {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', String(chave).trim());
  let p = campo('00', '01') + campo('26', conta) + campo('52', '0000') + campo('53', '986');
  if (valorCentavos) p += campo('54', (valorCentavos / 100).toFixed(2));
  p += campo('58', 'BR') + campo('59', limpa(nome, 25) || 'RECEBEDOR') + campo('60', limpa(cidade, 15) || 'SAO PAULO');
  p += campo('62', campo('05', String(txid).replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***'));
  p += '6304';
  return p + crc16(p);
}

// desenha o QR com a biblioteca qrcode-generator (carregada do jsDelivr só quando precisa)
let carregando = null;
export async function qrSvg(texto) {
  carregando ||= new Promise((ok, falha) => {
    if (window.qrcode) return ok();
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
    s.onload = ok; s.onerror = falha; document.head.append(s);
  });
  try { await carregando; } catch { carregando = null; return ''; }
  const q = window.qrcode(0, 'M'); q.addData(texto); q.make();
  return q.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
}
