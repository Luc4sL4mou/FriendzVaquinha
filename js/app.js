import { sb, $, brl, dataHora, nomeMes, el, linha } from './comum.js';
import { PIX, FATURA } from './config.js';
import { pixPayload } from './pix.js';
import { statusFatura, mesesEmAberto, fmtDuracao, mesDe } from './status.js';
import { abrirRedator } from './redact.js';

let pagos = new Set();

function mostrarStatus() {
  const s = statusFatura(Date.now(), pagos, FATURA);
  const texto = {
    paga: `✅ Fatura de ${nomeMes(s.mes)} paga. A próxima vence em ${fmtDuracao(s.falta)}.`,
    aberta: `🟡 A fatura de ${nomeMes(s.mes)} (${brl(FATURA.valor)}) vence em ${fmtDuracao(s.falta)} (dia ${FATURA.venceDia} às ${FATURA.venceHora}h).`,
    bloqueado: `🔴 Servidor bloqueado por falta de pagamento. O save será apagado em ${fmtDuracao(s.falta)} (dia ${FATURA.apagaDia}).`,
    expirada: `⚫ O prazo do dia ${FATURA.apagaDia} passou sem pagamento registrado. Fale com a hospedagem.`,
  }[s.tipo];
  $('#status').className = `card destaque ${s.tipo}`;
  $('#status').textContent = texto;
}

async function carregar() {
  if (!sb) { $('#status').textContent = 'Site ainda não conectado ao banco de dados (veja o README).'; return; }
  const [d, r, p] = await Promise.all([
    sb.from('doacoes_publicas').select('*').order('criado_em', { ascending: false }).limit(200),
    sb.from('ranking').select('*').order('total', { ascending: false }),
    sb.from('pagamentos').select('*').order('mes', { ascending: false }),
  ]);
  const erro = d.error || r.error || p.error;
  if (erro) { $('#status').textContent = 'Erro ao carregar: ' + erro.message; return; }

  const doado = r.data.reduce((t, x) => t + x.total, 0); // ranking soma todas as doações válidas
  const saldo = doado - p.data.reduce((t, x) => t + x.valor, 0);
  pagos = new Set(p.data.map(x => x.mes));
  const abertas = mesesEmAberto(FATURA.inicio, Date.now(), pagos);
  $('#saldo').textContent = brl(saldo);
  $('#falta').textContent = brl(Math.max(0, abertas.length * FATURA.valor - saldo));
  mostrarStatus();

  $('#ranking').replaceChildren(...r.data.map(x => el('li', {}, el('b', { textContent: x.exibir }), ` ${brl(x.total)} `, el('small', { textContent: `(${x.qtd} doaç${x.qtd > 1 ? 'ões' : 'ão'})` }))));
  $('#abertas').replaceChildren(...(abertas.length ? abertas.map(m => el('li', { textContent: `${nomeMes(m)}: ${brl(FATURA.valor)}` })) : [el('li', { textContent: 'Nenhuma. Tudo em dia!' })]));
  $('#pagamentos').replaceChildren(...p.data.map(x => linha(nomeMes(x.mes), dataHora(x.criado_em), brl(x.valor),
    el('a', { href: sb.storage.from('comprovantes-servidor').getPublicUrl(x.comprovante).data.publicUrl, target: '_blank', rel: 'noopener', textContent: 'ver' }))));
  $('#doacoes').replaceChildren(...d.data.map(x => linha(dataHora(x.criado_em), x.exibir, brl(x.valor))));
}

// Fluxo de doação: dados -> QR Code -> comprovante tarjado -> envio
let doacao = null, redator = null;
const resetar = () => {
  doacao = redator = null;
  $('#form-doacao').reset(); $('#form-doacao').hidden = false; $('#pagar').hidden = true;
  $('#arquivo-doacao').value = ''; $('#redator-doacao').replaceChildren(); $('#enviar-doacao').disabled = true;
};

$('#form-doacao').onsubmit = e => {
  e.preventDefault();
  const f = new FormData(e.target);
  doacao = { valor: Number(f.get('valor')), nome: f.get('nome').trim().replace(/\s+/g, ' '), apelido: f.get('apelido').trim() || null };
  const payload = pixPayload({ ...PIX, valor: doacao.valor });
  const qr = qrcode(0, 'M'); qr.addData(payload); qr.make();
  $('#qr').innerHTML = qr.createSvgTag({ cellSize: 5, margin: 4 }); // SVG gerado só a partir dos nossos dados
  $('#copiar').textContent = 'Copiar Pix copia e cola';
  $('#copiar').onclick = () => navigator.clipboard.writeText(payload).then(() => { $('#copiar').textContent = 'Copiado!'; });
  $('#valor-pagar').textContent = brl(doacao.valor);
  $('#form-doacao').hidden = true; $('#pagar').hidden = false;
};

$('#arquivo-doacao').onchange = async e => {
  const arquivo = e.target.files[0];
  $('#enviar-doacao').disabled = true; redator = null;
  if (!arquivo) return;
  try { redator = await abrirRedator(arquivo, $('#redator-doacao')); $('#enviar-doacao').disabled = false; }
  catch (err) { $('#redator-doacao').textContent = 'Não consegui ler esse arquivo: ' + err.message; }
};

$('#enviar-doacao').onclick = async () => {
  if (!sb) return alert('Site ainda não conectado ao banco de dados.');
  const botao = $('#enviar-doacao');
  botao.disabled = true; botao.textContent = 'Enviando…';
  const caminho = `${mesDe(Date.now())}/${crypto.randomUUID()}.jpg`;
  const up = await sb.storage.from('comprovantes-doacoes').upload(caminho, await redator.blob(), { contentType: 'image/jpeg' });
  const res = up.error ? up : await sb.from('doacoes').insert({ ...doacao, comprovante: caminho });
  botao.textContent = 'Enviar declaração de doação';
  if (res.error) { botao.disabled = false; return alert('Não deu certo: ' + res.error.message); }
  alert('Valeu! Sua doação foi registrada.');
  resetar(); carregar();
};
$('#cancelar').onclick = resetar;

carregar();
setInterval(mostrarStatus, 60_000);
