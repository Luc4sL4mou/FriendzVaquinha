// Prazos da fatura, sempre no horário de Brasília.
// shortcut: UTC-3 fixo (o Brasil está sem horário de verão desde 2019); trocar por Intl se ele voltar.
const BRT = 3 * 36e5, DIA = 864e5;

export const mesKey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
const partesBRT = t => { const d = new Date(+new Date(t) - BRT); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; };
export const mesDe = t => { const { y, m } = partesBRT(t); return mesKey(y, m); };

// Meses desde o início da vaquinha até o atual que ainda não têm pagamento.
export function mesesEmAberto(inicio, agora, pagos) {
  const [yi, mi] = inicio.split('-').map(Number);
  const { y, m } = partesBRT(agora);
  const abertos = [];
  for (let a = yi, b = mi - 1; a < y || (a === y && b <= m); b === 11 ? (a++, b = 0) : b++) {
    const k = mesKey(a, b);
    if (!pagos.has(k)) abertos.push(k);
  }
  return abertos;
}

export function statusFatura(agora, pagos, cfg) {
  const { y, m } = partesBRT(agora);
  const mes = mesKey(y, m);
  if (pagos.has(mes)) {
    const vence = Date.UTC(m === 11 ? y + 1 : y, (m + 1) % 12, cfg.venceDia, cfg.venceHora) + BRT;
    return { tipo: 'paga', mes, falta: vence - agora };
  }
  const vence = Date.UTC(y, m, cfg.venceDia, cfg.venceHora) + BRT;
  const apaga = Date.UTC(y, m, cfg.apagaDia) + BRT;
  if (agora < vence) return { tipo: 'aberta', mes, falta: vence - agora };
  if (agora < apaga) return { tipo: 'bloqueado', mes, falta: apaga - agora };
  return { tipo: 'expirada', mes, falta: 0 };
}

export function fmtDuracao(ms) {
  const d = Math.floor(ms / DIA), h = Math.floor((ms % DIA) / 36e5), min = Math.floor((ms % 36e5) / 6e4);
  return d ? `${d} dia${d > 1 ? 's' : ''} e ${h}h` : `${h}h${String(min).padStart(2, '0')}min`;
}

// Soma no ranking as linhas com o mesmo apelido; "Anônimo" fica separado (são pessoas diferentes).
export function unificarRanking(linhas) {
  const grupos = new Map();
  for (const x of linhas) {
    const chave = x.exibir === 'Anônimo' ? Symbol() : x.exibir.trim().replace(/\s+/g, ' ').toLowerCase();
    const g = grupos.get(chave);
    if (!g) { grupos.set(chave, { ...x }); continue; }
    if (Date.parse(x.ultima) > Date.parse(g.ultima)) { g.ultima = x.ultima; g.exibir = x.exibir; }
    g.total += x.total; g.qtd += x.qtd;
  }
  return [...grupos.values()].sort((a, b) => b.total - a.total);
}
