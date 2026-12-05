// Pix "copia e cola" estático (padrão BR Code / EMV do Banco Central).
const campo = (id, v) => id + String(v.length).padStart(2, '0') + v;
const limpa = (s, n) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().slice(0, n);

// CRC16-CCITT-FALSE, exigido no campo 63
export function crc16(s) {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) {
    c ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}

export function pixPayload({ chave, nome, cidade, valor }) {
  const p = campo('00', '01')
    + campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', chave))
    + campo('52', '0000') + campo('53', '986')
    + campo('54', valor.toFixed(2))
    + campo('58', 'BR') + campo('59', limpa(nome, 25)) + campo('60', limpa(cidade, 15))
    + campo('62', campo('05', '***'))
    + '6304';
  return p + crc16(p);
}
