import assert from 'node:assert/strict';
import { crc16, pixPayload } from '../js/pix.js';
import { statusFatura, mesesEmAberto, mesDe, unificarRanking } from '../js/status.js';
import { caixasSensiveis } from '../js/redact.js';

// CRC: valor de referência do padrão e exemplo do manual do BR Code (Banco Central)
assert.equal(crc16('123456789'), '29B1');
assert.equal(crc16('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304'), '1D3D');

const p = pixPayload({ chave: '96dbe88e-e07f-4662-8458-5651a256813b', nome: 'Vinícius Alves de Souza', cidade: 'Brasil', valor: 20 });
assert.ok(p.includes('5405' + '20.00') && p.includes('5923VINICIUS ALVES DE SOUZA'));
assert.equal(crc16(p.slice(0, -4)), p.slice(-4));

const cfg = { venceDia: 5, venceHora: 23, apagaDia: 11 };
const brt = s => Date.parse(s + '-03:00');
const nada = new Set();
assert.deepEqual(statusFatura(brt('2026-12-05T12:00:00'), nada, cfg), { tipo: 'aberta', mes: '2026-12', falta: 11 * 36e5 });
assert.equal(statusFatura(brt('2026-12-05T23:00:00'), nada, cfg).tipo, 'bloqueado');
assert.equal(statusFatura(brt('2026-12-10T23:59:00'), nada, cfg).tipo, 'bloqueado');
assert.equal(statusFatura(brt('2026-12-11T00:00:00'), nada, cfg).tipo, 'expirada');
const paga = statusFatura(brt('2026-12-20T23:00:00'), new Set(['2026-12']), cfg);
assert.equal(paga.tipo, 'paga');
assert.equal(paga.falta, brt('2027-01-05T23:00:00') - brt('2026-12-20T23:00:00')); // virada de ano
assert.equal(mesDe(brt('2027-01-01T01:00:00')), '2027-01');
assert.equal(mesDe(Date.parse('2027-01-01T02:00:00Z')), '2026-12'); // ainda 31/12 em Brasília
assert.deepEqual(mesesEmAberto('2026-11', brt('2027-02-01T10:00:00'), new Set(['2026-12'])), ['2026-11', '2027-01', '2027-02']);

const w = (text, x) => ({ text, bbox: { x0: x, y0: 0, x1: x + 10, y1: 10 } });
const tarjados = linhas => caixasSensiveis(linhas.map(t => ({ words: t.split(' ').map((s, i) => w(s, i * 20)) }))).length;
assert.equal(tarjados(['CPF: ***.123.456-**']), 1);          // valor depois do rótulo
assert.equal(tarjados(['CPF', '•••.123.456-••']), 1);        // valor na linha de baixo
assert.equal(tarjados(['Agência', '0001']), 1);
assert.equal(tarjados(['Agência: 1234 Conta: 56789-0']), 3); // tudo depois do 1º rótulo
assert.equal(tarjados(['Valor R$ 50,00', 'Data 05/12/2026 14:32']), 0);
assert.equal(tarjados(['Nome: Fulano Teste']), 2);           // nome na mesma linha
assert.equal(tarjados(['Nome', 'Fulano Teste']), 2);         // nome na linha de baixo
assert.equal(tarjados(['Pagador Fulano Teste']), 2);
assert.equal(tarjados(['Para (11) 91234-5678']), 2);       // número fictício; tudo depois de Para
assert.equal(tarjados(['Para', 'Fulano Teste']), 2);        // layout "De/Para"
assert.equal(tarjados(['De Fulano Teste']), 2);
assert.equal(tarjados(['Comprovante de pagamento', 'Valor R$ 50,00']), 0);
const d = (exibir, total, ultima) => ({ exibir, total, qtd: 1, ultima });
assert.deepEqual(unificarRanking([d('Augusto', 30, '2026-12-05T12:00:00Z'), d('Kova', 20, '2026-12-05T12:46:00Z'), d('kova ', 20, '2026-12-05T12:48:00Z'), d('Anônimo', 5, '2026-12-05T10:00:00Z'), d('Anônimo', 4, '2026-12-05T11:00:00Z')])
  .map(x => [x.exibir.trim(), x.total, x.qtd]), [['kova', 40, 2], ['Augusto', 30, 1], ['Anônimo', 5, 1], ['Anônimo', 4, 1]]);
console.log('ok: todos os testes passaram');
