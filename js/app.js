import { sb, $, brl, dataHora, nomeMes, el } from './comum.js';
import { PIX, FATURA } from './config.js';
import { pixPayload } from './pix.js';
import { statusFatura, mesesEmAberto, fmtDuracao, mesDe, unificarRanking } from './status.js';
import { abrirRedator } from './redact.js';

let pagos = new Set();
let doacoes = [];

// Avatares com iniciais e cor estável por nome (paleta sem violeta)
const CORES = ['#a3e635', '#f5c542', '#38bdf8', '#fb7185', '#34d399', '#fb923c', '#2dd4bf'];
const iniciais = n => n === 'Anônimo' ? '?' : (n.match(/(?<![\p{L}\p{N}])[\p{L}\p{N}]/gu) || ['?']).join('').slice(0, 2).toUpperCase();
const cor = n => CORES[[...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % CORES.length];
const avatar = n => el('span', { className: 'avatar', textContent: iniciais(n), style: `--c:${cor(n)}`, ariaHidden: 'true' });
const vazio = texto => el('li', { className: 'vazio', textContent: texto });

const urlDoacao = p => sb.storage.from('comprovantes-doacoes').getPublicUrl(p).data.publicUrl;
const urlServidor = p => sb.storage.from('comprovantes-servidor').getPublicUrl(p).data.publicUrl;
function verComprovante(url, titulo) {
  $('#visor-titulo').textContent = titulo;
  $('#visor-img').src = url;
  $('#visor').showModal();
}
$('#fechar-visor').onclick = () => $('#visor').close();
$('#visor').onclick = e => { if (e.target === $('#visor')) $('#visor').close(); }; // clique fora fecha

function mostrarStatus() {
  const s = statusFatura(Date.now(), pagos, FATURA);
  const t = {
    paga: [`Fatura de ${nomeMes(s.mes)} paga ✅`, fmtDuracao(s.falta), 'até o vencimento da próxima fatura'],
    aberta: [`Fatura de ${nomeMes(s.mes)} · ${brl(FATURA.valor)}`, fmtDuracao(s.falta), `para o vencimento (dia ${FATURA.venceDia}, ${FATURA.venceHora}h)`],
    bloqueado: ['Servidor bloqueado por falta de pagamento', fmtDuracao(s.falta), `até o save ser apagado (dia ${FATURA.apagaDia})`],
    expirada: ['Prazo encerrado', '—', `O dia ${FATURA.apagaDia} passou sem pagamento registrado. Fale com a hospedagem.`],
  }[s.tipo];
  $('#status').dataset.tipo = s.tipo;
  [$('#status-titulo').textContent, $('#status-tempo').textContent, $('#status-sub').textContent] = t;
}

function mostrarPodio(ranking) {
  $('#podio').replaceChildren(...[1, 0, 2].map(i => {
    const x = ranking[i], pos = i + 1;
    return el('li', { className: `lugar p${pos}` },
      x ? avatar(x.exibir) : el('span', { className: 'avatar livre', textContent: '?', ariaHidden: 'true' }),
      el('b', { className: 'nome', textContent: x ? x.exibir : 'Vaga aberta' }),
      el('span', { className: 'valor', textContent: x ? brl(x.total) : '—' }),
      el('div', { className: 'degrau', textContent: `${pos}º` }));
  }));
}

function mostrarRanking(ranking) {
  const maior = ranking[0]?.total || 1;
  $('#ranking').replaceChildren(...(ranking.length ? ranking.map((x, i) => el('li', { className: 'item' },
    el('span', { className: 'pos', textContent: `${i + 1}º` }), avatar(x.exibir),
    el('div', { className: 'meio' },
      el('b', { textContent: x.exibir }),
      el('small', { textContent: `${x.qtd} doaç${x.qtd > 1 ? 'ões' : 'ão'} · última em ${dataHora(x.ultima)}` }),
      el('span', { className: 'mini-barra' }, el('span', { style: `width:${Math.round(x.total / maior * 100)}%` }))),
    el('b', { className: 'grana', textContent: brl(x.total) }))) : [vazio('Ninguém doou ainda. Que tal ser o primeiro?')]));
}

function mostrarDoacoes() {
  const busca = $('#busca').value.trim().toLowerCase();
  const lista = doacoes.filter(x => x.exibir.toLowerCase().includes(busca));
  $('#doacoes').replaceChildren(...(lista.length ? lista.map(x => el('li', { className: 'item' },
    avatar(x.exibir),
    el('div', { className: 'meio' }, el('b', { textContent: x.exibir }), el('small', { textContent: dataHora(x.criado_em) })),
    el('b', { className: 'grana', textContent: brl(x.valor) }),
    x.comprovante
      ? el('button', { type: 'button', className: 'botao mini', textContent: 'Ver', ariaLabel: `Ver comprovante de ${x.exibir}`, onclick: () => verComprovante(urlDoacao(x.comprovante), `Doação de ${x.exibir} · ${brl(x.valor)}`) })
      : el('span', { className: 'mini-nota', textContent: 'privado' }))) : [vazio(busca ? 'Nenhuma doação com esse apelido.' : 'Nenhuma doação ainda.')]));
}
$('#busca').oninput = mostrarDoacoes;

async function carregar() {
  if (!sb) { $('#status-titulo').textContent = 'Site ainda não conectado ao banco de dados (veja o README).'; return; }
  const [d, r, p] = await Promise.all([
    sb.from('doacoes_publicas').select('*').order('criado_em', { ascending: false }).limit(300),
    sb.from('ranking').select('*').order('total', { ascending: false }),
    sb.from('pagamentos').select('*').order('mes', { ascending: false }),
  ]);
  const erro = d.error || r.error || p.error;
  if (erro) { $('#status-titulo').textContent = 'Erro ao carregar: ' + erro.message; return; }

  const doado = r.data.reduce((t, x) => t + x.total, 0); // o ranking soma todas as doações válidas
  const saldo = doado - p.data.reduce((t, x) => t + x.valor, 0);
  pagos = new Set(p.data.map(x => x.mes));
  const abertas = mesesEmAberto(FATURA.inicio, Date.now(), pagos);
  const devido = abertas.length * FATURA.valor;
  const pct = devido ? Math.min(100, Math.max(0, Math.round(saldo / devido * 100))) : 100;
  $('#saldo').textContent = brl(saldo);
  $('#falta').textContent = brl(Math.max(0, devido - saldo));
  $('#barra').firstElementChild.style.width = pct + '%';
  $('#barra').setAttribute('aria-valuenow', pct);
  $('#meta-sub').textContent = devido ? `${pct}% de ${brl(devido)} em aberto` : 'Tudo pago! O que entrar agora já adianta a próxima fatura.';
  mostrarStatus();

  const ranking = unificarRanking(r.data);
  mostrarPodio(ranking);
  mostrarRanking(ranking);
  $('#abertas').replaceChildren(...(abertas.length
    ? abertas.map(m => el('li', { className: 'aberta' }, el('span', { textContent: `Em aberto · ${nomeMes(m)}` }), el('b', { textContent: brl(FATURA.valor) })))
    : [el('li', { className: 'em-dia', textContent: 'Nenhuma fatura em aberto. Tudo em dia!' })]));
  $('#pagamentos').replaceChildren(...(p.data.length ? p.data.map(x => el('li', {},
    el('button', { type: 'button', className: 'pagamento', ariaLabel: `Ver comprovante da fatura de ${nomeMes(x.mes)}`, onclick: () => verComprovante(urlServidor(x.comprovante), `Fatura de ${nomeMes(x.mes)} · ${brl(x.valor)}`) },
      el('img', { src: urlServidor(x.comprovante), alt: '', loading: 'lazy' }),
      el('span', { className: 'meio' }, el('b', { textContent: nomeMes(x.mes) }), el('small', { textContent: `Pago em ${dataHora(x.criado_em)}` })),
      el('b', { className: 'grana', textContent: brl(x.valor) })))) : [vazio('Nenhum pagamento registrado ainda.')]));
  doacoes = d.data;
  mostrarDoacoes();
}

// Fluxo de doação: dados -> QR Code -> comprovante tarjado -> envio
let doacao = null, redator = null;
const resetar = () => {
  doacao = redator = null;
  $('#form-doacao').reset(); $('#form-doacao').hidden = false; $('#pagar').hidden = true;
  $('#arquivo-doacao').value = ''; $('#redator-doacao').replaceChildren(); $('#enviar-doacao').disabled = true;
  document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', 'false'));
};

document.querySelectorAll('.chip').forEach(c => {
  c.setAttribute('aria-pressed', 'false');
  c.onclick = () => {
    $('#valor').value = c.dataset.valor;
    document.querySelectorAll('.chip').forEach(o => o.setAttribute('aria-pressed', String(o === c)));
  };
});
$('#valor').oninput = () => document.querySelectorAll('.chip').forEach(o => o.setAttribute('aria-pressed', String(o.dataset.valor === $('#valor').value)));

$('#form-doacao').onsubmit = e => {
  e.preventDefault();
  const f = new FormData(e.target);
  doacao = { valor: Number(f.get('valor')), nome: f.get('nome').trim().replace(/\s+/g, ' '), apelido: f.get('apelido').trim() || null };
  const payload = pixPayload({ ...PIX, valor: doacao.valor });
  const qr = qrcode(0, 'M'); qr.addData(payload); qr.make();
  $('#qr').innerHTML = qr.createSvgTag({ cellSize: 5, margin: 3 }); // SVG gerado só a partir dos nossos dados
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
