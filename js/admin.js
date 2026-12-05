import { sb, $, brl, dataHora, nomeMes, el, linha } from './comum.js';
import { FATURA } from './config.js';
import { mesDe } from './status.js';
import { abrirRedator } from './redact.js';

if (window.top !== window) { document.body.replaceChildren(); throw new Error('A área dos admins não abre dentro de outro site.'); }

const aviso = t => { $('#aviso').hidden = !t; $('#aviso').textContent = t || ''; };
const botao = (textContent, onclick) => el('button', { type: 'button', className: 'mini', textContent, onclick });

async function carregar() {
  const [d, p] = await Promise.all([
    sb.from('doacoes').select('*').order('criado_em', { ascending: false }),
    sb.from('pagamentos').select('*').order('mes', { ascending: false }),
  ]);
  if (d.error || p.error) return aviso('Erro ao carregar: ' + (d.error || p.error).message);

  $('#pagamentos').replaceChildren(...p.data.map(x => linha(nomeMes(x.mes), dataHora(x.criado_em), brl(x.valor), [
    el('a', { href: sb.storage.from('comprovantes-servidor').getPublicUrl(x.comprovante).data.publicUrl, target: '_blank', rel: 'noopener', textContent: 'ver' }), ' ',
    botao('Apagar', async () => {
      if (!confirm(`Apagar o pagamento de ${nomeMes(x.mes)}? O valor volta para o saldo.`)) return;
      const r = await sb.from('pagamentos').delete().eq('id', x.id);
      if (r.error) return alert(r.error.message);
      await sb.storage.from('comprovantes-servidor').remove([x.comprovante]);
      carregar();
    }),
  ])));

  // Arquivo mensal de doações
  const porMes = Map.groupBy(d.data, x => mesDe(x.criado_em));
  $('#doacoes').replaceChildren(...[...porMes].map(([mes, lista]) => el('details', { open: mes === mesDe(Date.now()) },
    el('summary', { textContent: `${nomeMes(mes)}: ${brl(lista.filter(x => x.status === 'declarada').reduce((t, x) => t + x.valor, 0))} em ${lista.length} doação(ões)` }),
    el('table', {}, el('tbody', {}, lista.map(x => {
      const tr = linha(dataHora(x.criado_em), x.nome, x.apelido || '—', brl(x.valor), [
        botao('Comprovante', async () => {
          const janela = window.open('', '_blank'); // abre antes do await para o navegador não bloquear
          const r = await sb.storage.from('comprovantes-doacoes').createSignedUrl(x.comprovante, 600);
          if (r.error) { janela.close(); return alert(r.error.message); }
          janela.location = r.data.signedUrl;
        }), ' ',
        botao(x.status === 'declarada' ? 'Recusar' : 'Reativar', async () => {
          const r = await sb.from('doacoes').update({ status: x.status === 'declarada' ? 'recusada' : 'declarada' }).eq('id', x.id);
          if (r.error) return alert(r.error.message);
          carregar();
        }),
      ]);
      if (x.status === 'recusada') tr.className = 'recusada';
      return tr;
    }))))));
}

let redator = null;
$('#arquivo-pagamento').onchange = async e => {
  const arquivo = e.target.files[0];
  $('#salvar-pagamento').disabled = true; redator = null;
  if (!arquivo) return;
  try { redator = await abrirRedator(arquivo, $('#redator-pagamento')); $('#salvar-pagamento').disabled = false; }
  catch (err) { $('#redator-pagamento').textContent = 'Não consegui ler esse arquivo: ' + err.message; }
};

$('#form-pagamento').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target), mes = f.get('mes'), valor = Number(f.get('valor'));
  $('#salvar-pagamento').disabled = true;
  const caminho = `${mes}/${crypto.randomUUID()}.jpg`;
  const up = await sb.storage.from('comprovantes-servidor').upload(caminho, await redator.blob(), { contentType: 'image/jpeg' });
  if (up.error) { $('#salvar-pagamento').disabled = false; return alert(up.error.message); }
  const r = await sb.from('pagamentos').insert({ mes, valor, comprovante: caminho });
  if (r.error) {
    await sb.storage.from('comprovantes-servidor').remove([caminho]); // não deixa comprovante órfão público
    $('#salvar-pagamento').disabled = false;
    return alert(r.error.code === '23505' ? `Já existe pagamento registrado para ${nomeMes(mes)}.` : r.error.message);
  }
  e.target.reset(); preencherPadrao(); $('#redator-pagamento').replaceChildren(); redator = null;
  carregar();
};

const preencherPadrao = () => { $('#form-pagamento').mes.value = mesDe(Date.now()); $('#form-pagamento').valor.value = FATURA.valor; };

$('#form-login').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  $('#login-msg').textContent = 'Entrando…';
  const { error } = await sb.auth.signInWithPassword({ email: f.get('email'), password: f.get('senha') });
  $('#login-msg').textContent = error ? 'Não foi possível entrar: confira o e-mail e a senha.' : '';
};
$('#sair').onclick = () => sb.auth.signOut().then(() => location.reload());

let iniciadoPara;
async function iniciar(sessao) {
  if (!sessao) { aviso(''); $('#login').hidden = false; return; }
  if (iniciadoPara === sessao.user.id) return;
  iniciadoPara = sessao.user.id;
  const { data: admin, error } = await sb.rpc('is_admin');
  if (error || !admin) { aviso(`${sessao.user.email} não é administrador.`); $('#painel').hidden = false; $('#painel').replaceChildren($('#sair').parentElement); return; }
  aviso(''); $('#login').hidden = true; $('#painel').hidden = false;
  preencherPadrao();
  carregar();
}

if (!sb) aviso('Site ainda não conectado ao banco de dados (veja o README).');
// setTimeout: chamar o Supabase dentro do callback de auth pode travar
else sb.auth.onAuthStateChange((evento, sessao) => {
  if (evento === 'INITIAL_SESSION' || evento === 'SIGNED_IN') setTimeout(() => iniciar(sessao));
});
